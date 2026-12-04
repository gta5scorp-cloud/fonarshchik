import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Player, DASH_TIME, INV_TIME } from '../src/player.js';
import { World, TILE, isSolid } from '../src/world.js';
import { gridWorld, px } from './helpers.mjs';

const tileOf = (x, y) => [Math.floor(x / 8), -Math.floor(y / 8) - 1];
const run = (p, w, s, target = null, step = 1 / 60) => { for (let i = 0; i < Math.round(s / step); i++) p.update(step, w, target); };
const corridor = (mid) => gridWorld([
  '##############################',
  '..............................',
  '..............................',
  '.............' + mid + '................',
  '..............................',
  '..............................',
  '##############################',
]);

test('flies toward the finger and never ends inside a solid tile', () => {
  const w = new World(1);
  const p = new Player(w.start.x * 8 + 4, -(w.start.y + 1) * 8 + 4);
  const y0 = p.y;
  run(p, w, 2, { x: p.x, y: p.y - 200 });
  assert.ok(p.y < y0 - 40, 'moved up');
  for (let i = 0; i < 600; i++) {
    p.update(1 / 30, w, { x: p.x + (i % 7 - 3) * 60, y: p.y + (i % 5 - 2) * 60 });
    const [tx, ty] = tileOf(p.x, p.y);
    assert.ok(!isSolid(w.get(tx, ty)), `inside solid at ${tx},${ty}`);
  }
});

test('dash covers at least 50 px and cannot tunnel through a one-tile wall', () => {
  const open = corridor('.'), p = new Player(px(3, 3).x, px(3, 3).y);
  p.abilities.add('dash');
  assert.equal(p.dash(1, 0), true);
  run(p, open, DASH_TIME);
  assert.ok(p.x - px(3, 3).x >= 50, `moved ${p.x - px(3, 3).x}`);
  const walled = corridor('#'), q = new Player(px(9, 3).x, px(9, 3).y);
  q.abilities.add('dash'); q.dash(1, 0); run(q, walled, 0.5);
  assert.ok(q.x <= 13 * 8 - 3 + 1e-6, `tunnelled to ${q.x}`);
});

test('dash breaks planks but not stone', () => {
  const w = corridor('=');
  for (const y of [1, 2, 4, 5]) w.set(13, y, TILE.PLANK);
  const p = new Player(px(9, 3).x, px(9, 3).y); p.abilities.add('dash');
  const broken = []; p.onBreak = (x, y) => broken.push([x, y]);
  p.dash(1, 0); run(p, w, 0.3);
  assert.equal(w.get(13, 3), TILE.AIR);
  assert.ok(broken.length >= 1);
  assert.ok(p.x > 14 * 8);
  assert.equal(w.get(0, 0), TILE.STONE);
});

test('dash is unavailable without the ability and has a cooldown', () => {
  const p = new Player(40, -28);
  assert.equal(p.dash(1, 0), false);
  p.abilities.add('dash');
  assert.equal(p.dash(1, 0), true);
  assert.equal(p.dash(1, 0), false);
});

test('a hit removes one pip, then the flame is invulnerable for INV_TIME', () => {
  const w = corridor('.'), p = new Player(px(5, 3).x, px(5, 3).y);
  assert.equal(p.hp, 4);
  assert.equal(p.hurt(1), true); assert.equal(p.hp, 3);
  assert.equal(p.hurt(1), false); assert.equal(p.hp, 3);
  run(p, w, INV_TIME + 0.05);
  assert.equal(p.hurt(1), true); assert.equal(p.hp, 2);
});

test('water hurts over time', () => {
  const w = gridWorld(['#####', '~~~~~', '~~~~~', '~~~~~', '#####']);
  const p = new Player(px(2, 2).x, px(2, 2).y);
  run(p, w, 2.0);
  assert.equal(p.hp, 2);
});

test('dead when hp reaches zero; heal caps at maxHp', () => {
  const p = new Player(0, 0);
  p.heal(10); assert.equal(p.hp, p.maxHp);
  for (let i = 0; i < 4; i++) { p.inv = 0; p.hurt(1); }
  assert.equal(p.dead, true);
});

test('an embedded flame cannot tunnel deeper into solid rock', async () => {
  const { Player } = await import('../src/player.js');
  const { gridWorld, px } = await import('./helpers.mjs');
  const w = gridWorld(['##########', '#........#', '#........#', '##########']);
  const { x, y } = px(1, 2);
  const p = new Player(x - 3, y); // half inside the left wall
  for (let i = 0; i < 60; i++) p.update(1 / 60, w, { x: x - 100, y });
  assert.ok(p.x >= x - 6, `went into the wall: ${p.x} vs ${x}`);
});
