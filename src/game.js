// Game state: world, flame, enemies, boss, lanterns, items, saves, death and the shop. No DOM.
import { World, TILE, isSolid } from './world.js';
import { Player, tileOf } from './player.js';
import { Combat } from './combat.js';
import { makeEnemy, updateEnemy } from './enemies.js';
import { SpiderBoss } from './boss.js';
import { makeRng } from './rng.js';
import { LINES, SHOP } from './dialogue.js';

const TS = 8, TOUCH = 10, ACTIVE = 380;
export const FLASH_R = 64, FLASH_DMG = 3, FLASH_CD = 4;
const center = (o) => ({ x: o.x * TS + 4, y: -(o.y + 1) * TS + 4 });
const key = (x, y) => x + ',' + y;

export class Game {
  constructor(seed, store, saveData = null) {
    this.store = store;
    this.world = new World(seed);
    this.rng = makeRng(seed + 404);
    this.combat = new Combat(makeRng(seed + 405));
    this.events = [];
    this.visited = new Set(); this.collected = new Set(); this.bought = new Set(); this.broken = new Set();
    this.shards = 0; this.met = false; this.knownMap = false; this.bundle = null; this.dialogue = null;
    this.lastGreat = 'square'; this.seen = new Set(); this.room = null;
    const d = saveData;
    this.player = new Player(0, 0);
    this.player.onBreak = (x, y) => { this.broken.add(key(x, y)); this.events.push({ type: 'break', x, y }); };
    this.player.onHurt = () => this.events.push({ type: 'hurt' });
    if (d) this._apply(d);
    this._placeAt(this.lastGreat);
    const arena = this.world.byId['cat-boss'];
    if (!(d && d.boss)) {
      this.boss = new SpiderBoss({ x0: arena.x0, y0: arena.y0, x1: arena.x1, y1: arena.y1 });
      this.boss.onDefeat = () => this._bossDefeated();
      this.boss.onEvent = (type, name) => this.events.push({ type: 'boss', what: type, name });
    } else this.boss = null;
    this._spawnEnemies();
  }

  get sparks() { return this.player.sparks; }
  get items() { return this.world.items.filter(i => !this.collected.has(i.id)); }

  ctx() { return { player: this.player, world: this.world, combat: this.combat, rng: this.rng, spawn: (k, x, y) => this.enemies.push({ ...makeEnemy(k, x, y), summoned: true }) }; }

  _apply(d) {
    const p = this.player;
    p.sparks = d.sparks; p.maxHp = d.maxHp; p.hp = Math.max(1, Math.min(d.hp, d.maxHp));
    for (const a of d.abilities) p.abilities.add(a);
    this.shards = d.shards; this.met = d.met; this.knownMap = d.knownMap; this.lastGreat = d.lastGreat;
    for (const i of d.items) this.collected.add(i);
    for (const b of d.bought) this.bought.add(b);
    for (const v of d.visited) this.visited.add(v);
    const lit = new Set(d.lit);
    for (const l of this.world.lanterns) if (lit.has(key(l.x, l.y))) l.lit = true;
    for (const b of d.broken) { const [x, y] = b.split(',').map(Number); if (this.world.get(x, y) === TILE.PLANK) this.world.set(x, y, TILE.AIR); this.broken.add(b); }
    this.bundle = d.bundle || null;
    if (d.boss) { const a = this.world.lanterns.find(l => l.id === 'arena'); a.locked = false; a.lit = true; }
  }

  _great(id) { return this.world.lanterns.find(l => l.great && l.id === id); }
  _placeAt(id) {
    const l = this._great(id), c = center(l);
    this.player.x = c.x + 12; this.player.y = c.y; this.player.vx = this.player.vy = 0;
    if (isSolid(this.world.get(...tileOf(this.player.x, this.player.y)))) this.player.x = c.x - 12;
    this.atGreat = id;
  }

  _spawnEnemies() {
    this.enemies = this.world.spawns.filter(s => s.kind !== 'boss').map(s => makeEnemy(s.kind, s.x * TS + 4, -(s.y + 1) * TS + 4));
  }

  serialize() {
    const p = this.player;
    return {
      v: 1, sparks: p.sparks, hp: p.hp, maxHp: p.maxHp, shards: this.shards, items: [...this.collected], abilities: [...p.abilities],
      lit: this.world.lanterns.filter(l => l.lit).map(l => key(l.x, l.y)), visited: [...this.visited], lastGreat: this.lastGreat,
      boss: !this.boss, bought: [...this.bought], met: this.met, broken: [...this.broken], knownMap: this.knownMap, bundle: this.bundle,
    };
  }
  save() { this.store.save(JSON.stringify(this.serialize())); this.events.push({ type: 'saved' }); }

  say(k) { this.dialogue = { key: k, lines: LINES[k], i: 0 }; this.events.push({ type: 'dialogue', key: k }); }
  advanceDialogue() { if (!this.dialogue) return; if (++this.dialogue.i >= this.dialogue.lines.length) this.dialogue = null; }

  rest(id) {
    this.player.hp = this.player.maxHp;
    this.lastGreat = id;
    this._spawnEnemies();
    this.events.push({ type: 'rest', id });
    this.save();
  }

  buy(id) {
    const item = SHOP.find(s => s.id === id), p = this.player;
    if (!item || this.bought.has(id) || p.sparks < item.price) return false;
    p.sparks -= item.price; this.bought.add(id);
    if (id === 'map') this.knownMap = true;
    if (id === 'shard') this._gainShard();
    if (id === 'flash') { this.player.abilities.add('flash'); this.say('flashGot'); }
    this.events.push({ type: 'buy', id });
    this.save();
    return true;
  }

  // Вспышка: a burst of light that burns shadows within reach and snuffs hostile shots
  _flash() {
    const p = this.player;
    if (!p.abilities.has('flash') || this.flashCd > 0) return false;
    this.flashCd = FLASH_CD;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
      if (d > FLASH_R) continue;
      e.hp -= FLASH_DMG; e.flash = 0.2; e.kx = dx / (d || 1) * 120; e.ky = dy / (d || 1) * 120;
      if (e.hp <= 0) { e.alive = false; this.combat.drop(e); if (this.combat.onKill) this.combat.onKill(e); }
    }
    const b = this.boss;
    if (b && b.alive && b.active && Math.hypot(b.x - p.x, b.y - p.y) < FLASH_R + b.r) b.onHit(FLASH_DMG * 2);
    this.combat.shots = this.combat.shots.filter(s => !(s.hostile && Math.hypot(s.x - p.x, s.y - p.y) < FLASH_R));
    this.events.push({ type: 'flash', x: p.x, y: p.y });
    return true;
  }

  _gainShard() {
    this.shards++;
    if (this.shards % 4 === 0) { this.player.maxHp = Math.min(8, this.player.maxHp + 1); this.player.hp = this.player.maxHp; this.say('fullShard'); }
    else if (this.shards === 1) this.say('shard');
    this.events.push({ type: 'shard', n: this.shards });
  }

  _bossDefeated() {
    this.player.abilities.add('dash');
    const a = this._great('arena'); a.locked = false; a.lit = true;
    this.boss = null;
    this.lastGreat = 'arena';
    this.events.push({ type: 'ability', id: 'dash' });
    this.say('dashGot');
    this.save();
  }

  _die() {
    const p = this.player;
    this.bundle = p.sparks > 0 ? { x: p.x, y: p.y, amount: p.sparks } : null;
    p.sparks = 0; p.hp = p.maxHp; p.inv = 1.5;
    this.events.push({ type: 'death', x: p.x, y: p.y });
    this.combat.shots.length = 0;
    if (this.boss) { // the arena resets
      const b = this.boss; b.hp = b.maxHp; b.active = false; b._closed = false; b.state = 'wait'; b.timer = 1.5; b.y = b.hangY;
      b._setDoors(this.world, false);
    }
    this._placeAt(this.lastGreat);
    this._spawnEnemies();
    this.save();
  }

  // input: { stick:{x,y} (-1..1), dash:{x,y} direction, target/tap:{x,y} world px (legacy finger steering) }
  update(dt, input = {}) {
    if (this.dialogue) return;
    const p = this.player, w = this.world;
    this.flashCd = Math.max(0, (this.flashCd || 0) - dt);
    if (input.flash) this._flash();
    const dashTo = input.dash || (input.tap && { x: input.tap.x - p.x, y: input.tap.y - p.y });
    if (dashTo && p.dash(dashTo.x, dashTo.y)) this.events.push({ type: 'dash' });
    // the stick sets a point ahead of the flame; full tilt = full speed, half tilt = half speed
    const s = input.stick, target = s && (s.x || s.y) ? { x: p.x + s.x * 28, y: p.y + s.y * 28 } : input.target || null;
    p.update(dt, w, target);

    const ctx = this.ctx(), live = [];
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (Math.abs(e.x - p.x) < ACTIVE && Math.abs(e.y - p.y) < ACTIVE) { updateEnemy(e, dt, ctx); live.push(e); }
    }
    if (this.boss) { this.boss.update(dt, ctx); if (this.boss && this.boss.alive && this.boss.active) live.push(this.boss); }
    this.combat.update(dt, p, live, w);

    // lanterns
    let nearGreat = null;
    for (const l of w.lanterns) {
      const c = center(l), d = Math.hypot(c.x - p.x, c.y - p.y);
      if (d > (l.great ? 14 : TOUCH)) continue;
      if (l.great) {
        if (l.locked) continue;
        nearGreat = l.id;
        if (!l.lit) { l.lit = true; this.events.push({ type: 'light', great: true, x: l.x, y: l.y }); }
        if (this.atGreat !== l.id) this.rest(l.id);
      } else if (!l.lit) { l.lit = true; this.events.push({ type: 'light', x: l.x, y: l.y, color: l.color }); }
    }
    this.atGreat = nearGreat;
    // items
    for (const it of this.items) {
      const c = center(it);
      if (Math.hypot(c.x - p.x, c.y - p.y) < TOUCH) { this.collected.add(it.id); this.events.push({ type: 'item', kind: it.kind, x: c.x, y: c.y }); if (it.kind === 'shard') this._gainShard(); this.save(); }
    }
    // the spark bundle left at the last death
    if (this.bundle && Math.hypot(this.bundle.x - p.x, this.bundle.y - p.y) < TOUCH) {
      p.sparks += this.bundle.amount; this.events.push({ type: 'bundle', amount: this.bundle.amount }); this.bundle = null; this.save();
    }
    // the old lamplighter
    const n = w.npcs[0], nc = center(n), nearNpc = Math.hypot(nc.x - p.x, nc.y - p.y) < 14;
    if (nearNpc && !this.atNpc) {
      if (!this.met) { this.met = true; this.say('intro'); this.save(); }
      else this.events.push({ type: 'shop' });
    }
    this.atNpc = nearNpc;
    // hints, the sealed rooftops door
    const [tx, ty] = tileOf(p.x, p.y);
    const near = (t) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => w.get(tx + dx, ty + dy) === t);
    if (!this.seen.has('plank') && !p.abilities.has('dash') && near(TILE.PLANK)) { this.seen.add('plank'); this.say('plank'); }
    if (!this.seen.has('water') && p.inWater) { this.seen.add('water'); this.say('water'); }
    const r = w.roomAt(tx, ty);
    if (r) {
      if (!this.visited.has(r.id)) { this.visited.add(r.id); this.events.push({ type: 'room', id: r.id }); }
      if (!this.room || this.room.zone !== r.zone) this.events.push({ type: 'zone', zone: r.zone });
      if (r.id === 'roofs-gate' && this.room !== r) this.say('rooftopsSign');
      this.room = r;
    }
    if (p.dead) this._die();
  }
}
