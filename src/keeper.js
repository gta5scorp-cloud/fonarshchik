// Хранитель часов: the great clock's mechanism, taken by the Darkness when the keeper Elias asked
// for time to stop. It sits in the hub of the dial and its two hands sweep the whole arena: touching
// a hand hurts, so the flame has to circle with them (or dash through). Every attack has a tell:
//   tick    - the long hand glows, a ghost line shows where it will strike, then it snaps there;
//   chime   - the hub rings (rings of light), then a ring of brass splinters flies out;
//   reverse - the numerals flare, then both hands spin backwards, fast, for a while;
//   stop    - (phase 2+) the clock stops: every shot hangs in the air, a ring of splinters
//             appears round the flame, then time starts again and all of it flies at the flame;
//   summon  - (last phase) little cogs drop out of the mechanism;
//   pendulum- (phase 2+) a ghost pendulum swings a beam of light across the dial, there and back;
//   gears   - (phase 2+) marks on the ceiling, then brass gears fall through them;
//   midnight- (rage, below a fifth) both hands strike at once and the hub tolls rings of brass.
import { TILE } from './world.js';
import { floorBelow } from './hazards.js';

const TS = 8, TELL = 0.85;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class KeeperBoss {
  constructor(arena) {
    this.arena = arena; this.kind = 'keeper';
    this.maxHp = 150; this.hp = 150; this.r = 13; this.sparks = 40;
    this.alive = true; this.active = false; this.defeated = false;
    const cx = Math.floor((arena.x0 + arena.x1) / 2), cy = Math.floor((arena.y0 + arena.y1) / 2);
    this.x = cx * TS + 4; this.y = -(cy + 1) * TS + 4;
    this.t = 0; this.flash = 0; this.shake = 0; this.doors = [];
    this.onDefeat = null; this.onEvent = null;
    this.reset();
  }

  get phase() { return this.hp > this.maxHp * 2 / 3 ? 1 : this.hp > this.maxHp / 3 ? 2 : this.hp > this.maxHp * 0.2 ? 3 : 4; }

  reset() {
    this.hp = this.maxHp; this.active = false; this._closed = false;
    this.state = 'wait'; this.timer = 2; this.next = null; this.cycle = 0; this.rev = 0; this.stopT = 0;
    this.hands = [{ a: -Math.PI / 2, len: 118, w: 3, sp: 0.5 }, { a: 0.6, len: 74, w: 5, sp: -0.3 }];
    this.aim = null;
  }

  onHit(dmg) {
    if (!this.active && this.hp > 0) this.active = true;
    this.hp = Math.max(0, this.hp - dmg); this.flash = 0.08;
  }

  _emit(type, name) { if (this.onEvent) this.onEvent(type, name); }

  _inside(p, m = 0) {
    const { x0, y0, x1, y1 } = this.arena;
    return p.x >= x0 * TS + m && p.x <= (x1 + 1) * TS - m && p.y <= -y0 * TS - m && p.y >= -(y1 + 1) * TS + m;
  }

  // brass bars drop across the doorways while the fight lasts
  _setDoors(world, close, player = null) {
    if (close) {
      const { x0, y0, x1, y1 } = this.arena, ring = [];
      for (let x = x0 - 1; x <= x1 + 1; x++) ring.push([x, y1 + 1], [x, y0 - 1]);
      for (let y = y0; y <= y1; y++) ring.push([x0 - 1, y], [x1 + 1, y]);
      const touches = (x, y) => player && player.x + 4 > x * TS && player.x - 4 < (x + 1) * TS && player.y + 4 > -(y + 1) * TS && player.y - 4 < -y * TS;
      this.doors = ring.filter(([x, y]) => world.get(x, y) === TILE.AIR && !touches(x, y));
      for (const [x, y] of this.doors) world.set(x, y, TILE.BRASS);
    } else {
      for (const [x, y] of this.doors) if (world.get(x, y) === TILE.BRASS) world.set(x, y, TILE.AIR);
      this.doors = [];
    }
  }

  // the hand segment (from the hub's rim to the tip) closest to point p: distance in px
  handDist(h, p) {
    const ux = Math.cos(h.a), uy = Math.sin(h.a), dx = p.x - this.x, dy = p.y - this.y;
    const s = Math.max(10, Math.min(h.len, dx * ux + dy * uy));
    return Math.hypot(dx - ux * s, dy - uy * s);
  }

  update(dt, ctx) {
    const { player, world, combat } = ctx;
    this.t += dt; this.flash = Math.max(0, this.flash - dt); this.shake = Math.max(0, this.shake - dt);
    if (this.hp <= 0) {
      if (!this.defeated) {
        this.defeated = true; this.alive = false; this.stopT = 0;
        combat.shots.splice(0, combat.shots.length, ...combat.shots.filter(q => !q.frozen));
        this._setDoors(world, false);
        this._emit('defeat');
        if (this.onDefeat) this.onDefeat();
      }
      return;
    }
    const fast = this.phase >= 4 ? 1.75 : this.phase >= 3 ? 1.5 : this.phase === 2 ? 1.25 : 1, rage = this.phase >= 4 ? 0.7 : 1;
    { const dx = player.x - this.x, dy = player.y - this.y, d = Math.hypot(dx, dy) || 1; this.look = { x: Math.round(dx / d * 2), y: Math.round(dy / d * 2) }; }
    if (!this.active) {
      for (const h of this.hands) h.a += h.sp * 0.25 * dt; // ticking over quietly
      if (this._inside(player, 3 * TS)) this.active = true; else return;
    }
    if (!this._closed) { this._closed = true; this._setDoors(world, true, player); this._emit('roar'); }

    // the hands turn all the time; backwards and fast while reversing
    this.rev = Math.max(0, this.rev - dt);
    // the stopped clock: everything holds, then lets go at the flame
    if (this.stopT > 0) {
      this.stopT -= dt;
      if (this.stopT <= 0) {
        for (const s of combat.shots) if (s.frozen) {
          const dx = player.x - s.x, dy = player.y - s.y, d = Math.hypot(dx, dy) || 1;
          s.frozen = false; s.vx = dx / d * 118; s.vy = dy / d * 118; s.t = 0;
        }
        this._emit('attack', 'unfreeze');
      }
    }
    const mul = this.stopT > 0 ? 0 : this.rev > 0 ? -3.4 : fast;
    for (const h of this.hands) if (!h.strike) h.a = wrap(h.a + h.sp * mul * dt);

    switch (this.state) {
      case 'wait':
        this.timer -= dt;
        if (this.timer <= 0 && this.rev <= 0 && this.stopT <= 0) {
          const plan = this.phase === 1 ? ['tick', 'chime', 'tick', 'gears'] : this.phase === 2 ? ['tick', 'pendulum', 'stop', 'reverse', 'gears', 'tick', 'chime'] : this.phase === 3 ? ['tick', 'summon', 'pendulum', 'chime', 'stop', 'gears', 'reverse', 'tick'] : ['midnight', 'pendulum', 'gears', 'stop', 'midnight', 'reverse', 'chime'];
          this.next = plan[this.cycle++ % plan.length];
          this.state = 'tell'; this.timer = Math.max(0.62, TELL * rage); this.shake = TELL * 0.6;
          if (this.next === 'tick' || this.next === 'midnight') this.aim = Math.atan2(player.y - this.y, player.x - this.x);
          this._emit('tell', this.next);
        }
        break;
      case 'tell':
        this.timer -= dt;
        if (this.timer <= 0) {
          this._emit('attack', this.next);
          if (this.next === 'tick') {
            const h = this.hands[0];
            h.strike = { from: h.a, to: h.a + wrap(this.aim - h.a), t: 0 };
          } else if (this.next === 'chime') {
            const n = this.phase === 1 ? 12 : 16, off = this.cycle * 0.37;
            for (let k = 0; k < n; k++) {
              const a = off + k / n * Math.PI * 2;
              combat.spawnHostile(this.x + Math.cos(a) * 14, this.y + Math.sin(a) * 14, Math.cos(a) * 85, Math.sin(a) * 85, false);
              combat.shots[combat.shots.length - 1].cog = true;
            }
          } else if (this.next === 'stop') {
            for (const s of combat.shots) if (s.hostile) s.frozen = true;
            const n = this.phase === 2 ? 10 : 12, R = 54, off = this.cycle * 0.5;
            for (let k = 0; k < n; k++) {
              const a = off + k / n * Math.PI * 2;
              combat.spawnHostile(player.x + Math.cos(a) * R, player.y + Math.sin(a) * R, 0, 0, false);
              const s = combat.shots[combat.shots.length - 1]; s.cog = true; s.frozen = true;
            }
            this.stopT = 1.4;
          } else if (this.next === 'reverse') {
            this.rev = 2.2;
          } else if (this.next === 'midnight') { // both hands at once: the long one at the flame, the short one across its path
            this.hands[0].strike = { from: this.hands[0].a, to: this.hands[0].a + wrap(this.aim - this.hands[0].a), t: 0 };
            const a2 = this.aim + (Math.random() < 0.5 ? 0.55 : -0.55);
            this.hands[1].strike = { from: this.hands[1].a, to: this.hands[1].a + wrap(a2 - this.hands[1].a), t: -0.25 };
            if (ctx.hazard) for (let k = 0; k < 2; k++) ctx.hazard({ kind: 'ring', x: this.x, y: this.y, r0: 16, sp: 80, gap: this.aim + Math.PI + k * 1.6, gw: 0.9, life: 2.6, t: -0.3 - k * 0.5, col: [255, 210, 110] });
          } else if (this.next === 'pendulum' && ctx.hazard) { // a ghost pendulum from the top of the dial, there and back
            const { x0, x1, y1, y0 } = this.arena, px = (x0 + x1 + 1) / 2 * TS, py = -(y1 + 1) * TS + 6, L = (y1 - y0) * TS - 10;
            const sw = this.phase >= 3 ? 1.15 : 1.0, side = player.x < px ? 1 : -1;
            ctx.hazard({ kind: 'sweep', x: px, y: py, a0: Math.PI / 2 + side * sw, a1: Math.PI / 2 - side * sw, len: L, tell: 0.7, dur: 1.3 / fast, w: 6, col: [255, 200, 110] });
            ctx.hazard({ kind: 'sweep', x: px, y: py, a0: Math.PI / 2 - side * sw, a1: Math.PI / 2 + side * sw, len: L, tell: 0.7 + 1.3 / fast + 0.35, dur: 1.3 / fast, w: 6, col: [255, 200, 110] });
          } else if (this.next === 'gears' && ctx.hazard) { // gears falling through marks on the ceiling
            const top = -(this.arena.y1 + 1) * TS + 2, n = this.phase >= 3 ? 7 : 5, { x0, x1 } = this.arena;
            for (let k = 0; k < n; k++) {
              const x = Math.max(x0 * TS + 10, Math.min((x1 + 1) * TS - 10, player.x + (k - (n - 1) / 2) * 26 + (this.cycle % 2 ? 13 : 0)));
              ctx.hazard({ kind: 'drop', x, top, floor: floorBelow(world, x, top + 8), tell: 0.75 + (k % 2) * 0.35, look: 'cog', col: [255, 210, 120] });
            }
          } else if (this.next === 'summon' && ctx.spawn) {
            for (let k = 0; k < 2; k++) ctx.spawn('cog', this.x + (k ? 20 : -20), this.y + 18);
          }
          this.state = 'wait'; this.timer = (this.phase >= 3 ? 1.1 : 1.6) * rage;
          if (this.next === 'tick' || this.next === 'midnight') this.aim = null;
        }
        break;
    }
    // a strike: the long hand snaps to where the ghost line pointed
    for (const h of this.hands) if (h.strike) {
      const s = h.strike; s.t += dt / 0.2;
      const k = Math.max(0, Math.min(1, s.t));
      h.a = wrap(s.from + (s.to - s.from) * k * k);
      if (s.t >= 1) { if (!s.done) { s.done = true; this.shake = 0.25; this._emit('slam'); } if (s.t >= 1.6) h.strike = null; }
    }
    // contact: the hub and the hands
    {
      if (Math.hypot(player.x - this.x, player.y - this.y) < this.r + 3) player.hurt(1);
      else for (const h of this.hands) if (this.handDist(h, player) < h.w / 2 + 3) { player.hurt(1); break; }
    }
  }
}
