import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ChunkCache, visibleChunks, clampCamera } from '../src/render.js';
import { CELL_W, CELL_H } from '../src/world.js';

const fakeWorld = { version: 0, W: 10 * CELL_W, H: 10 * CELL_H, yMin: 0, xMin: 0 };

test('ChunkCache evicts least-recently-used chunks beyond its cap', () => {
  let built = 0;
  const cache = new ChunkCache(fakeWorld, 30, () => { built++; return { wall: {}, front: {} }; });
  for (let i = 0; i < 40; i++) { cache.budget(99); cache.get(i % 10, Math.floor(i / 10)); }
  assert.ok(cache.size <= 30, `size ${cache.size}`);
  assert.equal(built, 40);
  cache.budget(99); cache.get(9, 3); // most recent stays
  assert.equal(built, 40);
});

test('ChunkCache builds at most the per-frame budget of new chunks', () => {
  let built = 0;
  const cache = new ChunkCache(fakeWorld, 30, () => { built++; return { wall: {}, front: {} }; });
  cache.budget(1);
  assert.ok(cache.get(0, 0));
  assert.equal(cache.get(1, 0), null);
  assert.equal(built, 1);
});

test('visibleChunks covers the view rectangle in both axes', () => {
  // view 270x585 px whose top-left is at world px (250, -100): tiles x 31..65, y from 11 down to -62
  const ch = visibleChunks({ x: 250, y: -100 }, 270, 585);
  const keys = new Set(ch.map(([x, y]) => x + ',' + y));
  for (const k of ['0,0', '1,0', '0,-1', '1,-1', '0,-2', '1,-2']) assert.ok(keys.has(k), k);
  assert.ok(!keys.has('2,0') && !keys.has('0,1'));
});

test('clampCamera keeps the view inside the world', () => {
  const w = { W: 144, H: 320, yMin: -200 };
  const view = { w: 270, h: 585 };
  const cam = { x: -50, y: -5000 }; clampCamera(cam, w, view);
  assert.equal(cam.x, 0);
  assert.equal(cam.y, -(w.yMin + w.H) * 8);
  cam.x = 1e6; cam.y = 1e6; clampCamera(cam, w, view);
  assert.equal(cam.x, 144 * 8 - 270);
  assert.equal(cam.y, -w.yMin * 8 - 585);
});
