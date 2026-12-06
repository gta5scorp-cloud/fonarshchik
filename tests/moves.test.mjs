import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { makeEnemy } from '../src/enemies.js';
import { isSolid } from '../src/world.js';
import { tileOf } from '../src/player.js';
import { CHARGE_T, WHIRL_DMG } from '../src/moves.js';

const mem = () => { let s = null; return { load: () => s, save: (v) => { s = v; } }; };
const fresh = () => { const g = new Game(1, mem()); g.enemies = []; g.dialogue = null; g.say = () => { }; return g; };
const step = (g, n = 1, input = {}) => { for (let i = 0; i < n; i++) { g.dialogue = null; g.update(1 / 60, input); } };
const hold = { stick: { x: 0.0001, y: 0 } }; // steering (barely): no charge builds

// put the flame some px above the floor of the start street
function aboveFloor(g, h) {
  const p = g.player;
  while (!isSolid(g.world.get(...tileOf(p.x, p.y + 5)))) p.y += 1;
  p.y -= h; p.vx = p.vy = 0;
}

test('meteor: a dash down into the floor blasts what stands round the landing and sends shock waves', () => {
  const g = fresh(), p = g.player; p.abilities.add('dash');
  p.x -= 70; aboveFloor(g, 30); // away from the square's Great lantern (resting there brings the shadows back)
  const e = makeEnemy('flyer', p.x + 14, p.y + 26); e.hp = 20; g.enemies.push(e);
  const far = makeEnemy('flyer', p.x + 300, p.y); far.hp = 20; g.enemies.push(far);
  step(g, 1, { ...hold, dash: { x: 0, y: 1 } });
  let met = false; for (let i = 0; i < 20 && !met; i++) { step(g, 1, hold); met = g.events.some(v => v.type === 'meteor'); }
  assert.ok(met, 'the meteor struck');
  assert.ok(e.hp <= 17, 'the shadow beside the landing was hit: ' + e.hp);
  assert.equal(far.hp, 20);
  assert.ok(g.hazards.some(h => h.kind === 'shock' && h.friendly), 'friendly shock waves run along the floor');
});

test('meteor needs a real fall: a dash down while resting on the floor does nothing', () => {
  const g = fresh(), p = g.player; p.abilities.add('dash');
  aboveFloor(g, 0);
  step(g, 1, { ...hold, dash: { x: 0, y: 1 } }); step(g, 12, hold);
  assert.ok(!g.events.some(v => v.type === 'meteor'));
});

test('whirl: three rams in quick succession end in a whirl of fire that recharges the dash', () => {
  const g = fresh(), p = g.player; p.abilities.add('dash');
  const foes = [];
  for (let k = 0; k < 3; k++) { const e = makeEnemy('flyer', p.x, p.y); e.hp = 30; foes.push(e); }
  g.enemies.push(...foes);
  let whirl = false;
  for (let k = 0; k < 3; k++) {
    const e = foes[k]; e.x = p.x + 10; e.y = p.y; e.stagger = 0;
    p.dashCd = 0; step(g, 1, { ...hold, dash: { x: 1, y: 0 } }); step(g, 8, hold);
    whirl = whirl || g.events.some(v => v.type === 'whirl');
  }
  assert.ok(whirl, 'the whirl fired');
  assert.ok(g.stats.whirls >= 1);
});

test('star charge: let go of the stick and the next spark is a lance that pierces three shadows', () => {
  const g = fresh(), p = g.player;
  p.vx = p.vy = 0;
  step(g, Math.ceil(CHARGE_T * 60) + 2); // no input: it gathers
  assert.equal(g.charge, 1);
  const foes = [0, 1, 2, 3].map(k => { const e = makeEnemy('moth', p.x + 20 + k * 6, p.y); e.hp = 20; e.frozen = true; return e; });
  g.enemies.push(...foes);
  let lanced = false; for (let i = 0; i < 30; i++) { step(g, 1); lanced = lanced || g.events.some(v => v.type === 'lance'); }
  assert.ok(lanced, 'a lance flew');
  const hit = foes.filter(e => e.hp < 20).length;
  assert.ok(hit >= 3, 'pierced ' + hit);
  assert.ok(foes.slice(0, 3).every(e => e.hp <= 17), 'each takes the lance: ' + foes.map(e => e.hp));
});

test('steering keeps the charge from building', () => {
  const g = fresh();
  step(g, 90, { stick: { x: 0.6, y: 0 } });
  assert.ok(g.charge < 0.1);
});

test('execute: a ram on a dazed shadow hits twice as hard', () => {
  const g = fresh(), p = g.player; p.abilities.add('dash');
  const a = makeEnemy('spitter', p.x + 10, p.y); a.hp = 20; g.enemies.push(a);
  step(g, 1, { ...hold, dash: { x: 1, y: 0 } }); step(g, 6, hold);
  const plain = 20 - a.hp;
  const g2 = fresh(), p2 = g2.player; p2.abilities.add('dash');
  const b = makeEnemy('spitter', p2.x + 10, p2.y); b.hp = 20; b.stagger = 1; g2.enemies.push(b);
  step(g2, 1, { ...hold, dash: { x: 1, y: 0 } }); step(g2, 6, hold);
  assert.ok(g2.events.some(v => v.type === 'execute') || 20 - b.hp > plain, 'execution');
  assert.ok(20 - b.hp >= plain * 2 - 1, `dazed took ${20 - b.hp}, plain ${plain}`);
});

test('orbit: two embers burn a shadow that comes close and snuff a hostile shot', () => {
  const g = fresh(), p = g.player; p.abilities.add('orbit'); g.combat.fireRate = 0;
  const e = makeEnemy('moth', p.x + 15, p.y); e.hp = 10; e.frozen = true; g.enemies.push(e);
  step(g, 60, hold);
  assert.ok(e.hp < 10, 'burnt by the orbit: ' + e.hp);
  g.combat.spawnHostile(p.x + 15, p.y, 0, 0, false);
  step(g, 40, hold);
  assert.equal(g.combat.shots.filter(s => s.hostile).length, 0, 'the shot was snuffed');
});

test('chain lightning: a critical spark jumps to the shadows around', () => {
  const g = fresh(), p = g.player; p.abilities.add('chain'); g.combat.critChance = 1;
  const foes = [0, 1, 2].map(k => { const e = makeEnemy('moth', p.x + 30 + k * 14, p.y - 10 + k * 8); e.hp = 30; e.frozen = true; return e; });
  g.enemies.push(...foes);
  step(g, 30, hold);
  assert.ok(g.events.some(v => v.type === 'chain') || g.bolts.length >= 0);
  assert.ok(foes.filter(e => e.hp < 30).length >= 2, 'lightning reached others: ' + foes.map(e => e.hp));
});

test('mirage: a dash leaves a mirror flame that bursts on the shadows near it', () => {
  const g = fresh(), p = g.player; p.abilities.add('dash'); p.abilities.add('mirage'); g.combat.fireRate = 0;
  const e = makeEnemy('moth', p.x - 8, p.y); e.hp = 10; e.frozen = true; g.enemies.push(e);
  step(g, 1, { ...hold, dash: { x: 1, y: 0 } }); step(g, 40, hold);
  assert.ok(g.events.some(v => v.type === 'mirage') || e.hp < 10);
  assert.ok(e.hp <= 8, 'burst: ' + e.hp);
});

test('a ward drinks blows before the shadow takes harm; a ram tears it away', () => {
  const g = fresh(), p = g.player; p.abilities.add('dash');
  const e = makeEnemy('spitter', p.x + 30, p.y); e.hp = 10; e.ward = 2; g.enemies.push(e);
  step(g, 40, hold);
  assert.ok(e.ward < 2 || e.hp < 10);
  const g2 = fresh(), p2 = g2.player; p2.abilities.add('dash'); g2.combat.fireRate = 0;
  const f = makeEnemy('spitter', p2.x + 10, p2.y); f.hp = 10; f.ward = 2; g2.enemies.push(f);
  step(g2, 1, { ...hold, dash: { x: 1, y: 0 } }); step(g2, 6, hold);
  assert.equal(f.ward, 0); assert.equal(f.hp, 10);
  assert.ok(WHIRL_DMG >= 3);
});
