import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LightMap, AIR_DECAY, SOLID_DECAY } from '../src/light.js';

const none = () => false;

test('decays monotonically with distance, near zero at 14 tiles', () => {
  const L = new LightMap(40, 40); L.clear([0, 0, 0]);
  L.addSource(20, 20, [1, 0, 0]); L.propagate(none);
  let prev = 2;
  for (let d = 0; d <= 14; d++) { const v = L.at(20 + d, 20)[0]; assert.ok(v <= prev + 1e-9, `d=${d}`); prev = v; }
  assert.ok(L.at(34, 20)[0] < 0.05);
  assert.ok(L.at(20, 20)[0] > 0.99);
  // roughly round: diagonal distance 7 ~ straight distance 10
  assert.ok(Math.abs(L.at(27, 27)[0] - L.at(30, 20)[0]) < 0.06);
});

test('solid tiles absorb faster than air', () => {
  assert.equal(AIR_DECAY, 0.8); assert.equal(SOLID_DECAY, 0.5);
  const L = new LightMap(30, 5); L.clear([0, 0, 0]);
  L.addSource(2, 2, [1, 1, 1]);
  L.propagate((x) => x >= 5);
  const R = new LightMap(30, 5); R.clear([0, 0, 0]); R.addSource(2, 2, [1, 1, 1]); R.propagate(none);
  assert.ok(L.at(8, 2)[0] < R.at(8, 2)[0] * 0.3);
});

test('colours combine per channel without exceeding 1 and without leaking', () => {
  const L = new LightMap(20, 20); L.clear([0, 0, 0]);
  L.addSource(5, 5, [1, 0, 0]); L.addSource(6, 5, [0, 0, 1]); L.addSource(5, 5, [0.9, 0, 0]);
  L.propagate(none);
  const c = L.at(5, 5);
  assert.ok(c[0] <= 1 && c[2] <= 1 && c[2] > 0.7);
  assert.equal(L.at(10, 10)[1], 0);
});

test('ambient floor stays everywhere', () => {
  const L = new LightMap(10, 10); L.clear([0.1, 0.05, 0.2]); L.propagate(() => true);
  assert.deepEqual(L.at(3, 3).map(v => +v.toFixed(3)), [0.1, 0.05, 0.2]);
});

test('out-of-range reads return ambient', () => {
  const L = new LightMap(4, 4); L.clear([0.1, 0.1, 0.1]);
  assert.deepEqual(L.at(-5, 2), [0.1, 0.1, 0.1]);
});
