// Ворон-Тень: a huge shadow raven over the bell-tower roof. It circles above the arena, then
// (each attack after a visible tell: it hangs in the air, flares its eyes, wings raised)
// dives through the flame, throws a fan of feathers, beats a gust of wind that shoves the flame,
// and in its last phase calls moth swarms and moves faster. Later it also beats out rings of
// feathers (each with a gap), dives three times running, and in its rage (below a fifth of its
// life) calls a tempest: lightning that hunts the flame while it wheels overhead.
import { TILE } from './world.js';

const TS = 8, TELL = 0.75;

export class RavenBoss {
  constructor(arena) {
    this.arena = arena;
    this.kind = 'raven';
    this.maxHp = 120; this.hp = 120; this.r = 11; this.sparks = 30;
    this.alive = true; this.active = false; this.defeated = false;
    this.cx = (arena.x0 + arena.x1 + 1) / 2 * TS;
    this.topY = -(arena.y1 + 1) * TS + 70;      // the height it circles at
    this.botY = -arena.y0 * TS - 20;
    this.x = this.cx; this.y = this.topY; this.hoverY = this.topY;
    this.state = 'wait'; this.timer = 1.6; this.next = null; this.cycle = 0;
    this.t = 0; this.flash = 0; this.shake = 0; this.doors = []; this.face = 1;
    this.vx = 0; this.vy = 0; this.gust = 0; this.gustDir = 1;
    this.onDefeat = null; this.onEvent = null;
  }

  get phase() { return this.hp > this.maxHp * 2 / 3 ? 1 : this.hp > this.maxHp / 3 ? 2 : this.hp > this.maxHp * 0.2 ? 3 : 4; }

  onHit(dmg) {
    if (!this.active && this.hp > 0) this.active = true;
    this.hp = Math.max(0, this.hp - dmg); this.flash = 0.08;
  }

  reset() {
    this.hp = this.maxHp; this.active = false; this._closed = false; this.state = 'wait'; this.timer = 1.6;
    this.x = this.cx; this.y = this.topY; this.vx = this.vy = 0; this.gust = 0; this.tempest = 0; this.diveN = 0;
  }

  _emit(type, name) { if (this.onEvent) this.onEvent(type, name); }

  _inside(p, m = 0) {
    const { x0, y0, x1, y1 } = this.arena;
    return p.x >= x0 * TS + m && p.x <= (x1 + 1) * TS - m && p.y <= -y0 * TS - m && p.y >= -(y1 + 1) * TS + m;
  }

  // thorny brambles grow across the doorways while the fight lasts
  _setDoors(world, close, player = null) {
    if (close) {
      const { x0, y0, x1, y1 } = this.arena, ring = [];
      for (let x = x0 - 1; x <= x1 + 1; x++) ring.push([x, y1 + 1], [x, y0 - 1]);
      for (let y = y0; y <= y1; y++) ring.push([x0 - 1, y], [x1 + 1, y]);
      const touches = (x, y) => player && player.x + 4 > x * TS && player.x - 4 < (x + 1) * TS && player.y + 4 > -(y + 1) * TS && player.y - 4 < -y * TS;
      this.doors = ring.filter(([x, y]) => world.get(x, y) === TILE.AIR && !touches(x, y));
      for (const [x, y] of this.doors) world.set(x, y, TILE.THORN);
    } else {
      for (const [x, y] of this.doors) if (world.get(x, y) === TILE.THORN) world.set(x, y, TILE.AIR);
      this.doors = [];
    }
  }

  _clamp() {
    const { x0, x1, y0, y1 } = this.arena;
    this.x = Math.max(x0 * TS + 18, Math.min((x1 + 1) * TS - 18, this.x));
    this.y = Math.max(-(y1 + 1) * TS + 18, Math.min(-y0 * TS - 18, this.y));
  }

  update(dt, ctx) {
    const { player, world, combat } = ctx;
    this.t += dt; this.flash = Math.max(0, this.flash - dt); this.shake = Math.max(0, this.shake - dt);
    if (this.hp <= 0) {
      if (!this.defeated) {
        this.defeated = true; this.alive = false; this.gust = 0; this.tempest = 0;
        this._setDoors(world, false);
        this._emit('defeat');
        if (this.onDefeat) this.onDefeat();
      }
      return;
    }
    // it keeps above the flame: circling a little higher than wherever the flame is
    const top = -(this.arena.y1 + 1) * TS + 26, bot = -this.arena.y0 * TS - 90;
    this.hoverY = Math.max(top, Math.min(bot, player.y - 78));
    if (!this.active) {
      // hangs in the air above, watching, until the flame comes in
      this.x += (player.x + Math.sin(this.t * 0.5) * 60 - this.x) * Math.min(1, dt);
      this.y += (this.hoverY + Math.sin(this.t * 1.2) * 4 - this.y) * Math.min(1, dt * 2);
      this.face = Math.cos(this.t * 0.5) >= 0 ? 1 : -1;
      if (this._inside(player, 2 * TS)) this.active = true; else return;
    }
    if (!this._closed) { this._closed = true; this._setDoors(world, true, player); this._emit('roar'); }
    const fast = this.phase >= 4 ? 1.6 : this.phase >= 3 ? 1.4 : 1, rage = this.phase >= 4 ? 0.7 : 1;
    if (this.tempest > 0) { // the rage: lightning hunting the flame
      this.tempest -= dt; this.boltT = (this.boltT || 0) - dt;
      if (this.boltT <= 0 && ctx.hazard) { this.boltT = 0.42; const { x0, x1, y0, y1 } = this.arena; ctx.hazard({ kind: 'bolt', x: Math.max(x0 * TS + 8, Math.min((x1 + 1) * TS - 8, player.x + player.vx * 0.35)), y0: -(y1 + 1) * TS, y1: -y0 * TS, w: 10, tell: 0.75 }); }
    }
    // the gust: a steady shove on the flame while it lasts (a dash still cuts through)
    if (this.gust > 0) {
      this.gust -= dt;
      if (!player.dashing) player.vx += this.gustDir * 620 * dt;
    }

    switch (this.state) {
      case 'wait': { // circle over the arena, drifting toward the flame's side
        const a = this.t * 0.9 * fast;
        const tx = player.x + Math.sin(a) * 70, ty = this.hoverY + Math.sin(a * 2) * 26;
        this.vx += ((tx - this.x) * 2.2 - this.vx) * Math.min(1, dt * 2.5); this.vy += ((ty - this.y) * 2.2 - this.vy) * Math.min(1, dt * 2.5);
        this.x += this.vx * dt; this.y += this.vy * dt;
        this.face = this.vx >= 0 ? 1 : -1;
        this.timer -= dt;
        if (this.timer <= 0) {
          const plan = this.phase === 1 ? ['dive', 'feathers', 'dive', 'rings'] : this.phase === 2 ? ['dive', 'storm', 'rings', 'gust', 'feathers', 'triple'] : this.phase === 3 ? ['triple', 'summon', 'storm', 'spiral', 'rings', 'gust', 'dive', 'storm'] : ['tempest', 'triple', 'rings', 'spiral', 'gust', 'triple', 'storm'];
          this.next = plan[this.cycle++ % plan.length];
          this.state = 'tell'; this.timer = Math.max(0.62, TELL * rage); this.shake = Math.max(0.62, TELL * rage);
          this._emit('tell', this.next);
        }
        break;
      }
      case 'tell':
        this.vx *= Math.pow(0.02, dt); this.vy *= Math.pow(0.02, dt);
        this.x += this.vx * dt; this.y += this.vy * dt;
        this.face = player.x >= this.x ? 1 : -1;
        this.timer -= dt;
        if (this.timer <= 0) {
          this._emit('attack', this.next);
          if (this.next === 'triple') { this.next = 'dive'; this.diveN = this.phase >= 4 ? 3 : 2; }
          if (this.next === 'dive') {
            const dx = player.x - this.x, dy = player.y - this.y, d = Math.hypot(dx, dy) || 1;
            const sp = 300 * fast;
            this.vx = dx / d * sp; this.vy = dy / d * sp; this.diveLeft = d + 70;
            this.state = 'dive';
          } else {
            if (this.next === 'feathers') {
              const a = Math.atan2(player.y - this.y, player.x - this.x), n = this.phase === 1 ? 5 : 7;
              for (let k = 0; k < n; k++) {
                const o = (k - (n - 1) / 2) * 0.2;
                combat.spawnHostile(this.x, this.y, Math.cos(a + o) * 125, Math.sin(a + o) * 125, false);
                combat.shots[combat.shots.length - 1].feather = true;
              }
            } else if (this.next === 'storm' && ctx.hazard) { // lightning down ghost columns round the flame
              const n = this.phase === 2 ? 4 : 6, { x0, x1, y0, y1 } = this.arena, top = -(y1 + 1) * TS, bot = -y0 * TS;
              const off = (this.cycle % 2 ? 0.5 : 0) * 30;
              for (let k = 0; k < n; k++) {
                const x = Math.max(x0 * TS + 8, Math.min((x1 + 1) * TS - 8, player.x + (k - (n - 1) / 2) * 30 + off));
                ctx.hazard({ kind: 'bolt', x, y0: top, y1: bot, w: 10, tell: 0.95 + Math.abs(k - (n - 1) / 2) * 0.18 });
              }
            } else if (this.next === 'spiral') { // a wheel of feathers turning outward
              for (let k = 0; k < 16; k++) {
                const a = k / 16 * Math.PI * 2 + this.t;
                combat.spawnHostile(this.x, this.y, Math.cos(a) * 95 - Math.sin(a) * 40, Math.sin(a) * 95 + Math.cos(a) * 40, false);
                combat.shots[combat.shots.length - 1].feather = true;
              }
            } else if (this.next === 'gust') {
              this.gustDir = player.x >= this.x ? 1 : -1; this.gust = 1.6;
            } else if (this.next === 'rings' && ctx.hazard) { // rings of feathers beaten out of its wings
              const g0 = Math.atan2(player.y - this.y, player.x - this.x) + (Math.random() < 0.5 ? 1.2 : -1.2), n = this.phase >= 3 ? 3 : 2;
              for (let k = 0; k < n; k++) ctx.hazard({ kind: 'ring', x: this.x, y: this.y, r0: 10, sp: 95, gap: g0 + k * 1.9, gw: 0.75, life: 3, t: -k * 0.45, col: [255, 110, 220] });
            } else if (this.next === 'tempest') {
              this.tempest = 4.5; this.boltT = 0.4;
            } else if (this.next === 'summon' && ctx.spawn) {
              for (let k = 0; k < 4; k++) ctx.spawn('moth', this.x + (k - 1.5) * 9, this.y + 10 + (k % 2) * 6);
            }
            this.state = 'wait'; this.timer = (this.phase >= 3 ? 1.0 : 1.5) * rage;
          }
        }
        break;
      case 'dive': {
        const step = Math.hypot(this.vx, this.vy) * dt;
        this.x += this.vx * dt; this.y += this.vy * dt; this.diveLeft -= step;
        const { x0, x1, y0, y1 } = this.arena;
        const out = this.x < x0 * TS + 18 || this.x > (x1 + 1) * TS - 18 || this.y > -y0 * TS - 18 || this.y < -(y1 + 1) * TS + 18;
        if (this.diveLeft <= 0 || out) {
          if (out) { this.shake = 0.2; this._emit('slam'); }
          if (this.diveN > 1) { // another dive straight away, after a short tell
            this.diveN--; this.state = 'tell'; this.next = 'dive'; this.timer = 0.62; this.vx *= 0.2; this.vy *= 0.2; this._emit('tell', 'dive');
          } else { this.diveN = 0; this.state = 'climb'; this.timer = 0.5; }
        }
        break;
      }
      case 'climb':
        this.vx *= Math.pow(0.1, dt); this.vy += (-160 - this.vy) * Math.min(1, dt * 3);
        this.x += this.vx * dt; this.y += this.vy * dt;
        if (this.y <= this.hoverY + 10) { this.state = 'wait'; this.timer = (this.phase >= 3 ? 0.9 : 1.3) * rage; }
        break;
    }
    this._clamp();
    if (Math.hypot(player.x - this.x, player.y - this.y) < this.r + 3) player.hurt(1);
  }
}
