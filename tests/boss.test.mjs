import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SpiderBoss } from '../src/boss.js';
import { Combat } from '../src/combat.js';
import { Player } from '../src/player.js';
import { makeRng } from '../src/rng.js';
import { TILE } from '../src/world.js';
import { gridWorld, px } from './helpers.mjs';

// arena interior x 2..21, y 2..15 (tile y up); a doorway through the ceiling at x 10..13
function arena() {
  const rows = [];
  for (let j = 0; j < 20; j++) {
    const y = 19 - j;
    let r = '';
    for (let x = 0; x < 24; x++) {
      const inside = x >= 2 && x <= 21 && y >= 2 && y <= 15;
      const door = x >= 10 && x <= 13 && y >= 16;
      r += inside || door ? '.' : '#';
    }
    rows.push(r);
  }
  return gridWorld(rows);
}
const setup = () => {
  const w = arena(), boss = new SpiderBoss({ x0: 2, y0: 2, x1: 21, y1: 15 });
  const p = new Player(px(11, 18).x, px(11, 18).y), c = new Combat(makeRng(1));
  const spawned = [];
  const ctx = { player: p, world: w, combat: c, rng: makeRng(2), spawn: (k, x, y) => spawned.push(k) };
  return { w, boss, p, c, ctx, spawned };
};
const sim = (s, fn, step = 1 / 60) => { for (let i = 0; i < Math.round(s / step); i++) fn(step); };

test('doors close when the flame enters the arena and open on defeat', () => {
  const { w, boss, p, ctx } = setup();
  boss.update(1 / 60, ctx);
  assert.equal(boss.active, false);
  assert.equal(w.get(11, 16), TILE.AIR);
  p.x = px(11, 8).x; p.y = px(11, 8).y;
  boss.update(1 / 60, ctx);
  assert.equal(boss.active, true);
  assert.notEqual(w.get(11, 16), TILE.AIR, 'door closed');
  let defeated = 0; boss.onDefeat = () => defeated++;
  boss.onHit(999); boss.update(1 / 60, ctx); boss.update(1 / 60, ctx);
  assert.equal(boss.alive, false);
  assert.equal(w.get(11, 16), TILE.AIR, 'door open again');
  assert.equal(defeated, 1);
});

test('phases change at two thirds, one third and a fifth (the rage) of health', () => {
  const { boss } = setup();
  assert.equal(boss.hp, 85); assert.equal(boss.phase, 1);
  boss.onHit(28); assert.equal(boss.phase, 1);
  boss.onHit(1); assert.equal(boss.phase, 2);
  boss.onHit(28); assert.equal(boss.phase, 3);
  boss.onHit(11); assert.equal(boss.phase, 4, 'the rage below a fifth');
});

test('every attack is preceded by a tell of at least 0.6 s, in every phase', () => {
  for (const hp of [85, 42, 25, 12]) {
    const { boss, p, ctx } = setup();
    boss.hp = hp;
    p.x = px(11, 6).x; p.y = px(11, 6).y; p.inv = 999;
    let t = 0, tellAt = null; const gaps = [], kinds = new Set();
    boss.onEvent = (type, name) => {
      if (type === 'tell') tellAt = t;
      if (type === 'attack') { gaps.push(t - tellAt); kinds.add(name); tellAt = null; }
    };
    sim(20, (dt) => { t += dt; boss.update(dt, ctx); });
    assert.ok(gaps.length >= 4, `attacks at hp ${hp}: ${gaps.length}`);
    for (const g of gaps) assert.ok(g >= 0.6 - 1e-9, `tell ${g}`);
    if (hp === 42) assert.ok(kinds.has('web') && kinds.has('rain'), 'phase 2 uses webs and venom rain');
    if (hp === 25) assert.ok(kinds.has('summon') && kinds.has('skitter'), 'phase 3 summons and skitters');
    if (hp === 12) assert.ok(kinds.has('cage'), 'the rage cages');
  }
});

test('the slam hurts a flame standing under it', () => {
  const { boss, p, ctx } = setup();
  p.x = px(11, 4).x; p.y = px(11, 4).y;
  let hurt = 0; p.onHurt = () => hurt++;
  sim(8, (dt) => { boss.update(dt, ctx); p.inv = Math.min(p.inv, 0.2); });
  assert.ok(hurt >= 1);
});

test('defeat fires onDefeat exactly once and the boss takes shots from Combat', () => {
  const { boss, p, c, ctx, w } = setup();
  p.x = px(11, 9).x; p.y = px(11, 9).y; p.inv = 999;
  let defeated = 0; boss.onDefeat = () => defeated++;
  c.damage = 6;
  sim(60, (dt) => { boss.update(dt, ctx); c.update(dt, p, [boss], w); });
  assert.equal(boss.alive, false);
  assert.equal(defeated, 1);
});

// ---- Ворон-Тень ----
import { RavenBoss } from '../src/raven.js';
const ravenSetup = () => {
  const s = setup();
  s.boss = new RavenBoss({ x0: 2, y0: 2, x1: 21, y1: 15 });
  return s;
};

test('raven: thorns close the doorway when the flame comes in and burn away on defeat', () => {
  const { w, boss, p, ctx } = ravenSetup();
  boss.update(1 / 60, ctx);
  assert.equal(boss.active, false);
  p.x = px(11, 8).x; p.y = px(11, 8).y;
  boss.update(1 / 60, ctx);
  assert.equal(boss.active, true);
  assert.equal(w.get(11, 16), TILE.THORN);
  let defeats = 0; boss.onDefeat = () => defeats++;
  boss.onHit(999); boss.update(1 / 60, ctx); boss.update(1 / 60, ctx);
  assert.equal(defeats, 1);
  assert.equal(w.get(11, 16), TILE.AIR);
});

test('raven: three phases; every attack follows a tell of at least 0.6 s; all four attacks appear', () => {
  const { boss, p, c, ctx, spawned } = ravenSetup();
  p.x = px(11, 5).x; p.y = px(11, 5).y; p.hp = 1e9;
  const seen = new Set(); let tellAt = null, minTell = 9, t = 0;
  boss.onEvent = (type, name) => {
    if (type === 'tell') tellAt = t;
    if (type === 'attack') { minTell = Math.min(minTell, t - tellAt); seen.add(name); }
  };
  for (const hp of [100, 60, 30, 15]) {
    boss.hp = hp;
    sim(22, (dt) => { t += dt; p.inv = 1; boss.update(dt, ctx); c.update(dt, p, [], ctx.world); });
    assert.equal(boss.phase, hp > 80 ? 1 : hp > 40 ? 2 : hp > 24 ? 3 : 4);
  }
  assert.ok(minTell >= 0.6, `tell ${minTell}`);
  for (const a of ['dive', 'feathers', 'gust', 'summon', 'rings', 'triple', 'tempest']) assert.ok(seen.has(a), a);
  assert.ok(spawned.includes('moth'));
});

test('raven: a gust shoves the flame sideways unless it dashes', () => {
  const { boss, p, ctx } = ravenSetup();
  p.x = px(11, 5).x; p.y = px(11, 5).y;
  boss.active = true; boss._closed = true; boss.gust = 1; boss.gustDir = 1;
  const vx = p.vx; boss.update(0.1, ctx);
  assert.ok(p.vx - vx > 30);
});
