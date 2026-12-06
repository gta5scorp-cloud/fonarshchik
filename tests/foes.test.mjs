import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeEnemy, updateEnemy } from '../src/enemies.js';
import { TILE } from '../src/world.js';
import { Combat } from '../src/combat.js';
import { Player } from '../src/player.js';
import { Game } from '../src/game.js';

// a little box: floor below tile row 0, a wall from tile column 30 on
const box = { get: (x, y) => (y < 0 || x >= 30 || x < 0 ? TILE.STONE : TILE.AIR), windAt: () => null };
const floorY = -4; // world px of something standing on the floor
function rig(kind, ex, ey, px, py) {
  const player = new Player(px, py), combat = new Combat(() => 0.5), events = [], hz = [];
  const e = makeEnemy(kind, ex, ey);
  const ctx = { player, world: box, combat, event: (v) => events.push(v), hazard: (h) => hz.push({ t: 0, ...h }), foes: [e], spawn: () => { } };
  return { e, player, combat, events, hz, ctx, run: (n) => { for (let i = 0; i < n; i++) { updateEnemy(e, 1 / 60, ctx); combat.update(1 / 60, player, [], box); } } };
}

test('brute: paws the floor, charges along it, and is dazed when it hits the wall', () => {
  const r = rig('brute', 100, floorY, 200, floorY);
  r.e.cd = 0; r.player.inv = 99;
  r.run(30);
  assert.ok(r.events.some(v => v.type === 'bruteTell'), 'a tell first');
  r.run(120);
  assert.ok(r.events.some(v => v.type === 'bruteGo'), 'it charged');
  assert.ok(r.events.some(v => v.type === 'bruteWall'), 'it hit the wall');
  assert.ok(r.e.daze > 0 || r.e.x > 200, 'dazed');
});

test('a dazed brute takes double harm from sparks', () => {
  const g = new Game(1, { load: () => null, save: () => { } }); g.say = () => { };
  const p = g.player, e = makeEnemy('brute', p.x + 30, p.y); e.hp = 40; e.daze = 99; e.frozen = true;
  g.enemies = [e];
  for (let i = 0; i < 30; i++) { g.dialogue = null; g.update(1 / 60, { stick: { x: 0.0001, y: 0 } }); }
  assert.ok(40 - e.hp >= 4 && (40 - e.hp) % 2 === 0, 'hits counted double: ' + (40 - e.hp));
});

test('mortar: swells, lobs three burning globs, and fire is left where they land', () => {
  const r = rig('mortar', 100, floorY, 160, floorY - 2);
  r.e.cd = 0;
  r.run(60);
  assert.ok(r.events.some(v => v.type === 'mortar'));
  assert.equal(r.combat.shots.filter(s => s.ember).length, 3);
  r.run(120);
  assert.ok(r.hz.some(h => h.kind === 'fire'), 'fire on the floor');
});

test('leech: clings to the flame, slows it and drains it; a dash tears it off', () => {
  const r = rig('leech', 100, -40, 104, -40);
  r.e.cd = 0;
  r.run(10);
  assert.ok(r.e.latched, 'latched on');
  r.player.vx = 100; updateEnemy(r.e, 1 / 60, r.ctx);
  assert.ok(r.player.vx < 99, 'slowed');
  const hp = r.player.hp; r.run(160);
  assert.ok(r.player.hp < hp, 'drained');
  r.player.abilities.add('dash'); r.player.dash(1, 0); updateEnemy(r.e, 1 / 60, r.ctx);
  assert.ok(!r.e.latched && r.events.some(v => v.type === 'unlatch'));
});

test('warden: binds wards on the shadows round it, and blinks away when crowded', () => {
  const r = rig('warden', 100, -60, 200, -60);
  const a = makeEnemy('flyer', 120, -60), b = makeEnemy('flyer', 80, -50);
  r.ctx.foes.push(a, b); r.e.cd = 0;
  r.run(70);
  assert.ok(a.ward > 0 && b.ward > 0, 'warded');
  r.player.x = r.e.x + 10; r.player.y = r.e.y; const x0 = r.e.x;
  r.run(2);
  assert.ok(Math.abs(r.e.x - x0) > 20 || r.events.some(v => v.type === 'blink'), 'blinked');
});

test('mine: arms when the flame comes near and bursts on its own', () => {
  const r = rig('mine', 100, -60, 120, -60);
  r.run(2); assert.ok(r.e.armed > 0);
  r.run(60); assert.ok(!r.e.alive && r.e.burst);
});

test('elites carry a fury: swift, warded, volatile or brood', async () => {
  const { AFFIXES } = await import('../src/game.js');
  const g = new Game(1, { load: () => null, save: () => { } });
  const el = g.enemies.filter(e => e.elite);
  assert.ok(el.length > 3);
  assert.ok(el.every(e => AFFIXES.includes(e.affix)));
  assert.ok(new Set(el.map(e => e.affix)).size >= 3, 'a mix of furies');
  assert.ok(el.filter(e => e.affix === 'warded').every(e => e.ward === 3));
});

test('a brood elite breaks into little ones; a volatile one bursts', () => {
  const g = new Game(1, { load: () => null, save: () => { } }); g.say = () => { };
  const p = g.player, e = makeEnemy('spitter', p.x + 120, p.y); e.elite = true; e.affix = 'brood'; e.alive = false;
  const v = makeEnemy('spitter', p.x + 120, p.y + 10); v.elite = true; v.affix = 'volatile'; v.alive = false;
  g.enemies = [e, v];
  g.update(1 / 60, {});
  assert.ok(g.enemies.filter(o => o.alive).length >= 3, 'the brood');
  assert.ok(g.events.some(x => x.type === 'explode'), 'the burst');
});

test('the new shadows live in the world', () => {
  const g = new Game(1, { load: () => null, save: () => { } });
  const kinds = new Set(g.world.spawns.map(s => s.kind));
  for (const k of ['brute', 'mortar', 'leech', 'warden', 'mine']) assert.ok(kinds.has(k), k);
});
