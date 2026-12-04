// Frame composition: background -> walls -> front tiles -> sprites -> light -> glow -> particles.
import { renderChunk, TS } from './tiles.js';
import { WORLD_W, CHUNK_H } from './world.js';

export const WORLD_PX_W = WORLD_W * TS;
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

export class ChunkCache {
  constructor(world) { this.world = world; this.map = new Map(); this.ver = -1; }
  get(c) {
    if (this.ver !== this.world.version) {
      for (const k of [...this.map.keys()]) if (!this.world.chunks.has(k)) this.map.delete(k);
      this.ver = this.world.version;
    }
    let e = this.map.get(c);
    if (!e && this.world.chunks.has(c)) { e = renderChunk(this.world, c, mk); this.map.set(c, e); }
    return e;
  }
  invalidate() { this.map.clear(); }
}

// Camera: cam.x/cam.y = world pixel coords of the screen's top-left. World pixel Y = -(tileY+1)*8 at tile top.
export function visibleChunks(cam, viewH) {
  const yTopTile = Math.floor(-cam.y / TS), yBotTile = Math.floor(-(cam.y + viewH) / TS);
  const out = [];
  for (let c = Math.floor(yBotTile / CHUNK_H); c <= Math.floor(yTopTile / CHUNK_H); c++) out.push(c);
  return out;
}

export function drawTiles(ctx, cache, cam, viewH, layer) {
  for (const c of visibleChunks(cam, viewH)) {
    const e = cache.get(c); if (!e) continue;
    const top = -(c + 1) * CHUNK_H * TS;
    ctx.drawImage(e[layer], Math.round(-cam.x), Math.round(top - cam.y));
  }
}

// ---------------- lighting ----------------
import { LightMap } from './light.js';
import { isSolid, WALL } from './world.js';
import { LANTERN_RGB, WINDOW_LIGHT, MUSHROOM_LIGHT, AMBIENT } from './palette.js';

export const MOON = [0.70, 0.62, 1.0];
const MARGIN = 14;
const n255 = (c, k = 1) => [c[0] / 255 * k, c[1] / 255 * k, c[2] / 255 * k];

export class Lighting {
  constructor() {
    this.canvas = mk(1, 1); this.ctx = this.canvas.getContext('2d');
    this.wash = mk(1, 1); this.wctx = this.wash.getContext('2d');
    this.map = null; this.glows = [];
  }

  // extra: [{x,y (world px), rgb:[0..1], r: glow radius px}] for moving lights (firefly, sparks)
  update(world, cam, viewW, viewH, t, extra = []) {
    // constant map height: a height that changed with the camera's sub-tile offset
    // used to reallocate the maps and drop the moon light for a frame (screen flicker)
    const h = Math.ceil(viewH / TS) + 2 + 2 * MARGIN, w = WORLD_W;
    const top = Math.floor(-cam.y / TS) + MARGIN, bot = top - h + 1;
    if (!this.map || this.map.h !== h) {
      this.moonKey = null;
      this.map = new LightMap(w, h); this.pts = new LightMap(w, h);
      this.canvas.width = this.wash.width = w; this.canvas.height = this.wash.height = h;
      this.img = this.ctx.createImageData(w, h); this.wimg = this.wctx.createImageData(w, h);
    }
    const M = this.map, L = this.pts; L.clear([0, 0, 0]);
    const moonKey = top + ':' + world.version;
    const moonDirty = this.moonKey !== moonKey;
    if (moonDirty) { this.moonKey = moonKey; M.clear(AMBIENT.map(v => v * 0.9)); }
    this.top = top; this.vw = viewW; this.vh = viewH;
    const glows = this.glows = [];
    for (let row = 0; row < h; row++) {
      const y = top - row;
      for (let x = 0; x < w; x++) {
        if (moonDirty && world.get(x, y) === 0 && world.getWall(x, y) === WALL.NONE) M.addSource(x, row, MOON);
      }
    }
    for (const l of world.lanterns) {
      if (l.y > top || l.y < bot) continue;
      if (!l.lit) continue;
      const f = 0.92 + 0.08 * Math.sin(t * 13 + l.t * 7) * Math.sin(t * 5.3 + l.t);
      L.addSource(l.x, top - l.y, n255(LANTERN_RGB[l.color], f));
      glows.push({ x: l.x * TS + 4, y: -(l.y + 1) * TS + 3, rgb: n255(LANTERN_RGB[l.color], f), r: 22 });
    }
    for (const d of world.decor) {
      if (d.y > top || d.y < bot) continue;
      if (d.kind === 'window' && d.lit) {
        const c = n255(WINDOW_LIGHT[d.hue], 0.72);
        L.addSource(d.x, top - d.y, c); L.addSource(d.x + 1, top - d.y - 1, c);
        glows.push({ x: d.x * TS + 8, y: -(d.y + 1) * TS - 1, rgb: n255(WINDOW_LIGHT[d.hue], 0.5), r: 14 });
      } else if (d.kind === 'mushroom' || d.kind === 'crystal') {
        const pulse = 0.75 + 0.25 * Math.sin(t * 2 + d.v * 20);
        const c = n255(MUSHROOM_LIGHT[d.hue], 0.7 * pulse);
        L.addSource(d.x, top - d.y, c);
        glows.push({ x: d.x * TS + 4, y: -(d.y + 1) * TS + 5, rgb: c, r: 9 });
      }
    }
    for (const e of extra) {
      const tx = Math.floor(e.x / TS), ty = Math.floor(-e.y / TS);
      if (!e.noMap) L.addSource(tx, top - ty, e.rgb);
      glows.push(e);
    }
    const solid = (x, row) => isSolid(world.get(x, top - row));
    if (moonDirty) M.propagate(solid);
    L.propagate(solid, 1);
    // upload: total = moon*0.8 + points; wash = points only
    const d = this.img.data, wd = this.wimg.data;
    for (let i = 0; i < w * h; i++) {
      const k = i * 4;
      d[k] = Math.min(255, (M.r[i] * 0.8 + L.r[i]) * 255); d[k + 1] = Math.min(255, (M.g[i] * 0.8 + L.g[i]) * 255); d[k + 2] = Math.min(255, (M.b[i] * 0.8 + L.b[i]) * 255); d[k + 3] = 255;
      wd[k] = L.r[i] * 255; wd[k + 1] = L.g[i] * 255; wd[k + 2] = L.b[i] * 255; wd[k + 3] = 255;
    }
    this.ctx.putImageData(this.img, 0, 0);
    this.wctx.putImageData(this.wimg, 0, 0);
  }

  // Multiply the (opaque) tile scene by light, keep its alpha, add colour wash.
  // smooth: moving lights [{x,y,rgb,r}] drawn as soft gradients at pixel precision
  // (putting them in the tile map made the light jump a whole tile at a time).
  apply(sceneCtx, cam, maskCanvas, smooth = []) {
    const x = Math.round(-cam.x), y = Math.round(-(this.top + 1) * TS - cam.y);
    const W = this.canvas.width * TS, H = this.canvas.height * TS;
    const vw = sceneCtx.canvas.width, vh = sceneCtx.canvas.height;
    if (!this.lb || this.lb.width !== vw || this.lb.height !== vh) { this.lb = mk(vw, vh); this.lbc = this.lb.getContext('2d'); }
    const lc = this.lbc;
    lc.save();
    lc.globalCompositeOperation = 'copy'; lc.imageSmoothingEnabled = true;
    lc.drawImage(this.canvas, x, y, W, H);
    lc.globalCompositeOperation = 'lighter';
    for (const s of smooth) {
      const sx = s.x - cam.x, sy = s.y - cam.y;
      const g = lc.createRadialGradient(sx, sy, 0, sx, sy, s.r);
      const c = s.rgb.map(v => Math.min(255, v * 255) | 0).join(',');
      g.addColorStop(0, `rgba(${c},1)`); g.addColorStop(0.35, `rgba(${c},0.55)`); g.addColorStop(1, `rgba(${c},0)`);
      lc.fillStyle = g; lc.fillRect(sx - s.r, sy - s.r, s.r * 2, s.r * 2);
    }
    lc.restore();
    sceneCtx.save();
    sceneCtx.imageSmoothingEnabled = true;
    sceneCtx.globalCompositeOperation = 'multiply';
    sceneCtx.drawImage(this.lb, 0, 0);
    sceneCtx.globalCompositeOperation = 'lighter';
    sceneCtx.globalAlpha = 0.32;
    sceneCtx.drawImage(this.wash, x, y, W, H);
    sceneCtx.globalAlpha = 1;
    sceneCtx.globalCompositeOperation = 'destination-in';
    sceneCtx.imageSmoothingEnabled = false;
    sceneCtx.drawImage(maskCanvas, 0, 0);
    sceneCtx.restore();
  }

  drawGlows(ctx, cam) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const g of this.glows) {
      const x = Math.round(g.x - cam.x - g.r), y = Math.round(g.y - cam.y - g.r);
      if (x > this.vw || y > this.vh || x < -2 * g.r || y < -2 * g.r) continue;
      const spr = glowSprite(g.rgb, g.r);
      ctx.globalAlpha = spr.a;
      ctx.drawImage(spr.c, x, y);
    }
    ctx.restore();
  }
}

// Pixel-stepped halo sprites, cached by hue (normalised colour) and radius; intensity via alpha.
const glowCache = new Map();
function glowSprite(rgb, r) {
  const m = Math.max(rgb[0], rgb[1], rgb[2], 1e-3);
  const q = rgb.map(v => Math.round(v / m * 8));
  const key = q.join(',') + ':' + r;
  let c = glowCache.get(key);
  if (!c) {
    c = mk(r * 2 + 1, r * 2 + 1);
    const g = c.getContext('2d'), img = g.createImageData(c.width, c.height);
    for (let j = 0; j <= 2 * r; j++) for (let i = 0; i <= 2 * r; i++) {
      const d = Math.hypot(i - r, j - r) / r;
      if (d >= 1) continue;
      const a = Math.round(Math.pow(1 - d, 2.2) * 5) / 5;
      const k = (j * c.width + i) * 4;
      img.data[k] = q[0] * 31.875; img.data[k + 1] = q[1] * 31.875; img.data[k + 2] = q[2] * 31.875; img.data[k + 3] = a * 255;
    }
    g.putImageData(img, 0, 0);
    if (glowCache.size > 300) glowCache.clear();
    glowCache.set(key, c);
  }
  return { c, a: Math.min(1, m) * 0.55 };
}
