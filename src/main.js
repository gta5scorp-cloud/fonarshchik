// Entry point. (Task 2 interim: world viewer; the full game loop arrives with the screens task.)
import { computeView } from './view.js';
import { World } from './world.js';
import { clampCamera } from './render.js';
import { TS } from './tiles.js';
import { SceneRenderer } from './scene.js';

const screen = document.getElementById('screen');
const sctx = screen.getContext('2d');
const buf = document.createElement('canvas');
const ctx = buf.getContext('2d');
const params = new URLSearchParams(location.search);

let view;
function resize() {
  view = computeView(innerWidth, innerHeight, devicePixelRatio || 1);
  buf.width = view.w; buf.height = view.h;
  screen.width = view.w * view.scale; screen.height = view.h * view.scale;
  screen.style.width = (screen.width / view.dpr) + 'px';
  screen.style.height = (screen.height / view.dpr) + 'px';
}
addEventListener('resize', resize);
resize();

const world = new World(Number(params.get('seed') ?? 1));
const renderer = new SceneRenderer(world);
const cam = { x: 0, y: 0 };
const room = world.byId[params.get('room') || 'hub-street'];
const focus = { x: (room.anchor.x + Number(params.get('dx') || 0)) * TS, y: -(room.anchor.y + Number(params.get('dy') || 0)) * TS };
for (const l of world.lanterns) if (params.has('lit')) l.lit = true;

let last = performance.now(), t = 0;
function frame(now) {
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; t += dt;
  const p = { x: focus.x + Math.sin(t) * 20, y: focus.y + Math.sin(t * 1.3) * 8 };
  cam.x = p.x - view.w / 2; cam.y = p.y - view.h * 0.55;
  clampCamera(cam, world, view);
  renderer.render(ctx, cam, view, t, dt, { player: p });
  sctx.imageSmoothingEnabled = false;
  sctx.drawImage(buf, 0, 0, screen.width, screen.height);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__fonar = { world, cam, renderer };
if ('serviceWorker' in navigator && !params.has('nosw') && params.get('scene') !== 'shot') navigator.serviceWorker.register('./sw.js').catch(() => { });
