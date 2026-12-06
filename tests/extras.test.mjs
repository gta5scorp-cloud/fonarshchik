import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, KEEP } from '../src/game.js';
import { makeEnemy } from '../src/enemies.js';
import { comboMult, addCombo, COMBO_T } from '../src/fight.js';
import { Trophies, TROPHIES } from '../src/trophies.js';

const mem = () => { let s = null; return { load: () => s, save: (v) => { s = v; } }; };
const fresh = (d = null, o = {}) => { const g = new Game(1, mem(), d, o); g.dialogue = null; g.say = () => { }; return g; };
const step = (g, n = 1, input = {}) => { for (let i = 0; i < n; i++) { g.dialogue = null; g.update(1 / 60, input); } };
const store = () => { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }; };

test('the combo multiplies sparks, and a wound breaks it', () => {
  assert.equal(comboMult(3), 1); assert.equal(comboMult(10), 2); assert.equal(comboMult(25), 3);
  const g = fresh(); g.enemies = [];
  addCombo(g, 12);
  assert.equal(g.combat.mult, 2);
  assert.ok(g.events.some(e => e.type === 'combo' && e.mult === 2));
  g.player.hurt(1);
  assert.equal(g.combo, 0); assert.equal(g.combat.mult, 1);
  addCombo(g, 5); step(g, Math.ceil(COMBO_T * 60) + 5);
  assert.equal(g.combo, 0, 'the combo fades without hits');
});

test('a kill under a combo drops more sparks', () => {
  const g = fresh(); g.combat.rng = () => 0.5;
  const e = makeEnemy('flyer', 0, 0); g.combat.mult = 1; g.combat.drop(e);
  const n1 = g.combat.pickups.filter(k => k.kind === 'spark').length; g.combat.pickups.length = 0;
  g.combat.mult = 3; g.combat.drop(e);
  assert.equal(g.combat.pickups.filter(k => k.kind === 'spark').length, n1 * 3);
});

test('some shadows are elites: tougher and richer', () => {
  const g = fresh(), el = g.enemies.filter(e => e.elite);
  assert.ok(el.length >= 5, 'elites in the world: ' + el.length);
  for (const e of el) { const base = makeEnemy(e.kind, 0, 0); assert.ok(e.maxHp > base.maxHp); assert.equal(e.sparks, base.sparks * 3); }
  assert.ok(!el.some(e => e.kind === 'moth'));
});

test('urns stand on floors and break for sparks, without heat or combo', () => {
  const g = fresh(), urns = g.enemies.filter(e => e.prop);
  assert.ok(urns.length > 30, 'urns: ' + urns.length);
  g.enemies = [urns[0]]; const u = urns[0], p = g.player;
  p.x = u.x - 20; p.y = u.y - 2;
  const before = g.combat.pickups.length;
  step(g, 90);
  assert.equal(u.alive, false, 'shot to pieces');
  assert.ok(g.combat.pickups.length + p.sparks > before);
  assert.equal(g.combo, 0); assert.equal(g.heat, 0);
  assert.equal(g.stats.urns, 1);
});

test('the shy wisp appears, flees, and pays when caught', () => {
  const g = fresh(); g.enemies = [];
  g.room = g.world.byId['cat-crypt']; const r = g.room;
  g.player.x = r.anchor.x * 8 + 4; g.player.y = -(r.anchor.y + 1) * 8 + 4;
  g.wispT = 0; g._wispUpdate(1 / 60);
  assert.ok(g.wisp, 'a wisp appeared');
  const w = g.wisp, d0 = Math.hypot(w.x - g.player.x, w.y - g.player.y);
  for (let i = 0; i < 30; i++) g._wispUpdate(1 / 60);
  assert.ok(Math.hypot(w.x - g.player.x, w.y - g.player.y) > d0 - 2, 'it runs away');
  const s0 = g.player.sparks; g.player.x = w.x; g.player.y = w.y; g._wispUpdate(1 / 60);
  assert.equal(g.wisp, null); assert.ok(g.player.sparks >= s0 + 12); assert.equal(g.stats.wisps, 1);
});

test('the phoenix feather saves the flame from one deadly blow per rest', () => {
  const g = fresh(), p = g.player; g.enemies = [];
  p.sparks = 999; assert.ok(g.buy('phoenix'));
  p.hp = 1; p.inv = 0;
  assert.equal(p.hurt(1), false); assert.equal(p.hp, 1); assert.ok(g.events.some(e => e.type === 'phoenix'));
  p.inv = 0; p.hurt(1); assert.equal(p.hp, 0, 'only once');
});

test('the magnet widens the pull on drops', () => {
  const g = fresh(); g.player.sparks = 999;
  assert.equal(g.combat.magnet, 24); g.buy('magnet'); assert.ok(g.combat.magnet > 60);
});

test('a dash pressed while it recharges fires as soon as it can', () => {
  const g = fresh(), p = g.player; g.enemies = []; p.abilities.add('dash');
  step(g, 1, { dash: { x: 1, y: 0 } }); step(g, 16);
  assert.ok(p.dashCd > 0 && !p.dashing);
  const evs = () => g.events.filter(e => e.type === 'dash').length; g.events.length = 0;
  step(g, 1, { dash: { x: -1, y: 0 } });
  assert.equal(evs(), 0, 'not yet');
  step(g, 20);
  assert.equal(evs(), 1, 'the buffered dash fired');
});

test('New Game+ keeps the shop abilities and strengthens the shadows', () => {
  const g0 = fresh(), g = fresh(null, { ng: 1, keep: ['shield', 'magnet', 'dash'].filter(a => KEEP.includes(a)) });
  assert.equal(g.ng, 1);
  assert.ok(g.player.abilities.has('shield') && g.player.abilities.has('magnet') && !g.player.abilities.has('dash'));
  assert.ok(g.spider.maxHp > g0.spider.maxHp);
  assert.ok(g.enemies.filter(e => e.elite).length > g0.enemies.filter(e => e.elite).length);
  const d = JSON.parse(JSON.stringify(g.serialize())); assert.equal(d.ng, 1);
  assert.equal(fresh(d).ng, 1, 'the round is saved');
});

test('trophies unlock once and are remembered', () => {
  const s = store(), tr = new Trophies(s), g = fresh();
  assert.equal(tr.check(g).length, 0);
  g.stats.kills = 1;
  assert.deepEqual(tr.check(g).map(t => t.id), ['first']);
  assert.equal(tr.check(g).length, 0);
  assert.ok(new Trophies(s).got.has('first'));
  assert.equal(new Set(TROPHIES.map(t => t.id)).size, TROPHIES.length);
});
