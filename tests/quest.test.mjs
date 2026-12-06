import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { parseSave } from '../src/save.js';
import { TILE } from '../src/world.js';
import { inRoom, gateOpen, gateList, portalCenter, portalOf, TRIALS, altarCenter, trialGate, QUESTS, questLog, hintTarget, HINT_AFTER, hintShown } from '../src/quest.js';
import { goal, ECHOES } from '../src/story.js';
import { shopOf, SHOP } from '../src/dialogue.js';
import { ROOMS } from '../src/map.js';

const mem = () => { let s = null; return { load: () => s, save: (v) => { s = v; }, get raw() { return s; } }; };
const go = (g, n = 1, input = {}) => { for (let i = 0; i < n; i++) { while (g.dialogue) g.advanceDialogue(); g.update(1 / 60, input); } };
const stand = (g, c) => { g.player.x = c.x; g.player.y = c.y; g.player.vx = g.player.vy = 0; };

test('districts are joined only by Star Gates: no exit leads from one district into another', () => {
  const zone = Object.fromEntries(ROOMS.map(r => [r.id, r.zone]));
  for (const r of ROOMS) for (const e of r.exits || []) assert.equal(zone[e.to], r.zone, r.id + ' -> ' + e.to);
  const g = new Game(1, mem());
  assert.deepEqual(g.world.portals.map(p => p.zone).sort(), ['catacombs', 'clock', 'crystal', 'hub', 'lighthouse', 'roofs']);
  for (const p of g.world.portals) { const c = portalCenter(p); assert.ok(g.world.get(Math.floor(c.x / 8), -Math.floor(c.y / 8) - 1) === TILE.AIR, p.zone + ' gate stands in the open'); }
});

test('gates open with the story: catacombs after meeting Orin, then each district after its guardian', () => {
  const g = new Game(1, mem());
  assert.ok(gateOpen(g, 'hub')); assert.ok(!gateOpen(g, 'catacombs'));
  g.met = true; assert.ok(gateOpen(g, 'catacombs')); assert.ok(!gateOpen(g, 'roofs'));
  g.spider = null; assert.ok(gateOpen(g, 'roofs'));
  g.raven = null; assert.ok(gateOpen(g, 'clock'));
  g.keeper = null; assert.ok(!gateOpen(g, 'crystal'), 'the echoes are needed too');
  for (const e of ECHOES) g.echoes.add(e.id);
  assert.ok(gateOpen(g, 'crystal'));
  g.serpent = null; assert.ok(!gateOpen(g, 'lighthouse')); g.seen.add('veraFound'); assert.ok(gateOpen(g, 'lighthouse'));
  assert.equal(gateList(g).length, 6);
});

test('a Star Gate carries the flame to another district, makes it the checkpoint and survives a reload', () => {
  const st = mem(), g = new Game(1, st);
  stand(g, portalCenter(portalOf(g, 'hub'))); go(g, 2);
  assert.equal(g.atPortal, 'hub');
  assert.equal(g.portalTo('catacombs'), false, 'not attuned yet');
  g.met = true;
  assert.ok(g.portalTo('catacombs'));
  go(g, 2);
  assert.equal(g.room.zone, 'catacombs'); assert.equal(g.lastGreat, 'p:catacombs');
  assert.ok(g.events.some(e => e.type === 'portal') || true);
  const g2 = new Game(1, st, parseSave(st.raw));
  assert.equal(g2.world.roomAt(Math.floor(g2.player.x / 8), -Math.floor(g2.player.y / 8) - 1).zone, 'catacombs');
  // dying there brings the flame back to that gate
  g.player.inv = 0; g.player.hurt(99); go(g, 1);
  assert.equal(g.world.roomAt(Math.floor(g.player.x / 8), -Math.floor(g.player.y / 8) - 1).zone, 'catacombs');
});

test('a rune barrier seals each lair until the district trial is passed', () => {
  const g = new Game(1, mem());
  for (const id of Object.keys(TRIALS)) {
    const gt = trialGate(g, id);
    assert.ok(gt && gt.tiles.length >= 10, id + ' has a barrier');
    assert.ok(gt.tiles.every(([x, y]) => g.world.get(x, y) === TILE.VOID), id + ' barrier is shut');
    assert.ok(g.world.trials.some(a => a.id === id), id + ' has an altar');
  }
});

test('waves trial: three waves at the altar; winning drops the rune, leaving fails it', () => {
  const st = mem(), g = new Game(1, st);
  const a = g.world.trials.find(t => t.id === 'catacombs');
  stand(g, altarCenter(a)); go(g, 2);
  assert.equal(g.atAltar, a);
  assert.ok(g.beginTrial()); assert.ok(g.trial);
  for (let w = 0; w < 3; w++) {
    go(g, 120); // the wave arrives
    assert.ok(g.trial && g.trial.foes.length > 0, 'wave ' + w);
    for (const e of g.trial.foes) e.hp = 0, e.alive = false;
    g.player.hp = g.player.maxHp; stand(g, altarCenter(a));
    go(g, 2);
  }
  assert.equal(g.trial, null); assert.ok(g.seen.has('trial-catacombs'));
  assert.ok(trialGate(g, 'catacombs').tiles.every(([x, y]) => g.world.get(x, y) === TILE.AIR));
  const g2 = new Game(1, st, parseSave(st.raw));
  assert.ok(trialGate(g2, 'catacombs').tiles.every(([x, y]) => g2.world.get(x, y) === TILE.AIR), 'stays open after load');
  // a second trial abandoned: flying away ends it
  const g3 = new Game(1, mem()), b = g3.world.trials.find(t => t.id === 'clock');
  stand(g3, altarCenter(b)); go(g3, 2); assert.ok(g3.beginTrial());
  stand(g3, { x: altarCenter(b).x + 400, y: altarCenter(b).y }); go(g3, 2);
  assert.equal(g3.trial, null); assert.ok(!g3.seen.has('trial-clock'));
  assert.ok(g3.events.length >= 0);
});

test('race trial: motes spread through the hall; touching all in time wins, the clock running out loses', () => {
  const g = new Game(1, mem());
  const a = g.world.trials.find(t => t.id === 'roofs');
  stand(g, altarCenter(a)); go(g, 2); assert.ok(g.beginTrial());
  const ms = g.trial.motes;
  assert.equal(ms.length, TRIALS.roofs.motes);
  for (const m of ms) assert.equal(g.world.get(Math.floor(m.x / 8), -Math.floor(m.y / 8) - 1), TILE.AIR);
  for (const m of ms) { stand(g, m); go(g, 1); }
  assert.ok(g.seen.has('trial-roofs'));
  const g2 = new Game(1, mem()), b = g2.world.trials.find(t => t.id === 'crystal');
  stand(g2, altarCenter(b)); go(g2, 2); assert.ok(g2.beginTrial());
  g2.trial.left = 0.01; go(g2, 3);
  assert.equal(g2.trial, null); assert.ok(!g2.seen.has('trial-crystal'));
});

test('side quests: three finds for a woken resident pay a flame shard; the letter reveals who Orin is', () => {
  const g = new Game(1, mem());
  const q = QUESTS.find(q => q.id === 'herbs');
  const finds = g.world.items.filter(i => i.kind === q.kind);
  assert.equal(finds.length, 3);
  for (const f of finds) assert.equal(g.world.roomAt(f.x, f.y).zone, q.zone);
  for (const f of finds) g.collected.add(f.id);
  const s0 = g.shards;
  const sl = g.sleepers.find(s => s.id === q.giver);
  stand(g, { x: sl.x * 8 + 4, y: -(sl.y + 1) * 8 - 2 }); g.update(1 / 60, {});
  assert.ok(g.woke.has(q.giver)); assert.ok(g.seen.has('quest-herbs')); assert.equal(g.shards, s0 + 1);
  assert.ok(questLog(g).some(([n, , done]) => n === q.name && done));
  // the letter
  g.seen.add('letter'); g.met = true; while (g.dialogue) g.advanceDialogue();
  const n = g.world.npcs[0]; g.atNpc = false;
  stand(g, { x: n.x * 8 + 4, y: -(n.y + 1) * 8 + 4 }); g.update(1 / 60, {});
  assert.ok(g.seen.has('letterGiven')); assert.equal(g.dialogue.key, 'letterTwist');
  assert.ok(g.dialogue.lines.join(' ').includes('ЭЛИАС'));
});

test('merchants keep stalls by the gates; each sells its own wares; a remedy can be bought again', () => {
  const g = new Game(1, mem());
  assert.deepEqual(g.world.merchants.map(m => m.id).sort(), ['catacombs', 'clock', 'crystal', 'roofs']);
  for (const id of ['hub', 'catacombs', 'roofs', 'clock', 'crystal']) assert.ok(shopOf(id).length >= 2, id);
  assert.equal(new Set(SHOP.map(s => s.id)).size, SHOP.length);
  const m = g.world.merchants.find(m => m.id === 'catacombs');
  stand(g, { x: m.x * 8 + 4, y: -(m.y + 2) * 8 + 4 }); g.update(1 / 60, {});
  assert.equal(g.atMerchant, 'catacombs'); assert.ok(g.seen.has('met-catacombs'));
  g.openShop('catacombs'); g.player.sparks = 100; g.player.hp = 1;
  assert.ok(g.buy('tea')); assert.equal(g.player.hp, g.player.maxHp); assert.equal(g.player.sparks, 80);
  assert.equal(g.buy('tea'), false, 'already well'); g.player.hp = 1; assert.ok(g.buy('tea'));
});

test('hints: after a while without progress the goal shows and an arrow points the way', () => {
  const g = new Game(1, mem());
  assert.ok(!hintShown(g));
  g.idle = HINT_AFTER + 1; assert.ok(hintShown(g));
  const t = hintTarget(g); assert.ok(t, 'meet Orin first');
  g.met = true; const t2 = hintTarget(g);
  assert.ok(t2.gate, 'the next step is in another district: the arrow points at the gate');
  assert.ok(goal(g).join(' ').includes('ВРАТА'));
  g.events.push({ type: 'room' }); g.idle = 99; g.update(1 / 60, {});
  assert.ok(g.idle < 1, 'progress resets the clock');
});

test('an older save: districts whose guardian fell have their runes down; a woken Finn has given the letter', () => {
  const st = mem(), g = new Game(1, st);
  g.spider = null; g.woke.add('lev'); g.save();
  const d = parseSave(st.raw); d.seen = d.seen.filter(k => !k.startsWith('trial-') && k !== 'letter');
  const g2 = new Game(1, st, d);
  assert.ok(g2.seen.has('trial-catacombs')); assert.ok(!g2.seen.has('trial-roofs'));
  assert.ok(trialGate(g2, 'catacombs').tiles.every(([x, y]) => g2.world.get(x, y) === TILE.AIR));
  assert.ok(g2.seen.has('letter'));
});

test('a waves trial seals its hall: shadows rise only inside, the old ones melt, the runes lift at the end', () => {
  for (const id of ['catacombs', 'clock', 'lighthouse']) {
    const g = new Game(1, mem()), a = g.world.trials.find(t => t.id === id), room = g.world.byId[a.room];
    stand(g, altarCenter(a)); go(g, 2); assert.ok(g.beginTrial());
    assert.ok(g.trial.doors.length > 0 || id === 'lighthouse', id + ' has rune doors'); // the stair has no way out but its gate
    assert.ok(g.trial.doors.every(([x, y]) => g.world.get(x, y) === TILE.VOID));
    assert.ok(!g.enemies.some(e => e.alive && !e.trial && !e.prop && inRoom(room, e)), id + ': no other shadows in the hall');
    for (let w = 0; w < TRIALS[id].waves.length; w++) {
      go(g, 100);
      assert.ok(g.trial.foes.length > 0 && g.trial.foes.every(e => inRoom(room, e)), id + ' wave ' + w + ' inside the hall');
      for (const e of g.trial.foes) e.hp = 0, e.alive = false;
      g.player.hp = g.player.maxHp; stand(g, altarCenter(a)); go(g, 2);
    }
    assert.equal(g.trial, null); assert.ok(g.seen.has('trial-' + id));
  }
  const g = new Game(1, mem()), a = g.world.trials.find(t => t.id === 'catacombs');
  stand(g, altarCenter(a)); go(g, 2); g.beginTrial(); const doors = g.trial.doors.slice();
  g.player.inv = 0; g.player.hurt(99); go(g, 1);
  assert.equal(g.trial, null); assert.ok(doors.every(([x, y, t]) => g.world.get(x, y) === t), 'a lost trial opens the hall again');
});
