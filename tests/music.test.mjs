import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chord, song, melody, SONGS, mtof } from '../src/music.js';

test('music: chords parse, every piece has valid patterns and a melody in range', () => {
  assert.deepEqual(chord('F#m7'), [54, 57, 61, 64]);
  assert.equal(Math.round(mtof(69)), 440);
  for (const name of SONGS) {
    const S = song(name);
    assert.ok(S.bpm > 40 && S.bpm < 200, name);
    for (const c of S.chords) chord(c);
    for (const L of [S.bass, S.arp, S.lead]) if (L && L.pat) assert.equal(L.pat.length, 16, name);
    const m = melody(S);
    assert.equal(m.length, S.chords.length);
    for (const bar of m) for (const n of bar) if (n != null) assert.ok(n >= S.key + 7 && n <= S.key + 31, name + ' ' + n);
    assert.deepEqual(melody(S), m, 'same piece every time');
  }
});
