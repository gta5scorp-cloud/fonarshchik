// Часовая башня: the inside of the great clock above the rooftops. A brick shell, dark panelled
// walls with turning gears, brass girders at staggered heights, round windows that look out on the
// night city, pendulums swinging across the halls. The arena is the back of the clock face itself.
import { TILE, WALL, LANTERN_COLORS, isSolid } from '../world.js';

const TS = 8;

export function fillClock(w, r, rng) {
  const set = (x, y, t) => { if (w.inside(x, y)) w.fg[w.idx(x, y)] = t; };
  const setW = (x, y, t) => w.setWall(x, y, t);
  const get = (x, y) => w.get(x, y);
  const decor = (kind, x, y, extra = {}) => w.decor.push({ kind, x, y, v: rng(), ...extra });
  const big = r.arena;
  const top = !w.rooms.some(o => o !== r && o.zone === 'clock' && o.cy === r.cy + r.h && o.cx <= r.cx + r.w - 1 && o.cx + o.w - 1 >= r.cx);

  // 1. brick shell, the panelled hall inside
  for (let y = r.Y0; y <= r.Y1; y++) for (let x = r.X0; x <= r.X1; x++) { set(x, y, TILE.BRICK); setW(x, y, WALL.BRICK); }
  const thick = (y, left) => 1 + Math.floor(((Math.sin(y * 0.31 + (left ? 1 : 4) + r.cx) + 1) * 0.5 + rng() * 0.2) * 2.2);
  for (let y = r.y0; y <= r.y1; y++) {
    const l = r.x0 + thick(Math.floor(y / 6), true), rr = r.x1 - thick(Math.floor(y / 6), false);
    for (let x = l; x <= rr; x++) { set(x, y, TILE.AIR); setW(x, y, WALL.GEAR); }
  }
  // floor: brick with a brass girder on top; ceiling with a girder under it
  for (let x = r.x0; x <= r.x1; x++) {
    for (let y = r.y0; y <= r.y0 + 1; y++) set(x, y, TILE.BRICK);
    set(x, r.y0 + 2, TILE.BRASS);
    if (!top || !big) { set(x, r.y1, TILE.BRICK); set(x, r.y1 - 1, TILE.BRASS); }
  }

  // 2. round windows onto the night town (no wall behind: the sky panorama and the moon show through)
  const nWin = big ? 4 : 1 + (rng() < 0.6 ? 1 : 0);
  for (let k = 0; k < nWin; k++) {
    const R = big ? 4 : 3 + (rng() < 0.4 ? 1 : 0);
    const cx = big ? (k % 2 ? r.x1 - 10 : r.x0 + 10) : (k ? r.x1 - 7 - R : r.x0 + 7 + R);
    const cy = big ? r.y0 + 22 + Math.floor(k / 2) * 34 : r.y0 + 14 + Math.floor(rng() * (r.y1 - r.y0 - 26));
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (i * i + j * j <= R * R + 1 && get(cx + i, cy + j) === TILE.AIR) setW(cx + i, cy + j, WALL.NONE);
    decor('rosewin', cx, cy, { r: R, span: R + 2 });
  }

  // 3. girders at staggered heights, reaching from alternating walls; pendulum halls keep the middle clear
  const pend = r.pendulums || 0;
  if (!big) {
    const levels = [r.y0 + 11, r.y0 + 20, r.y0 + 28];
    levels.forEach((gy, i) => {
      const fromLeft = (i + r.cx + r.cy) % 2 === 0;
      const len = pend ? 7 + Math.floor(rng() * 3) : 16 + Math.floor(rng() * 6);
      const x0 = fromLeft ? r.x0 : r.x1 - len, x1 = fromLeft ? r.x0 + len : r.x1;
      for (let x = x0; x <= x1; x++) if (get(x, gy) === TILE.AIR) set(x, gy, TILE.BRASS);
      decor('truss', fromLeft ? x0 + 1 : x1 - 4, gy - 1, { side: fromLeft ? 0 : 1 });
      // a wooden walkway with a lantern hook over the far end
      if (!pend && rng() < 0.5) for (let x = (fromLeft ? x1 + 4 : x0 - 9); x <= (fromLeft ? x1 + 9 : x0 - 4); x++) if (get(x, gy) === TILE.AIR) set(x, gy, TILE.WOOD);
    });
  } else {
    // arena perches in the four corners
    for (const [px, py, fl] of [[r.x0 + 3, r.y0 + 24, 0], [r.x1 - 12, r.y0 + 24, 1], [r.x0 + 3, r.y0 + 52, 0], [r.x1 - 12, r.y0 + 52, 1]]) {
      for (let x = px; x < px + 10; x++) if (get(x, py) === TILE.AIR) set(x, py, TILE.BRASS);
      decor('truss', fl ? px + 6 : px + 1, py - 1, { side: fl });
    }
  }

  // 4. gears on the walls (drawn turning, behind the girders), axles joining some of them
  const nG = big ? 10 : 5 + Math.floor(rng() * 3);
  const gears = [];
  for (let k = 0, guard = 0; k < nG && guard < 200; guard++) {
    const R = big ? 10 + Math.floor(rng() * 18) : 6 + Math.floor(rng() * 16); // px
    const gx = r.x0 + 4 + Math.floor(rng() * (r.x1 - r.x0 - 8)), gy = r.y0 + 5 + Math.floor(rng() * (r.y1 - r.y0 - 10));
    if (big && Math.hypot(gx - (r.x0 + r.x1) / 2, gy - (r.y0 + r.y1) / 2) < 26) continue; // the dial owns the middle
    if (gears.some(g => Math.hypot((g.x - gx) * TS, (g.y - gy) * TS) < (g.r + R) * 0.9)) continue;
    const teeth = Math.max(8, Math.round(R * 0.7));
    gears.push({ x: gx, y: gy, r: R });
    decor('gear', gx, gy, { r: R, teeth, sp: (0.6 + rng() * 0.8) * (rng() < 0.5 ? 1 : -1) * 8 / R, span: Math.ceil(R / TS) + 1 });
    k++;
  }
  if (big) decor('dial', Math.floor((r.x0 + r.x1) / 2), Math.floor((r.y0 + r.y1) / 2), { span: 22 });

  // 5. pendulums hung from the ceiling girder: {x,y} pivot in world px, len px, swing
  for (let k = 0; k < pend; k++) {
    const px = r.x0 + Math.round((k + 1) * (r.x1 - r.x0) / (pend + 1));
    const py = r.y1 - 1;
    const len = (18 + Math.floor(rng() * 6)) * TS;
    w.pendulums.push({ x: px * TS + 4, y: -py * TS, len, amp: 0.75 + rng() * 0.2, sp: 1.5 + rng() * 0.4, ph: k * 1.9 + rng(), room: r.id });
    decor('pivot', px, py - 1);
  }

  // 6. the anchor: an open hollow in the middle (the arena's is low, under the dial)
  const ax = Math.floor((r.x0 + r.x1) / 2), ay = big ? r.y0 + 8 : Math.floor((r.y0 + r.y1) / 2);
  if (!big) for (let y = ay - 3; y <= ay + 3; y++) for (let x = ax - 4; x <= ax + 4; x++) if (get(x, y) !== TILE.BRICK || (x > r.x0 + 3 && x < r.x1 - 3)) set(x, y, TILE.AIR);
  r.anchor = { x: ax, y: ay };

  // 7. lanterns on brackets, along the walls and girders
  let placed = 0, guard = 0;
  while (placed < (big ? 4 : 3) && guard++ < 400) {
    const lx = r.x0 + 1 + Math.floor(rng() * (r.x1 - r.x0 - 2)), ly = r.y0 + 6 + Math.floor(rng() * (r.y1 - r.y0 - 10));
    if (get(lx, ly) !== TILE.AIR || w.getWall(lx, ly) === WALL.NONE) continue;
    const sd = isSolid(get(lx - 1, ly)) ? 0 : isSolid(get(lx + 1, ly)) ? 1 : -1;
    if (sd < 0 || isSolid(get(lx, ly - 1))) continue;
    if (w.lanterns.some(l => Math.abs(l.x - lx) + Math.abs(l.y - ly) < 10)) continue;
    if (w.pendulums.some(p => p.room === r.id && Math.abs(p.x / TS - lx) < 3)) continue;
    w.lanterns.push({ x: lx, y: ly, color: LANTERN_COLORS[Math.floor(rng() * 4)], lit: false, mount: 'tile', t: rng() * 10 });
    decor('bracket', lx, ly, { side: sd });
    placed++;
  }
}
