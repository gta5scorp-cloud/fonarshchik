import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TouchInput } from '../src/input.js';

test('a quick release is a tap at the release point', () => {
  const i = new TouchInput();
  i.down(100, 200, 0); i.move(102, 201, 0.05);
  assert.deepEqual(i.up(102, 201, 0.12), { tap: { x: 102, y: 201 } });
});

test('holding still for a second is not a tap, even with jitter', () => {
  const i = new TouchInput();
  i.down(100, 200, 0);
  for (let k = 1; k <= 60; k++) i.move(100 + (k % 3) * 2, 200 + (k % 2) * 2, k / 60);
  assert.equal(i.up(101, 201, 1.0), null);
});

test('a drag is not a tap and the finger point follows it', () => {
  const i = new TouchInput();
  i.down(100, 200, 0); i.move(130, 150, 0.1);
  assert.equal(i.holding, true); assert.deepEqual(i.point, { x: 130, y: 150 });
  assert.equal(i.up(130, 150, 0.15), null);
  assert.equal(i.holding, false); assert.equal(i.point, null);
});
