// Tiny hand-made worlds for logic tests. rows: top line = highest y. '#'=stone '='=plank '~'=water '.'=air
import { TILE } from '../src/world.js';
export function gridWorld(rows) {
  const H = rows.length, W = rows[0].length;
  const map = { '#': TILE.STONE, '=': TILE.PLANK, '~': TILE.WATER, '.': TILE.AIR };
  const fg = new Uint8Array(W * H);
  rows.forEach((r, j) => [...r].forEach((c, x) => { fg[(H - 1 - j) * W + x] = map[c]; }));
  return {
    W, H, yMin: 0, version: 0,
    get(x, y) { return x < 0 || y < 0 || x >= W || y >= H ? TILE.STONE : fg[y * W + x]; },
    set(x, y, t) { if (x >= 0 && y >= 0 && x < W && y < H) { fg[y * W + x] = t; this.version++; } },
    lanterns: [], decor: [],
  };
}
// world px centre of a tile
export const px = (tx, ty) => ({ x: tx * 8 + 4, y: -(ty + 1) * 8 + 4 });
