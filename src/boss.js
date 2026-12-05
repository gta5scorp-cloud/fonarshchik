// Паучиха-Тень: hangs from the arena ceiling on a thread. Every attack has a tell:
//   slam    - it drops on the flame (in the last phase the slam sends waves along the floor);
//   snare   - it spits sticky globs that land as web on the floor (the flame crawls in it);
//   web     - (phase 2+) a fan of three web shots;
//   eggs    - (phase 2+) egg sacs fall and hatch crawlers unless burnt in time;
//   swing   - (phase 3) it swings on its thread across the whole lair;
//   summon  - (phase 3) two flyers.
import { TILE } from './world.js';

const TS = 8, TELL = 0.7;

export class SpiderBoss {
  constructor(arena) {
    this.arena = arena; this.kind = 'spider';
    this.maxHp = 70; this.hp = 70; this.r = 12; this.sparks = 20;
    this.alive = true; this.active = false; this.defeated = false;
    this.x = (arena.x0 + arena.x1 + 1) / 2 * TS;
    this.hangY = -(arena.y1 + 1) * TS + 22;
    this.floorY = -arena.y0 * TS - 14;
    this.y = this.hangY;
    this.state = 'wait'; this.timer = 1.5; this.next = null; this.cycle = 0;
    this.t = 0; this.flash = 0; this.shake = 0; this.doors = [];
    this.onDefeat = null; this.onEvent = null;
  }

  get phase() { return this.hp > this.maxHp * 2 / 3 ? 1 : this.hp > this.maxHp / 3 ? 2 : 3; }

  onHit(dmg) {
    if (!this.active && this.hp > 0) this.active = true;
    this.hp = Math.max(0, this.hp - dmg); this.flash = 0.08;
  }

  reset() { this.hp = this.maxHp; this.active = false; this._closed = false; this.state = 'wait'; this.timer = 1.5; this.y = this.hangY; }

  _emit(type, name) { if (this.onEvent) this.onEvent(type, name); }

  // the fight starts only once the flame is well inside, clear of the doorways
  _inside(p, m = 0) {
    const { x0, y0, x1, y1 } = this.arena;
    return p.x >= x0 * TS + m && p.x <= (x1 + 1) * TS - m && p.y <= -y0 * TS - m && p.y >= -(y1 + 1) * TS + m;
  }

  _setDoors(world, close, player = null) {
    if (close) {
      const { x0, y0, x1, y1 } = this.arena, ring = [];
      for (let x = x0 - 1; x <= x1 + 1; x++) ring.push([x, y1 + 1], [x, y0 - 1]);
      for (let y = y0; y <= y1; y++) ring.push([x0 - 1, y], [x1 + 1, y]);
      // never close a tile onto the flame itself
      const touches = (x, y) => player && player.x + 4 > x * TS && player.x - 4 < (x + 1) * TS && player.y + 4 > -(y + 1) * TS && player.y - 4 < -y * TS;
      this.doors = ring.filter(([x, y]) => world.get(x, y) === TILE.AIR && !touches(x, y));
      for (const [x, y] of this.doors) world.set(x, y, TILE.BONE);
    } else {
      for (const [x, y] of this.doors) world.set(x, y, TILE.AIR);
      this.doors = [];
    }
  }

  update(dt, ctx) {
    const { player, world, combat } = ctx;
    this.t += dt; this.flash = Math.max(0, this.flash - dt); this.shake = Math.max(0, this.shake - dt);
    if (this.hp <= 0) {
      if (!this.defeated) {
        this.defeated = true; this.alive = false;
        this._setDoors(world, false);
        this._emit('defeat');
        if (this.onDefeat) this.onDefeat();
      }
      return;
    }
    if (!this.active) {
      if (this._inside(player, 2 * TS)) this.active = true; else return;
    }
    if (this.doors.length === 0 && this.active && !this._closed) { this._closed = true; this._setDoors(world, true, player); this._emit('roar'); }
    const fast = this.phase === 3 ? 1.6 : 1;
    const { x0, x1 } = this.arena, minX = x0 * TS + 16, maxX = (x1 + 1) * TS - 16;

    switch (this.state) {
      case 'wait': {
        this.x += Math.sign(player.x - this.x) * Math.min(Math.abs(player.x - this.x), 32 * fast * dt);
        this.y += (this.hangY - this.y) * Math.min(1, dt * 3);
        this.timer -= dt;
        if (this.timer <= 0) {
          const plan = this.phase === 1 ? ['slam', 'snare', 'slam'] : this.phase === 2 ? ['slam', 'web', 'eggs', 'slam', 'snare'] : ['swing', 'slam', 'web', 'eggs', 'summon', 'slam', 'snare'];
          this.next = plan[this.cycle++ % plan.length];
          this.state = 'tell'; this.timer = TELL; this.shake = TELL;
          this._emit('tell', this.next);
        }
        break;
      }
      case 'tell':
        this.timer -= dt;
        if (this.next === 'slam') this.x += Math.sign(player.x - this.x) * Math.min(Math.abs(player.x - this.x), 40 * fast * dt);
        if (this.timer <= 0) {
          this._emit('attack', this.next);
          if (this.next === 'slam') { this.state = 'down'; this.slamTo = Math.min(this.floorY, Math.max(player.y, this.hangY + 20)); }
          else if (this.next === 'swing') { this.state = 'swing'; this.sw = 0; this.swDir = player.x > this.x ? 1 : -1; }
          else {
            if (this.next === 'web') {
              const dx = player.x - this.x, dy = player.y - this.y, a = Math.atan2(dy, dx);
              for (const k of [-0.32, 0, 0.32]) combat.spawnHostile(this.x, this.y + 6, Math.cos(a + k) * 115, Math.sin(a + k) * 115, false);
            } else if (this.next === 'snare') { // globs that land as web on the floor
              const fy = -this.arena.y0 * TS;
              for (const k of [-1, 0, 1]) {
                const tx = player.x + k * 30, T = 0.8, vx = (tx - this.x) / T, vy = (fy - 4 - (this.y + 6)) / T - 0.5 * 160 * T;
                combat.spawnHostile(this.x, this.y + 6, vx, vy, true);
                const s = combat.shots[combat.shots.length - 1]; s.webby = true;
                s.onLand = (q) => ctx.hazard && ctx.hazard({ kind: 'web', x: q.x, y: fy, w: 26, life: 7 });
              }
            } else if (this.next === 'eggs' && ctx.spawn) {
              for (const o of [-34, 34]) ctx.spawn('egg', Math.max(minX, Math.min(maxX, this.x + o)), this.y + 10);
            } else if (this.next === 'summon' && ctx.spawn) { ctx.spawn('flyer', this.x - 18, this.y + 8); ctx.spawn('flyer', this.x + 18, this.y + 8); }
            this.state = 'wait'; this.timer = (this.phase === 3 ? 0.9 : 1.3);
          }
        }
        break;
      case 'down':
        this.y = Math.min(this.slamTo, this.y + 280 * dt);
        if (this.y >= this.slamTo) {
          this.state = 'bottom'; this.timer = 0.45; this.shake = 0.2; this._emit('slam');
          if (this.phase === 3 && this.y >= this.floorY - 2 && ctx.hazard) for (const dir of [-1, 1]) ctx.hazard({ kind: 'shock', x: this.x + dir * 10, y: -this.arena.y0 * TS, dir, life: 1.1 });
        }
        break;
      case 'bottom':
        this.timer -= dt;
        if (this.timer <= 0) this.state = 'up';
        break;
      case 'swing': { // a pendulum on its thread from the middle of the ceiling, three passes
        this.sw += dt;
        const cx = (minX + maxX) / 2, L = Math.min(maxX - cx, this.floorY - this.hangY + 10), a = Math.sin(this.sw * 2.4) * 1.05 * this.swDir;
        this.x = cx + Math.sin(a) * L; this.y = this.hangY - 10 + Math.cos(a) * (L * 0.55);
        this.thread = { x: cx, y: this.hangY - 20 };
        if (this.sw > 3.9) { this.state = 'up'; this.thread = null; }
        break;
      }
      case 'up':
        this.y -= 80 * fast * dt;
        if (this.y <= this.hangY) { this.y = this.hangY; this.state = 'wait'; this.timer = this.phase === 3 ? 0.8 : 1.2; }
        break;
    }
    this.x = Math.max(minX, Math.min(maxX, this.x));
    if (Math.hypot(player.x - this.x, player.y - this.y) < this.r + 2) player.hurt(1);
  }
}
