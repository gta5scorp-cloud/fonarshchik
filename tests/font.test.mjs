import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { hasGlyph, textWidth } from '../src/font.js';

test('every character used in UI strings has a glyph', () => {
  const src = fs.readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8');
  const strings = [...src.matchAll(/'([^'\n]*[А-ЯЁа-яё][^'\n]*)'/g)].map(m => m[1]);
  assert.ok(strings.length >= 8);
  for (const s of strings) for (const ch of s.toUpperCase()) assert.ok(hasGlyph(ch), `missing glyph '${ch}' in "${s}"`);
  for (const ch of '0123456789') assert.ok(hasGlyph(ch));
});

test('title fits the narrowest screen at scale 3', () => {
  assert.ok(textWidth('ФОНАРЩИК', 3) < 230);
  assert.ok(textWidth('ЗАЖИГАЙ ФОНАРИ И УБЕГАЙ ОТ ТЬМЫ', 1) < 230);
});
