// Кристальный змей: a long serpent of living crystal that swims through the air of its cavern.
// Its body follows its head like a chain; touching any of it hurts, only the head can be hurt.
// Every attack has a tell (the head stops and glows):
//   lunge  - a line shows its aim, then it shoots forward at great speed;
//   spikes - glowing marks appear on the ceiling above the flame, then crystals fall there;
//   ring   - its whole body flares, then every segment throws a splinter outward;
//   burrow - (phase 2+) it dives into the crystal wall; cracks show where it will burst out,
//            then it shoots out of them at the flame;
//   summon - (last phase) two prisms break off its tail;
//   breath - (phase 2+) it rears and breathes a beam of crystal light that sweeps across the cave;
//   pillars- (phase 2+) the floor cracks under the flame and crystal columns erupt, one by one;
//   frenzy - (rage, below a fifth) three lunges in a row, each ending in a ring of splinters.
import { TILE } from './world.js';
import { floorBelow } from './hazards.js';

const TS = 8, TELL = 0.8, N = 15, GAP = 10;

export class SerpentBoss {
  constructor(arena) {
    this.arena = arena; this.kind = 'serpent';
    this.maxHp = 180; this.hp = 180; this.r = 10; this.sparks = 50;
    this.alive = true; this.active = false; this.defeated = false;
    this.cx = (arena.x0 + arena.x1 + 1) / 2 * TS; this.cy = -((arena.y0 + arena.y1 + 1) / 2) * TS;
    this.t = 0; this.flash = 0; this.shake = 0; this.doors = [];
    this.onDefeat = null; this.onEvent = null;
    this.reset();
  }

  get phase() { return this.hp > this.maxHp * 0.6 ? 1 : this.hp > this.maxHp * 0.3 ? 2 : this.hp > this.maxHp * 0.15 ? 3 : 4; }

  reset() {
    this.hp = this.maxHp; this.active = false; this._closed = false;
    this.x = this.cx; this.y = this.cy; this.a = 0; this.speed = 60;
    this.segs = Array.from({ length: N }, (_, k) => ({ x: this.cx - k * GAP, y: this.cy }));
    this.state = 'wait'; this.timer = 2; this.next = null; this.cycle = 0; this.lungeN = 0; this.marks = []; this.aim = null; this.hidden = false; this.crack = null;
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

  // crystal bars grow across the doorways while the fight lasts
  _setDoors(world, close, player = null) {
    if (close) {
      const { x0, y0, x1, y1 } = this.arena, ring = [];
      for (let x = x0 - 1; x <= x1 + 1; x++) ring.push([x, y1 + 1], [x, y0 - 1]);
      for (let y = y0; y <= y1; y++) ring.push([x0 - 1, y], [x1 + 1, y]);
      const touches = (x, y) => player && player.x + 4 > x * TS && player.x - 4 < (x + 1) * TS && player.y + 4 > -(y + 1) * TS && player.y - 4 < -y * TS;
      this.doors = ring.filter(([x, y]) => world.get(x, y) === TILE.AIR && !touches(x, y));
      for (const [x, y] of this.doors) world.set(x, y, TILE.CRYSTAL);
    } else {
      for (const [x, y] of this.doors) if (world.get(x, y) === TILE.CRYSTAL) world.set(x, y, TILE.AIR);
      this.doors = [];
    }
  }

  _steer(tx, ty, sp, turn, dt) {
    const want = Math.atan2(ty - this.y, tx - this.x);
    let d = Math.atan2(Math.sin(want - this.a), Math.cos(want - this.a));
    this.a += Math.max(-turn * dt, Math.min(turn * dt, d));
    this.speed += (sp - this.speed) * Math.min(1, dt * 3);
    this.x += Math.cos(this.a) * this.speed * dt; this.y += Math.sin(this.a) * this.speed * dt;
  }

  _clamp() {
    const { x0, x1, y0, y1 } = this.arena, m = 20;
    const L = x0 * TS + m, R = (x1 + 1) * TS - m, T = -(y1 + 1) * TS + m, B = -y0 * TS - m;
    if (this.x < L || this.x > R) { this.a = Math.PI - this.a; this.x = Math.max(L, Math.min(R, this.x)); if (this.state === 'lunge') this._endLunge(); }
    if (this.y < T || this.y > B) { this.a = -this.a; this.y = Math.max(T, Math.min(B, this.y)); if (this.state === 'lunge') this._endLunge(); }
  }
  _endLunge() {
    this.shake = 0.3; this._emit('slam');
    if (this.lungeN > 1) { this.lungeN--; this._ringOut(); this.state = 'tell'; this.next = 'lunge'; this.timer = 0.62; this._emit('tell', 'lunge'); return; } // the frenzy: again
    this.lungeN = 0; this.state = 'wait'; this.timer = (this.phase >= 3 ? 1 : 1.5) * (this.phase >= 4 ? 0.7 : 1);
  }
  _ringOut() { if (this.ctx && this.ctx.hazard) this.ctx.hazard({ kind: 'ring', x: this.x, y: this.y, r0: 8, sp: 100, gap: Math.atan2(this.ctx.player.y - this.y, this.ctx.player.x - this.x) + Math.PI * (0.6 + Math.random() * 0.8), gw: 0.9, life: 2.4, col: [140, 230, 255] }); }

  update(dt, ctx) {
    const { player, world, combat } = ctx;
    this.t += dt; this.flash = Math.max(0, this.flash - dt); this.shake = Math.max(0, this.shake - dt);
    if (this.hp <= 0) {
      if (!this.defeated) { this.defeated = true; this.alive = false; this._setDoors(world, false); this._emit('defeat'); if (this.onDefeat) this.onDefeat(); }
      return;
    }
    const fast = this.phase >= 4 ? 1.55 : this.phase >= 3 ? 1.35 : this.phase === 2 ? 1.15 : 1, rage = this.phase >= 4 ? 0.7 : 1;
    this.ctx = ctx;
    if (!this.active) {
      // coils slowly round the middle of the cavern
      this._steer(this.cx + Math.cos(this.t * 0.6) * 90, this.cy + Math.sin(this.t * 0.9) * 40, 50, 2, dt);
      if (this._inside(player, 3 * TS)) this.active = true;
    } else {
      if (!this._closed) { this._closed = true; this._setDoors(world, true, player); this._emit('roar'); }
      switch (this.state) {
        case 'wait': { // swim round the flame at a distance
          const o = this.t * 0.9 * fast;
          this._steer(player.x + Math.cos(o) * 80, player.y + Math.sin(o * 1.3) * 60, 95 * fast, 3.2, dt);
          this.timer -= dt;
          if (this.timer <= 0) {
            const plan = this.phase === 1 ? ['lunge', 'spikes', 'lunge', 'ring'] : this.phase === 2 ? ['lunge', 'breath', 'burrow', 'pillars', 'ring', 'spikes', 'lunge'] : this.phase === 3 ? ['burrow', 'breath', 'summon', 'pillars', 'spikes', 'ring', 'burrow', 'lunge'] : ['frenzy', 'breath', 'pillars', 'burrow', 'frenzy', 'spikes', 'ring'];
            this.next = plan[this.cycle++ % plan.length];
            this.state = 'tell'; this.timer = Math.max(0.62, TELL * rage); this.shake = TELL * 0.5;
            if (this.next === 'frenzy') { this.next = 'lunge'; this.lungeN = 3; }
            if (this.next === 'spikes') {
              const top = -(this.arena.y1 + 1) * TS + 8, n = this.phase === 1 ? 4 : 6;
              this.marks = Array.from({ length: n }, (_, k) => ({ x: player.x + (k - (n - 1) / 2) * 26 + (this.cycle % 2 ? 13 : 0), y: top }));
            }
            this._emit('tell', this.next);
          }
          break;
        }
        case 'tell':
          this.speed *= Math.pow(0.05, dt);
          this.x += Math.cos(this.a) * this.speed * dt; this.y += Math.sin(this.a) * this.speed * dt;
          if (this.next === 'lunge' || this.next === 'breath') { this.aim = Math.atan2(player.y - this.y, player.x - this.x); this.a += Math.atan2(Math.sin(this.aim - this.a), Math.cos(this.aim - this.a)) * Math.min(1, dt * 8); }
          this.timer -= dt;
          if (this.timer <= 0) {
            this._emit('attack', this.next);
            if (this.next === 'lunge') { this.a = this.aim; this.speed = 330 * fast; this.state = 'lunge'; this.timer = 0.7; break; }
            if (this.next === 'spikes') { for (const m of this.marks) { combat.spawnHostile(m.x, m.y, 0, 60, true); combat.shots[combat.shots.length - 1].crystal = true; } this.marks = []; }
            if (this.next === 'ring') for (let k = 1; k < N; k += 2) {
              const s = this.segs[k], p = this.segs[k - 1], dx = p.x - s.x, dy = p.y - s.y, d = Math.hypot(dx, dy) || 1;
              for (const side of [-1, 1]) { combat.spawnHostile(s.x, s.y, -dy / d * side * 90, dx / d * side * 90, false); combat.shots[combat.shots.length - 1].crystal = true; }
            }
            if (this.next === 'burrow') { // into the wall on its side; out of the wall across the cave
              const { x0, x1 } = this.arena, L = x0 * TS + 22, R = (x1 + 1) * TS - 22, T = -(this.arena.y1 + 1) * TS + 24, B = -this.arena.y0 * TS - 24;
              const side = player.x < this.cx ? 1 : -1;
              this.crack = { x: side > 0 ? R : L, y: Math.max(T, Math.min(B, player.y)), side };
              this.hidden = true; this.state = 'under'; this.timer = 1.25; this._emit('attack', 'burrow');
              break;
            }
            if (this.next === 'breath' && ctx.hazard) { // rear and breathe a sweeping beam of crystal light
              const side = Math.random() < 0.5 ? 1 : -1;
              ctx.hazard({ kind: 'sweep', x: this.x, y: this.y, a0: this.aim - side * 0.85, a1: this.aim + side * 0.85, len: 240, tell: 0.45, dur: 1.1 / fast, w: 6, col: [140, 230, 255] });
              this.state = 'breath'; this.timer = 0.45 + 1.1 / fast; this.speed = 0; break;
            }
            if (this.next === 'pillars' && ctx.hazard) { // crystal columns erupting along the floor under the flame
              const n = this.phase >= 3 ? 6 : 5, dir = Math.random() < 0.5 ? 1 : -1, { x0, x1 } = this.arena;
              for (let k = 0; k < n; k++) {
                const x = Math.max(x0 * TS + 8, Math.min((x1 + 1) * TS - 8, player.x + dir * (k - 1) * 20));
                ctx.hazard({ kind: 'pillar', x, y: floorBelow(world, x, player.y), w: 9, h: 76, tell: 0.6 + k * 0.17, col: [140, 230, 255] });
              }
            }
            if (this.next === 'summon' && ctx.spawn) { const tl = this.segs[N - 1]; for (const o of [-10, 10]) ctx.spawn('prism', tl.x + o, tl.y); }
            this.state = 'wait'; this.timer = (this.phase >= 3 ? 1.1 : 1.6) * rage;
          }
          break;
        case 'breath': // holds still, head toward the flame, while the beam sweeps
          this.timer -= dt; this.speed = 0;
          if (this.timer <= 0) { this.state = 'wait'; this.timer = (this.phase >= 3 ? 1 : 1.4) * rage; }
          break;
        case 'under': // gone into the crystal; the crack where it comes out grows
          this.timer -= dt;
          if (this.timer <= 0) {
            const c = this.crack; this.x = c.x; this.y = c.y; this.a = Math.atan2(player.y - c.y, player.x - c.x);
            this.speed = 360 * fast; for (const s of this.segs) { s.x = c.x - c.side * 2; s.y = c.y; }
            this.hidden = false; this.crack = null; this.state = 'lunge'; this.timer = 0.85; this.shake = 0.4;
            this._emit('attack', 'emerge');
          }
          break;
        case 'lunge':
          this.x += Math.cos(this.a) * this.speed * dt; this.y += Math.sin(this.a) * this.speed * dt;
          this.timer -= dt;
          if (this.timer <= 0) { if (this.lungeN > 1) this._endLunge(); else { this.lungeN = 0; this.state = 'wait'; this.timer = (this.phase >= 3 ? 1 : 1.5) * rage; } }
          break;
      }
    }
    if (!this.hidden) this._clamp();
    // the body follows the head like a chain
    this.segs[0].x = this.x; this.segs[0].y = this.y;
    for (let k = 1; k < N; k++) {
      const s = this.segs[k], p = this.segs[k - 1], dx = s.x - p.x, dy = s.y - p.y, d = Math.hypot(dx, dy) || 1;
      if (d > GAP) { s.x = p.x + dx / d * GAP; s.y = p.y + dy / d * GAP; }
    }
    if (this.active && !this.hidden) {
      if (Math.hypot(player.x - this.x, player.y - this.y) < this.r + 3) player.hurt(1);
      else for (let k = 1; k < N; k++) { const s = this.segs[k]; if (Math.hypot(player.x - s.x, player.y - s.y) < 8 - k * 0.3 + 3) { player.hurt(1); break; } }
    }
  }
}
