// Маяк: the white tower on the summit. The stair is a marble shaft with narrow windows onto the
// night sky and landings that turn left and right; the top is the open gallery round the great lens,
// under the stars, a railing all round, the whole town far below.
import { TILE, WALL, LANTERN_COLORS, isSolid } from '../world.js';

export function fillLighthouse(w, r, rng) {
  const set = (x, y, t) => { if (w.inside(x, y)) w.fg[w.idx(x, y)] = t; };
  const setW = (x, y, t) => w.setWall(x, y, t);
  const get = (x, y) => w.get(x, y);
  const decor = (kind, x, y, extra = {}) => w.decor.push({ kind, x, y, v: rng(), ...extra });
  const ax = Math.floor((r.x0 + r.x1) / 2);

  if (!r.arena) {
    // the stair shaft: marble shell, a tower 22 tiles wide, landings, slit windows
    for (let y = r.Y0; y <= r.Y1; y++) for (let x = r.X0; x <= r.X1; x++) { set(x, y, TILE.STONE); setW(x, y, WALL.STONE); }
    const l = ax - 11, rr = ax + 11;
    for (let y = r.y0; y <= r.y1; y++) for (let x = l - 2; x <= rr + 2; x++) {
      const shell = x < l || x > rr;
      set(x, y, shell ? TILE.MARBLE : TILE.AIR); setW(x, y, WALL.MARBLE);
    }
    for (let x = l; x <= rr; x++) set(x, r.y0, TILE.MARBLE);
    [r.y0 + 9, r.y0 + 17, r.y0 + 25, r.y0 + 32].forEach((ly, i) => {
      const left = i % 2 === 0;
      for (let x = left ? l : rr - 13; x <= (left ? l + 13 : rr); x++) set(x, ly, TILE.MARBLE);
      decor('truss', left ? l + 1 : rr - 4, ly - 1, { side: left ? 0 : 1 });
    });
    for (const wy of [r.y0 + 5, r.y0 + 13, r.y0 + 21, r.y0 + 29]) for (const wx of [l - 2, l - 1, rr + 1, rr + 2]) for (let k = 0; k < 4; k++) {
      // slit windows straight through the wall: moonlight comes in
      set(wx, wy + k, TILE.AIR); setW(wx, wy + k, WALL.NONE);
    }
    r.anchor = { x: ax, y: Math.floor((r.y0 + r.y1) / 2) };
    for (let y = r.anchor.y - 2; y <= r.anchor.y + 2; y++) for (let x = ax - 3; x <= ax + 3; x++) set(x, y, TILE.AIR);
  } else {
    // the summit: the tower's top storey at the bottom, the open gallery and the sky above
    for (let y = r.Y0; y <= r.Y1; y++) for (let x = r.X0; x <= r.X1; x++) { set(x, y, TILE.AIR); setW(x, y, WALL.NONE); }
    const floor = r.y0 + 12, l = r.x0 + 6, rr = r.x1 - 6;
    for (let y = r.Y0; y <= floor; y++) for (let x = r.X0; x <= r.X1; x++) {
      const inTower = x >= ax - 12 && x <= ax + 12 && y > r.y0 + 1 && y < floor;
      set(x, y, inTower ? TILE.AIR : TILE.MARBLE); setW(x, y, WALL.MARBLE);
    }
    // the gallery floor juts out beyond the tower, with a railing; the mountain falls away below
    for (let x = l; x <= rr; x++) set(x, floor, TILE.MARBLE);
    decor('railing', l, floor + 1, { x1: rr });
    for (let y = r.Y0; y < floor - 3; y++) for (const x of [r.X0, r.X0 + 1, r.X1 - 1, r.X1]) set(x, y, TILE.MARBLE);
    // a few broken roof beams of the lantern house to perch on
    for (const [px, py] of [[r.x0 + 8, floor + 22], [r.x1 - 16, floor + 22], [r.x0 + 18, floor + 44], [r.x1 - 26, floor + 44]])
      for (let x = px; x < px + 9; x++) set(x, py, TILE.MARBLE);
    // two lanterns inside the tower's top storey, one on each wall
    for (const [lx, side] of [[ax - 12, 0], [ax + 12, 1]]) {
      w.lanterns.push({ x: lx, y: floor - 5, color: LANTERN_COLORS[side ? 1 : 2], lit: false, mount: 'tile', t: rng() * 10 });
      decor('bracket', lx, floor - 5, { side });
    }
    // the lantern house stands in the middle of the gallery; the Great lantern burns beside it
    r.anchor = { x: ax - 18, y: floor + 2 };
    w.lens = { x: ax * 8 + 4, y: -(floor + 1) * 8 - 30 };
  }

  // lanterns on brackets
  let placed = 0, guard = 0;
  while (placed < (r.arena ? 4 : 3) && guard++ < 300) {
    const x = r.x0 + 1 + Math.floor(rng() * (r.x1 - r.x0 - 2)), y = r.y0 + 4 + Math.floor(rng() * (r.y1 - r.y0 - 8));
    if (get(x, y) !== TILE.AIR) continue;
    const side = isSolid(get(x - 1, y)) ? 0 : isSolid(get(x + 1, y)) ? 1 : -1;
    if (side < 0 || isSolid(get(x, y - 1))) continue;
    if (w.lanterns.some(o => Math.abs(o.x - x) + Math.abs(o.y - y) < 9)) continue;
    w.lanterns.push({ x, y, color: LANTERN_COLORS[Math.floor(rng() * 4)], lit: false, mount: 'tile', t: rng() * 10 });
    decor('bracket', x, y, { side });
    placed++;
  }
}
