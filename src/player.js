// The flame: free flight toward the finger, dash, health pips, water. Pure logic, no DOM.
import { TILE, isSolid } from './world.js';

export const TS = 8;
export const MAX_SPEED = 110;     // px/s
export const DASH_SPEED = 380;    // px/s
export const DASH_TIME = 0.16;    // s
export const DASH_CD = 0.45;      // s
export const R = 3;               // collision half-size, px
export const INV_TIME = 1.0;      // s of invulnerability after a hit
export const WATER_TICK = 0.8;    // s in water per lost pip
export const START_HP = 4;
export const SHIELD_T = 8;      // s to grow the shield back

export const tileOf = (x, y) => [Math.floor(x / TS), -Math.floor(y / TS) - 1];

export class Player {
  constructor(x, y) {
    this.x = x; this.y = y; this.vx = 0; this.vy = 0;
    this.maxHp = START_HP; this.hp = START_HP;
    this.inv = 0; this.dashT = 0; this.dashCd = 0; this.dx = 0; this.dy = 0;
    this.abilities = new Set();
    this.sparks = 0;           // currency carried
    this.waterT = 0; this.inWater = false; this.time = 0;
    this.onBreak = null;       // (tx, ty) when a plank breaks
    this.onHurt = null; this.onShield = null;
    this.shield = 0; this.shieldT = 0; this.dodged = false; this.impact = false;
    this.phoenix = false; this.onPhoenix = null; // Феникс: one deadly blow per rest leaves a single flame
  }

  get dead() { return this.hp <= 0; }
  get dashing() { return this.dashT > 0; }

  dash(dirX, dirY) {
    if (!this.abilities.has('dash') || this.dashCd > 0 || this.dashT > 0) return false;
    const d = Math.hypot(dirX, dirY) || 1;
    this.dx = dirX / d; this.dy = dirY / d;
    this.dashT = DASH_TIME; this.dashCd = DASH_CD; this.dashY = this.y;
    this.inv = Math.max(this.inv, DASH_TIME);
    return true;
  }

  hurt(n = 1) {
    if (this.dead) return false;
    if (this.dashT > 0) { this.dodged = true; return false; } // a dash through the blow: a dodge (fight.js)
    if (this.inv > 0) return false;
    this.shieldT = 0;
    if (this.shield > 0) { this.shield = 0; this.inv = 0.8; if (this.onShield) this.onShield(false); return false; } // the ring of light takes it
    if (this.phoenix && this.hp - n <= 0) { this.phoenix = false; this.hp = 1; this.inv = 2; if (this.onPhoenix) this.onPhoenix(); return false; }
    this.hp = Math.max(0, this.hp - n);
    this.inv = INV_TIME;
    if (this.onHurt) this.onHurt(n);
    return true;
  }

  heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); }

  // target: {x,y} world px of the finger, or null when not touching
  update(dt, world, target) {
    this.time += dt;
    this.inv = Math.max(0, this.inv - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    // Щит пламени grows back after a while without a wound
    if (this.abilities.has('shield') && !this.shield) { this.shieldT += dt; if (this.shieldT >= SHIELD_T) { this.shield = 1; if (this.onShield) this.onShield(true); } }
    const [tx, ty] = tileOf(this.x, this.y);
    this.inWater = world.get(tx, ty) === TILE.WATER;
    const bubble = this.abilities.has('bubble');
    const slow = this.inWater ? (bubble ? 0.85 : 0.6) : 1;

    if (this.dashT > 0) {
      this.vx = this.dx * DASH_SPEED; this.vy = this.dy * DASH_SPEED;
      this.dashT = Math.max(0, this.dashT - dt);
      if (this.dashT === 0) { this.vx *= 0.3; this.vy *= 0.3; }
    } else if (target) {
      const ddx = target.x - this.x, ddy = target.y - this.y, d = Math.hypot(ddx, ddy) || 1;
      const sp = Math.min(MAX_SPEED * slow, d * 4), k = Math.min(1, dt * 7);
      this.vx += (ddx / d * sp - this.vx) * k; this.vy += (ddy / d * sp - this.vy) * k;
    } else {
      const k = Math.min(1, dt * 3);
      this.vx -= this.vx * k; this.vy -= this.vy * k;
      this.vy += Math.sin(this.time * 2.4) * 6 * dt;
    }
    // wind: streams push the flame along, walls of wind throw it back; a dash cuts straight through
    this.inWind = null;
    const winds = world.windAt ? world.windAt(tx, ty) : null;
    if (winds && this.dashT <= 0) for (const w of winds) {
      this.vx += w.fx * dt; this.vy += w.fy * dt; this.inWind = w;
      if (w.wall) { const cap = 160; this.vx = Math.max(-cap, Math.min(cap, this.vx)); this.vy = Math.max(-cap, Math.min(cap, this.vy)); }
    }
    this._move(world, this.vx * dt, this.vy * dt);

    if (this.inWater && !this.abilities.has('bubble')) {
      this.waterT += dt;
      if (this.waterT >= WATER_TICK && this.hurt(1)) this.waterT = 0;
    } else this.waterT = 0;
  }

  // sub-stepped, axis-separated movement; a dash smashes planks in its way
  _move(world, mx, my) {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(mx), Math.abs(my)) / 2));
    const sx = mx / steps, sy = my / steps;
    if (!this._free(world, this.x, this.y)) { // embedded (a tile appeared on the flame): only moves that free it
      const n0 = this._overlap(world, this.x, this.y), n1 = this._overlap(world, this.x + mx, this.y + my);
      if (n1 <= n0 + 1e-6) { this.x += mx; this.y += my; }
      return;
    }
    for (let i = 0; i < steps; i++) {
      if (sx) { if (this._free(world, this.x + sx, this.y)) this.x += sx; else { this.vx = 0; } }
      if (sy) { if (this._free(world, this.x, this.y + sy)) this.y += sy; else { if (this.dashT > 0 && sy > 0 && this.dy > 0.55 && this.y - this.dashY > 12) this.impact = true; this.vy = 0; } } // a falling star needs a fall
    }
  }

  // how much of the hitbox is inside solid tiles, px^2
  _overlap(world, x, y) {
    let a = 0;
    const [tx0, ty1] = tileOf(x - R, y - R), [tx1, ty0] = tileOf(x + R, y + R);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      if (!this._solid(world.get(tx, ty))) continue;
      const ox = Math.min(x + R, (tx + 1) * 8) - Math.max(x - R, tx * 8), oy = Math.min(y + R, -ty * 8) - Math.max(y - R, -(ty + 1) * 8);
      if (ox > 0 && oy > 0) a += ox * oy;
    }
    return a;
  }

  // the ghost light passes ghost walls
  _solid(t) { return isSolid(t) && !(t === TILE.GHOST && this.abilities.has('ghost')); }

  _free(world, x, y) {
    let blocked = false;
    for (const [px, py] of [[x - R, y - R], [x + R, y - R], [x - R, y + R], [x + R, y + R]]) {
      const [tx, ty] = tileOf(px, py), t = world.get(tx, ty);
      if (!this._solid(t)) continue;
      if (t === TILE.PLANK && this.dashT > 0) {
        world.set(tx, ty, TILE.AIR);
        if (this.onBreak) this.onBreak(tx, ty);
        continue;
      }
      blocked = true;
    }
    return !blocked;
  }
}
