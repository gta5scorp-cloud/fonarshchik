// Per-pixel procedural rendering of world chunks into two layers (walls, front tiles).
// Patterns are computed in world pixel space, so nothing repeats from tile to tile.
import { hash2, fbm, noise2 } from './rng.js';
import { RAMPS, WINDOW_HUES, FLOWER_COLORS } from './palette.js';
import { TILE, WALL, WORLD_W, CHUNK_H, isSolid } from './world.js';

export const TS = 8;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => v / 16);
const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

function worley(seed, gx, gy, cell) {
  const cx = Math.floor(gx / cell), cy = Math.floor(gy / cell);
  let d1 = 1e9, d2 = 1e9, fx = 0, fy = 0, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const X = cx + i, Y = cy + j;
    const px = (X + 0.15 + hash2(seed, X, Y) * 0.7) * cell, py = (Y + 0.15 + hash2(seed + 1, X, Y) * 0.7) * cell;
    const d = Math.hypot(gx - px, gy - py);
    if (d < d1) { d2 = d1; d1 = d; fx = px; fy = py; id = hash2(seed + 2, X, Y); }
    else if (d < d2) d2 = d;
  }
  return { d1, d2, fx, fy, id };
}

// Rocky, rounded stones lit from top-left.
function stoneShade(S, gx, gy, cell, base) {
  const w = worley(S, gx + 0.5, gy + 0.5, cell);
  const edge = w.d2 - w.d1;
  if (edge < 0.9) return 0;
  const vx = gx - w.fx, vy = gy - w.fy;
  let v = base + w.id * 1.3 - (vx + vy) / (cell * 0.9);
  if (edge < 1.8) v -= 1.1;
  v += (noise2(S + 9, gx / 2, gy / 2) - 0.5) * 0.9;
  return v;
}

const MAT = {
  [TILE.STONE]: { r: 'stone', f: (S, x, y) => stoneShade(S, x, y, 7, 2.6) },
  [TILE.COBBLE]: { r: 'cobble', f: (S, x, y) => stoneShade(S + 3, x, y, 4.5, 3.2) },
  [TILE.DIRT]: {
    r: 'dirt', f: (S, x, y) => {
      let v = 2.1 + (fbm(S + 4, x / 7, y / 7, 3) - 0.5) * 2.2;
      const w = worley(S + 5, x, y, 5);
      if (w.id < 0.22 && w.d1 < 1.6) v = (y < w.fy ? 5 : 3.4) - (x > w.fx ? 0.6 : 0);
      else if (w.id < 0.22 && w.d1 < 2.3) v = 1;
      const h = hash2(S + 6, x, y);
      if (h < 0.05) v -= 1.2; else if (h > 0.97) v += 1;
      return v;
    }
  },
  [TILE.BRICK]: {
    r: 'brick', f: (S, x, y) => {
      const row = Math.floor(y / 4), off = (row & 1) * 5, col = Math.floor((x + off) / 10);
      const ir = ((y % 4) + 4) % 4, ic = ((x + off) % 10 + 10) % 10;
      if (ir === 3 || ic === 9) return 1;
      let v = 3.2 + (hash2(S + 7, col, row) - 0.5) * 1.6;
      if (ir === 0) v += 1; if (ic === 0) v += 0.5; if (ir === 2) v -= 0.6;
      if (hash2(S + 8, x, y) < 0.05) v -= 1.3;
      return v;
    }
  },
  [TILE.WOOD]: {
    r: 'wood', f: (S, x, y) => {
      const row = Math.floor(y / 4), ir = ((y % 4) + 4) % 4;
      if (ir === 3) return 0.6;
      const len = 14 + Math.floor(hash2(S + 10, row, 0) * 8);
      const sx = ((x + row * 7) % len + len) % len;
      if (sx === 0) return 1;
      if ((sx === 1 || sx === len - 1) && ir === 1) return 5.4; // nails
      let v = 3 + (fbm(S + 11, x / 9, y * 1.7, 2) - 0.5) * 2.2;
      if (ir === 0) v += 1.1; if (ir === 2) v -= 0.5;
      return v;
    }
  },
};
const roofShade = (S, x, y) => {
  const row = Math.floor(y / 3), off = (row & 1) * 2;
  const ir = ((y % 3) + 3) % 3, ic = ((x + off) % 4 + 4) % 4;
  let v = 3.3 + (hash2(S + 12, Math.floor((x + off) / 4), row) - 0.5) * 1.4;
  if (ir === 0) v += 1.1;
  if (ir === 2) v = (ic === 0 || ic === 3) ? 0.6 : 1.6;
  if (ic === 3 && ir < 2) v -= 0.7;
  return v;
};
MAT[TILE.ROOF_A] = { r: 'roofA', f: roofShade };
MAT[TILE.ROOF_B] = { r: 'roofB', f: roofShade };
MAT[TILE.ROOF_C] = { r: 'roofC', f: roofShade };

const WMAT = {
  [WALL.STONE]: {
    r: 'wStone', f: (S, x, y) => {
      const row = Math.floor(y / 6), off = (row & 1) * 6, ir = ((y % 6) + 6) % 6, ic = ((x + off) % 12 + 12) % 12;
      if (ir === 5 || ic === 11) return 0.3;
      return 1.8 + (hash2(S + 20, Math.floor((x + off) / 12), row) - 0.5) * 1.4 + (ir === 0 ? 0.8 : 0) + (noise2(S + 21, x / 2, y / 2) - 0.5) * 0.7;
    }
  },
  [WALL.DIRT]: { r: 'wDirt', f: (S, x, y) => 2 + (fbm(S + 22, x / 6, y / 6, 3) - 0.5) * 2.4 + (hash2(S + 23, x, y) < 0.07 ? -1 : 0) },
  [WALL.PLANK]: {
    r: 'wPlank', f: (S, x, y) => {
      const ic = ((x % 4) + 4) % 4; if (ic === 3) return 0.3;
      return 2 + (fbm(S + 24, x * 1.5, y / 8, 2) - 0.5) * 2 + (ic === 0 ? 0.6 : 0);
    }
  },
  [WALL.BRICK]: { r: 'wBrick', f: (S, x, y) => MAT[TILE.BRICK].f(S + 30, x, y) * 0.75 },
  [WALL.TIMBER]: {
    r: 'wTimber', f: (S, x, y) => 2.1 + (fbm(S + 25, x / 2, y / 2, 2) - 0.5) * 1.8 + (hash2(S + 26, x, y) < 0.04 ? -1 : 0)
  },
};
const plaster = (S, x, y) => {
  let v = 2.6 + (fbm(S + 27, x / 9, y / 9, 3) - 0.5) * 1.6;
  const crack = Math.abs(fbm(S + 28, x / 14, y / 5, 2) - 0.5);
  if (crack < 0.012) v -= 1.2;
  if (hash2(S + 29, x, y) < 0.03) v -= 0.8;
  return v;
};
WMAT[WALL.PLASTER_A] = { r: 'plasterA', f: plaster };
WMAT[WALL.PLASTER_B] = { r: 'plasterB', f: plaster };
WMAT[WALL.PLASTER_C] = { r: 'plasterC', f: plaster };

const quant = (v, n, x, y) => Math.max(0, Math.min(n - 1, Math.floor(v + 0.25 + bayer(x, y) * 0.5)));

export function renderChunk(world, c, createCanvas) {
  const W = WORLD_W * TS, H = CHUNK_H * TS;
  const base = c * CHUNK_H, S = world.seed;
  const wallC = createCanvas(W, H), frontC = createCanvas(W, H);
  const wctx = wallC.getContext('2d'), fctx = frontC.getContext('2d');
  const wimg = wctx.createImageData(W, H), fimg = fctx.createImageData(W, H);
  const wd = wimg.data, fd = fimg.data;
  const put = (d, px, py, rgb, a = 255) => {
    if (px < 0 || py < 0 || px >= W || py >= H) return;
    const i = (py * W + px) * 4; d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; d[i + 3] = a;
  };
  const sol = (x, y) => isSolid(world.get(x, y));
  const hasWall = (x, y) => world.getWall(x, y) !== WALL.NONE;

  for (let y = base; y < base + CHUNK_H; y++) {
    const tyPx = (base + CHUNK_H - 1 - y) * TS;
    for (let x = 0; x < WORLD_W; x++) {
      const t = world.get(x, y), w = world.getWall(x, y);
      // ---------- wall layer ----------
      if (w !== WALL.NONE) {
        const m = WMAT[w], r = RAMPS[m.r];
        const eu = !hasWall(x, y + 1), ed = !hasWall(x, y - 1), el = !hasWall(x - 1, y), er = !hasWall(x + 1, y);
        for (let ly = 0; ly < TS; ly++) for (let lx = 0; lx < TS; lx++) {
          const gx = x * TS + lx, gy = -(y + 1) * TS + ly;
          // ragged outer edge
          const rag = hash2(S + 40, gx, gy) < 0.5;
          if ((eu && ly === 0 && rag) || (ed && ly === 7 && rag) || (el && lx === 0 && rag) || (er && lx === 7 && rag)) continue;
          let v = m.f(S, gx, gy);
          if ((eu && ly <= 1) || (ed && ly >= 6) || (el && lx <= 1) || (er && lx >= 6)) v -= 0.9;
          put(wd, x * TS + lx, tyPx + ly, r[quant(v, r.length, gx, gy)]);
        }
      }
      // ---------- front layer ----------
      if (isSolid(t)) {
        const eu = !sol(x, y + 1), ed = !sol(x, y - 1), el = !sol(x - 1, y), er = !sol(x + 1, y);
        const roof = t >= TILE.ROOF_A && t <= TILE.ROOF_C;
        const earthy = (k) => k === TILE.STONE || k === TILE.DIRT;
        const nb = [world.get(x - 1, y), world.get(x + 1, y), world.get(x, y + 1), world.get(x, y - 1)];
        const grass = t === TILE.DIRT && eu;
        const r0 = RAMPS[MAT[t].r];
        const moss = t === TILE.STONE && eu && fbm(S + 41, x / 3, y / 3, 2) > 0.5;
        for (let ly = 0; ly < TS; ly++) for (let lx = 0; lx < TS; lx++) {
          const gx = x * TS + lx, gy = -(y + 1) * TS + ly;
          if (roof && eu && el && lx + ly < 7) continue;
          if (roof && eu && er && ly < lx) continue;
          // blend stone/dirt across tile borders
          let mt = t;
          if (earthy(t)) {
            const dists = [lx, 7 - lx, ly, 7 - ly];
            for (let k = 0; k < 4; k++) if (earthy(nb[k]) && nb[k] !== t && dists[k] < 2 && fbm(S + 46 + k, gx / 2, gy / 2, 2) < (2 - dists[k]) / 3.2) mt = nb[k];
          }
          const m = MAT[mt], r = RAMPS[m.r];
          let cd = 99;
          if (eu && el) cd = Math.min(cd, lx + ly);
          if (eu && er) cd = Math.min(cd, 7 - lx + ly);
          if (ed && el) cd = Math.min(cd, lx + 7 - ly);
          if (ed && er) cd = Math.min(cd, 14 - lx - ly);
          if (!roof && cd <= 1) continue;
          let v = m.f(S, gx, gy);
          if (eu) { if (ly === 0) v += 2; else if (ly === 1) v += 1; }
          if (el && lx === 0) v += 0.8;
          if (er && lx === 7) v -= 1.4;
          if (ed) { if (ly === 7) v = 0; else if (ly === 6) v -= 1.2; }
          if (!roof && cd === 2) v = Math.min(v, 0.5);
          if (roof && eu && el && lx + ly <= 8) v = lx + ly === 7 ? 5.5 : 4.5;
          if (roof && eu && er && ly - lx <= 1) v = ly === lx ? 4.6 : 3.8;
          let rgb = r[quant(v, r.length, gx, gy)];
          if (grass || moss) {
            const depth = (grass ? 2 : 1) + Math.floor(hash2(S + 42, gx, 0) * (grass ? 3 : 2.5));
            if (ly < depth) {
              const gr = grass ? RAMPS.grass : RAMPS.moss;
              const gv = (ly === 0 ? 4.2 : ly === 1 ? 3.2 : 2.2) - (ly === depth - 1 ? 1 : 0) + (hash2(S + 43, gx, gy) - 0.5);
              rgb = gr[quant(gv, gr.length, gx, gy)];
            }
          }
          put(fd, x * TS + lx, tyPx + ly, rgb);
        }
        // grass blades & tiny flowers into the air above
        if ((grass || moss) && !sol(x, y + 1)) {
          for (let lx = 0; lx < TS; lx++) {
            const gx = x * TS + lx, h = hash2(S + 44, gx, y);
            const bh = grass ? Math.floor(h * h * 5) : (h > 0.7 ? 1 : 0);
            const gr = grass ? RAMPS.grass : RAMPS.moss;
            for (let k = 1; k <= bh; k++) put(fd, x * TS + lx, tyPx - k, gr[Math.min(gr.length - 1, 2 + (k & 1) + (k === bh ? 1 : 0))]);
            if (grass && h > 0.965) {
              const fc = FLOWER_COLORS[Math.floor(hash2(S + 45, gx, y) * FLOWER_COLORS.length)];
              put(fd, x * TS + lx, tyPx - bh - 1, fc);
              put(fd, x * TS + lx - 1, tyPx - bh, fc.map(v => v * 0.7));
              put(fd, x * TS + lx + 1, tyPx - bh, fc.map(v => v * 0.7));
            }
          }
        }
      }
    }
  }
  wctx.putImageData(wimg, 0, 0);
  fctx.putImageData(fimg, 0, 0);

  // facade decor drawn on the wall layer
  const toPx = (x, y) => [x * TS, (base + CHUNK_H - 1 - y) * TS];
  const mine = world.decor.filter(d => world.chunkOf(d.y) === c);
  for (const d of mine) if (d.kind === 'frame') drawFrame(wctx, d, toPx);
  for (const d of mine) {
    const [px, py] = toPx(d.x, d.y);
    if (d.kind === 'window') drawWindow(wctx, px, py - TS, d);
    else if (d.kind === 'door') drawDoor(wctx, px, py - 2 * TS, d);
    else if (d.kind === 'flowerbox') drawFlowerbox(wctx, px, py, d);
    else if (d.kind === 'supports') drawSupports(fctx, px, py, d);
    else if (d.kind === 'rope') drawRope(fctx, d, toPx);
    else if (d.kind === 'broken') drawBroken(fctx, px, py, d);
    else if (d.kind === 'bracket') drawBracket(fctx, px, py, d);
    else if (d.kind === 'lamppost') drawLamppost(fctx, px, py);
  }

  // soft drop shadow of front tiles onto the walls (depth)
  const sh = createCanvas(W, H), sctx = sh.getContext('2d');
  sctx.drawImage(frontC, 0, 0);
  sctx.globalCompositeOperation = 'source-in';
  sctx.fillStyle = '#05030d'; sctx.fillRect(0, 0, W, H);
  wctx.globalCompositeOperation = 'source-atop';
  wctx.globalAlpha = 0.55; wctx.drawImage(sh, 2, 3);
  wctx.globalAlpha = 0.3; wctx.drawImage(sh, 4, 6);
  wctx.globalAlpha = 1; wctx.globalCompositeOperation = 'source-over';
  return { wall: wallC, front: frontC };
}

// ---------- pixel helpers for decor ----------
const css = (rgb, a = 1) => `rgba(${rgb[0] | 0},${rgb[1] | 0},${rgb[2] | 0},${a})`;
function px(ctx, x, y, rgb, w = 1, h = 1) { ctx.fillStyle = css(rgb); ctx.fillRect(x, y, w, h); }

function drawWindow(ctx, x, y, d) {
  const T = RAMPS.wood, hue = WINDOW_HUES[d.hue];
  // outer frame 16x16 with 1px shadow
  px(ctx, x + 1, y + 1, [10, 6, 14], 14, 15);
  px(ctx, x + 1, y + 1, T[1], 14, 14);
  px(ctx, x + 2, y + 2, T[3], 12, 1); px(ctx, x + 2, y + 2, T[3], 1, 12);
  // glass
  const gx = x + 3, gy = y + 3, gw = 10, gh = 10;
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    let c;
    if (d.lit) {
      const v = 3.6 - j * 0.22 + (i + j < 5 ? 0.8 : 0) - (i === 0 || j === 0 ? 0.6 : 0);
      c = hue[Math.max(0, Math.min(4, Math.floor(v + bayer(i, j) * 0.6)))];
    } else {
      const v = 1.2 + (i - j > 3 && i - j < 6 ? 1.3 : 0);
      c = [[12, 14, 40], [24, 30, 72], [50, 70, 130], [110, 140, 200]][Math.min(3, Math.floor(v + bayer(i, j) * 0.5))];
    }
    px(ctx, gx + i, gy + j, c);
  }
  // silhouette inside lit windows: curtains / plant / cat
  if (d.lit) {
    const sil = hue[0];
    if (d.v < 0.33) { px(ctx, gx, gy, sil, 2, 10); px(ctx, gx + 8, gy, sil, 2, 10); px(ctx, gx + 2, gy, sil, 1, 4); px(ctx, gx + 7, gy, sil, 1, 4); }
    else if (d.v < 0.66) { px(ctx, gx + 1, gy + 7, sil, 3, 3); px(ctx, gx + 1, gy + 5, sil, 1, 2); px(ctx, gx + 3, gy + 4, sil, 1, 3); px(ctx, gx + 2, gy + 6, sil, 1, 1); }
    else { px(ctx, gx + 6, gy + 7, sil, 3, 3); px(ctx, gx + 6, gy + 6, sil, 1, 1); px(ctx, gx + 8, gy + 6, sil, 1, 1); px(ctx, gx + 9, gy + 8, sil, 1, 2); }
  }
  // mullions
  px(ctx, gx + 4, gy, T[2], 2, gh); px(ctx, gx, gy + 4, T[2], gw, 2);
  px(ctx, gx + 4, gy, T[4], 1, gh); px(ctx, gx, gy + 4, T[4], gw, 1);
  // sill
  px(ctx, x, y + 14, T[5], 16, 1); px(ctx, x, y + 15, T[2], 16, 1);
  // shutters
  if (d.v > 0.5) {
    const sc = d.v > 0.75 ? RAMPS.roofA : RAMPS.roofB;
    for (const sx of [x - 2, x + 15]) { px(ctx, sx, y + 2, sc[2], 3, 12); px(ctx, sx, y + 2, sc[4], 3, 1); for (let k = 0; k < 4; k++) px(ctx, sx, y + 4 + k * 3, sc[1], 3, 1); }
  }
}

function drawFrame(ctx, d, toPx) {
  const T = RAMPS.wTimber, Wd = RAMPS.wood;
  const x0 = d.x * TS, x1 = (d.x1 + 1) * TS, yTop = toPx(d.x, d.y1)[1], yBot = toPx(d.x, d.y)[1] + TS;
  const beamH = (x, y, w) => { px(ctx, x, y, T[1], w, 3); px(ctx, x, y, T[3], w, 1); px(ctx, x, y + 3, [8, 4, 10], w, 1); };
  const beamV = (x, y, h) => { px(ctx, x, y, T[2], 3, h); px(ctx, x, y, T[4], 1, h); px(ctx, x + 3, y, [8, 4, 10], 1, h); };
  if (d.brick) {
    // stone quoins on the corners + lintels
    for (let y = yTop; y < yBot; y += 4) {
      const wide = ((y - yTop) >> 2) & 1;
      for (const qx of [x0, x1 - (wide ? 6 : 4)]) { px(ctx, qx, y, RAMPS.cobble[3], wide ? 6 : 4, 3); px(ctx, qx, y, RAMPS.cobble[5], wide ? 6 : 4, 1); px(ctx, qx, y + 3, RAMPS.cobble[1], wide ? 6 : 4, 1); }
    }
    beamH(x0, yBot - 4, x1 - x0);
    return;
  }
  beamH(x0, yTop, x1 - x0); beamH(x0, yBot - 4, x1 - x0);
  beamV(x0, yTop, yBot - yTop); beamV(x1 - 4, yTop, yBot - yTop);
  const winTop = toPx(0, d.winY + 1)[1] - 2, winBot = toPx(0, d.winY)[1] + TS + 1;
  if (winTop - 4 > yTop + 4) beamH(x0, winTop - 4, x1 - x0);
  beamH(x0, winBot, x1 - x0);
  // posts between windows and diagonal braces in empty panels
  const posts = [x0];
  for (let i = 0; i + 1 < d.wins.length; i++) posts.push(Math.round(((d.wins[i] + 2) * TS + d.wins[i + 1] * TS) / 2) - 1);
  posts.push(x1 - 4);
  for (const p of posts.slice(1, -1)) beamV(p, yTop, yBot - yTop);
  const pY0 = winBot + 4, pY1 = yBot - 4;
  if (pY1 - pY0 >= 5) for (let i = 0; i + 1 < posts.length; i++) {
    const a = posts[i] + 4, b = posts[i + 1], h = pY1 - pY0;
    for (let k = 0; k < b - a; k++) {
      const yy = pY0 + Math.round((k / (b - a)) * (h - 1));
      px(ctx, a + k, yy, T[3], 1, 2); px(ctx, a + k, pY1 - 1 - (yy - pY0), T[2], 1, 2);
    }
  }
}

function drawDoor(ctx, x, y, d) {
  const T = RAMPS.wood;
  // arched opening 14x24 in a stone frame
  const W = 14, H = 23;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const ax = i - (W - 1) / 2, top = j < 6 && ax * ax + (6 - j) * (6 - j) * 1.4 > 50;
    if (top) continue;
    const frame = i === 0 || i === W - 1 || (j < 7 && ax * ax + (6 - j) * (6 - j) * 1.4 > 30);
    let c;
    if (frame) c = RAMPS.cobble[(i + j) % 3 === 0 ? 3 : 4];
    else { const plank = (i - 1) % 4 === 3; c = plank ? T[1] : T[2 + ((hash2(7, i >> 2, j) * 2) | 0)]; if (j === 1 || i === 1) c = T[1]; }
    px(ctx, x + 1 + i, y + j, c);
  }
  // hinges, handle, step
  px(ctx, x + 3, y + 8, [40, 36, 50], 6, 1); px(ctx, x + 3, y + 16, [40, 36, 50], 6, 1);
  px(ctx, x + 10, y + 13, [255, 210, 110], 1, 2); px(ctx, x + 11, y + 13, [150, 100, 40], 1, 2);
  px(ctx, x - 1, y + H, RAMPS.cobble[4], W + 4, 1); px(ctx, x - 1, y + H + 1, RAMPS.cobble[2], W + 4, 1);
  // little house number plate
  px(ctx, x + 6, y + 3, [230, 200, 120], 3, 2); px(ctx, x + 7, y + 3, [120, 70, 30], 1, 2);
}

function drawFlowerbox(ctx, x, y, d) {
  const T = RAMPS.wood;
  px(ctx, x, y + 2, T[1], 12, 4); px(ctx, x, y + 2, T[4], 12, 1); px(ctx, x + 1, y + 4, T[2], 10, 1);
  for (let i = 0; i < 12; i++) {
    const h = 1 + Math.floor(hash2(13, i + (d.v * 100 | 0), 0) * 3);
    px(ctx, x + i, y + 2 - h, RAMPS.grass[2 + (i & 1)], 1, h);
    if (i % 3 === 1) {
      const fc = FLOWER_COLORS[(i + Math.floor(d.v * 5)) % FLOWER_COLORS.length];
      px(ctx, x + i, y + 1 - h, fc); px(ctx, x + i - 1, y + 2 - h, fc.map(v => v * 0.75)); px(ctx, x + i + 1, y + 2 - h, fc.map(v => v * 0.75));
    }
  }
}

function drawSupports(ctx, x, y, d) {
  const T = RAMPS.wood;
  const w = d.w * TS;
  for (let k = 0; k < 2; k++) {
    const sx = d.side === 0 ? x + 4 + k * Math.floor(w / 2) : x + w - 4 - k * Math.floor(w / 2);
    for (let i = 0; i < 12; i++) {
      const xx = d.side === 0 ? sx - i : sx + i;
      px(ctx, xx, y + i - 1, T[3], 2, 2); px(ctx, xx, y + i - 1, T[5], 1, 1);
    }
  }
  // cross beam under slab
  px(ctx, x, y, T[1], w, 2); px(ctx, x, y, T[3], w, 1);
}

function drawRope(ctx, d, toPx) {
  const [x0, y0] = toPx(d.x, d.y);
  const [x1] = toPx(d.x1, d.y);
  if (x1 <= x0) return;
  const T = RAMPS.wood;
  // posts
  for (const p of [x0 + 1, x1 + 5]) { px(ctx, p, y0 + 1, T[1], 3, 7); px(ctx, p, y0 + 1, T[4], 1, 7); px(ctx, p, y0, T[5], 3, 1); }
  // sagging rope
  const span = x1 + 6 - (x0 + 2);
  for (let i = 0; i <= span; i++) {
    const t = i / span, sag = Math.sin(t * Math.PI) * Math.min(4, span / 10);
    px(ctx, x0 + 2 + i, y0 + 2 + Math.round(sag), (i & 1) ? [196, 160, 110] : [150, 110, 70]);
  }
}

function drawBroken(ctx, x, y, d) {
  const T = RAMPS.wood;
  const dir = d.flip ? -1 : 1, ex = d.flip ? x : x + TS - 1;
  for (let k = 0; k < 4; k++) {
    const len = 1 + Math.floor(hash2(14, x, k) * 4);
    for (let i = 1; i <= len; i++) px(ctx, ex + dir * i, y + k * 2 + (i > 2 ? 1 : 0), T[k === 0 ? 5 : 3 - (i & 1)]);
  }
}

function drawBracket(ctx, x, y, d) {
  const iron = [[30, 26, 40], [70, 64, 90], [120, 112, 150]];
  const left = d.side === 0;
  const bx = left ? x - 2 : x + TS - 4;
  px(ctx, bx, y - 3, iron[1], 6, 1);
  for (let i = 0; i < 5; i++) px(ctx, left ? bx + i : bx + 5 - i, y - 3 + i, iron[0]);
  px(ctx, left ? x - 3 : x + TS + 1, y - 5, iron[2], 2, 4);
}

function drawLamppost(ctx, x, y) {
  const iron = [[22, 20, 34], [48, 44, 70], [92, 86, 120], [140, 134, 170]];
  const cx = x + 3;
  // base
  px(ctx, cx - 3, y + 5, iron[0], 8, 3); px(ctx, cx - 2, y + 4, iron[1], 6, 1); px(ctx, cx - 3, y + 5, iron[2], 8, 1);
  // pole up to lantern at tile y+3 (3 tiles up)
  px(ctx, cx, y - 3 * TS + 6, iron[1], 2, 3 * TS); px(ctx, cx, y - 3 * TS + 6, iron[3], 1, 3 * TS);
  for (let k = 0; k < 3; k++) px(ctx, cx - 1, y - k * 7 - 2, iron[2], 4, 1);
}
