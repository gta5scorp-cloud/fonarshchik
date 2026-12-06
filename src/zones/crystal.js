// Кристальные пещеры: caverns inside the mountain under the Lighthouse. Dark violet stone with
// geode walls, veins and clusters of blue crystal that glow, great crystal spires rising from the
// floors and hanging from the ceilings, an underground lake. Here Lira sleeps inside a crystal.
import { TILE, WALL, LANTERN_COLORS, isSolid } from '../world.js';
import { fbm, noise2 } from '../rng.js';

export function fillCrystal(w, r, rng) {
  const S = w.seed + r.cx * 41 + r.cy * 67;
  const big = r.arena;
  const set = (x, y, t) => { if (w.inside(x, y)) w.fg[w.idx(x, y)] = t; };
  const get = (x, y) => w.get(x, y);
  const decor = (kind, x, y, extra = {}) => w.decor.push({ kind, x, y, v: rng(), ...extra });

  // 0. the shell between rooms is solid rock (exits are carved through it later)
  for (let y = r.Y0; y <= r.Y1; y++) for (let x = r.X0; x <= r.X1; x++) { set(x, y, TILE.STONE); w.setWall(x, y, WALL.GEODE); }
  // 1. the cave: rounded stone, crystal veins where the noise runs in thin bands
  for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
    const d = Math.min(x - r.x0, r.x1 - x, y - r.y0, r.y1 - y);
    const n = fbm(S + 3, x / 11, y / 9, 3);
    const edge = Math.max(0, (big ? 5 : 7) - d) / 7 * 0.6;
    const solid = n + edge > (big ? 0.88 : r.flood ? 0.8 : 0.68) || y <= r.y0 + 1;
    const i = w.idx(x, y);
    w.wall[i] = WALL.GEODE;
    if (!solid) { w.fg[i] = TILE.AIR; continue; }
    const vein = Math.abs(fbm(S + 9, x / 7, y / 5, 2) - 0.5) < 0.035;
    w.fg[i] = vein || noise2(S + 5, x / 4, y / 4) > 0.82 ? TILE.CRYSTAL : TILE.STONE;
  }
  // 2. crystal ledges (big rooms get perches)
  const ledges = big ? 6 : r.flood ? 2 : 3;
  for (let k = 0; k < ledges; k++) {
    const lw = 4 + Math.floor(rng() * 5), lx = r.x0 + 3 + Math.floor(rng() * (r.x1 - r.x0 - lw - 6)), ly = r.y0 + 8 + Math.floor(rng() * (r.y1 - r.y0 - 14));
    for (let x = lx; x < lx + lw; x++) set(x, ly, TILE.CRYSTAL);
  }
  // 3. the anchor hollow
  const ax = Math.floor((r.x0 + r.x1) / 2);
  const ay = big ? r.y0 + 10 : r.flood ? r.y1 - 10 : Math.floor((r.y0 + r.y1) / 2) - 2;
  for (let y = ay - 4; y <= ay + 4; y++) for (let x = ax - (big ? 16 : 4); x <= ax + (big ? 16 : 4); x++) if (y > r.y0 + 1) set(x, y, TILE.AIR);
  if (big) for (let y = r.y0 + 6; y <= r.y1 - 6; y++) for (let x = r.x0 + 8; x <= r.x1 - 8; x++) {
    // the serpent needs room: a wide open cavern with a few crystal pillars
    const pil = [0.25, 0.75].some(f => Math.abs(x - (r.x0 + (r.x1 - r.x0) * f)) < 2) && (y < r.y0 + 14 || y > r.y1 - 14);
    if (!pil) set(x, y, TILE.AIR); else set(x, y, TILE.CRYSTAL);
  }
  r.anchor = { x: ax, y: ay };
  // the lake: its door to the heart sits high, above the water
  if (r.flood) { r.doorY = r.y1 - 14; r.floodLine = r.y1 - 18; }

  // 4. great crystal spires on floors and ceilings (drawn in front, lit)
  for (let x = r.x0 + 3; x <= r.x1 - 3; x++) {
    if (rng() > (big ? 0.16 : 0.1)) continue;
    for (let y = r.y0 + 2; y < r.y1 - 2; y++) {
      if (get(x, y) !== TILE.AIR) continue;
      if (isSolid(get(x, y - 1)) && (get(x, y + 3) === TILE.AIR || get(x, y + 3) === TILE.WATER)) { decor('spire', x, y, { h: 2 + Math.floor(rng() * 4), up: 1, hue: rng() < 0.75 ? 0 : 1, span: 2 }); break; }
    }
  }
  for (let x = r.x0 + 3; x <= r.x1 - 3; x++) {
    if (rng() > (big ? 0.14 : 0.08)) continue;
    for (let y = r.y1 - 2; y > r.y0 + 2; y--) {
      if (get(x, y) !== TILE.AIR) continue;
      if (isSolid(get(x, y + 1)) && get(x, y - 3) === TILE.AIR) { decor('spire', x, y, { h: 2 + Math.floor(rng() * 3), up: 0, hue: rng() < 0.75 ? 0 : 1, span: 2 }); break; }
    }
  }

  // the lake bed: a forest of drowned crystals glowing under the water
  if (r.flood) for (let x = r.x0 + 2; x <= r.x1 - 2; x += 2 + Math.floor(rng() * 3)) {
    for (let y = r.y0 + 2; y < r.floodLine - 3; y++) {
      if (get(x, y) !== TILE.AIR || !isSolid(get(x, y - 1))) continue;
      decor('spire', x, y, { h: 1 + Math.floor(rng() * 4), up: 1, hue: rng() < 0.6 ? 0 : 1, span: 2 }); break;
    }
  }
  // 5. lanterns on brackets
  let placed = 0, guard = 0;
  while (placed < (big ? 4 : 3) && guard++ < 300) {
    const x = r.x0 + 1 + Math.floor(rng() * (r.x1 - r.x0 - 2)), y = r.y0 + 4 + Math.floor(rng() * (r.y1 - r.y0 - 8));
    if (get(x, y) !== TILE.AIR || (r.flood && y <= r.floodLine + 1)) continue;
    const side = isSolid(get(x - 1, y)) ? 0 : isSolid(get(x + 1, y)) ? 1 : -1;
    if (side < 0 || isSolid(get(x, y - 1))) continue;
    if (w.lanterns.some(l => Math.abs(l.x - x) + Math.abs(l.y - y) < 9)) continue;
    w.lanterns.push({ x, y, color: LANTERN_COLORS[Math.floor(rng() * 4)], lit: false, mount: 'tile', t: rng() * 10 });
    decor('bracket', x, y, { side });
    placed++;
  }
}
