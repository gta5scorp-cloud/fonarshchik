import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { hasGlyph, textWidth } from '../src/font.js';

test('every character used in UI strings has a glyph', () => {
  const src = ['ui.js', 'dialogue.js', 'map.js'].map(f => fs.readFileSync(new URL('../src/' + f, import.meta.url), 'utf8')).join('\n');
  const strings = [...src.matchAll(/'([^'\n]*[А-ЯЁа-яё][^'\n]*)'/g)].map(m => m[1]);
  assert.ok(strings.length >= 8);
  for (const s of strings) for (const ch of s.replace(/\\n/g, '').toUpperCase()) assert.ok(hasGlyph(ch), `missing glyph '${ch}' in "${s}"`);
  for (const ch of '0123456789') assert.ok(hasGlyph(ch));
});

test('title fits the narrowest screen at scale 3', () => {
  assert.ok(textWidth('ФОНАРЩИК', 3) < 230);
  assert.ok(textWidth('УГАСШИЙ ГОРОД', 2) < 230);
});

test('the UI has the new screens and no endless-mode text', () => {
  const src = ['ui.js', 'minimap.js'].map(f => fs.readFileSync(new URL('../src/' + f, import.meta.url), 'utf8')).join('');
  for (const s of ['ПРОДОЛЖИТЬ', 'НОВАЯ ИГРА', 'ТОЧНО? ПРОГРЕСС ПРОПАДЁТ', 'КАРТА', 'ПАУЗА']) assert.ok(src.includes(s), s);
  assert.ok(!src.includes('РЕКОРД'));
});
