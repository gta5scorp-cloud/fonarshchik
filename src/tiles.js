// Per-pixel procedural rendering of world chunks into two layers (walls, front tiles).
// Patterns are computed in world pixel space, so nothing repeats from tile to tile.
import { hash2, fbm, noise2 } from './rng.js';
import { RAMPS, WINDOW_HUES, FLOWER_COLORS } from './palette.js';
import { TILE, WALL, CELL_W, CELL_H, isSolid } from './world.js';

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
// pale bone: knobbly, with dark pits and the odd skull-like pair of holes
MAT[TILE.BONE] = {
  r: 'bone', f: (S, x, y) => {
    const w = worley(S + 50, x + 0.5, y + 0.5, 5);
    if (w.d2 - w.d1 < 0.8) return 0.6;
    let v = 3.4 + w.id * 1.2 - ((x - w.fx) + (y - w.fy)) / 5;
    if (w.id > 0.9 && w.d1 > 1.2 && w.d1 < 2) v = 0.8;
    return v + (noise2(S + 51, x / 2, y / 2) - 0.5) * 0.8;
  }
};
// barricade planks: diagonal boards with nail heads, clearly breakable
MAT[TILE.PLANK] = {
  r: 'plank', f: (S, x, y) => {
    const k = ((x + y) % 6 + 6) % 6;
    if (k === 0) return 0.4;
    let v = 2.6 + (fbm(S + 52, (x - y) / 6, (x + y) / 1.5, 2) - 0.5) * 2;
    if (k === 1) v += 1;
    if (hash2(S + 53, Math.floor((x + y) / 6), Math.floor((x - y) / 5)) > 0.8 && k === 3 && ((x - y) & 7) === 0) v = 5.2;
    return v;
  }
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

MAT[TILE.SLATE] = { r: 'slate', f: (S, x, y) => roofShade(S + 70, x * 1.4 | 0, y) * 0.95 };
// verdigris copper: standing seams every few pixels, mottled patina, bright worn edges
MAT[TILE.COPPER] = {
  r: 'copper', f: (S, x, y) => {
    const ic = ((x % 5) + 5) % 5;
    let v = 3 + (fbm(S + 72, x / 5, y / 4, 3) - 0.5) * 2.4;
    if (ic === 0) v -= 1.4; else if (ic === 1) v += 0.9;
    if (hash2(S + 73, x, y) > 0.96) v += 1.5;
    return v;
  }
};
// thorny vines: twisting stems with pink spikes; the gaps are see-through (v < 0)
MAT[TILE.THORN] = {
  r: 'thorn', holes: true, f: (S, x, y) => {
    const a = Math.abs(((x + y + Math.sin(y * 0.6 + x * 0.1) * 3) % 7 + 7) % 7 - 3.5);
    const b = Math.abs(((x - y + Math.sin(x * 0.5) * 3) % 9 + 9) % 9 - 4.5);
    if (a < 1.1 || b < 1) return 2.7 + (a < 0.5 || b < 0.4 ? 1.3 : 0) + (fbm(S + 74, x / 3, y / 3, 2) - 0.5);
    if (a < 2 && hash2(S + 75, x, y) > 0.66) return 6; // thorn tip
    if (b < 1.8 && hash2(S + 76, x, y) > 0.8) return 4.6;
    return hash2(S + 77, x >> 1, y >> 1) > 0.55 ? 0.6 : -1;
  }
};
// thick cobweb: crossing silk strands over the dark, mostly see-through
MAT[TILE.WEB] = {
  r: 'web', holes: true, f: (S, x, y) => {
    const s1 = ((x + y) % 6 + 6) % 6 === 0, s2 = ((x - y) % 7 + 7) % 7 === 0, s3 = ((y % 5) + 5) % 5 === 0 && hash2(S + 78, x >> 2, y) > 0.3;
    if (s1 && s2) return 4.4;
    if (s1 || s2) return 2.8 + hash2(S + 79, x, y);
    if (s3) return 1.8;
    return hash2(S + 80, x, y) > 0.93 ? 1 : -1;
  }
};

// riveted brass girders: a bright top edge, plate seams, two rows of rivets
MAT[TILE.BRASS] = {
  r: 'brass', f: (S, x, y) => {
    const iy = ((y % 8) + 8) % 8, ix = ((x % 12) + 12) % 12;
    if (iy === 7) return 0.5;
    if (iy === 0) return 5.2;
    let v = 3.7 - iy * 0.3 + (fbm(S + 90, x / 6, y / 3, 2) - 0.5) * 1.2;
    if (ix === 0) v -= 1.6;
    if ((ix === 3 || ix === 9) && (iy === 2 || iy === 5)) v = 6;
    if ((ix === 4 || ix === 10) && (iy === 3 || iy === 6)) v -= 1;
    if (hash2(S + 91, x, y) > 0.975) v -= 1.2;
    return v;
  }
};
// ghost wall: the faint outline of a wall that is not quite there — mortar lines and a sparse
// shimmer, mostly see-through
MAT[TILE.GHOST] = {
  r: 'ghost', holes: true, f: (S, x, y) => {
    const row = Math.floor(y / 4), off = (row & 1) * 4, ir = ((y % 4) + 4) % 4, ic = ((x + off) % 8 + 8) % 8;
    const n = fbm(S + 92, x / 5, y / 5, 2);
    if (ir === 3 || ic === 7) return n > 0.33 ? 3.2 + n * 2 : -1;
    if (((x * 3 + y * 5) % 7 + 7) % 7 === 0) return 1 + n;
    return hash2(S + 93, x, y) > 0.9 ? 2 : -1;
  }
};

// blue crystal: big flat facets (Worley cells), each lit by its own angle, a bright edge, sparkles
MAT[TILE.CRYSTAL] = {
  r: 'crystal', f: (S, x, y) => {
    const w = worley(S + 95, x + 0.5, y + 0.5, 6);
    if (w.d2 - w.d1 < 0.7) return 5.4;
    let v = 1.6 + w.id * 3.2 - ((x - w.fx) * 0.6 + (y - w.fy)) / 6;
    if (hash2(S + 96, x, y) > 0.985) v = 6.5;
    return v;
  }
};
// marble blocks of the Lighthouse: pale, softly veined, thin joints
MAT[TILE.MARBLE] = {
  r: 'marble', f: (S, x, y) => {
    const row = Math.floor(y / 6), off = (row & 1) * 7, ir = ((y % 6) + 6) % 6, ic = ((x + off) % 14 + 14) % 14;
    if (ir === 5 || ic === 13) return 1.4;
    let v = 3.8 + (hash2(S + 97, Math.floor((x + off) / 14), row) - 0.5) * 0.9 + (ir === 0 ? 0.9 : 0) - ir * 0.12;
    if (Math.abs(fbm(S + 98, x / 9, y / 6, 3) - 0.5) < 0.02) v -= 1.3;
    return v;
  }
};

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
// crypt wall: big dark blocks with rows of burial niches
WMAT[WALL.CRYPT] = {
  r: 'wCrypt', f: (S, x, y) => {
    const row = Math.floor(y / 10), off = (row & 1) * 8, ir = ((y % 10) + 10) % 10, ic = ((x + off) % 16 + 16) % 16;
    if (ir === 9 || ic === 15) return 0.2;
    const cell = hash2(S + 60, Math.floor((x + off) / 16), row);
    if (cell > 0.78 && ir >= 3 && ir <= 7 && ic >= 4 && ic <= 11) return ir === 3 ? 0.3 : 0; // niche
    return 2 + (cell - 0.5) * 1.2 + (ir === 0 ? 0.7 : 0) + (noise2(S + 61, x / 2, y / 2) - 0.5) * 0.8;
  }
};
// the clock tower's panelled walls: dark wooden panels under a brass rail
WMAT[WALL.GEAR] = {
  r: 'wGear', f: (S, x, y) => {
    const ix = ((x % 12) + 12) % 12, iy = ((y % 18) + 18) % 18;
    if (iy === 0) return 4.4; if (iy === 1) return 0.1;
    if (ix === 0) return 0.3; if (ix === 1) return 3.2;
    let v = 1.9 + (fbm(S + 94, x * 1.4, y / 10, 2) - 0.5) * 1.6;
    if (ix === 2 || iy === 2) v -= 0.7; if (ix === 11 || iy === 17) v += 0.7;
    return v;
  }
};
// geode walls: dark violet stone glittering with tiny crystals
WMAT[WALL.GEODE] = {
  r: 'wGeode', f: (S, x, y) => {
    const w = worley(S + 99, x, y, 7);
    if (w.d2 - w.d1 < 0.8) return 0.3;
    let v = 1.6 + w.id * 1.6 - ((x - w.fx) + (y - w.fy)) / 10;
    if (hash2(S + 100, x, y) > 0.97) v = 4.4;
    return v;
  }
};
WMAT[WALL.MARBLE] = { r: 'wMarble', f: (S, x, y) => MAT[TILE.MARBLE].f(S + 7, x, y) * 0.8 };
const plaster = (S, x, y) => {
  let v = 2.6 + (fbm(S + 27, x / 9, y / 9, 3) - 0.5) * 1.6;
  const crack = Math.abs(fbm(S + 28, x / 14, y / 5, 2) - 0.5);
  if (crack < 0.012) v -= 1.2;
  if (hash2(S + 29, x, y) < 0.03) v -= 0.8;
  return v;
};
// attic passages: dark vertical boards with a heavy beam every few rows
WMAT[WALL.ATTIC] = {
  r: 'wAttic', f: (S, x, y) => {
    const ir = ((y % 14) + 14) % 14, ic = ((x % 5) + 5) % 5;
    if (ir < 3) return ir === 0 ? 3.6 : 2.6 - ir * 0.3;
    if (ic === 4) return 0.3;
    return 1.8 + (fbm(S + 81, x * 1.3, y / 9, 2) - 0.5) * 1.8 + (ic === 0 ? 0.5 : 0);
  }
};
WMAT[WALL.PLASTER_A] = { r: 'plasterA', f: plaster };
WMAT[WALL.PLASTER_B] = { r: 'plasterB', f: plaster };
WMAT[WALL.PLASTER_C] = { r: 'plasterC', f: plaster };

const quant = (v, n, x, y) => Math.max(0, Math.min(n - 1, Math.floor(v + 0.25 + bayer(x, y) * 0.5)));

export function renderChunk(world, cx, cy, createCanvas) {
  const W = CELL_W * TS, H = CELL_H * TS;
  const base = cy * CELL_H, X0 = cx * CELL_W, S = world.seed;
  const wallC = createCanvas(W, H), frontC = createCanvas(W, H);
  const wctx = wallC.getContext('2d'), fctx = frontC.getContext('2d');
  const wimg = wctx.createImageData(W, H), fimg = fctx.createImageData(W, H);
  const wd = wimg.data, fd = fimg.data;
  const put = (d, px, py, rgb, a = 255) => {
    if (px < 0 || py < 0 || px >= W || py >= H) return;
    const i = (py * W + px) * 4; d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; d[i + 3] = a;
  };
  const sol = (x, y) => { const k = world.get(x, y); return isSolid(k) && k !== TILE.VOID; };
  const hasWall = (x, y) => world.getWall(x, y) !== WALL.NONE;

  for (let y = base; y < base + CELL_H; y++) {
    const tyPx = (base + CELL_H - 1 - y) * TS;
    for (let x = X0; x < X0 + CELL_W; x++) {
      const lpx = (x - X0) * TS;
      const t = world.get(x, y), w = world.getWall(x, y);
      // ---------- wall layer ----------
      if (w !== WALL.NONE) {
        let m = WMAT[w], r = RAMPS[m.r];
        const earthW = w === WALL.STONE || w === WALL.DIRT;
        const eu = !hasWall(x, y + 1), ed = !hasWall(x, y - 1), el = !hasWall(x - 1, y), er = !hasWall(x + 1, y);
        const fs = sol(x, y), su = sol(x, y + 1), sd = sol(x, y - 1), sl = sol(x - 1, y), sr = sol(x + 1, y);
        for (let ly = 0; ly < TS; ly++) for (let lx = 0; lx < TS; lx++) {
          const gx = x * TS + lx, gy = -(y + 1) * TS + ly;
          // ragged outer edge
          const rag = hash2(S + 40, gx, gy) < 0.5;
          if ((eu && ly === 0 && rag) || (ed && ly === 7 && rag) || (el && lx === 0 && rag) || (er && lx === 7 && rag)) continue;
          if (earthW) { // stone and earth meet along soft natural seams, not tile squares
            const dirt = fbm(S + 31, (x + lx / 8) / 6, (y + (7 - ly) / 8) / 6, 3) > 0.58;
            m = WMAT[dirt ? WALL.DIRT : WALL.STONE]; r = RAMPS[m.r];
          }
          let v = m.f(S, gx, gy);
          if ((eu && ly <= 1) || (ed && ly >= 6) || (el && lx <= 1) || (er && lx >= 6)) v -= 0.9;
          // contact shadow: the back wall darkens where solid rock stands in front of it
          if (!fs) { const d = Math.min(su ? ly : 9, sd ? 7 - ly : 9, sl ? lx : 9, sr ? 7 - lx : 9); if (d < 4) v -= (4 - d) * 0.45; }
          else v -= 1.2;
          // depth: the back wall sits darker and cooler than the masses in front of it
          const c = r[quant(v, r.length, gx, gy)];
          put(wd, lpx + lx, tyPx + ly, [c[0] * 0.66 | 0, c[1] * 0.68 | 0, Math.min(255, c[2] * 0.78 + 6) | 0]);
        }
      }
      // ---------- front layer ----------
      if (isSolid(t) && t !== TILE.VOID) {
        const eu = !sol(x, y + 1), ed = !sol(x, y - 1), el = !sol(x - 1, y), er = !sol(x + 1, y);
        const roof = (t >= TILE.ROOF_A && t <= TILE.ROOF_C) || t === TILE.SLATE;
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
          if (!roof && cd <= 1 && !m.holes) continue;
          let v = m.f(S, gx, gy);
          if (m.holes) { if (v >= 0) put(fd, lpx + lx, tyPx + ly, r[quant(v, r.length, gx, gy)]); continue; }
          if (eu) { if (ly === 0) v += 2.6; else if (ly === 1) v += 1.4; else if (ly === 2) v += 0.4; }
          if (el) { if (lx === 0) v += 1.2; else if (lx === 1) v += 0.4; }
          if (er) { if (lx === 7) v -= 1.6; else if (lx === 6) v -= 0.6; }
          if (ed) { if (ly === 7) v = 0; else if (ly === 6) v -= 1.4; else if (ly === 5) v -= 0.5; }
          if (!eu && !ed && !el && !er) v -= 0.35; // the inside of a mass sits back, its faces stand out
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
          put(fd, lpx + lx, tyPx + ly, rgb);
        }
        // grass blades & tiny flowers into the air above
        if ((grass || moss) && !sol(x, y + 1)) {
          for (let lx = 0; lx < TS; lx++) {
            const gx = x * TS + lx, h = hash2(S + 44, gx, y);
            const bh = grass ? Math.floor(h * h * 5) : (h > 0.7 ? 1 : 0);
            const gr = grass ? RAMPS.grass : RAMPS.moss;
            for (let k = 1; k <= bh; k++) put(fd, lpx + lx, tyPx - k, gr[Math.min(gr.length - 1, 2 + (k & 1) + (k === bh ? 1 : 0))]);
            if (grass && h > 0.965) {
              const fc = FLOWER_COLORS[Math.floor(hash2(S + 45, gx, y) * FLOWER_COLORS.length)];
              put(fd, lpx + lx, tyPx - bh - 1, fc);
              put(fd, lpx + lx - 1, tyPx - bh, fc.map(v => v * 0.7));
              put(fd, lpx + lx + 1, tyPx - bh, fc.map(v => v * 0.7));
            }
          }
        }
      }
    }
  }
  // a crisp dark outline round every solid shape, drawn on the open side of its edge: masses read
  // clearly against the back walls (where grass or a prop already drew there, it is kept)
  const OUTL = [12, 6, 22];
  for (let y = base; y < base + CELL_H; y++) {
    const tyPx = (base + CELL_H - 1 - y) * TS;
    for (let x = X0; x < X0 + CELL_W; x++) {
      if (sol(x, y)) continue;
      const lpx = (x - X0) * TS, k = world.get(x, y);
      if (k === TILE.WATER) continue;
      const free = (px2, py2) => fd[((py2) * W + px2) * 4 + 3] === 0;
      if (sol(x, y - 1)) for (let lx = 0; lx < TS; lx++) if (free(lpx + lx, tyPx + 7)) put(fd, lpx + lx, tyPx + 7, OUTL, 200);
      if (sol(x, y + 1)) for (let lx = 0; lx < TS; lx++) if (free(lpx + lx, tyPx)) put(fd, lpx + lx, tyPx, OUTL, 230);
      if (sol(x - 1, y)) for (let ly = 0; ly < TS; ly++) if (free(lpx, tyPx + ly)) put(fd, lpx, tyPx + ly, OUTL, 220);
      if (sol(x + 1, y)) for (let ly = 0; ly < TS; ly++) if (free(lpx + 7, tyPx + ly)) put(fd, lpx + 7, tyPx + ly, OUTL, 220);
    }
  }
  wctx.putImageData(wimg, 0, 0);
  fctx.putImageData(fimg, 0, 0);

  // facade decor drawn on the wall layer
  // decor overlapping this chunk is drawn translated; the canvas clips it, so props spanning
  // a chunk border come out seamless
  const toPx = (x, y) => [(x - X0) * TS, (base + CELL_H - 1 - y) * TS];
  const mine = world.decor.filter(d => { const sp = d.span || 0; return d.x >= X0 - 24 - sp && d.x <= X0 + CELL_W + 4 + sp && d.y >= base - 12 - sp && d.y <= base + CELL_H + 12 + sp; });
  for (const d of mine) if (d.kind === 'frame') drawFrame(wctx, d, toPx);
  for (const d of mine) {
    const [px, py] = toPx(d.x, d.y);
    if (d.kind === 'window') drawWindow(wctx, px, py - TS, d);
    else if (d.kind === 'door') drawDoor(wctx, px, py - 2 * TS, d);
    else if (d.kind === 'flowerbox') drawFlowerbox(wctx, px, py, d);
    else if (d.kind === 'supports') drawSupports(d.len ? wctx : fctx, px, py, d);
    else if (d.kind === 'rope') drawRope(fctx, d, toPx);
    else if (d.kind === 'broken') drawBroken(fctx, px, py, d);
    else if (d.kind === 'bracket') drawBracket(fctx, px, py, d);
    else if (d.kind === 'lamppost') drawLamppost(fctx, px, py);
    else if (d.kind === 'pedestal') drawPedestal(fctx, px, py, d);
    else if (d.kind === 'well') drawWell(fctx, px, py, d);
    else if (d.kind === 'sealdoor') drawSealDoor(wctx, px, py, d);
    else if (d.kind === 'vane') drawVanePole(fctx, px, py, d);
    else if (d.kind === 'rosewin') drawRoseWindow(wctx, px + 4, py + 4, d);
    else if (d.kind === 'truss') drawTruss(fctx, px, py, d);
    else if (d.kind === 'pivot') drawPivot(fctx, px, py);
    else if (d.kind === 'spire') drawSpire(fctx, px, py, d);
    else if (d.kind === 'railing') drawRailing(fctx, d, toPx);
    else if (d.kind === 'dial') wctx.drawImage(dialCanvas(), px + 4 - DIAL_R - 6, py + 4 - DIAL_R - 6);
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
  const x0 = toPx(d.x, d.y)[0], x1 = toPx(d.x1 + 1, d.y)[0], yTop = toPx(d.x, d.y1)[1], yBot = toPx(d.x, d.y)[1] + TS;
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
  for (let i = 0; i + 1 < d.wins.length; i++) posts.push(x0 + Math.round(((d.wins[i] - d.x + 2) * TS + (d.wins[i + 1] - d.x) * TS) / 2) - 1);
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
  if (d.len) {
    // stilts: two slender posts sinking into the dusk below; an X-brace under the floor
    const H = d.len * TS + 2, posts = [x + 6, x + w - 9], a = posts[0] + 3, b = posts[1];
    const P = [[46, 30, 44], [70, 46, 58]], fade = (k) => P[0].map((v, i) => Math.round(v * (1 - k) + [26, 16, 40][i] * k));
    for (let i = 0; i <= b - a; i++) { const t = i / (b - a); px(ctx, a + i, y + 3 + Math.round(t * 18), T[1], 1, 1); px(ctx, b - i, y + 3 + Math.round(t * 18), T[1], 1, 1); }
    for (const p of posts) for (let yy = 0; yy < Math.min(H, 132); yy += 4) {
      if (yy > 84 && (yy / 4 + Math.floor((yy - 84) / 16)) % 2) continue; // thins out and melts into the dusk
      const k = Math.min(1, yy / 120); // lit under the terrace, a dark silhouette lower down
      px(ctx, p, y + yy, k < 0.3 ? T[1] : fade(k), 2, 4); if (k < 0.6) px(ctx, p + 1, y + yy, k < 0.3 ? T[3] : P[1], 1, 4);
    }
    px(ctx, x, y, T[1], w, 3); px(ctx, x, y, T[3], w, 1);
    return;
  }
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

// stone plinth with a brass rim under a Great lantern
function drawPedestal(ctx, x, y, d) {
  const S = RAMPS.stone, B = [200, 150, 70];
  const w = d.w * TS + 4, x0 = x - 2, top = y - 6;
  for (let j = 0; j < 6; j++) for (let i = (j < 2 ? 0 : 1); i < w - (j < 2 ? 0 : 1); i++) {
    const v = j === 0 ? 5 : j === 1 ? 4 : (i + j) % 4 === 0 ? 2 : 3;
    px(ctx, x0 + i, top + j, S[v]);
  }
  for (let i = 1; i < w - 1; i++) px(ctx, x0 + i, top + 1, B);
}

// stone rim around the well that leads down into the catacombs
function drawWell(ctx, x, y, d) {
  const S = RAMPS.stone, W = RAMPS.wood;
  const w = d.w * TS, top = y - 6;
  for (const [x0, x1] of [[0, 7], [w - 8, w - 1]]) for (let j = 0; j < 7; j++) for (let i = x0; i <= x1; i++) {
    const v = j === 0 ? 5 : ((i >> 2) + (j >> 1)) % 2 ? 3 : 2;
    px(ctx, x + i, top + j, S[v]);
  }
  // roof posts and a little gable over the hole
  for (let j = 0; j < 22; j++) { px(ctx, x + 2, top - j, W[3]); px(ctx, x + w - 3, top - j, W[3]); px(ctx, x + 3, top - j, W[1]); }
  for (let i = -3; i <= w + 2; i++) { const k = Math.abs(i - w / 2) / (w / 2 + 3); const yy = top - 22 - Math.round((1 - k) * 6); px(ctx, x + i, yy, RAMPS.roofC[5]); px(ctx, x + i, yy + 1, RAMPS.roofC[3]); }
  for (let i = 4; i < w - 4; i++) px(ctx, x + i, top - 16, W[2]);
  for (let j = 0; j < 9; j++) px(ctx, x + (w >> 1), top - 15 + j, [120, 110, 140]);
}

// the gate to the rooftops: a huge door standing open (the passage beyond is carved through);
// the clock-tower door: shut, banded with brass, a stopped clock face above it
function drawSealDoor(ctx, x, y, d) {
  const h = d.h * TS, w = 6 * TS, top = y - h + TS;
  const inArch = (i, j) => !(j < w / 2 && Math.hypot(i - w / 2, j - w / 2) > w / 2);
  if (!d.clock) {
    // stone arch frame, dark passage inside, two leaves folded back against the jambs
    for (let j = 0; j < h; j++) for (let i = -3; i < w + 3; i++) {
      const outer = !(j < w / 2 + 3 && Math.hypot(i - w / 2, j - w / 2 - 3) > w / 2 + 3) && j >= -3;
      if (!outer) continue;
      if (inArch(i, j) && i >= 0 && i < w) {
        const leaf = i < 5 || i >= w - 5;
        const c = leaf ? RAMPS.wood[(i % 5 === 0 || i % 5 === 4) ? 1 : 2 + ((j >> 3) & 1)] : [10 + (j > h - 6 ? 6 : 0), 6, 18];
        px(ctx, x + i, top + j, (j % 16 === 8 && leaf) ? [70, 60, 90] : c);
      } else px(ctx, x + i, top + j, RAMPS.cobble[((i >> 2) + (j >> 2)) % 2 ? 3 : 4]);
    }
    for (let k = -2; k <= 2; k++) { px(ctx, x + 2, top + h / 2 + k, [255, 120, 200]); px(ctx, x + w - 3, top + h / 2 + k, [255, 120, 200]); }
    return;
  }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (!inArch(i, j)) continue;
    const plank = (i % 12 === 0) ? 1 : 2 + ((j >> 3) + (i >> 2)) % 2;
    let c = RAMPS.wood[plank];
    if (j % 16 === 8 || i === 0 || i === w - 1) c = [200, 150, 70];
    px(ctx, x + i, top + j, c);
  }
  // clock face above the door
  const cx = x + w / 2, cy = top - 8;
  for (let j = -7; j <= 7; j++) for (let i = -7; i <= 7; i++) {
    const r = Math.hypot(i, j); if (r > 7.2) continue;
    px(ctx, cx + i, cy + j, r > 6 ? [200, 150, 70] : r > 5.2 ? [120, 84, 50] : [236, 226, 200]);
  }
  for (let k = 0; k < 5; k++) px(ctx, cx, cy - k, [40, 30, 40]);
  for (let k = 0; k < 4; k++) px(ctx, cx + k, cy + (k >> 1), [40, 30, 40]);
}

// weathervane pole on a dome (the vane itself turns in drawDecor)
function drawVanePole(ctx, x, y, d) {
  const B = [[90, 64, 40], [200, 150, 70], [255, 220, 140]];
  px(ctx, x + 3, y - d.h * TS + 8, B[0], 2, d.h * TS); px(ctx, x + 3, y - d.h * TS + 8, B[1], 1, d.h * TS);
  px(ctx, x + 2, y + 5, B[1], 4, 2); px(ctx, x + 1, y - 2, B[2], 6, 1);
  px(ctx, x + 3, y - d.h * TS + 6, B[2], 2, 2);
}

// ---------- the clock tower ----------
const BR = [[58, 34, 16], [138, 90, 30], [200, 150, 60], [255, 230, 140]];
// a round window: brass ring, iron mullions in a star across the opening
function drawRoseWindow(ctx, cx, cy, d) {
  const R = d.r * TS + 4;
  for (let j = -R - 3; j <= R + 3; j++) for (let i = -R - 3; i <= R + 3; i++) {
    const r = Math.hypot(i, j);
    if (r > R + 2.5 || r < R - 3) continue;
    const c = r > R + 1.5 ? BR[0] : r > R ? (i + j < 0 ? BR[3] : BR[1]) : r > R - 1.5 ? BR[2] : BR[0];
    px(ctx, cx + i, cy + j, c);
  }
  for (let k = 0; k < 8; k++) {
    const a = k / 8 * Math.PI * 2;
    for (let s = 3; s < R - 1; s++) px(ctx, Math.round(cx + Math.cos(a) * s), Math.round(cy + Math.sin(a) * s), [30, 22, 40]);
  }
  for (let a = 0; a < 6.283; a += 0.06) px(ctx, Math.round(cx + Math.cos(a) * R * 0.55), Math.round(cy + Math.sin(a) * R * 0.55), [30, 22, 40]);
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (i * i + j * j <= 5) px(ctx, cx + i, cy + j, i + j < 0 ? BR[3] : BR[1]);
}
// a diagonal brass brace under a girder, riveted where it meets the wall
function drawTruss(ctx, x, y, d) {
  const f = d.side ? -1 : 1, x0 = d.side ? x + 8 : x;
  for (let k = 0; k < 26; k++) {
    const bx = x0 + f * Math.round(k * 0.9), by = y + 8 + 22 - k;
    px(ctx, bx, by, BR[1], 2, 1); px(ctx, bx + (f > 0 ? 0 : 1), by, k % 6 === 2 ? BR[3] : BR[2]);
  }
  px(ctx, x0 - 1, y + 29, BR[0], 4, 3); px(ctx, x0, y + 30, BR[3]);
}
function drawPivot(ctx, x, y) {
  px(ctx, x, y, BR[0], 8, 4); px(ctx, x + 1, y, BR[2], 6, 1); px(ctx, x + 1, y + 1, BR[1], 6, 2);
  px(ctx, x + 2, y + 4, BR[0], 4, 3); px(ctx, x + 3, y + 5, BR[3], 2, 1);
}
// the back of the great clock face, seen from inside: a pale glass disc with numerals and a brass rim
export const DIAL_R = 150;
let dialC = null;
function dialCanvas() {
  if (dialC) return dialC;
  const R = DIAL_R, N = 2 * R + 13;
  dialC = (typeof document !== 'undefined') ? Object.assign(document.createElement('canvas'), { width: N, height: N }) : new OffscreenCanvas(N, N);
  const g = dialC.getContext('2d'), img = g.createImageData(N, N), dd = img.data, c0 = R + 6;
  const put = (x, y, c, a = 255) => { const i = (y * N + x) * 4; dd[i] = c[0]; dd[i + 1] = c[1]; dd[i + 2] = c[2]; dd[i + 3] = a; };
  const GL = [[40, 34, 70], [58, 50, 96], [78, 70, 124], [104, 96, 150], [140, 132, 180]];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = x - c0, dy = y - c0, r = Math.hypot(dx, dy);
    if (r > R + 6) continue;
    if (r > R) { put(x, y, r > R + 4.5 ? BR[0] : (dx + dy < 0 ? BR[3] : BR[1])); continue; }
    if (r > R - 3) { put(x, y, BR[2]); continue; }
    // frosted glass, brighter toward the top-left, in dithered steps
    let v = 2.2 - (dx + dy) / R * 0.9 + (fbm(77, x / 14, y / 14, 3) - 0.5) * 1.4 - r / R * 0.6;
    if (Math.abs(r - R * 0.78) < 1) v = 0.4;
    if (Math.abs(r - R * 0.62) < 0.6) v -= 1.2;
    put(x, y, GL[Math.max(0, Math.min(4, Math.floor(v + 0.25 + bayer(x, y) * 0.5)))]);
  }
  // twelve hour marks (numerals as stout bars, seen in mirror from the back) and minute ticks
  for (let k = 0; k < 60; k++) {
    const a = k / 60 * Math.PI * 2, hour = k % 5 === 0;
    for (let s = hour ? R * 0.8 : R * 0.86; s < R - 4; s++) for (let w = hour ? -2 : 0; w <= (hour ? 2 : 0); w++) {
      const x = Math.round(c0 + Math.cos(a) * s - Math.sin(a) * w * 0.8), y = Math.round(c0 + Math.sin(a) * s + Math.cos(a) * w * 0.8);
      put(x, y, hour ? (w < 0 ? [240, 226, 190] : [190, 170, 130]) : [150, 140, 180]);
    }
  }
  g.putImageData(img, 0, 0);
  return dialC;
}

// the sealed clock-tower door as a sprite (drawn over the tunnel it blocks), and the same door
// standing open once the pink flame melted the seal
const doorC = {};
export function sealDoorSprite(open) {
  const k = open ? 1 : 0;
  if (doorC[k]) return doorC[k];
  const h = 7, W = 6 * TS + 8, H = h * TS + 18;
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d');
  const x = 4, y = H - TS - 1;
  drawSealDoor(g, x, y, { h, clock: true });
  if (open) { // the leaves swing in: a dark hall beyond, brass-banded leaves at the jambs
    const w = 6 * TS, top = y - h * TS + TS;
    for (let j = 0; j < h * TS; j++) for (let i = 5; i < w - 5; i++) {
      if (j < w / 2 && Math.hypot(i - w / 2, j - w / 2) > w / 2) continue;
      px(g, x + i, top + j, [12 + (j > h * TS - 8 ? 8 : 0), 8, 20]);
    }
    for (const lx of [x + 1, x + w - 5]) for (let j = 6; j < h * TS; j++) px(g, lx, top + j, j % 16 === 8 ? BR[2] : RAMPS.wood[2], 4, 1);
  } else { // the wax seal with the Lighthouse stamped on it
    const sx = x + 3 * TS, sy = top0(y, h) + h * TS * 0.55;
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) if (i * i + j * j <= 17) px(g, sx + i, sy + j, i * i + j * j > 11 ? [140, 30, 60] : [200, 50, 90]);
    px(g, sx, sy - 2, [255, 170, 190], 1, 4); px(g, sx - 1, sy + 2, [255, 170, 190], 3, 1); px(g, sx - 1, sy - 3, [255, 230, 200], 3, 1);
  }
  doorC[k] = c;
  return c;
}
const top0 = (y, h) => y - h * TS + TS;

// ---------- the crystal caves and the Lighthouse ----------
const CRY = [[[20, 16, 64], [46, 74, 176], [92, 200, 232], [220, 255, 255]], [[40, 14, 64], [120, 50, 170], [210, 120, 240], [255, 230, 255]]];
// a great crystal spire growing up from a floor (or down from a ceiling): a faceted blade with a
// lit left face, a dark right face and a bright edge
function drawSpire(ctx, x, y, d) {
  const H = d.h * TS + 4, W = Math.max(3, Math.round(H / 3.2)), C = CRY[d.hue || 0], up = d.up;
  const bx = x + 4, by = up ? y + TS : y;
  for (let j = 0; j < H; j++) {
    const half = Math.round(W * (1 - j / H));
    for (let i = -half; i <= half; i++) {
      const c = i === -half || i === half ? C[0] : i < 0 ? (j % 7 === 3 ? C[3] : C[2]) : i === 0 ? C[3] : C[1];
      px(ctx, bx + i, up ? by - 1 - j : by + j, c);
    }
  }
}
// the gallery railing: iron posts and a rail along the edge of the summit
function drawRailing(ctx, d, toPx) {
  const [x0, y0] = toPx(d.x, d.y), [x1] = toPx(d.x1, d.y);
  for (let x = x0; x <= x1 + 7; x++) { px(ctx, x, y0 + 1, [40, 34, 56]); px(ctx, x, y0, [150, 140, 180]); px(ctx, x, y0 + 5, [40, 34, 56]); }
  for (let x = x0; x <= x1 + 7; x += 6) { px(ctx, x, y0, [60, 52, 80], 1, 8); px(ctx, x, y0 - 1, [200, 190, 230], 2, 1); }
}
