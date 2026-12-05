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
// moth: pale dusty wings (two frames), a dark body; tiny but glows faintly. 7x5
const MOTH = [
  ['p.....p', 'Pp.k.pP', '.Ppkpp.', '..pkp..', '...k...'],
  ['.......', 'PPpkpPP', '.ppkpp.', '...k...', '...k...'],
];
const MKEY = { p: [150, 130, 200], P: [196, 180, 236], k: [26, 14, 40] };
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
  } else if (e.kind === 'moth') {
    const fr = Math.floor(e.t * 14 + e.hx) % 2;
    ctx.drawImage(art('moth' + fr + (f ? 'f' : ''), MOTH[fr], f ? flashKey(MKEY) : MKEY), x - 3, y - 2);
  }
}

// pink flames licking a burning shadow (emissive)
function drawBurn(ctx, e, x, y, t) {
  if (!(e.burn > 0)) return;
  const r = e.r || 4;
  for (let i = 0; i < 4; i++) {
    const a = t * 7 + i * 1.7 + e.x * 0.1, fx = x + Math.round(Math.sin(a) * r * 0.8), fy = y - Math.round(((t * 9 + i * 0.37) % 1) * (r + 3));
    ctx.fillStyle = i % 2 ? 'rgba(255,120,190,0.9)' : 'rgba(255,220,240,0.85)'; ctx.fillRect(fx, fy, 1, 2);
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
  } else if (e.kind === 'moth') {
    eye(ctx, x - 1, y - 1, [120, 255, 230], 0.9); eye(ctx, x + 1, y - 1, [120, 255, 230], 0.9);
    if (Math.sin(e.t * 5 + e.hx) > 0.6) eye(ctx, x + Math.round(Math.sin(e.t * 3) * 3), y + 3, [230, 210, 255], 0.5); // wing dust
  }
  drawBurn(ctx, e, x, y, t);
}

export function drawShots(ctx, combat, cam, t) {
  for (const s of combat.shots) {
    const x = Math.round(s.x - cam.x), y = Math.round(s.y - cam.y);
    if (s.hostile && s.feather) { // a black feather with a magenta edge, pointing along its flight
      const d = Math.hypot(s.vx, s.vy) || 1, ux = s.vx / d, uy = s.vy / d;
      for (let k = -3; k <= 2; k++) { ctx.fillStyle = k === 2 ? 'rgb(255,120,220)' : k < -1 ? 'rgb(90,40,120)' : 'rgb(30,14,50)'; ctx.fillRect(Math.round(x + ux * k), Math.round(y + uy * k), 1, 1); }
      ctx.fillStyle = 'rgba(255,90,210,0.6)'; ctx.fillRect(Math.round(x - uy), Math.round(y + ux), 1, 1); ctx.fillRect(Math.round(x + uy), Math.round(y - ux), 1, 1);
    } else if (s.hostile) {
      ctx.fillStyle = 'rgb(120,40,170)'; ctx.fillRect(x - 1, y - 1, 3, 3);
      ctx.fillStyle = 'rgb(230,120,255)'; ctx.fillRect(x - 1, y - 1, 2, 2);
      ctx.fillStyle = 'rgba(200,80,255,0.4)'; ctx.fillRect(x - Math.round(s.vx * 0.02), y - Math.round(s.vy * 0.02), 2, 2);
    } else {
      const tx = Math.round(s.vx * 0.015), ty = Math.round(s.vy * 0.015);
      ctx.fillStyle = s.pink ? 'rgba(255,90,170,0.6)' : 'rgba(255,170,60,0.5)'; ctx.fillRect(x - tx, y - ty, 1, 1); ctx.fillRect(x - (tx >> 1), y - (ty >> 1), 1, 1);
      ctx.fillStyle = s.pink ? 'rgb(255,215,240)' : 'rgb(255,240,180)'; ctx.fillRect(x, y, 2, 2);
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
  for (const s of combat.shots) out.push({ x: s.x, y: s.y, rgb: s.hostile ? [0.5, 0.2, 0.7] : s.pink ? [0.95, 0.35, 0.65] : [0.9, 0.6, 0.25], r: 6, noMap: true });
  for (const e of enemies) if (e.alive && e.burn > 0) out.push({ x: e.x, y: e.y, rgb: [0.8, 0.25, 0.5], r: 10, noMap: true });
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
  if (b.kind === 'raven') return drawRavenBase(ctx, b, cam, t);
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
  if (b.kind === 'raven') return drawRavenEmit(ctx, b, cam, t);
  const sh = b.shake > 0 ? Math.round(Math.sin(t * 60) * 1.5) : 0;
  const x = Math.round(b.x - cam.x) + sh, y = Math.round(b.y - cam.y);
  const tell = b.state === 'tell';
  const c = tell ? 'rgb(255,240,255)' : b.phase === 3 ? 'rgb(255,80,120)' : 'rgb(255,90,210)';
  for (const [ex, ey] of [[-3, 0], [3, 0], [-1, -1], [1, -1], [-4, 2], [4, 2], [-2, 2], [2, 2]]) { ctx.fillStyle = c; ctx.fillRect(x + ex, y + 1 + ey, 1, 1); }
  if (tell) { ctx.fillStyle = 'rgba(255,120,230,0.35)'; ctx.fillRect(x - 6, y - 1, 13, 6); }
  drawBurn(ctx, b, x, y, t);
}

export function bossLights(b) {
  if (!b || !b.alive) return [];
  if (b.kind === 'raven') return [{ x: b.x + b.face * 9, y: b.y - 5, rgb: b.state === 'tell' ? [0.4, 0.9, 1] : [0.2, 0.5, 0.6], r: b.state === 'tell' ? 26 : 14, noMap: true }];
  const tell = b.state === 'tell';
  return [{ x: b.x, y: b.y + 2, rgb: tell ? [0.9, 0.4, 0.8] : [0.5, 0.15, 0.45], r: tell ? 22 : 14, noMap: true }];
}

// ---- Ворон-Тень ----
// procedural: a heavy body, a wedge tail, two big wings whose spread flaps (raised high during a
// tell, folded back in a dive), ragged primary feathers with a magenta sheen, a hooked beak.
function ravenWing(ctx, x, y, f, ang, span, C) {
  // a fan of long feathers from the shoulder (x,y): leading edge on top (moonlit rim),
  // primaries longest at the tip, short secondaries at the back. ang = lift, f = side
  for (let k = 8; k >= 0; k--) {
    const a = ang - k * 0.15, len = span * (k < 3 ? 0.8 + k * 0.1 : 1.05 - (k - 3) * 0.08);
    const ex = x + f * Math.cos(a) * len, ey = y - Math.sin(a) * len;
    const c = k === 0 ? C.R : k % 2 ? C.K : C.D;
    line(ctx, x, y, ex, ey, c); line(ctx, x, y + 1, ex, ey + 1, k === 0 ? C.M : C.K); line(ctx, x - f, y + 1, ex - f, ey + 1, C.D);
    if (k >= 2 && k <= 5) { ctx.fillStyle = C.H; ctx.fillRect(Math.round(ex), Math.round(ey), 1, 1); } // magenta sheen at the tips
  }
}
function drawRavenBase(ctx, b, cam, t) {
  const sh = b.shake > 0 ? Math.round(Math.sin(t * 60) * 1.5) : 0;
  const x = Math.round(b.x - cam.x) + sh, y = Math.round(b.y - cam.y), f = b.face;
  const fl = b.flash > 0, W = '#fff';
  const C = { K: fl ? W : 'rgb(10,6,20)', D: fl ? W : 'rgb(32,20,56)', M: fl ? W : 'rgb(66,44,104)', R: fl ? W : 'rgb(150,128,200)', H: fl ? W : 'rgb(230,90,200)' };
  // wing beat: flapping while circling, raised high in a tell, swept back in a dive
  const flap = b.state === 'tell' ? 1.25 : b.state === 'dive' ? 0.1 : Math.sin(t * (b.gust > 0 ? 16 : 6)) * 0.85 + 0.2;
  const span = b.state === 'dive' ? 22 : 30;
  ravenWing(ctx, x - f * 4, y - 4, -f, flap * 0.85 + 0.15, span - 4, { ...C, R: C.M });  // far wing, behind
  // tail: a wedge of long feathers
  for (let k = -3; k <= 3; k++) { line(ctx, x - f * 10, y + 1, x - f * (24 - Math.abs(k) * 1.5), y + 3 + k * 2, Math.abs(k) === 3 ? C.D : C.K); }
  // body: a heavy oval with a moonlit back
  for (let j = -7; j <= 7; j++) for (let i = -13; i <= 13; i++) {
    const d = (i * i) / 169 + (j * j) / 49; if (d > 1) continue;
    const rim = j < -4 && d > 0.6;
    ctx.fillStyle = rim ? C.R : d > 0.78 ? C.K : (j < -2 ? C.M : C.D); ctx.fillRect(x + i, y + j, 1, 1);
  }
  // head, ruff and hooked beak
  const hx = x + f * 12, hy = y - 6;
  for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) {
    const d = i * i + j * j; if (d > 26) continue;
    ctx.fillStyle = d > 18 && j < 0 ? C.R : j < -1 ? C.M : C.D; ctx.fillRect(hx + i, hy + j, 1, 1);
  }
  for (let k = 0; k < 6; k++) { ctx.fillStyle = k < 2 ? 'rgb(70,60,90)' : fl ? W : 'rgb(210,200,230)'; ctx.fillRect(hx + f * (5 + k), hy + (k > 3 ? 1 : 0), 1, k < 4 ? 2 : 1); }
  ctx.fillStyle = fl ? W : 'rgb(210,200,230)'; ctx.fillRect(hx + f * 10, hy + 2, 1, 1);
  // talons
  ctx.fillStyle = fl ? W : 'rgb(130,110,150)';
  for (const o of [-3, 2]) { ctx.fillRect(x + o, y + 7, 1, 3); ctx.fillRect(x + o + f, y + 9, 1, 1); }
  ravenWing(ctx, x + f * 2, y - 5, f, flap, span, C); // near wing, in front
}
function drawRavenEmit(ctx, b, cam, t) {
  const sh = b.shake > 0 ? Math.round(Math.sin(t * 60) * 1.5) : 0;
  const x = Math.round(b.x - cam.x) + sh, y = Math.round(b.y - cam.y), f = b.face;
  const tell = b.state === 'tell', hx = x + f * 14, hy = y - 8;
  const c = tell ? 'rgb(230,255,255)' : b.phase === 3 ? 'rgb(255,90,150)' : 'rgb(110,240,255)';
  ctx.fillStyle = c; ctx.fillRect(hx, hy, 2, 1); ctx.fillRect(hx + f, hy - 1, 1, 1);
  if (tell) { ctx.fillStyle = 'rgba(120,240,255,0.35)'; ctx.fillRect(hx - 3, hy - 3, 7, 6); }
  if (b.state === 'dive') { // streaks behind a diving raven
    const d = Math.hypot(b.vx, b.vy) || 1;
    for (let k = 0; k < 5; k++) { ctx.fillStyle = `rgba(200,120,255,${0.5 - k * 0.09})`; ctx.fillRect(Math.round(x - b.vx / d * (14 + k * 5)), Math.round(y - b.vy / d * (14 + k * 5)) + (k % 2 ? 4 : -4), 3, 1); }
  }
  drawBurn(ctx, b, x, y, t);
}
