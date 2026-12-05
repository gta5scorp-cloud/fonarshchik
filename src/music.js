// Procedural music: a small sequencer on the AudioContext clock. Every district has its own piece
// (key, chords, tempo, instruments); bosses get driving tracks whose layers grow with each phase.
// A melody is generated once per piece from its chords (seeded), so a place always sounds the same,
// and it is varied on repeats (an octave up, thinned out, a rest) so it does not drone.

export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const QUAL = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], sus2: [0, 2, 7], sus4: [0, 5, 7], dim: [0, 3, 6], 5: [0, 7, 12], add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14] };
const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11], phrygian: [0, 1, 3, 5, 7, 8, 10], harmonic: [0, 2, 3, 5, 7, 8, 11] };

// 'F#m7' -> midi notes of the chord, root placed in C3..B3
export function chord(name) {
  const m = /^([A-G])([#b]?)(.*)$/.exec(name);
  const root = 48 + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  const q = QUAL[m[3]]; if (!q) throw new Error('chord ' + name);
  return q.map(i => root + i);
}

function rngOf(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }

// ---- the pieces. patterns are 16 steps (sixteenth notes) per bar; '-' is a rest.
// bass: x root, o fifth, u octave up. layers carry `min`: the intensity they join at (bosses).
const ZONE = {
  hub: { bpm: 80, key: 65, scale: 'major', seed: 11, chords: ['F', 'Dm', 'Bb', 'C', 'F', 'Am', 'Bb', 'Csus4'],
    pad: { wave: 'triangle', cut: 1500, vol: 0.05 }, bass: { pat: 'x-------x---o---', vol: 0.09 },
    arp: { pat: '--x---x---x---x-', inst: 'box', oct: 2, vol: 0.05 }, lead: { pat: 'x-x-x---x---x-x-', inst: 'bell', vol: 0.045 } },
  catacombs: { bpm: 64, key: 62, scale: 'harmonic', seed: 23, chords: ['Dm', 'Dm', 'Bb', 'A', 'Gm', 'Dm', 'Bb', 'A'],
    pad: { wave: 'sawtooth', cut: 520, vol: 0.05 }, bass: { pat: 'x---------------', vol: 0.1, long: true },
    arp: { pat: '----x-------x---', inst: 'pluck', oct: 1, vol: 0.05 }, lead: { pat: 'x-------x---x---', inst: 'flute', oct: -1, vol: 0.04, rest: 2 },
    drums: { tom: 'x---------x-----', vol: 0.5 } },
  roofs: { bpm: 92, key: 62, scale: 'lydian', seed: 37, chords: ['D', 'E', 'Bm', 'A', 'G', 'A', 'Bm', 'E'],
    pad: { wave: 'sine', cut: 2400, vol: 0.06 }, bass: { pat: 'x-----x---x-----', vol: 0.08 },
    arp: { pat: 'x-x-x-x-x-x-x-x-', inst: 'soft', oct: 2, vol: 0.035 }, lead: { pat: 'x---x-x-x-----x-', inst: 'flute', vol: 0.05 },
    drums: { hat: '--x---x---x---x-', vol: 0.4 } },
  clock: { bpm: 104, key: 55, scale: 'harmonic', seed: 41, chords: ['Gm', 'Cm', 'F', 'Bb', 'Eb', 'Cm', 'D', 'D7'],
    pad: { wave: 'triangle', cut: 900, vol: 0.04 }, bass: { pat: 'x-o-x-o-x-o-x-o-', vol: 0.08 },
    arp: { pat: 'x-xx-xx-x-xx-xx-', inst: 'tick', oct: 2, vol: 0.035 }, lead: { pat: 'x---x---x-x-x---', inst: 'brass', vol: 0.04, rest: 3 },
    drums: { hat: 'x---x---x---x---', vol: 0.5, tick: true } },
  crystal: { bpm: 70, key: 57, scale: 'major', seed: 53, chords: ['Amaj7', 'F#m7', 'Dmaj7', 'E', 'Amaj7', 'C#m7', 'Dmaj7', 'Esus4'],
    pad: { wave: 'sine', cut: 3000, vol: 0.06 }, bass: { pat: 'x---------------', vol: 0.08, long: true },
    arp: { pat: 'x--x--x--x--x-x-', inst: 'bell', oct: 2, vol: 0.04 }, lead: { pat: 'x-------x-x-----', inst: 'glass', oct: 1, vol: 0.035 } },
  lighthouse: { bpm: 64, key: 62, scale: 'minor', seed: 67, chords: ['Dm', 'Bb', 'F', 'C', 'Gm', 'Bb', 'F', 'A'],
    pad: { wave: 'sawtooth', cut: 1300, vol: 0.05 }, bass: { pat: 'x-------x-------', vol: 0.09 },
    arp: { pat: 'x---x---x---x---', inst: 'harp', oct: 1, vol: 0.05 }, lead: { pat: 'x-----x-x-------', inst: 'flute', vol: 0.05 },
    drums: { tom: 'x---------------', vol: 0.6 } },
  ending: { bpm: 72, key: 62, scale: 'major', seed: 79, chords: ['Dmaj7', 'Bm7', 'Gmaj7', 'Asus4', 'Dmaj7', 'F#m7', 'Gmaj7', 'A'],
    pad: { wave: 'triangle', cut: 2200, vol: 0.06 }, bass: { pat: 'x-------x---o---', vol: 0.08 },
    arp: { pat: 'x-x-x-x-x-x-x-x-', inst: 'harp', oct: 1, vol: 0.04 }, lead: { pat: 'x---x-x-x-------', inst: 'bell', vol: 0.05 } },
};
const BOSS_BASE = {
  pad: { wave: 'sawtooth', cut: 900, vol: 0.04, min: 0 }, bass: { pat: 'x-x-x-xxx-x-x-xx', vol: 0.08, min: 0, drive: true },
  arp: { pat: 'x-xx-xx-x-xx-xx-', inst: 'saw', oct: 1, vol: 0.03, min: 2 }, lead: { pat: 'x--x--x-x-x-x---', inst: 'brass', vol: 0.04, min: 3 },
  drums: { kick: 'x---x---x---x---', snare: '----x-------x---', hat: '-x-x-x-x-x-x-x-x', hat3: 'xxxxxxxxxxxxxxxx', vol: 0.8, min: 1, snareMin: 2 },
};
const BOSS = {
  spider: { bpm: 136, key: 50, scale: 'phrygian', seed: 101, chords: ['Dm', 'Eb', 'Dm', 'C'] },
  raven: { bpm: 146, key: 52, scale: 'minor', seed: 103, chords: ['Em', 'C', 'D', 'B'] },
  keeper: { bpm: 126, key: 55, scale: 'harmonic', seed: 107, chords: ['Gm', 'Eb', 'Cm', 'D'], tick: true },
  serpent: { bpm: 134, key: 57, scale: 'minor', seed: 109, chords: ['Am', 'F', 'G', 'Em'], bells: true },
  shade: { bpm: 112, key: 48, scale: 'harmonic', seed: 113, chords: ['Cm', 'Ab', 'Fm', 'G', 'Cm', 'Ab', 'Db', 'G'] },
};
export function song(name) {
  if (ZONE[name]) return ZONE[name];
  const b = BOSS[name.replace('boss:', '')] || BOSS.spider;
  return { ...BOSS_BASE, ...b, boss: true, drums: { ...BOSS_BASE.drums, tick: b.tick } };
}
export const SONGS = [...Object.keys(ZONE), ...Object.keys(BOSS).map(k => 'boss:' + k)];

// a melody for the whole chord loop: chord tones on strong steps, scale steps between
export function melody(S) {
  const rnd = rngOf(S.seed), sc = SCALES[S.scale], out = [];
  const inScale = (m) => sc.includes(((m - S.key) % 12 + 12) % 12);
  const pat = (S.lead && S.lead.pat) || 'x---x---x---x---';
  let prev = S.key + 12 + 7;
  for (let b = 0; b < S.chords.length; b++) {
    const ch = chord(S.chords[b]).map(n => n + 24), bar = [];
    for (let s = 0; s < 16; s++) {
      if (pat[s] !== 'x') { bar.push(null); continue; }
      let n;
      if (s % 8 === 0) { // strong: the chord tone nearest the last note
        const opts = []; for (const c of ch) for (const o of [-12, 0, 12]) opts.push(c + o);
        opts.sort((a, b2) => Math.abs(a - prev) - Math.abs(b2 - prev) + (rnd() - 0.5) * 3);
        n = opts[0];
      } else { // a step or a leap of a third within the scale
        const dir = rnd() < 0.5 ? -1 : 1, size = rnd() < 0.7 ? 1 : 2;
        n = prev; let k = 0; while (k < size) { n += dir; if (inScale(n)) k++; }
      }
      n = Math.max(S.key + 7, Math.min(S.key + 31, n));
      bar.push(n); prev = n;
    }
    out.push(bar);
  }
  return out;
}

export class Music {
  constructor(sound) {
    this.s = sound; this.ac = sound.ac; this.tracks = []; this.cur = null; this.intensity = 1;
    this.timer = setInterval(() => this._tick(), 30);
  }
  get key() { return this.cur ? this.cur.S.key : 65; }
  // the chord sounding now (midi), so other sounds can ring in tune
  nowChord() { const c = this.cur; if (!c) return chord('F'); return chord(c.S.chords[Math.floor(Math.max(0, c.step - 1) / 16) % c.S.chords.length]); }

  play(name) {
    if (this.cur && this.cur.name === name) return;
    const ac = this.ac, t = ac.currentTime;
    if (this.cur) { const old = this.cur; old.bus.gain.setTargetAtTime(0, t, 0.7); old.dying = t + 4; }
    const S = song(name), bus = ac.createGain();
    bus.gain.setValueAtTime(0, t); bus.gain.setTargetAtTime(S.boss ? 0.8 : 1, t + 0.05, S.boss ? 0.15 : 1.2);
    bus.connect(this.s.musicBus); const send = ac.createGain(); send.gain.value = S.boss ? 0.18 : 0.42; bus.connect(send).connect(this.s.reverb);
    const d16 = 60 / S.bpm / 4;
    // a boss track starts on the beat at once; a district fades in on the next bar
    this.cur = { name, S, bus, d16, step: 0, next: t + 0.08, mel: melody(S), loop: 0 };
    this.tracks.push(this.cur);
    this.intensity = 1;
  }
  stopAll() { const t = this.ac.currentTime; for (const k of this.tracks) { k.bus.gain.setTargetAtTime(0, t, 0.3); k.dying = t + 2; } this.cur = null; }

  _tick() {
    const ac = this.ac; if (!ac || ac.state !== 'running') return;
    const now = ac.currentTime;
    for (const k of this.tracks) {
      if (k.next < now - 0.1) k.next = now + 0.05; // woke from a pause: don't flood
      while (k.next < now + 0.18) { this._step(k, k.step, k.next); k.next += k.d16; k.step++; }
    }
    this.tracks = this.tracks.filter(k => { if (k.dying && now > k.dying) { k.bus.disconnect(); return false; } return true; });
  }

  _step(k, step, t) {
    const S = k.S, s = step % 16, bar = Math.floor(step / 16), ci = bar % S.chords.length, I = S.boss ? this.intensity : 9;
    const ch = chord(S.chords[ci]), out = k.bus, s16 = k.d16, barDur = s16 * 16;
    if (s === 0 && ci === 0 && bar > 0) k.loop++;
    const on = (L) => L && (L.min || 0) <= I;
    // pad: the chord, swelling in each bar
    if (s === 0 && on(S.pad)) this.s.inst.pad(ch, t, barDur * 1.02, S.pad, out);
    // bass
    if (on(S.bass)) {
      const c = S.bass.pat[s];
      if (c !== '-') {
        const n = ch[0] - 12 + (c === 'o' ? 7 : c === 'u' ? 12 : 0);
        let gap = 1; while (gap < 16 && S.bass.pat[(s + gap) % 16] === '-') gap++;
        this.s.inst.bass(n, t, S.bass.long ? barDur * 0.95 : s16 * (S.bass.drive ? 1.6 : gap * 0.92), S.bass, out);
      }
    }
    // arpeggio climbing the chord over two octaves
    if (on(S.arp) && S.arp.pat[s] === 'x') {
      const idx = S.arp.pat.slice(0, s).split('x').length - 1 + (S.boss ? 0 : bar % 2);
      const tones = [...ch, ...ch.map(n => n + 12)], n = tones[idx % tones.length] + 12 * (S.arp.oct || 1);
      this.s.inst.play(S.arp.inst, n, t, s16 * 2, S.arp.vol, out);
    }
    // melody: rests every few loops, an octave up on odd loops, thinned on the third
    if (on(S.lead)) {
      const L = S.lead, n = k.mel[ci][s];
      const rest = L.rest && k.loop % L.rest === L.rest - 1, thin = !S.boss && k.loop % 3 === 2 && s % 8 !== 0;
      if (n != null && !rest && !thin && (S.boss || k.loop > 0 || bar >= 2)) {
        let len = 1; while (s + len < 16 && L.pat[s + len] === '-' && len < 6) len++;
        const up = !S.boss && k.loop % 2 === 1 ? 12 : 0;
        this.s.inst.play(L.inst, n + up + 12 * (L.oct || 0), t, s16 * len * 0.95, L.vol, out);
      }
    }
    // drums
    const D = S.drums;
    if (D && (D.min || 0) <= I) {
      const v = D.vol;
      if (D.kick && D.kick[s] === 'x') this.s.inst.kick(t, 0.5 * v, out);
      if (D.snare && D.snare[s] === 'x' && I >= (D.snareMin || 0)) this.s.inst.snare(t, 0.3 * v, out);
      const hat = I >= 3 && D.hat3 ? D.hat3 : D.hat;
      if (hat && hat[s] === 'x') this.s.inst.hat(t, (s % 4 === 0 ? 0.14 : 0.08) * v, out, D.tick);
      if (D.tom && D.tom[s] === 'x') this.s.inst.tom(ch[0] - 12, t, 0.35 * v, out);
      if (S.boss && s === 0 && bar % 4 === 0 && I >= 2) this.s.inst.crash(t, 0.1 * v, out);
    }
    if (S.bells && s % 4 === 2 && I >= 2) this.s.inst.play('bell', ch[(s / 4 | 0) % ch.length] + 36, t, s16 * 3, 0.025, out);
  }
}
