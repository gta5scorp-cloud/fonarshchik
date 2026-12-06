// Game state: world, flame, enemies, boss, lanterns, items, saves, death and the shop. No DOM.
import { World, TILE, isSolid, isBurnable } from './world.js';
import { Player, tileOf } from './player.js';
import { Combat } from './combat.js';
import { makeEnemy, updateEnemy } from './enemies.js';
import { SpiderBoss } from './boss.js';
import { RavenBoss } from './raven.js';
import { KeeperBoss } from './keeper.js';
import { SerpentBoss } from './serpent.js';
import { ShadeBoss } from './shade.js';
import { BOSSES } from './map.js';
import { makeRng } from './rng.js';
import { updateHazards } from './hazards.js';
import { movesInit, movesUpdate, onDash } from './moves.js';
import { fightUpdate, armBoss, addPoise, breakCombo, NOVA_R, NOVA_DMG, POISE, SLOW_K } from './fight.js';
import { lineOfSight } from './combat.js';
import { LINES, SHOP } from './dialogue.js';
import { RESIDENTS, MEMORIES, ECHOES, memoryOf } from './story.js';
import { gateOpen, portalOf, portalCenter, startTrial, trialUpdate, endTrial, openTrialGates, trialDone, altarCenter, questCheck, questAsk, LETTER, MERCHANTS, hintTick, TRIALS } from './quest.js';

const TS = 8, TOUCH = 10, ACTIVE = 380, BURN_TIME = 0.32, SPREAD = 0.07;
export const EMBER_RATE = 0.8; // shots/s added by each ember of power
export const FLASH_R = 64, FLASH_DMG = 3, FLASH_CD = 4;
const center = (o) => ({ x: o.x * TS + 4, y: -(o.y + 1) * TS + 4 });
const key = (x, y) => x + ',' + y;
// shop abilities a New Game+ carries over
export const KEEP = ['flash', 'shield', 'blaze', 'split', 'magnet', 'coal', 'phoenix', 'orbit', 'chain', 'mirage'];
const NO_ELITE = new Set(['moth', 'egg', 'shardling', 'mine', 'leech']);
// what an elite carries besides its fury: speed, a ward that grows back, a burst at death, a brood
export const AFFIXES = ['swift', 'warded', 'volatile', 'brood'];

export class Game {
  constructor(seed, store, saveData = null, opts = {}) {
    this.store = store;
    this.world = new World(seed);
    this.rng = makeRng(seed + 404);
    this.combat = new Combat(makeRng(seed + 405));
    this.events = [];
    this.visited = new Set(); this.collected = new Set(); this.bought = new Set(); this.broken = new Set(); this.burnt = new Set();
    this.fires = new Map(); // key -> {x, y, t}: thorn/web tiles burning away
    this.shards = 0; this.met = false; this.knownMap = false; this.knownRoofs = false; this.bundle = null; this.dialogue = null;
    this.lastGreat = 'square'; this.seen = new Set(); this.room = null;
    this.ended = false; this.stats = { deaths: 0, time: 0 };
    this.woke = new Set(); this.echoes = new Set(); this.time = 0; this.memories = new Set(); this.pendingMemory = null; this.prologue = false;
    const d = saveData;
    this.ng = d ? (d.ng || 0) : (opts.ng || 0); // New Game+: shadows grow stronger each round
    this.combo = 0; this.comboT = 0; this.wisp = null; this.wispT = 45; this.dashBuf = null;
    this.trial = null; this.idle = 0; this.shopAt = 'hub'; this.atPortal = null; this.atAltar = null; this.atMerchant = null;
    this.player = new Player(0, 0);
    if (!d && opts.keep) for (const a of opts.keep) { this.player.abilities.add(a); this.bought.add(a); }
    this.player.onBreak = (x, y) => { this.broken.add(key(x, y)); this.events.push({ type: 'break', x, y }); };
    this.player.onHurt = () => { this.events.push({ type: 'hurt' }); this.heat = Math.max(0, this.heat - 0.35); breakCombo(this); this.hurtInFight = true; };
    this.player.onPhoenix = () => { this.events.push({ type: 'phoenix', x: this.player.x, y: this.player.y }); breakCombo(this); };
    this.player.onShield = (up) => this.events.push({ type: up ? 'shield' : 'shieldBreak', x: this.player.x, y: this.player.y });
    this.heat = 0; this.heatIdle = 0; this.trail = []; this.rammed = new Set(); this.slowT = 0; this.dodgeCd = 0; this.hazards = []; this.history = []; movesInit(this);
    if (d) this._apply(d);
    this._placeAt(this.lastGreat);
    const make = (id, Cls, dead) => {
      if (dead) return null;
      const a = this.world.byId[BOSSES[id].room], b = new Cls({ x0: a.x0, y0: a.y0, x1: a.x1, y1: a.y1 });
      b.id = id; b.title = BOSSES[id].title;
      b.onDefeat = () => this._bossDefeated(id);
      b.onEvent = (type, name) => this.events.push({ type: 'boss', what: type, name, boss: id });
      armBoss(b);
      if (this.ng) { b.maxHp = Math.round(b.maxHp * (1 + 0.35 * this.ng)); b.hp = b.maxHp; }
      return b;
    };
    this.spider = make('spider', SpiderBoss, d && d.boss);
    this.raven = make('raven', RavenBoss, d && d.raven);
    this.keeper = make('keeper', KeeperBoss, d && d.keeper);
    this.serpent = make('serpent', SerpentBoss, d && d.serpent);
    this.shade = make('shade', ShadeBoss, d && d.shade);
    if (this.shade) { const l = this._great('lens'); if (l) this.shade.floorY = -(l.y - 2) * TS; }
    // Lira, asleep inside a crystal in the heart of the mountain
    const hr = this.world.byId['cr-heart'];
    if (hr) { const vx = hr.anchor.x - 7; this.vera = { x: vx, y: this.world.floorBelow(vx, hr.anchor.y, hr.y0 + 1) }; }
    this._spawnEnemies();
    this._powerUp();
  }

  get bosses() { return [this.spider, this.raven, this.keeper, this.serpent, this.shade].filter(Boolean); }
  // the boss that matters now: the one whose lair the flame is in, else the next one to beat
  get boss() {
    const bs = this.bosses;
    return bs.find(b => b.active) || bs.find(b => this.room && BOSSES[b.id].room === this.room.id) || bs[0] || null;
  }

  // abilities and finds that change how the flame fights
  _powerUp() {
    const embers = [...this.collected].filter(id => id.startsWith('ember')).length;
    this.combat.fireRate = 3.2 + embers * EMBER_RATE;
    this.combat.pink = this.player.abilities.has('pink');
    this.combat.split = this.player.abilities.has('split');
    this.combat.magnet = this.player.abilities.has('magnet') ? 70 : 24;
  }

  // lanterns per district: { zone: { lit, total } } (Great lanterns not counted)
  lanternStats() {
    const out = {};
    for (const l of this.world.lanterns) {
      if (l.great) continue;
      const z = l.zone || (l.zone = (this.world.roomAt(l.x, l.y) || { zone: 'hub' }).zone);
      const o = out[z] || (out[z] = { lit: 0, total: 0 });
      o.total++; if (l.lit) o.lit++;
    }
    return out;
  }
  // the whole journey in one number, and per district: lanterns, rooms seen, finds taken
  completion() {
    const st = this.lanternStats(), zones = {};
    for (const r of this.world.rooms) {
      const z = zones[r.zone] || (zones[r.zone] = { rooms: 0, seen: 0, lit: 0, lanterns: 0, items: 0, got: 0 });
      z.rooms++; if (this.visited.has(r.id)) z.seen++;
    }
    for (const [k, v] of Object.entries(st)) if (zones[k]) { zones[k].lit = v.lit; zones[k].lanterns = v.total; }
    for (const i of this.world.items) { const r = this.world.roomAt(i.x, i.y), z = r && zones[r.zone]; if (z) { z.items++; if (this.collected.has(i.id)) z.got++; } }
    let have = 0, need = 0;
    for (const z of Object.values(zones)) { have += z.seen + z.lit + z.got; need += z.rooms + z.lanterns + z.items; }
    have += this.woke.size + this.memories.size + this.echoes.size + (5 - this.bosses.length);
    need += RESIDENTS.length + MEMORIES.length + ECHOES.length + 5;
    return { zones, pct: Math.floor(100 * have / Math.max(1, need)) };
  }
  // what the sky panorama shows: rings on the Lighthouse, districts whose windows burn again
  progress() {
    const st = this.lanternStats(), done = (z) => !!st[z] && st[z].lit === st[z].total;
    const rings = Math.min(4, ['spider', 'raven', 'keeper', 'serpent'].filter(id => !this[id]).length);
    return { rings, lens: this.shade ? 0 : 1, storm: this.shade ? 1 : 0, awake: { hub: this.hubLife ? this.hubLife() : 0, catacombs: done('catacombs'), roofs: done('roofs'), clock: done('clock'), crystal: done('crystal') } };
  }

  get sparks() { return this.player.sparks; }
  get items() { return this.world.items.filter(i => !this.collected.has(i.id)); }

  ctx() { return { player: this.player, world: this.world, combat: this.combat, rng: this.rng, spawn: (k, x, y) => this.enemies.push({ ...makeEnemy(k, x, y), summoned: true }), foes: this.enemies, event: (e) => this.events.push(e), hazard: (h) => this.hazards.push({ t: 0, ...h }) }; }

  // what shadows leave when they fall: a Гнилушка bursts (hurting the flame and other shadows),
  // a Друза breaks into three splinters
  _deaths() {
    const p = this.player, born = [];
    for (const e of this.enemies) {
      if (e.alive || e.done) continue;
      e.done = true;
      if (e.kind === 'bloat' || e.kind === 'mine' || e.affix === 'volatile') {
        const R = e.kind === 'mine' ? 32 : 30;
        if (Math.hypot(p.x - e.x, p.y - e.y) < R - 4) p.hurt(1);
        for (const o of this.enemies) {
          if (o === e || !o.alive) continue;
          const dx = o.x - e.x, dy = o.y - e.y, d = Math.hypot(dx, dy);
          if (d > R) continue;
          o.hp -= 3; o.flash = 0.15; o.kx = dx / (d || 1) * 150; o.ky = dy / (d || 1) * 150; o.stagger = 0.5;
          this.combat._killCheck(o);
        }
        for (const b of this.bosses) if (b.alive && b.active && Math.hypot(b.x - e.x, b.y - e.y) < R + b.r) b.onHit(3);
        this.events.push({ type: 'explode', x: e.x, y: e.y });
      } else if (e.kind === 'geode') {
        for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.3, s = makeEnemy('shardling', e.x + Math.cos(a) * 4, e.y + Math.sin(a) * 4); s.kx = Math.cos(a) * 120; s.ky = Math.sin(a) * 120; s.stagger = 0.3; s.summoned = true; born.push(s); }
        this.events.push({ type: 'split', x: e.x, y: e.y });
      }
      if (e.affix === 'brood') { // a brood elite breaks into little ones
        for (let k = 0; k < 3; k++) { const a = k * 2.094, s = makeEnemy(e.kind === 'flyer' || e.kind === 'moth' ? 'moth' : 'shardling', e.x + Math.cos(a) * 4, e.y + Math.sin(a) * 4); s.kx = Math.cos(a) * 100; s.ky = Math.sin(a) * 100; s.stagger = 0.3; s.summoned = true; born.push(s); }
        this.events.push({ type: 'split', x: e.x, y: e.y });
      }
    }
    if (born.length) this.enemies.push(...born);
  }

  _apply(d) {
    const p = this.player;
    p.sparks = d.sparks; p.maxHp = d.maxHp; p.hp = Math.max(1, Math.min(d.hp, d.maxHp));
    for (const a of d.abilities) p.abilities.add(a);
    this.shards = d.shards; this.met = d.met; this.knownMap = d.knownMap; this.lastGreat = d.lastGreat;
    for (const i of d.items) this.collected.add(i);
    for (const b of d.bought) this.bought.add(b);
    this.knownRoofs = this.bought.has('map-roofs');
    for (const v of d.visited) this.visited.add(v);
    const lit = new Set(d.lit);
    for (const l of this.world.lanterns) if (lit.has(key(l.x, l.y))) l.lit = true;
    for (const b of d.broken) { const [x, y] = b.split(',').map(Number); if (this.world.get(x, y) === TILE.PLANK) this.world.set(x, y, TILE.AIR); this.broken.add(b); }
    for (const b of d.burnt || []) { const [x, y] = b.split(',').map(Number); if (isBurnable(this.world.get(x, y))) this.world.set(x, y, TILE.AIR); this.burnt.add(b); }
    for (const s of d.seen || []) this.seen.add(s);
    for (const s of d.woke || []) this.woke.add(s);
    for (const s of d.memories || []) this.memories.add(s);
    for (const s of d.echoes || []) this.echoes.add(s);
    this.knownClock = this.bought.has('map-clock');
    if (this.seen.has('unsealed')) this._unseal(true);
    // saves from before the trials: a district whose guardian already fell counts its trial as passed
    const GUARD = { catacombs: 'boss', roofs: 'raven', clock: 'keeper', crystal: 'serpent', lighthouse: 'shade' };
    for (const [z, k] of Object.entries(GUARD)) if (d[k]) this.seen.add('trial-' + z);
    if (this.woke.has('lev') && !this.seen.has('letter')) this.seen.add('letter');
    for (const id of Object.keys(TRIALS)) if (trialDone(this, id)) openTrialGates(this, id);
    this.prologue = d.prologue !== false; // older saves never saw it and should not
    this.bundle = d.bundle || null;
    if (d.boss) { const a = this._great('arena'); a.locked = false; a.lit = true; }
    if (d.raven) { const a = this._great('roost'); a.locked = false; a.lit = true; }
    if (d.keeper) { const a = this._great('dial'); a.locked = false; a.lit = true; }
    if (d.serpent) { const a = this._great('scales'); a.locked = false; a.lit = true; }
    if (d.shade) { const a = this._great('lens'); a.locked = false; a.lit = true; }
    this.ended = !!d.ended; this.stats = { deaths: 0, time: 0, ...(d.stats || {}) };
  }

  _great(id) { return this.world.lanterns.find(l => l.great && l.id === id); }
  _placeAt(id) {
    if (id.startsWith('p:')) { // beside a Star Gate
      const pt = portalOf(this, id.slice(2)), c = portalCenter(pt);
      this.player.x = c.x + 14; this.player.y = c.y + 12; this.player.vx = this.player.vy = 0;
      if (isSolid(this.world.get(...tileOf(this.player.x, this.player.y)))) this.player.x = c.x - 14;
      this.atGreat = null; return;
    }
    const l = this._great(id) || this._great('square'), c = center(l);
    this.player.x = c.x + 12; this.player.y = c.y; this.player.vx = this.player.vy = 0;
    if (isSolid(this.world.get(...tileOf(this.player.x, this.player.y)))) this.player.x = c.x - 12;
    this.atGreat = id;
  }

  // shadows at their places; about one in eight burns with fury (more in New Game+); urns back on the floors
  _spawnEnemies() {
    if (this.trial) endTrial(this, false);
    const pct = Math.min(60, 12 + 18 * this.ng), hpK = 1 + 0.5 * this.ng;
    this.enemies = this.world.spawns.filter(s => s.kind !== 'boss').map((s, i) => {
      const e = makeEnemy(s.kind, s.x * TS + 4, -(s.y + 1) * TS + 4);
      const h = ((i + 1) * 2654435761) >>> 0;
      if (!NO_ELITE.has(e.kind) && h % 100 < pct) {
        e.elite = true; e.hp = e.maxHp = Math.round(e.hp * 2.2); e.sparks *= 3; e.r += 1;
        e.affix = AFFIXES[(h >>> 8) % AFFIXES.length];
        if (e.affix === 'warded') { e.ward = e.wardMax = 3; }
      }
      if (hpK > 1) e.hp = e.maxHp = Math.round(e.hp * hpK);
      return e;
    });
    this.enemies.push(...this._urns());
    this.player.phoenix = this.player.abilities.has('phoenix');
  }
  // clay urns standing on the floors of the rooms: a shot or a ram breaks them for a few sparks
  _urns() {
    if (!this._urnSpots) {
      const w = this.world, rng = makeRng(w.seed + 77), out = [], arenas = new Set(Object.values(BOSSES).map(b => b.room));
      for (const r of w.rooms) {
        if (arenas.has(r.id) || r.zone === 'hub') continue;
        let n = 0;
        for (let k = 0; k < 10 && n < 2; k++) {
          const x = r.X0 + 2 + Math.floor(rng() * Math.max(1, r.X1 - r.X0 - 3));
          const ys = [];
          for (let y = r.Y0 + 1; y < r.Y1; y++) if (w.get(x, y) === TILE.AIR && w.get(x, y + 1) === TILE.AIR && isSolid(w.get(x, y - 1)) && isSolid(w.get(x + 1, y - 1)) && isSolid(w.get(x - 1, y - 1)) && w.get(x + 1, y) === TILE.AIR && w.get(x - 1, y) === TILE.AIR) ys.push(y);
          if (!ys.length) continue;
          const y = ys[Math.floor(rng() * ys.length)];
          if (out.some(o => Math.abs(o.x - x) < 4 && Math.abs(o.y - y) < 3)) continue;
          if (w.lanterns.some(l => Math.abs(l.x - x) < 3 && Math.abs(l.y - y) < 3)) continue;
          out.push({ x, y, zone: r.zone, v: Math.floor(rng() * 3) }); n++;
        }
      }
      this._urnSpots = out;
    }
    return this._urnSpots.map(u => ({ kind: 'urn', prop: true, zone: u.zone, v: u.v, x: u.x * TS + 4, y: -(u.y + 1) * TS + 5, r: 4, hp: 1, maxHp: 1, sparks: 2, alive: true, flash: 0, t: 0 }));
  }

  // Блуждающий огонёк: now and then a shy wisp appears near the flame and flees; catch it for sparks
  _wispUpdate(dt) {
    const p = this.player, w = this.world;
    const free = (x, y) => !isSolid(w.get(...tileOf(x, y))) && w.get(...tileOf(x, y)) !== TILE.WATER;
    if (this.wisp) {
      const o = this.wisp; o.t += dt;
      const dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy) || 1;
      if (d < 9) {
        const gift = 12 + 4 * this.ng; p.sparks += gift; this.stats.wisps = (this.stats.wisps || 0) + 1;
        this.events.push({ type: 'wisp', x: o.x, y: o.y, gift }); this.wisp = null; return;
      }
      let ax = dx / d, ay = dy / d;
      if (d > 100) { ax *= -0.4; ay *= -0.4; } // far off it lingers, teasing
      ax += Math.sin(o.t * 3 + o.ph) * 0.7; ay += Math.cos(o.t * 2.3 + o.ph) * 0.7;
      const k = Math.min(1, dt * 3); o.vx += (ax * 92 - o.vx) * k; o.vy += (ay * 92 - o.vy) * k;
      const nx = o.x + o.vx * dt, ny = o.y + o.vy * dt;
      if (free(nx, o.y)) o.x = nx; else { o.vx = -o.vx; o.vy += (this.rng() - 0.5) * 120; }
      if (free(o.x, ny)) o.y = ny; else { o.vy = -o.vy; o.vx += (this.rng() - 0.5) * 120; }
      if (o.t > 16 || d > 300) { this.events.push({ type: 'wispGone', x: o.x, y: o.y }); this.wisp = null; }
      return;
    }
    if (this.bosses.some(b => b.active) || !this.room || this.room.zone === 'hub') return;
    this.wispT -= dt;
    if (this.wispT > 0) return;
    this.wispT = 60 + this.rng() * 50;
    for (let k = 0; k < 16; k++) {
      const a = this.rng() * 6.283, r = 50 + this.rng() * 40, x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r;
      if (!free(x, y) || !lineOfSight(w, p.x, p.y, x, y)) continue;
      this.wisp = { x, y, vx: 0, vy: 0, t: 0, ph: this.rng() * 6 };
      this.events.push({ type: 'wispSeen', x, y });
      if (!this.seen.has('wispHint')) { this.seen.add('wispHint'); this.say('wispHint'); }
      return;
    }
    this.wispT = 5;
  }

  serialize() {
    const p = this.player;
    return {
      v: 1, ng: this.ng, sparks: p.sparks, hp: p.hp, maxHp: p.maxHp, shards: this.shards, items: [...this.collected], abilities: [...p.abilities],
      lit: this.world.lanterns.filter(l => l.lit).map(l => key(l.x, l.y)), visited: [...this.visited], lastGreat: this.lastGreat,
      boss: !this.spider, raven: !this.raven, keeper: !this.keeper, serpent: !this.serpent, shade: !this.shade, ended: this.ended, stats: this.stats, echoes: [...this.echoes], burnt: [...this.burnt], seen: [...this.seen].filter(k => !k.startsWith('_')), bought: [...this.bought], met: this.met, woke: [...this.woke], memories: [...this.memories], prologue: this.prologue, broken: [...this.broken], knownMap: this.knownMap, bundle: this.bundle,
    };
  }
  save() { this.store.save(JSON.stringify(this.serialize())); this.events.push({ type: 'saved' }); }

  say(k, lines = LINES[k], who = null) { this.dialogue = { key: k, lines, i: 0, who, elias: this.seen.has('letterGiven') }; this.events.push({ type: 'dialogue', key: k }); }

  get sleepers() { return this.world.sleepers; }
  hubLife() { return this.woke.size / RESIDENTS.length; }
  marksFinds() { return this.woke.has('mila'); }
  // residents asleep where the map may show them: in visited rooms, or all of them once Tessa is home
  sleepersShown() { return this.sleepers.filter(s => !this.woke.has(s.id) && (this.visited.has(s.room) || this.woke.has('mila'))); }
  _wake(s) {
    const R = RESIDENTS.find(r => r.id === s.id), p = this.player;
    this.woke.add(s.id);
    const gift = s.id === 'akim' ? 30 : 10;
    p.sparks += gift;
    this.events.push({ type: 'wake', id: s.id, x: s.x * TS + 4, y: -(s.y + 1) * TS - 2, gift });
    this.say('wake:' + s.id, [...R.lines, ...questAsk(this, s.id)], R.name);
    questCheck(this);
    this.save();
  }
  // the first time a Great lantern burns its memory of the Lighthouse waits to be shown
  _memory(greatId) {
    if (memoryOf(greatId) < 0 || this.memories.has(greatId)) return;
    this.memories.add(greatId); this.pendingMemory = greatId;
  }
  advanceDialogue() { if (!this.dialogue) return; if (++this.dialogue.i >= this.dialogue.lines.length) this.dialogue = null; }

  // Каспар's gift: from one burning Great lantern to another
  canTravel() { return !!this.atGreat && this.woke.has('tikhon') && this.travelSpots().length > 1; }
  travelSpots() { return this.world.lanterns.filter(l => l.great && l.lit && !l.locked).map(l => ({ id: l.id, name: this.world.roomAt(l.x, l.y).name })); }
  travel(id) {
    if (!this.travelSpots().some(s => s.id === id)) return false;
    for (const b of this.bosses) if (b.active || b.doors.length) { b.reset(); b._setDoors(this.world, false); b.stun = 0; b.trans = 0; b.lastPhase = 0; } // a fight left behind starts over
    if (this.trial) endTrial(this, false);
    this.hazards = []; this.combat.shots.length = 0;
    this._placeAt(id); this.lastGreat = id;
    this.player.hp = this.player.maxHp;
    this._spawnEnemies(); this.combat.shots.length = 0;
    this.events.push({ type: 'travel', id });
    this.save();
    return true;
  }

  // a Star Gate carries the flame to another district's gate (the only way between districts)
  portalTo(z) {
    if (!gateOpen(this, z) || !portalOf(this, z) || this.trial) return false;
    const from = this.room ? this.room.zone : 'hub';
    for (const b of this.bosses) if (b.active || b.doors.length) { b.reset(); b._setDoors(this.world, false); b.stun = 0; b.trans = 0; b.lastPhase = 0; }
    this.hazards = []; this.combat.shots.length = 0; this.wisp = null;
    this.lastGreat = 'p:' + z; this._placeAt(this.lastGreat);
    this.player.hp = this.player.maxHp; this.player.phoenix = this.player.abilities.has('phoenix');
    this._spawnEnemies();
    this.room = this.world.roomAt(...tileOf(this.player.x, this.player.y)) || this.room;
    this.seen.add('gate-' + z);
    this.events.push({ type: 'portal', zone: z, from });
    this.save();
    return true;
  }
  beginTrial() { return !!this.atAltar && startTrial(this, this.atAltar); }
  openShop(id) { this.shopAt = id; this.events.push({ type: 'shop', at: id }); }

  rest(id) {
    this.player.hp = this.player.maxHp; this.player.phoenix = this.player.abilities.has('phoenix');
    this.lastGreat = id;
    this._spawnEnemies();
    this.events.push({ type: 'rest', id });
    this.save();
  }

  buy(id) {
    const item = SHOP.find(s => s.id === id && s.at === this.shopAt) || SHOP.find(s => s.id === id), p = this.player;
    if (!item || this.bought.has(id) || p.sparks < item.price || (item.need && !p.abilities.has(item.need))) return false;
    if (item.use) { // a remedy, bought again and again
      if (p.hp >= p.maxHp) return false;
      p.sparks -= item.price; p.hp = p.maxHp; this.events.push({ type: 'buy', id }); this.save(); return true;
    }
    p.sparks -= item.price; this.bought.add(id);
    if (id === 'map') this.knownMap = true;
    if (id === 'map-roofs') this.knownRoofs = true;
    if (id === 'map-clock') this.knownClock = true;
    if (id === 'shard') this._gainShard();
    if (id === 'flash') { this.player.abilities.add('flash'); this.say('flashGot'); }
    if (id === 'magnet' || id === 'coal' || id === 'phoenix') { p.abilities.add(id); this.say(id + 'Got'); this._powerUp(); if (id === 'phoenix') p.phoenix = true; }
    if (id === 'shield' || id === 'blaze' || id === 'split' || id === 'orbit' || id === 'chain' || id === 'mirage') { this.player.abilities.add(id); this.say(id + 'Got'); this._powerUp(); if (id === 'shield') this.player.shieldT = 99; }
    this.events.push({ type: 'buy', id });
    this.save();
    return true;
  }

  // Вспышка: a burst of light that burns shadows within reach and snuffs hostile shots
  _flash() {
    const p = this.player;
    if (!p.abilities.has('flash') || this.flashCd > 0) return false;
    this.flashCd = FLASH_CD;
    // full heat turns it into a Сверхновая: wider, much heavier, and it breaks a boss's poise
    const nova = this.heat >= 1, R = nova ? NOVA_R : FLASH_R, DMG = nova ? NOVA_DMG : FLASH_DMG;
    if (nova) { this.heat = 0; this.stats.novas = (this.stats.novas || 0) + 1; }
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
      if (d > R) continue;
      e.hp -= DMG; e.flash = 0.2; e.kx = dx / (d || 1) * (nova ? 220 : 120); e.ky = dy / (d || 1) * (nova ? 220 : 120);
      if (nova) { e.guard = false; e.stagger = 1.5; }
      this.combat._killCheck(e);
    }
    for (const b of this.bosses) if (b.alive && b.active && Math.hypot(b.x - p.x, b.y - p.y) < R + b.r) { b.onHit(DMG * 2); if (nova) addPoise(this, b, POISE); }
    this.combat.shots = this.combat.shots.filter(s => !(s.hostile && Math.hypot(s.x - p.x, s.y - p.y) < R));
    this.events.push({ type: nova ? 'nova' : 'flash', x: p.x, y: p.y });
    return true;
  }

  // every lantern of a district burning again: the district wakes, and gives a flame shard
  _districtCheck(l) {
    const z = l.zone || (this.world.roomAt(l.x, l.y) || {}).zone;
    if (!z || z === 'hub' || this.seen.has('awake-' + z)) return;
    const st = this.lanternStats()[z];
    if (!st || st.lit < st.total) return;
    this.seen.add('awake-' + z);
    this.events.push({ type: 'awake', zone: z });
    this._gainShard();
    this.save();
  }

  _gainShard() {
    this.shards++;
    if (this.shards % 4 === 0) { this.player.maxHp = Math.min(8, this.player.maxHp + 1); this.player.hp = this.player.maxHp; this.say('fullShard'); }
    else if (this.shards === 1) this.say('shard');
    this.events.push({ type: 'shard', n: this.shards });
  }

  _bossDefeated(id) {
    const B = BOSSES[id];
    if (!this.hurtInFight) { this.stats.flawless = (this.stats.flawless || 0) + 1; this.events.push({ type: 'flawless', boss: id }); }
    this.player.abilities.add(B.ability);
    const a = this._great(B.great); a.locked = false; a.lit = true;
    this[id] = null;
    this.lastGreat = B.great;
    this.events.push({ type: 'ability', id: B.ability });
    this._powerUp();
    if (id === 'shade') { this.ended = true; this.events.push({ type: 'ending' }); this.save(); return; }
    this.say({ dash: 'dashGot', pink: 'pinkGot', ghost: 'ghostGot', bubble: 'bubbleGot' }[B.ability]);
    this._memory(B.great);
    this.save();
  }

  // the pink flame sets thorns and webs it touches alight; fire runs along the whole tangle
  _burn(dt) {
    const p = this.player, w = this.world;
    if (p.abilities.has('pink')) {
      const [tx, ty] = tileOf(p.x, p.y);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = tx + dx, y = ty + dy;
        if (isBurnable(w.get(x, y)) && !this.fires.has(key(x, y)) && !this._doorTile(x, y)) this.fires.set(key(x, y), { x, y, t: BURN_TIME });
      }
    }
    for (const [k, f] of this.fires) {
      f.t -= dt;
      if (f.t > 0) continue;
      this.fires.delete(k);
      const t = w.get(f.x, f.y);
      if (!isBurnable(t)) continue;
      w.set(f.x, f.y, TILE.AIR); this.burnt.add(k);
      this.events.push({ type: 'burn', x: f.x, y: f.y, web: t === TILE.WEB });
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = f.x + dx, y = f.y + dy;
        if (isBurnable(w.get(x, y)) && !this.fires.has(key(x, y)) && !this._doorTile(x, y)) this.fires.set(key(x, y), { x, y, t: SPREAD + this.rng() * SPREAD });
      }
      this._burnedSome = true;
    }
    if (this._burnedSome && this.fires.size === 0) { this._burnedSome = false; this.save(); }
  }
  // the clock tower's sealed door: the pink flame melts the wax seal
  get sealGate() { return this.world.gates.find(g => g.kind === 'seal'); }
  _unseal(quiet) {
    const g = this.sealGate; if (!g) return;
    for (const [x, y] of g.tiles) if (this.world.get(x, y) === TILE.VOID) this.world.set(x, y, TILE.AIR);
    this.seen.add('unsealed');
    if (!quiet) { const [x, y] = g.tiles[Math.floor(g.tiles.length / 2)]; this.events.push({ type: 'unseal', x, y }); this.say('unseal'); this.save(); }
  }
  // the pendulums' bobs (world px) at the current time
  pendulum(p) {
    const a = p.amp * Math.sin(this.time * p.sp + p.ph);
    return { a, x: p.x + Math.sin(a) * p.len, y: p.y + Math.cos(a) * p.len };
  }
  // Lira's echoes the ghost light shows (not yet heard)
  echoesShown() { return this.player.abilities.has('ghost') ? this.world.echoes.filter(e => !this.echoes.has(e.id)) : []; }
  _hearEcho(e) {
    const E = ECHOES.find(x => x.id === e.id);
    this.echoes.add(e.id);
    this.events.push({ type: 'echo', x: e.x * TS + 4, y: -(e.y + 1) * TS - 2 });
    const all = ECHOES.every(x => this.echoes.has(x.id));
    this.say('echo:' + e.id, all ? [...E.lines, ...LINES.echoesAll] : E.lines, 'ЭХО ЛИРЫ');
    if (all) this._memory('vera');
    this.save();
  }

  _doorTile(x, y) { return this.bosses.some(b => b.doors.some(([a, c]) => a === x && c === y)); }

  _die() {
    const p = this.player;
    this.bundle = p.sparks > 0 ? { x: p.x, y: p.y, amount: p.sparks } : null;
    p.sparks = 0; p.hp = p.maxHp; p.inv = 1.5; this.stats.deaths++;
    if (this.trial) endTrial(this, false);
    this.events.push({ type: 'death', x: p.x, y: p.y });
    this.combat.shots.length = 0; this.heat = 0; this.trail = []; this.slowT = 0; this.hazards = []; this.wisp = null; this.dashBuf = null; breakCombo(this); movesInit(this);
    for (const b of this.bosses) if (b.active || b.doors.length) { b.reset(); b._setDoors(this.world, false); b.stun = 0; b.poise = 0; b.trans = 0; b.lastPhase = 0; } // the arena resets
    this._placeAt(this.lastGreat);
    this._spawnEnemies();
    this.save();
  }

  // input: { stick:{x,y} (-1..1), dash:{x,y} direction, target/tap:{x,y} world px (legacy finger steering) }
  update(dt, input = {}) {
    if (this.dialogue) return;
    const p = this.player, w = this.world;
    if (this.slowT > 0) { this.slowT -= dt; dt *= SLOW_K; } // a perfect dodge: time slows for a moment
    this.time += dt; this.stats.time += dt;
    this.flashCd = Math.max(0, (this.flashCd || 0) - dt);
    if (input.flash) this._flash();
    const dashTo = input.dash || (input.tap && { x: input.tap.x - p.x, y: input.tap.y - p.y });
    // a press while the dash recharges is kept for a moment and fires as soon as it can
    if (dashTo) { if (p.dash(dashTo.x, dashTo.y)) { this.events.push({ type: 'dash' }); onDash(this); this.dashBuf = null; } else if (p.abilities.has('dash')) this.dashBuf = { x: dashTo.x, y: dashTo.y, t: 0.25 }; }
    else if (this.dashBuf) { this.dashBuf.t -= dt; if (p.dash(this.dashBuf.x, this.dashBuf.y)) { this.events.push({ type: 'dash' }); onDash(this); this.dashBuf = null; } else if (this.dashBuf.t <= 0) this.dashBuf = null; }
    // the stick sets a point ahead of the flame; full tilt = full speed, half tilt = half speed
    const s = input.stick, target = s && (s.x || s.y) ? { x: p.x + s.x * 28, y: p.y + s.y * 28 } : input.target || null;
    p.update(dt, w, target);

    const ctx = this.ctx(), live = [];
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (Math.abs(e.x - p.x) < ACTIVE && Math.abs(e.y - p.y) < ACTIVE) { if (!e.prop) updateEnemy(e, e.elite ? dt * (e.affix === 'swift' ? 1.55 : 1.2) : dt, ctx); else e.flash = Math.max(0, e.flash - dt); live.push(e); }
    }
    for (const b of this.bosses) {
      if (!b.active && Math.hypot(b.x - p.x, b.y - p.y) > ACTIVE * 1.5) continue;
      // a new phase: the boss rears up, throws the flame back and cannot be hurt for a moment
      if (b.active && !b._fought) { b._fought = true; this.hurtInFight = false; }
      if (!b.active) b._fought = false;
      if (b.active && b.alive && b.phase) {
        if (b.lastPhase && b.phase > b.lastPhase) {
          b.trans = 1.3; b.stun = 0; b.poise = 0;
          this.combat.shots = this.combat.shots.filter(s => !s.hostile);
          const dx = p.x - b.x, dy = p.y - b.y, d = Math.hypot(dx, dy) || 1;
          if (d < 90) { p.vx += dx / d * 260; p.vy += dy / d * 260; }
          this.events.push({ type: b.phase >= 4 ? 'rage' : 'phase', boss: b.id, x: b.x, y: b.y, phase: b.phase });
          if (b.phase >= 4) { b.trans = 1.8; this.hazards = this.hazards.filter(h => h.friendly); }
        }
        b.lastPhase = b.phase;
      }
      if (b.trans > 0) { b.trans -= dt; b.t = (b.t || 0) + dt; b.flash = Math.floor(b.trans * 12) % 2 ? 0.05 : 0; continue; }
      if (b.stun > 0 && b.hp > 0) { b.stun -= dt; b.t = (b.t || 0) + dt * 0.15; if (b.active) live.push(b); continue; } // stunned: frozen and open
      b.update(dt, ctx);
      if (b.alive && b.active) live.push(b);
    }
    this.combat.update(dt, p, live, w);
    movesUpdate(this, dt, live, !!target);
    fightUpdate(this, dt, live);
    updateHazards(this, dt);
    this._deaths();
    this._burn(dt);
    this._wispUpdate(dt);
    trialUpdate(this, dt);

    // lanterns
    let nearGreat = null;
    for (const l of w.lanterns) {
      const c = center(l), d = Math.hypot(c.x - p.x, c.y - p.y);
      if (d > (l.great ? 14 : TOUCH)) continue;
      if (l.great) {
        if (l.locked) continue;
        nearGreat = l.id;
        if (!l.lit) { l.lit = true; this.events.push({ type: 'light', great: true, x: l.x, y: l.y }); this._memory(l.id); }
        if (this.atGreat !== l.id) this.rest(l.id);
      } else if (!l.lit) {
        l.lit = true; p.sparks += 1;
        this.events.push({ type: 'light', x: l.x, y: l.y, color: l.color });
        this._districtCheck(l);
      }
    }
    // pendulums: the bob hurts
    for (const pd of w.pendulums) {
      if (Math.abs(pd.x - p.x) > 220 || Math.abs(pd.y - p.y) > 260) continue;
      const b = this.pendulum(pd);
      if (Math.hypot(b.x - p.x, b.y - p.y) < 9) { p.hurt(1); break; }
    }
    // Lira in her crystal
    if (this.vera && !this.ended && !this.seen.has('veraFound') && Math.hypot(this.vera.x * TS + 4 - p.x, -this.vera.y * TS - 14 - p.y) < 26) { this.seen.add('veraFound'); this.say('veraFound'); this.save(); }
    // Lira's echoes
    for (const e of this.echoesShown()) if (Math.hypot(e.x * TS + 4 - p.x, -(e.y + 1) * TS - 2 - p.y) < 16) { this._hearEcho(e); break; }
    // the sealed door melts when the pink flame comes near
    if (!this.seen.has('unsealed') && p.abilities.has('pink') && this.sealGate && this.sealGate.tiles.some(([x, y]) => Math.hypot(x * TS + 4 - p.x, -(y + 1) * TS + 4 - p.y) < 30)) this._unseal(false);
    // residents asleep: come close and they wake
    for (const s of this.sleepers) if (!this.woke.has(s.id) && Math.hypot(s.x * TS + 4 - p.x, -(s.y + 1) * TS - 2 - p.y) < 14) { this._wake(s); break; }
    this.atGreat = nearGreat;
    // items
    for (const it of this.items) {
      const c = center(it);
      if (Math.hypot(c.x - p.x, c.y - p.y) < TOUCH) {
        this.collected.add(it.id); this.events.push({ type: 'item', kind: it.kind, x: c.x, y: c.y });
        if (it.kind === 'shard') this._gainShard();
        if (it.kind === 'ember') { this._powerUp(); this.say('ember'); }
        questCheck(this);
        this.save();
      }
    }
    // the spark bundle left at the last death
    if (this.bundle && Math.hypot(this.bundle.x - p.x, this.bundle.y - p.y) < TOUCH) {
      p.sparks += this.bundle.amount; this.events.push({ type: 'bundle', amount: this.bundle.amount }); this.bundle = null; this.save();
    }
    // the old lamplighter
    const n = w.npcs[0], nc = center(n), nearNpc = Math.hypot(nc.x - p.x, nc.y - p.y) < 14;
    if (nearNpc && !this.atNpc) {
      if (!this.met) { this.met = true; this.say('intro'); this.save(); }
      else if (this.seen.has('letter') && !this.seen.has('letterGiven')) { this.say('letterTwist', LETTER.twist); this.seen.add('letterGiven'); this._gainShard(); this.events.push({ type: 'twist' }); this.save(); }
      else if (trialDone(this, 'catacombs') && !this.seen.has('talkTrial')) { this.seen.add('talkTrial'); this.say('lamplighterTrial'); this.save(); }
      else if (p.abilities.has('dash') && !this.seen.has('talkRoofs')) { this.seen.add('talkRoofs'); this.say('lamplighterRoofs'); this.save(); }
      else if (p.abilities.has('pink') && !this.seen.has('talkPink')) { this.seen.add('talkPink'); this.say('lamplighterPink'); this.save(); }
      else if (p.abilities.has('ghost') && !this.seen.has('talkGhost')) { this.seen.add('talkGhost'); this.say('lamplighterGhost'); this.save(); }
      else if (p.abilities.has('bubble') && !this.seen.has('talkBubble')) { this.seen.add('talkBubble'); this.say('lamplighterBubble'); this.save(); }
      else if (this.ended && !this.seen.has('talkEnd')) { this.seen.add('talkEnd'); this.say('lamplighterEnd'); this.seen.add('letterGiven'); this.save(); }
      else this.openShop('hub');
    }
    this.atNpc = nearNpc;
    // the Star Gate, a trial altar, a merchant's stall nearby: a button offers them
    const near = (c, r) => Math.hypot(c.x - p.x, c.y - p.y) < r;
    this.atPortal = (w.portals.find(pt => near(portalCenter(pt), 22)) || {}).zone || null;
    this.atAltar = this.trial ? null : w.trials.find(a => !trialDone(this, a.id) && near(altarCenter(a), 18)) || null;
    const m = w.merchants.find(m => near(center({ x: m.x, y: m.y + 1 }), 18));
    this.atMerchant = m ? m.id : null;
    if (m && !this.seen.has('met-' + m.id)) { this.seen.add('met-' + m.id); this.say('merchant:' + m.id, MERCHANTS[m.id].hello, MERCHANTS[m.id].who); this.save(); }
    if (this.atAltar && !this.seen.has('altarHint')) { this.seen.add('altarHint'); this.say('altarHint'); }
    // hints, the sealed rooftops door
    const [tx, ty] = tileOf(p.x, p.y);
    const nearT = (t) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => w.get(tx + dx, ty + dy) === t);
    if (!this.seen.has('plank') && !p.abilities.has('dash') && nearT(TILE.PLANK)) { this.seen.add('plank'); this.say('plank'); }
    if (!this.seen.has('water') && p.inWater && !p.abilities.has('bubble')) { this.seen.add('water'); this.say('water'); }
    if (!p.abilities.has('pink')) {
      const nearAny = (t) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (w.get(tx + dx, ty + dy) === t && !this._doorTile(tx + dx, ty + dy)) return true; return false; };
      if (!this.seen.has('thorn') && nearAny(TILE.THORN)) { this.seen.add('thorn'); this.say('thorn'); }
      if (!this.seen.has('web') && nearAny(TILE.WEB)) { this.seen.add('web'); this.say('web'); }
    }
    if (!this.seen.has('windwall') && p.inWind && p.inWind.wall) { this.seen.add('windwall'); this.say('windwall'); }
    if (!this.seen.has('ghostWall') && !p.abilities.has('ghost')) {
      for (let dy = -2; dy <= 2 && !this.seen.has('ghostWall'); dy++) for (let dx = -2; dx <= 2; dx++) if (w.get(tx + dx, ty + dy) === TILE.GHOST) { this.seen.add('ghostWall'); this.say('ghostWall'); break; }
    }
    const r = w.roomAt(tx, ty);
    if (r) {
      if (!this.visited.has(r.id)) { this.visited.add(r.id); this.events.push({ type: 'room', id: r.id }); }
      if (!this.room || this.room.zone !== r.zone) this.events.push({ type: 'zone', zone: r.zone });
      if (r.zone === 'roofs' && !this.seen.has('roofsIntro')) { this.seen.add('roofsIntro'); this.say('roofsIntro'); }
      if (r.zone === 'clock' && !this.seen.has('clockIntro')) { this.seen.add('clockIntro'); this.say('clockIntro'); }
      if (r.zone === 'crystal' && !this.seen.has('crystalIntro')) { this.seen.add('crystalIntro'); this.say('crystalIntro'); }
      if (r.zone === 'lighthouse' && !this.seen.has('lighthouseIntro')) { this.seen.add('lighthouseIntro'); this.say('lighthouseIntro'); }
      if (r.id === 'cr-lake' && !p.abilities.has('bubble') && !this.seen.has('lakeHint')) { this.seen.add('lakeHint'); this.say('lakeHint'); }
      this.room = r;
    }
    if (p.dead) this._die();
    hintTick(this, dt);
  }
}
