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

// cog: a little brass gear with one shadow eye; 8 turning frames, cached (white when hit)
const cogCache = new Map();
function cogFrame(f, flash) {
  const k = f + (flash ? 'f' : ''); let c = cogCache.get(k);
  if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = 13;
  const g = c.getContext('2d'), C = [[40, 24, 14], [110, 70, 26], [176, 126, 46], [236, 196, 100]];
  for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) {
    const r = Math.hypot(i, j), a = Math.atan2(j, i) - f / 8 * (Math.PI / 4);
    const ph = ((a / (Math.PI / 4)) % 1 + 1) % 1, tooth = ph > 0.25 && ph < 0.75;
    if (r > 6.2 || (r > 4.6 && !tooth)) continue;
    const lit = -(i + j) / 8;
    let col = r > 4.6 ? C[lit > 0 ? 3 : 2] : r > 3.6 ? C[1] : C[lit > 0.1 ? 3 : lit > -0.3 ? 2 : 1];
    if (r < 2.2) col = [16, 8, 26];
    g.fillStyle = `rgb(${flash ? '255,250,255' : col.join(',')})`; g.fillRect(6 + i, 6 + j, 1, 1);
  }
  cogCache.set(k, c);
  return c;
}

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
  } else if (e.kind === 'prism') {
    // a faceted blue diamond, slowly turning (the facets' light shifts)
    const ph = Math.floor(e.t * 4) % 4, H = 7, jit = e.tell > 0 ? Math.round(Math.sin(t * 60)) : 0;
    for (let j = -H; j <= H; j++) {
      const half = Math.round((H - Math.abs(j)) * 0.6);
      for (let i = -half; i <= half; i++) {
        const facet = (i + half + ph) % 4;
        const c = f ? '#fff' : i === -half || i === half ? 'rgb(20,16,64)' : facet === 0 ? 'rgb(170,240,255)' : facet === 1 ? 'rgb(92,200,232)' : facet === 2 ? 'rgb(46,74,176)' : 'rgb(60,120,200)';
        ctx.fillStyle = c; ctx.fillRect(x + i + jit, y + j, 1, 1);
      }
    }
  } else if (e.kind === 'cog') {
    const sp = e.wind > 0 ? 30 : e.lunge > 0 ? 20 : 6;
    e.rot = (e.rot || 0) + sp * (1 / 60);
    const fr = Math.floor(e.rot) % 8;
    const jit = e.wind > 0 ? Math.round(Math.sin(t * 70)) : 0;
    ctx.drawImage(cogFrame(fr, f), x - 6 + jit, y - 6);
  } else if (e.kind === 'moth') {
    const fr = Math.floor(e.t * 14 + e.hx) % 2;
    ctx.drawImage(art('moth' + fr + (f ? 'f' : ''), MOTH[fr], f ? flashKey(MKEY) : MKEY), x - 3, y - 2);
  } else if (NEW_BASE[e.kind]) NEW_BASE[e.kind](ctx, e, x, y, t, f);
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
  } else if (e.kind === 'prism') {
    const k = e.tell > 0 ? 0.9 : 0.35 + 0.15 * Math.sin(e.t * 3);
    ctx.fillStyle = `rgba(200,250,255,${k})`; ctx.fillRect(x, y - 1, 1, 3); ctx.fillRect(x - 1, y, 3, 1);
    if (e.tell > 0) { ctx.fillStyle = 'rgba(140,230,255,0.3)'; ctx.fillRect(x - 4, y - 6, 9, 13); }
  } else if (e.kind === 'cog') {
    const c = e.wind > 0 ? [255, 240, 160] : [200, 110, 255];
    eye(ctx, x, y, c); eye(ctx, x - 1, y, c, 0.6);
    if (e.wind > 0) { ctx.fillStyle = 'rgba(255,220,120,0.35)'; ctx.fillRect(x - 2, y - 2, 5, 5); }
  } else if (e.kind === 'moth') {
    eye(ctx, x - 1, y - 1, [120, 255, 230], 0.9); eye(ctx, x + 1, y - 1, [120, 255, 230], 0.9);
    if (Math.sin(e.t * 5 + e.hx) > 0.6) eye(ctx, x + Math.round(Math.sin(e.t * 3) * 3), y + 3, [230, 210, 255], 0.5); // wing dust
  } else if (NEW_EMIT[e.kind]) NEW_EMIT[e.kind](ctx, e, x, y, t, cam);
  if (e.ward > 0 && !e.hidden) { // a ward: a ring of cold blue light, one bright notch per blow it can take
    const R = (e.r || 4) + 2, n = 14;
    for (let i = 0; i < n; i++) { const a = i / n * 6.283 + t * 1.5; ctx.fillStyle = `rgba(140,220,255,${0.35 + 0.25 * Math.sin(t * 5 + i)})`; ctx.fillRect(Math.round(x + Math.cos(a) * R), Math.round(y + Math.sin(a) * R), 1, 1); }
    for (let k = 0; k < e.ward; k++) eye(ctx, x - e.ward + 1 + k * 2, y - R - 2, [200, 240, 255]);
  }
  if (e.stagger > 0 && !e.hidden) { const a = t * 9; eye(ctx, x + Math.round(Math.cos(a) * 5), y - (e.r || 4) - 3 + Math.round(Math.sin(a) * 1.5), [255, 240, 150]); eye(ctx, x - Math.round(Math.cos(a) * 5), y - (e.r || 4) - 3 - Math.round(Math.sin(a) * 1.5), [255, 240, 150]); }
  drawBurn(ctx, e, x, y, t);
}

export function drawShots(ctx, combat, cam, t) {
  for (const s of combat.shots) {
    const x = Math.round(s.x - cam.x), y = Math.round(s.y - cam.y);
    if (s.hostile && s.feather) { // a black feather with a magenta edge, pointing along its flight
      const d = Math.hypot(s.vx, s.vy) || 1, ux = s.vx / d, uy = s.vy / d;
      for (let k = -3; k <= 2; k++) { ctx.fillStyle = k === 2 ? 'rgb(255,120,220)' : k < -1 ? 'rgb(90,40,120)' : 'rgb(30,14,50)'; ctx.fillRect(Math.round(x + ux * k), Math.round(y + uy * k), 1, 1); }
      ctx.fillStyle = 'rgba(255,90,210,0.6)'; ctx.fillRect(Math.round(x - uy), Math.round(y + ux), 1, 1); ctx.fillRect(Math.round(x + uy), Math.round(y - ux), 1, 1);
    } else if (s.hostile && s.crystal) { // a crystal splinter along its flight
      const d = Math.hypot(s.vx, s.vy) || 1, ux = s.vx / d, uy = s.vy / d;
      for (let k = -2; k <= 1; k++) { ctx.fillStyle = k === 1 ? 'rgb(240,255,255)' : k === 0 ? 'rgb(120,220,250)' : 'rgb(50,90,190)'; ctx.fillRect(Math.round(x + ux * k), Math.round(y + uy * k), 1, 1); }
    } else if (s.hostile && s.ember) { // a burning glob with a smoky tail
      ctx.fillStyle = 'rgba(120,60,60,0.5)'; ctx.fillRect(x - 1 - Math.round(s.vx * 0.03), y - 1 - Math.round(s.vy * 0.03), 2, 2);
      ctx.fillStyle = 'rgb(255,130,50)'; ctx.fillRect(x - 1, y - 1, 3, 3); ctx.fillStyle = 'rgb(255,240,170)'; ctx.fillRect(x, y - 1, 1, 1);
    } else if (s.hostile && s.orb) { // a slow seeking orb of cold light
      const k = Math.floor(t * 12) % 2;
      ctx.fillStyle = 'rgba(120,200,255,0.35)'; ctx.fillRect(x - 3, y - 3, 7, 7);
      ctx.fillStyle = 'rgb(150,220,255)'; ctx.fillRect(x - 2, y - 2, 5, 5); ctx.fillStyle = 'rgb(240,250,255)'; ctx.fillRect(x - 1 + k, y - 1, 2, 2);
    } else if (s.hostile && s.webby) { // a glob of web: grey-white with loose strands
      ctx.fillStyle = 'rgb(200,192,224)'; ctx.fillRect(x - 1, y - 1, 3, 3); ctx.fillStyle = 'rgb(250,248,255)'; ctx.fillRect(x - 1, y - 1, 1, 1);
      ctx.fillStyle = 'rgba(220,210,250,0.5)'; ctx.fillRect(x - 2 - Math.round(s.vx * 0.02), y - Math.round(s.vy * 0.02), 1, 1);
    } else if (s.hostile && s.tear) { // a black tear with a pale rim, stretched by its fall
      ctx.fillStyle = 'rgba(200,180,255,0.8)'; ctx.fillRect(x - 1, y - 1, 3, 3); ctx.fillRect(x, y - 3, 1, 2);
      ctx.fillStyle = 'rgb(8,2,20)'; ctx.fillRect(x, y, 1, 1);
    } else if (s.hostile && s.cog) { // a spinning brass splinter with a violet spark of shadow
      const a = t * 14 + s.x * 0.1, ux = Math.round(Math.cos(a) * 2), uy = Math.round(Math.sin(a) * 2);
      ctx.fillStyle = 'rgb(150,100,40)'; ctx.fillRect(x - ux, y - uy, 1, 1); ctx.fillRect(x + ux, y + uy, 1, 1);
      ctx.fillStyle = 'rgb(255,220,130)'; ctx.fillRect(x, y, 1, 1);
      ctx.fillStyle = 'rgba(200,110,255,0.7)'; ctx.fillRect(x - Math.round(s.vx * 0.03), y - Math.round(s.vy * 0.03), 1, 1);
    } else if (s.hostile) {
      ctx.fillStyle = 'rgb(120,40,170)'; ctx.fillRect(x - 1, y - 1, 3, 3);
      ctx.fillStyle = 'rgb(230,120,255)'; ctx.fillRect(x - 1, y - 1, 2, 2);
      ctx.fillStyle = 'rgba(200,80,255,0.4)'; ctx.fillRect(x - Math.round(s.vx * 0.02), y - Math.round(s.vy * 0.02), 2, 2);
    } else if (s.lance) { // a star lance: a long white-gold spear with a halo and a sparkling tail
      const d = Math.hypot(s.vx, s.vy) || 1, ux = s.vx / d, uy = s.vy / d;
      for (let k = -9; k <= 2; k++) {
        const xx = Math.round(x + ux * k), yy = Math.round(y + uy * k);
        if (k < -4) { if ((k + Math.floor(t * 30)) % 2) { ctx.fillStyle = 'rgba(255,200,110,0.55)'; ctx.fillRect(xx, yy, 1, 1); } continue; }
        ctx.fillStyle = 'rgba(255,220,140,0.45)'; ctx.fillRect(xx - 1, yy - 1, 3, 3);
        ctx.fillStyle = k >= 1 ? 'rgb(255,255,255)' : 'rgb(255,240,190)'; ctx.fillRect(xx, yy, 1, 1);
      }
    } else if (s.reflect) { // a shot turned back by a dodge: a gold dart with a long tail
      const tx = Math.round(s.vx * 0.02), ty = Math.round(s.vy * 0.02);
      ctx.fillStyle = 'rgba(255,200,80,0.5)'; for (let k = 1; k <= 3; k++) ctx.fillRect(x - Math.round(tx * k / 2), y - Math.round(ty * k / 2), 2, 2);
      ctx.fillStyle = 'rgb(255,250,210)'; ctx.fillRect(x - 1, y - 1, 3, 3); ctx.fillStyle = 'rgb(255,200,90)'; ctx.fillRect(x, y, 1, 1);
    } else {
      const tx = Math.round(s.vx * 0.015), ty = Math.round(s.vy * 0.015), sz = s.child ? 1 : s.hot ? 3 : 2;
      ctx.fillStyle = s.hot ? 'rgba(255,240,170,0.7)' : s.pink ? 'rgba(255,90,170,0.6)' : 'rgba(255,170,60,0.5)'; ctx.fillRect(x - tx, y - ty, 1, 1); ctx.fillRect(x - (tx >> 1), y - (ty >> 1), s.hot ? 2 : 1, s.hot ? 2 : 1);
      ctx.fillStyle = s.hot ? 'rgb(255,255,235)' : s.pink ? 'rgb(255,215,240)' : 'rgb(255,240,180)'; ctx.fillRect(x - (sz > 2 ? 1 : 0), y - (sz > 2 ? 1 : 0), sz, sz);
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
  for (const e of enemies) if (e.alive && e.kind === 'prism') out.push({ x: e.x, y: e.y, rgb: e.tell > 0 ? [0.3, 0.6, 0.8] : [0.12, 0.25, 0.4], r: e.tell > 0 ? 18 : 10, noMap: true });
  for (const e of enemies) if (e.alive && e.kind === 'spitter' && e.aim) out.push({ x: e.x, y: e.y - 2, rgb: [0.4, 0.25, 0.1], r: 5, noMap: true });
  for (const e of enemies) {
    if (!e.alive) continue;
    if (e.kind === 'bloat') out.push({ x: e.x, y: e.y, rgb: e.swell > 0 ? [0.5, 0.8, 0.2] : [0.2, 0.32, 0.08], r: e.swell > 0 ? 22 : 9, noMap: true });
    else if (e.kind === 'geode' || e.kind === 'shardling') out.push({ x: e.x, y: e.y, rgb: [0.35, 0.2, 0.6], r: e.kind === 'geode' ? 14 : 6, noMap: true });
    else if (e.kind === 'sentry' && (e.charge > 0 || e.beam > 0)) {
      out.push({ x: e.x, y: e.y, rgb: [0.5, 0.2, 0.7], r: 12, noMap: true });
      if (e.beam > 0) for (let d = 20; d < e.blen; d += 30) out.push({ x: e.x + Math.cos(e.aim) * d, y: e.y + Math.sin(e.aim) * d, rgb: [0.6, 0.3, 0.8], r: 16, noMap: true });
    } else if (e.kind === 'wraith' && e.alpha > 0.3) out.push({ x: e.x, y: e.y - 2, rgb: [0.25, 0.28, 0.4], r: 12, noMap: true });
    else if (e.kind === 'warden') out.push({ x: e.x + 6, y: e.y - 7, rgb: [0.2, 0.4, 0.6], r: 16, noMap: true });
    else if (e.kind === 'mine' && e.armed > 0) out.push({ x: e.x, y: e.y, rgb: [0.7, 0.15, 0.1], r: 14, noMap: true });
    else if (e.kind === 'mortar' && e.tell > 0) out.push({ x: e.x, y: e.y - 6, rgb: [0.6, 0.3, 0.1], r: 10, noMap: true });
    if (e.ward > 0) out.push({ x: e.x, y: e.y, rgb: [0.15, 0.3, 0.45], r: 10, noMap: true });
  }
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
  if (b.kind === 'keeper') return drawKeeperBase(ctx, b, cam, t);
  if (b.kind === 'serpent') return; // living crystal: drawn whole in the emissive pass
  if (b.kind === 'shade') return drawShadeBase(ctx, b, cam, t);
  const sh = b.shake > 0 ? Math.round(Math.sin(t * 60) * 1.5) : 0;
  const x = Math.round(b.x - cam.x) + sh, y = Math.round(b.y - cam.y);
  const ceil = Math.round(-(b.arena.y1 + 1) * 8 - cam.y);
  if (b.thread) line(ctx, Math.round(b.thread.x - cam.x), Math.round(b.thread.y - cam.y), x, y - 8, 'rgba(220,210,250,0.7)'); // swinging
  else line(ctx, x, ceil, x, y - 8, 'rgba(200,190,230,0.55)'); // the thread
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
  if (b.kind === 'keeper') return drawKeeperEmit(ctx, b, cam, t);
  if (b.kind === 'serpent') return drawSerpentEmit(ctx, b, cam, t);
  if (b.kind === 'shade') return drawShadeEmit(ctx, b, cam, t);
  const sh = b.shake > 0 ? Math.round(Math.sin(t * 60) * 1.5) : 0;
  const x = Math.round(b.x - cam.x) + sh, y = Math.round(b.y - cam.y);
  const tell = b.state === 'tell';
  const c = tell ? 'rgb(255,240,255)' : b.phase >= 3 ? 'rgb(255,80,120)' : 'rgb(255,90,210)';
  for (const [ex, ey] of [[-3, 0], [3, 0], [-1, -1], [1, -1], [-4, 2], [4, 2], [-2, 2], [2, 2]]) { ctx.fillStyle = c; ctx.fillRect(x + ex, y + 1 + ey, 1, 1); }
  if (tell) { ctx.fillStyle = 'rgba(255,120,230,0.35)'; ctx.fillRect(x - 6, y - 1, 13, 6); }
  drawBurn(ctx, b, x, y, t);
}

export function bossLights(b) {
  if (!b || !b.alive) return [];
  if (b.kind === 'keeper') {
    const tell = b.state === 'tell', out = [{ x: b.x, y: b.y, rgb: tell ? [0.9, 0.7, 1] : [0.45, 0.25, 0.7], r: tell ? 36 : 22, noMap: true }];
    for (const h of b.hands) out.push({ x: b.x + Math.cos(h.a) * h.len * 0.9, y: b.y + Math.sin(h.a) * h.len * 0.9, rgb: [0.5, 0.35, 0.15], r: 14, noMap: true, noGlow: true });
    return out;
  }
  if (b.kind === 'serpent' && b.hidden) return b.crack ? [{ x: b.crack.x + b.crack.side * 12, y: b.crack.y, rgb: [0.4, 0.7, 1], r: 26, noMap: true }] : [];
  if (b.kind === 'serpent') {
    const tell = b.state === 'tell', out = [{ x: b.x, y: b.y, rgb: tell ? [0.6, 0.8, 1] : [0.25, 0.45, 0.8], r: tell ? 34 : 22, noMap: true }];
    for (let k = 2; k < b.segs.length; k += 3) out.push({ x: b.segs[k].x, y: b.segs[k].y, rgb: [0.22, 0.4, 0.8], r: 20, noMap: true, noGlow: true });
    return out;
  }
  if (b.kind === 'shade') {
    const out = [{ x: b.x, y: b.y + 2, rgb: [0.35, 0.45, 0.9], r: b.state === 'tell' ? 26 : 16, noMap: true }];
    if (b.beam) for (let s = 40; s < (b.beam.len || 300); s += 60) out.push({ x: b.x + Math.cos(b.beam.a) * s, y: b.y + Math.sin(b.beam.a) * s, rgb: [0.45, 0.2, 0.7], r: 18, noMap: true, noGlow: true });
    for (const h of b.hands) if (h.t >= 0) out.push({ x: h.x, y: h.y - 20, rgb: [0.4, 0.2, 0.7], r: 16, noMap: true, noGlow: true });
    return out;
  }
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
  const c = tell ? 'rgb(230,255,255)' : b.phase >= 3 ? 'rgb(255,90,150)' : 'rgb(110,240,255)';
  ctx.fillStyle = c; ctx.fillRect(hx, hy, 2, 1); ctx.fillRect(hx + f, hy - 1, 1, 1);
  if (tell) { ctx.fillStyle = 'rgba(120,240,255,0.35)'; ctx.fillRect(hx - 3, hy - 3, 7, 6); }
  if (b.state === 'dive') { // streaks behind a diving raven
    const d = Math.hypot(b.vx, b.vy) || 1;
    for (let k = 0; k < 5; k++) { ctx.fillStyle = `rgba(200,120,255,${0.5 - k * 0.09})`; ctx.fillRect(Math.round(x - b.vx / d * (14 + k * 5)), Math.round(y - b.vy / d * (14 + k * 5)) + (k % 2 ? 4 : -4), 3, 1); }
  }
  drawBurn(ctx, b, x, y, t);
}

// ---- Хранитель часов ----
// the hands: blackened iron with a brass edge, an openwork spade at the tip, a counterweight behind
function keeperHand(ctx, x, y, h, C, flash) {
  const ux = Math.cos(h.a), uy = Math.sin(h.a), nx = -uy, ny = ux;
  const P = (s, o, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x + ux * s + nx * o), Math.round(y + uy * s + ny * o), 1, 1); };
  const hw = (h.w - 1) / 2;
  for (let s = -16; s <= h.len - 8; s += 0.7) {
    const w = s < 0 ? hw + 1 : hw;
    for (let o = -w; o <= w; o += 0.7) P(s, o, flash ? '#fff' : Math.abs(o) > w - 0.8 ? (o < 0 ? C.edge : C.dark) : C.iron);
  }
  // the spade tip: a diamond with a hole
  for (let s = 0; s <= 12; s += 0.6) {
    const w = s < 6 ? s * 0.9 : (12 - s) * 0.9;
    for (let o = -w; o <= w; o += 0.6) {
      const hole = Math.abs(o) < w - 2 && s > 3 && s < 9;
      if (!hole) P(h.len - 8 + s, o, flash ? '#fff' : Math.abs(o) > w - 1 ? C.edge : C.iron);
    }
  }
  // counterweight: a ring behind the hub
  for (let a = 0; a < 6.283; a += 0.3) P(-18 + Math.cos(a) * 3, Math.sin(a) * 3, flash ? '#fff' : C.edge);
}
function drawKeeperBase(ctx, b, cam, t) {
  const sh = b.shake > 0 ? Math.round(Math.sin(t * 60) * 1.2) : 0;
  const x = Math.round(b.x - cam.x) + sh, y = Math.round(b.y - cam.y), f = b.flash > 0;
  const C = { iron: b.phase >= 3 ? 'rgb(150,70,90)' : 'rgb(176,126,46)', dark: 'rgb(40,20,30)', edge: 'rgb(255,226,140)' };
  keeperHand(ctx, x, y, b.hands[1], C, f);
  keeperHand(ctx, x, y, b.hands[0], C, f);
  // the hub: a brass boss with twelve rivets, a socket for the eye
  const R = b.r;
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
    const r = Math.hypot(i, j); if (r > R + 0.4) continue;
    const lit = -(i + j) / (R * 1.4);
    let c = r > R - 1.5 ? [90, 56, 22] : r > R - 3 ? (lit > 0 ? [246, 214, 120] : [176, 126, 46]) : lit > 0.3 ? [204, 156, 62] : lit > -0.2 ? [150, 104, 38] : [104, 66, 26];
    if (r < 7) c = r > 6 ? [60, 36, 16] : [18, 10, 28];
    if (b.phase >= 3 && Math.abs(i - j * 0.4 - 3) < 0.6 && r > 7) c = [30, 16, 40]; // a crack
    ctx.fillStyle = f ? '#fff' : `rgb(${c[0]},${c[1]},${c[2]})`; ctx.fillRect(x + i, y + j, 1, 1);
  }
  for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283; ctx.fillStyle = f ? '#fff' : 'rgb(255,236,170)'; ctx.fillRect(Math.round(x + Math.cos(a) * (R - 2)), Math.round(y + Math.sin(a) * (R - 2)), 1, 1); }
}
function drawKeeperEmit(ctx, b, cam, t) {
  const sh = b.shake > 0 ? Math.round(Math.sin(t * 60) * 1.2) : 0;
  const x = Math.round(b.x - cam.x) + sh, y = Math.round(b.y - cam.y), tell = b.state === 'tell';
  // the eye in the hub: a violet iris, the pupil following the flame
  const iris = b.phase >= 3 ? [255, 90, 150] : [190, 110, 255];
  for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) { const r = Math.hypot(i, j); if (r > 5.3) continue; ctx.fillStyle = `rgba(${iris[0]},${iris[1]},${iris[2]},${r > 4 ? 0.5 : 0.95})`; ctx.fillRect(x + i, y + j, 1, 1); }
  const p = b.look || { x: 0, y: 0 };
  ctx.fillStyle = tell ? 'rgb(255,255,240)' : 'rgb(20,8,30)'; ctx.fillRect(x - 1 + p.x, y - 1 + p.y, 3, 3);
  ctx.fillStyle = 'rgba(255,240,255,0.9)'; ctx.fillRect(x - 3, y - 3, 1, 1);
  if (tell && b.next === 'tick' && b.aim != null) { // the ghost line: where the long hand will strike
    const ux = Math.cos(b.aim), uy = Math.sin(b.aim), k = 1 - b.timer / 0.85;
    for (let s = 14; s < b.hands[0].len; s += 3) { ctx.fillStyle = `rgba(255,230,160,${0.25 + k * 0.6})`; ctx.fillRect(Math.round(x + ux * s), Math.round(y + uy * s), 2, 2); }
  }
  // the hands' polished edges always catch the light, so they read against the dark dial
  for (const h of b.hands) for (let s = 12; s < h.len; s += 2) { ctx.fillStyle = 'rgba(255,230,160,0.45)'; ctx.fillRect(Math.round(x + Math.cos(h.a) * s - Math.sin(h.a) * (h.w / 2)), Math.round(y + Math.sin(h.a) * s + Math.cos(h.a) * (h.w / 2)), 1, 1); }
  if (tell && b.next === 'tick') { const h = b.hands[0]; for (let s = 10; s < h.len; s += 2) { ctx.fillStyle = 'rgba(255,220,140,0.55)'; ctx.fillRect(Math.round(x + Math.cos(h.a) * s), Math.round(y + Math.sin(h.a) * s), 1, 1); } }
  if (tell && b.next === 'chime') for (let k = 0; k < 3; k++) { // rings of sound
    const rr = 16 + ((t * 60 + k * 14) % 42);
    for (let a = 0; a < 6.283; a += 0.12) { ctx.fillStyle = `rgba(255,220,150,${0.6 - rr / 90})`; ctx.fillRect(Math.round(x + Math.cos(a) * rr), Math.round(y + Math.sin(a) * rr), 1, 1); }
  }
  if ((tell && b.next === 'reverse') || b.rev > 0) for (let k = 0; k < 12; k++) { // the numerals flare
    const a = k / 12 * 6.283 - Math.PI / 2, r = 134;
    const on = b.rev > 0 ? (Math.floor(t * 12) + k) % 12 < 4 : Math.sin(t * 30 + k) > 0;
    if (on) { ctx.fillStyle = 'rgba(200,160,255,0.85)'; ctx.fillRect(Math.round(x + Math.cos(a) * r) - 1, Math.round(y + Math.sin(a) * r) - 2, 3, 5); }
  }
  drawBurn(ctx, b, x, y, t);
}

// ---- Кристальный змей ----
// a chain of faceted crystal plates, biggest behind the head, tapering to a spike at the tail; the head
// is a long wedge with a jaw of crystal teeth. Lit facets top-left, a violet heart-glow inside.
function crystalPlate(ctx, x, y, a, r, f, hot, k) {
  const ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux;
  for (let s = -r; s <= r; s += 0.6) {
    const w = (r - Math.abs(s)) * 0.85 + 0.5;
    for (let o = -w; o <= w; o += 0.6) {
      const edge = Math.abs(o) > w - 1 || Math.abs(s) > r - 1;
      const lit = (-(ux * s + nx * o) - (uy * s + ny * o)) / (r * 1.4);
      let c = edge ? (lit > 0 ? [190, 245, 255] : [26, 40, 100]) : o * (k % 2 ? 1 : -1) > 0 ? [56, 120, 200] : [34, 70, 150];
      if (!edge && Math.abs(o) < 1.2 && Math.abs(s) < r * 0.5) c = hot ? [230, 200, 255] : [120, 80, 200];
      ctx.fillStyle = f ? '#fff' : `rgb(${c[0]},${c[1]},${c[2]})`;
      ctx.fillRect(Math.round(x + ux * s + nx * o), Math.round(y + uy * s + ny * o), 1, 1);
    }
  }
}
function drawSerpentBase(ctx, b, cam, t) {
  const f = b.flash > 0, hot = b.state === 'tell' && (b.next === 'ring' || b.next === 'summon');
  for (let k = b.segs.length - 1; k >= 1; k--) {
    const s = b.segs[k], p = b.segs[k - 1], a = Math.atan2(p.y - s.y, p.x - s.x);
    const r = k === b.segs.length - 1 ? 4 : Math.max(3.5, 9 - k * 0.38);
    const wob = Math.sin(t * 5 - k * 0.7) * 0.8;
    crystalPlate(ctx, s.x - cam.x - Math.sin(a) * wob, s.y - cam.y + Math.cos(a) * wob, a, r, f, hot, k);
    if (k % 2 === 0 && k < b.segs.length - 2) { // a fin of crystal spines along the back
      for (const side of [-1, 1]) {
        const ex = s.x - cam.x - Math.sin(a) * side * (r + 3), ey = s.y - cam.y + Math.cos(a) * side * (r + 3);
        line(ctx, s.x - cam.x - Math.sin(a) * side * r * 0.6, s.y - cam.y + Math.cos(a) * side * r * 0.6, ex - Math.cos(a) * 2, ey - Math.sin(a) * 2, f ? '#fff' : 'rgb(120,210,250)');
      }
    }
  }
  // the head: a wedge pointing along a, a jaw that opens in a tell and a lunge
  const x = b.x - cam.x, y = b.y - cam.y, a = b.a, ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux;
  const open = b.state === 'lunge' ? 0.5 : b.state === 'tell' ? 0.3 + Math.sin(t * 20) * 0.05 : 0.08;
  for (const side of [-1, 1]) {
    const ja = a + side * open;
    crystalPlate(ctx, x + Math.cos(ja) * 6, y + Math.sin(ja) * 6, ja, 8, f, false, side > 0 ? 1 : 0);
    for (let k = 0; k < 4; k++) { // teeth
      const tx = x + Math.cos(ja) * (5 + k * 3) - Math.sin(ja) * side * -2, ty = y + Math.sin(ja) * (5 + k * 3) + Math.cos(ja) * side * -2;
      ctx.fillStyle = f ? '#fff' : 'rgb(240,255,255)'; ctx.fillRect(Math.round(tx - nx * side), Math.round(ty - ny * side), 1, 1);
    }
  }
  crystalPlate(ctx, x - ux * 2, y - uy * 2, a, 9, f, hot, 0);
  // horns sweeping back
  for (const side of [-1, 1]) line(ctx, x - ux * 2 + nx * side * 5, y - uy * 2 + ny * side * 5, x - ux * 14 + nx * side * 10, y - uy * 14 + ny * side * 10, f ? '#fff' : 'rgb(170,240,255)');
}
function drawSerpentEmit(ctx, b, cam, t) {
  if (b.hidden) { // under the crystal: only the crack where it will burst out
    const c = b.crack; if (!c) return;
    const k = 1 - Math.max(0, b.timer) / 1.25, x = Math.round(c.x + c.side * 14 - cam.x), y = Math.round(c.y - cam.y), n = 3 + Math.round(k * 6);
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + 0.5, L = 3 + (i * 5) % 9 * k + k * 6;
      for (let d = 0; d < L; d++) { ctx.fillStyle = d < 2 ? 'rgb(255,255,255)' : `rgba(170,230,255,${0.9 - d / L * 0.6})`; ctx.fillRect(Math.round(x - c.side * Math.abs(Math.cos(a)) * d), Math.round(y + Math.sin(a) * d), 1, 1); }
    }
    if (k > 0.6 && Math.floor(t * 20) % 2) { ctx.fillStyle = 'rgba(200,240,255,0.35)'; ctx.fillRect(x - 8, y - 8, 16, 16); }
    return;
  }
  drawSerpentBase(ctx, b, cam, t);
  const x = b.x - cam.x, y = b.y - cam.y, a = b.a, ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux;
  const tell = b.state === 'tell', c = tell ? 'rgb(255,255,255)' : b.phase >= 3 ? 'rgb(255,110,170)' : 'rgb(200,140,255)';
  for (const side of [-1, 1]) { ctx.fillStyle = c; ctx.fillRect(Math.round(x + ux * 1 + nx * side * 3), Math.round(y + uy * 1 + ny * side * 3), 2, 1); }
  // the heart-glow running down the spine
  for (let k = 1; k < b.segs.length - 1; k++) {
    const s = b.segs[k], on = Math.sin(t * 6 - k * 0.8) > 0.6 || (tell && b.next === 'ring');
    if (on) { ctx.fillStyle = tell ? 'rgba(240,220,255,0.9)' : 'rgba(180,140,255,0.7)'; ctx.fillRect(Math.round(s.x - cam.x), Math.round(s.y - cam.y), 1, 1); }
  }
  if (tell && b.next === 'lunge' && b.aim != null) { // the aim: a dotted line of cold light
    const k = 1 - b.timer / 0.8;
    for (let s = 12; s < 200; s += 4) { ctx.fillStyle = `rgba(170,240,255,${0.2 + k * 0.6})`; ctx.fillRect(Math.round(x + Math.cos(b.aim) * s), Math.round(y + Math.sin(b.aim) * s), 2, 1); }
  }
  for (const m of b.marks) { // where the spikes will fall: crystals cracking in the ceiling
    const mx = Math.round(m.x - cam.x), my = Math.round(m.y - cam.y), k = 1 - b.timer / 0.8;
    ctx.fillStyle = `rgba(170,240,255,${0.4 + k * 0.5})`;
    ctx.fillRect(mx - 1, my, 3, 2 + Math.round(k * 4)); ctx.fillRect(mx, my + 2 + Math.round(k * 4), 1, 2);
    if (Math.sin(t * 30 + m.x) > 0) { ctx.fillStyle = 'rgba(240,255,255,0.8)'; ctx.fillRect(mx - 2 + Math.round(k * 4), my + 1, 1, 1); }
  }
  drawBurn(ctx, b, x, y, t);
}

// ---- Тень смотрителя ----
// a hooded shadow in a long ragged coat, taller than the lantern house door; arms that lift for the
// beam. Its coat dissolves into rising wisps at the hem. The only light in it: a cold ember in the chest.
function drawShadeBase(ctx, b, cam, t) {
  const sh = b.shake > 0 ? Math.round(Math.sin(t * 60) * 1.2) : 0;
  const x = Math.round(b.x - cam.x) + sh, y = Math.round(b.y - cam.y), f = b.flash > 0;
  const K = f ? '#fff' : 'rgb(6,3,14)', D = f ? '#fff' : 'rgb(22,12,40)', R = f ? '#fff' : 'rgb(92,70,150)';
  // the coat: widening downward, ragged hem waving
  for (let j = -10; j <= 34; j++) {
    const w = j < -4 ? 6 + (j + 10) * 0.7 : 10 + (j + 4) * 0.42;
    const rag = j > 24 ? Math.sin(t * 3 + j * 0.9) * 3 + Math.sin(t * 5.1 + j * 1.7) * 2 : 0;
    for (let i = Math.round(-w + rag); i <= Math.round(w + rag); i++) {
      if (j > 26 && (Math.floor(i / 3) + Math.floor(t * 4)) % 3 === 0 && j > 30 - Math.abs(Math.sin(i)) * 3) continue;
      const rim = i <= Math.round(-w + rag) + 1 && j < 26;
      ctx.fillStyle = rim ? R : (Math.abs(i - rag * 0.5) % 6 < 1 && j > 6 ? D : K); ctx.fillRect(x + i, y + j, 1, 1);
    }
  }
  // the hood
  for (let j = -22; j <= -8; j++) for (let i = -8; i <= 8; i++) {
    const d = (i * i) / 64 + ((j + 14) * (j + 14)) / 64; if (d > 1) continue;
    const face = (i * i) / 20 + ((j + 12) * (j + 12)) / 26 < 1;
    ctx.fillStyle = face ? 'rgb(2,1,6)' : (i < -5 && j < -12 ? R : D); ctx.fillRect(x + i, y + j, 1, 1);
  }
  // arms: hanging, or lifted high during the beam's tell and the sweep
  const lift = (b.state === 'tell' && b.next === 'beam') || b.state === 'beam' ? 1 : b.state === 'tell' ? 0.5 : 0;
  for (const s of [-1, 1]) {
    const sx = x + s * 9, sy = y - 4;
    const ex = sx + s * (8 + lift * 4), ey = sy + 18 - lift * 30 + Math.sin(t * 2 + s) * 1.5;
    line(ctx, sx, sy, ex, ey, D); line(ctx, sx + s, sy, ex + s, ey, K); line(ctx, sx - s, sy + 1, ex - s, ey + 1, s < 0 ? R : D);
    for (let k = 0; k < 4; k++) line(ctx, ex, ey, ex + s * (k - 1.5) * 1.4, ey + (lift ? -5 : 5), K); // long fingers
  }
}
function drawShadeEmit(ctx, b, cam, t) {
  const x = Math.round(b.x - cam.x), y = Math.round(b.y - cam.y), tell = b.state === 'tell';
  // the eyes: two pale points deep in the hood
  ctx.fillStyle = tell ? 'rgb(255,255,255)' : 'rgba(200,190,255,0.9)'; ctx.fillRect(x - 3, y - 13, 2, 1); ctx.fillRect(x + 2, y - 13, 2, 1);
  // the heart: a cold ember that beats
  const beat = 0.6 + Math.max(0, Math.sin(t * (b.phase >= 3 ? 7 : 4))) * 0.4;
  for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const r = Math.hypot(i, j); if (r > 3.2) continue; ctx.fillStyle = `rgba(${r < 1.5 ? '240,250,255' : '140,170,255'},${(r < 1.5 ? 1 : 0.5) * beat})`; ctx.fillRect(x + i, y + 2 + j, 1, 1); }
  if (tell && b.next === 'beam' && b.aim != null) { // the ghost line
    const k = 1 - b.timer / 0.9;
    for (let s = 16; s < 300; s += 4) { ctx.fillStyle = `rgba(200,150,255,${0.15 + k * 0.5})`; ctx.fillRect(Math.round(x + Math.cos(b.aim) * s), Math.round(y + Math.sin(b.aim) * s), 2, 2); }
  }
  if (b.beam) { // black light: a dark core with violet burning edges, sparks along it
    const ux = Math.cos(b.beam.a), uy = Math.sin(b.beam.a), nx = -uy, ny = ux;
    for (let s = 14; s < (b.beam.len || 300); s += 1) {
      const px = x + ux * s, py = y + uy * s, w = 3 + Math.sin(s * 0.2 - t * 30) * 0.6;
      ctx.fillStyle = 'rgba(4,0,12,0.95)'; ctx.fillRect(Math.round(px - nx * 1), Math.round(py - ny * 1), 2, 2);
      ctx.fillStyle = 'rgba(190,110,255,0.9)'; ctx.fillRect(Math.round(px + nx * w), Math.round(py + ny * w), 1, 1); ctx.fillRect(Math.round(px - nx * w), Math.round(py - ny * w), 1, 1);
      if ((s * 7 + Math.floor(t * 40)) % 23 === 0) { ctx.fillStyle = 'rgba(255,220,255,0.9)'; ctx.fillRect(Math.round(px + nx * (w + 2)), Math.round(py + ny * (w + 2)), 1, 1); }
    }
  }
  for (const m of b.marks) { // tears gathering
    const k = 1 - b.timer / 0.9, mx = Math.round(m.x - cam.x), my = Math.round(m.y - cam.y);
    ctx.fillStyle = `rgba(190,170,255,${0.3 + k * 0.6})`; ctx.fillRect(mx, my - 1, 1, 1 + Math.round(k * 3)); ctx.fillRect(mx - 1, my + Math.round(k * 3), 3, 2);
  }
  for (const h of b.hands) { // rings on the floor, then a hand of darkness reaching up
    const hx = Math.round(h.x - cam.x), hy = Math.round(h.y - cam.y);
    if (h.t < 0) {
      const k = 1 + h.t / 0.9, rr = 3 + k * 5;
      for (let i = -rr; i <= rr; i++) { ctx.fillStyle = `rgba(190,120,255,${0.3 + k * 0.5})`; ctx.fillRect(Math.round(hx + i), hy - 1, 1, 1); }
    } else {
      const H = Math.round(46 * h.up);
      for (let j = 0; j < H; j++) {
        const w = j > H - 9 ? 3 + Math.round((H - j) * 0.3) : 3 - (j % 7 === 0 ? 1 : 0);
        const sway = Math.round(Math.sin(t * 6 + j * 0.2) * j * 0.04);
        ctx.fillStyle = 'rgba(6,2,16,0.95)'; ctx.fillRect(hx - w + sway, hy - j, w * 2 + 1, 1);
        ctx.fillStyle = 'rgba(180,110,255,0.8)'; ctx.fillRect(hx - w + sway, hy - j, 1, 1); ctx.fillRect(hx + w + sway, hy - j, 1, 1);
      }
      for (let k = -2; k <= 2; k++) line(ctx, hx + k * 2, hy - H, hx + k * 3, hy - H - 6 + Math.abs(k), 'rgba(20,8,40,0.95)'); // fingers
    }
  }
  drawBurn(ctx, b, x, y, t);
}

// ---- the newer shadows
const px = (ctx, x, y, c, w = 1, h = 1) => { ctx.fillStyle = typeof c === 'string' ? c : `rgb(${c[0]},${c[1]},${c[2]})`; ctx.fillRect(x, y, w, h); };
const W = 'rgb(255,250,255)';
const disc = (ctx, x, y, r, fill, rim) => { for (let j = -r; j <= r; j++) { const w = Math.round(Math.sqrt(r * r - j * j)); px(ctx, x - w, y + j, rim || fill, w * 2 + 1, 1); if (rim && w > 0) px(ctx, x - w + 1, y + j, fill, w * 2 - 1, 1); } };

const NEW_BASE = {
  // a hulking horned shadow on two thick legs; it rears when about to charge, sways dazed
  brute(ctx, e, x, y, t, f) {
    const F = e.face || 1, step = Math.floor(e.t * (e.charge > 0 ? 14 : 4)) % 2, j = e.tell > 0 ? Math.round(Math.sin(t * 50)) : 0;
    const K = f ? W : B.k, D = f ? W : B.d, M = f ? W : B.m, R = f ? W : B.r, lean = e.charge > 0 ? F * 2 : e.daze > 0 ? Math.round(Math.sin(t * 6) * 1.5) : 0;
    const bx = x + j + lean;
    px(ctx, bx - 6, y - 5, K, 12, 9); px(ctx, bx - 5, y - 6, D, 10, 9); px(ctx, bx - 4, y - 5, M, 8, 5); px(ctx, bx - 3, y - 6, R, 5, 1); // the hunched bulk
    px(ctx, bx + F * 3 - 2, y - 8, D, 5, 4); px(ctx, bx + F * 4 - 1, y - 7, M, 3, 2); // the head, low and forward
    px(ctx, bx + F * 6, y - 10, f ? W : [200, 190, 214], 1, 3); px(ctx, bx + F * 2, y - 10, f ? W : [200, 190, 214], 1, 2); // horns
    for (const o of [-4, 2]) px(ctx, x + o + (step ? 1 : -1) * (o < 0 ? 1 : -1), y + 3, K, 3, 2); // legs
    px(ctx, bx - F * 6, y - 2, D, 2, 3); // a fist
  },
  // a squat warty mound with a gaping chimney-mouth to the sky; it swells before it fires
  mortar(ctx, e, x, y, t, f) {
    const sw = e.tell > 0 ? 1 - e.tell / 0.8 : 0, kick = e.shot > 0 ? 1 : 0, r = 5 + Math.round(sw * 1.5);
    const K = f ? W : B.k, D = f ? W : B.d, M = f ? W : B.m;
    disc(ctx, x, y + 1, r, f ? W : [70, 40, 90], K);
    px(ctx, x - 2, y - r - 2 + kick, D, 5, 4); px(ctx, x - 1, y - r - 3 + kick, K, 3, 1); px(ctx, x - 1, y - r - 1 + kick, M, 3, 1); // the mouth-chimney
    for (const [a, b] of [[-3, 1], [2, 2], [-1, 3], [3, -1]]) px(ctx, x + a, y + b, f ? W : [110, 70, 120]);
  },
  // a pale ringed worm, wriggling; clinging, it pulses
  leech(ctx, e, x, y, t, f) {
    const n = 5, a = e.latched ? t * 6 : Math.atan2(e.vy || 0, e.vx || 1);
    for (let i = 0; i < n; i++) {
      const w = Math.sin(e.t * 12 - i) * 1.2, xx = Math.round(x - Math.cos(a) * i * 1.4 - Math.sin(a) * w), yy = Math.round(y - Math.sin(a) * i * 1.4 + Math.cos(a) * w);
      px(ctx, xx, yy, f ? W : i === 0 ? [240, 200, 220] : i % 2 ? [190, 140, 170] : [150, 100, 140], i < 2 ? 2 : 1, i < 2 ? 2 : 1);
    }
  },
  // a tall robed shadow with a crook that holds a cold blue lantern
  warden(ctx, e, x, y, t, f) {
    const K = f ? W : B.k, D = f ? W : B.d, M = f ? W : B.m, sway = Math.round(Math.sin(e.t * 1.5));
    px(ctx, x - 3, y - 7, D, 6, 3); px(ctx, x - 2, y - 8, K, 4, 1); px(ctx, x - 1, y - 6, f ? W : [20, 10, 30], 3, 2); // hood
    px(ctx, x - 4, y - 4, D, 8, 7); px(ctx, x - 3, y - 4, M, 6, 5); // robe
    for (let i = -4; i <= 3; i++) px(ctx, x + i, y + 3 + ((i + Math.floor(e.t * 6)) % 2), K, 1, 2); // tattered hem
    px(ctx, x + 5 + sway, y - 9, f ? W : [120, 100, 140], 1, 13); px(ctx, x + 4 + sway, y - 10, f ? W : [120, 100, 140], 3, 1); // the crook
  },
  // a spiked black seed, bobbing; the spikes flare as it arms
  mine(ctx, e, x, y, t, f) {
    const arm = e.armed > 0, sp = arm ? 4 + (Math.floor(t * 16) % 2) : 3, rot = e.t * 1.2;
    for (let k = 0; k < 6; k++) { const a = rot + k * 1.047; for (let i = 2; i <= sp; i++) px(ctx, Math.round(x + Math.cos(a) * i), Math.round(y + Math.sin(a) * i), f ? W : i === sp ? [150, 90, 170] : [60, 30, 80]); }
    disc(ctx, x, y, 2, f ? W : [40, 18, 56], f ? W : [16, 6, 24]);
  },
  // a hunched shadow knight behind a slab of bone-white stone
  guard(ctx, e, x, y, t, f) {
    const F = e.face || 1, step = Math.floor(e.t * 5) % 2, push = e.tell > 0 ? -1 : e.bash > 0 ? 2 : 0;
    const K = f ? W : B.k, D = f ? W : B.d, M = f ? W : B.m, R = f ? W : B.r;
    px(ctx, x - 4, y - 4, K, 8, 8); px(ctx, x - 3, y - 5, D, 6, 8); px(ctx, x - 2, y - 4, M, 4, 4); px(ctx, x - 2, y - 5, R, 3, 1); // body
    px(ctx, x - 3 - F, y - 7, D, 4, 3); px(ctx, x - 2 - F, y - 8, M, 2, 2); // helm
    for (const o of [-3, 1]) px(ctx, x + o + (step ? 1 : 0), y + 3, K, 2, 1); // feet
    const sx = x + F * (4 + push);
    if (e.guard) { // the shield: a tall slab with a rim, cracked lines
      const S1 = f ? W : [186, 176, 200], S2 = f ? W : [120, 110, 150], S3 = f ? W : [60, 50, 84];
      px(ctx, sx - 1, y - 8, S3, 3, 12); px(ctx, sx - 1, y - 7, S2, 3, 10); px(ctx, sx + (F > 0 ? 1 : -1), y - 7, S1, 1, 10);
      px(ctx, sx, y - 4, S3, 1, 1); px(ctx, sx, y, S3, 1, 1);
      if (e.turn > 0 && Math.floor(t * 20) % 2) px(ctx, sx, y - 9, [255, 240, 200]); // about to turn
    } else { px(ctx, sx, y - 2, [80, 70, 100], 2, 3); px(ctx, sx - F, y + 1, [60, 50, 84], 1, 2); } // a broken stump
  },
  // a swollen sac of rot: spots, drooping threads; it grows and shakes before it bursts
  bloat(ctx, e, x, y, t, f) {
    const sw = e.swell > 0 ? 1 - e.swell / 0.85 : 0, r = 5 + Math.round(sw * 2.5 + Math.sin(e.t * 3) * 0.5), j = sw > 0 ? Math.round(Math.sin(t * 50) * sw * 1.5) : 0;
    for (let i = -2; i <= 2; i += 2) for (let k = 0; k < 3; k++) px(ctx, x + i + j + Math.round(Math.sin(e.t * 2 + i + k) * 0.8), y + r + k, f ? W : [50, 70, 40]);
    disc(ctx, x + j, y, r, f ? W : [84, 110, 60], f ? W : [30, 40, 26]);
    px(ctx, x - 2 + j, y - r + 2, f ? W : [140, 170, 90], 3, 1);
    for (const [a, b] of [[-2, 1], [2, -1], [0, 3], [3, 2]]) if (Math.abs(a) < r && Math.abs(b) < r) px(ctx, x + a + j, y + b, f ? W : [56, 78, 40]);
  },
  // a bat of shadow: folded under the eaves, wings spread when it dives
  swooper(ctx, e, x, y, t, f) {
    const K = f ? W : B.k, D = f ? W : B.d, M = f ? W : B.m;
    if (e.dive > 0 || Math.hypot(e.x - (e.perch ? e.perch.x : e.x), e.y - (e.perch ? e.perch.y : e.y)) > 3) {
      const fl = Math.floor(e.t * 16) % 2 ? -1 : 1;
      px(ctx, x - 2, y - 2, D, 5, 4); px(ctx, x - 1, y - 1, M, 3, 2);
      for (let i = 1; i <= 5; i++) { const h = Math.round(i * 0.5 * fl); px(ctx, x - 2 - i, y - 1 - h, i === 5 ? K : D, 1, 2); px(ctx, x + 2 + i, y - 1 - h, i === 5 ? K : D, 1, 2); }
    } else { // hanging, wrapped in its wings
      px(ctx, x - 1, y - 4, K, 3, 1); px(ctx, x - 2, y - 3, D, 5, 6); px(ctx, x - 1, y - 2, M, 3, 4); px(ctx, x, y + 3, K, 1, 1);
      if (e.tell > 0) { px(ctx, x - 3, y - 2, D, 1, 4); px(ctx, x + 3, y - 2, D, 1, 4); }
    }
  },
  // a brass lantern-turret bolted to the wall, a dark lens in its face
  sentry(ctx, e, x, y, t, f) {
    const C = f ? [W, W, W, W] : [[40, 24, 14], [110, 70, 26], [176, 126, 46], [236, 196, 100]];
    if (e.mount) px(ctx, x + e.mount * 4, y - 4, C[1], 2, 9); // the bracket
    px(ctx, x - 4, y - 4, C[0], 9, 9); px(ctx, x - 3, y - 3, C[2], 7, 7); px(ctx, x - 3, y - 3, C[3], 7, 1); px(ctx, x - 3, y + 3, C[1], 7, 1);
    px(ctx, x - 2, y - 2, [16, 8, 26], 5, 5);
    const a = e.aim != null ? e.aim : (e.face || 1) > 0 ? 0 : Math.PI;
    px(ctx, x + Math.round(Math.cos(a) * 5) - 1, y + Math.round(Math.sin(a) * 5) - 1, C[1], 2, 2); // the barrel turns to its aim
  },
  // a slow cluster of violet crystal, its points turning
  geode(ctx, e, x, y, t, f) {
    const rot = e.t * 0.6;
    for (let k = 0; k < 5; k++) {
      const a = rot + k * 1.2566, L = 6 + (k % 2) * 2;
      for (let i = 0; i < L; i++) {
        const xx = Math.round(x + Math.cos(a) * i * 0.8), yy = Math.round(y + Math.sin(a) * i * 0.8);
        px(ctx, xx, yy, f ? W : i > L - 2 ? [220, 200, 255] : i > L / 2 ? [130, 90, 210] : [70, 40, 130], i < 3 ? 2 : 1, i < 3 ? 2 : 1);
      }
    }
    disc(ctx, x, y, 3, f ? W : [90, 50, 160], f ? W : [30, 16, 60]);
  },
  // a pale egg sac on the floor, pulsing faster as it nears hatching
  egg(ctx, e, x, y, t, f) {
    const k = e.landed ? 1 - Math.max(0, e.hatch) / 4.5 : 0, j = k > 0.7 ? Math.round(Math.sin(t * (20 + k * 30))) : 0;
    disc(ctx, x + j, y, 4, f ? W : [196, 186, 214], f ? W : [90, 80, 110]);
    px(ctx, x - 2 + j, y - 2, f ? W : [236, 230, 248], 2, 1);
    for (const [a, b] of [[-1, 1], [1, 0], [0, 2]]) px(ctx, x + a + j, y + b, f ? W : [120, 100, 150]);
  },
  shardling(ctx, e, x, y, t, f) {
    const ph = Math.floor(e.t * 8) % 2;
    px(ctx, x, y - 2, f ? W : [230, 210, 255]); px(ctx, x - 1, y - 1, f ? W : [150, 110, 230], 3, 2); px(ctx, x, y + 1, f ? W : [90, 60, 170], 1, 2);
    if (ph) px(ctx, x - 2, y, f ? W : [190, 160, 250]); else px(ctx, x + 2, y, f ? W : [190, 160, 250]);
  },
  // a pale hooded thing in rags, more there or less there
  wraith(ctx, e, x, y, t, f) {
    if (e.alpha <= 0.02) return;
    ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, e.alpha)) * 0.85;
    const C1 = f ? W : [200, 196, 230], C2 = f ? W : [120, 116, 160], C3 = f ? W : [50, 44, 80];
    px(ctx, x - 2, y - 6, C2, 5, 2); px(ctx, x - 3, y - 4, C2, 7, 5); px(ctx, x - 2, y - 5, C1, 4, 3); px(ctx, x - 1, y - 4, C3, 3, 2); // hood, face
    for (let i = -3; i <= 3; i++) { const h = 3 + Math.round(Math.sin(e.t * 6 + i) * 1.5) + (i % 2 ? 1 : 0); px(ctx, x + i, y + 1, i % 2 ? C2 : C1, 1, h); } // rags
    ctx.restore();
  },
};

const NEW_EMIT = {
  brute(ctx, e, x, y, t) {
    const F = e.face || 1, hot = e.tell > 0 || e.charge > 0;
    eye(ctx, x + F * 5 + (e.charge > 0 ? F * 2 : 0), y - 7, hot ? [255, 90, 60] : [255, 170, 90]);
    if (e.daze > 0) for (let k = 0; k < 3; k++) { const a = t * 6 + k * 2.09; eye(ctx, x + Math.round(Math.cos(a) * 6), y - 12 + Math.round(Math.sin(a) * 1.5), [255, 240, 150]); }
    if (e.charge > 0) for (let k = 1; k <= 3; k++) { ctx.fillStyle = `rgba(255,150,90,${0.5 - k * 0.12})`; ctx.fillRect(x - F * (6 + k * 3), y - 4 + k, 2, 1); }
  },
  mortar(ctx, e, x, y, t) {
    const sw = e.tell > 0 ? 1 - e.tell / 0.8 : 0;
    ctx.fillStyle = `rgba(255,${150 + Math.round(sw * 80)},60,${0.4 + sw * 0.6})`; ctx.fillRect(x - 1, y - 7, 3, 2);
    eye(ctx, x - 2, y - 1, [255, 200, 90]); eye(ctx, x + 2, y - 1, [255, 200, 90]);
  },
  leech(ctx, e, x, y, t) { eye(ctx, x, y, e.latched ? [255, 80, 120] : [255, 200, 220], 0.9); },
  warden(ctx, e, x, y, t, cam) {
    eye(ctx, x - 1, y - 6, [140, 220, 255]); eye(ctx, x + 1, y - 6, [140, 220, 255]);
    const sway = Math.round(Math.sin(e.t * 1.5)), lx = x + 6 + sway, ly = y - 8, pulse = 0.6 + 0.4 * Math.sin(t * 4);
    ctx.fillStyle = `rgba(150,220,255,${pulse})`; ctx.fillRect(lx, ly, 2, 3); ctx.fillStyle = 'rgba(150,220,255,0.18)'; ctx.fillRect(lx - 3, ly - 3, 8, 9);
    if (e.tell > 0 && e.bind) for (const o of e.bind) if (o.alive) { // threads of light to whom it is warding
      const n = Math.ceil(Math.hypot(o.x - e.x, o.y - e.y) / 3);
      for (let i = 0; i < n; i++) if ((i + Math.floor(t * 20)) % 3) { ctx.fillStyle = 'rgba(150,220,255,0.75)'; ctx.fillRect(Math.round(lx + (o.x - cam.x - lx) * i / n), Math.round(ly + (o.y - cam.y - ly) * i / n), 1, 1); }
    }
  },
  mine(ctx, e, x, y, t) {
    const on = e.armed > 0 ? Math.floor(t * (10 + (0.9 - e.armed) * 30)) % 2 : Math.sin(e.t * 2) > 0.7;
    eye(ctx, x, y, on ? [255, 70, 70] : [140, 40, 60]);
    if (e.armed > 0 && on) { ctx.fillStyle = 'rgba(255,80,60,0.25)'; ctx.fillRect(x - 6, y - 6, 13, 13); }
  },
  guard(ctx, e, x, y, t) {
    const F = e.face || 1;
    eye(ctx, x - F, y - 6, e.tell > 0 || e.bash > 0 ? [255, 120, 90] : [90, 240, 230]);
    if (e.guard) { const sx = x + F * (4 + (e.tell > 0 ? -1 : e.bash > 0 ? 2 : 0)); ctx.fillStyle = `rgba(160,200,255,${e.tell > 0 ? 0.9 : 0.35})`; ctx.fillRect(sx, y - 5, 1, 4); }
  },
  bloat(ctx, e, x, y, t) {
    const sw = e.swell > 0 ? 1 - e.swell / 0.85 : 0, on = sw > 0 ? Math.floor(t * (8 + sw * 20)) % 2 : 1;
    ctx.fillStyle = sw > 0 && on ? 'rgba(220,255,140,0.95)' : 'rgba(160,230,90,0.6)'; ctx.fillRect(x - 1, y - 1, 3, 3);
    if (sw > 0.4 && on) { ctx.fillStyle = 'rgba(200,255,120,0.25)'; ctx.fillRect(x - 6, y - 6, 13, 13); }
  },
  swooper(ctx, e, x, y, t) {
    const hot = e.tell > 0 || e.dive > 0;
    eye(ctx, x - 1, y - (e.dive > 0 ? 1 : 2), hot ? [255, 90, 90] : [200, 60, 120], hot ? 1 : 0.7); eye(ctx, x + 1, y - (e.dive > 0 ? 1 : 2), hot ? [255, 90, 90] : [200, 60, 120], hot ? 1 : 0.7);
    if (e.tell > 0) eye(ctx, x, y - 7, [255, 220, 120]);
  },
  sentry(ctx, e, x, y, t, cam) {
    const c = e.charge > 0, k = c ? 1 - e.charge : 0;
    ctx.fillStyle = e.beam > 0 ? 'rgb(255,240,255)' : c ? `rgba(230,120,255,${0.5 + 0.5 * k})` : 'rgba(170,90,230,0.6)'; ctx.fillRect(x - 1, y - 1, 3, 3);
    if (c) { // the aim: a thin dotted line, steadier as the shot nears
      const L = 150, ux = Math.cos(e.aim), uy = Math.sin(e.aim), lock = e.charge <= 0.3;
      for (let d = 6; d < L; d += lock ? 2 : 4) { ctx.fillStyle = `rgba(255,${lock ? 120 : 160},${lock ? 200 : 255},${(lock ? 0.75 : 0.35) * (1 - d / L)})`; ctx.fillRect(Math.round(x + ux * d), Math.round(y + uy * d), 1, 1); }
    }
    if (e.beam > 0) {
      const ux = Math.cos(e.aim), uy = Math.sin(e.aim), w = e.beam > 0.2 ? 3 : 2;
      for (let d = 4; d < e.blen; d += 1) {
        const bx = Math.round(x + ux * d), by = Math.round(y + uy * d);
        ctx.fillStyle = 'rgba(200,100,255,0.55)'; ctx.fillRect(bx - 1, by - 1, w, w);
        ctx.fillStyle = 'rgb(255,235,255)'; ctx.fillRect(bx, by, 1, 1);
      }
    }
  },
  geode(ctx, e, x, y, t) { const k = 0.4 + 0.25 * Math.sin(e.t * 3); ctx.fillStyle = `rgba(210,170,255,${k})`; ctx.fillRect(x - 1, y - 1, 3, 3); eye(ctx, x, y, [255, 240, 255]); },
  egg(ctx, e, x, y, t) { if (e.landed && e.hatch < 1.5 && Math.floor(t * 8) % 2) eye(ctx, x, y, [255, 120, 200], 0.9); },
  shardling(ctx, e, x, y, t) { eye(ctx, x, y - 1, [240, 220, 255], e.lunge > 0 ? 1 : 0.7); },
  wraith(ctx, e, x, y, t) {
    if (e.alpha <= 0.1) return;
    const a = Math.min(1, e.alpha), hot = e.phase === 'rise' || e.phase === 'slash';
    eye(ctx, x - 1, y - 4, hot ? [255, 120, 160] : [230, 240, 255], a); eye(ctx, x + 1, y - 4, hot ? [255, 120, 160] : [230, 240, 255], a);
    if (e.phase === 'slash') { const ux = Math.cos(e.aim), uy = Math.sin(e.aim); for (let k = -4; k <= 4; k++) { ctx.fillStyle = 'rgba(255,200,230,0.7)'; ctx.fillRect(Math.round(x + ux * 6 - uy * k), Math.round(y + uy * 6 + ux * k), 1, 1); } }
  },
};
