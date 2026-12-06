// Sparks the flame fires automatically, hostile globs, and drops (sparks, heal drops). No DOM.
import { isSolid } from './world.js';
import { tileOf } from './player.js';

const SHOT_SPEED = 220, SHOT_LIFE = 1.2, GRAV = 160, GRAB = 6;
export const CRIT = 0.1; // chance a spark strikes true for double damage
export const DROP = 0.5;
export const LANCE_DMG = 3, LANCE_PIERCE = 3; // share of a shadow's worth that falls as sparks

export function lineOfSight(world, ax, ay, bx, by) {
  const d = Math.hypot(bx - ax, by - ay), n = Math.ceil(d / 3);
  for (let i = 1; i < n; i++) {
    const [tx, ty] = tileOf(ax + (bx - ax) * i / n, ay + (by - ay) * i / n);
    if (isSolid(world.get(tx, ty))) return false;
  }
  return true;
}

export class Combat {
  constructor(rng = Math.random) {
    this.rng = rng; this.shots = []; this.pickups = [];
    this.fireRate = 3.2; this.range = 56; this.damage = 1; this.cd = 0;
    this.pink = false; // the pink flame: sparks set shadows alight (damage over time)
    this.onHit = null; this.onKill = null; this.onFire = null; this.onPickup = null; this.onBurn = null; this.onBlock = null;
    this.frame = []; this.reflected = 0; this.hot = false; this.split = false; // read by fight.js each frame
    this.magnet = 24; this.mult = 1; this.critChance = CRIT; this.charged = false; this.lanced = false; // drop pull radius, spark multiplier (combo), crit chance
  }

  spawnHostile(x, y, vx, vy, gravity = true) { this.shots.push({ x, y, vx, vy, t: 0, hostile: true, g: gravity }); }

  drop(e) {
    // a slow economy: about half a shadow's worth falls as sparks (combo and elites still pay more)
    const n = Math.round(Math.round((e.sparks ?? 3) * DROP + Math.floor(this.rng() * 2)) * (e.prop ? 1 : this.mult));
    for (let i = 0; i < n; i++) {
      const a = this.rng() * 6.28, s = 30 + this.rng() * 40;
      this.pickups.push({ kind: 'spark', x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, t: 0 });
    }
    if (!e.prop && this.rng() < 0.2) this.pickups.push({ kind: 'heal', x: e.x, y: e.y, vx: 0, vy: -30, t: 0 });
  }

  _killCheck(e) {
    if (e.hp <= 0 && e.alive) { e.alive = false; if (!e.noDrop) this.drop(e); this.frame.push({ e, kill: true }); if (this.onKill) this.onKill(e); }
  }

  // a hostile shot turned round by a dash: gold, fast, toward the nearest shadow
  _reflect(s, enemies) {
    let best = null, bd = 160;
    for (const e of enemies) { if (!e.alive || e.hidden) continue; const d = Math.hypot(e.x - s.x, e.y - s.y); if (d < bd) { bd = d; best = e; } }
    const sp = 260, dx = best ? best.x - s.x : -s.vx, dy = best ? best.y - s.y : -s.vy, d = Math.hypot(dx, dy) || 1;
    s.hostile = false; s.reflect = true; s.g = false; s.t = 0; s.vx = dx / d * sp; s.vy = dy / d * sp;
    this.reflected++;
  }
  // Расщепление: a spark that strikes splits in two, each seeking another shadow nearby
  _split(hit, s, enemies) {
    const near = enemies.filter(e => e !== hit && e.alive && !e.hidden && Math.hypot(e.x - hit.x, e.y - hit.y) < 64)
      .sort((a, b) => Math.hypot(a.x - hit.x, a.y - hit.y) - Math.hypot(b.x - hit.x, b.y - hit.y)).slice(0, 2);
    for (let k = 0; k < 2; k++) {
      const e = near[k], a = e ? Math.atan2(e.y - hit.y, e.x - hit.x) : Math.atan2(s.vy, s.vx) + (k ? 0.9 : -0.9);
      this.shots.push({ x: hit.x + Math.cos(a) * ((hit.r || 4) + 2), y: hit.y + Math.sin(a) * ((hit.r || 4) + 2), vx: Math.cos(a) * 200, vy: Math.sin(a) * 200, t: 0.8, hostile: false, child: true, pink: s.pink, hot: s.hot });
    }
  }

  update(dt, player, enemies, world) {
    // auto-fire at the nearest visible enemy in range
    this.cd -= dt;
    if (this.fireRate > 0 && this.cd <= 0 && !player.dead) {
      let best = null, bd = this.range, prop = null, pd = this.range;
      for (const e of enemies) {
        if (!e.alive || e.hidden) continue;
        const d = Math.hypot(e.x - player.x, e.y - player.y) - (e.r || 4);
        if (e.prop) { if (d < pd && lineOfSight(world, player.x, player.y, e.x, e.y)) { pd = d; prop = e; } continue; }
        if (d < bd && lineOfSight(world, player.x, player.y, e.x, e.y)) { bd = d; best = e; }
      }
      best = best || prop; // urns only when no shadow is near
      if (best) {
        const dx = best.x - player.x, dy = best.y - player.y, d = Math.hypot(dx, dy) || 1;
        const lance = this.charged && !best.prop; // the star charge looses a lance: faster, piercing
        this.shots.push({ x: player.x, y: player.y, vx: dx / d * SHOT_SPEED * (lance ? 1.5 : 1), vy: dy / d * SHOT_SPEED * (lance ? 1.5 : 1), t: 0, hostile: false, pink: this.pink, hot: this.hot, lance, pierce: lance ? LANCE_PIERCE : 0, hits: lance ? new Set() : null });
        if (lance) { this.charged = false; this.lanced = true; }
        this.cd = 1 / this.fireRate;
        if (this.onFire) this.onFire();
      } else this.cd = 0;
    }
    // shots
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      if (s.frozen) continue; // held still by the stopped clock
      s.t += dt;
      if (s.g) s.vy += GRAV * dt;
      const steps = Math.max(1, Math.ceil(Math.hypot(s.vx, s.vy) * dt / 3));
      let dead = s.t > (s.hostile ? 4 : SHOT_LIFE);
      for (let k = 0; k < steps && !dead; k++) {
        s.x += s.vx * dt / steps; s.y += s.vy * dt / steps;
        const [tx, ty] = tileOf(s.x, s.y);
        if (isSolid(world.get(tx, ty))) { dead = true; s.hitWall = true; break; }
        if (s.hostile) {
          const near = Math.hypot(player.x - s.x, player.y - s.y);
          if (player.dashing && near < 9) { this._reflect(s, enemies); player.dodged = true; break; } // a dash turns it back
          if (near < 5) { player.hurt(1); dead = true; }
        } else {
          for (const e of enemies) {
            if (!e.alive || e.hidden || (s.hits && s.hits.has(e))) continue;
            if (Math.hypot(e.x - s.x, e.y - s.y) < (e.r || 4) + (s.lance ? 3 : 1)) {
              if (e.guard && s.vx * (e.face || 1) < 0 && !s.reflect) {
                if (s.lance) { e.guard = false; e.stagger = 1.2; } // a star lance shatters the shield
                else { dead = true; if (this.onBlock) this.onBlock(e, s); break; } // the shield takes it
              }
              const crit = !s.reflect && !e.prop && this.rng() < this.critChance;
              const dmg = (s.reflect ? 3 : s.lance ? LANCE_DMG * (s.hot ? 2 : 1) : (s.child ? 1 : this.damage) * (s.hot ? 2 : 1)) * (crit ? 2 : 1);
              if (e.onHit) e.onHit(dmg, s);
              else if (e.ward > 0) { e.ward--; e.flash = 0.1; this.frame.push({ e, s, dmg: 0, crit: false, ward: true }); dead = !s.lance; if (s.lance) { s.hits.add(e); if (--s.pierce <= 0) dead = true; } break; } // a ward drinks the blow
              else { e.hp -= e.daze > 0 ? dmg * 2 : dmg; e.flash = 0.1; e.kx = s.vx / SHOT_SPEED * (s.lance ? 90 : 40); e.ky = s.vy / SHOT_SPEED * (s.lance ? 90 : 40); if (s.lance) e.stagger = Math.max(e.stagger || 0, 0.35); }
              this.frame.push({ e, s, dmg, crit });
              if (this.split && !s.child && !s.reflect) this._split(e, s, enemies);
              if (s.pink) e.burn = 2.4;
              if (this.onHit) this.onHit(e, s, dmg, crit);
              this._killCheck(e);
              if (s.lance) { s.hits.add(e); if (--s.pierce > 0) break; }
              dead = true; break;
            }
          }
        }
      }
      if (dead) { this.lastDead = s; this.shots.splice(i, 1); if (s.hitWall && s.onLand) s.onLand(s); }
    }
    // burning shadows lose a point every 0.6 s while the fire lasts
    for (const e of enemies) {
      if (!(e.burn > 0) || !e.alive) continue;
      e.burn -= dt; e.burnT = (e.burnT || 0) + dt;
      if (e.burnT >= 0.6) {
        e.burnT = 0;
        if (e.onHit) e.onHit(1); else { e.hp -= 1; e.flash = 0.08; }
        if (this.onBurn) this.onBurn(e);
        this._killCheck(e);
      }
    }
    // drops: scatter, settle, then fly into the flame when close
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const k = this.pickups[i];
      k.t += dt;
      const dx = player.x - k.x, dy = player.y - k.y, d = Math.hypot(dx, dy);
      if (d < this.magnet && k.t > 0.25 && !player.dead) { k.vx += dx / (d || 1) * 600 * dt; k.vy += dy / (d || 1) * 600 * dt; k.vx *= 0.9; k.vy *= 0.9; }
      else { k.vx *= Math.pow(0.05, dt); k.vy *= Math.pow(0.05, dt); }
      const nx = k.x + k.vx * dt, ny = k.y + k.vy * dt;
      const [tx, ty] = tileOf(nx, ny);
      if (!isSolid(world.get(tx, ty))) { k.x = nx; k.y = ny; } else { k.vx *= -0.3; k.vy *= -0.3; }
      if (d < GRAB && k.t > 0.25) {
        if (k.kind === 'spark') { player.sparks += 1; this.got = (this.got || 0) + 1; } else player.heal(1);
        if (this.onPickup) this.onPickup(k);
        this.pickups.splice(i, 1);
      } else if (k.t > 30) this.pickups.splice(i, 1);
    }
  }
}
