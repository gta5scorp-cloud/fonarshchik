import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeView } from '../src/view.js';
test('integer scale, covers screen, ~270 wide', () => {
  for (const [w, h, d] of [[390, 844, 3], [844, 390, 3], [375, 667, 2], [430, 932, 3], [1024, 768, 1]]) {
    const v = computeView(w, h, d);
    assert.ok(Number.isInteger(v.scale) && v.scale >= 1);
    assert.ok(v.w * v.scale >= Math.round(w * d) && v.h * v.scale >= Math.round(h * d));
    assert.ok(v.w >= 200 && v.w <= 400, `w=${v.w}`);
  }
});
