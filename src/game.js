// Game rules: flight, lanterns, wind, the rising Darkness, score. Pure logic (no DOM).
import { World, WORLD_W, isSolid } from './world.js';
import { makeRng } from './rng.js';

export const TS = 8;
export const DARK_BASE = 2.2;        // tiles per second
export const DARK_ACCEL = 0.15;      // + per 10 s
export const MAX_GAP = 24;           // tiles: the darkness never falls further behind (stays on screen)
export const ENERGY_DECAY = 0.05;    // flame lost per second (20 s from full to out)
export const LANTERN_ENERGY = 0.3;   // flame gained per lit lantern
export const MAX_SPEED = 110;        // px/s
export const LIGHT_RADIUS = 12;      // px (1.5 tiles)
const R = 3;                         // player collision half-size, px

export const tileOf = (x, y) => [Math.floor(x / TS), -Math.floor(y / TS) - 1];

export class Game {
  constructor(seed, storage) {
    this.seed = seed;
    this.storage = storage;
    this.world = new World(seed);
    this.world.ensure(80);
    this._markNew();
    this.rng = makeRng(seed + 99);
    const sx = Math.floor((this.world.edgeL(2) + this.world.edgeR(2)) / 2);
    this.player = { x: sx * TS + 4, y: -3 * TS + 4, vx: 0, vy: 0 };
    this.target = null;
    this.state = 'play';
    this.time = 0;
    this.darkTile = -12;  // a few seconds of head start
    this.darkPaused = false;
    this.started = false;   // the run begins with the first touch
    this.energy = 1;
    this.overReason = null;
    this.lanternScore = 0;
    this.maxHeight = 0;
    this.best = storage.get() || 0;
    this.winds = [];
    this.windTimer = 7;
    this.onLight = null; this.onOver = null; this.onWind = null;
  }

  get height() { return Math.max(0, tileOf(this.player.x, this.player.y)[1]); }
  get score() { return this.maxHeight + this.lanternScore; }
  get darkY() { return -this.darkTile * TS; } // world px of the surface

  // lanterns above the street start dark: the lamplighter lights the city on the way up
  _markNew() {
    for (const l of this.world.lanterns) if (!l.seen) { l.seen = true; if (l.y > 6) l.lit = false; }
  }

  input(x, y, down) { this.target = down ? { x, y } : null; if (down) this.started = true; }

  darkSpeed() {
    const base = DARK_BASE + DARK_ACCEL * Math.floor(this.time / 10);
    let n = 0;
    for (const l of this.world.lanterns) if (l.lit && l.y >= this.darkTile && l.y <= this.darkTile + 10) n++;
    return base * Math.max(0.3, 1 - 0.08 * n);
  }

  spawnWind(tileY, dir) {
    const w = { y: tileY, half: 3, dir, x: dir > 0 ? -24 : WORLD_W * TS + 24, speed: 170 };
    this.winds.push(w);
    if (this.onWind) this.onWind(w);
    return w;
  }

  // -1..1 visual gust strength near a tile row
  windAt(tileY) {
    let s = 0;
    for (const w of this.winds) if (Math.abs(w.y - tileY) <= w.half + 4) s += w.dir;
    return Math.max(-1, Math.min(1, s));
  }

  _solidAt(x, y) {
    const pts = [[x - R, y - R], [x + R, y - R], [x - R, y + R], [x + R, y + R]];
    for (const [px, py] of pts) { const [tx, ty] = tileOf(px, py); if (isSolid(this.world.get(tx, ty))) return true; }
    return false;
  }

  update(dt) {
    if (this.state !== 'play') return;
    const p = this.player;
    if (this.started) this.time += dt;

    // --- flight ---
    if (this.target) {
      const dx = this.target.x - p.x, dy = this.target.y - p.y, d = Math.hypot(dx, dy) || 1;
      const sp = Math.min(MAX_SPEED, d * 4);
      const k = Math.min(1, dt * 7);
      p.vx += (dx / d * sp - p.vx) * k; p.vy += (dy / d * sp - p.vy) * k;
    } else {
      const k = Math.min(1, dt * 3);
      p.vx -= p.vx * k; p.vy -= p.vy * k;
      p.vy += Math.sin(this.time * 2.4) * 6 * dt;
    }
    const [ptx, pty] = tileOf(p.x, p.y);
    for (const w of this.winds) if (Math.abs(w.y - pty) <= w.half) p.vx += w.dir * 140 * dt;
    const nx = p.x + p.vx * dt;
    if (!this._solidAt(nx, p.y)) p.x = nx; else p.vx = 0;
    const ny = p.y + p.vy * dt;
    if (!this._solidAt(p.x, ny)) p.y = ny; else p.vy = 0;

    // --- lanterns ---
    for (const l of this.world.lanterns) {
      if (l.lit) continue;
      const lx = l.x * TS + 4, ly = -(l.y + 1) * TS + 4;
      if (Math.hypot(lx - p.x, ly - p.y) < LIGHT_RADIUS) {
        l.lit = true; this.lanternScore += 10;
        this.energy = Math.min(1, this.energy + LANTERN_ENERGY);
        if (this.onLight) this.onLight(l);
      }
    }

    // --- wind ---
    if (this.started) this.windTimer -= dt;
    if (this.windTimer <= 0) {
      const interval = Math.max(2.5, 8 - this.time / 25);
      this.windTimer = interval * (0.75 + this.rng() * 0.5);
      this.spawnWind(pty + Math.floor((this.rng() - 0.3) * 24), this.rng() < 0.5 ? 1 : -1);
    }
    for (const w of this.winds) {
      w.x += w.dir * w.speed * dt;
      for (const l of this.world.lanterns) {
        if (!l.lit || Math.abs(l.y - w.y) > w.half) continue;
        const lx = l.x * TS + 4;
        if (w.dir > 0 ? lx < w.x : lx > w.x) l.lit = false;
      }
    }
    this.winds = this.winds.filter(w => w.x > -40 && w.x < WORLD_W * TS + 40);

    // --- darkness ---
    if (!this.darkPaused && this.started) {
      this.darkTile += this.darkSpeed() * dt;
      const lag = tileOf(p.x, p.y)[1] - MAX_GAP - this.darkTile;
      if (lag > 0) this.darkTile += Math.max(lag * Math.min(1, dt * 3), Math.min(lag, 12 * dt));
    }
    if (this.started) this.energy = Math.max(0, this.energy - ENERGY_DECAY * dt);

    // --- world streaming & score ---
    const [, ty] = tileOf(p.x, p.y);
    this.maxHeight = Math.max(this.maxHeight, ty);
    this.world.ensure(ty + 60);
    this._markNew();
    this.world.unloadBelow(Math.floor(this.darkTile) - 48);

    const reason = p.y > this.darkY ? 'dark' : (this.started && this.energy <= 0 ? 'out' : null);
    if (reason) {
      this.state = 'over'; this.overReason = reason;
      if (this.score > this.best) { this.best = this.score; this.storage.set(this.best); }
      if (this.onOver) this.onOver();
    }
  }
}
