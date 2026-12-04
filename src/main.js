import { computeView } from './view.js';
import { World } from './world.js';
import { WORLD_PX_W } from './render.js';
import { TS } from './tiles.js';
import { SceneRenderer } from './scene.js';
import { Game } from './game.js';
import { LANTERN_RGB } from './palette.js';
import { UI } from './ui.js';
import { Sound } from './audio.js';

const screen = document.getElementById('screen');
const sctx = screen.getContext('2d');
const buf = document.createElement('canvas');
const ctx = buf.getContext('2d');
const params = new URLSearchParams(location.search);
const fixedSeed = params.has('seed') ? Number(params.get('seed')) : null;
const sceneParam = params.get('scene'); // 'shot' | 'play' | null
const newSeed = () => fixedSeed ?? Math.floor(Math.random() * 1e9);

const storage = {
  get: () => { try { return Number(localStorage.getItem('fonar.best') || 0); } catch { return 0; } },
  set: (v) => { try { localStorage.setItem('fonar.best', String(v)); } catch { } },
};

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
  // safe-area insets in buffer pixels
  const cs = getComputedStyle(safeProbe);
  view.safeTop = Math.ceil((parseFloat(cs.paddingTop) || 0) * view.dpr / view.scale);
  view.safeBot = Math.ceil((parseFloat(cs.paddingBottom) || 0) * view.dpr / view.scale);
}
addEventListener('resize', resize);
resize();

const sound = new Sound(storage);
const ui = new UI();
const cam = { x: 0, y: 0 };
let mode = 'title';
let bestCached = storage.get();
let game = null, world = null, renderer = null, t = 0, overTime = 0;

function setupTitle() {
  bestCached = storage.get();
  world = new World(newSeed());
  world.ensure(200);
  renderer = new SceneRenderer(world);
  game = null;
  mode = 'title';
}

function startGame() {
  game = new Game(newSeed(), storage);
  powerT = 0; hint = null;
  world = game.world;
  renderer = new SceneRenderer(world);
  mode = 'play';
  cam.y = game.player.y - view.h * 0.6;
  game.onLight = (l) => {
    const c = LANTERN_RGB[l.color];
    renderer.ps.emit('burst', l.x * TS + 4, -(l.y + 1) * TS + 4, 26, { c });
    renderer.flash = { x: l.x * TS + 4, y: -(l.y + 1) * TS + 4, c, t: 0 };
    sound.light();
  };
  game.onWind = () => sound.wind();
  game.onOver = () => { mode = 'over'; overTime = 0; sound.over(); };
  sound.startAmbient();
}

// ---------- input ----------
let pointerId = null, pointerScreen = null;
const toBuf = (e) => {
  const r = screen.getBoundingClientRect();
  return [(e.clientX - r.left) / r.width * view.w, (e.clientY - r.top) / r.height * view.h];
};
screen.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  sound.unlock();
  const [bx, by] = toBuf(e);
  const hit = ui.hit(bx, by, mode, view);
  if (hit === 'pause') { mode = 'paused'; return; }
  if (hit === 'sound') { sound.toggle(); return; }
  if (mode === 'title') { startGame(); return; }
  if (mode === 'paused') { mode = 'play'; last = performance.now(); return; }
  if (mode === 'over') { if (overTime > 0.8) startGame(); return; }
  if (mode === 'play' && pointerId === null) {
    pointerId = e.pointerId; pointerScreen = [bx, by];
  }
});
screen.addEventListener('pointermove', (e) => {
  if (e.pointerId !== pointerId || mode !== 'play') return;
  pointerScreen = toBuf(e);
});
const release = (e) => {
  if (e.pointerId !== pointerId) return;
  pointerId = null; pointerScreen = null;
  if (game) game.input(0, 0, false);
};
screen.addEventListener('pointerup', release);
screen.addEventListener('pointercancel', release);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (mode === 'play') mode = 'paused'; sound.suspend(); }
  else sound.resume();
});

// ---------- tutorial ----------
let tutDone = false; try { tutDone = localStorage.getItem('fonar.tut') === '1'; } catch { }
let hint = null, powerT = 0;
function nearestLantern() {
  const p = game.player; let best = null, bd = 1e9;
  for (const l of world.lanterns) {
    if (l.lit) continue;
    const lx = l.x * TS + 4, ly = -(l.y + 1) * TS + 4;
    if (ly > p.y + 24 || ly > game.darkY - 8) continue; // only ahead / reachable
    const d = Math.hypot(lx - p.x, (ly - p.y) * 0.8);
    if (d < bd) { bd = d; best = [lx - cam.x, ly - cam.y]; }
  }
  return best;
}
function computeHint() {
  if (!game.started) return { key: tutDone ? 'go' : 'touch' };
  if (!tutDone) {
    if (game.lanternScore === 0) return { key: game.time > 1 ? 'lantern' : null, arrow: nearestLantern() };
    if (powerT === 0) powerT = game.time;
    if (game.time - powerT < 4) return { key: 'power' };
    tutDone = true; try { localStorage.setItem('fonar.tut', '1'); } catch { }
  }
  return game.energy < 0.35 ? { arrow: nearestLantern() } : null;
}

// ---------- loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; t += dt;
  cam.x = Math.floor((WORLD_PX_W - view.w) / 2);
  let state;

  if (sceneParam === 'shot') {
    const startY = Number(params.get('y') ?? 0);
    cam.y = -(startY * TS) - view.h + 40;
    world.ensure(startY + Math.ceil(view.h / TS) + 4);
    const dark = params.get('dark');
    state = {
      player: { x: cam.x + view.w * 0.5 + Math.sin(t) * 20, y: cam.y + view.h * 0.55 + Math.sin(t * 1.3) * 8 },
      darkY: dark == null ? null : cam.y + view.h - Number(dark),
    };
  } else if (mode === 'title') {
    // slow demo flight up the canyon
    cam.y = -t * 14 - view.h + 30;
    world.ensure(Math.floor(-cam.y / TS) + 60);
    state = { player: { x: cam.x + view.w * 0.5 + Math.sin(t * 0.7) * 30, y: cam.y + view.h * 0.62 + Math.sin(t * 1.1) * 10 }, darkY: cam.y + view.h + 6, wind: Math.sin(t * 0.3) * 0.3 };
  } else {
    if (mode === 'play') {
      // keep the touch target glued to the finger while the camera scrolls
      if (pointerScreen) game.input(cam.x + pointerScreen[0], cam.y + pointerScreen[1], true);
      game.update(dt);
    }
    if (mode === 'over') overTime += dt;
    const p = game.player;
    const targetY = Math.min(p.y - view.h * 0.58, game.darkY - view.h + 46);
    cam.y += (targetY - cam.y) * Math.min(1, dt * 4);
    const [, pty] = [0, Math.floor(-p.y / TS)];
    state = { player: mode === 'over' ? null : p, darkY: game.darkY, wind: game.windAt(pty), energy: game.energy };
    hint = mode === 'play' ? computeHint() : null;
    for (const w of game.winds) {
      if (Math.random() < dt * 30) renderer.ps.emit('wind', w.x - w.dir * Math.random() * 60, -(w.y + 1) * TS + (Math.random() - 0.5) * w.half * 2 * TS, 1, { override: { vx: w.dir * (150 + Math.random() * 80) } });
    }
    if (mode === 'over' && overTime < dt * 1.5) renderer.ps.emit('burst', p.x, p.y, 40, { c: [255, 200, 110] });
  }

  renderer.render(ctx, cam, view, t, dt, state);
  if (renderer.flash) {
    const f = renderer.flash; f.t += dt;
    if (f.t > 0.35) renderer.flash = null;
    else {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 * (1 - f.t / 0.35);
      const r = 10 + f.t * 120;
      ctx.strokeStyle = `rgb(${f.c})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(Math.round(f.x - cam.x), Math.round(f.y - cam.y), r, 0, 6.29); ctx.stroke();
      ctx.restore();
    }
  }
  if (sceneParam !== 'shot') ui.draw(ctx, mode, view, t, { game, hint, best: game ? game.best : bestCached, muted: sound.muted, overTime });

  sctx.imageSmoothingEnabled = false;
  sctx.drawImage(buf, 0, 0, screen.width, screen.height);
  requestAnimationFrame(frame);
}

if (sceneParam === 'play') { setupTitle(); startGame(); }
else setupTitle();
requestAnimationFrame(frame);

// test hooks
window.__fonar = { get game() { return game; }, get mode() { return mode; }, start: startGame, cam };

if ('serviceWorker' in navigator && !params.has('nosw')) navigator.serviceWorker.register('./sw.js').catch(() => { });
