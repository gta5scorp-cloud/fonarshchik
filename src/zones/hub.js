// Нижний город: a night street of plaster houses on cobbles under the open sky, the square with
// the Great lantern and the Star Gate that carries the flame to the other districts.
import { TILE, WALL, GROUND_TOP, LANTERN_COLORS, isSolid } from '../world.js';

export function fillHub(w, r, rng) {
  const lantern = (x, y, mount = 'tile', extra = {}) => {
    if (isSolid(w.get(x, y)) || w.lanterns.some(l => l.x === x && l.y === y)) return false;
    w.lanterns.push({ x, y, color: LANTERN_COLORS[Math.floor(rng() * 4)], lit: true, mount, t: rng() * 10, ...extra });
    return true;
  };
  const decor = (kind, x, y, extra = {}) => w.decor.push({ kind, x, y, v: rng(), ...extra });
  const set = (x, y, t) => { if (w.inside(x, y)) w.fg[w.idx(x, y)] = t; };
  const setW = (x, y, t) => w.setWall(x, y, t);

  // house body on floor row fy (slab at fy), returns its extent
  const house = (x0, fy, onGround) => {
    const hh = 5 + Math.floor(rng() * 3), hw = 7 + Math.floor(rng() * 4), x1 = x0 + hw;
    const roof = TILE.ROOF_A + Math.floor(rng() * 3), plaster = WALL.PLASTER_A + Math.floor(rng() * 3), brick = rng() < 0.3;
    for (let y = fy + 1; y <= fy + hh; y++) for (let x = x0; x <= x1; x++) { set(x, y, TILE.AIR); setW(x, y, brick ? WALL.BRICK : plaster); }
    let r0 = x0 - 1, r1 = x1 + 1, ry = fy + hh + 1;
    while (r1 - r0 >= 1 && ry <= fy + hh + 5) { for (let x = r0; x <= r1; x++) set(x, ry, roof); r0++; r1--; ry++; }
    const cx = x0 + 1 + Math.floor(rng() * Math.max(1, hw - 2));
    let cy = fy + hh + 1; while (isSolid(w.get(cx, cy)) && cy < fy + hh + 7) cy++;
    set(cx, cy, TILE.BRICK); set(cx, cy + 1, TILE.BRICK); decor('chimney', cx, cy + 2);
    const winY = fy + Math.max(2, hh - 3), wins = [];
    for (let x = x0 + 1 + Math.floor(rng() * 2); x + 1 < x1; x += 3 + Math.floor(rng() * 2)) { wins.push(x); decor('window', x, winY, { lit: rng() < 0.8, hue: Math.floor(rng() * 4) }); }
    decor('frame', x0, fy + 1, { x1, y1: fy + hh, brick, wins, winY });
    if (onGround) decor('door', x0 + 2 + Math.floor(rng() * (hw - 4)), fy + 1);
    else if (rng() < 0.7) decor('flowerbox', x0 + 2, winY - 1);
    if (rng() < 0.5) decor('sign', x1, fy + hh - 1, { side: 0 });
    lantern(rng() < 0.5 ? x0 - 1 : x1 + 1, fy + hh);
    return { x0, x1, top: Math.max(ry, cy + 2), roofY: fy + hh + 1 };
  };

  // street: cobbles over dirt
  for (let x = r.x0 - 2; x <= r.x1 + 2; x++) { if (w.get(x, GROUND_TOP) !== TILE.AIR) set(x, GROUND_TOP, TILE.COBBLE); }
  const plaza = r.content && r.content.great ? Math.floor((r.x0 + r.x1) / 2) : null;
  let x = r.x0 + 2 + Math.floor(rng() * 3), prev = null;
  while (x < r.x1 - 9) {
    if (plaza != null && x + 11 > plaza - 25 && x < plaza + 10) {
      // the square: the Star Gate, the Great lantern on a pedestal, the old lamplighter, lampposts
      w.portals.push({ zone: 'hub', x: plaza - 18, y: GROUND_TOP + 1, room: r.id });
      decor('lamppost', plaza - 25, GROUND_TOP + 1); lantern(plaza - 25, GROUND_TOP + 4, 'post');
      decor('pedestal', plaza - 1, GROUND_TOP + 1, { w: 3 });
      w.lanterns.push({ x: plaza, y: GROUND_TOP + 2, color: 'amber', lit: true, mount: 'great', t: 1, great: true, id: r.content.great });
      w.npcs.push({ kind: 'lamplighter', x: plaza + 5, y: GROUND_TOP + 1 });
      decor('lamppost', plaza - 9, GROUND_TOP + 1); lantern(plaza - 9, GROUND_TOP + 4, 'post');
      decor('lamppost', plaza + 9, GROUND_TOP + 1); lantern(plaza + 9, GROUND_TOP + 4, 'post');
      x = plaza + 12; prev = null; continue;
    }
    const h = house(x, GROUND_TOP, true);
    if (prev && rng() < 0.7) decor('garland', prev.x1 + 1, Math.min(prev.roofY, h.roofY) - 1, { x1: h.x0 - 1, sag: 1 + rng() * 2.5 });
    const gap = 3 + Math.floor(rng() * 4);
    if (gap >= 5) { decor('lamppost', h.x1 + 1 + (gap >> 1), GROUND_TOP + 1); lantern(h.x1 + 1 + (gap >> 1), GROUND_TOP + 4, 'post'); }
    prev = h; x = h.x1 + 1 + gap;
  }
  r.anchor = { x: Math.floor((r.x0 + r.x1) / 2), y: GROUND_TOP + 2 };
}
