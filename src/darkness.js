// The rising Darkness: a churning violet mass with tendrils, sparks and blinking eyes.
import { fbm, hash2, noise2 } from './rng.js';

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => v / 16);
const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
const BAND = 70, HAZE = 30;
const RAMP = [[6, 2, 14], [16, 5, 30], [30, 8, 52], [54, 14, 86], [92, 24, 138], [150, 48, 200], [220, 110, 255]];

export class Darkness {
  constructor() { this.img = null; this.w = 0; }

  // surface(x) in screen px for a given level (screen y of the mean surface)
  edge(x, sy, t) {
    let e = sy + (fbm(71, x / 26 + t * 0.25, t * 0.35, 3) - 0.5) * 18;
    for (let i = 0; i < 4; i++) {
      const cx = ((hash2(72, i, 0) * 400 + t * (6 + i * 3) * (i % 2 ? 1 : -1)) % 330 + 330) % 330 - 30;
      const hgt = 10 + 18 * (0.5 + 0.5 * Math.sin(t * (0.9 + i * 0.3) + i * 2));
      const wd = 6 + (i % 3) * 2;
      const d = (x - cx + Math.sin(t * 2 + (sy - e) * 0.2 + i) * 2) / wd;
      e -= hgt * Math.exp(-d * d * 1.4);
    }
    return e;
  }

  draw(ctx, levelPxScreen, t, view) {
    const W = view.w, Hs = view.h, sy = Math.round(levelPxScreen);
    if (sy - 40 > Hs) return;
    const y0 = Math.max(0, sy - 40 - HAZE), y1 = Math.min(Hs, sy + BAND);
    const h = y1 - y0;
    this.frame = (this.frame || 0) + 1;
    const reuse = this.cv && this.cv.width === W && this.cv.height === h && this.lastY0 === y0 && (this.frame & 1);
    if (h > 0 && reuse) ctx.drawImage(this.cv, 0, y0);
    else if (h > 0) {
      this.lastY0 = y0;
      if (!this.img || this.img.width !== W || this.img.height !== h) this.img = ctx.createImageData(W, h);
      const d = this.img.data; d.fill(0);
      for (let x = 0; x < W; x++) {
        const e = this.edge(x, sy, t);
        for (let y = y0; y < y1; y++) {
          const k = ((y - y0) * W + x) * 4, dep = y - e;
          if (dep < 0) {
            // violet haze above the surface
            const a = Math.max(0, 1 + dep / HAZE);
            const q = Math.floor(a * 4 + bayer(x, y) * 0.9) / 4;
            if (q <= 0) continue;
            d[k] = 110; d[k + 1] = 30; d[k + 2] = 170; d[k + 3] = q * 70;
            continue;
          }
          const swirl = noise2(73, x / 9 + t * 0.4, y / 7 - t * 0.6) * 0.6 + noise2(74, x / 4 - t, y / 4) * 0.4;
          const vein = Math.abs(noise2(77, x / 14 + t * 0.2, y / 10 - t * 0.3) - 0.5) < 0.04 ? 1.6 : 0;
          let v = dep < 1 ? 6 : dep < 2.5 ? 5 : dep < 5 ? 4 : Math.max(0, 3.4 - dep / 10) + swirl * 1.2 + vein * Math.max(0.3, 1 - dep / 60);
          const c = RAMP[Math.max(0, Math.min(6, Math.floor(v + bayer(x, y) * 0.7)))];
          d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255;
        }
      }
      if (!this.cv || this.cv.width !== W || this.cv.height !== h) { this.cv = document.createElement('canvas'); this.cv.width = W; this.cv.height = h; this.cc = this.cv.getContext('2d'); }
      this.cc.putImageData(this.img, 0, 0);
      ctx.drawImage(this.cv, 0, y0);
    }
    if (y1 < Hs) { ctx.fillStyle = 'rgb(8,2,18)'; ctx.fillRect(0, y1, W, Hs - y1); }
    // eyes blinking in the deep
    for (let i = 0; i < 5; i++) {
      const ex = Math.floor(hash2(75, i, Math.floor(t / 6)) * (W - 20) + 10);
      const ey = sy + 18 + Math.floor(hash2(76, i, Math.floor(t / 6)) * 50);
      if (ey > Hs - 2) continue;
      const blink = Math.sin(t * 1.3 + i * 2.1);
      if (blink < 0.1) continue;
      const open = blink > 0.35 ? 2 : 1;
      ctx.fillStyle = i % 2 ? 'rgb(255,80,200)' : 'rgb(200,120,255)';
      ctx.fillRect(ex, ey, 2, open); ctx.fillRect(ex + 5, ey, 2, open);
    }
  }

  // world-space sparks along the surface
  spawnSparks(ps, cam, levelPxScreen, t, dt, rng, viewW) {
    if (rng() < dt * 14) {
      const x = rng() * viewW;
      ps.emit('darkspark', cam.x + x, cam.y + this.edge(x, levelPxScreen, t));
    }
  }
}
