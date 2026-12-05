import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Joystick, STICK_R } from '../src/input.js';

test('the stick appears where the thumb lands and reads zero there', () => {
  const j = new Joystick();
  assert.equal(j.active, false); assert.deepEqual(j.vec, { x: 0, y: 0 });
  j.down(40, 300, 7);
  assert.equal(j.active, true); assert.deepEqual(j.base, { x: 40, y: 300 });
  assert.deepEqual(j.vec, { x: 0, y: 0 });
});

test('dragging gives a direction scaled by distance, capped at 1', () => {
  const j = new Joystick();
  j.down(40, 300, 1);
  j.move(40 + STICK_R / 2, 300, 1);
  assert.ok(Math.abs(j.vec.x - 0.5) < 1e-9); assert.equal(j.vec.y, 0);
  j.move(40, 300 - STICK_R * 3, 1);
  assert.ok(Math.abs(j.vec.y + 1) < 1e-9);
  assert.ok(Math.hypot(j.knob.x - j.base.x, j.knob.y - j.base.y) <= STICK_R + 1e-9);
  assert.ok(j.base.y < 300, 'the base trails a thumb that went far');
});

test('a tiny wobble near the centre is a dead zone', () => {
  const j = new Joystick();
  j.down(40, 300, 1); j.move(41, 301, 1);
  assert.deepEqual(j.vec, { x: 0, y: 0 });
});

test('only the owning finger moves or releases the stick', () => {
  const j = new Joystick();
  j.down(40, 300, 1);
  j.move(90, 300, 2); assert.deepEqual(j.vec, { x: 0, y: 0 });
  j.up(2); assert.equal(j.active, true);
  j.up(1); assert.equal(j.active, false); assert.deepEqual(j.vec, { x: 0, y: 0 });
});

test('the last non-zero direction is remembered for the dash button', () => {
  const j = new Joystick();
  j.down(40, 300, 1); j.move(40, 300 + STICK_R, 1); j.up(1);
  assert.deepEqual(j.last, { x: 0, y: 1 });
});
