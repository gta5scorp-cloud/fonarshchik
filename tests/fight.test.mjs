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

test('every new shadow lives its life next to the flame without breaking', () => {
  for (const kind of ['guard', 'bloat', 'swooper', 'sentry', 'geode', 'shardling', 'wraith']) {
    const g = fresh(), p = g.player;
    const e = makeEnemy(kind, p.x + 30, p.y - 8); g.enemies.push(e);
    for (let i = 0; i < 600; i++) { g.dialogue = null; p.inv = 0; p.hp = p.maxHp; g.update(1 / 60, { stick: { x: Math.sin(i / 30), y: 0 } }); }
    assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y), kind + ' position');
  }
});

test('a Гнилушка bursts and hurts the shadows around it; a Друза breaks into three', () => {
  const g = fresh(), p = g.player;
  const b = makeEnemy('bloat', p.x + 100, p.y), o = makeEnemy('flyer', p.x + 110, p.y); o.hp = 10; o.frozen = true; b.frozen = true;
  g.enemies.push(b, o); b.hp = 0; b.alive = false;
  g.update(1 / 60, {});
  assert.ok(o.hp <= 7, 'caught in the burst');
  const d = makeEnemy('geode', p.x + 100, p.y - 40); g.enemies.push(d); d.alive = false;
  g.update(1 / 60, {});
  assert.equal(g.enemies.filter(e => e.kind === 'shardling').length, 3);
});

test('a shield-bearer blocks sparks from the front, not from behind', () => {
  const g = fresh(), p = g.player;
  const e = makeEnemy('guard', p.x + 30, p.y); e.face = -1; e.frozen = true; g.enemies.push(e);
  g.combat.shots.push({ x: p.x + 20, y: p.y, vx: 200, vy: 0, t: 0, hostile: false });
  for (let i = 0; i < 10; i++) g.combat.update(1 / 60, p, [e], g.world);
  assert.equal(e.hp, e.maxHp, 'blocked');
  e.face = 1;
  g.combat.shots.push({ x: p.x + 20, y: p.y, vx: 200, vy: 0, t: 0, hostile: false });
  for (let i = 0; i < 10; i++) g.combat.update(1 / 60, p, [e], g.world);
  assert.ok(e.hp < e.maxHp, 'hit from behind');
});

test('every boss uses its new attacks in its later phases and its rage, and a new phase is announced', () => {
  const want = { spider: ['snare', 'eggs', 'swing', 'rain', 'skitter', 'cage'], raven: ['storm', 'spiral', 'rings', 'triple', 'tempest'], keeper: ['stop', 'pendulum', 'gears', 'midnight'], serpent: ['burrow', 'breath', 'pillars'], shade: ['mirror', 'rings', 'pyre', 'despair'] };
  for (const [id, attacks] of Object.entries(want)) {
    const g = fresh(), p = g.player, b = g[id];
    const seen = new Set(); let phases = 0;
    p.x = b.x + 20; p.y = b.y + 30; g.combat.fireRate = 0;
    b.active = true;
    for (const frac of [0.5, 0.26, 0.1]) {
      b.hp = Math.floor(b.maxHp * frac);
      for (let i = 0; i < 60 * 40; i++) {
        g.dialogue = null; p.inv = 999; p.hp = p.maxHp;
        g.update(1 / 60, { stick: { x: Math.sin(i / 50) * 0.6, y: Math.cos(i / 70) * 0.4 } });
        for (const e of g.events) { if (e.type === 'boss' && e.what === 'attack') seen.add(e.name); if (e.type === 'phase' || e.type === 'rage') phases++; }
        g.events.length = 0;
        b.stun = 0;
      }
    }
    for (const a of attacks) assert.ok(seen.has(a), `${id} uses ${a}: ${[...seen]}`);
    assert.ok(phases >= 1, id + ' announces a new phase');
    assert.ok(b.alive, id + ' still alive');
  }
});
