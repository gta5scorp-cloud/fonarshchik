// Procedural sound via Web Audio. Starts only after a user gesture (iOS requirement).
const NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5]; // C major pentatonic-ish

export class Sound {
  constructor(storage) {
    this.ac = null;
    let m = false; try { m = localStorage.getItem('fonar.muted') === '1'; } catch { }
    this.muted = m;
    this.ambientOn = false;
  }

  unlock() {
    if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ac = new AC();
    this.master = this.ac.createGain();
    this.master.gain.value = this.muted ? 0 : 0.7;
    this.master.connect(this.ac.destination);
    // two buses under the master: the music beds and every sound effect, each with its own volume
    this.musicBus = this.ac.createGain(); this.musicBus.connect(this.master);
    this.sfx = this.ac.createGain(); this.sfx.connect(this.master);
    this.setVolumes(this.vol || { music: 7, sfx: 8 });
    const len = this.ac.sampleRate * 2;
    this.noise = this.ac.createBuffer(1, len, this.ac.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // silent blip to fully unlock on iOS
    const o = this.ac.createOscillator(), g = this.ac.createGain(); g.gain.value = 0; o.connect(g).connect(this.master); o.start(); o.stop(this.ac.currentTime + 0.01);
  }

  toggle() {
    this.muted = !this.muted;
    try { localStorage.setItem('fonar.muted', this.muted ? '1' : '0'); } catch { }
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.7, this.ac.currentTime, 0.05);
  }
  // music and sfx 0..10 (10 is a little louder than the original mix)
  setVolumes(v) {
    this.vol = { music: v.music, sfx: v.sfx };
    if (!this.ac) return;
    const t = this.ac.currentTime;
    this.musicBus.gain.setTargetAtTime((v.music / 7) ** 1.5, t, 0.05);
    this.sfx.gain.setTargetAtTime((v.sfx / 8) ** 1.5, t, 0.05);
  }
  suspend() { if (this.ac) this.ac.suspend(); }
  resume() { if (this.ac) this.ac.resume(); }

  _tone(freq, type, t0, dur, vol, dest = this.sfx) {
    const ac = this.ac, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(dest); o.start(t0); o.stop(t0 + dur + 0.05);
    return o;
  }

  light() {
    if (!this.ac) return;
    const t = this.ac.currentTime, f = NOTES[Math.floor(Math.random() * NOTES.length)];
    this._tone(f, 'sine', t, 1.2, 0.22);
    this._tone(f * 2, 'sine', t, 0.6, 0.08);
    this._tone(f * 3.01, 'triangle', t + 0.01, 0.35, 0.04);
    this._tone(f * 1.5, 'sine', t + 0.09, 0.9, 0.09);
  }

  wind() {
    if (!this.ac) return;
    const ac = this.ac, t = ac.currentTime;
    const src = ac.createBufferSource(); src.buffer = this.noise;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(300, t); bp.frequency.linearRampToValueAtTime(1200, t + 0.9); bp.frequency.linearRampToValueAtTime(400, t + 2);
    const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.18, t + 0.5); g.gain.linearRampToValueAtTime(0, t + 2);
    src.connect(bp).connect(g).connect(this.sfx); src.start(t); src.stop(t + 2.1);
  }

  _noise(t0, dur, vol, freq, q = 1, type = 'bandpass', sweep = null) {
    const ac = this.ac, src = ac.createBufferSource(); src.buffer = this.noise;
    const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t0);
    if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t0 + dur);
    const g = ac.createGain(); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(this.sfx); src.start(t0, Math.random()); src.stop(t0 + dur + 0.05);
  }
  _sweep(f0, f1, type, t0, dur, vol) {
    const ac = this.ac, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.sfx); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  // short effects; each is cheap and rate-limited by the caller's events
  play(name) {
    if (!this.ac) return;
    const t = this.ac.currentTime;
    switch (name) {
      case 'shot': this._tone(1400 + Math.random() * 200, 'square', t, 0.04, 0.018); break;
      case 'hit': this._sweep(600, 250, 'square', t, 0.06, 0.05); break;
      case 'kill': this._sweep(900, 120, 'triangle', t, 0.18, 0.12); this._noise(t, 0.15, 0.12, 1800, 2); break;
      case 'hurt': this._sweep(300, 70, 'sawtooth', t, 0.3, 0.14); this._noise(t, 0.2, 0.15, 500, 1); break;
      case 'dash': this._noise(t, 0.22, 0.22, 600, 1.2, 'bandpass', 3000); break;
      case 'break': this._noise(t, 0.3, 0.35, 900, 0.8, 'lowpass', 200); this._tone(110, 'square', t, 0.12, 0.08); break;
      case 'pickup': this._tone(1568 + Math.random() * 300, 'sine', t, 0.12, 0.05); break;
      case 'great': for (const [i, f] of [261.63, 329.63, 392, 523.25, 659.25].entries()) { this._tone(f, 'sine', t + i * 0.09, 2.4, 0.11); this._tone(f * 2, 'triangle', t + i * 0.09, 1.2, 0.03); } break;
      case 'shard': for (const [i, f] of [783.99, 987.77, 1174.66, 1567.98].entries()) this._tone(f, 'sine', t + i * 0.07, 0.9, 0.08); break;
      case 'roar': this._sweep(140, 45, 'sawtooth', t, 1.4, 0.2); this._noise(t, 1.2, 0.25, 400, 0.7, 'lowpass', 120); break;
      case 'slam': this._sweep(90, 30, 'sine', t, 0.5, 0.35); this._noise(t, 0.35, 0.3, 300, 0.8, 'lowpass'); break;
      case 'tell': this._sweep(500, 900, 'triangle', t, 0.35, 0.05); break;
      case 'web': this._noise(t, 0.2, 0.08, 2500, 3); break;
      case 'defeat': this._sweep(400, 40, 'sawtooth', t, 2, 0.16); for (const [i, f] of [392, 493.88, 587.33, 783.99].entries()) this._tone(f, 'sine', t + 1 + i * 0.15, 2.5, 0.1); break;
      case 'ability': for (const [i, f] of [523.25, 659.25, 783.99, 1046.5, 1318.5].entries()) this._tone(f, 'triangle', t + i * 0.11, 1.5, 0.08); break;
      case 'buy': this._tone(1046.5, 'sine', t, 0.3, 0.08); this._tone(1318.5, 'sine', t + 0.08, 0.5, 0.08); break;
      case 'deny': this._tone(180, 'square', t, 0.15, 0.05); break;
      case 'talk': this._tone(380 + Math.random() * 140, 'square', t, 0.04, 0.025); break;
      case 'caw': this._sweep(720, 380, 'sawtooth', t, 0.22, 0.09); this._sweep(680, 330, 'sawtooth', t + 0.26, 0.28, 0.08); this._noise(t, 0.5, 0.08, 1400, 2); break;
      case 'burn': this._noise(t, 0.18, 0.07, 2200, 1.5, 'bandpass', 900); break;
      case 'heart': this._sweep(110, 55, 'sine', t, 0.14, 0.22); this._sweep(100, 50, 'sine', t + 0.22, 0.12, 0.15); break;
      case 'ui': this._tone(880, 'sine', t, 0.08, 0.05); break;
      case 'chime': for (const [i, f] of [392, 587.33, 783.99].entries()) { this._tone(f, 'sine', t + i * 0.02, 2.2, 0.08); this._tone(f * 2.76, 'sine', t + i * 0.02, 0.8, 0.02); } break;
      case 'echo': for (const [i, f] of [659.25, 783.99, 987.77, 1318.5].entries()) { this._tone(f, 'sine', t + i * 0.18, 1.8, 0.05); this._tone(f * 1.003, 'sine', t + i * 0.18 + 0.05, 1.8, 0.03); } break;
    }
  }

  over() {
    if (!this.ac) return;
    const ac = this.ac, t = ac.currentTime;
    const o = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(40, t + 1.4);
    lp.type = 'lowpass'; lp.frequency.value = 600;
    g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
    o.connect(lp).connect(g).connect(this.sfx); o.start(t); o.stop(t + 1.6);
  }

  // Per-zone ambient beds that crossfade; plus a boss layer.
  _bed(notes, type, cutoff, vol) {
    const ac = this.ac, out = ac.createGain(); out.gain.value = 0;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cutoff;
    lp.connect(out).connect(this.musicBus);
    for (const [f, det] of notes) {
      const o = ac.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det;
      const g = ac.createGain(); g.gain.value = 0.25;
      const lfo = ac.createOscillator(); lfo.frequency.value = 0.06 + Math.random() * 0.1;
      const lg = ac.createGain(); lg.gain.value = 0.18; lfo.connect(lg).connect(g.gain);
      o.connect(g).connect(lp); o.start(); lfo.start();
    }
    return { out, vol };
  }
  zone(name) {
    if (!this.ac) return;
    if (!this.beds) {
      this.beds = {
        hub: this._bed([[130.81, -4], [196, 3], [261.63, 6], [329.63, -2]], 'triangle', 900, 0.05),
        catacombs: this._bed([[55, 0], [82.41, 4], [110, -3], [130.81, 5]], 'sawtooth', 260, 0.06),
        roofs: this._bed([[146.83, -3], [220, 4], [277.18, -6], [329.63, 3], [440, 0]], 'sine', 1400, 0.05), // airy D lydian
        clock: this._bed([[98, 0], [146.83, -4], [196, 5], [233.08, -3], [293.66, 2]], 'triangle', 700, 0.045), // G minor, warm brass
        crystal: this._bed([[110, 0], [164.81, 3], [207.65, -4], [246.94, 5], [329.63, -2]], 'sine', 1800, 0.05), // A, a cold open fifth with a glassy major third
        lighthouse: this._bed([[87.31, 0], [130.81, -3], [174.61, 4], [220, -5], [261.63, 2]], 'triangle', 1100, 0.045), // F, wide and calm
        boss: this._bed([[73.42, 0], [77.78, 6], [110, -5], [146.83, 3]], 'sawtooth', 700, 0),
      };
      const tick = () => { // hub twinkles, catacomb drips
        if (!this.ac) return;
        const t = this.ac.currentTime;
        if (this.cur === 'hub') this._tone(NOTES[Math.floor(Math.random() * NOTES.length)] * 2, 'sine', t, 1.5, 0.025);
        else if (this.cur === 'catacombs') { const f = 1200 + Math.random() * 900; this._sweep(f, f * 1.8, 'sine', t, 0.12, 0.04); }
        else if (this.cur === 'crystal') { const f = [1318.5, 1567.98, 1760, 2093, 2637][Math.floor(Math.random() * 5)]; this._tone(f, 'sine', t, 2.6, 0.022); this._tone(f * 1.5, 'sine', t + 0.07, 2, 0.01); } // the crystals ring
        else if (this.cur === 'lighthouse') { if (Math.random() < 0.5) this.wind(); else this._tone([349.23, 440, 523.25, 698.46][Math.floor(Math.random() * 4)], 'sine', t, 3, 0.02); }
        else if (this.cur === 'roofs') { if (Math.random() < 0.4) this.wind(); else this._tone([587.33, 659.25, 739.99, 880, 987.77][Math.floor(Math.random() * 5)] * 2, 'sine', t, 2.2, 0.02); }
        setTimeout(tick, 1200 + Math.random() * 2600);
      };
      setTimeout(tick, 1500);
      let tk = 0; // the clock tower ticks in time
      setInterval(() => { if (this.ac && this.cur === 'clock' && !this.muted) { const t = this.ac.currentTime; this._tone(tk++ % 2 ? 1760 : 1320, 'square', t, 0.025, 0.012); this._noise(t, 0.03, 0.03, 4000, 4); } }, 500);
    }
    this.cur = name;
    const t = this.ac.currentTime;
    for (const [k, b] of Object.entries(this.beds)) if (k !== 'boss') b.out.gain.setTargetAtTime(k === name ? b.vol : 0, t, 1.2);
  }
  bossMusic(on) {
    if (!this.ac || !this.beds) return;
    const b = this.beds.boss, t = this.ac.currentTime;
    b.out.gain.setTargetAtTime(on ? 0.07 : 0, t, on ? 0.5 : 2);
    if (on && !this._pulse) {
      this._pulse = setInterval(() => { if (!this.ac) return; const t2 = this.ac.currentTime; this._sweep(80, 40, 'sine', t2, 0.25, 0.18); this._sweep(80, 40, 'sine', t2 + 0.3, 0.2, 0.12); }, 1100);
    }
    if (!on && this._pulse) { clearInterval(this._pulse); this._pulse = null; }
  }
}
