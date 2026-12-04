// Катакомбы: ragged caves of stone, dirt and bone behind crypt walls, mushrooms, crystals,
// water pools in flooded rooms, sparse unlit lanterns on wall brackets.
import { TILE, WALL, LANTERN_COLORS, isSolid } from '../world.js';
import { fbm, noise2 } from '../rng.js';

export function fillCatacombs(w, r, rng) {
  const S = w.seed + r.cx * 31 + r.cy * 57;
  const big = r.arena;
  for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
    const d = Math.min(x - r.x0, r.x1 - x, y - r.y0, r.y1 - y);
    const n = fbm(S + 3, x / 9, y / 7, 3);
    const edgeBias = Math.max(0, (big ? 4 : 7) - d) / 7 * 0.55;
    const islands = big ? 0 : (noise2(S + 8, x / 5, y / 3) > 0.8 ? 0.2 : 0);
    const solid = n + edgeBias + islands > (big ? 0.85 : 0.66) || y <= r.y0 + 1;
    const i = w.idx(x, y);
    const m = fbm(S + 21, x / 4, y / 4, 2);
    w.wall[i] = m > 0.62 ? WALL.DIRT : m < 0.3 ? WALL.STONE : WALL.CRYPT;
    if (solid) w.fg[i] = m > 0.6 ? TILE.DIRT : (noise2(S + 4, x / 6, y / 6) > 0.62 ? TILE.BONE : TILE.STONE);
    else w.fg[i] = TILE.AIR;
  }
  // ledges to rest on and break up long falls
  const ledges = big ? 5 : 3;
  for (let k = 0; k < ledges; k++) {
    const lw = 4 + Math.floor(rng() * 5), lx = r.x0 + 3 + Math.floor(rng() * (r.x1 - r.x0 - lw - 6)), ly = r.y0 + 8 + Math.floor(rng() * (r.y1 - r.y0 - 14));
    for (let x = lx; x < lx + lw; x++) w.fg[w.idx(x, ly)] = TILE.BONE;
  }
  // anchor: an open hollow at the room centre
  const ax = Math.floor((r.x0 + r.x1) / 2);
  const ay = r.water ? r.y0 + 14 : Math.floor((r.y0 + r.y1) / 2) - 2;
  for (let y = ay - 3; y <= ay + 3; y++) for (let x = ax - 3; x <= ax + 3; x++) w.fg[w.idx(x, y)] = TILE.AIR;
  r.anchor = { x: ax, y: ay };
  // water pools
  if (r.water) {
    r.waterLine = r.y0 + 6;
    for (let y = r.y0; y <= r.waterLine; y++) for (let x = r.x0; x <= r.x1; x++) if (w.fg[w.idx(x, y)] === TILE.AIR) w.fg[w.idx(x, y)] = TILE.WATER;
  }
  // wall-bracket lanterns, unlit: the player lights the catacombs
  let placed = 0, guard = 0;
  while (placed < (big ? 4 : 3) && guard++ < 200) {
    const x = r.x0 + 1 + Math.floor(rng() * (r.x1 - r.x0 - 2)), y = r.y0 + 4 + Math.floor(rng() * (r.y1 - r.y0 - 8));
    if (w.get(x, y) !== TILE.AIR) continue;
    const side = isSolid(w.get(x - 1, y)) ? 0 : isSolid(w.get(x + 1, y)) ? 1 : -1;
    if (side < 0 || isSolid(w.get(x, y - 1))) continue;
    if (w.lanterns.some(l => Math.abs(l.x - x) + Math.abs(l.y - y) < 8)) continue;
    w.lanterns.push({ x, y, color: LANTERN_COLORS[Math.floor(rng() * 4)], lit: false, mount: 'tile', t: rng() * 10 });
    w.decor.push({ kind: 'bracket', x, y, v: rng(), side });
    placed++;
  }
}
