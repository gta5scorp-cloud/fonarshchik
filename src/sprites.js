// Pixel sprites and animated world decoration (lanterns, plants, crystals, signs, garlands, firefly).
import { TS } from './tiles.js';
import { isSolid } from './world.js';
import { LANTERN_RGB, FLOWER_COLORS, MUSHROOM_HUES, RAMPS } from './palette.js';
import { hash2 } from './rng.js';

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const shade = (c, k) => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];
const tint = (c, w, k) => [c[0] + (w[0] - c[0]) * k, c[1] + (w[1] - c[1]) * k, c[2] + (w[2] - c[2]) * k];
const WHITE = [255, 255, 240];

// Build a canvas from string art. key maps chars -> rgb (or [rgb, alpha]).
const cache = new Map();
export function art(id, rows, key) {
  let c = cache.get(id);
  if (c) return c;
  c = mk(rows[0].length, rows.length);
  const g = c.getContext('2d');
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    const v = key[ch]; if (!v) return;
    const [rgb, a] = Array.isArray(v[0]) ? v : [v, 1];
    g.fillStyle = css(rgb, a); g.fillRect(x, y, 1, 1);
  }));
  cache.set(id, c);
  return c;
}

const spriteCache = new Map();
function cached(key, w, h, fn) {
  let c = spriteCache.get(key);
  if (!c) { c = mk(w, h); fn(c.getContext('2d')); spriteCache.set(key, c); }
  return c;
}

const IRON = { o: [40, 34, 56], I: [62, 54, 86], i: [120, 110, 150], h: [170, 160, 200] };

const LANTERN_ROWS = [
  '...o...',
  '..oho..',
  '.IIIII.',
  'IihhhiI',
  '.I...I.',
  '.IgcgI.',
  '.IcFcI.',
  '.IcWcI.',
  '.IgcgI.',
  'IIiiiII',
  '.IIIII.',
  '..I.I..',
];
// Great lantern: a tall ornate brass lamp (save point), 11x16
const GREAT_ROWS = [
  '....oho....',
  '...IIIII...',
  '..IiiiiiI..',
  '.IIIIIIIII.',
  '.IgcccccgI.',
  '.IcgcFcgcI.',
  '.IccFWFccI.',
  '.IcFWWWFcI.',
  '.IccFWFccI.',
  '.IcgcFcgcI.',
  '.IgcccccgI.',
  '.IIIIIIIII.',
  '..IiiiiiI..',
  '...IIIII...',
  '....III....',
  '....I.I....',
];
export function greatLanternSprite(lit, flick) {
  const base = LANTERN_RGB.amber;
  const key = { ...IRON, i: [200, 150, 70], I: [120, 84, 50], h: [160, 120, 60] };
  if (lit) { key.g = tint(base, WHITE, 0.15); key.c = tint(base, WHITE, 0.4); key.F = tint(base, WHITE, 0.7 + flick * 0.1); key.W = WHITE; }
  else { key.g = shade(base, 0.2); key.c = shade(base, 0.26); key.F = shade(base, 0.32); key.W = shade(base, 0.38); }
  return art(`great:${lit}:${flick}`, GREAT_ROWS, key);
}

export function lanternSprite(color, lit, flick) {
  const base = LANTERN_RGB[color];
  const key = { ...IRON };
  if (lit) {
    key.g = tint(base, WHITE, 0.15); key.c = tint(base, WHITE, 0.45); key.F = tint(base, WHITE, 0.75 + flick * 0.1); key.W = WHITE;
    key['.'] = null;
  } else {
    key.g = shade(base, 0.22); key.c = shade(base, 0.3); key.F = shade(base, 0.35); key.W = shade(base, 0.4);
  }
  return art(`lan:${color}:${lit}:${flick}`, LANTERN_ROWS.map((r, y) => y === 4 && lit ? '.IgggI.' : r), key);
}

const FIREFLY = [
  ['.ww...ww.', 'wWw...wWw', '.wwcccww.', '..cyyyc..', '.cyeyeyc.', '.cyyyyyc.', '..cyyyc..', '...coc...', '....o....'],
  ['.........', '.........', 'wwwcccwww', 'wWcyyycWw', '.cyeyeyc.', '.cyyyyyc.', '..cyyyc..', '...coc...', '....o....'],
];
export function drawFirefly(ctx, x, y, t, rgb = [255, 200, 100]) {
  const f = Math.floor(t * 12) % 2;
  const blink = (t % 3.2) < 0.12;
  const key = { w: [[190, 240, 255], 0.7], W: [[240, 255, 255], 0.9], c: tint(rgb, [255, 120, 40], 0.35), y: tint(rgb, WHITE, 0.75), e: blink ? tint(rgb, WHITE, 0.75) : [60, 30, 40], o: rgb };
  const spr = art(`ff:${f}:${blink}:${rgb.join()}`, FIREFLY[f], key);
  ctx.drawImage(spr, Math.round(x - 4), Math.round(y - 4 + (f ? 0 : -0)));
}

// ---------- world decoration ----------
function swayAt(x, y, t, wind) { return Math.sin(t * 2.1 + x * 0.35 + y * 0.2) * 0.8 + wind; }

export function drawDecor(ctx, world, cam, view, t, pass, wind = 0) {
  const top = Math.floor(-cam.y / TS) + 2, bot = Math.floor(-(cam.y + view.h) / TS) - 4;
  const lx = Math.floor(cam.x / TS) - 30, rx = Math.floor((cam.x + view.w) / TS) + 2;
  const ox = -Math.round(cam.x), oy = -Math.round(cam.y);
  const P = (tx, ty) => [tx * TS + ox, -(ty + 1) * TS + oy]; // top-left of tile on screen
  for (const d of world.decor) {
    if (d.y > top || d.y < bot || d.x < lx || d.x > rx) continue;
    const [px, py] = P(d.x, d.y);
    switch (d.kind) {
      case 'tuft': if (pass === 'base') drawTuft(ctx, px, py, d, t, wind); break;
      case 'flower': if (pass === 'base') drawFlower(ctx, px, py, d, t, wind); break;
      case 'vine': if (pass === 'base') drawVine(ctx, px, py, d, t, wind); break;
      case 'mushroom': drawMushroom(ctx, px, py, d, t, pass); break;
      case 'crystal': drawCrystal(ctx, px, py, d, t, pass); break;
      case 'sign': if (pass === 'base') drawSign(ctx, px, py, d, t, wind); break;
      case 'garland': drawGarland(ctx, world, d, P, t, pass, wind); break;
      case 'laundry': if (pass === 'base') drawLaundry(ctx, d, P, t, wind); break;
      case 'vane': if (pass === 'base') drawVane(ctx, px, py, d, t, wind); break;
      case 'pigeon': if (pass === 'base') drawPigeon(ctx, px, py, d, t); break;
      case 'gear': if (pass === 'wall') drawGear(ctx, px + 4, py + 4, d, t); break;
    }
  }
  for (const l of world.lanterns) {
    if (l.y > top || l.y < bot || l.x < lx || l.x > rx) continue;
    const [px, py] = P(l.x, l.y);
    if (l.great) {
      const flick = Math.floor((Math.sin(t * 9 + l.t * 9) + 1) * 1.5);
      if ((pass === 'base') !== l.lit) ctx.drawImage(greatLanternSprite(l.lit, flick), px - 2, py - 7);
      continue;
    }
    const hang = l.mount === 'tile' && isSolid(world.get(l.x, l.y + 1));
    const sw = hang ? Math.round(Math.sin(t * 1.7 + l.t) * 0.6 + wind * 0.6) : 0;
    if (pass === 'base') {
      if (hang) { ctx.fillStyle = css(IRON.I); ctx.fillRect(px + 3, py, 1, 2); }
      if (!l.lit) ctx.drawImage(lanternSprite(l.color, false, 0), px + sw, py + (hang ? 1 : -4));
    } else if (!l.lit) {
      // unlit lanterns twinkle so they read as targets
      const a = 0.5 + 0.45 * Math.sin(t * 4 + l.t * 5);
      const cx = px + sw + 3, cy = py + (hang ? 1 : -4) + 4, r = 5 + Math.round(a * 2);
      ctx.fillStyle = `rgba(255,236,170,${a})`;
      ctx.fillRect(cx, cy - r, 1, 3); ctx.fillRect(cx, cy + r - 2, 1, 3); ctx.fillRect(cx - r, cy, 3, 1); ctx.fillRect(cx + r - 2, cy, 3, 1);
      ctx.fillStyle = `rgba(255,220,140,${a * 0.5})`;
      ctx.fillRect(cx - 1, cy - 2, 3, 5); ctx.fillRect(cx - 2, cy - 1, 5, 3);
    } else {
      const flick = Math.floor((Math.sin(t * 11 + l.t * 9) + 1) * 1.5);
      ctx.drawImage(lanternSprite(l.color, true, flick), px + sw, py + (hang ? 1 : -4));
    }
  }
}

function drawTuft(ctx, x, y, d, t, wind) {
  const s = swayAt(d.x, d.y, t, wind);
  const g = RAMPS.grass;
  for (let i = 0; i < 5; i++) {
    const h = 3 + Math.floor(hash2(3, d.x * 7 + i, d.y) * 4), bx = x + 1 + i + (i > 2 ? 1 : 0);
    for (let k = 0; k < h; k++) {
      const off = Math.round(s * (k / h) * (i % 2 ? 1 : 0.7));
      ctx.fillStyle = css(g[Math.min(5, 2 + (k > h / 2 ? 1 : 0) + (k === h - 1 ? 1 : 0))]);
      ctx.fillRect(bx + off, y + 7 - k, 1, 1);
    }
  }
}

function drawFlower(ctx, x, y, d, t, wind) {
  const s = swayAt(d.x, d.y, t, wind);
  const h = 4 + Math.floor(d.v * 4), c = FLOWER_COLORS[d.hue];
  const g = RAMPS.grass;
  for (let k = 0; k < h; k++) { ctx.fillStyle = css(g[2]); ctx.fillRect(x + 3 + Math.round(s * k / h), y + 7 - k, 1, 1); }
  ctx.fillStyle = css(g[3]); ctx.fillRect(x + 2, y + 5, 1, 1); ctx.fillRect(x + 4, y + 4, 1, 1);
  const hx = x + 3 + Math.round(s), hy = y + 7 - h;
  ctx.fillStyle = css(shade(c, 0.7)); ctx.fillRect(hx - 1, hy, 3, 1); ctx.fillRect(hx, hy - 1, 1, 3);
  ctx.fillStyle = css(c); ctx.fillRect(hx - 1, hy - 1, 1, 1); ctx.fillRect(hx + 1, hy - 1, 1, 1);
  ctx.fillStyle = css([255, 240, 160]); ctx.fillRect(hx, hy, 1, 1);
}

function drawVine(ctx, x, y, d, t, wind) {
  const len = d.len * TS - 2, g = RAMPS.grass;
  const bx = x + 2 + Math.floor(d.v * 4);
  for (let k = 0; k < len; k++) {
    const s = Math.round((Math.sin(t * 1.6 + d.x + k * 0.15) * 0.8 + wind * 0.8) * (k / len) * 2 + Math.sin(k * 0.7) * 0.6);
    ctx.fillStyle = css(g[1 + (k % 3 === 0 ? 1 : 0)]); ctx.fillRect(bx + s, y + k, 1, 1);
    if (k % 3 === 1) { const side = (k >> 1) % 2 ? 1 : -1; ctx.fillStyle = css(g[3]); ctx.fillRect(bx + s + side, y + k, 1, 1); ctx.fillStyle = css(g[4]); ctx.fillRect(bx + s + side * 2, y + k - 1, 1, 1); }
    if (k % 9 === 7 && d.v > 0.4) { ctx.fillStyle = css(FLOWER_COLORS[(d.x + k) % 5]); ctx.fillRect(bx + s - 1, y + k, 1, 1); }
  }
}

function drawMushroom(ctx, x, y, d, t, pass) {
  const H = MUSHROOM_HUES[d.hue];
  const big = d.v > 0.5, cx = x + 3, base = y + 7;
  const sh = big ? 5 : 3, cw = big ? 7 : 5, ch = big ? 3 : 2;
  if (pass === 'base') {
    ctx.fillStyle = css([200, 190, 220]); ctx.fillRect(cx, base - sh + 1, 1, sh);
    ctx.fillStyle = css([140, 130, 170]); ctx.fillRect(cx + 1, base - sh + 2, 1, sh - 1);
    if (d.v > 0.75) { ctx.fillStyle = css(H[1]); ctx.fillRect(cx - 3, base - 1, 3, 2); ctx.fillStyle = css(H[2]); ctx.fillRect(cx - 3, base - 2, 3, 1); }
    return;
  }
  const pulse = 0.8 + 0.2 * Math.sin(t * 2 + d.v * 20);
  const top = base - sh - ch + 1;
  const spr = cached(`mush:${d.hue}:${big}`, cw, ch + 1, (g) => {
    for (let j = 0; j < ch; j++) { const w = cw - (ch - 1 - j) * 2; g.fillStyle = css(H[j === 0 ? 3 : 2]); g.fillRect((cw >> 1) - (w >> 1), j, w, 1); }
    g.fillStyle = css(H[1]); g.fillRect(0, ch, cw, 1);
    g.fillStyle = css(WHITE); g.fillRect((cw >> 1) - 1, 1, 1, 1); if (big) g.fillRect((cw >> 1) + 2, Math.min(ch - 1, 2), 1, 1);
  });
  ctx.globalAlpha = pulse; ctx.drawImage(spr, cx - (cw >> 1), top); ctx.globalAlpha = 1;
}

function drawCrystal(ctx, x, y, d, t, pass) {
  if (pass !== 'emit') return;
  const H = MUSHROOM_HUES[d.hue], left = d.side === 0;
  const pulse = 0.75 + 0.25 * Math.sin(t * 1.5 + d.v * 30);
  const spr = cached(`cry:${d.hue}:${left}`, 8, 12, (g) => {
    for (const [o, len, dy] of [[0, 5, 0], [2, 4, -1], [4, 3, 1]]) for (let k = 0; k < len; k++) {
      const xx = left ? k : 7 - k, yy = 6 + dy + o - Math.floor(k * 0.7) - 1;
      g.fillStyle = css(H[k === len - 1 ? 3 : 2]); g.fillRect(xx, yy, 1, 2);
      g.fillStyle = css(H[1]); g.fillRect(xx, yy + 2, 1, 1);
    }
  });
  ctx.globalAlpha = pulse; ctx.drawImage(spr, x, y - 2); ctx.globalAlpha = 1;
}

function drawSign(ctx, x, y, d, t, wind) {
  const W = RAMPS.wood, right = d.side === 0;
  const bx = right ? x + 8 : x - 12, ang = Math.sin(t * 1.3 + d.v * 9) * 0.6 + wind;
  ctx.fillStyle = css(IRON.I); ctx.fillRect(right ? x + 6 : x - 6, y + 1, 9, 1);
  const off = Math.round(ang);
  ctx.fillStyle = css(IRON.i); ctx.fillRect(bx + 1, y + 2, 1, 2); ctx.fillRect(bx + 8, y + 2, 1, 2);
  ctx.fillStyle = css(W[1]); ctx.fillRect(bx + off, y + 4, 10, 7);
  ctx.fillStyle = css(W[3]); ctx.fillRect(bx + off + 1, y + 5, 8, 5);
  ctx.fillStyle = css(W[4]); ctx.fillRect(bx + off + 1, y + 5, 8, 1);
  // icon: mug / key / star
  const icon = Math.floor(d.v * 3), ix = bx + off + 3, iy = y + 6;
  if (icon === 0) { ctx.fillStyle = css([255, 210, 120]); ctx.fillRect(ix, iy, 3, 3); ctx.fillRect(ix + 3, iy + 1, 1, 1); ctx.fillStyle = css([255, 255, 230]); ctx.fillRect(ix, iy, 3, 1); }
  else if (icon === 1) { ctx.fillStyle = css([255, 220, 90]); ctx.fillRect(ix, iy + 1, 4, 1); ctx.fillRect(ix, iy, 1, 3); ctx.fillRect(ix + 3, iy + 2, 1, 1); }
  else { ctx.fillStyle = css([120, 230, 255]); ctx.fillRect(ix + 1, iy, 1, 3); ctx.fillRect(ix, iy + 1, 3, 1); }
}

// laundry line: a sagging cord with shirts, sheets and socks flapping in the wind
const CLOTH = [[236, 228, 210], [120, 190, 230], [240, 130, 150], [250, 210, 110], [150, 220, 150], [190, 150, 230]];
function drawLaundry(ctx, d, P, t, wind) {
  const [x0, y0] = P(d.x, d.y), [x1] = P(d.x1, d.y);
  const span = x1 + TS - x0, sag = d.sag * TS;
  if (span < 8) return;
  const yAt = (i) => y0 + 1 + Math.round(Math.sin(i / span * Math.PI) * (sag + Math.sin(t * 1.1 + d.v * 7) * 1.2));
  ctx.fillStyle = 'rgb(176,150,120)';
  for (let i = 0; i <= span; i++) ctx.fillRect(x0 + i, yAt(i), 1, 1);
  for (let i = 6, k = 0; i < span - 8; k++) {
    const kind = Math.floor(hash2(31, k, d.x) * 3), c = CLOTH[Math.floor(hash2(32, k, d.x) * CLOTH.length)];
    const w = kind === 0 ? 7 : kind === 1 ? 11 : 3, h = kind === 0 ? 7 : kind === 1 ? 9 : 5;
    const yy = yAt(i + (w >> 1));
    for (let j = 0; j < h; j++) {
      const flap = Math.round(Math.sin(t * 5 + i * 0.7 + j * 0.5) * (j / h) * (1.2 + Math.abs(wind) * 2) + wind * j * 0.35);
      const row = kind === 0 && j > 2 && j < 5 ? [0, w] : kind === 0 && j >= 5 ? [1, w - 1] : [0, w];
      ctx.fillStyle = css(shade(c, j === 0 ? 1.05 : 0.8 + 0.2 * ((i + j) % 2)));
      ctx.fillRect(x0 + i + row[0] + flap, yy + j, row[1] - row[0], 1);
      if (kind === 0 && j <= 3) { ctx.fillStyle = css(shade(c, 0.7)); ctx.fillRect(x0 + i - 2 + flap, yy + j + 1, 2, 1); ctx.fillRect(x0 + i + w + flap, yy + j + 1, 2, 1); }
    }
    ctx.fillStyle = 'rgb(120,84,50)'; ctx.fillRect(x0 + i + 1, yy - 1, 1, 2); ctx.fillRect(x0 + i + w - 2, yy - 1, 1, 2);
    i += w + 4 + Math.floor(hash2(33, k, d.x) * 6);
  }
}

// a turning gear on the clock tower's wall: pre-rendered frames over one tooth step, cached per size
const GEAR_FRAMES = 6;
function gearFrame(R, teeth, f) {
  return cached(`gear:${R}:${teeth}:${f}`, 2 * R + 3, 2 * R + 3, (g) => {
    const c = R + 1, step = Math.PI * 2 / teeth, rot = f / GEAR_FRAMES * step;
    const hole = R > 9 ? R * 0.62 : 0;
    const C = [[40, 24, 14], [92, 58, 22], [150, 104, 38], [204, 156, 62], [246, 214, 120]];
    for (let j = -R - 1; j <= R + 1; j++) for (let i = -R - 1; i <= R + 1; i++) {
      const r = Math.hypot(i, j), a = Math.atan2(j, i) - rot;
      let ph = ((a / step) % 1 + 1) % 1;
      const tooth = ph > 0.2 && ph < 0.7;
      if (r > R + 0.5 || (r > R - 2.5 && !tooth)) continue;
      let k = 2;
      const inner = hole && r < hole && r > 3.2; // a recessed web inside the rim (rotation-symmetric)
      if (r <= 3.2) k = r < 1.5 ? 0 : 4;
      else if (Math.abs(r - (hole || R - 3)) < 1) k = 1;
      // lit from the top-left
      const lit = -(i + j) / (R * 1.4);
      if (k === 2) k = lit > 0.35 ? 4 : lit > -0.15 ? 3 : lit > -0.55 ? 2 : 1;
      if (inner && k > 1) k = Math.abs(r - hole * 0.55) < 0.8 ? 3 : k - 1;
      if (r > R - 3 && tooth && lit > 0.2) k = 4;
      g.fillStyle = css(C[k]); g.fillRect(c + i, c + j, 1, 1);
    }
  });
}
function drawGear(ctx, x, y, d, t) {
  const R = d.r, step = Math.PI * 2 / d.teeth;
  // rotation as a whole number of tooth steps plus a frame within one step
  const a = t * d.sp, s = a / step, f = ((Math.floor((s % 1 + 1) % 1 * GEAR_FRAMES)) + GEAR_FRAMES) % GEAR_FRAMES;
  ctx.drawImage(gearFrame(R, d.teeth, f), Math.round(x - R - 1), Math.round(y - R - 1));
}

// weathervane: a brass arrow with a crescent, swinging with the wind
function drawVane(ctx, x, y, d, t, wind) {
  const top = y - d.h * TS + 6, cx = x + 4;
  const a = Math.sin(t * 0.9 + d.v * 10) * 0.6 + wind * 0.8;
  const len = Math.round(Math.cos(a) * 7);
  const B = [[200, 150, 70], [255, 220, 140], [120, 84, 50]];
  ctx.fillStyle = css(B[0]); ctx.fillRect(Math.min(cx, cx + len), top, Math.abs(len) + 1, 1);
  ctx.fillStyle = css(B[1]); const tip = cx + len; ctx.fillRect(tip - Math.sign(len), top - 1, 1, 3); ctx.fillRect(tip, top, 1, 1);
  ctx.fillStyle = css(B[2]); const tail = cx - Math.round(len * 0.7); ctx.fillRect(tail, top - 2, 1, 5); ctx.fillRect(tail + Math.sign(len), top - 1, 1, 3);
  // crescent above
  ctx.fillStyle = css(B[1]); ctx.fillRect(cx - 1, top - 5, 1, 3); ctx.fillRect(cx, top - 6, 2, 1); ctx.fillRect(cx, top - 2, 2, 1);
  // compass letters stub
  ctx.fillStyle = css(B[2]); ctx.fillRect(cx - 3, top + 4, 7, 1);
}

// a sleepy pigeon on a ledge that bobs and sometimes ruffles
function drawPigeon(ctx, x, y, d, t) {
  const bob = Math.sin(t * 1.5 + d.v * 20) > 0.92 ? 1 : 0, f = d.flip ? -1 : 1, bx = x + 4;
  const G = [[60, 62, 92], [96, 100, 140], [150, 156, 196], [120, 210, 190]];
  const P2 = (dx, dy, c, w = 1, h = 1) => { ctx.fillStyle = css(c); ctx.fillRect(f > 0 ? bx + dx : bx - dx - w + 1, y + 8 + dy, w, h); };
  P2(-3, -4, G[1], 6, 3); P2(-4, -3, G[0], 1, 2); P2(-2, -5, G[2], 4, 1);
  P2(2, -7 + bob, G[1], 3, 3); P2(2, -5 + bob, G[3], 2, 1); P2(5, -6 + bob, [230, 160, 90]); P2(3, -7 + bob, [20, 10, 20]);
  P2(-1, -1, [200, 120, 90], 1, 1); P2(1, -1, [200, 120, 90], 1, 1);
}

const GARLAND_COLS = [[255, 179, 71], [79, 227, 208], [255, 111, 181], [182, 255, 92]];
function drawGarland(ctx, world, d, P, t, pass, wind) {
  const [x0, y0] = P(d.x, d.y), [x1] = P(d.x1, d.y);
  const span = x1 + TS - x0, sag = d.sag * TS;
  if (pass === 'base') ctx.fillStyle = 'rgb(40,30,50)';
  else if (x0 > 400 || x1 < -10 || y0 < -60 || y0 > 1200) return;
  for (let i = 0; i <= span; i++) {
    const tt = i / span, yy = y0 + 1 + Math.round(Math.sin(tt * Math.PI) * (sag + Math.sin(t * 1.2 + d.v * 9) * 1.5 + wind * 2));
    if (pass === 'base') ctx.fillRect(x0 + i, yy, 1, 1);
    else if (i % 7 === 3) {
      const k = Math.floor(i / 7), ci = (k + Math.floor(d.v * 4)) % 4, c = GARLAND_COLS[ci];
      const spr = cached('bulb:' + ci, 3, 3, (g) => { g.fillStyle = css(c); g.fillRect(0, 0, 3, 2); g.fillRect(1, 2, 1, 1); g.fillStyle = css(tint(c, WHITE, 0.6)); g.fillRect(1, 0, 1, 1); });
      ctx.globalAlpha = 0.7 + 0.3 * Math.sin(t * 3 + k * 1.7);
      ctx.drawImage(spr, x0 + i - 1, yy + 1);
      ctx.globalAlpha = 1;
    }
  }
}

// garland bulbs as light sources (world px), sampled sparsely
export function garlandLights(world, cam, view, t) {
  const out = [];
  const top = Math.floor(-cam.y / TS) + 2, bot = Math.floor(-(cam.y + view.h) / TS) - 4;
  for (const d of world.decor) {
    if (d.kind !== 'garland' || d.y > top || d.y < bot) continue;
    if ((d.x1 + 1) * TS < cam.x - 20 || d.x * TS > cam.x + view.w + 20) continue;
    const x0 = d.x * TS, span = (d.x1 + 1) * TS - x0, y0 = -(d.y + 1) * TS + 1, sag = d.sag * TS;
    for (let i = 3, k = 0; i <= span; i += 7, k++) {
      const yy = y0 + Math.sin(i / span * Math.PI) * sag + 2;
      const c = GARLAND_COLS[(k + Math.floor(d.v * 4)) % 4];
      out.push({ x: x0 + i, y: yy, rgb: c.map(v => v / 255 * 0.55), r: 6, noMap: k % 2 === 1 });
    }
  }
  return out;
}

// Water: translucent animated layer over WATER tiles with a bright rippling surface line.
export function drawWater(ctx, world, cam, view, t) {
  const R = RAMPS.water;
  const x0 = Math.floor(cam.x / TS), x1 = Math.floor((cam.x + view.w) / TS);
  const yT = Math.floor(-cam.y / TS), yB = Math.floor(-(cam.y + view.h) / TS);
  for (let y = yB; y <= yT; y++) for (let x = x0; x <= x1; x++) {
    if (world.get(x, y) !== 9) continue;
    const sx = x * TS - Math.round(cam.x), sy = -(y + 1) * TS - Math.round(cam.y);
    const surface = world.get(x, y + 1) !== 9;
    ctx.fillStyle = `rgba(${R[3][0]},${R[3][1]},${R[3][2]},0.82)`; ctx.fillRect(sx, sy, TS, TS);
    for (let i = 0; i < TS; i++) {
      const gx = x * TS + i, wave = Math.sin(gx * 0.45 + t * 2.4) + Math.sin(gx * 0.17 - t * 1.3);
      if (surface) {
        const h = wave > 0.6 ? 0 : 1;
        ctx.fillStyle = css(R[6]); ctx.fillRect(sx + i, sy + h, 1, 1);
        ctx.fillStyle = css(R[4]); ctx.fillRect(sx + i, sy + h + 1, 1, 1);
      } else if (hash2(7, gx, y * 8 + Math.floor(t * 2)) > 0.985) { ctx.fillStyle = css(R[5]); ctx.fillRect(sx + i, sy + (gx & 7), 1, 1); }
    }
  }
}
