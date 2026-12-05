import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { parseSave, KEY } from '../src/save.js';
import * as STORY from '../src/story.js';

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

test('every four flame shards raise maxHp by one', () => {
  const g = new Game(1, mem());
  const shards = g.world.items.filter(i => i.kind === 'shard');
  g.player.sparks = 60; assert.equal(g.buy('shard'), true);
  for (const s of shards.slice(0, 3)) { at(g, s); go(g); }
  while (g.dialogue) g.advanceDialogue();
  assert.equal(g.shards, 4);
  assert.equal(g.player.maxHp, 5);
  assert.equal(g.player.hp, 5);
  for (const s of shards.slice(3, 7)) { at(g, s); go(g); }
  while (g.dialogue) g.advanceDialogue();
  assert.equal(g.shards, 8);
  assert.equal(g.player.maxHp, 6);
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

test('the pink flame burns a whole web gate it touches, and the burnt gate stays open after loading', () => {
  const st = mem(), g = new Game(1, st);
  const gate = g.world.gates.find(q => q.kind === 'flame' && q.to === 'cat-cocoon');
  const [x, y] = gate.tiles[0];
  g.player.x = x * 8 + 4; g.player.y = -(y + 1) * 8 + 4 + 10;
  go(g, 30);
  assert.equal(g.world.get(x, y), 15, 'no burning without the pink flame');
  g.player.abilities.add('pink');
  go(g, 120);
  assert.ok(gate.tiles.every(([a, b]) => g.world.get(a, b) === 0), 'the whole tangle burnt');
  assert.ok(g.events.length >= 0 && g.burnt.size >= gate.tiles.length);
  const g2 = new Game(1, st, parseSave(st.raw));
  assert.ok(gate.tiles.every(([a, b]) => g2.world.get(a, b) === 0));
});

test('pink sparks set a shadow alight: it keeps losing health after the hit', () => {
  const g = new Game(1, mem());
  g.player.abilities.add('pink'); g._powerUp();
  const p = g.player, e = { ...g.enemies[0], x: p.x + 30, y: p.y, hp: 50, maxHp: 50, alive: true, frozen: true };
  g.enemies = [e];
  go(g, 20);
  assert.ok(e.burn > 0, 'burning');
  const hp = e.hp; g.combat.fireRate = 0;
  go(g, 70);
  assert.ok(e.hp < hp, 'fire keeps hurting');
});

test('defeating the raven grants the pink flame, lights the roost lantern and saves', () => {
  const st = mem(), g = new Game(1, st);
  g.raven.onHit(999); g.raven.update(1 / 60, g.ctx());
  assert.ok(g.player.abilities.has('pink'));
  assert.equal(g.raven, null);
  const roost = g.world.lanterns.find(l => l.id === 'roost');
  assert.equal(roost.locked, false); assert.equal(roost.lit, true);
  const d = parseSave(st.raw);
  assert.equal(d.raven, true); assert.ok(d.abilities.includes('pink'));
  const g2 = new Game(1, st, d);
  assert.equal(g2.raven, null); assert.ok(g2.spider, 'the spider is still alive');
  assert.ok(g2.combat.pink);
});

test('a wall of wind throws the flame back, a dash goes through it', () => {
  const g = new Game(1, mem());
  g.player.abilities.add('dash');
  const gate = g.world.gates.find(q => q.kind === 'wind' && q.from === 'roof-laundry'), w = gate.wind;
  const p = g.player, yc = -((w.y0 + w.y1) / 2 + 1) * 8 + 4, dir = -Math.sign(w.fx); // the way through
  const start = dir > 0 ? w.x0 * 8 - 12 : (w.x1 + 1) * 8 + 12;
  p.x = start; p.y = yc; p.vx = p.vy = 0;
  go(g, 120, { stick: { x: dir, y: 0 } });
  const past = (x) => dir > 0 ? x > (w.x1 + 1) * 8 + 4 : x < w.x0 * 8 - 4;
  assert.ok(!past(p.x), 'flying alone does not get through');
  p.x = start; p.y = yc; p.vx = p.vy = 0;
  go(g, 1, { dash: { x: dir, y: 0 } }); go(g, 20, { stick: { x: dir, y: 0 } });
  assert.ok(past(p.x), 'a dash breaks through');
});

test('old saves without the rooftop fields still load', () => {
  const g = new Game(1, mem()), d = g.serialize();
  delete d.raven; delete d.burnt; delete d.seen;
  const parsed = parseSave(JSON.stringify(d));
  assert.ok(parsed);
  const g2 = new Game(1, mem(), parsed);
  assert.ok(g2.raven && g2.spider);
});

test('the clock tower seal melts for the pink flame and stays open after load', () => {
  const st = mem(), g = new Game(1, st);
  const gate = g.sealGate, [x, y] = gate.tiles[0];
  g.player.x = (x - 3) * 8 + 4; g.player.y = -(gate.tiles[2][1] + 1) * 8 + 4;
  go(g, 3);
  assert.ok(gate.tiles.every(([a, b]) => g.world.get(a, b) !== 0), 'no pink: still sealed');
  g.player.abilities.add('pink'); step(g);
  assert.ok(g.seen.has('unsealed'));
  assert.ok(gate.tiles.every(([a, b]) => g.world.get(a, b) === 0));
  const g2 = new Game(1, st, parseSave(st.raw));
  assert.ok(gate.tiles.every(([a, b]) => g2.world.get(a, b) === 0));
});

test('defeating the clock keeper grants the ghost light; ghost walls let only it through', () => {
  const st = mem(), g = new Game(1, st);
  const gw = g.world.gates.find(t => t.kind === 'ghost'), [gx, gy] = gw.tiles[0];
  const p = g.player;
  assert.equal(p._free(g.world, gx * 8 + 4, -(gy + 1) * 8 + 4), false);
  g.keeper.active = true; g.keeper.onHit(999); g.keeper.update(1 / 60, g.ctx());
  assert.equal(g.keeper, null);
  assert.ok(p.abilities.has('ghost'));
  assert.equal(g.pendingMemory, 'dial');
  assert.ok(g.world.lanterns.find(l => l.id === 'dial').lit);
  assert.equal(p._free(g.world, gx * 8 + 4, -(gy + 1) * 8 + 4), true);
  assert.equal(g.progress().rings, 1);
  const d = parseSave(st.raw);
  assert.equal(d.keeper, true);
  const g2 = new Game(1, st, d);
  assert.equal(g2.keeper, null);
});

test("Vera's echoes: only the ghost light shows them; the last opens her memory", () => {
  const st = mem(), g = new Game(1, st);
  assert.equal(g.echoesShown().length, 0);
  g.player.abilities.add('ghost');
  assert.equal(g.echoesShown().length, 4);
  for (const e of g.world.echoes) { g.player.x = e.x * 8 + 4; g.player.y = -(e.y + 1) * 8 - 2; go(g, 2); }
  while (g.dialogue) g.advanceDialogue();
  assert.equal(g.echoes.size, 4);
  assert.ok(g.memories.has('vera'));
  assert.deepEqual(parseSave(st.raw).echoes.length, 4);
});

test('a pendulum bob hurts the flame', () => {
  const g = new Game(1, mem());
  const pd = g.world.pendulums[0], b = g.pendulum(pd);
  g.player.x = b.x; g.player.y = b.y;
  const hp = g.player.hp; step(g);
  assert.ok(g.player.hp < hp);
});

test('after waking Tikhon the flame travels between burning Great lanterns', () => {
  const g = new Game(1, mem());
  go(g, 2);
  assert.equal(g.canTravel(), false);
  g.woke.add('tikhon');
  const crypt = g.world.lanterns.find(l => l.id === 'crypt'); crypt.lit = true;
  go(g, 1);
  assert.equal(g.canTravel(), true);
  assert.equal(g.travel('crypt'), true);
  assert.equal(g.lastGreat, 'crypt');
  assert.equal(g.world.roomAt(Math.floor(g.player.x / 8), -Math.floor(g.player.y / 8) - 1).id, 'cat-crypt');
  assert.equal(g.travel('dial'), false, 'not to a lantern that does not burn');
});

test('the crystal serpent: its body hurts, its head takes hits, defeat gives the bubble of light', () => {
  const st = mem(), g = new Game(1, st), s = g.serpent, p = g.player;
  assert.ok(s && s.segs.length > 8);
  // the flame flies into the lair: it wakes, the doors grow shut
  p.x = s.cx; p.y = s.cy + 40; s.update(1 / 60, g.ctx()); s.update(1 / 60, g.ctx());
  assert.ok(s.active && s.doors.length > 0);
  // the chain keeps its links together
  for (let i = 0; i < 240; i++) { p.inv = 9; s.update(1 / 60, g.ctx()); }
  for (let k = 1; k < s.segs.length; k++) assert.ok(Math.hypot(s.segs[k].x - s.segs[k - 1].x, s.segs[k].y - s.segs[k - 1].y) <= 10.01);
  // a body segment hurts
  p.inv = 0; const hp = p.hp; p.x = s.segs[5].x; p.y = s.segs[5].y; s.update(1 / 60, g.ctx());
  assert.equal(p.hp, hp - 1);
  s.onHit(999); s.update(1 / 60, g.ctx());
  assert.equal(g.serpent, null);
  assert.ok(p.abilities.has('bubble'));
  assert.equal(s.doors.length, 0);
  assert.equal(g.progress().rings, 1);
  assert.equal(parseSave(st.raw).serpent, true);
  assert.equal(new Game(1, st, parseSave(st.raw)).serpent, null);
});

test('the bubble of light: water no longer puts the flame out', async () => {
  const { Player } = await import('../src/player.js');
  const water = { get: () => 9, set() { } };
  const a = new Player(0, 0); for (let i = 0; i < 120; i++) a.update(1 / 60, water, null);
  assert.ok(a.hp < 4);
  const b = new Player(0, 0); b.abilities.add('bubble'); for (let i = 0; i < 120; i++) b.update(1 / 60, water, null);
  assert.equal(b.hp, 4);
});

test("the keeper's shade: beam, tears and hands; its defeat lights the Lighthouse and ends the story", () => {
  const st = mem(), g = new Game(1, st), s = g.shade, p = g.player;
  const lens = g.world.lanterns.find(l => l.id === 'lens');
  assert.ok(s.floorY < 0 && s.home.y < s.floorY);
  p.x = s.cx + 30; p.y = s.floorY - 20; s.update(1 / 60, g.ctx());
  assert.ok(s.active);
  const seen = new Set();
  for (let i = 0; i < 60 * 25; i++) { p.inv = 9; s.update(1 / 60, g.ctx()); if (s.state === 'tell') seen.add(s.next); if (s.state === 'beam') assert.ok(s.beam); }
  for (const a of ['beam', 'tears', 'grasp']) assert.ok(seen.has(a), a);
  s.hp = 40; for (let i = 0; i < 60 * 30; i++) { p.inv = 9; s.update(1 / 60, g.ctx()); if (s.state === 'tell') seen.add(s.next); }
  assert.ok(seen.has('eclipse'));
  g.events.length = 0; s.onHit(999); s.update(1 / 60, g.ctx());
  assert.equal(g.shade, null);
  assert.ok(g.ended && lens.lit);
  assert.ok(g.events.some(e => e.type === 'ending'));
  assert.equal(g.progress().lens, 1);
  const d = parseSave(st.raw);
  assert.equal(d.shade, true); assert.equal(d.ended, true);
  const g2 = new Game(1, st, d);
  assert.ok(g2.ended && g2.shade === null);
});

test('Vera sleeps in her crystal in the heart of the mountain', () => {
  const g = new Game(1, mem()); g.seen.add('crystalIntro');
  assert.equal(g.world.roomAt(g.vera.x, g.vera.y).id, 'cr-heart');
  g.player.x = g.vera.x * 8 + 4; g.player.y = -g.vera.y * 8 - 14; step(g, 1);
  assert.equal(g.dialogue && g.dialogue.key, 'veraFound');
});

test('completion: a fresh game is near 0%, everything done is 100%', () => {
  const g = new Game(1, mem());
  const c0 = g.completion();
  assert.ok(c0.pct < 10, 'fresh ' + c0.pct);
  assert.ok(c0.zones.hub && c0.zones.catacombs && c0.zones.lighthouse);
  for (const r of g.world.rooms) g.visited.add(r.id);
  for (const l of g.world.lanterns) l.lit = true;
  for (const i of g.world.items) g.collected.add(i.id);
  for (const k of ['spider', 'raven', 'keeper', 'serpent', 'shade']) g[k] = null;
  const { RESIDENTS, MEMORIES, ECHOES } = STORY;
  RESIDENTS.forEach(r => g.woke.add(r.id)); MEMORIES.forEach(m => g.memories.add(m.id)); ECHOES.forEach(e => g.echoes.add(e.id));
  assert.equal(g.completion().pct, 100);
});
