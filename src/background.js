// The night panorama of the city the game is set in, far to near: sky, stars, aurora, moon,
// the mountain with the Lighthouse wrapped in a vortex of Darkness (its rings light up with every
// Great lantern), the clock tower, the viaduct and the rooftops district (their windows wake with
// their districts), the houses of the Lower Town with smoking chimneys, mist between the planes.
// Drawn straight onto the device canvas at fractional offsets so the parallax glides smoothly.
import { hash2, fbm, noise2 } from './rng.js';

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => v / 16);
const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (c1, c2, t) => [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
const clamp01 = (v) => v < 0 ? 0 : v > 1 ? 1 : v;
const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

// sky stops from top (0) to bottom (1)
const SKY = [
  [0.0, [8, 6, 30]], [0.25, [20, 12, 58]], [0.5, [44, 18, 88]], [0.72, [88, 26, 110]], [0.88, [150, 40, 120]], [1.0, [220, 80, 120]],
];
function skyAt(t) {
  for (let i = 1; i < SKY.length; i++) if (t <= SKY[i][0]) {
    const [a, ca] = SKY[i - 1], [b, cb] = SKY[i];
    return mix(ca, cb, (t - a) / (b - a));
  }
  return SKY[SKY.length - 1][1];
}

// pixel buffer helper: put/get with alpha, then to a canvas
function pixbuf(w, h) {
  const c = mk(w, h), g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data;
  return {
    c, w, h, d,
    put(x, y, col, a = 255) { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= w || y >= h) return; const k = (y * w + x) * 4; d[k] = col[0]; d[k + 1] = col[1]; d[k + 2] = col[2]; d[k + 3] = a; },
    alpha(x, y) { x |= 0; y |= 0; return (x < 0 || y < 0 || x >= w || y >= h) ? 0 : d[(y * w + x) * 4 + 3]; },
    done() { g.putImageData(img, 0, 0); return c; },
  };
}

const WIN = { warm: [255, 196, 110], cyan: [110, 230, 240], pink: [255, 140, 210], lime: [200, 250, 120], white: [255, 236, 200] };
const WIN_OFF = [40, 30, 70];

export class Background {
  constructor(seed) { this.seed = seed; this.w = 0; this.h = 0; this.prog = { rings: 0, awake: {} }; this.fade = {}; }

  resize(w, h) {
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    this.sky = this._sky(w, h);
    this.stars = this._stars(w, 900);
    this.moon = this._moon();
    this.aur = mk(w, 140); this.aurCtx = this.aur.getContext('2d'); this.aurImg = this.aurCtx.createImageData(w, 140);
    this.clouds = this._clouds(w, 400);
    this.fg = this._foreground(w, 1100);
    this.far = this._far(w + 160, 290);
    this.vort = { c: mk(120, 92) }; this.vort.g = this.vort.c.getContext('2d'); this.vort.img = this.vort.g.createImageData(120, 92);
    this.mid = this._mid(820, 270);
    this.mist = this._mist(256, 34);
    this.near = null; this.nearKey = -1;
  }

  // progress: { rings: lit Great lanterns, awake: { hub: 0..1, catacombs, roofs, clock } }
  setProgress(p) { this.prog = p; }

  _sky(w, h) {
    const b = pixbuf(w, h), BANDS = 22;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const t = y / (h - 1), q = t * BANDS, i = Math.floor(q), f = q - i;
      b.put(x, y, skyAt(Math.min(1, (i + (f > bayer(x, y) ? 1 : 0)) / BANDS)));
    }
    return b.done();
  }

  _stars(w, h) {
    const list = [], S = this.seed + 300;
    const cols = [[255, 255, 255], [190, 220, 255], [255, 200, 240], [255, 240, 180], [170, 255, 240]];
    for (let i = 0; i < w * h / 380; i++) {
      const r = hash2(S, i, 3);
      list.push({ x: hash2(S, i, 1) * w, y: hash2(S, i, 2) * h, size: r > 0.97 ? 2 : r > 0.85 ? 1 : 0, c: rgb(cols[Math.floor(hash2(S, i, 4) * cols.length)]), ph: hash2(S, i, 5) * 6.28, sp: 1 + hash2(S, i, 6) * 3 });
    }
    return { list, h };
  }

  _moon() {
    const R = 13, b = pixbuf(R * 2 + 25, R * 2 + 25), cx = b.w / 2 - 0.5, cy = b.h / 2 - 0.5;
    const ramp = [[120, 110, 170], [170, 160, 210], [210, 205, 240], [240, 236, 255], [255, 252, 240]];
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
      const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
      if (d <= R) {
        let v = 3.2 - (dx + dy) / R * 0.9 - (d / R) * 0.6;
        const cr = noise2(41, x / 3.2, y / 3.2);
        if (cr > 0.68) v -= 1.2; else if (cr > 0.62) v += 0.5;
        if (d > R - 1) v -= 0.8;
        b.put(x, y, ramp[Math.max(0, Math.min(4, Math.floor(v + bayer(x, y) * 0.6)))]);
      } else {
        const a = Math.max(0, 1 - (d - R) / 12), step = Math.floor(a * 4 + bayer(x, y) * 0.8) / 4;
        b.put(x, y, [200, 170, 255], step * 70);
      }
    }
    return b.done();
  }

  // ---------- far: the mountain and the Lighthouse ----------
  _far(W, H) {
    const S = this.seed + 1500, b = pixbuf(W, H);
    const peakX = Math.floor(W * 0.6), peakY = 128;
    const bump = (x, s, k) => { const d = (x - peakX) / s; return k * Math.exp(-d * d); };
    const back = new Float32Array(W), front = new Float32Array(W);
    for (let x = 0; x < W; x++) {
      back[x] = H - 60 - 70 * fbm(S + 1, x / 52, 0, 4) - bump(x - 40, 110, 60);
      front[x] = H - 20 - 40 * fbm(S + 2, x / 34, 0, 4) - bump(x, 60, H - 20 - peakY - 26);
    }
    for (let x = peakX - 9; x <= peakX + 9; x++) front[x] = Math.min(front[x], peakY + Math.abs(x - peakX) * 0.25); // the plateau
    const ridge = (hgt, dark, lit, haze, seed) => {
      for (let x = 0; x < W; x++) for (let y = Math.max(0, Math.floor(hgt[x])); y < H; y++) {
        const facing = (hgt[Math.max(0, x - 1)] - hgt[Math.min(W - 1, x + 1)]) * -1; // rising to the right: faces the moon (left)
        const depth = y - hgt[x];
        const rim = depth < 1.5 ? 0.9 : depth < 3 && facing > 0.4 ? 0.55 : 0;
        const strata = fbm(seed, x / 9, y / 3.5, 3);
        let k = rim + (facing > 0 ? 0.18 : -0.05) + (strata - 0.5) * 0.35;
        const q = Math.floor(clamp01(k) * 4 + bayer(x, y) * 0.9) / 4;
        let col = mix(dark, lit, q);
        col = mix(col, haze, clamp01((y - (H - 40)) / 50) * 0.55);
        b.put(x, y, col);
      }
    };
    ridge(back, [34, 20, 70], [78, 54, 130], [96, 44, 120], S + 7);
    ridge(front, [22, 12, 46], [86, 60, 140], [80, 34, 104], S + 8);
    // the winding path up to the Lighthouse, with dead lanterns along it
    const path = [], pts = [];
    let px = peakX - 70, py = H - 6, dir = 1;
    while (py > peakY + 3) {
      const tx = Math.min(peakX + 26, Math.max(peakX - 60, px + dir * (24 + hash2(S, py, 1) * 18)));
      const ty = Math.max(peakY + 2, py - 8 - hash2(S, py, 2) * 5);
      const n = Math.ceil(Math.hypot(tx - px, ty - py));
      for (let i = 0; i <= n; i++) path.push([Math.round(lerp(px, tx, i / n)), Math.round(lerp(py, ty, i / n))]);
      px = tx; py = ty; dir = -dir;
      if (Math.abs(px - peakX) < 30 && py < peakY + 14) break;
    }
    for (let i = 0; i <= 10; i++) path.push([Math.round(lerp(px, peakX, i / 10)), Math.round(lerp(py, peakY + 1, i / 10))]);
    path.forEach(([x, y], i) => {
      if (y < front[x] - 1) return;
      b.put(x, y, [70, 48, 104]); if (i % 3 === 0) b.put(x, y + 1, [44, 26, 70]);
    });
    for (let i = 14; i < path.length - 6; i += Math.floor(path.length / 13)) pts.push({ x: path[i][0], y: path[i][1] - 2 });
    this.farPath = pts;
    // the Lighthouse on the plateau
    const L = this._lighthouse(b, peakX, peakY);
    this.lh = { ...L, peakX, peakY };
    return b.done();
  }

  _lighthouse(b, cx, gy) {
    const TH = 74, rings = [], outline = [38, 24, 66];
    const stone = (k, band) => { // k: 0 lit side .. 1 shaded side
      const ramp = [[226, 220, 244], [190, 182, 224], [150, 140, 196], [110, 96, 158], [78, 64, 124]];
      let i = Math.min(4, Math.floor(k * 5));
      if (band) i = Math.min(4, i + 1);
      return ramp[i];
    };
    for (let j = 0; j < TH; j++) {
      const y = gy - j, hw = lerp(8, 4.6, j / TH);
      const band = (j % 18) >= 15;
      if (j % 18 === 8) rings.push({ y, hw });
      for (let x = Math.floor(cx - hw); x <= Math.ceil(cx + hw); x++) {
        const u = (x - (cx - hw)) / (2 * hw);
        if (u < 0 || u > 1) continue;
        const edge = u < 0.08 || u > 0.92;
        const mortar = j % 3 === 0 && (x + (j >> 1)) % 4 === 0;
        let c = edge ? outline : stone(clamp01(u * 1.15 - 0.08 + bayer(x, y) * 0.12), band);
        if (mortar && !edge) c = mix(c, outline, 0.25);
        b.put(x, y, c);
      }
    }
    // door and slit windows
    for (let y = gy - 5; y <= gy; y++) for (let x = cx - 1; x <= cx + 1; x++) b.put(x, y, y === gy - 5 && x !== cx ? stone(0.7) : [26, 14, 44]);
    for (const j of [18, 34, 50, 62]) { b.put(cx - 1, gy - j, [30, 18, 52]); b.put(cx - 1, gy - j - 1, [30, 18, 52]); }
    for (const r of rings) for (let x = Math.floor(cx - r.hw) + 1; x < Math.ceil(cx + r.hw); x++) b.put(x, r.y, [70, 56, 90]); // brass rings, cold
    // gallery with a railing
    const top = gy - TH;
    for (let x = cx - 7; x <= cx + 7; x++) { b.put(x, top, [56, 44, 88]); b.put(x, top + 1, [34, 24, 58]); b.put(x, top - 1, [120, 108, 160]); }
    for (let x = cx - 7; x <= cx + 7; x += 2) for (let y = top - 4; y < top - 1; y++) b.put(x, y, [60, 48, 92]);
    for (let x = cx - 7; x <= cx + 7; x++) b.put(x, top - 4, [96, 84, 132]);
    // lantern room: iron frame, dark glass
    const lt = top - 12;
    for (let y = lt; y < top - 1; y++) for (let x = cx - 4; x <= cx + 4; x++) {
      const post = x === cx - 4 || x === cx + 4 || x === cx;
      b.put(x, y, post ? [52, 40, 82] : [24, 16, 46]);
    }
    for (let x = cx - 4; x <= cx + 4; x++) b.put(x, lt, [64, 52, 98]);
    b.put(cx - 3, lt + 2, [90, 80, 140]); b.put(cx - 3, lt + 3, [70, 60, 116]); // glass glint
    // dome and spire
    for (let k = 0; k <= 5; k++) { const hw = Math.round(Math.sqrt(25 - k * k)); for (let x = cx - hw; x <= cx + hw; x++) b.put(x, lt - 1 - k, x < cx - hw / 3 ? [110, 96, 150] : x > cx + hw / 2 ? [44, 34, 72] : [72, 60, 108]); }
    for (let y = lt - 11; y < lt - 6; y++) b.put(cx, y, [96, 86, 134]);
    b.put(cx, lt - 12, [160, 150, 200]);
    return { lensX: cx, lensY: lt + 5, rings, top: lt - 12 };
  }

  // the vortex of Darkness around the Lighthouse top: a slow spiral of dark smoke with violet rims
  _vortex(t) {
    const V = this.vort, W = V.c.width, H = V.c.height, d = V.img.data, cx = W / 2, cy = H * 0.42;
    const calm = Math.min(1, this.prog.rings / 4);
    d.fill(0);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const dx = x - cx, dy = (y - cy) * 1.9, r = Math.hypot(dx, dy);
      if (r > 58) continue;
      const a = Math.atan2(dy, dx);
      const sw = a + r * 0.075 - t * 0.35;
      const n = fbm(1777, Math.cos(sw) * 2.2 + r / 22, Math.sin(sw) * 2.2, 3);
      const arm = 0.5 + 0.5 * Math.sin(sw * 3 + n * 4);
      const ring = clamp01(1 - Math.abs(r - 30) / 26) * (r < 8 ? r / 8 : 1);
      let v = ring * (0.35 + arm * 0.65) * (n * 1.4) - 0.2 - calm * 0.25;
      if (v <= 0) continue;
      const q = Math.floor(clamp01(v * 1.6) * 4 + bayer(x, y) * 0.95) / 4;
      if (q <= 0) continue;
      const k = (y * W + x) * 4;
      const rimL = arm > 0.82 && q < 0.6;
      const col = rimL ? [150, 70, 200] : q > 0.7 ? [10, 4, 22] : q > 0.4 ? [26, 10, 48] : [60, 26, 96];
      d[k] = col[0]; d[k + 1] = col[1]; d[k + 2] = col[2]; d[k + 3] = rimL ? 200 : 110 + q * 140;
    }
    V.g.putImageData(V.img, 0, 0);
  }

  // ---------- mid: the clock tower, the viaduct, the rooftops district, crystal cliffs ----------
  _mid(W, H) {
    const S = this.seed + 2100, b = pixbuf(W, H), wins = [];
    const solid = new Uint8Array(W * H), part = new Uint8Array(W * H), owner = new Uint16Array(W * H), blds = [{ tone: 0.2, roof: null }];
    let cur = 0, curPart = 0; // owner building and part (0 body, 1 roof, 2 trim) for fills
    const fill = (x0, y0, x1, y1) => { for (let y = Math.max(0, Math.floor(y0)); y < Math.min(H, Math.ceil(y1)); y++) for (let x = Math.max(0, Math.floor(x0)); x < Math.min(W, Math.ceil(x1)); x++) { const i = y * W + x; solid[i] = 1; owner[i] = cur; part[i] = curPart; } };
    const bld = (x0, x1, top, roof) => { blds.push({ x0, x1, top, roof, tone: 0.1 + hash2(S, x0, 5) * 0.3 }); cur = blds.length - 1; curPart = 0; };
    const win = (x, y, tag, w = 2, h = 3) => wins.push({ x, y, w, h, tag, hue: Math.floor(hash2(S, x, y) * 4) });
    const ground = H - 8;
    cur = 0; fill(0, ground, W, H);
    // crystal cliffs on the left (a future district): a jagged cliff
    const cliff = [];
    bld(0, 120, ground - 120, null); blds[cur].tone = 0.05;
    for (let x = 0; x < 120; x++) { const y = ground - 26 - 80 * Math.pow(1 - x / 120, 0.7) * (0.75 + 0.25 * fbm(S + 1, x / 9, 0, 3)); cliff.push(y); fill(x, y, x + 1, ground); }
    this.crystals = [];
    for (let i = 0; i < 16; i++) { const x = 6 + Math.floor(hash2(S, i, 40) * 104); this.crystals.push({ x, y: Math.floor(cliff[x] + 6 + hash2(S, i, 41) * (ground - cliff[x] - 10)), hue: i % 3, ph: hash2(S, i, 42) * 6 }); }
    const ROOFC = [[30, 70, 84], [70, 32, 90], [92, 40, 34], [34, 84, 70], [44, 46, 86]];
    // houses: a block with floors, a roof of its own colour, a chimney, windows
    const house = (x, w, h, tag, roof = 'gable') => {
      const top = ground - h;
      bld(x, x + w, top, ROOFC[Math.floor(hash2(S, x, 3) * ROOFC.length)]);
      fill(x, top, x + w, ground);
      curPart = 2; fill(x - 1, top, x + w + 1, top + 1); curPart = 1;
      if (roof === 'gable') for (let k = 0; k <= w >> 1; k++) fill(x + k, top - 1 - k * 0.8, x + w - k, top - k * 0.8);
      else if (roof === 'dome') { blds[cur].roof = [40, 104, 84]; const r = w >> 1; for (let k = 0; k <= r; k++) { const hw = Math.round(Math.sqrt(r * r - k * k)); fill(x + r - hw, top - 1 - k, x + r + hw + 1, top - k); } fill(x + r, top - r - 7, x + r + 1, top - r - 1); }
      else if (roof === 'spire') { for (let k = 0; k < 16; k++) fill(x + (k * w) / 34, top - 1 - k, x + w - (k * w) / 34, top - k); }
      curPart = 0;
      if (hash2(S, x, 7) < 0.6 && roof !== 'dome') fill(x + 2, top - 7, x + 4, top);
      for (let wy = top + 4; wy < ground - 5; wy += 7) for (let wx = x + 2; wx < x + w - 3; wx += 4) if (hash2(S, wx, wy) < 0.6) win(wx, wy, tag);
      return top;
    };
    // clock tower
    const ctX = 170, ctW = 28, ctTop = 96;
    bld(ctX - 4, ctX + ctW + 4, ctTop, [84, 44, 40]); blds[cur].tone = 0.3; blds[cur].floors = 12;
    fill(ctX, ctTop, ctX + ctW, ground);
    fill(ctX - 4, ctTop + 40, ctX, ground); fill(ctX + ctW, ctTop + 40, ctX + ctW + 4, ground); // buttresses
    curPart = 2; fill(ctX - 2, ctTop, ctX + ctW + 2, ctTop + 3); fill(ctX - 1, ctTop + 32, ctX + ctW + 1, ctTop + 34);
    curPart = 1; for (let k = 0; k < 28; k++) fill(ctX + k * ctW / 58, ctTop - k, ctX + ctW - k * ctW / 58, ctTop - k + 1); // the steep roof
    curPart = 2; fill(ctX + ctW / 2, ctTop - 36, ctX + ctW / 2 + 1, ctTop - 27); curPart = 0;
    for (let wy = ctTop + 40; wy < ground - 8; wy += 10) { win(ctX + 5, wy, 'clock', 2, 4); win(ctX + ctW - 7, wy, 'clock', 2, 4); }
    this.clock = { x: ctX + ctW / 2, y: ctTop + 16, r: 10 };
    // houses around the clock tower
    house(118, 20, 46, 'hub'); house(142, 22, 70, 'hub', 'spire'); house(206, 24, 54, 'hub');
    // viaduct: piers and arches
    const vx0 = 232, vx1 = 420, vy = ground - 44;
    bld(vx0, vx1, vy, null); blds[cur].tone = 0.25; blds[cur].floors = 99;
    curPart = 2; fill(vx0, vy, vx1, vy + 3); curPart = 0; fill(vx0, vy + 3, vx1, vy + 7);
    for (let x = vx0; x < vx1; x += 26) {
      fill(x, vy, x + 6, ground);
      for (let k = 0; k < 20; k++) { const ax = x + 6 + k, a = Math.sin((k + 0.5) / 20 * Math.PI); fill(ax, vy + 7, ax + 1, vy + 7 + 6 * (1 - a) + 1); }
    }
    for (let x = vx0 + 4; x < vx1; x += 9) win(x, vy + 4, 'hub', 1, 2);
    house(250, 16, 34, 'hub'); house(300, 20, 28, 'hub'); house(360, 18, 38, 'hub');
    // rooftops district: tall narrow houses, copper domes, bridges between them
    const tall = [[430, 22, 96, 'gable'], [456, 18, 122, 'dome'], [478, 24, 88, 'gable'], [506, 20, 134, 'spire'], [530, 26, 108, 'dome'], [560, 18, 116, 'gable'], [582, 24, 92, 'dome']];
    const tops = tall.map(([x, w, h, r]) => ({ x, w, top: house(x, w, h, 'roofs', r) }));
    cur = 0; curPart = 2;
    for (let i = 0; i + 1 < tops.length; i++) { const a = tops[i], c = tops[i + 1], y = Math.max(a.top, c.top) + 14; fill(a.x + a.w, y, c.x, y + 1); for (let x = a.x + a.w + 1; x < c.x; x += 2) fill(x, y - 2, x + 1, y); }
    curPart = 0;
    this.domes = tall.filter(t => t[3] === 'dome').map(([x, w, h]) => ({ x: x + (w >> 1), y: ground - h - (w >> 1) }));
    // more houses to the right
    for (let x = 612; x < W - 10;) { const w = 14 + Math.floor(hash2(S, x, 9) * 12); house(x, w, 28 + Math.floor(hash2(S, x, 8) * 40), 'hub'); x += w + 2 + Math.floor(hash2(S, x, 3) * 6); }
    // colour: each building its own tone; floors marked by cornices, a shaded right side,
    // moonlit rims on top/left edges, coloured roofs, a faint haze toward the ground
    const dark = [30, 16, 58], rim = [84, 54, 132], haze = [70, 32, 100];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; if (!solid[i]) continue;
      const B = blds[owner[i]], pt = part[i];
      const edge = (y > 0 && !solid[i - W]) || (x > 0 && !solid[i - 1]);
      const tex = fbm(S + 7, x / 6, y / 5, 2);
      let c;
      if (pt === 1 && B.roof) c = edge ? mix(B.roof, [200, 190, 240], 0.35) : mix(mix(B.roof, dark, 0.35), B.roof, tex * 0.6 + ((y & 1) ? 0 : 0.15));
      else if (pt === 2) c = edge ? mix(rim, [220, 200, 255], 0.2) : mix(dark, rim, 0.75);
      else {
        let k = B.tone + (tex - 0.5) * 0.18;
        if (B.x1 > B.x0 + 4 && x > B.x0 + (B.x1 - B.x0) * 0.7) k -= 0.12;              // the side away from the moon
        const fl = B.floors || 7;
        if (owner[i] > 0 && B.top && fl < 99 && y > B.top + 2 && (y - B.top) % fl === 0) k += 0.22; // floor cornices
        c = edge ? rim : mix(dark, rim, clamp01(k));
      }
      c = mix(c, haze, clamp01((y - (H - 60)) / 70) * 0.5);
      b.put(x, y, c);
    }
    // the clock face, unlit (drawn alive per frame)
    const { x: fx, y: fy, r } = this.clock;
    for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) { const d = Math.hypot(x, y); if (d <= r + 1.2) b.put(fx + x, fy + y, d > r ? [90, 70, 50] : [56, 48, 72]); }
    for (const w of wins) for (let j = 0; j < w.h; j++) for (let i = 0; i < w.w; i++) b.put(w.x + i, w.y + j, WIN_OFF);
    // window overlays per district, faded in as they wake
    const over = {};
    for (const tag of ['hub', 'roofs', 'clock']) {
      const o = pixbuf(W, H);
      for (const w of wins) if (w.tag === tag) {
        const col = tag === 'clock' ? WIN.white : tag === 'roofs' ? [WIN.cyan, WIN.pink, WIN.warm, WIN.lime][w.hue] : WIN.warm;
        for (let j = 0; j < w.h; j++) for (let i = 0; i < w.w; i++) o.put(w.x + i, w.y + j, j === 0 ? mix(col, [255, 255, 255], 0.3) : col);
        if (w.w >= 2) o.put(w.x - 1, w.y + w.h, mix(col, dark, 0.6), 120);
      }
      over[tag] = o.done();
    }
    this.midOver = over;
    this.midGround = ground;
    return b.done();
  }

  // ---------- near: the Lower Town's own houses ----------
  _near(W, H, awake) {
    const S = this.seed + 2600, b = pixbuf(W, H), solid = new Uint8Array(W * H), wins = [];
    const fill = (x0, y0, x1, y1) => { for (let y = Math.max(0, Math.floor(y0)); y < Math.min(H, Math.ceil(y1)); y++) for (let x = x0; x < x1; x++) solid[y * W + ((x % W) + W) % W] = 1; };
    const ground = H;
    this.chimneys = [];
    let x = 0, i = 0;
    while (x < W) {
      const w = 18 + Math.floor(hash2(S, i, 1) * 16), h = 26 + Math.floor(hash2(S, i, 2) * 46), top = ground - h;
      fill(x, top, x + w, ground);
      const kind = hash2(S, i, 3);
      if (kind < 0.6) for (let k = 0; k <= w >> 1; k++) fill(x + k, top - k * 0.9, x + w - k, top - k * 0.9 + 1);
      else if (kind < 0.75) { fill(x - 1, top - 2, x + w + 1, top); fill(x + 3, top - 8, x + w - 3, top - 2); }
      if (hash2(S, i, 4) < 0.75) { const cx = x + 3 + Math.floor(hash2(S, i, 5) * (w - 8)), ch = kind < 0.6 ? Math.floor((Math.min(cx - x, x + w - cx)) * 0.9) : 0; fill(cx, top - ch - 6, cx + 3, top); this.chimneys.push({ x: cx + 1, y: top - ch - 7, ph: hash2(S, i, 6) }); }
      for (let wy = top + 5; wy < ground - 7; wy += 8) for (let wx = x + 3; wx < x + w - 4; wx += 6) {
        const r = hash2(S + 9, wx, wy);
        if (r < 0.7) wins.push({ x: wx, y: wy, lit: r < 0.25 + 0.45 * awake, hue: hash2(S, wx, wy) });
      }
      x += w + (hash2(S, i, 7) < 0.4 ? 2 + Math.floor(hash2(S, i, 8) * 5) : 0); i++;
    }
    const dark = [18, 9, 38], rim = [50, 26, 84];
    for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) {
      const ii = y * W + xx; if (!solid[ii]) continue;
      const edge = (y > 0 && !solid[ii - W]) || (xx > 0 && !solid[ii - 1]);
      b.put(xx, y, edge ? rim : mix(dark, rim, fbm(S + 3, xx / 5, y / 5, 2) * 0.25));
    }
    for (const w of wins) {
      const col = !w.lit ? WIN_OFF : w.hue < 0.7 ? WIN.warm : w.hue < 0.85 ? WIN.pink : WIN.cyan;
      for (let j = 0; j < 4; j++) for (let k = 0; k < 3; k++) {
        const xx = (w.x + k) % W, y = w.y + j;
        if (!solid[y * W + xx]) continue;
        const mull = w.lit && (k === 1 || j === 1);
        b.put(xx, y, mull ? mix(col, dark, 0.55) : col);
      }
    }
    const c = b.done(); c.fill = rgb(dark);
    return c;
  }

  _mist(w, h) {
    const b = pixbuf(w, h);
    const raw = (x, y) => fbm(this.seed + 950, x / 30, y / 6, 3);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const n = raw(x, y) * (w - x) / w + raw(x - w, y) * x / w;
      const v = (n - 0.35) * 2 * Math.sin(Math.PI * y / h);
      const q = Math.floor(clamp01(v) * 3 + bayer(x, y) * 0.95) / 3;
      if (q > 0) b.put(x, y, [150, 80, 170], q * 70);
    }
    return b.done();
  }

  _clouds(w, h) {
    const b = pixbuf(w, h), S = this.seed + 800;
    const raw = (x, y) => fbm(S, x / 46, y / 15, 4);
    const shape = (x, y) => raw(x, y) * (w - x) / w + raw(x - w, y) * x / w - 0.56 + 0.06 * Math.sin(y / 23);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const n = shape(x, y);
      if (n <= 0) continue;
      const lit = clamp01((n - shape(x, y + 3)) * 10 + 0.4), body = Math.min(1, n * 9);
      const ql = Math.floor(lit * 3 + bayer(x, y) * 0.9) / 3, qa = Math.floor(body * 3 + bayer(x + 2, y) * 0.9) / 3;
      if (qa > 0) b.put(x, y, mix([70, 36, 110], [215, 120, 190], ql), 30 + qa * 70);
    }
    return b.done();
  }

  // dark silhouettes of leafy branches, drawn in front of everything outdoors
  _foreground(w, h) {
    const c = mk(w, h), g = c.getContext('2d'), S = this.seed + 1200;
    const dark = 'rgb(12,6,24)', mid = 'rgb(24,12,40)', rim = 'rgb(58,34,86)';
    const leaf = (x, y, dir) => {
      x = Math.round(x); y = Math.round(y);
      g.fillStyle = dark; g.fillRect(x, y + 1, 4, 2); g.fillRect(x + 1, y, 2, 4);
      g.fillStyle = mid; g.fillRect(x + 1, y + 1, 2, 2);
      g.fillStyle = rim; g.fillRect(x + (dir > 0 ? 1 : 2), y, 1, 1);
    };
    for (let i = 0; i < 3; i++) {
      const left = i % 2 === 0, by = Math.floor((i + 0.2 + hash2(S, i, 1) * 0.5) * h / 3);
      let x = left ? -1 : w + 1, y = by;
      const len = 34 + hash2(S, i, 2) * 30, dir = left ? 1 : -1;
      for (let k = 0; k < len; k++) {
        x += dir; y += 0.35 + Math.sin(k / 8 + i) * 0.4;
        const th = Math.max(1, Math.round(3 - k / 14));
        g.fillStyle = dark; g.fillRect(Math.round(x), Math.round(y), 1, th);
        if (k % 4 === 1 && k > 4) leaf(x - 1, y + 2 + (k % 8 === 1 ? 1 : 0), dir);
        if (k % 4 === 3 && k > 6) leaf(x - 1, y - 4, dir);
        if (k % 11 === 5) for (let j = 0; j < 4 + (k % 3); j++) { g.fillStyle = dark; g.fillRect(Math.round(x), Math.round(y) + th + j * 3, 1, 3); leaf(x - 1 + (j % 2 ? 1 : -1), Math.round(y) + th + j * 3 + 1, dir); }
      }
    }
    return c;
  }

  drawForeground(ctx, cam) {
    const H = this.fg.height, off = ((-cam.y * 1.35) % H + H) % H;
    for (let y = off - H; y < this.h; y += H) ctx.drawImage(this.fg, 0, Math.floor(y));
  }

  _aurora(t) {
    const w = this.w, H = 140, d = this.aurImg.data;
    d.fill(0);
    const cols = [[60, 255, 160], [60, 220, 255], [255, 90, 200]];
    for (let band = 0; band < 3; band++) {
      const col = cols[band];
      for (let x = 0; x < w; x++) {
        const base = 50 + band * 16 + Math.sin(x / 37 + t * 0.4 + band * 2) * 18 + Math.sin(x / 13 - t * 0.7 + band) * 6;
        const inten = Math.max(0, fbm(900 + band, x / 30 + t * 0.15, band, 2) - 0.35) * 2.6;
        if (inten <= 0) continue;
        const len = 18 + inten * 40;
        for (let j = 0; j < len; j++) {
          const y = Math.floor(base - j);
          if (y < 0 || y >= H) continue;
          const a = inten * (1 - j / len) * Math.min(1, j / 7) * 0.9;
          const q = Math.floor(a * 4 + bayer(x, y) * 0.9) / 4;
          if (q <= 0) continue;
          const k = (y * w + x) * 4;
          d[k] = Math.min(255, d[k] + col[0] * q * 0.5); d[k + 1] = Math.min(255, d[k + 1] + col[1] * q * 0.5); d[k + 2] = Math.min(255, d[k + 2] + col[2] * q * 0.5);
          d[k + 3] = 255;
        }
      }
    }
    this.aurCtx.putImageData(this.aurImg, 0, 0);
  }

  // ctx: the device canvas scaled so that 1 unit = 1 buffer pixel; scale: device pixels per unit.
  // cam: the float camera (world px of the screen's top-left); altitude 0..1.
  draw(ctx, cam, t, altitude = 0, scale = 1, dt = 1 / 60) {
    const w = this.w, h = this.h, P = this.prog, aw = P.awake || {};
    const snap = (v) => Math.round(v * scale) / scale;
    const img = (c, x, y, sw, sh) => sw ? ctx.drawImage(c, snap(x), snap(y), sw, sh) : ctx.drawImage(c, snap(x), snap(y));
    for (const k of ['hub', 'roofs', 'clock', 'catacombs']) { // windows fade in when a district wakes
      const target = k === 'hub' ? (aw.hub || 0) : aw[k] ? 1 : 0;
      this.fade[k] = this.fade[k] == null || P.instant ? target : this.fade[k] + (target - this.fade[k]) * Math.min(1, dt * 0.8);
    }
    img(this.sky, 0, 0);
    if (cam.y > -30) return; // underground: rock and crypt walls hide the whole sky
    // stars (slow parallax, wrapping)
    const SH = this.stars.h, so = -cam.y * 0.03, sx = -cam.x * 0.02;
    for (const s of this.stars.list) {
      let y = ((s.y + so) % SH + SH) % SH - 4; if (y > h * 0.8) continue;
      const x = ((s.x + sx) % w + w) % w;
      const tw = 0.55 + 0.45 * Math.sin(t * s.sp + s.ph);
      ctx.globalAlpha = Math.max(0, tw * (1 - Math.max(0, (y / h - 0.45) / 0.35)));
      ctx.fillStyle = s.c;
      const X = snap(x), Y = snap(y);
      ctx.fillRect(X, Y, 1, 1);
      if (s.size >= 1) { ctx.globalAlpha *= 0.5; ctx.fillRect(X - 1, Y, 3, 1); ctx.fillRect(X, Y - 1, 1, 3); }
      if (s.size >= 2 && tw > 0.8) { ctx.globalAlpha = 0.3; ctx.fillRect(X - 2, Y, 5, 1); ctx.fillRect(X, Y - 2, 1, 5); }
    }
    ctx.globalAlpha = 1;
    // aurora: high over the rooftops it comes close: brighter, taller, lower in the sky
    this.af = (this.af || 0) + 1;
    if (this.af & 1) this._aurora(t);
    ctx.globalCompositeOperation = 'lighter';
    img(this.aur, 0, h * 0.05 - cam.y * 0.01);
    const alt = Math.min(1, altitude);
    if (alt > 0.02) {
      ctx.globalAlpha = alt * 0.9;
      ctx.drawImage(this.aur, 0, 0, w, 140, 0, snap(h * 0.12), w, Math.floor(140 * (1.4 + alt)));
      ctx.globalAlpha = alt * 0.45;
      ctx.drawImage(this.aur, w * 0.3, 0, w * 0.7, 140, 0, snap(h * 0.3), w, Math.floor(140 * (1.2 + alt)));
      ctx.globalAlpha = 1;
    }
    ctx.globalCompositeOperation = 'source-over';
    img(this.moon, w * 0.18 - cam.x * 0.01, h * 0.06 - cam.y * 0.012);

    // the street's screen y drives how far each plane sinks as the camera climbs
    const street = -40 - cam.y, horizon = h * 0.6;
    const baseOf = (fv) => horizon + (street - horizon) * fv;

    // clouds drift behind the mountain
    const cw = this.clouds.width, ch = this.clouds.height;
    const cy = ((-cam.y * 0.06) % ch + ch) % ch, cx = (((t * 3 + cam.x * 0.05) % cw) + cw) % cw;
    for (const dx of [-cx, cw - cx]) for (const dy of [cy - ch, cy]) if (dx < w) img(this.clouds, dx, dy + h * 0.25);
    // far: the mountain and the Lighthouse
    const F = this.far, fx = -60 - cam.x * 0.035, fb = baseOf(0.09) - 40;
    const fy = fb - F.height;
    img(F, fx, fy);
    if (fb < h) { ctx.fillStyle = 'rgb(66,30,96)'; ctx.fillRect(0, snap(fb), w, h - fb + 1); }
    this._drawLighthouse(ctx, fx, fy, t, snap, img);
    this._mistBand(ctx, fb - 18, t * 2 - cam.x * 0.06, 0.8, img);

    // mid: clock tower, viaduct, rooftops district
    const M = this.mid, mx = -230 - cam.x * 0.11, mb = baseOf(0.22) + 22, my = mb - M.height;
    if (my < h) {
      img(M, mx, my);
      for (const k of ['hub', 'roofs', 'clock']) {
        const a = k === 'hub' ? 0.35 + 0.65 * this.fade.hub : this.fade[k];
        if (a > 0.01) { ctx.globalAlpha = a; img(this.midOver[k], mx, my); ctx.globalAlpha = 1; }
      }
      this._drawMidLife(ctx, mx, my, t, snap);
      ctx.fillStyle = 'rgb(44,22,74)'; if (mb < h) ctx.fillRect(0, snap(mb), w, h - mb + 1);
      this._mistBand(ctx, mb - 22, -t * 3 - cam.x * 0.16, 1, img);
    }

    // near: houses of the Lower Town
    const nk = Math.round((aw.hub || 0) * 10);
    if (!this.near || nk !== this.nearKey) { this.nearKey = nk; this.near = this._near(380, 120, nk / 10); }
    const N = this.near, NW = N.width, nb = baseOf(0.5) + 6, ny = nb - N.height;
    if (ny < h) {
      const ox = ((-cam.x * 0.28) % NW + NW) % NW;
      for (let x = ox - NW; x < w; x += NW) img(N, x, ny);
      if (nb < h) { ctx.fillStyle = N.fill; ctx.fillRect(0, snap(nb), w, h - nb + 1); }
      this._smoke(ctx, ox, ny, t, snap);
    }
  }

  _mistBand(ctx, y, drift, a, img) {
    const m = this.mist, mw = m.width, ox = ((drift % mw) + mw) % mw;
    ctx.globalAlpha = a;
    for (let x = ox - mw; x < this.w; x += mw) img(m, x, y);
    ctx.globalAlpha = 1;
  }

  _drawLighthouse(ctx, fx, fy, t, snap, img) {
    const L = this.lh, P = this.prog, rings = Math.min(4, P.rings || 0);
    const lx = fx + L.lensX, ly = fy + L.lensY;
    this.lensScreen = { x: lx, y: ly };
    const storm = P.storm == null ? 1 : P.storm, lens = P.lens || 0;
    // the living Lighthouse (the prologue): a bright lens and a beam sweeping over the city
    if (lens > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const a = Math.sin(t * 0.7) * 1.1, len = 340;
      for (let i = 4; i < len; i += 2) {
        const w = 2 + i * 0.16, x = lx - Math.cos(a) * i, y = ly + Math.sin(a) * i * 0.22 + i * 0.05;
        ctx.globalAlpha = lens * (1 - i / len) * 0.22;
        ctx.fillStyle = 'rgb(255,220,140)'; ctx.fillRect(snap(x), snap(y - w / 2), 2, Math.round(w));
        const x2 = lx + Math.cos(a) * i; ctx.fillRect(snap(x2), snap(y - w / 2), 2, Math.round(w));
      }
      ctx.globalAlpha = lens; ctx.fillStyle = 'rgb(255,240,190)'; ctx.fillRect(snap(lx - 3), snap(ly - 3), 6, 6);
      ctx.globalAlpha = lens * 0.5; ctx.fillRect(snap(lx - 6), snap(ly - 5), 12, 10);
      ctx.restore();
    }
    // the path's lanterns: lit ones climb toward the Lighthouse as Great lanterns burn
    const litPts = Math.round(this.farPath.length * rings / 4);
    this.farPath.forEach((p, i) => {
      const lit = i < litPts;
      ctx.fillStyle = lit ? 'rgb(255,214,120)' : 'rgb(70,56,96)';
      ctx.fillRect(snap(fx + p.x), snap(fy + p.y), 1, 1);
      if (lit && Math.sin(t * 3 + i) > -0.6) { ctx.globalAlpha = 0.35; ctx.fillRect(snap(fx + p.x - 1), snap(fy + p.y), 3, 1); ctx.fillRect(snap(fx + p.x), snap(fy + p.y - 1), 1, 3); ctx.globalAlpha = 1; }
    });
    // rings on the tower: each Great lantern lit warms one, from the bottom up
    L.rings.slice().reverse().forEach((r, i) => {
      if (i >= rings) return;
      const pulse = 0.75 + 0.25 * Math.sin(t * 2 + i);
      ctx.fillStyle = `rgba(255,200,110,${pulse})`;
      ctx.fillRect(snap(fx + L.lensX - r.hw + 1), snap(fy + r.y), Math.round(r.hw * 2 - 1), 1);
      ctx.globalAlpha = 0.25 * pulse; ctx.fillRect(snap(fx + L.lensX - r.hw - 1), snap(fy + r.y - 1), Math.round(r.hw * 2 + 3), 3); ctx.globalAlpha = 1;
    });
    // the dead lens: a faint violet ember that refuses to go out
    const e = 0.5 + 0.5 * Math.sin(t * 1.3) * Math.sin(t * 0.37 + 1);
    ctx.fillStyle = `rgba(190,120,255,${0.35 + e * 0.4})`;
    ctx.fillRect(snap(lx - 1), snap(ly - 1), 2, 2);
    ctx.fillStyle = `rgba(255,220,255,${0.3 + e * 0.5})`; ctx.fillRect(snap(lx), snap(ly - 1), 1, 1);
    // the vortex of Darkness (every other frame) and its tendrils
    if (storm <= 0.01) return;
    if (this.af & 1) this._vortex(t);
    const V = this.vort.c;
    ctx.globalAlpha = storm;
    const vs = 0.4 + 0.6 * storm; // the vortex swells as the Darkness comes
    ctx.drawImage(V, snap(lx - V.width * vs / 2), snap(ly - V.height * 0.42 * vs), V.width * vs, V.height * vs);
    ctx.globalAlpha = 1;
    ctx.fillStyle = `rgba(14,6,30,${0.75 * storm})`;
    for (let k = 0; k < 6; k++) {
      const x0 = lx - 26 + k * 10 + Math.sin(k * 2.3) * 4, len = 18 + (k * 7) % 16;
      for (let j = 0; j < len; j += 1) {
        const sway = Math.sin(t * 0.9 + k * 1.7 + j * 0.18) * (j * 0.12);
        ctx.globalAlpha = 0.7 * storm * (1 - j / len);
        ctx.fillRect(snap(x0 + sway), snap(ly + 12 + j), j < len * 0.4 ? 2 : 1, 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  _drawMidLife(ctx, mx, my, t, snap) {
    const C = this.clock, awake = this.fade.clock;
    // the clock face: pale when its district wakes; the hands move either way
    const cx = mx + C.x, cy = my + C.y;
    ctx.fillStyle = `rgba(255,236,190,${0.12 + awake * 0.75})`;
    for (let y = -C.r + 1; y < C.r; y++) { const hw = Math.floor(Math.sqrt((C.r - 0.5) ** 2 - y * y)); ctx.fillRect(snap(cx - hw), snap(cy + y), hw * 2 + 1, 1); }
    ctx.fillStyle = awake > 0.5 ? 'rgb(70,40,30)' : 'rgb(120,100,140)';
    for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283; ctx.fillRect(snap(cx + Math.cos(a) * (C.r - 2)), snap(cy + Math.sin(a) * (C.r - 2)), 1, 1); }
    const hand = (a, len) => { for (let i = 0; i <= len; i++) ctx.fillRect(snap(cx + Math.sin(a) * i), snap(cy - Math.cos(a) * i), 1, 1); };
    const m = awake > 0.5 ? t * 0.1 : 2.2 + Math.sin(t * 0.7) * 0.02; // asleep: the minute hand trembles, stuck
    hand(m, C.r - 3); hand(m / 12 + 4.1, C.r - 5);
    // crystal glints on the cliff
    for (const c of this.crystals) {
      const p = 0.5 + 0.5 * Math.sin(t * 1.6 + c.ph);
      ctx.fillStyle = ['rgba(90,230,240,', 'rgba(200,110,255,', 'rgba(150,240,120,'][c.hue] + (0.25 + p * 0.6) + ')';
      ctx.fillRect(snap(mx + c.x), snap(my + c.y), 1, 2);
      if (p > 0.85) ctx.fillRect(snap(mx + c.x - 1), snap(my + c.y + 1), 3, 1);
    }
    // weathervanes on the domes glint when the rooftops are awake
    if (this.fade.roofs > 0.3) for (const d of this.domes) {
      ctx.fillStyle = `rgba(140,240,200,${this.fade.roofs * (0.5 + 0.5 * Math.sin(t * 2 + d.x))})`;
      ctx.fillRect(snap(mx + d.x), snap(my + d.y - 7), 1, 1);
    }
  }

  _smoke(ctx, ox, ny, t, snap) {
    const NW = this.near.width;
    for (const c of this.chimneys) for (let k = 0; k < 5; k++) {
      const ph = (t * 0.22 + k / 5 + c.ph) % 1;
      const y = ny + c.y - ph * 22, size = ph < 0.4 ? 2 : 3;
      for (const base of [ox - NW, ox, ox + NW]) {
        const x = base + c.x + Math.sin(t * 0.8 + k + c.ph * 6) * 1.5 + ph * 7;
        if (x < -4 || x > this.w + 4) continue;
        ctx.fillStyle = `rgba(120,90,150,${(1 - ph) * 0.28})`;
        ctx.fillRect(snap(x), snap(y), size, size - 1);
      }
    }
  }
}
