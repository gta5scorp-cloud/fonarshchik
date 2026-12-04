import { computeView } from './view.js';
import { World } from './world.js';
import { ChunkCache, drawTiles, WORLD_PX_W, Lighting } from './render.js';
import { TS } from './tiles.js';

const screen = document.getElementById('screen');
const sctx = screen.getContext('2d');
const buf = document.createElement('canvas');
const ctx = buf.getContext('2d');
const scene = document.createElement('canvas');
const sc = scene.getContext('2d');
const mask = document.createElement('canvas');
const mc = mask.getContext('2d');
const params = new URLSearchParams(location.search);
export const SEED = Number(params.get('seed') ?? Math.floor(Math.random() * 1e9));
const startY = Number(params.get('y') ?? 0);

let view;
function resize() {
  view = computeView(innerWidth, innerHeight, devicePixelRatio || 1);
  buf.width = view.w; buf.height = view.h;
  scene.width = mask.width = view.w; scene.height = mask.height = view.h;
  screen.width = view.w * view.scale; screen.height = view.h * view.scale;
  screen.style.width = (screen.width / view.dpr) + 'px';
  screen.style.height = (screen.height / view.dpr) + 'px';
}
addEventListener('resize', resize);
resize();

const world = new World(SEED);
const cache = new ChunkCache(world);
const cam = { x: 0, y: 0 };
const lighting = new Lighting();

let last = performance.now(), t = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
  cam.x = Math.floor((WORLD_PX_W - view.w) / 2);
  cam.y = -(startY * TS) - view.h + 40;
  world.ensure(startY + Math.ceil(view.h / TS) + 4);
  const g = ctx.createLinearGradient(0, 0, 0, view.h);
  g.addColorStop(0, '#120a35'); g.addColorStop(0.7, '#3a1858'); g.addColorStop(1, '#8a2a6a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, view.w, view.h);
  sc.clearRect(0, 0, view.w, view.h);
  drawTiles(sc, cache, cam, view.h, 'wall');
  drawTiles(sc, cache, cam, view.h, 'front');
  mc.clearRect(0, 0, view.w, view.h); mc.drawImage(scene, 0, 0);
  lighting.update(world, cam, view.w, view.h, t);
  lighting.apply(sc, cam, mask);
  ctx.drawImage(scene, 0, 0);
  lighting.drawGlows(ctx, cam);
  sctx.imageSmoothingEnabled = false;
  sctx.drawImage(buf, 0, 0, screen.width, screen.height);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
