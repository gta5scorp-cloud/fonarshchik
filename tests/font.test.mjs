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

test('every story line, room name and boss title has glyphs in the pixel font', async () => {
  const { hasGlyph } = await import('../src/font.js');
  const s = await import('../src/story.js'), d = await import('../src/dialogue.js'), m = await import('../src/map.js');
  const txt = [s.RESIDENTS.flatMap(r => [r.name, ...r.lines, ...r.home]), s.MEMORIES.flatMap(x => x.lines), s.ECHOES.flatMap(x => x.lines),
    Object.values(d.LINES).flat(), d.SHOP.map(x => x.name), m.ROOMS.map(r => r.name), Object.values(m.BOSSES).flatMap(b => [b.title, b.sub])].flat().join('');
  const miss = [...new Set([...txt].filter(c => c !== '\n' && c !== ' ' && !hasGlyph(c)))];
  assert.deepEqual(miss, []);
});
