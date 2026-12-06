import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, TILE, WALL, isSolid, isBurnable, CELL_W, CELL_H } from '../src/world.js';
import { ROOMS, START } from '../src/map.js';

const world = new World(1);

// flood fill over passable tiles from the start point. dash: planks break and walls of wind
// can be crossed; pink: thorns and webs burn
// the Star Gates join the districts: reaching one gate reaches them all (trials passed: runes down)
function reach(w, dash, pink = dash, ghost = pink, water = true, gates = null) {
  const seal = new Set(w.gates.filter(g => g.kind === 'trial').flatMap(g => g.tiles).map(([x, y]) => x + ',' + y));
  const portals = w.portals.filter(p => !gates || gates.includes(p.zone)).map(p => [p.x, p.y + 3]);
  const seen = new Uint8Array(w.W * w.H);
  const idx = (x, y) => (y - w.yMin) * w.W + x;
  const windWall = (x, y) => (w.windAt(x, y) || []).some(o => o.wall);
  const pass = (x, y) => {
    const t = w.get(x, y);
    if (!dash && windWall(x, y)) return false;
    if (!water && t === TILE.WATER) return false;
    return !isSolid(t) || (dash && t === TILE.PLANK) || (pink && isBurnable(t)) || (ghost && t === TILE.GHOST) || seal.has(x + ',' + y);
  };
  const s = w.start; const q = [[s.x, s.y]]; seen[idx(s.x, s.y)] = 1;
  let warped = false;
  while (q.length) {
    const [x, y] = q.pop();
    if (!warped && portals.some(([px, py]) => Math.abs(px - x) <= 1 && Math.abs(py - y) <= 1)) {
      warped = true;
      for (const [px, py] of portals) if (!seen[idx(px, py)]) { seen[idx(px, py)] = 1; q.push([px, py]); }
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || nx >= w.W || ny < w.yMin || ny >= w.yMin + w.H) continue;
      const k = idx(nx, ny);
      if (seen[k] || !pass(nx, ny)) continue;
      seen[k] = 1; q.push([nx, ny]);
    }
  }
  return (x, y) => seen[idx(x, y)] === 1;
}
const roomReached = (w, r, has) => {
  for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) if (has(x, y)) return true;
  return false;
};

test('world size matches the room grid; outside is stone', () => {
  for (const r of world.rooms) {
    assert.ok(r.x0 >= 0 && r.x1 < world.W, r.id);
    assert.ok(r.y0 >= world.yMin && r.y1 < world.yMin + world.H, r.id);
  }
  assert.equal(world.get(-1, 0), TILE.STONE);
  assert.equal(world.get(world.W, 0), TILE.STONE);
  assert.equal(CELL_W, 36); assert.equal(CELL_H, 40);
  assert.equal(world.rooms.length, ROOMS.length);
  assert.ok(world.roomAt(world.start.x, world.start.y).id === START.room);
});

test('every room is reachable from the start with all abilities', () => {
  const has = reach(world, true);
  for (const r of world.rooms) assert.ok(roomReached(world, r, has), `room ${r.id} unreachable`);
});

test('without dash, plank-gated areas are unreachable and the main route is not', () => {
  const has = reach(world, false, false, false, true, ['hub', 'catacombs']); // only the catacombs gate is attuned
  const great = (id) => world.lanterns.find(l => l.great && l.id === id);
  assert.ok(has(great('crypt').x, great('crypt').y), 'crypt lantern');
  assert.ok(roomReached(world, world.rooms.find(r => r.id === 'cat-boss'), has), 'boss arena');
  for (const id of ['shard-niche', 'shard-cache']) { const s = world.items.find(i => i.id === id); assert.ok(!has(s.x, s.y), `shard ${s.id} reachable without dash`); }
  assert.ok(!world.rooms.filter(r => r.zone === 'roofs').some(r => roomReached(world, r, has)), 'no rooftop before the gate is attuned');
});

test('with dash but no pink flame: the rooftops up to the raven are open, burnable gates are shut', () => {
  const has = reach(world, true, false);
  for (const id of ['roof-entry', 'roof-slope', 'roof-market', 'roof-laundry', 'roof-bridge', 'roof-chimneys', 'roof-vanes', 'roof-belfry', 'roof-arena', 'roof-cliff'])
    assert.ok(roomReached(world, world.byId[id], has), id);
  for (const id of ['roof-clock', 'roof-dovecote', 'roof-attic', 'cat-cocoon']) assert.ok(!roomReached(world, world.byId[id], has), id + ' needs the pink flame');
  const great = (id) => world.lanterns.find(l => l.great && l.id === id);
  for (const id of ['eaves', 'belfry']) assert.ok(has(great(id).x, great(id).y), id);
});

test('every wind gate is a wall of wind across its tunnel; flame gates are thorns or webs', () => {
  const winds = world.gates.filter(g => g.kind === 'wind');
  assert.equal(winds.length, 2);
  for (const g of winds) { assert.ok(g.wind.wall); assert.ok(Math.abs(g.wind.fx) + Math.abs(g.wind.fy) >= 1000); assert.ok(g.tiles.length >= 10); }
  const flames = world.gates.filter(g => g.kind === 'flame');
  assert.equal(flames.length, 5);
  for (const g of flames) assert.ok(g.tiles.length >= 4 && g.tiles.every(([x, y]) => isBurnable(world.get(x, y))), g.from + '->' + g.to);
  assert.ok(flames.some(g => world.get(...g.tiles[0]) === TILE.WEB), 'webs underground');
  assert.ok(flames.some(g => world.get(...g.tiles[0]) === TILE.THORN), 'thorns on the roofs');
});

test('every dash-gated exit is closed by planks', () => {
  const gated = ROOMS.flatMap(r => (r.exits || []).filter(e => e.gate === 'dash').map(e => [r.id, e.to]));
  assert.ok(gated.length >= 3);
  for (const [a, b] of gated) {
    const g = world.gates.find(g => g.from === a && g.to === b);
    assert.ok(g, `gate ${a}->${b}`);
    assert.ok(g.tiles.length >= 4);
    assert.ok(g.tiles.every(([x, y]) => world.get(x, y) === TILE.PLANK));
  }
});

test('Great lanterns: square (lit) in the hub, crypt and arena in the catacombs', () => {
  const g = Object.fromEntries(world.lanterns.filter(l => l.great).map(l => [l.id, l]));
  assert.ok(g.square && g.square.lit);
  assert.ok(g.crypt && !g.crypt.lit);
  assert.ok(g.arena && g.arena.locked);
  assert.equal(world.roomAt(g.square.x, g.square.y).id, 'hub-street');
});

test('flame shards: ten in the world plus one in the shop; four embers', () => {
  const shards = world.items.filter(i => i.kind === 'shard');
  assert.equal(shards.length, 10);
  assert.equal(new Set(shards.map(s => s.id)).size, 10);
  assert.equal(world.items.filter(i => i.kind === 'ember').length, 4);
});

test('the clock tower: ghost walls hide its secrets and the chapel', () => {
  const noGhost = reach(world, true, true, false);
  assert.ok(roomReached(world, world.byId['clock-dial'], noGhost), 'the dial is on the main route');
  for (const id of ['clock-echo', 'clock-vault', 'cat-chapel']) assert.ok(!roomReached(world, world.byId[id], noGhost), id + ' needs the ghost light');
  assert.equal(world.gates.filter(g => g.kind === 'ghost').length, 3);
  assert.ok(world.pendulums.length >= 4);
  assert.equal(world.echoes.length, 4);
});

test('rooftops are open to the sky; the sky above the hub is empty but closed', () => {
  for (const id of ['roof-entry', 'roof-arena']) {
    const r = world.byId[id]; let sky = 0;
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) if (world.get(x, y) === TILE.AIR && world.getWall(x, y) === WALL.NONE) sky++;
    assert.ok(sky > 300, id);
  }
  assert.equal(world.get(40, 3 * CELL_H), TILE.VOID);
  assert.ok(isSolid(TILE.VOID));
});

test('catacombs have back walls everywhere; the hub street has open sky', () => {
  for (const r of world.rooms.filter(r => r.zone === 'catacombs')) {
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
      if (!isSolid(world.get(x, y))) assert.notEqual(world.getWall(x, y), WALL.NONE, `${r.id} ${x},${y}`);
    }
  }
  const st = world.rooms.find(r => r.id === 'hub-street');
  let sky = 0;
  for (let y = st.y0; y <= st.y1; y++) for (let x = st.x0; x <= st.x1; x++) if (world.get(x, y) === TILE.AIR && world.getWall(x, y) === WALL.NONE) sky++;
  assert.ok(sky > 200);
});

test('spawns: enemies in catacombs, a boss in the arena, the lamplighter in the hub', () => {
  const kinds = new Set(world.spawns.map(s => s.kind));
  for (const k of ['flyer', 'crawler', 'spitter', 'boss']) assert.ok(kinds.has(k), k);
  assert.ok(world.spawns.filter(s => s.kind !== 'boss').every(s => !isSolid(world.get(s.x, s.y))));
  assert.equal(world.roomAt(...xy(world.spawns.find(s => s.kind === 'boss'))).id, 'cat-boss');
  assert.equal(world.roomAt(...xy(world.npcs[0])).zone, 'hub');
});
const xy = (o) => [o.x, o.y];

test('deterministic for a seed', () => {
  const a = new World(7), b = new World(7);
  assert.deepEqual(a.fg, b.fg);
  assert.deepEqual(a.wall, b.wall);
});

test('the mountain: caves behind the dial, the lake guards the heart, the Lighthouse on top', () => {
  const all = reach(world, true, true, true);
  for (const id of ['cr-mouth', 'cr-hall', 'cr-boss', 'cr-lake', 'cr-heart', 'lh-stair', 'lh-lens']) assert.ok(roomReached(world, world.byId[id], all), id);
  const noGhost = reach(world, true, true, false, true, ['hub', 'catacombs', 'roofs', 'clock']);
  assert.ok(!roomReached(world, world.byId['cr-mouth'], noGhost), 'the caves need the gate attuned');
  const dry = reach(world, true, true, true, false, ['hub', 'catacombs', 'roofs', 'clock', 'crystal']);
  assert.ok(roomReached(world, world.byId['cr-boss'], dry), 'the serpent is reached dry');
  assert.ok(!roomReached(world, world.byId['cr-heart'], dry), 'the heart lies beyond deep water');
  const lake = world.byId['cr-lake'];
  let water = 0; for (let y = lake.y0; y <= lake.y1; y++) for (let x = lake.x0; x <= lake.x1; x++) if (world.get(x, y) === TILE.WATER) water++;
  assert.ok(water > 200, 'the lake is flooded: ' + water);
  assert.ok(world.lens && world.lens.y < 0);
  for (const g of ['rift', 'scales', 'heart', 'lens']) assert.ok(world.lanterns.some(l => l.great && l.id === g), g);
});

test('no lantern hangs in the open air: every tile lantern has a ceiling or a wall beside it', () => {
  for (const l of world.lanterns) {
    if (l.great || l.mount !== 'tile') continue;
    const s = (dx, dy) => isSolid(world.get(l.x + dx, l.y + dy));
    assert.ok(s(0, 1) || s(-1, 0) || s(1, 0), `lantern at ${l.x},${l.y} floats`);
  }
});
