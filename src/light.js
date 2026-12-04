// Per-tile RGB light map with octagonal (chamfer) propagation, like classic 2D sandbox games.
export const AIR_DECAY = 0.8;
export const SOLID_DECAY = 0.5;
const DIAG = Math.SQRT2;

export class LightMap {
  constructor(w, h) {
    this.w = w; this.h = h;
    this.r = new Float32Array(w * h); this.g = new Float32Array(w * h); this.b = new Float32Array(w * h);
    this.decay = new Float32Array(w * h);
    this.amb = [0, 0, 0];
  }
  clear(ambient) {
    this.amb = ambient.slice();
    this.r.fill(ambient[0]); this.g.fill(ambient[1]); this.b.fill(ambient[2]);
  }
  addSource(x, y, c) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = y * this.w + x;
    this.r[i] = Math.min(1, Math.max(this.r[i], c[0]));
    this.g[i] = Math.min(1, Math.max(this.g[i], c[1]));
    this.b[i] = Math.min(1, Math.max(this.b[i], c[2]));
  }
  at(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return this.amb.slice();
    const i = y * this.w + x; return [this.r[i], this.g[i], this.b[i]];
  }
  propagate(isSolid, iterations = 2) {
    const { w, h, r, g, b, decay } = this;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) decay[y * w + x] = isSolid(x, y) ? SOLID_DECAY : AIR_DECAY;
    const relax = (i, j, diag) => {
      const d = diag ? Math.pow(decay[i], DIAG) : decay[i];
      const vr = r[j] * d, vg = g[j] * d, vb = b[j] * d;
      if (vr > r[i]) r[i] = vr; if (vg > g[i]) g[i] = vg; if (vb > b[i]) b[i] = vb;
    };
    for (let it = 0; it < iterations; it++) {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (x > 0) relax(i, i - 1, false);
        if (y > 0) {
          relax(i, i - w, false);
          if (x > 0) relax(i, i - w - 1, true);
          if (x < w - 1) relax(i, i - w + 1, true);
        }
      }
      for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
        const i = y * w + x;
        if (x < w - 1) relax(i, i + 1, false);
        if (y < h - 1) {
          relax(i, i + w, false);
          if (x < w - 1) relax(i, i + w + 1, true);
          if (x > 0) relax(i, i + w - 1, true);
        }
      }
    }
  }
}
