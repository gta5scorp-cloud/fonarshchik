import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, ROWS, loadSettings, saveSettings, changeSetting } from '../src/settings.js';

const mem = () => { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }; };

test('settings: defaults, save and load round trip', () => {
  const st = mem();
  const s = loadSettings(st);
  assert.deepEqual(s, DEFAULTS);
  s.music = 3; s.left = true; saveSettings(s, st);
  assert.deepEqual(loadSettings(st), { ...DEFAULTS, music: 3, left: true });
});

test('settings: bad stored values fall back to defaults', () => {
  const st = mem(); st.setItem('fonar.settings', JSON.stringify({ music: 99, sfx: 'x', shake: 1 }));
  const s = loadSettings(st);
  assert.equal(s.music, DEFAULTS.music); assert.equal(s.sfx, DEFAULTS.sfx); assert.equal(s.shake, DEFAULTS.shake);
  const bad = mem(); bad.setItem('fonar.settings', '{oops'); assert.deepEqual(loadSettings(bad), DEFAULTS);
});

test('settings: ranges clamp, toggles flip', () => {
  const s = { ...DEFAULTS, music: 10 };
  changeSetting(s, 'music', 1); assert.equal(s.music, 10);
  for (let i = 0; i < 20; i++) changeSetting(s, 'music', -1); assert.equal(s.music, 0);
  changeSetting(s, 'shake', 0); assert.equal(s.shake, false);
  for (const r of ROWS) assert.ok(r.key in DEFAULTS);
});
