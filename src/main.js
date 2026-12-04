import { computeView } from './view.js';
import { World } from './world.js';
import { WORLD_PX_W } from './render.js';
import { TS } from './tiles.js';
import { SceneRenderer } from './scene.js';

const screen = document.getElementById('screen');
const sctx = screen.getContext('2d');
const buf = document.createElement('canvas');
const ctx = buf.getContext('2d');
const params = new URLSearchParams(location.search);
export const SEED = Number(params.get('seed') ?? Math.floor(Math.random() * 1e9));
const startY = Number(params.get('y') ?? 0);
const darkParam = params.get('dark');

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

const world = new World(SEED);
const renderer = new SceneRenderer(world);
const cam = { x: 0, y: 0 };

let last = performance.now(), t = 0;
function frame(now) {
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; t += dt;
  cam.x = Math.floor((WORLD_PX_W - view.w) / 2);
  cam.y = -(startY * TS) - view.h + 40;
  world.ensure(startY + Math.ceil(view.h / TS) + 4);
  const player = { x: cam.x + view.w * 0.5 + Math.sin(t) * 20, y: cam.y + view.h * 0.55 + Math.sin(t * 1.3) * 8 };
  const darkY = darkParam == null ? null : cam.y + view.h - Number(darkParam);
  renderer.render(ctx, cam, view, t, dt, { player, darkY, wind: 0 });
  sctx.imageSmoothingEnabled = false;
  sctx.drawImage(buf, 0, 0, screen.width, screen.height);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
