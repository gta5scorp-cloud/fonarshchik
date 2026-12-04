import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRng, noise2 } from '../src/rng.js';

test('rng deterministic per seed', () => {
  const a = makeRng(1), b = makeRng(1), c = makeRng(2);
  const sa = [...Array(20)].map(a), sb = [...Array(20)].map(b), sc = [...Array(20)].map(c);
  assert.deepEqual(sa, sb);
  assert.notDeepEqual(sa, sc);
});
test('rng range', () => {
  const r = makeRng(7);
  for (let i = 0; i < 10000; i++) { const v = r(); assert.ok(v >= 0 && v < 1); }
});
test('noise2 smooth', () => {
  for (let i = 0; i < 200; i++) {
    const x = i * 0.37, y = i * 0.11;
    assert.ok(Math.abs(noise2(3, x, y) - noise2(3, x + 0.01, y)) < 0.05);
    const v = noise2(3, x, y); assert.ok(v >= 0 && v < 1);
  }
});
