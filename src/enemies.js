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
  guard: { hp: 6, r: 5, sparks: 5 },     // Щитоносец: a shield in front, rammed to break it
  bloat: { hp: 3, r: 5, sparks: 2 },     // Гнилушка: swells and bursts, hurting shadows too
  swooper: { hp: 3, r: 4, sparks: 3 },   // Нырок: hangs under the eaves, dives in an arc
  sentry: { hp: 6, r: 5, sparks: 5 },    // Часовой: a wall turret that charges a beam
  geode: { hp: 8, r: 6, sparks: 6 },     // Друза: breaks into three splinters when it dies
  shardling: { hp: 2, r: 3, sparks: 1 }, //   ...a splinter of it: small, fast, darting
  egg: { hp: 3, r: 4, sparks: 1 },       // the spider's egg sac: hatches two crawlers unless burnt
  wraith: { hp: 5, r: 5, sparks: 5 },    // Призрак: fades away and strikes from beside the flame
  brute: { hp: 12, r: 6, sparks: 7 },    // Громила: charges along the floor; dazed when it hits a wall
  mortar: { hp: 7, r: 5, sparks: 5 },    // Мортира: lobs three burning globs that set the floor alight
  leech: { hp: 3, r: 3, sparks: 2 },     // Пиявка: latches onto the flame, slows it, drains it
  warden: { hp: 8, r: 5, sparks: 7 },    // Заклинатель: wards the shadows round it, blinks away
  mine: { hp: 1, r: 4, sparks: 1 },      // Мина: arms when the flame comes near and bursts
};
export const GROUNDED = new Set(['crawler', 'spitter', 'guard', 'brute', 'mortar']);

export function makeEnemy(kind, x, y) {
  const s = STATS[kind];
  const e = { kind, x, y, hx: x, hy: y, vx: 0, vy: 0, kx: 0, ky: 0, hp: s.hp, maxHp: s.hp, r: s.r, sparks: s.sparks, alive: true, flash: 0, t: Math.random() * 10, cd: 1 + Math.random() };
  if (kind === 'guard') { e.face = 1; e.guard = true; e.turn = 0; e.regrow = 0; }
  if (kind === 'wraith') { e.phase = 'show'; e.pt = 1.5 + Math.random(); e.alpha = 1; }
  if (kind === 'shardling') { e.cd = 0.6 + Math.random() * 0.6; }
  if (kind === 'brute' || kind === 'mortar') { e.face = 1; }
  if (kind === 'warden') { e.cd = 2 + Math.random() * 2; e.blinkCd = 0; e.orbCd = 1.5; }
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
  if (e.daze > 0) e.daze -= dt;
  if (e.wardMax && e.ward < e.wardMax) { e.wardT = (e.wardT || 0) + dt; if (e.wardT > 4) { e.ward++; e.wardT = 0; } } // a warded elite's ward grows back
  // staggered (rammed, blasted): thrown back, no thoughts for a moment
  if (e.stagger > 0) {
    e.stagger -= dt; e.tell = 0; e.wind = 0; e.charge = 0; e.dive = 0; e.lunge = 0; e.bash = 0;
    if (e.kind !== 'crawler') {
      e.vx = (e.vx || 0) * Math.pow(0.02, dt) + e.kx; e.vy = (e.vy || 0) * Math.pow(0.02, dt) + e.ky; e.kx = e.ky = 0;
      const nx = e.x + e.vx * dt, ny = e.kind === 'guard' ? e.y : e.y + e.vy * dt;
      if (!solidAt(world, nx, e.y)) e.x = nx; else e.vx = 0;
      if (!solidAt(world, e.x, ny)) e.y = ny; else e.vy = 0;
    }
    return;
  }
  if (NEW[e.kind]) { NEW[e.kind](e, dt, ctx); return; }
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

// ---- the newer shadows: each has its own way to fight, and a tell before it strikes
const ev = (ctx, type, e, more) => ctx.event && ctx.event({ type, x: e.x, y: e.y, ...more });
function drift(e, world, dt, tx, ty, k = 3) {
  e.vx += (tx - e.vx) * Math.min(1, dt * k) + e.kx; e.vy += (ty - e.vy) * Math.min(1, dt * k) + e.ky; e.kx = e.ky = 0;
  const nx = e.x + e.vx * dt, ny = e.y + e.vy * dt;
  if (!solidAt(world, nx, e.y)) e.x = nx; else e.vx *= -0.5;
  if (!solidAt(world, e.x, ny)) e.y = ny; else e.vy *= -0.5;
}

const NEW = {
  // walks the floor behind its shield, turning to face the flame (slowly: get behind it), and
  // bashes forward when the flame is close in front. A ram or a Supernova shatters the shield.
  guard(e, dt, { player, world }) {
    const dx = player.x - e.x, dy = player.y - e.y, d = Math.hypot(dx, dy);
    if (!e.guard) { e.regrow += dt; if (e.regrow > 6) { e.guard = true; e.regrow = 0; } }
    const want = dx > 0 ? 1 : -1;
    if (want !== e.face && d < 120) { e.turn += dt; if (e.turn > 0.9) { e.face = want; e.turn = 0; } } else e.turn = 0;
    if (e.bash > 0) {
      e.bash -= dt;
      if (e.bash < 0.25) { const nx = e.x + e.face * 150 * dt; if (!solidAt(world, nx, e.y) && solidAt(world, nx, e.y + 6)) e.x = nx; }
    } else if (e.tell > 0) {
      e.tell -= dt; if (e.tell <= 0) e.bash = 0.45;
    } else {
      e.cd -= dt;
      if (d < 30 && Math.abs(dy) < 14 && want === e.face && e.cd <= 0 && !player.dead) { e.tell = 0.45; e.cd = 1.8; }
      else { // patrol: walk toward the flame along the floor, stop at edges
        const sp = d < 110 && !player.dead ? 16 * Math.sign(dx) : Math.sin(e.t * 0.5) * 10;
        const nx = e.x + sp * dt;
        if (!solidAt(world, nx + Math.sign(sp) * 5, e.y) && solidAt(world, nx + Math.sign(sp) * 5, e.y + 6)) e.x = nx;
      }
    }
    e.x += e.kx * dt * 3; e.kx = e.ky = 0;
    contact(e, player);
  },
  // drifts after the flame, then swells (a tell) and bursts. Killed, it bursts as well (game.js)
  bloat(e, dt, { player, world }) {
    const dx = player.x - e.x, dy = player.y - e.y, d = Math.hypot(dx, dy) || 1;
    if (e.swell > 0) {
      e.swell -= dt; drift(e, world, dt, 0, 0, 4);
      if (e.swell <= 0) { e.hp = 0; e.alive = false; e.burst = true; }
      return;
    }
    if (d < 26 && !player.dead) { e.swell = 0.85; return; }
    const sp = d < 110 && !player.dead ? 26 : 0;
    drift(e, world, dt, dx / d * sp + Math.sin(e.t * 2) * 6, dy / d * sp + Math.cos(e.t * 1.6) * 6, 2);
  },
  // clings under the eaves; when the flame passes below it drops in a curve, then flies home
  swooper(e, dt, ctx) {
    const { player, world } = ctx;
    if (!e.perch) { // find the ceiling above the spot it was put
      let y = e.y; for (let i = 0; i < 14 && !solidAt(world, e.x, y - 6); i++) y -= 8;
      e.perch = { x: e.x, y: solidAt(world, e.x, y - 6) ? y : e.y }; e.y = e.perch.y; e.hx = e.x; e.hy = e.perch.y;
    }
    const dx = player.x - e.x, dy = player.y - e.y;
    if (e.dive > 0) {
      e.dive -= dt; e.vy -= 260 * dt; // the arc: down fast, then curving back up
      const nx = e.x + e.vx * dt, ny = e.y + e.vy * dt;
      if (!solidAt(world, nx, e.y)) e.x = nx; else e.vx *= -0.5;
      if (!solidAt(world, e.x, ny)) e.y = ny; else { e.vy = 0; e.dive = Math.min(e.dive, 0.1); }
      contact(e, player);
      return;
    }
    if (e.tell > 0) { e.tell -= dt; if (e.tell <= 0) { const T = 0.55; e.vx = dx / T * 0.9; e.vy = Math.min(320, dy / T + 0.5 * 260 * T); e.dive = 1.0; ev(ctx, 'swoop', e); } return; }
    const home = Math.hypot(e.perch.x - e.x, e.perch.y - e.y);
    if (home > 3) { const k = Math.min(1, 70 * dt / home); e.x += (e.perch.x - e.x) * k; e.y += (e.perch.y - e.y) * k; e.cd = Math.max(e.cd, 0.8); return; }
    e.cd -= dt;
    if (e.cd <= 0 && Math.abs(dx) < 46 && dy > 12 && dy < 100 && !player.dead && lineOfSight(world, e.x, e.y + 3, player.x, player.y)) { e.tell = 0.4; e.cd = 1.6; }
    e.x = e.perch.x + Math.sin(e.t * 2) * 0.6;
  },
  // fixed to a wall: when it sees the flame it charges (a line shows the aim, then it locks),
  // and fires a beam that crosses the room to the next stone
  sentry(e, dt, ctx) {
    const { player, world } = ctx;
    if (!e.mount) {
      let side = 0;
      for (let i = 1; i < 10 && !side; i++) { if (solidAt(world, e.x - i * 8, e.y)) side = -1; else if (solidAt(world, e.x + i * 8, e.y)) side = 1; if (side) { let x = e.x; while (!solidAt(world, x + side * 6, e.y)) x += side; e.x = x; } }
      e.mount = side || 0; e.face = -(side || 1);
    }
    e.beam = Math.max(0, (e.beam || 0) - dt);
    const dx = player.x - e.x, dy = player.y - e.y, d = Math.hypot(dx, dy);
    if (e.charge > 0) {
      e.charge -= dt;
      if (e.charge > 0.3) e.aim = Math.atan2(dy, dx); // tracks, then holds still for the last moment
      if (e.charge <= 0) {
        e.beam = 0.28; e.blen = rayLen(world, e.x, e.y, e.aim, 260); e.cd = 2.6; ev(ctx, 'zap', e);
      }
    } else {
      e.cd -= dt;
      if (e.cd <= 0 && d < 150 && !player.dead && lineOfSight(world, e.x, e.y, player.x, player.y)) { e.charge = 1.0; e.aim = Math.atan2(dy, dx); ev(ctx, 'charge', e); }
    }
    if (e.beam > 0 && e.beam < 0.26) { // the beam hurts along its whole length
      const ux = Math.cos(e.aim), uy = Math.sin(e.aim), px = player.x - e.x, py = player.y - e.y, s = px * ux + py * uy;
      if (s > 0 && s < e.blen && Math.abs(px * uy - py * ux) < 4) player.hurt(1);
    }
    contact(e, player);
  },
  // a slow cluster of crystal; it breaks into splinters when it dies (game.js)
  geode(e, dt, ctx) {
    const { player, world } = ctx, dx = player.x - e.x, dy = player.y - e.y, d = Math.hypot(dx, dy) || 1;
    const sp = d < 120 && !player.dead ? 14 : 0;
    drift(e, world, dt, dx / d * sp + Math.sin(e.t * 0.7) * 8, dy / d * sp + Math.sin(e.t * 1.3) * 5, 2);
    contact(e, player);
  },
  // falls to the floor, swells, and bursts into two crawlers
  egg(e, dt, ctx) {
    const { world } = ctx;
    if (!e.landed) { e.vy = (e.vy || 0) + 300 * dt; const ny = e.y + e.vy * dt; if (solidAt(world, e.x, ny + 4)) { e.landed = true; e.vy = 0; e.hatch = 4.5; } else e.y = ny; return; }
    e.hatch -= dt;
    if (e.hatch <= 0 && ctx.spawn) { ctx.spawn('crawler', e.x - 4, e.y); ctx.spawn('crawler', e.x + 4, e.y); e.alive = false; e.noDrop = true; e.done = true; ctx.event && ctx.event({ type: 'hatch', x: e.x, y: e.y }); }
  },
  // a splinter: circles the flame, then darts at it
  shardling(e, dt, ctx) {
    const { player, world } = ctx, dx = player.x - e.x, dy = player.y - e.y, d = Math.hypot(dx, dy) || 1;
    if (e.lunge > 0) { e.lunge -= dt; drift(e, world, dt, e.vx, e.vy, 0); contact(e, player); return; }
    e.cd -= dt;
    if (e.cd <= 0 && d < 70) { e.vx = dx / d * 170; e.vy = dy / d * 170; e.lunge = 0.35; e.cd = 1.4 + Math.random() * 0.6; return; }
    const o = e.t * 3 + e.hx;
    drift(e, world, dt, dx / d * 40 * (d > 40 ? 1 : -0.5) + Math.cos(o) * 50, dy / d * 40 * (d > 40 ? 1 : -0.5) + Math.sin(o) * 50, 4);
    contact(e, player);
  },
  // shows itself, fades into nothing (it cannot be hit), comes back beside the flame and slashes
  wraith(e, dt, ctx) {
    const { player, world } = ctx, dx = player.x - e.x, dy = player.y - e.y, d = Math.hypot(dx, dy) || 1;
    e.pt -= dt;
    if (e.phase === 'show') {
      e.alpha = Math.min(1, e.alpha + dt * 3);
      const keep = d > 60 ? 30 : d < 40 ? -30 : 0;
      drift(e, world, dt, dx / d * keep + Math.sin(e.t * 2) * 10, dy / d * keep + Math.cos(e.t * 1.7) * 8, 2);
      if (e.pt <= 0 && d < 160 && !player.dead) { e.phase = 'fade'; e.pt = 0.45; ev(ctx, 'blink', e); }
      contact(e, player);
    } else if (e.phase === 'fade') {
      e.alpha = Math.max(0, e.pt / 0.45); e.hidden = e.alpha < 0.4;
      if (e.pt <= 0) { e.phase = 'gone'; e.pt = 0.6; e.hidden = true; }
    } else if (e.phase === 'gone') {
      if (e.pt <= 0) { // come back on a free side of the flame
        const side = Math.random() < 0.5 ? -1 : 1;
        for (const sd of [side, -side]) { const x = player.x + sd * 30, y = player.y - 6; if (!solidAt(world, x, y)) { e.x = x; e.y = y; break; } }
        e.phase = 'rise'; e.pt = 0.5; e.hidden = false; e.vx = e.vy = 0; ev(ctx, 'blink', e);
      }
    } else if (e.phase === 'rise') {
      e.alpha = 1 - e.pt / 0.5; e.aim = Math.atan2(dy, dx);
      if (e.pt <= 0) { e.phase = 'slash'; e.pt = 0.28; e.vx = Math.cos(e.aim) * 230; e.vy = Math.sin(e.aim) * 230; }
    } else if (e.phase === 'slash') {
      drift(e, world, dt, e.vx, e.vy, 0); contact(e, player);
      if (e.pt <= 0) { e.phase = 'show'; e.pt = 1.6 + Math.random(); e.vx *= 0.2; e.vy *= 0.2; }
    }
  },
};

// walk along the floor: only where there is floor ahead and no wall
function walk(e, world, vx, dt) {
  const nx = e.x + vx * dt, ahead = nx + Math.sign(vx) * (e.r + 1);
  if (solidAt(world, ahead, e.y)) return 'wall';
  if (!solidAt(world, ahead, e.y + e.r + 3)) return 'edge';
  e.x = nx; return 'ok';
}

Object.assign(NEW, {
  // a hulking shadow: lumbers toward the flame; paws the floor (a tell), then charges along it.
  // A wall stops it dead and leaves it dazed (it takes double harm); an edge only stops it.
  brute(e, dt, ctx) {
    const { player, world } = ctx, dx = player.x - e.x, dy = player.y - e.y;
    if (e.daze > 0) { e.charge = 0; return; }
    if (e.charge > 0) {
      e.charge -= dt;
      const r = walk(e, world, e.face * 175, dt);
      if (r === 'wall') { e.charge = 0; e.daze = 1.8; e.cd = 2; ev(ctx, 'bruteWall', e); }
      else if (r === 'edge' || e.charge <= 0) { e.charge = 0; e.cd = 1.4; }
      if (Math.hypot(dx, dy) < e.r + 4) player.hurt(1);
      return;
    }
    if (e.tell > 0) { e.tell -= dt; if (e.tell <= 0) { e.charge = 1.4; ev(ctx, 'bruteGo', e); } return; }
    e.cd -= dt;
    if (Math.abs(dy) < 20 && Math.abs(dx) < 120 && !player.dead) {
      e.face = dx > 0 ? 1 : -1;
      if (e.cd <= 0 && lineOfSight(world, e.x, e.y - 2, player.x, player.y)) { e.tell = 0.65; ev(ctx, 'bruteTell', e); return; }
      walk(e, world, e.face * 14, dt);
    } else walk(e, world, Math.sin(e.t * 0.4) * 8, dt);
    e.x += e.kx * dt * 2; e.kx = e.ky = 0;
    contact(e, player);
  },
  // a squat shadow with a mouth to the sky: it swells (a tell), then coughs three burning globs
  // that land round the flame and leave fire on the floor for a moment
  mortar(e, dt, ctx) {
    const { player, world, combat } = ctx, dx = player.x - e.x, dy = player.y - e.y, d = Math.hypot(dx, dy);
    e.face = dx > 0 ? 1 : -1;
    if (e.tell > 0) {
      e.tell -= dt;
      if (e.tell <= 0) {
        for (const o of [-26, 0, 26]) {
          const tx = player.x + o + (Math.random() - 0.5) * 8, T = 1.0 + Math.abs(o) / 200, vx = (tx - e.x) / T, vy = (player.y + 4 - (e.y - 6)) / T - 0.5 * 160 * T;
          combat.spawnHostile(e.x, e.y - 6, vx, vy, true);
          const s = combat.shots[combat.shots.length - 1]; s.ember = true;
          s.onLand = (q) => {
            const tx2 = Math.floor(q.x / TS), ty2 = -Math.floor(q.y / TS) - 1;
            if (isSolid(world.get(tx2, ty2)) && !isSolid(world.get(tx2, ty2 + 1)) && ctx.hazard) ctx.hazard({ kind: 'fire', x: q.x, y: -(ty2 + 1) * TS, w: 16, life: 2.4 });
          };
        }
        e.cd = 3.2; e.shot = 0.3; ev(ctx, 'mortar', e);
      }
    } else {
      e.cd -= dt;
      if (e.cd <= 0 && d < 150 && d > 24 && !player.dead) e.tell = 0.8;
    }
    e.shot = Math.max(0, (e.shot || 0) - dt);
    contact(e, player);
  },
  // a pale sucking worm: drifts after the flame; touching it, it clings on - the flame slows and
  // loses a pip now and then until a dash (or the sparks) tear it away
  leech(e, dt, ctx) {
    const { player, world } = ctx, dx = player.x - e.x, dy = player.y - e.y, d = Math.hypot(dx, dy) || 1;
    if (e.latched) {
      if (player.dashing || player.dead) { e.latched = false; e.stagger = 0.9; e.kx = -player.dx * 160; e.ky = -player.dy * 160; e.hp -= 1; ev(ctx, 'unlatch', e); return; }
      e.x = player.x + Math.cos(e.t * 3) * 3; e.y = player.y - 3 + Math.sin(e.t * 4) * 2;
      const k = Math.pow(0.12, dt); player.vx *= k; player.vy *= k;
      e.drain = (e.drain || 0) + dt;
      if (e.drain > 2.4) { e.drain = 0; player.hurt(1); }
      return;
    }
    e.cd -= dt;
    const sp = d < 110 && !player.dead ? 62 : 0, wig = Math.sin(e.t * 9) * 18;
    drift(e, world, dt, dx / d * sp - dy / d * wig * 0.3, dy / d * sp + dx / d * wig * 0.3, 3);
    if (d < 7 && e.cd <= 0 && !player.dashing && !player.dead) { e.latched = true; e.drain = 0; e.cd = 1.5; ev(ctx, 'latch', e); }
  },
  // a robed shadow with a lantern of cold light: keeps its distance, binds wards on the shadows
  // round it (threads of light show who), throws a slow seeking orb, and blinks away if crowded
  warden(e, dt, ctx) {
    const { player, world, combat } = ctx, dx = player.x - e.x, dy = player.y - e.y, d = Math.hypot(dx, dy) || 1;
    e.cd -= dt; e.blinkCd -= dt; e.orbCd -= dt;
    if (d < 34 && e.blinkCd <= 0 && !player.dead) { // too close: away to another spot near home
      for (let k = 0; k < 12; k++) {
        const a = Math.random() * 6.28, r = 40 + Math.random() * 40, x = e.hx + Math.cos(a) * r, y = e.hy + Math.sin(a) * r * 0.6;
        if (!solidAt(world, x, y) && !solidAt(world, x + 5, y) && !solidAt(world, x - 5, y) && Math.hypot(x - player.x, y - player.y) > 50) { ev(ctx, 'blink', e); e.x = x; e.y = y; e.vx = e.vy = 0; e.blinkCd = 3; ev(ctx, 'blink', e); break; }
      }
    }
    if (e.tell > 0) {
      e.tell -= dt;
      if (e.tell <= 0) { for (const o of e.bind || []) if (o.alive) { o.ward = Math.max(o.ward || 0, 2); } ev(ctx, 'ward', e); e.bind = null; e.cd = 5; }
    } else if (e.cd <= 0 && ctx.foes) {
      e.bind = ctx.foes.filter(o => o !== e && o.alive && !o.prop && o.kind !== 'warden' && !(o.ward > 0) && Math.hypot(o.x - e.x, o.y - e.y) < 100).slice(0, 3);
      if (e.bind.length) e.tell = 0.8; else e.cd = 1;
    }
    if (e.orbCd <= 0 && d < 140 && !player.dead && lineOfSight(world, e.x, e.y, player.x, player.y)) {
      combat.spawnHostile(e.x, e.y, dx / d * 45, dy / d * 45, false);
      e.orb = combat.shots[combat.shots.length - 1]; e.orb.orb = true; e.orbT = 2.2; e.orbCd = 3.4;
    }
    if (e.orb && e.orbT > 0) { // the orb seeks, gently
      e.orbT -= dt;
      const o = e.orb, ox = player.x - o.x, oy = player.y - o.y, od = Math.hypot(ox, oy) || 1;
      if (!combat.shots.includes(o) || !o.hostile) e.orb = null;
      else { o.vx += (ox / od * 60 - o.vx) * Math.min(1, dt * 1.6); o.vy += (oy / od * 60 - o.vy) * Math.min(1, dt * 1.6); }
    }
    const keep = d < 60 ? -30 : d > 100 ? 18 : 0;
    drift(e, world, dt, dx / d * keep + Math.sin(e.t * 0.9) * 10, dy / d * keep + Math.cos(e.t * 1.3) * 8 + (e.hy - e.y) * 0.5, 2);
    contact(e, player);
  },
  // a floating spiked seed of shadow: bobs in place; when the flame comes near it arms (blinks,
  // ticks) and bursts. A spark sets it off early - and its burst hurts shadows too
  mine(e, dt, ctx) {
    const { player } = ctx, d = Math.hypot(player.x - e.x, player.y - e.y);
    e.y = e.hy + Math.sin(e.t * 2 + e.hx) * 2;
    if (e.armed > 0) { e.armed -= dt; if (e.armed <= 0) { e.hp = 0; e.alive = false; e.burst = true; } return; }
    if (d < 34 && !player.dead) { e.armed = 0.9; ev(ctx, 'arm', e); }
  },
});

export function rayLen(world, x, y, a, max) {
  for (let d = 6; d < max; d += 3) if (solidAt(world, x + Math.cos(a) * d, y + Math.sin(a) * d)) return d;
  return max;
}
