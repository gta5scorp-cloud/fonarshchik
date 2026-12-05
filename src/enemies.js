// Shadow creatures of the catacombs: logic only (drawing lives in enemy-art.js).
import { isSolid } from './world.js';
import { tileOf } from './player.js';
import { lineOfSight } from './combat.js';

const TS = 8;
const center = (tx, ty) => [tx * TS + 4, -(ty + 1) * TS + 4];
const STATS = {
  flyer: { hp: 3, r: 4, sparks: 3 },
  crawler: { hp: 4, r: 4, sparks: 3 },
  spitter: { hp: 5, r: 5, sparks: 4 },
  moth: { hp: 1, r: 3, sparks: 1 },
  cog: { hp: 4, r: 5, sparks: 4 },
  prism: { hp: 5, r: 5, sparks: 5 },
};

export function makeEnemy(kind, x, y) {
  const s = STATS[kind];
  const e = { kind, x, y, hx: x, hy: y, vx: 0, vy: 0, kx: 0, ky: 0, hp: s.hp, maxHp: s.hp, r: s.r, sparks: s.sparks, alive: true, flash: 0, t: Math.random() * 10, cd: 1 + Math.random() };
  if (kind === 'crawler') {
    const [tx, ty] = tileOf(x, y);
    e.tile = [tx, ty]; e.prev = [tx, ty]; e.n = [0, -1]; e.d = [1, 0]; e.prog = 0;
  }
  return e;
}

const solidAt = (world, x, y) => { const [tx, ty] = tileOf(x, y); return isSolid(world.get(tx, ty)); };

function contact(e, player) {
  if (Math.hypot(player.x - e.x, player.y - e.y) < e.r + 3 && !player.dashing) player.hurt(1);
}

export function updateEnemy(e, dt, ctx) {
  if (!e.alive) return;
  const { player, world, combat } = ctx;
  e.t += dt; e.flash = Math.max(0, e.flash - dt);
  if (e.frozen) return;
  if (e.kind === 'flyer') {
    const dx = player.x - e.x, dy = player.y - e.y, d = Math.hypot(dx, dy) || 1;
    let tx = 0, ty = 0;
    if (d < 90 && !player.dead) { tx = dx / d * 45; ty = dy / d * 45; }
    else { tx = (e.hx + Math.sin(e.t * 0.7) * 20 - e.x) * 1.5; ty = (e.hy + Math.cos(e.t * 1.1) * 10 - e.y) * 1.5; }
    e.vx += (tx - e.vx) * Math.min(1, dt * 3) + e.kx; e.vy += (ty - e.vy) * Math.min(1, dt * 3) + e.ky; e.kx = e.ky = 0;
    const nx = e.x + e.vx * dt, ny = e.y + e.vy * dt;
    if (!solidAt(world, nx, e.y)) e.x = nx; else e.vx *= -0.5;
    if (!solidAt(world, e.x, ny)) e.y = ny; else e.vy *= -0.5;
    contact(e, player);
  } else if (e.kind === 'moth') {
    // drawn to the light: flutters in a loose cloud around the flame, jittering, slower than it
    const dx = player.x - e.x, dy = player.y - e.y, d = Math.hypot(dx, dy) || 1;
    const ph = e.t * 3.1 + e.hx * 0.37;
    let tx, ty;
    if (d < 84 && !player.dead) {
      const orbit = d < 26 ? -0.6 : 1; // circle in close, then dart
      tx = dx / d * 52 * orbit + Math.cos(ph) * 40; ty = dy / d * 52 * orbit + Math.sin(ph * 1.3) * 40;
    } else { tx = (e.hx + Math.sin(ph * 0.5) * 14 - e.x) * 1.4 + Math.cos(ph) * 20; ty = (e.hy + Math.cos(ph * 0.4) * 10 - e.y) * 1.4 + Math.sin(ph * 1.7) * 20; }
    e.vx += (tx - e.vx) * Math.min(1, dt * 4) + e.kx; e.vy += (ty - e.vy) * Math.min(1, dt * 4) + e.ky; e.kx = e.ky = 0;
    const nx = e.x + e.vx * dt, ny = e.y + e.vy * dt;
    if (!solidAt(world, nx, e.y)) e.x = nx; else e.vx *= -0.6;
    if (!solidAt(world, e.x, ny)) e.y = ny; else e.vy *= -0.6;
    contact(e, player);
  } else if (e.kind === 'crawler') {
    e.prog += dt * 2.2; // tiles per second
    while (e.prog >= 1) { e.prog -= 1; crawlStep(e, world); }
    const [ax, ay] = center(...e.prev), [bx, by] = center(...e.tile);
    e.x = ax + (bx - ax) * e.prog; e.y = ay + (by - ay) * e.prog;
    // hug the surface visually
    e.x += e.n[0] * 2; e.y -= e.n[1] * 2;
    contact(e, player);
  } else if (e.kind === 'cog') {
    // a clockwork tick: patrols back and forth on its beat, and when the flame comes near it
    // winds up (a visible tell) and lunges straight at it, then coasts to a stop
    e.cd -= dt;
    const dx = player.x - e.x, dy = player.y - e.y, d = Math.hypot(dx, dy) || 1;
    if (e.lunge > 0) {
      e.lunge -= dt;
    } else if (e.wind > 0) {
      e.wind -= dt; e.vx *= Math.pow(0.02, dt); e.vy *= Math.pow(0.02, dt);
      if (e.wind <= 0) { e.vx = dx / d * 190; e.vy = dy / d * 190; e.lunge = 0.45; e.cd = 2.2; }
    } else if (d < 70 && e.cd <= 0 && !player.dead && lineOfSight(world, e.x, e.y, player.x, player.y)) {
      e.wind = 0.55;
    } else {
      const beat = Math.floor(e.t * 1.25) % 2 ? 1 : -1; // tick, tock
      const tx = e.hx + beat * 22 - e.x, ty = e.hy + Math.sin(e.t * 2.5) * 4 - e.y;
      e.vx += (tx * 2 - e.vx) * Math.min(1, dt * 4); e.vy += (ty * 2 - e.vy) * Math.min(1, dt * 4);
    }
    e.vx += e.kx; e.vy += e.ky; e.kx = e.ky = 0;
    if (e.lunge <= 0) { e.vx *= Math.pow(0.3, dt); e.vy *= Math.pow(0.3, dt); }
    const nx = e.x + e.vx * dt, ny = e.y + e.vy * dt;
    if (!solidAt(world, nx, e.y)) e.x = nx; else { e.vx *= -0.4; e.lunge = 0; }
    if (!solidAt(world, e.x, ny)) e.y = ny; else { e.vy *= -0.4; e.lunge = 0; }
    contact(e, player);
  } else if (e.kind === 'prism') {
    // a floating crystal: drifts round its spot, rings (a tell: it glows and turns to the flame),
    // then throws a fan of three crystal splinters
    e.cd -= dt;
    const dx = player.x - e.x, dy = player.y - e.y, d = Math.hypot(dx, dy) || 1;
    if (e.tell > 0) {
      e.tell -= dt;
      if (e.tell <= 0) {
        const a = Math.atan2(dy, dx);
        for (const o of [-0.22, 0, 0.22]) { combat.spawnHostile(e.x, e.y, Math.cos(a + o) * 140, Math.sin(a + o) * 140, false); combat.shots[combat.shots.length - 1].crystal = true; }
        e.cd = 2.6;
      }
    } else if (d < 110 && e.cd <= 0 && !player.dead && lineOfSight(world, e.x, e.y, player.x, player.y)) e.tell = 0.6;
    const tx = e.hx + Math.sin(e.t * 0.8) * 10 - e.x, ty = e.hy + Math.sin(e.t * 1.7) * 6 - e.y;
    e.vx += (tx * 1.5 - e.vx) * Math.min(1, dt * 3) + e.kx; e.vy += (ty * 1.5 - e.vy) * Math.min(1, dt * 3) + e.ky; e.kx = e.ky = 0;
    const nx = e.x + e.vx * dt, ny = e.y + e.vy * dt;
    if (!solidAt(world, nx, e.y)) e.x = nx; else e.vx *= -0.5;
    if (!solidAt(world, e.x, ny)) e.y = ny; else e.vy *= -0.5;
    contact(e, player);
  } else if (e.kind === 'spitter') {
    e.cd -= dt;
    const dx = player.x - e.x, dy = player.y - e.y, d = Math.hypot(dx, dy);
    e.aim = d < 120 && lineOfSight(world, e.x, e.y - 4, player.x, player.y) && !player.dead;
    if (e.aim && e.cd <= 0) {
      const T = Math.max(0.5, Math.min(1.3, d / 90));
      combat.spawnHostile(e.x, e.y - 5, dx / T, dy / T - 0.5 * 160 * T);
      e.cd = 2.2; e.shot = 0.25;
    }
    e.shot = Math.max(0, (e.shot || 0) - dt);
    contact(e, player);
  }
}

// tile walker clinging to surfaces: turns up walls (concave) and wraps around edges (convex)
function crawlStep(e, world) {
  const solid = (x, y) => isSolid(world.get(x, y));
  const [x, y] = e.tile, [dx, dy] = e.d, [nx, ny] = e.n;
  e.prev = [x, y];
  if (!solid(x + nx, y + ny)) { // lost the surface (e.g. a plank broke): fall back to looking for any
    for (const [ax, ay] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) if (solid(x + ax, y + ay)) { e.n = [ax, ay]; e.d = [-ay, ax]; return; }
    e.tile = [x, y - 1]; return;
  }
  if (solid(x + dx, y + dy)) { e.d = [-nx, -ny]; e.n = [dx, dy]; return; }
  const px = x + dx, py = y + dy;
  if (!solid(px + nx, py + ny)) { e.tile = [px + nx, py + ny]; e.d = [nx, ny]; e.n = [-dx, -dy]; }
  else e.tile = [px, py];
}
