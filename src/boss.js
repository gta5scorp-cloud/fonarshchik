// Паучиха-Тень: hangs from the arena ceiling on a thread. Phase 1 slams down on the flame,
// phase 2 adds 3-way web shots, phase 3 summons flyers and moves faster. Every attack has a tell.
import { TILE } from './world.js';

const TS = 8, TELL = 0.7;

export class SpiderBoss {
  constructor(arena) {
    this.arena = arena; this.kind = 'spider';
    this.maxHp = 60; this.hp = 60; this.r = 12; this.sparks = 20;
    this.alive = true; this.active = false; this.defeated = false;
    this.x = (arena.x0 + arena.x1 + 1) / 2 * TS;
    this.hangY = -(arena.y1 + 1) * TS + 22;
    this.floorY = -arena.y0 * TS - 14;
    this.y = this.hangY;
    this.state = 'wait'; this.timer = 1.5; this.next = null; this.cycle = 0;
    this.t = 0; this.flash = 0; this.shake = 0; this.doors = [];
    this.onDefeat = null; this.onEvent = null;
  }

  get phase() { return this.hp > 40 ? 1 : this.hp > 20 ? 2 : 3; }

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
          const plan = this.phase === 1 ? ['slam'] : this.phase === 2 ? ['slam', 'web'] : ['slam', 'web', 'summon'];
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
          else {
            if (this.next === 'web') {
              const dx = player.x - this.x, dy = player.y - this.y, a = Math.atan2(dy, dx);
              for (const k of [-0.32, 0, 0.32]) combat.spawnHostile(this.x, this.y + 6, Math.cos(a + k) * 115, Math.sin(a + k) * 115, false);
            } else if (this.next === 'summon' && ctx.spawn) { ctx.spawn('flyer', this.x - 18, this.y + 8); ctx.spawn('flyer', this.x + 18, this.y + 8); }
            this.state = 'wait'; this.timer = (this.phase === 3 ? 0.9 : 1.3);
          }
        }
        break;
      case 'down':
        this.y = Math.min(this.slamTo, this.y + 280 * dt);
        if (this.y >= this.slamTo) { this.state = 'bottom'; this.timer = 0.45; this.shake = 0.2; this._emit('slam'); }
        break;
      case 'bottom':
        this.timer -= dt;
        if (this.timer <= 0) this.state = 'up';
        break;
      case 'up':
        this.y -= 80 * fast * dt;
        if (this.y <= this.hangY) { this.y = this.hangY; this.state = 'wait'; this.timer = this.phase === 3 ? 0.8 : 1.2; }
        break;
    }
    this.x = Math.max(minX, Math.min(maxX, this.x));
    if (Math.hypot(player.x - this.x, player.y - this.y) < this.r + 2 && !player.dashing) player.hurt(1);
  }
}
