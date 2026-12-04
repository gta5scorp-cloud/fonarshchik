import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { parseSave, KEY } from '../src/save.js';

const mem = () => { let s = null; return { load: () => s, save: (v) => { s = v; }, get raw() { return s; } }; };
const lpx = (l) => ({ x: l.x * 8 + 4, y: -(l.y + 1) * 8 + 4 });
const step = (g, n = 1, input = {}) => { for (let i = 0; i < n; i++) g.update(1 / 60, input); };
// the player taps through any open dialogue, then plays
const go = (g, n = 1, input = {}) => { for (let i = 0; i < n; i++) { while (g.dialogue) g.advanceDialogue(); g.update(1 / 60, input); } };
const at = (g, o) => { const p = lpx(o); g.player.x = p.x; g.player.y = p.y; };

test('the game starts in the hub square next to the lit Great lantern', () => {
  const g = new Game(1, mem());
  assert.equal(g.world.roomAt(Math.floor(g.player.x / 8), -Math.floor(g.player.y / 8) - 1).id, 'hub-street');
  assert.equal(g.lastGreat, 'square');
  assert.ok(g.enemies.length > 15);
  assert.ok(g.boss);
});

test('touching a lantern lights it and it stays lit after save and load', () => {
  const st = mem(), g = new Game(1, st);
  const l = g.world.lanterns.find(l => !l.lit && !l.great);
  at(g, l); step(g);
  assert.equal(l.lit, true);
  assert.ok(g.events.some(e => e.type === 'light'));
  g.save();
  const g2 = new Game(1, st, parseSave(st.raw));
  assert.equal(g2.world.lanterns.find(o => o.x === l.x && o.y === l.y).lit, true);
});

test('a Great lantern heals, respawns enemies and saves', () => {
  const st = mem(), g = new Game(1, st);
  const crypt = g.world.lanterns.find(l => l.id === 'crypt');
  g.player.hp = 1; g.enemies[0].alive = false;
  at(g, crypt); step(g);
  assert.equal(g.player.hp, g.player.maxHp);
  assert.equal(g.lastGreat, 'crypt');
  assert.ok(g.enemies.every(e => e.alive));
  assert.ok(st.raw, 'saved');
  assert.equal(parseSave(st.raw).lastGreat, 'crypt');
});

test('death drops a bundle and respawns at the last Great lantern; a second death loses the first bundle', () => {
  const g = new Game(1, mem());
  g.player.sparks = 25;
  const deathSpot = { x: g.player.x + 40, y: g.player.y };
  g.player.x = deathSpot.x; g.player.hp = 0; step(g);
  assert.deepEqual([g.bundle.amount, Math.round(g.bundle.x)], [25, Math.round(deathSpot.x)]);
  assert.equal(g.player.sparks, 0);
  assert.equal(g.player.hp, g.player.maxHp);
  const sq = lpx(g.world.lanterns.find(l => l.id === 'square'));
  assert.ok(Math.hypot(g.player.x - sq.x, g.player.y - sq.y) < 24, 'respawned at the square');
  g.player.sparks = 7; g.player.x += 60; g.player.hp = 0; step(g);
  assert.equal(g.bundle.amount, 7);
});

test('picking up the bundle restores the sparks', () => {
  const g = new Game(1, mem());
  g.bundle = { x: g.player.x + 3, y: g.player.y, amount: 40 };
  step(g);
  assert.equal(g.bundle, null);
  assert.equal(g.player.sparks, 40);
});

test('four flame shards raise maxHp by one', () => {
  const g = new Game(1, mem());
  const shards = g.world.items.filter(i => i.kind === 'shard');
  g.player.sparks = 60; assert.equal(g.buy('shard'), true);
  for (const s of shards) { at(g, s); go(g); }
  while (g.dialogue) g.advanceDialogue();
  assert.equal(g.shards, 4);
  assert.equal(g.player.maxHp, 5);
  assert.equal(g.player.hp, 5);
});

test('buying: not enough sparks fails; the shard sells once; the map reveals the catacombs', () => {
  const g = new Game(1, mem());
  g.player.sparks = 10;
  assert.equal(g.buy('map'), false);
  g.player.sparks = 200;
  assert.equal(g.buy('map'), true); assert.equal(g.knownMap, true); assert.equal(g.player.sparks, 170);
  assert.equal(g.buy('shard'), true); assert.equal(g.buy('shard'), false); assert.equal(g.player.sparks, 110);
});

test('defeating the boss grants dash, lights the arena lantern and saves', () => {
  const st = mem(), g = new Game(1, st);
  g.boss.onHit(999); g.boss.update(1 / 60, g.ctx());
  step(g);
  assert.ok(g.player.abilities.has('dash'));
  const arena = g.world.lanterns.find(l => l.id === 'arena');
  assert.equal(arena.locked, false); assert.equal(arena.lit, true);
  assert.ok(parseSave(st.raw).abilities.includes('dash'));
  assert.ok(g.dialogue && g.dialogue.key === 'dashGot');
});

test('the stick flies the flame and the dash button dashes along it', () => {
  const g = new Game(1, mem());
  go(g);
  const y0 = g.player.y;
  go(g, 30, { stick: { x: 0, y: -1 } });
  assert.ok(y0 - g.player.y > 20, 'stick up moves up');
  const x0 = g.player.x;
  go(g, 1, { dash: { x: 1, y: 0 } });
  assert.equal(g.player.dashing, false, 'no dash before it is learned');
  g.player.abilities.add('dash');
  go(g, 1, { dash: { x: 1, y: 0 } });
  go(g, 10);
  assert.ok(g.player.x - x0 > 40);
});

test('a tap dashes toward the tapped point once dash is learned', () => {
  const g = new Game(1, mem());
  g.player.abilities.add('dash');
  const x0 = g.player.x;
  go(g);
  go(g, 1, { tap: { x: g.player.x + 100, y: g.player.y } });
  go(g, 10);
  assert.ok(g.player.x - x0 > 40);
});

test('meeting the lamplighter starts the intro dialogue once, then opens the shop', () => {
  const g = new Game(1, mem());
  const n = g.world.npcs[0];
  at(g, n); step(g);
  assert.equal(g.dialogue.key, 'intro');
  while (g.dialogue) g.advanceDialogue();
  g.player.x += 60; step(g); at(g, n); step(g);
  assert.ok(g.events.some(e => e.type === 'shop'));
});

test('parseSave rejects garbage, a wrong version and missing fields', () => {
  assert.equal(parseSave('not json'), null);
  assert.equal(parseSave(null), null);
  assert.equal(parseSave(JSON.stringify({ v: 99 })), null);
  assert.equal(parseSave(JSON.stringify({ v: 1 })), null);
  assert.equal(KEY, 'fonar.save.v1');
  const g = new Game(1, mem());
  assert.ok(parseSave(JSON.stringify(g.serialize())));
});

test('rooms entered are remembered and saved', () => {
  const st = mem(), g = new Game(1, st);
  step(g);
  assert.ok(g.visited.has('hub-street'));
  g.save();
  assert.ok(parseSave(st.raw).visited.includes('hub-street'));
});

test('entering the lair from the tunnel above never traps the flame in the closing doors', () => {
  const ar = new Game(1, mem()).world.byId['cat-boss'];
  for (let xt = ar.x0 - 1; xt <= ar.x1 + 1; xt++) {
    const g = new Game(1, mem());
    if (g.world.get(xt, ar.y1 + 1) !== 0) continue; // only the doorway columns
    const p = g.player; p.x = xt * 8 + 4; p.y = -(ar.y1 + 8) * 8 + 4;
    for (let i = 0; i < 600 && !g.boss.active; i++) go(g, 1, { stick: { x: 0, y: 1 } });
    go(g, 10);
    assert.ok(g.boss.active, 'fight started');
    const y0 = p.y;
    go(g, 30, { stick: { x: 0, y: 1 } });
    assert.ok(p.y - y0 > 10, `stuck at column ${xt}`);
  }
});

test('a flame embedded in a solid tile can still move out of it', () => {
  const g = new Game(1, mem());
  go(g);
  const p = g.player, [tx, ty] = [Math.floor(p.x / 8), -Math.floor(p.y / 8) - 1];
  g.world.set(tx, ty, 11); // a bone tile appears right on the flame
  const y0 = p.y;
  go(g, 30, { stick: { x: 0, y: 1 } });
  assert.ok(p.y - y0 > 4);
});

test('Вспышка: bought for 80, hits every shadow nearby, clears hostile shots, then cools down', () => {
  const g = new Game(1, mem());
  go(g);
  g.player.sparks = 100;
  assert.equal(g.buy('flash'), true); assert.ok(g.player.abilities.has('flash')); assert.equal(g.player.sparks, 20);
  const p = g.player;
  const near = { ...g.enemies[0], x: p.x + 30, y: p.y, hp: 3, alive: true, frozen: true };
  const far = { ...g.enemies[1], x: p.x + 200, y: p.y, hp: 3, alive: true, frozen: true };
  g.enemies = [near, far];
  g.combat.spawnHostile(p.x + 20, p.y, 0, 0, false);
  go(g, 1, { flash: true });
  assert.equal(near.alive, false, 'near shadow destroyed');
  assert.equal(far.hp, 3, 'far shadow untouched');
  assert.equal(g.combat.shots.filter(s => s.hostile).length, 0);
  assert.ok(g.events.length >= 0 && g.flashCd > 0);
  const n = { ...near, alive: true, hp: 3 }; g.enemies.push(n);
  go(g, 1, { flash: true });
  assert.equal(n.hp, 3, 'cooldown blocks a second flash');
});
