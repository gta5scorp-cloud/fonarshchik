import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, tileOf, DARK_BASE } from '../src/game.js';
import { isSolid } from '../src/world.js';

const mem = () => { let v = 0; return { get: () => v, set: (x) => { v = x; } }; };
const run = (g, s, step = 1 / 60) => { for (let i = 0; i < s / step; i++) g.update(step); };

test('player flies toward touch and never ends inside a solid tile', () => {
  const g = new Game(3, mem());
  g.darkPaused = true;
  const p0 = { ...g.player };
  g.input(p0.x, p0.y - 200, true); // straight up
  run(g, 3);
  assert.ok(g.player.y < p0.y - 40, 'moved up');
  for (let i = 0; i < 400; i++) {
    g.input(g.player.x + (i % 7 - 3) * 40, g.player.y + (i % 5 - 2) * 40, true); g.update(1 / 30);
    const [tx, ty] = tileOf(g.player.x, g.player.y);
    assert.ok(!isSolid(g.world.get(tx, ty)), `inside solid at ${tx},${ty}`);
  }
});

test('touching an unlit lantern lights it and scores +10', () => {
  const g = new Game(3, mem());
  g.darkPaused = true;
  const l = g.world.lanterns.find(l => l.y > 2);
  l.lit = false;
  g.player.x = l.x * 8 + 4; g.player.y = -(l.y + 1) * 8 + 4;
  const before = g.lanternScore; let lit = 0; g.onLight = () => lit++;
  g.update(1 / 60);
  assert.equal(l.lit, true); assert.equal(g.lanternScore, before + 10); assert.equal(lit, 1);
});

test('wind puts out lanterns in its band', () => {
  const g = new Game(4, mem());
  g.darkPaused = true; g.windTimer = 999;
  const l = g.world.lanterns.find(l => l.y > 10 && l.y < 40);
  for (const o of g.world.lanterns) o.lit = true;
  const others = g.world.lanterns.filter(o => Math.abs(o.y - l.y) > 6);
  g.spawnWind(l.y, 1);
  run(g, 4);
  assert.equal(l.lit, false);
  assert.ok(others.every(o => o.lit), 'outside band untouched');
});

test('darkness rises; lit lanterns near its edge slow it, not below 30%', () => {
  const g = new Game(5, mem());
  g.player.y = -2000; // far above
  const near = () => g.world.lanterns.filter(l => l.y >= g.darkTile && l.y <= g.darkTile + 10);
  for (const l of g.world.lanterns) l.lit = false;
  const s0 = g.darkSpeed();
  assert.ok(Math.abs(s0 - DARK_BASE) < 1e-9);
  const ns = near(); ns[0].lit = true;
  assert.ok(Math.abs(g.darkSpeed() - DARK_BASE * 0.92) < 1e-9);
  for (const l of g.world.lanterns) l.lit = true;
  g.darkTile = 0;
  assert.ok(g.darkSpeed() >= DARK_BASE * 0.3 - 1e-9);
  const d0 = g.darkTile; run(g, 2); assert.ok(g.darkTile > d0);
});

test('darkness speeds up over time', () => {
  const g = new Game(5, mem()); g.time = 100;
  for (const l of g.world.lanterns) l.lit = false;
  assert.ok(Math.abs(g.darkSpeed() - (DARK_BASE + 0.2)) < 1e-9);
});

test('darkness touching the player ends the game and saves best', () => {
  const st = mem();
  const g = new Game(6, st);
  let over = 0; g.onOver = () => over++;
  g.lanternScore = 30; g.maxHeight = 12;
  g.darkTile = tileOf(g.player.x, g.player.y)[1] + 1;
  g.update(1 / 60);
  assert.equal(g.state, 'over'); assert.equal(over, 1);
  assert.equal(st.get(), 42); assert.equal(g.best, 42);
  g.update(1 / 60); assert.equal(over, 1);
});

test('chunks far below the darkness are unloaded, world generated ahead', () => {
  const g = new Game(7, mem());
  g.darkTile = 200; g.player.y = -(260 + 1) * 8;
  g.update(1 / 60);
  assert.ok(!g.world.chunks.has(0) && !g.world.chunks.has(1));
  assert.ok(g.world.chunks.has(6));
});

test('lanterns above the street start unlit, street ones lit', () => {
  const g = new Game(8, mem());
  assert.ok(g.world.lanterns.filter(l => l.y > 6).every(l => !l.lit));
  assert.ok(g.world.lanterns.filter(l => l.y <= 6).every(l => l.lit));
});
