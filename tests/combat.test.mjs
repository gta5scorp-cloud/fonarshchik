import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Combat } from '../src/combat.js';
import { makeEnemy, updateEnemy } from '../src/enemies.js';
import { Player } from '../src/player.js';
import { makeRng } from '../src/rng.js';
import { gridWorld, px } from './helpers.mjs';

const room = () => gridWorld([
  '##############################',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '##############################',
]);
const sim = (s, fn, step = 1 / 60) => { for (let i = 0; i < Math.round(s / step); i++) fn(step); };

test('auto-fire hits a flyer in range and kills it after 3 hits', () => {
  const w = room(), c = new Combat(makeRng(1)); c.critChance = 0; const p = new Player(px(3, 3).x, px(3, 3).y);
  const e = makeEnemy('flyer', px(8, 3).x, px(8, 3).y); e.frozen = true; // keep it still for the test
  let hits = 0; const hp0 = e.hp;
  c.onHit = () => hits++;
  sim(3, (dt) => c.update(dt, p, [e], w));
  assert.equal(hp0, 3);
  assert.equal(e.alive, false);
  assert.equal(hits, 3);
});

test('no shots through walls', () => {
  const w = gridWorld([
    '##############################',
    '...........#..................',
    '...........#..................',
    '...........#..................',
    '...........#..................',
    '...........#..................',
    '##############################',
  ]);
  const c = new Combat(makeRng(1)), p = new Player(px(8, 3).x, px(8, 3).y);
  const e = makeEnemy('flyer', px(14, 3).x, px(14, 3).y); e.frozen = true;
  sim(2, (dt) => c.update(dt, p, [e], w));
  assert.equal(e.hp, 3);
});

test('crawler stays attached to surfaces for 10 s of simulation', () => {
  const w = gridWorld([
    '############',
    '#..........#',
    '#..........#',
    '#....##....#',
    '#....##....#',
    '#..........#',
    '#..........#',
    '############',
  ]);
  const solid = (x, y) => w.get(x, y) !== 0;
  const e = makeEnemy('crawler', px(2, 1).x, px(2, 1).y);
  const p = new Player(-999, -999), c = new Combat(makeRng(2));
  const seen = new Set();
  sim(10, (dt) => {
    updateEnemy(e, dt, { player: p, world: w, combat: c, rng: makeRng(3) });
    const [tx, ty] = e.tile, [nx, ny] = e.n;
    assert.ok(!solid(tx, ty), 'crawler inside rock');
    assert.ok(solid(tx + nx, ty + ny), `crawler detached at ${tx},${ty}`);
    seen.add(tx + ',' + ty);
  });
  assert.ok(seen.size > 10, 'it actually moves');
});

test('a spitter glob hurts the player once', () => {
  const w = room(), c = new Combat(makeRng(1)), p = new Player(px(12, 2).x, px(12, 2).y);
  c.fireRate = 0; // the flame does not shoot back in this test
  const e = makeEnemy('spitter', px(4, 1).x, px(4, 1).y);
  let hurt = 0; p.onHurt = () => hurt++;
  sim(3.0, (dt) => { updateEnemy(e, dt, { player: p, world: w, combat: c, rng: makeRng(4) }); c.update(dt, p, [e], w); p.inv = Math.min(p.inv, 0.5); });
  assert.ok(hurt >= 1, 'hit at least once');
  const before = p.hp;
  p.inv = 5; sim(1, (dt) => c.update(dt, p, [e], w)); // invulnerable: globs do nothing
  assert.equal(p.hp, before);
});

test('a dead enemy drops sparks that fly to the flame and are counted', () => {
  const w = room(), c = new Combat(makeRng(5)), p = new Player(px(3, 3).x, px(3, 3).y);
  const e = makeEnemy('flyer', px(8, 3).x, px(8, 3).y); e.frozen = true;
  sim(3, (dt) => c.update(dt, p, [e], w));
  assert.equal(e.alive, false);
  const n = c.pickups.filter(k => k.kind === 'spark').length;
  assert.ok(n >= 3 && n <= 6, `dropped ${n}`);
  sim(3, (dt) => { p.update(dt, w, { x: e.x, y: e.y }); c.update(dt, p, [], w); });
  assert.ok(p.sparks >= 3, `collected ${p.sparks}`);
});
