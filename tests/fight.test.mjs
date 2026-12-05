import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { makeEnemy } from '../src/enemies.js';
import { addPoise, POISE, NOVA_DMG } from '../src/fight.js';

const mem = () => { let s = null; return { load: () => s, save: (v) => { s = v; } }; };
const fresh = () => { const g = new Game(1, mem()); g.enemies = []; g.dialogue = null; g.say = () => { }; return g; };
const step = (g, n = 1, input = {}) => { for (let i = 0; i < n; i++) { g.dialogue = null; g.update(1 / 60, input); } };

test('a dash through a hostile shot turns it back as a gold spark and slows time', () => {
  const g = fresh(), p = g.player; p.abilities.add('dash');
  g.combat.spawnHostile(p.x + 14, p.y, -60, 0, false);
  step(g, 1, { dash: { x: 1, y: 0 } }); step(g, 3);
  const s = g.combat.shots[0];
  assert.ok(s && !s.hostile && s.reflect, 'reflected');
  assert.ok(g.slowT > 0 || g.events.some(e => e.type === 'dodge'), 'dodge');
  assert.equal(p.hp, p.maxHp);
  assert.equal(p.dashCd, 0, 'the dash is ready again');
});

test('a blow that lands during a dash is a dodge, not a wound', () => {
  const g = fresh(), p = g.player; p.abilities.add('dash');
  p.dash(1, 0);
  assert.equal(p.hurt(1), false);
  assert.ok(p.dodged);
  assert.equal(p.hp, p.maxHp);
});

test('ram: a dash through a shadow hurts it and throws it back', () => {
  const g = fresh(), p = g.player; p.abilities.add('dash');
  const e = makeEnemy('flyer', p.x + 10, p.y); e.hp = 10; g.enemies.push(e);
  step(g, 1, { dash: { x: 1, y: 0 } }); step(g, 6);
  assert.ok(e.hp <= 8, 'took the ram ' + e.hp);
});

test('heat builds from hits; a full-heat Вспышка becomes a Сверхновая', () => {
  const g = fresh(), p = g.player; p.abilities.add('flash');
  g.heat = 1;
  const e = makeEnemy('spitter', p.x + 80, p.y); e.hp = 20; g.enemies.push(e);
  step(g, 1, { flash: true });
  assert.ok(g.events.some(ev => ev.type === 'nova') || e.hp === 20 - NOVA_DMG);
  assert.equal(e.hp, 20 - NOVA_DMG, 'reached at 80 px, beyond a normal flash');
  assert.equal(g.heat, 0);
});

test('a boss whose poise breaks is stunned and takes double damage', () => {
  const g = fresh(), b = g.spider; b.active = true;
  addPoise(g, b, POISE);
  assert.ok(b.stun > 0);
  const hp = b.hp; b.onHit(2); assert.equal(b.hp, hp - 4);
  const t0 = b.stun; step(g, 30); assert.ok(b.stun < t0, 'stun wears off');
});

test('the shield of flame takes one blow and grows back', () => {
  const g = fresh(), p = g.player; p.abilities.add('shield'); p.shield = 1;
  assert.equal(p.hurt(1), false); assert.equal(p.hp, p.maxHp); assert.equal(p.shield, 0);
  p.inv = 0; p.update(9, g.world, null);
  assert.equal(p.shield, 1);
});
