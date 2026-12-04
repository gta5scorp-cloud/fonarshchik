import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, WORLD_W, CHUNK_H, isSolid, TILE } from '../src/world.js';

function snapshot(w, y0, y1) {
  const out = [];
  for (let y = y0; y < y1; y++) for (let x = 0; x < WORLD_W; x++) out.push(w.get(x, y), w.getWall(x, y));
  return out.join(',');
}

test('deterministic per seed', () => {
  const a = new World(5), b = new World(5), c = new World(6);
  a.ensure(96); b.ensure(96); c.ensure(96);
  assert.equal(snapshot(a, -8, 96), snapshot(b, -8, 96));
  assert.notEqual(snapshot(a, -8, 96), snapshot(c, -8, 96));
});

test('ground below street is solid, outside world is solid', () => {
  const w = new World(1); w.ensure(10);
  for (let x = 0; x < WORLD_W; x++) assert.ok(isSolid(w.get(x, -1)), `x=${x}`);
  assert.ok(isSolid(w.get(-1, 20)) && isSolid(w.get(WORLD_W, 20)));
});

for (const seed of [1, 2, 3, 4, 5, 11, 42, 99]) {
  test(`chunks have >=6 lanterns, each anchored (seed ${seed})`, () => {
    const w = new World(seed); w.ensure(CHUNK_H * 4);
    for (let c = 0; c < 4; c++) {
      const ls = w.lanterns.filter(l => Math.floor(l.y / CHUNK_H) === c);
      assert.ok(ls.length >= 6, `chunk ${c}: ${ls.length}`);
      for (const l of ls) {
        assert.ok(['amber', 'cyan', 'pink', 'lime'].includes(l.color));
        assert.equal(l.lit, true);
        assert.ok(!isSolid(w.get(l.x, l.y)), 'lantern in air');
        const anchored = l.mount === 'post' || isSolid(w.get(l.x, l.y - 1)) || isSolid(w.get(l.x, l.y + 1)) || isSolid(w.get(l.x - 1, l.y)) || isSolid(w.get(l.x + 1, l.y));
        assert.ok(anchored, `lantern ${l.x},${l.y} not anchored`);
      }
    }
  });

  test(`air path of width 3 from street to top (seed ${seed})`, () => {
    const w = new World(seed); const top = CHUNK_H * 4; w.ensure(top + 4);
    const open = (x, y) => { for (let dx = 0; dx < 3; dx++) for (let dy = 0; dy < 3; dy++) if (isSolid(w.get(x + dx, y + dy))) return false; return true; };
    const seen = new Set(); const q = [];
    for (let x = 0; x < WORLD_W; x++) if (open(x, 0)) { q.push([x, 0]); seen.add(x + ',0'); }
    let reached = false;
    while (q.length) {
      const [x, y] = q.shift();
      if (y >= top - 3) { reached = true; break; }
      for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
        if (ny < 0 || seen.has(k) || !open(nx, ny)) continue;
        seen.add(k); q.push([nx, ny]);
      }
    }
    assert.ok(reached);
  });
}

test('unload drops chunks below a height', () => {
  const w = new World(3); w.ensure(CHUNK_H * 5);
  w.unloadBelow(CHUNK_H * 3);
  assert.ok(!w.chunks.has(0) && !w.chunks.has(1) && w.chunks.has(3));
  assert.ok(w.lanterns.every(l => l.y >= CHUNK_H * 2));
});
