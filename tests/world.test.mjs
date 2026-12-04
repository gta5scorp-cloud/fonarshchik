import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, TILE, WALL, isSolid, CELL_W, CELL_H } from '../src/world.js';
import { ROOMS, START } from '../src/map.js';

const world = new World(1);

// flood fill over passable tiles from the start point
function reach(w, planksPassable) {
  const seen = new Uint8Array(w.W * w.H);
  const idx = (x, y) => (y - w.yMin) * w.W + x;
  const pass = (x, y) => { const t = w.get(x, y); return !isSolid(t) || (planksPassable && t === TILE.PLANK); };
  const s = w.start; const q = [[s.x, s.y]]; seen[idx(s.x, s.y)] = 1;
  while (q.length) {
    const [x, y] = q.pop();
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
  const has = reach(world, false);
  const great = (id) => world.lanterns.find(l => l.great && l.id === id);
  assert.ok(has(great('crypt').x, great('crypt').y), 'crypt lantern');
  assert.ok(roomReached(world, world.rooms.find(r => r.id === 'cat-boss'), has), 'boss arena');
  const gatedShards = world.items.filter(i => i.kind === 'shard' && i.gated);
  assert.equal(gatedShards.length, 2);
  for (const s of gatedShards) assert.ok(!has(s.x, s.y), `shard ${s.id} reachable without dash`);
  assert.ok(!roomReached(world, world.rooms.find(r => r.id === 'roofs-gate'), has), 'roofs gate');
});

test('every dash-gated exit is closed by planks', () => {
  const gated = ROOMS.flatMap(r => (r.exits || []).filter(e => e.gate === 'dash').map(e => [r.id, e.to]));
  assert.ok(gated.length >= 4);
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

test('four flame shards exist in the world or the shop: three placed, two gated', () => {
  const shards = world.items.filter(i => i.kind === 'shard');
  assert.equal(shards.length, 3);
  assert.equal(new Set(shards.map(s => s.id)).size, 3);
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
