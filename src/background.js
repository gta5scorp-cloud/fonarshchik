// Night sky, moon, aurora, clouds and parallax city silhouettes.
import { hash2, fbm, noise2 } from './rng.js';

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => v / 16);
const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (c1, c2, t) => [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];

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

export class Background {
  constructor(seed) { this.seed = seed; this.w = 0; this.h = 0; }

  resize(w, h) {
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    this.sky = this._sky(w, h);
    this.stars = this._stars(w, 900);
    this.moon = this._moon();
    // horizontally tiling skylines standing on the street horizon, far to near
    this.layers = [
      { c: this._skyline(320, 230, 0, [58, 30, 100], [86, 48, 130], 5), f: 0.12, a: 0.6, base: 0.55 },
      { c: this._skyline(300, 190, 1, [36, 18, 70], [64, 32, 104], 6), f: 0.25, a: 0.85, base: 0.62 },
      { c: this._skyline(280, 150, 2, [19, 10, 42], [44, 20, 76], 7), f: 0.42, a: 1, base: 0.7 },
    ];
    this.aur = mk(w, 140); this.aurCtx = this.aur.getContext('2d'); this.aurImg = this.aurCtx.createImageData(w, 140);
    this.clouds = this._clouds(w, 400);
    this.fg = this._foreground(w, 1100);
  }

  _sky(w, h) {
    const c = mk(w, h), g = c.getContext('2d'), img = g.createImageData(w, h);
    const BANDS = 22;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const t = y / (h - 1), q = t * BANDS, b = Math.floor(q), f = q - b;
      const tt = (b + (f > bayer(x, y) ? 1 : 0)) / BANDS;
      const col = skyAt(Math.min(1, tt)), k = (y * w + x) * 4;
      img.data[k] = col[0]; img.data[k + 1] = col[1]; img.data[k + 2] = col[2]; img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  _stars(w, h) {
    const list = [];
    const S = this.seed + 300;
    const cols = [[255, 255, 255], [190, 220, 255], [255, 200, 240], [255, 240, 180], [170, 255, 240]];
    for (let i = 0; i < w * h / 220; i++) {
      const x = Math.floor(hash2(S, i, 1) * w), y = Math.floor(hash2(S, i, 2) * h), r = hash2(S, i, 3);
      list.push({ x, y, size: r > 0.97 ? 2 : r > 0.85 ? 1 : 0, c: cols[Math.floor(hash2(S, i, 4) * cols.length)], ph: hash2(S, i, 5) * 6.28, sp: 1 + hash2(S, i, 6) * 3 });
    }
    return { list, h };
  }

  _moon() {
    const R = 13, c = mk(R * 2 + 1 + 24, R * 2 + 1 + 24), g = c.getContext('2d'), img = g.createImageData(c.width, c.height);
    const cx = c.width / 2 - 0.5, cy = c.height / 2 - 0.5;
    const ramp = [[120, 110, 170], [170, 160, 210], [210, 205, 240], [240, 236, 255], [255, 252, 240]];
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
      const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy), k = (y * c.width + x) * 4;
      if (d <= R) {
        let v = 3.2 - (dx + dy) / R * 0.9 - (d / R) * 0.6;
        const cr = noise2(41, x / 3.2, y / 3.2);
        if (cr > 0.68) v -= 1.2; else if (cr > 0.62) v += 0.5;
        if (d > R - 1) v -= 0.8;
        const col = ramp[Math.max(0, Math.min(4, Math.floor(v + bayer(x, y) * 0.6)))];
        img.data[k] = col[0]; img.data[k + 1] = col[1]; img.data[k + 2] = col[2]; img.data[k + 3] = 255;
      } else {
        // stepped halo
        const a = Math.max(0, 1 - (d - R) / 12);
        const step = Math.floor(a * 4 + bayer(x, y) * 0.8) / 4;
        img.data[k] = 200; img.data[k + 1] = 170; img.data[k + 2] = 255; img.data[k + 3] = step * 70;
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  // Tall repeating strip of a vertical city: towers, spires, bridges with lit windows.
  _skyline(w, h, layer, dark, rim, winSize) {
    const c = mk(w, h), g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data;
    const S = this.seed + 700 + layer * 131;
    const solid = new Uint8Array(w * h), wins = [];
    const fill = (x0, y0, x1, y1) => { for (let y = Math.max(0, y0); y < Math.min(h, y1); y++) for (let x = x0; x < x1; x++) solid[y * w + ((x % w) + w) % w] = 1; };
    let x = 0, i = 0;
    while (x < w) {
      const bw = 14 + Math.floor(hash2(S, i, 1) * (18 + layer * 6));
      const tall = hash2(S, i, 2);
      const bh = Math.floor((0.25 + tall * 0.55) * h * (layer === 0 ? 1 : 0.9));
      const top = h - bh;
      fill(x, top, x + bw, h);
      const roof = hash2(S, i, 3);
      if (roof < 0.45) { // gable
        for (let k = 0; k <= bw >> 1; k++) fill(x + k, top - k, x + bw - k, top - k + 1);
      } else if (roof < 0.65) { // tower with a spire
        const tw = Math.max(5, bw >> 2), tx = x + (bw >> 1) - (tw >> 1);
        fill(tx, top - 26, tx + tw, top);
        for (let k = 0; k < 14; k++) fill(tx + (k >> 2), top - 26 - k, tx + tw - (k >> 2), top - 25 - k);
      } else if (roof < 0.8) { // dome
        const r = bw >> 1;
        for (let k = 0; k <= r; k++) { const hw = Math.round(Math.sqrt(r * r - k * k)); fill(x + r - hw, top - k, x + r + hw, top - k + 1); }
      }
      if (hash2(S, i, 4) < 0.6) fill(x + 3, top - 7, x + 5, top);   // chimney
      for (let wy = top + 4; wy < h - 6; wy += winSize + 3) for (let wx = x + 3; wx < x + bw - 3; wx += winSize + 1)
        if (hash2(S + 9, wx, wy) < 0.3) wins.push([wx, wy]);
      x += bw + (hash2(S, i, 5) < 0.3 ? 2 + Math.floor(hash2(S, i, 6) * 6) : 0); i++;
    }
    const winCols = [[255, 200, 110], [120, 230, 240], [255, 140, 210], [200, 250, 120]];
    for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
      const k = (y * w + xx) * 4, ii = y * w + xx;
      if (!solid[ii]) continue;
      const edge = (y > 0 && !solid[ii - w]) || (xx > 0 && !solid[ii - 1]);
      const col = edge ? rim : mix(dark, rim, fbm(S + 7, xx / 6, y / 6, 2) * 0.25);
      d[k] = col[0]; d[k + 1] = col[1]; d[k + 2] = col[2]; d[k + 3] = 255;
    }
    for (const [wx, wy] of wins) {
      const col = winCols[Math.floor(hash2(S + 11, wx, wy) * 4)], dim = 0.4 + layer * 0.2;
      for (let j = 0; j < winSize - 3; j++) for (let ii = 0; ii < winSize - 4; ii++) {
        const xx = (wx + ii) % w, y = wy + j; if (y >= h || !solid[y * w + xx]) continue;
        const k = (y * w + xx) * 4; d[k] = col[0] * dim; d[k + 1] = col[1] * dim; d[k + 2] = col[2] * dim;
      }
    }
    g.putImageData(img, 0, 0);
    c.fill = `rgb(${dark[0]},${dark[1]},${dark[2]})`;
    return c;
  }

  _city(w, h, layer, dark, rim, density, winSize) {
    const c = mk(w, h), g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data;
    const S = this.seed + 500 + layer * 97;
    const solid = new Uint8Array(w * h);
    const fill = (x0, y0, x1, y1) => { for (let y = Math.max(0, y0); y < Math.min(h, y1); y++) for (let x = x0; x < x1; x++) solid[y * w + ((x % w) + w) % w] = 1; };
    const winList = [];
    // canyon walls at both sides
    for (let y = 0; y < h; y++) {
      const a = Math.floor(10 + 30 * fbm(S, 0.3, (y / h) * 8, 3) * (0.6 + layer * 0.3));
      fill(0, y, a, y + 1);
      const b = Math.floor(10 + 30 * fbm(S + 1, 0.3, (y / h) * 8, 3) * (0.6 + layer * 0.3));
      fill(w - b, y, w, y + 1);
    }
    // towers: continuous columns that wrap vertically, width changes per segment with cornices
    const n = 2;
    for (let i = 0; i < n; i++) {
      const side = (i + layer) % 2;
      const cx = Math.floor((side ? 0.72 + hash2(S, i, 2) * 0.16 : 0.12 + hash2(S, i, 2) * 0.16) * w);
      let y = 0, seg = 0;
      while (y < h) {
        const segH = 60 + Math.floor(hash2(S, i, 10 + seg) * 140);
        if (hash2(S + 2, i, seg) < 0.3) { y += segH; seg++; continue; } // gap: open sky
        const tw = 7 + Math.floor(hash2(S, i, 30 + seg) * (8 + layer * 5));
        const tx = cx - (tw >> 1);
        fill(tx, y, tx + tw, Math.min(h, y + segH));
        // cornice + little roof/spire on the step
        fill(tx - 1, y + segH - 2, tx + tw + 1, y + segH);
        const kind = hash2(S + 5, i, seg);
        if (kind < 0.4) for (let k = 0; k < 5; k++) fill(cx - 2 + (k >> 1), y - k * 2 - 2, cx + 3 - (k >> 1), y - k * 2);
        else if (kind < 0.6) { fill(cx, y - 10, cx + 1, y); }
        for (let wy = y + 5; wy < y + segH - 5; wy += winSize + 2) for (let wx = tx + 2; wx < tx + tw - 2; wx += winSize) {
          if (hash2(S + 9, wx, wy) < 0.28) winList.push([wx, wy]);
        }
        y += segH; seg++;
      }
    }
    const winCols = [[255, 200, 110], [120, 230, 240], [255, 140, 210], [200, 250, 120]];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, k = i * 4;
      if (!solid[i]) continue;
      // rim light on the top/left edges (moonlit)
      const edge = (y > 0 && !solid[i - w]) || (x > 0 && !solid[i - 1]);
      const n = fbm(S + 7, x / 6, y / 6, 2);
      const col = edge ? rim : mix(dark, rim, n * 0.25);
      d[k] = col[0]; d[k + 1] = col[1]; d[k + 2] = col[2]; d[k + 3] = 255;
    }
    for (const [wx, wy] of winList) {
      const col = winCols[Math.floor(hash2(S + 11, wx, wy) * 4)];
      const sz = Math.max(1, winSize - 5);
      for (let j = 0; j < sz + 1; j++) for (let i = 0; i < sz; i++) {
        const x = wx + i, y = wy + j; if (x >= w || y >= h || !solid[y * w + x]) continue;
        const k = (y * w + x) * 4, dim = 0.35 + layer * 0.2;
        d[k] = col[0] * dim; d[k + 1] = col[1] * dim; d[k + 2] = col[2] * dim;
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  _clouds(w, h) {
    const c = mk(w, h), g = c.getContext('2d'), img = g.createImageData(w, h);
    const S = this.seed + 800;
    // blended with itself one width over, so the cloud band tiles without a seam
    const raw = (x, y) => fbm(S, x / 46, y / 15, 4);
    const shape = (x, y) => raw(x, y) * (w - x) / w + raw(x - w, y) * x / w - 0.56 + 0.06 * Math.sin(y / 23);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const n = shape(x, y);
      if (n <= 0) continue;
      const lit = Math.max(0, Math.min(1, (n - shape(x, y + 3)) * 10 + 0.4));
      const body = Math.min(1, n * 9);
      const ql = Math.floor(lit * 3 + bayer(x, y) * 0.9) / 3, qa = Math.floor(body * 3 + bayer(x + 2, y) * 0.9) / 3;
      if (qa <= 0) continue;
      const col = mix([70, 36, 110], [215, 120, 190], ql);
      const k = (y * w + x) * 4;
      img.data[k] = col[0]; img.data[k + 1] = col[1]; img.data[k + 2] = col[2]; img.data[k + 3] = 30 + qa * 70;
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  // dark silhouettes of leafy branches, drawn in front of everything
  _foreground(w, h) {
    const c = mk(w, h), g = c.getContext('2d');
    const S = this.seed + 1200;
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

  // altitude 0..1: high over the rooftops the aurora comes close: brighter, taller, lower in the sky
  draw(ctx, cam, t, altitude = 0) {
    const w = this.w, h = this.h;
    ctx.drawImage(this.sky, 0, 0);
    // stars (slow parallax, wraps vertically)
    const so = ((-cam.y * 0.04) % this.stars.h + this.stars.h) % this.stars.h, sx = ((-cam.x * 0.03) % w + w) % w;
    for (const s0 of this.stars.list) {
      const s = { ...s0, x: (s0.x + sx) % w | 0 };
      let y = s.y + so - this.stars.h; if (y < -4) y += this.stars.h; if (y > h * 0.8) continue;
      const tw = 0.55 + 0.45 * Math.sin(t * s.sp + s.ph);
      const fade = 1 - Math.max(0, (y / h - 0.45) / 0.35);
      ctx.globalAlpha = Math.max(0, tw * fade);
      ctx.fillStyle = `rgb(${s.c[0]},${s.c[1]},${s.c[2]})`;
      ctx.fillRect(s.x, Math.floor(y), 1, 1);
      if (s.size >= 1) { ctx.globalAlpha *= 0.5; ctx.fillRect(s.x - 1, Math.floor(y), 3, 1); ctx.fillRect(s.x, Math.floor(y) - 1, 1, 3); }
      if (s.size >= 2 && tw > 0.8) { ctx.globalAlpha = 0.3; ctx.fillRect(s.x - 2, Math.floor(y), 5, 1); ctx.fillRect(s.x, Math.floor(y) - 2, 1, 5); }
    }
    ctx.globalAlpha = 1;
    // aurora
    this.af = (this.af || 0) + 1;
    if (this.af & 1) this._aurora(t);
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(this.aur, 0, Math.floor(h * 0.05));
    const alt = Math.min(1, altitude);
    if (alt > 0.02) {
      ctx.globalAlpha = alt * 0.9;
      ctx.drawImage(this.aur, 0, 0, w, 140, 0, Math.floor(h * 0.12), w, Math.floor(140 * (1.4 + alt)));
      ctx.globalAlpha = alt * 0.45;
      ctx.drawImage(this.aur, w * 0.3, 0, w * 0.7, 140, 0, Math.floor(h * 0.3), w, Math.floor(140 * (1.2 + alt)));
      ctx.globalAlpha = 1;
    }
    ctx.globalCompositeOperation = 'source-over';
    // moon
    ctx.drawImage(this.moon, Math.floor(w * 0.36), Math.floor(h * 0.07));
    // clouds drift
    const cy = ((-cam.y * 0.08) % 400 + 400) % 400, cx = ((Math.floor(t * 3 + cam.x * 0.06) % w) + w) % w;
    for (const dx of [-cx, w - cx]) for (const dy of [cy - 400, cy]) ctx.drawImage(this.clouds, dx, Math.floor(dy + h * 0.25));
    // city layers
    const street = -40 - cam.y; // screen y of the street surface
    for (const L of this.layers) {
      const W = L.c.width, H = L.c.height, ox = ((-cam.x * L.f) % W + W) % W;
      const bottom = Math.floor(h * L.base + (street - h * L.base) * L.f * 2.2);
      if (bottom - H > h) continue;
      ctx.globalAlpha = L.a;
      for (let x = ox - W; x < w; x += W) ctx.drawImage(L.c, Math.floor(x), bottom - H);
      ctx.fillStyle = L.c.fill; ctx.fillRect(0, bottom, w, h - bottom);
    }
    ctx.globalAlpha = 1;
  }
}
