// Entry point: screens, input, camera, events -> sound/particles, and the frame loop.
import { computeView } from './view.js';
import { clampCamera } from './render.js';
import { TS } from './tiles.js';
import { CELL_W, CELL_H } from './world.js';
import { SceneRenderer } from './scene.js';
import { Game } from './game.js';
import { parseSave, localStore } from './save.js';
import { LANTERN_RGB } from './palette.js';
import { ZONE_NAMES, BOSSES } from './map.js';
import { Joystick } from './input.js';
import { UI } from './ui.js';
import { Sound } from './audio.js';
import { drawEnemyBase, drawEnemyEmit, drawShots, drawPickups, combatLights, drawBossBase, drawBossEmit, bossLights } from './enemy-art.js';
import { drawLamplighter, drawItem, itemLight, drawBundle } from './actors-art.js';

const SEED = 1;
const screen = document.getElementById('screen');
const sctx = screen.getContext('2d');
const buf = document.createElement('canvas');
const ctx = buf.getContext('2d');
const params = new URLSearchParams(location.search);
const store = params.has('nosave') ? { load: () => null, save() { }, clear() { } } : localStore;

const safeProbe = document.createElement('div');
safeProbe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)';
document.body.appendChild(safeProbe);
let view;
function resize() {
  view = computeView(innerWidth, innerHeight, devicePixelRatio || 1);
  buf.width = view.w; buf.height = view.h;
  screen.width = view.w * view.scale; screen.height = view.h * view.scale;
  screen.style.width = (screen.width / view.dpr) + 'px';
  screen.style.height = (screen.height / view.dpr) + 'px';
  const cs = getComputedStyle(safeProbe);
  view.safeTop = Math.ceil((parseFloat(cs.paddingTop) || 0) * view.dpr / view.scale);
  view.safeBot = Math.ceil((parseFloat(cs.paddingBottom) || 0) * view.dpr / view.scale);
}
addEventListener('resize', resize);
resize();

const sound = new Sound();
const ui = new UI();
const joy = new Joystick();
let flashQueued = false, dashQueued = null, dashPid = null, dashPressT = -9;
const cam = { x: 0, y: 0 };
let mode = 'title', game = null, renderer = null, t = 0;
let confirm = false, banner = null, toast = null, shopMsg = null, flash = 0, shake = 0, deathFade = 0;
let canContinue = false, lastBurnSound = 0;
const PINK = [255, 120, 190];

function load(fresh) {
  const data = fresh ? null : parseSave(store.load());
  canContinue = !!data;
  game = new Game(SEED, store, data);
  renderer = new SceneRenderer(game.world);
  wire();
  centerCam(true);
}

function wire() {
  const c = game.combat, ps = () => renderer.ps;
  let lastShot = 0;
  c.onFire = () => { if (t - lastShot > 0.12) { lastShot = t; sound.play('shot'); } };
  c.onHit = (e) => { sound.play('hit'); ps().emit('spark', e.x, e.y, 3, { c: [255, 200, 120] }); };
  c.onKill = (e) => { sound.play('kill'); ps().emit('darkspark', e.x, e.y, 18); ps().emit('burst', e.x, e.y, 10, { c: [190, 120, 255] }); };
  c.onBurn = (e) => ps().emit('spark', e.x, e.y, 4, { c: [255, 120, 190] });
  c.onPickup = (k) => { sound.play('pickup'); ps().emit('spark', game.player.x, game.player.y, 2, { c: k === 'heal' ? [255, 120, 140] : [255, 220, 120] }); };
}

function startPlay() {
  mode = 'play'; confirm = false;
  sound.zone(game.world.roomAt(...tileAt(game.player)).zone);
  const r = game.room || game.world.roomAt(...tileAt(game.player));
  banner = { text: ZONE_NAMES[r.zone], sub: r.name, t: 0 };
}

const tileAt = (p) => [Math.floor(p.x / TS), -Math.floor(p.y / TS) - 1];

function centerCam(snap) {
  const p = game.player;
  const tx = p.x - view.w / 2, ty = p.y - view.h * 0.55;
  if (snap) { cam.x = tx; cam.y = ty; } else { cam.x += (tx - cam.x) * 0.12; cam.y += (ty - cam.y) * 0.12; }
  clampCamera(cam, game.world, view);
}

// ---------- input ----------
const toBuf = (e) => {
  const r = screen.getBoundingClientRect();
  return [(e.clientX - r.left) / r.width * view.w, (e.clientY - r.top) / r.height * view.h];
};
function act(a) {
  if (!a) return false;
  sound.play('ui');
  switch (a) {
    case 'pause': mode = 'paused'; break;
    case 'map': mode = 'map'; break;
    case 'sound': sound.toggle(); break;
    case 'resume': mode = 'play'; break;
    case 'close': mode = 'play'; break;
    case 'menu': load(false); mode = 'title'; sound.bossMusic(false); break;
    case 'continue': startPlay(); break;
    case 'new': if (canContinue) confirm = true; else { store.clear(); load(true); startPlay(); } break;
    case 'confirm-cancel': confirm = false; break;
    case 'new-confirmed': store.clear(); load(true); startPlay(); break;
    case 'advance': game.advanceDialogue(); if (!game.dialogue) mode = 'play'; else sound.play('talk'); break;
    default:
      if (a.startsWith('buy-')) {
        const ok = game.buy(a.slice(4));
        shopMsg = { text: ok ? 'СПАСИБО, ОГОНЁК!' : 'НЕ ХВАТАЕТ ИСКР', ok, t: 0 };
        sound.play(ok ? 'buy' : 'deny');
        if (ok && game.dialogue) mode = 'dialogue';
      }
  }
  return true;
}
screen.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  sound.unlock();
  const [bx, by] = toBuf(e);
  if (mode !== 'play') { act(ui.hit(bx, by, mode, view, { confirm })); return; }
  if (act(ui.hit(bx, by, mode, view))) return;
  if (game.player.abilities.has('flash') && ui.onFlash(bx, by, view)) { flashQueued = true; return; }
  if (game.player.abilities.has('dash') && ui.onDash(bx, by, view)) {
    dashPid = e.pointerId; dashPressT = t;
    const v = joy.active && (joy.vec.x || joy.vec.y) ? joy.vec : joy.last;
    dashQueued = { x: v.x, y: v.y };
    return;
  }
  if (!joy.active) joy.down(bx, by, e.pointerId);
});
screen.addEventListener('pointermove', (e) => {
  const [bx, by] = toBuf(e); joy.move(bx, by, e.pointerId);
});
const release = (e) => {
  if (e.pointerId === dashPid) dashPid = null;
  joy.up(e.pointerId);
};
screen.addEventListener('pointerup', release);
screen.addEventListener('pointercancel', release);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (mode === 'play') mode = 'paused'; joy.up(joy.id); sound.suspend(); }
  else sound.resume();
});

// ---------- game events -> feedback ----------
const wpx = (o) => ({ x: o.x * TS + 4, y: -(o.y + 1) * TS + 4 });
function handleEvents() {
  const ps = renderer.ps;
  for (const e of game.events) {
    switch (e.type) {
      case 'light': {
        const p = wpx(e), c = e.great ? [255, 220, 130] : LANTERN_RGB[e.color];
        ps.emit('burst', p.x, p.y, e.great ? 50 : 26, { c });
        if (e.great) { sound.play('great'); flash = 0.5; } else sound.light();
        break;
      }
      case 'rest': toast = { text: 'ПЛАМЯ ВОССТАНОВЛЕНО', t: 0 }; ps.emit('ember', game.player.x, game.player.y, 16, { c: [255, 210, 120] }); break;
      case 'death':
        sound.over(); deathFade = 1; flash = 0;
        ps.emit('darkspark', e.x, e.y, 30);
        if (!game.seen.has('death') && game.bundle) { game.seen.add('death'); game.say('death'); }
        centerCam(true);
        break;
      case 'bundle': sound.play('shard'); toast = { text: '+' + e.amount + ' ИСКР ВОЗВРАЩЕНО', t: 0 }; ps.emit('burst', game.player.x, game.player.y, 30, { c: [255, 200, 90] }); break;
      case 'item': sound.play('shard'); ps.emit('burst', e.x, e.y, 40, { c: [255, 150, 60] }); flash = 0.3; break;
      case 'shard': if (e.n % 4 === 0) sound.play('ability'); break;
      case 'room': break;
      case 'zone': banner = { text: ZONE_NAMES[e.zone], sub: (game.room && game.room.zone === e.zone) ? game.room.name : '', t: 0 }; sound.zone(e.zone); break;
      case 'boss': {
        const raven = e.boss === 'raven';
        if (e.what === 'roar') { sound.play(raven ? 'caw' : 'roar'); sound.bossMusic(true); shake = 0.6; banner = { text: BOSSES[e.boss].title, sub: BOSSES[e.boss].sub, t: 0 }; }
        else if (e.what === 'slam') { sound.play('slam'); shake = 0.35; }
        else if (e.what === 'tell') sound.play(raven ? 'caw' : 'tell');
        else if (e.what === 'attack' && (e.name === 'web' || e.name === 'feathers')) sound.play('web');
        else if (e.what === 'attack' && e.name === 'dive') sound.play('dash');
        else if (e.what === 'attack' && e.name === 'gust') { sound.wind(); shake = Math.max(shake, 0.3); }
        else if (e.what === 'defeat') { sound.play('defeat'); sound.bossMusic(false); shake = 0.8; flash = 0.8; ps.emit('darkspark', game.player.x, game.player.y - 30, 60); }
        break;
      }
      case 'burn': {
        const p = wpx(e);
        ps.emit('burst', p.x, p.y, 5, { c: e.web ? [255, 200, 235] : [255, 110, 180] });
        ps.emit('ember', p.x, p.y, 2, { c: [255, 150, 200] });
        if (t - lastBurnSound > 0.09) { lastBurnSound = t; sound.play('burn'); }
        break;
      }
      case 'ability': sound.play('ability'); break;
      case 'break': sound.play('break'); { const p = wpx(e); ps.emit('burst', p.x, p.y, 8, { c: [170, 110, 60] }); } shake = Math.max(shake, 0.12); break;
      case 'dash': sound.play('dash'); break;
      case 'flash': sound.play('great'); flash = 0.45; shake = Math.max(shake, 0.2);
        for (let a = 0; a < 40; a++) ps.emit('burst', e.x + Math.cos(a / 40 * 6.283) * 8, e.y + Math.sin(a / 40 * 6.283) * 8, 1, { c: [255, 240, 170], override: { vx: Math.cos(a / 40 * 6.283) * 160, vy: Math.sin(a / 40 * 6.283) * 160 } });
        break;
      case 'hurt': sound.play('hurt'); shake = Math.max(shake, 0.25); break;
      case 'buy': break;
    }
    if (e.type === 'dialogue' || (game.dialogue && mode === 'play')) mode = 'dialogue';
    if (e.type === 'shop' && mode === 'play') { mode = 'shop'; shopMsg = null; }
  }
  game.events.length = 0;
  // tiles changed (planks, boss doors): re-render their chunks
  const d = game.world.dirty;
  if (d.length) {
    const keys = new Set();
    for (let i = 0; i < d.length; i += 2) for (const ox of [-1, 1]) for (const oy of [-1, 1]) keys.add(Math.floor((d[i] + ox) / CELL_W) + ',' + Math.floor((d[i + 1] + oy) / CELL_H));
    for (const k of keys) { const [cx, cy] = k.split(',').map(Number); renderer.cache.invalidateAt(cx * CELL_W, cy * CELL_H); }
    d.length = 0;
  }
}

// ---------- drawing ----------
function sceneState(playing) {
  const g = game, live = g.enemies.filter(e => e.alive && Math.abs(e.x - cam.x - view.w / 2) < view.w && Math.abs(e.y - cam.y - view.h / 2) < view.h);
  const n = g.world.npcs[0], items = g.items;
  const lights = [...combatLights(g.combat, live), ...items.map(itemLight)];
  const nl = wpx(n); lights.push({ x: nl.x + 4, y: nl.y - 12, rgb: [0.9, 0.6, 0.3], r: 16 });
  const ar = g.world.byId['cat-boss'];
  if (g.room === ar) { // the spider's lair: violet web-glow while she lives, warm once the lantern burns
    const c = g.spider ? [0.4, 0.17, 0.55] : [0.6, 0.42, 0.26];
    for (let y = ar.y0 + 6; y < ar.y1; y += 12) for (let x = ar.x0 + 6; x < ar.x1; x += 12)
      lights.push({ x: x * TS + 4, y: -(y + 1) * TS + 4, rgb: c, noGlow: true });
    if (g.spider && g.spider.alive) lights.push({ x: g.spider.x, y: g.spider.y, rgb: [0.7, 0.3, 0.6], r: 48 });
  }
  const bosses = g.bosses.filter(b => b.alive && Math.abs(b.x - cam.x - view.w / 2) < view.w && Math.abs(b.y - cam.y - view.h / 2) < view.h);
  for (const b of bosses) lights.push(...bossLights(b));
  if (g.bundle) lights.push({ x: g.bundle.x, y: g.bundle.y, rgb: [0.8, 0.5, 0.2], r: 14 });
  const p = g.player;
  const hide = p.inv > 0 && !p.dashing && Math.floor(t * 20) % 2 === 0;
  const pink = p.abilities.has('pink');
  const roofs = g.room && g.room.zone === 'roofs';
  return {
    player: hide ? null : { x: p.x, y: p.y, rgb: pink ? PINK : null },
    wind: roofs ? 0.45 + Math.sin(t * 0.6) * 0.35 + Math.sin(t * 1.7) * 0.15 : 0,
    altitude: Math.max(0, -cam.y - 50 * TS) / (150 * TS),
    lights,
    drawBase: (c, cm, tt) => {
      drawLamplighter(c, n, cm, tt, true);
      for (const e of live) drawEnemyBase(c, e, cm, tt);
      for (const b of bosses) drawBossBase(c, b, cm, tt);
    },
    drawEmit: (c, cm, tt) => {
      drawLamplighter(c, n, cm, tt, false);
      for (const e of live) drawEnemyEmit(c, e, cm, tt);
      for (const b of bosses) drawBossEmit(c, b, cm, tt);
      for (const it of items) drawItem(c, it, cm, tt);
      if (g.bundle) drawBundle(c, g.bundle, cm, tt);
      drawShots(c, g.combat, cm, tt);
      drawPickups(c, g.combat, cm, tt);
    },
  };
}

// streaks of air inside visible winds (denser and brighter in walls of wind), and the raven's gust
function windFx(dt) {
  const ps = renderer.ps, x0 = cam.x / TS - 2, x1 = (cam.x + view.w) / TS + 2, yT = -cam.y / TS + 2, yB = -(cam.y + view.h) / TS - 2;
  for (const w of game.world.winds) {
    if (w.x1 < x0 || w.x0 > x1 || w.y0 > yT || w.y1 < yB) continue;
    const area = (w.x1 - w.x0 + 1) * (w.y1 - w.y0 + 1), rate = area * (w.wall ? 0.6 : 0.1);
    const n = Math.floor(rate * dt + Math.random());
    const m = Math.hypot(w.fx, w.fy) || 1, sp = w.wall ? 230 : 150;
    for (let i = 0; i < n; i++) {
      const px = (w.x0 + Math.random() * (w.x1 - w.x0 + 1)) * TS, py = -(w.y0 + Math.random() * (w.y1 - w.y0 + 1)) * TS;
      ps.emit('wind', px, py, 1, { c: w.wall ? [230, 240, 255] : [190, 210, 255], override: { vx: w.fx / m * sp * (0.7 + Math.random() * 0.6), vy: w.fy / m * sp * (0.7 + Math.random() * 0.6) + (Math.random() - 0.5) * 8, life: w.wall ? 0.25 + Math.random() * 0.2 : 0.5 + Math.random() * 0.4, ph: w.wall ? 2 : Math.random() * 3 } });
    }
  }
  const r = game.raven;
  if (r && r.gust > 0) for (let i = 0; i < 6; i++) ps.emit('wind', cam.x + (r.gustDir > 0 ? 0 : view.w) + (Math.random() - 0.5) * 20, cam.y + Math.random() * view.h, 1, { c: [220, 230, 255], override: { vx: r.gustDir * (260 + Math.random() * 120), vy: (Math.random() - 0.5) * 10, life: 1.2, ph: 2.5 } });
}

// ---------- loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; t += dt;
  if (banner) banner.t += dt; if (toast) toast.t += dt; if (shopMsg) shopMsg.t += dt;
  flash = Math.max(0, flash - dt); shake = Math.max(0, shake - dt); deathFade = Math.max(0, deathFade - dt * 0.8);

  if (mode === 'play') {
    const input = { stick: joy.vec, dash: dashQueued, flash: flashQueued };
    dashQueued = null; flashQueued = false;
    game.update(dt, input);
    if (game.player.dashing) renderer.ps.emit('trail', game.player.x, game.player.y, 3, { c: game.player.abilities.has('pink') ? [255, 170, 215] : [255, 230, 160] });
    windFx(dt);
    handleEvents();
    centerCam(false);
  } else if (mode === 'title') {
    const p = game.player; // the flame idles in the square while the menu is open
    p.y += Math.sin(t * 1.6) * 0.15;
    centerCam(false);
  }

  const view2 = view;
  const sc = { x: cam.x + (shake > 0 ? (Math.random() - 0.5) * 6 * shake : 0), y: cam.y + (shake > 0 ? (Math.random() - 0.5) * 6 * shake : 0) };
  renderer.render(ctx, sc, view2, t, dt, sceneState(mode === 'play'));
  if (flash > 0) { ctx.fillStyle = `rgba(255,240,200,${flash * 0.5})`; ctx.fillRect(0, 0, view.w, view.h); }
  if (deathFade > 0) { ctx.fillStyle = `rgba(8,3,20,${Math.min(1, deathFade * 1.3)})`; ctx.fillRect(0, 0, view.w, view.h); }
  if (mode === 'title') { ctx.fillStyle = 'rgba(8,3,20,0.35)'; ctx.fillRect(0, 0, view.w, view.h); }
  ui.draw(ctx, mode, view, t, { joy, dashPressT, game, muted: sound.muted, canContinue, confirm, banner, toast, shopMsg });

  sctx.imageSmoothingEnabled = false;
  sctx.drawImage(buf, 0, 0, screen.width, screen.height);
  requestAnimationFrame(frame);
}

load(false);
// test hooks: ?play skips the title, ?room=<id> teleports, ?mode=map|shop|paused opens a screen
if (params.has('play') || params.has('room')) {
  if (params.has('dash')) game.player.abilities.add('dash');
  if (params.has('pink')) { game.player.abilities.add('pink'); game.combat.pink = true; }
  if (params.has('room')) { const r = game.world.byId[params.get('room')]; game.player.x = r.anchor.x * TS + 4; game.player.y = -(r.anchor.y + 1) * TS + 4; centerCam(true); }
  if (params.has('met')) game.met = true;
  startPlay();
  if (params.get('mode')) mode = params.get('mode');
}
requestAnimationFrame(frame);
window.__fonar = { get game() { return game; }, cam, get view() { return view; }, get mode() { return mode; }, set mode(m) { mode = m; }, act, joy, renderer: () => renderer };
if ('serviceWorker' in navigator && !params.has('nosw')) navigator.serviceWorker.register('./sw.js').catch(() => { });
