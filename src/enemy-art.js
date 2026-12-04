// Pixel art for shadow creatures, sparks, globs and drops. Bodies are drawn in the lit pass,
// eyes / sparks / drops in the emissive pass so they glow in the dark.
import { art } from './sprites.js';

const B = { k: [14, 8, 26], d: [34, 18, 58], m: [62, 34, 96], r: [104, 64, 150] };
const WHITE = [255, 250, 255];
const flashKey = (key) => Object.fromEntries(Object.entries(key).map(([k, v]) => [k, v ? WHITE : v]));

const FLYER = [
  ['r.........r', 'mr.......rm', 'kmr.ddd.rmk', '.kmdmmmdmk.', '..kmmmmmk..', '...kmmmk...', '....kmk....', '...k...k...', '...........'],
  ['...........', '...........', '...rdddr...', '.rmdmmmdmr.', 'rmkmmmmmkmr', 'k..kmmmk..k', '....kmk....', '...k...k...', '...........'],
];
const FLYER_EYES = [[4, 3], [6, 3]];
const CRAWLER = [
  ['..rrrrr..', '.rmmmmmr.', 'rmdmdmdmr', 'kdkdkdkdk', 'k.k.k.k.k', '.........'],
  ['..rrrrr..', '.rmmmmmr.', 'rmdmdmdmr', 'kdkdkdkdk', '.k.k.k.k.', '.........'],
];
const SPITTER = [
  ['...rrrr...', '..rmmmmr..', '.rmmmmmmr.', '.rmdddmmr.', 'rmmd..dmmr', 'rmmdddmmmr', '.rmmmmmmr.', '.kdmmmmdk.', 'kkdkddkdkk', '.k.k..k.k.'],
  ['..rrrrrr..', '.rmmmmmmr.', 'rmmmmmmmmr', 'rmmddddmmr', 'rmd....dmr', 'rmmddddmmr', 'rmmmmmmmmr', '.kdmmmmdk.', 'kkdkddkdkk', '.k.k..k.k.'],
];

function body(id, rows, flash) { return art(id + (flash ? ':f' : ''), rows, flash ? flashKey(B) : B); }

export function drawEnemyBase(ctx, e, cam, t) {
  if (!e.alive) return;
  const x = Math.round(e.x - cam.x), y = Math.round(e.y - cam.y), f = e.flash > 0;
  if (e.kind === 'flyer') {
    const fr = Math.floor(e.t * 8) % 2;
    ctx.drawImage(body('fly' + fr, FLYER[fr], f), x - 5, y - 4);
  } else if (e.kind === 'crawler') {
    const fr = Math.floor(e.t * 6) % 2, [nx, ny] = e.n;
    ctx.save(); ctx.translate(x, y);
    ctx.rotate(Math.atan2(nx, -ny)); // feet toward the surface
    ctx.drawImage(body('cr' + fr, CRAWLER[fr], f), -4, -3);
    ctx.restore();
  } else if (e.kind === 'spitter') {
    const fr = e.cd < 0.5 || e.shot > 0 ? 1 : 0;
    ctx.drawImage(body('sp' + fr, SPITTER[fr], f), x - 5, y - 6);
  }
}

const eye = (ctx, x, y, c, a = 1) => { ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${a})`; ctx.fillRect(x, y, 1, 1); };

export function drawEnemyEmit(ctx, e, cam, t) {
  if (!e.alive) return;
  const x = Math.round(e.x - cam.x), y = Math.round(e.y - cam.y);
  if (e.kind === 'flyer') {
    const blink = Math.sin(e.t * 2.3) > -0.95;
    if (blink) for (const [ex, ey] of FLYER_EYES) eye(ctx, x - 5 + ex, y - 4 + ey, [255, 80, 200]);
  } else if (e.kind === 'crawler') {
    const [nx, ny] = e.n;
    eye(ctx, x - ny * 3 - nx, y - nx * 0 + ny, [90, 240, 230]);
  } else if (e.kind === 'spitter') {
    const c = e.aim ? [255, 210, 90] : [200, 120, 255];
    eye(ctx, x - 1, y - 2, c); eye(ctx, x, y - 2, c);
    if (e.cd < 0.5) { ctx.fillStyle = 'rgba(200,90,255,0.6)'; ctx.fillRect(x - 1, y - 1, 3, 2); }
  }
}

export function drawShots(ctx, combat, cam, t) {
  for (const s of combat.shots) {
    const x = Math.round(s.x - cam.x), y = Math.round(s.y - cam.y);
    if (s.hostile) {
      ctx.fillStyle = 'rgb(120,40,170)'; ctx.fillRect(x - 1, y - 1, 3, 3);
      ctx.fillStyle = 'rgb(230,120,255)'; ctx.fillRect(x - 1, y - 1, 2, 2);
      ctx.fillStyle = 'rgba(200,80,255,0.4)'; ctx.fillRect(x - Math.round(s.vx * 0.02), y - Math.round(s.vy * 0.02), 2, 2);
    } else {
      const tx = Math.round(s.vx * 0.015), ty = Math.round(s.vy * 0.015);
      ctx.fillStyle = 'rgba(255,170,60,0.5)'; ctx.fillRect(x - tx, y - ty, 1, 1); ctx.fillRect(x - (tx >> 1), y - (ty >> 1), 1, 1);
      ctx.fillStyle = 'rgb(255,240,180)'; ctx.fillRect(x, y, 2, 2);
    }
  }
}

export function drawPickups(ctx, combat, cam, t) {
  for (const k of combat.pickups) {
    const x = Math.round(k.x - cam.x), y = Math.round(k.y - cam.y + Math.sin(t * 4 + k.x) * 1);
    if (k.kind === 'spark') {
      const tw = Math.sin(t * 9 + k.x * 3) > 0;
      ctx.fillStyle = 'rgb(255,230,120)'; ctx.fillRect(x, y, 1, 1);
      ctx.fillStyle = tw ? 'rgba(255,200,80,0.8)' : 'rgba(255,200,80,0.35)';
      ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y - 1, 1, 3);
    } else {
      ctx.fillStyle = 'rgb(255,90,80)'; ctx.fillRect(x - 1, y - 1, 3, 3); ctx.fillRect(x, y - 3, 1, 2);
      ctx.fillStyle = 'rgb(255,220,160)'; ctx.fillRect(x, y - 1, 1, 1);
    }
  }
}

// small lights for the light map / glows
export function combatLights(combat, enemies) {
  const out = [];
  for (const s of combat.shots) out.push({ x: s.x, y: s.y, rgb: s.hostile ? [0.5, 0.2, 0.7] : [0.9, 0.6, 0.25], r: 6, noMap: true });
  for (const e of enemies) if (e.alive && e.kind === 'spitter' && e.aim) out.push({ x: e.x, y: e.y - 2, rgb: [0.4, 0.25, 0.1], r: 5, noMap: true });
  return out;
}

// ---- Паучиха-Тень ----
const line = (ctx, x0, y0, x1, y1, c) => {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0; ctx.fillStyle = c;
  for (let i = 0; i <= n; i++) ctx.fillRect(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), 1, 1);
};
export function drawBossBase(ctx, b, cam, t) {
  if (!b.alive) return;
  const sh = b.shake > 0 ? Math.round(Math.sin(t * 60) * 1.5) : 0;
  const x = Math.round(b.x - cam.x) + sh, y = Math.round(b.y - cam.y);
  const ceil = Math.round(-(b.arena.y1 + 1) * 8 - cam.y);
  line(ctx, x, ceil, x, y - 8, 'rgba(200,190,230,0.55)'); // the thread
  const f = b.flash > 0;
  const K = f ? '#fff' : 'rgb(12,6,22)', D = f ? '#fff' : 'rgb(36,18,60)', M = f ? '#fff' : 'rgb(70,36,104)', H = f ? '#fff' : 'rgb(120,74,170)';
  // legs: 4 per side, two segments each, scuttling
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
    const ph = t * (b.state === 'down' ? 2 : 6) + i * 1.3 + (s > 0 ? 0.6 : 0);
    const bx = x + s * 6, by = y - 2 + i * 2;
    const kx = bx + s * (10 + i), ky = by - 8 + i * 3 + Math.round(Math.sin(ph) * 2);
    const fx = kx + s * (5 + i), fy = ky + 12 + Math.round(Math.cos(ph) * 2);
    line(ctx, bx, by, kx, ky, D); line(ctx, kx, ky, fx, fy, D); line(ctx, bx, by - 1, kx, ky - 1, M);
    ctx.fillStyle = H; ctx.fillRect(kx, ky - 1, 1, 1);
  }
  // abdomen (big, round, with a pale mark) and head
  for (let j = -9; j <= 9; j++) for (let i = -11; i <= 11; i++) {
    const d = (i * i) / 121 + (j * j) / 81; if (d > 1) continue;
    ctx.fillStyle = d > 0.8 ? K : (i + j < -6 ? M : D); ctx.fillRect(x + i, y - 12 + j, 1, 1);
  }
  ctx.fillStyle = f ? '#fff' : 'rgb(150,60,180)';
  ctx.fillRect(x - 1, y - 18, 3, 7); ctx.fillRect(x - 3, y - 14, 7, 2);
  for (let j = -4; j <= 4; j++) for (let i = -6; i <= 6; i++) {
    if ((i * i) / 36 + (j * j) / 16 > 1) continue;
    ctx.fillStyle = j < -1 ? M : D; ctx.fillRect(x + i, y + 2 + j, 1, 1);
  }
  // fangs
  ctx.fillStyle = f ? '#fff' : 'rgb(220,210,240)'; ctx.fillRect(x - 3, y + 6, 1, 3); ctx.fillRect(x + 3, y + 6, 1, 3);
}

export function drawBossEmit(ctx, b, cam, t) {
  if (!b.alive) return;
  const sh = b.shake > 0 ? Math.round(Math.sin(t * 60) * 1.5) : 0;
  const x = Math.round(b.x - cam.x) + sh, y = Math.round(b.y - cam.y);
  const tell = b.state === 'tell';
  const c = tell ? 'rgb(255,240,255)' : b.phase === 3 ? 'rgb(255,80,120)' : 'rgb(255,90,210)';
  for (const [ex, ey] of [[-3, 0], [3, 0], [-1, -1], [1, -1], [-4, 2], [4, 2], [-2, 2], [2, 2]]) { ctx.fillStyle = c; ctx.fillRect(x + ex, y + 1 + ey, 1, 1); }
  if (tell) { ctx.fillStyle = 'rgba(255,120,230,0.35)'; ctx.fillRect(x - 6, y - 1, 13, 6); }
}

export function bossLights(b) {
  if (!b || !b.alive) return [];
  const tell = b.state === 'tell';
  return [{ x: b.x, y: b.y + 2, rgb: tell ? [0.9, 0.4, 0.8] : [0.5, 0.15, 0.45], r: tell ? 22 : 14, noMap: true }];
}
