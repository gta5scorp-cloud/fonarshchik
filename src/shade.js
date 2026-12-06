// Тень смотрителя: Elias's grief, grown into a shadow as tall as the lantern house. It hovers by the
// dead lens at the top of the Lighthouse; only its heart (a cold ember in its chest) can be hurt.
// Every attack has a tell:
//   beam   - its hands lift and a ghost line shows; then a beam of black light sweeps across the sky;
//   tears  - pale marks hang in the air above the flame; then black tears fall through them;
//   grasp  - rings of shadow open on the gallery floor; then hands of darkness reach up from them;
//   summon - (phase 2+) two shadows tear off its cloak;
//   mirror - (phase 2+) dark copies of the flame follow its own path a moment behind;
//   eclipse- (last phase) everything dims but the flame and the lens, the beam turns twice;
//   rings  - (phase 2+) rings of darkness roll out from it, each with a gap of light;
//   pyre   - (phase 2+) black fire erupts from the gallery floor in a running line;
//   despair- (rage, below a fifth) two beams cross the sky from either side while echoes hunt.
import { TILE, isSolid } from './world.js';

const TS = 8, TELL = 0.9, BEAM_LEN = 300, BEAM_W = 7;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class ShadeBoss {
  constructor(arena) {
    this.arena = arena; this.kind = 'shade';
    this.maxHp = 205; this.hp = 205; this.r = 11; this.sparks = 0;
    this.alive = true; this.active = false; this.defeated = false;
    this.cx = (arena.x0 + arena.x1 + 1) / 2 * TS;
    this.t = 0; this.flash = 0; this.shake = 0; this.doors = []; this.dark = 0;
    this.onDefeat = null; this.onEvent = null;
    this.reset();
  }

  get phase() { return this.hp > this.maxHp * 2 / 3 ? 1 : this.hp > this.maxHp / 3 ? 2 : this.hp > this.maxHp * 0.2 ? 3 : 4; }
  // the gallery floor (world px y), set by the game from the room layout
  set floorY(v) { this._floor = v; this.home = { x: this.cx, y: v - 124 }; if (!this.active) { this.x = this.home.x; this.y = this.home.y; } }
  get floorY() { return this._floor; }

  reset() {
    this.hp = this.maxHp; this.active = false; this._closed = false;
    if (this.home) { this.x = this.home.x; this.y = this.home.y; } else { this.x = this.cx; this.y = -(this.arena.y0 + 40) * TS; }
    this.state = 'wait'; this.timer = 2.2; this.next = null; this.cycle = 0;
    this.beam = null; this.aim = null; this.marks = []; this.hands = []; this.dark = 0; this.eclipse = 0;
    this.goal = null;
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

  // the stair door closes with black glass; the sky stays open but the shadow's cold walls keep the flame in
  _setDoors(world, close, player = null) {
    if (close) {
      const { x0, y0, x1, y1 } = this.arena, ring = [];
      for (let x = x0 - 1; x <= x1 + 1; x++) ring.push([x, y1 + 1], [x, y0 - 1]);
      for (let y = y0; y <= y1; y++) ring.push([x0 - 1, y], [x1 + 1, y]);
      const touches = (x, y) => player && player.x + 4 > x * TS && player.x - 4 < (x + 1) * TS && player.y + 4 > -(y + 1) * TS && player.y - 4 < -y * TS;
      this.doors = ring.filter(([x, y]) => world.get(x, y) === TILE.AIR && !touches(x, y));
      for (const [x, y] of this.doors) world.set(x, y, TILE.VOID);
    } else {
      for (const [x, y] of this.doors) if (world.get(x, y) === TILE.VOID) world.set(x, y, TILE.AIR);
      this.doors = [];
    }
  }

  // distance from p to the beam (from the shade out to BEAM_LEN)
  beamDist(p) {
    if (!this.beam) return Infinity;
    const ux = Math.cos(this.beam.a), uy = Math.sin(this.beam.a), dx = p.x - this.x, dy = p.y - this.y;
    const s = Math.max(14, Math.min(this.beam.len || BEAM_LEN, dx * ux + dy * uy));
    return Math.hypot(dx - ux * s, dy - uy * s);
  }

  update(dt, ctx) {
    const { player, world, combat } = ctx;
    this.t += dt; this.flash = Math.max(0, this.flash - dt); this.shake = Math.max(0, this.shake - dt);
    if (this.hp <= 0) {
      this.dark = Math.max(0, this.dark - dt);
      if (!this.defeated) { this.defeated = true; this.alive = false; this.beam = null; this.hands = []; this._setDoors(world, false); this._emit('defeat'); if (this.onDefeat) this.onDefeat(); }
      return;
    }
    const fast = this.phase >= 4 ? 1.45 : this.phase >= 3 ? 1.3 : this.phase === 2 ? 1.12 : 1, rage = this.phase >= 4 ? 0.72 : 1;
    if (!this.home) this.floorY = -(this.arena.y0 + 13) * TS;
    // slow breathing hover; it drifts between three places above the gallery
    if (!this.active) {
      this.x = this.home.x + Math.sin(this.t * 0.5) * 6; this.y = this.home.y + Math.sin(this.t * 0.8) * 4;
      if (this._inside(player, 3 * TS) && player.y < this._floor - 4 && Math.abs(player.x - this.cx) < 150) this.active = true;
      return;
    }
    if (!this._closed) { this._closed = true; this._setDoors(world, true, player); this._emit('roar'); }
    if (this.state !== 'beam') {
      if (!this.goal || Math.hypot(this.goal.x - this.x, this.goal.y - this.y) < 4) {
        const k = Math.floor(this.t * 7919) % 3;
        this.goal = { x: this.home.x + (k - 1) * 90, y: this.home.y + (k === 1 ? -20 : 10) };
      }
      const dx = this.goal.x - this.x, dy = this.goal.y - this.y, d = Math.hypot(dx, dy) || 1, sp = Math.min(d, 38 * fast * dt);
      this.x += dx / d * sp; this.y += dy / d * sp + Math.sin(this.t * 1.6) * 6 * dt;
    }
    this.eclipse = Math.max(0, this.eclipse - dt);
    const wantDark = this.eclipse > 0 ? 0.62 : this.phase >= 3 ? 0.25 : 0;
    this.dark += (wantDark - this.dark) * Math.min(1, dt * 2);

    switch (this.state) {
      case 'wait':
        this.timer -= dt;
        if (this.timer <= 0) {
          const plan = this.phase === 1 ? ['beam', 'tears', 'grasp', 'rings']
            : this.phase === 2 ? ['beam', 'mirror', 'rings', 'grasp', 'pyre', 'tears', 'summon', 'beam']
              : this.phase === 3 ? ['eclipse', 'beam', 'pyre', 'mirror', 'rings', 'grasp', 'tears', 'summon', 'beam']
                : ['despair', 'rings', 'pyre', 'mirror', 'despair', 'grasp', 'tears'];
          this.next = plan[this.cycle++ % plan.length];
          this.state = 'tell'; this.timer = Math.max(0.62, TELL * rage); this.shake = TELL * 0.5;
          if (this.next === 'beam') this.aim = Math.atan2(player.y - this.y, player.x - this.x);
          if (this.next === 'tears') {
            const n = this.phase === 1 ? 5 : 7, y = player.y - 70;
            this.marks = Array.from({ length: n }, (_, k) => ({ x: player.x + (k - (n - 1) / 2) * 22 + (this.cycle % 2 ? 11 : 0), y }));
          }
          if (this.next === 'grasp') {
            const n = this.phase === 1 ? 2 : 3;
            this.hands = Array.from({ length: n }, (_, k) => ({ x: player.x + (k - (n - 1) / 2) * 40, y: this._floor, t: -TELL, up: 0 }));
          }
          this._emit('tell', this.next);
        }
        break;
      case 'tell':
        this.timer -= dt;
        if (this.next === 'beam') this.aim += wrap(Math.atan2(player.y - this.y, player.x - this.x) - this.aim) * Math.min(1, dt * 3);
        if (this.timer <= 0) {
          this._emit('attack', this.next);
          if (this.next === 'beam') {
            const turns = this.eclipse > 0 ? 2 : 1, side = this.cycle % 2 ? 1 : -1;
            this.beam = { a: this.aim - side * 0.9, from: this.aim - side * 0.9, to: this.aim + side * 0.9 * (turns === 2 ? 2.4 : 1), t: 0, dur: 1.4 * turns / fast };
            this.state = 'beam'; break;
          }
          if (this.next === 'tears') { for (const m of this.marks) { combat.spawnHostile(m.x, m.y, 0, 75, true); combat.shots[combat.shots.length - 1].tear = true; } this.marks = []; }
          if (this.next === 'summon' && ctx.spawn) for (const o of [-24, 24]) ctx.spawn('flyer', this.x + o, this.y + 10);
          if (this.next === 'eclipse') this.eclipse = 9;
          if (this.next === 'rings' && ctx.hazard) {
            const g0 = Math.atan2(player.y - this.y, player.x - this.x) + Math.PI * (Math.random() < 0.5 ? 0.5 : -0.5), n = this.phase >= 3 ? 3 : 2;
            for (let k = 0; k < n; k++) ctx.hazard({ kind: 'ring', x: this.x, y: this.y, r0: 12, sp: 75, gap: g0 + k * (k % 2 ? 2.4 : -2.4), gw: 0.85, life: 3.6, t: -k * 0.6, col: [150, 80, 230] });
          }
          if (this.next === 'pyre' && ctx.hazard) { // a running line of black fire along the gallery floor
            const dir = player.x < this.x ? 1 : -1, n = this.phase >= 3 ? 8 : 6, { x0, x1 } = this.arena;
            for (let k = 0; k < n; k++) {
              const x = Math.max(x0 * TS + 8, Math.min((x1 + 1) * TS - 8, player.x - dir * 40 + dir * k * 18));
              ctx.hazard({ kind: 'pillar', x, y: this._floor, w: 10, h: 60, tell: 0.55 + k * 0.12, col: [150, 80, 230] });
            }
          }
          if (this.next === 'despair' && ctx.hazard) { // two black beams crossing from either side, echoes on the hunt
            const a = Math.atan2(player.y - this.y, player.x - this.x);
            for (const sd of [-1, 1]) ctx.hazard({ kind: 'sweep', x: this.x, y: this.y, a0: a + sd * 1.1, a1: a - sd * 0.6, len: 280, tell: 0.5, dur: 1.5, w: 7, col: [150, 80, 230] });
            ctx.hazard({ kind: 'echo', delay: 1.1, life: 5 });
            this.eclipse = Math.max(this.eclipse, 4);
          }
          if (this.next === 'mirror' && ctx.hazard) for (const d of this.phase >= 3 ? [0.7, 1.35, 2] : [0.8, 1.6]) ctx.hazard({ kind: 'echo', delay: d, life: 6.5 });
          this.state = 'wait'; this.timer = (this.phase >= 3 ? 1.1 : 1.6) * rage;
        }
        break;
      case 'beam': {
        const b = this.beam; b.t += dt / b.dur;
        const k = Math.min(1, b.t); b.a = b.from + (b.to - b.from) * (k * k * (3 - 2 * k));
        // the black light stops at stone
        b.len = BEAM_LEN;
        for (let d = 14; d < BEAM_LEN; d += 4) { const px = this.x + Math.cos(b.a) * d, py = this.y + Math.sin(b.a) * d; if (isSolid(world.get(Math.floor(px / TS), -Math.floor(py / TS) - 1))) { b.len = d; break; } }
        if (b.t >= 1) { this.beam = null; this.state = 'wait'; this.timer = (this.phase >= 3 ? 1 : 1.5) * rage; }
        break;
      }
    }
    // the hands of darkness: wait as rings, then shoot up and sink back
    for (const h of this.hands) h.t += dt;
    this.hands = this.hands.filter(h => h.t < 1.1);
    for (const h of this.hands) h.up = h.t < 0 ? 0 : h.t < 0.18 ? h.t / 0.18 : h.t < 0.7 ? 1 : Math.max(0, 1 - (h.t - 0.7) / 0.4);

    {
      if (Math.hypot(player.x - this.x, player.y - this.y) < this.r + 4) player.hurt(1);
      else if (this.beam && this.beamDist(player) < BEAM_W / 2 + 3) player.hurt(1);
      else for (const h of this.hands) if (h.up > 0.3 && Math.abs(player.x - h.x) < 7 && player.y < h.y && player.y > h.y - 46 * h.up) { player.hurt(1); break; }
    }
  }
}
