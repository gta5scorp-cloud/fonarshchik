// Крыши и мосты: courtyards high above the town, framed by the brick masses of tall houses.
// The sky is open (moonlight, aurora); house tops with plaster facades and tiled roofs stand on
// the bottom, balconies jut from the side walls, plank bridges and laundry lines span the gap,
// copper domes carry weathervanes. Some rooms are windy: streams carry the flame, updrafts lift it.
import { TILE, WALL, LANTERN_COLORS, isSolid } from '../world.js';
import { fbm } from '../rng.js';

export function fillRoofs(w, r, rng) {
  const ROOFS = [TILE.ROOF_A, TILE.ROOF_B, TILE.ROOF_C, TILE.SLATE];
  const PLASTERS = [WALL.PLASTER_A, WALL.PLASTER_B, WALL.PLASTER_C];
  const S = w.seed + r.cx * 37 + r.cy * 61;
  const set = (x, y, t) => { if (w.inside(x, y)) w.fg[w.idx(x, y)] = t; };
  const setW = (x, y, t) => w.setWall(x, y, t);
  const get = (x, y) => w.get(x, y);
  const decor = (kind, x, y, extra = {}) => w.decor.push({ kind, x, y, v: rng(), ...extra });
  const big = r.arena;
  const topRow = !w.rooms.some(o => o.cy + o.h - 1 >= r.cy + r.h && o !== r) || r.cy + r.h - 1 >= 4;

  // 1. sky everywhere in the cell
  for (let y = r.Y0; y <= r.Y1; y++) for (let x = r.X0; x <= r.X1; x++) { set(x, y, TILE.AIR); setW(x, y, WALL.NONE); }

  // 2. side masses: brick walls of tall houses, their thickness stepping every few rows,
  //    with copper cornices where a step juts out
  const side = (left) => {
    let y = r.Y0, th = 3 + Math.floor(rng() * 3);
    while (y <= r.Y1) {
      const seg = 5 + Math.floor(rng() * 7);
      th = Math.max(3, Math.min(big ? 5 : 8, th + Math.floor(rng() * 5) - 2));
      for (let yy = y; yy < y + seg && yy <= r.Y1; yy++) for (let k = 0; k < th; k++) {
        const x = left ? r.X0 + k : r.X1 - k;
        set(x, yy, TILE.BRICK); setW(x, yy, WALL.BRICK);
      }
      // cornice on the top of each step
      const cy = Math.min(r.Y1, y + seg - 1);
      for (let k = 0; k <= th; k++) { const x = left ? r.X0 + k : r.X1 - k; if (cy + 1 <= r.Y1 && !isSolid(get(x, cy + 1))) set(x, cy, TILE.COPPER); }
      y += seg;
    }
  };
  side(true); side(false);

  // 3. top: eaves of the house above (slate underside), unless this is the top of the world
  if (!topRow) {
    for (let x = r.X0; x <= r.X1; x++) {
      const th = 3 + Math.floor(fbm(S + 5, x / 6, 0, 2) * 4);
      for (let k = 0; k < th; k++) { set(x, r.Y1 - k, k === th - 1 ? TILE.SLATE : TILE.BRICK); setW(x, r.Y1 - k, WALL.BRICK); }
    }
  }

  // 4. bottom: a row of house tops. Brick base, a plaster facade with windows, a tiled roof, chimneys
  let x = r.X0 + 2;
  const tops = [];
  while (x < r.X1 - 3) {
    const bw = 6 + Math.floor(rng() * 6), x1 = Math.min(r.X1 - 2, x + bw);
    const base = r.Y0 + 3 + Math.floor(rng() * (big ? 3 : 6));
    for (let xx = x; xx <= x1; xx++) for (let y = r.Y0; y <= base; y++) { set(xx, y, TILE.BRICK); setW(xx, y, WALL.BRICK); }
    for (let xx = x; xx <= x1; xx++) set(xx, base, TILE.COPPER);
    let top = base;
    if (x1 - x >= 6 && rng() < (big ? 0.5 : 0.8)) { // a little house on top
      const hh = 4 + Math.floor(rng() * 3), hx0 = x + 1, hx1 = x1 - 1, pl = PLASTERS[Math.floor(rng() * 3)];
      for (let y = base + 1; y <= base + hh; y++) for (let xx = hx0; xx <= hx1; xx++) setW(xx, y, pl);
      const wins = [];
      for (let wx = hx0 + 1; wx + 1 < hx1; wx += 3 + Math.floor(rng() * 2)) { wins.push(wx); decor('window', wx, base + hh - 1, { lit: rng() < 0.55, hue: Math.floor(rng() * 4) }); }
      decor('frame', hx0, base + 1, { x1: hx1, y1: base + hh, brick: false, wins, winY: base + hh - 1 });
      const roof = ROOFS[Math.floor(rng() * ROOFS.length)];
      let r0 = hx0 - 1, r1 = hx1 + 1, ry = base + hh + 1;
      while (r1 - r0 >= 1 && ry <= base + hh + 5) { for (let xx = r0; xx <= r1; xx++) set(xx, ry, roof); r0++; r1--; ry++; }
      top = ry;
      const cx = hx0 + 1 + Math.floor(rng() * Math.max(1, hx1 - hx0 - 2));
      let cy = base + hh + 1; while (isSolid(get(cx, cy)) && cy < base + hh + 7) cy++;
      set(cx, cy, TILE.BRICK); set(cx, cy + 1, TILE.BRICK); decor('chimney', cx, cy + 2);
      top = Math.max(top, cy + 2);
    } else if (x1 - x >= 5 && rng() < 0.6) { // a copper dome with a weathervane
      const cxm = (x + x1) / 2, R = Math.min(4, (x1 - x) / 2);
      for (let xx = x; xx <= x1; xx++) {
        const h = Math.floor(Math.sqrt(Math.max(0, R * R - (xx - cxm) * (xx - cxm))));
        for (let k = 1; k <= h; k++) set(xx, base + k, TILE.COPPER);
      }
      decor('vane', Math.round(cxm), base + Math.floor(R) + 1, { h: 4 + Math.floor(rng() * 3) });
      top = base + R + 5;
    }
    tops.push({ x0: x, x1, base, top });
    if (rng() < 0.3) decor('pigeon', x + 1 + Math.floor(rng() * (x1 - x - 1)), base + 1, { flip: rng() < 0.5 });
    x = x1 + 2 + Math.floor(rng() * 4);
  }

  // 5. balconies jutting from the side walls, plank bridges and laundry lines across
  const inner = (y, left) => { let xx = left ? r.X0 : r.X1; while (isSolid(get(xx, y)) && xx > r.X0 - 1 && xx < r.X1 + 1) xx += left ? 1 : -1; return xx; };
  const levels = big ? [] : [r.Y0 + 14 + Math.floor(rng() * 4), r.Y0 + 24 + Math.floor(rng() * 5)];
  levels.forEach((by, i) => {
    const l = inner(by, true), rr = inner(by, false);
    if (rr - l < 10) return;
    if (i === 0 || rng() < 0.5) {
      // bridge with gaps every few planks
      for (let xx = l; xx <= rr; xx++) if ((xx - l) % 9 !== 5 && (xx - l) % 9 !== 6) set(xx, by, TILE.WOOD);
      decor('rope', l, by + 1, { x1: rr - 2 });
    }
    if (rng() < 0.85) decor('laundry', l, by + 6 + Math.floor(rng() * 3), { x1: rr, sag: 1.5 + rng() * 2.5 });
    // a balcony house on one side
    const left = rng() < 0.5, bx0 = left ? l : rr - 9, bx1 = bx0 + 9, fy = by + 9 + Math.floor(rng() * 3);
    if (fy + 8 < r.Y1 - 5) {
      for (let xx = bx0 - 1; xx <= bx1 + 1; xx++) set(xx, fy, TILE.WOOD);
      decor('supports', bx0, fy - 1, { w: bx1 - bx0 + 1, side: left ? 0 : 1 });
      const pl = PLASTERS[Math.floor(rng() * 3)], hh = 5;
      for (let y = fy + 1; y <= fy + hh; y++) for (let xx = bx0; xx <= bx1; xx++) setW(xx, y, pl);
      const wins = [bx0 + 2, bx0 + 6];
      for (const wx of wins) decor('window', wx, fy + hh - 1, { lit: rng() < 0.7, hue: Math.floor(rng() * 4) });
      decor('frame', bx0, fy + 1, { x1: bx1, y1: fy + hh, brick: false, wins, winY: fy + hh - 1 });
      if (rng() < 0.7) decor('flowerbox', bx0 + 2, fy + hh - 2);
      const roof = ROOFS[Math.floor(rng() * ROOFS.length)];
      let r0 = bx0 - 1, r1 = bx1 + 1, ry = fy + hh + 1;
      while (r1 - r0 >= 1 && ry <= fy + hh + 4) { for (let xx = r0; xx <= r1; xx++) set(xx, ry, roof); r0++; r1--; ry++; }
    }
  });

  // 6. the anchor: an open hollow in the middle; arenas keep their whole middle clear
  const ax = Math.floor((r.x0 + r.x1) / 2), ay = big ? r.y0 + 14 : Math.floor((r.y0 + r.y1) / 2);
  const cr = big ? 14 : 4;
  for (let y = ay - (big ? 4 : 3); y <= ay + cr; y++) for (let xx = ax - cr; xx <= ax + cr; xx++) {
    if (isSolid(get(xx, y)) && get(xx, y) !== TILE.BRICK || !big) set(xx, y, TILE.AIR);
  }
  if (big) { // a central bell-tower stump for the Great lantern, and perches for the fight
    for (let y = r.Y0; y <= ay - 1; y++) for (let xx = ax - 4; xx <= ax + 4; xx++) { set(xx, y, TILE.BRICK); setW(xx, y, WALL.BRICK); }
    for (let xx = ax - 5; xx <= ax + 5; xx++) set(xx, ay - 1, TILE.COPPER);
    for (const [px, py] of [[r.x0 + 8, r.y0 + 30], [r.x1 - 14, r.y0 + 30], [r.x0 + 16, r.y0 + 50], [r.x1 - 22, r.y0 + 50]])
      for (let xx = px; xx < px + 7; xx++) { set(xx, py, TILE.SLATE); }
  }
  r.anchor = { x: ax, y: ay };

  // 7. wind: horizontal streams in windy rooms, updraft columns where marked
  for (let k = 0; k < (r.windy || 0); k++) {
    const y0 = r.y0 + 8 + Math.floor((k + 0.2 + rng() * 0.6) * (r.y1 - r.y0 - 16) / r.windy);
    const dir = (k + r.cx) % 2 ? 1 : -1;
    w.winds.push({ x0: r.x0 + 2, x1: r.x1 - 2, y0, y1: y0 + 4, fx: dir * (260 + rng() * 140), fy: 0, wall: false });
  }
  if (r.updraft) for (const fx of [0.25, 0.72]) {
    const x0 = Math.floor(r.x0 + (r.x1 - r.x0) * fx) - 2;
    for (let y = r.y0 + 3; y <= r.y1 - 4; y++) for (let xx = x0; xx <= x0 + 4; xx++) if (get(xx, y) !== TILE.BRICK || y > r.y0 + 12) set(xx, y, TILE.AIR);
    w.winds.push({ x0, x1: x0 + 4, y0: r.y0 + 3, y1: r.y1 - 6, fx: 0, fy: -420, wall: false, up: true });
  }

  // 8. lanterns: unlit, on brackets on the side walls
  let placed = 0, guard = 0;
  while (placed < (big ? 4 : 3) && guard++ < 300) {
    const lx = r.x0 + 1 + Math.floor(rng() * (r.x1 - r.x0 - 2)), ly = r.y0 + 8 + Math.floor(rng() * (r.y1 - r.y0 - 14));
    if (get(lx, ly) !== TILE.AIR || w.windAt(lx, ly)) continue;
    const sd = isSolid(get(lx - 1, ly)) ? 0 : isSolid(get(lx + 1, ly)) ? 1 : -1;
    if (sd < 0 || isSolid(get(lx, ly - 1))) continue;
    if (w.lanterns.some(l => Math.abs(l.x - lx) + Math.abs(l.y - ly) < 10)) continue;
    w.lanterns.push({ x: lx, y: ly, color: LANTERN_COLORS[Math.floor(rng() * 4)], lit: false, mount: 'tile', t: rng() * 10 });
    decor('bracket', lx, ly, { side: sd });
    placed++;
  }

  // 9. the clock-tower door (next district) in the right wall: a brick plinth under it and the
  //    tunnel at its height (the door itself is drawn over the sealed tunnel, see sealDoorSprite)
  if (r.content && r.content.sign === 'clocktower') {
    const dy = r.y0 + 8;
    for (let y = dy; y < dy + 9; y++) for (let xx = r.X1 - 12; xx <= r.X1; xx++) { set(xx, y, TILE.AIR); setW(xx, y, WALL.BRICK); }
    for (let xx = r.X1 - 16; xx <= r.X1; xx++) for (let y = r.Y0; y < dy; y++) { set(xx, y, TILE.BRICK); setW(xx, y, WALL.BRICK); }
    for (let xx = r.X1 - 16; xx <= r.X1; xx++) set(xx, dy - 1, TILE.COPPER);
    r.doorY = dy;
    decor('sign', r.X1 - 14, dy + 1, { side: 1, text: 'clocktower' });
  }
}
