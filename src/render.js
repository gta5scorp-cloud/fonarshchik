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
