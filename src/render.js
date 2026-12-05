// Frame composition: background -> walls -> front tiles -> sprites -> light -> glow -> particles.
import { renderChunk, TS } from './tiles.js';
import { CELL_W, CELL_H } from './world.js';

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const mkCanvas = (w, h) => (typeof OffscreenCanvas !== 'undefined' && typeof document === 'undefined') ? new OffscreenCanvas(w, h) : mk(w, h);

// Rendered chunk canvases, least-recently-used eviction, a per-frame build budget
// (building a chunk is per-pixel work, so at most a couple per frame to avoid hitches).
export class ChunkCache {
  constructor(world, cap = 30, render = (w, cx, cy) => renderChunk(w, cx, cy, mkCanvas)) {
    this.world = world; this.cap = cap; this.render = render;
    this.map = new Map(); this.left = 1;
  }
  budget(n) { this.left = n; }
  get size() { return this.map.size; }
  get(cx, cy) {
    const k = cx + ',' + cy;
    let e = this.map.get(k);
    if (e) { this.map.delete(k); this.map.set(k, e); return e; }
    if (this.left <= 0) return null;
    this.left--;
    e = this.render(this.world, cx, cy);
    this.map.set(k, e);
    while (this.map.size > this.cap) this.map.delete(this.map.keys().next().value);
    return e;
  }
  // re-render one chunk after tiles changed (planks broken, doors)
  invalidateAt(x, y) { this.map.delete(Math.floor(x / CELL_W) + ',' + Math.floor(y / CELL_H)); }
  invalidate() { this.map.clear(); }
}

// Camera: cam.x/cam.y = world pixel coords of the screen's top-left. World pixel Y = -(tileY+1)*8 at a tile's top.
export function visibleChunks(cam, viewW, viewH) {
  const tx0 = Math.floor(cam.x / TS), tx1 = Math.floor((cam.x + viewW - 1) / TS);
  const ty0 = Math.floor(-(cam.y + viewH) / TS), ty1 = Math.floor(-cam.y / TS);
  const out = [];
  for (let cy = Math.floor(ty0 / CELL_H); cy <= Math.floor(ty1 / CELL_H); cy++)
    for (let cx = Math.floor(tx0 / CELL_W); cx <= Math.floor(tx1 / CELL_W); cx++) out.push([cx, cy]);
  return out;
}

export function clampCamera(cam, world, view) {
  const wpx = world.W * TS, top = -(world.yMin + world.H) * TS, bot = -world.yMin * TS;
  cam.x = wpx <= view.w ? (wpx - view.w) / 2 : Math.max(0, Math.min(wpx - view.w, cam.x));
  cam.y = Math.max(top, Math.min(bot - view.h, cam.y));
  return cam;
}

export function drawTiles(ctx, cache, cam, view, layer) {
  for (const [cx, cy] of visibleChunks(cam, view.w, view.h)) {
    if (cx < 0 || cx * CELL_W >= cache.world.W) continue;
    if (cy * CELL_H < cache.world.yMin || cy * CELL_H >= cache.world.yMin + cache.world.H) continue;
    const e = cache.get(cx, cy); if (!e) continue;
    ctx.drawImage(e[layer], Math.round(cx * CELL_W * TS - cam.x), Math.round(-(cy + 1) * CELL_H * TS - cam.y));
  }
}

// ---------------- lighting ----------------
import { LightMap } from './light.js';
import { isSolid, WALL, TILE } from './world.js';
import { LANTERN_RGB, WINDOW_LIGHT, MUSHROOM_LIGHT, AMBIENT, AMBIENT_DEEP } from './palette.js';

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
    const h = Math.ceil(viewH / TS) + 2 + 2 * MARGIN, w = Math.ceil(viewW / TS) + 2 + 2 * MARGIN;
    const top = Math.floor(-cam.y / TS) + MARGIN, bot = top - h + 1;
    const left = Math.floor(cam.x / TS) - MARGIN, right = left + w - 1;
    if (!this.map || this.map.h !== h || this.map.w !== w) {
      this.moonKey = null;
      this.map = new LightMap(w, h); this.pts = new LightMap(w, h);
      this.canvas.width = this.wash.width = w; this.canvas.height = this.wash.height = h;
      this.img = this.ctx.createImageData(w, h); this.wimg = this.wctx.createImageData(w, h);
    }
    const M = this.map, L = this.pts; L.clear([0, 0, 0]);
    const moonKey = top + ':' + left + ':' + world.version;
    const moonDirty = this.moonKey !== moonKey;
    if (moonDirty) {
      this.moonKey = moonKey; M.clear(AMBIENT.map(v => v * 0.9));
      // underground is much darker: only lanterns, mushrooms and the player light it
      for (let row = 0; row < h; row++) if (top - row < 0) for (let col = 0; col < w; col++) {
        const i = row * w + col; M.r[i] = AMBIENT_DEEP[0]; M.g[i] = AMBIENT_DEEP[1]; M.b[i] = AMBIENT_DEEP[2];
      }
    }
    this.top = top; this.left = left; this.vw = viewW; this.vh = viewH;
    const glows = this.glows = [];
    if (moonDirty) for (let row = 0; row < h; row++) {
      const y = top - row;
      for (let col = 0; col < w; col++) {
        const x = left + col;
        const k = world.get(x, y);
        if (y >= 0 && (k === 0 || k === TILE.VOID) && world.getWall(x, y) === WALL.NONE) M.addSource(col, row, MOON);
      }
    }
    const inWin = (x, y) => y <= top && y >= bot && x >= left && x <= right;
    for (const l of world.lanterns) {
      if (!inWin(l.x, l.y) || !l.lit) continue;
      const f = 0.92 + 0.08 * Math.sin(t * 13 + l.t * 7) * Math.sin(t * 5.3 + l.t);
      const k = l.great ? 1.15 : 1;
      L.addSource(l.x - left, top - l.y, n255(LANTERN_RGB[l.color], f * k));
      if (l.great) { L.addSource(l.x - left, top - l.y + 1, n255(LANTERN_RGB[l.color], f)); L.addSource(l.x - left, top - l.y - 1, n255(LANTERN_RGB[l.color], f)); }
      glows.push({ x: l.x * TS + 4, y: -(l.y + 1) * TS + 3, rgb: n255(LANTERN_RGB[l.color], f), r: l.great ? 34 : 22 });
    }
    for (const d of world.decor) {
      if (!inWin(d.x, d.y)) continue;
      if (d.kind === 'window' && d.lit) {
        const c = n255(WINDOW_LIGHT[d.hue], 0.72);
        L.addSource(d.x - left, top - d.y, c); L.addSource(d.x + 1 - left, top - d.y - 1, c);
        glows.push({ x: d.x * TS + 8, y: -(d.y + 1) * TS - 1, rgb: n255(WINDOW_LIGHT[d.hue], 0.5), r: 14 });
      } else if (d.kind === 'gear') { // the clockwork gives off a faint warm glow of polished brass
        L.addSource(d.x - left, top - d.y, [0.2, 0.13, 0.06]);
      } else if (d.kind === 'spire') { // great crystal spires shine cold from within
        const pulse = 0.8 + 0.2 * Math.sin(t * 1.3 + d.v * 30);
        const c = d.hue ? [0.32 * pulse, 0.16 * pulse, 0.5 * pulse] : [0.14 * pulse, 0.32 * pulse, 0.55 * pulse];
        const ty = d.up ? d.y + Math.floor(d.h / 2) : d.y - Math.floor(d.h / 2);
        L.addSource(d.x + 1 - left, top - ty, c);
        glows.push({ x: d.x * TS + 8, y: -(ty + 1) * TS + 4, rgb: c, r: 18 + d.h * 3 });
      } else if (d.kind === 'mushroom' || d.kind === 'crystal') {
        const pulse = 0.75 + 0.25 * Math.sin(t * 2 + d.v * 20);
        const c = n255(MUSHROOM_LIGHT[d.hue], 0.7 * pulse);
        L.addSource(d.x - left, top - d.y, c);
        glows.push({ x: d.x * TS + 4, y: -(d.y + 1) * TS + 5, rgb: c, r: 9 });
      }
    }
    for (const e of extra) {
      const tx = Math.floor(e.x / TS), ty = Math.floor(-e.y / TS);
      if (!e.noMap) L.addSource(tx - left, top - ty, e.rgb);
      if (!e.noGlow) glows.push(e);
    }
    const solid = (col, row) => { const k = world.get(left + col, top - row); return isSolid(k) && k !== TILE.VOID && k !== TILE.WEB && k !== TILE.THORN; };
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
    const x = Math.round(this.left * TS - cam.x), y = Math.round(-(this.top + 1) * TS - cam.y);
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
