// Procedural sound via Web Audio. Starts only after a user gesture (iOS requirement).
// Two buses (music, effects) under a master; both send into one shared reverb, so everything
// sits in the same stone-and-night space. Music lives in music.js; instruments and effects here.
import { Music, mtof } from './music.js';

export class Sound {
  constructor() {
    this.ac = null;
    let m = false; try { m = localStorage.getItem('fonar.muted') === '1'; } catch { }
    this.muted = m; this.zoneName = 'hub'; this.last = {};
  }

  unlock() {
    if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ac = this.ac = new AC();
    this.master = ac.createGain(); this.master.gain.value = this.muted ? 0 : 0.8;
    // a gentle limiter so stacked hits never clip
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2;
    // under water everything goes muffled: a lowpass the flame's bubble opens and closes
    this.lp = ac.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 20000; this.lp.Q.value = 0.8;
    this.master.connect(this.lp).connect(comp).connect(ac.destination);
    this.duckK = 1;
    this.musicBus = ac.createGain(); this.musicBus.connect(this.master);
    this.sfx = ac.createGain(); this.sfx.connect(this.master);
    // the space: a generated hall impulse (2.6 s, darker as it fades) and a soft echo
    this.reverb = ac.createConvolver(); this.reverb.buffer = this._impulse(2.6);
    const wet = ac.createGain(); wet.gain.value = 0.55; this.reverb.connect(wet).connect(this.master);
    const sfxSend = ac.createGain(); sfxSend.gain.value = 0.22; this.sfx.connect(sfxSend).connect(this.reverb);
    this.echo = ac.createDelay(1); this.echo.delayTime.value = 0.36;
    const fb = ac.createGain(); fb.gain.value = 0.32; const eg = ac.createGain(); eg.gain.value = 0.3; const elp = ac.createBiquadFilter(); elp.type = 'lowpass'; elp.frequency.value = 2400;
    this.echo.connect(elp).connect(fb).connect(this.echo); elp.connect(eg).connect(this.master);
    this.setVolumes(this.vol || { music: 7, sfx: 8 });
    const len = ac.sampleRate * 2;
    this.noise = ac.createBuffer(1, len, ac.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this._initInst();
    this.music = new Music(this);
    this.music.play(this.zoneName);
    const o = ac.createOscillator(), g = ac.createGain(); g.gain.value = 0; o.connect(g).connect(this.master); o.start(); o.stop(ac.currentTime + 0.01);
    this._ambient();
  }

  _initInst() { this.inst = new Instruments(this); }
  _impulse(sec) {
    const ac = this.ac, n = Math.floor(ac.sampleRate * sec), buf = ac.createBuffer(2, n, ac.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c); let lp = 0;
      for (let i = 0; i < n; i++) { const k = i / n, a = 0.7 - 0.6 * k; lp += (Math.random() * 2 - 1 - lp) * a; d[i] = lp * Math.pow(1 - k, 2.4) * (i < 80 ? i / 80 : 1); }
    }
    return buf;
  }

  toggle() {
    this.muted = !this.muted;
    try { localStorage.setItem('fonar.muted', this.muted ? '1' : '0'); } catch { }
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.8, this.ac.currentTime, 0.05);
  }
  setVolumes(v) {
    this.vol = { music: v.music, sfx: v.sfx };
    if (!this.ac) return;
    const t = this.ac.currentTime;
    this.musicBus.gain.setTargetAtTime(0.55 * (v.music / 7) ** 1.5 * (this.duckK ?? 1), t, 0.12);
    this.sfx.gain.setTargetAtTime(1.4 * (v.sfx / 8) ** 1.5, t, 0.05);
  }
  // the music steps back while someone speaks or the game is paused
  duck(k) { if (this.duckK === k) return; this.duckK = k; if (this.ac) this.setVolumes(this.vol); }
  underwater(on) { if (!this.ac || this._uw === on) return; this._uw = on; this.lp.frequency.setTargetAtTime(on ? 650 : 20000, this.ac.currentTime, on ? 0.08 : 0.2); }
  suspend() { if (this.ac) this.ac.suspend(); }
  resume() { if (this.ac) this.ac.resume(); }

  // ---- building blocks
  _tone(freq, type, t0, dur, vol, dest = this.sfx, f1 = null) {
    const ac = this.ac, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.009); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(dest); o.start(t0); o.stop(t0 + dur + 0.05);
    return o;
  }
  _sweep(f0, f1, type, t0, dur, vol, dest = this.sfx) { return this._tone(f0, type, t0, dur, vol, dest, f1); }
  _noise(t0, dur, vol, freq, q = 1, type = 'bandpass', sweep = null, dest = this.sfx) {
    const ac = this.ac, src = ac.createBufferSource(); src.buffer = this.noise;
    const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t0);
    if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t0 + dur);
    const g = ac.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(dest); src.start(t0, Math.random()); src.stop(t0 + dur + 0.05);
  }
  // a two-operator FM voice: bells, metal, glass
  _fm(fc, ratio, index, t0, dur, vol, dest = this.sfx) {
    const ac = this.ac, c = ac.createOscillator(), m = ac.createOscillator(), mg = ac.createGain(), g = ac.createGain();
    c.frequency.value = fc; m.frequency.value = fc * ratio;
    mg.gain.setValueAtTime(fc * index, t0); mg.gain.exponentialRampToValueAtTime(fc * index * 0.05 + 0.01, t0 + dur);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    m.connect(mg).connect(c.frequency); c.connect(g).connect(dest);
    c.start(t0); m.start(t0); c.stop(t0 + dur + 0.05); m.stop(t0 + dur + 0.05);
  }
  // notes of the chord playing now, a few octaves up: effects ring in tune with the music
  _inKey(oct = 2) { const ch = this.music ? this.music.nowChord() : [53, 57, 60]; return ch.map(n => mtof(n + 12 * oct)); }

  light() {
    if (!this.ac) return;
    const t = this.ac.currentTime, ch = this._inKey(2), f = ch[Math.floor(Math.random() * ch.length)];
    this._fm(f, 3.5, 1.2, t, 1.6, 0.07); this._tone(f * 2, 'sine', t, 0.8, 0.05);
    this._tone(ch[(ch.indexOf(f) + 1) % ch.length] * 2, 'sine', t + 0.09, 1.2, 0.04);
    this._noise(t, 0.3, 0.05, 6000, 2, 'highpass');
  }

  wind() {
    if (!this.ac) return;
    const ac = this.ac, t = ac.currentTime;
    const src = ac.createBufferSource(); src.buffer = this.noise;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(300, t); bp.frequency.linearRampToValueAtTime(1300, t + 0.9); bp.frequency.linearRampToValueAtTime(400, t + 2);
    const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16, t + 0.5); g.gain.linearRampToValueAtTime(0, t + 2);
    src.connect(bp).connect(g).connect(this.sfx); src.start(t); src.stop(t + 2.1);
  }

  // short effects. arg: shot heat 0..1 and the like
  // pan: -1 (left) .. 1 (right), where the sound happened on the screen
  play(name, arg = 0, pan = 0) {
    if (!this.ac) return;
    const t = this.ac.currentTime;
    // the same sound twice within 30 ms is one sound
    if (this.last[name] && t - this.last[name] < 0.03) return; this.last[name] = t;
    const K = () => this._inKey(2), G = LOUDER[name], bus = this.sfx;
    let out = bus;
    if (pan && this.ac.createStereoPanner) { const pn = this.ac.createStereoPanner(); pn.pan.value = Math.max(-0.8, Math.min(0.8, pan)); pn.connect(bus); out = pn; }
    if (G || out !== bus) { const g = this.ac.createGain(); g.gain.value = G || 1; g.connect(out); this.sfx = g; }
    try { this._play(name, arg, t, K); } finally { this.sfx = bus; }
  }
  _play(name, arg, t, K) {
    switch (name) {
      case 'shot': { const f = 820 + arg * 520 + Math.random() * 60; this._sweep(f, f * 0.62, 'sine', t, 0.07, 0.035); this._noise(t, 0.025, 0.02, 5000, 2, 'highpass'); break; }
      case 'hit': this._sweep(520, 190, 'square', t, 0.05, 0.03); this._noise(t, 0.05, 0.07, 2600, 1.4); this._tone(80, 'sine', t, 0.06, 0.08); break;
      case 'kill': { const ch = K(); this._noise(t, 0.28, 0.13, 3200, 0.8, 'lowpass', 260); this._sweep(130, 45, 'sine', t, 0.22, 0.2); this._fm(ch[Math.floor(Math.random() * ch.length)] * 2, 2, 0.6, t + 0.02, 0.5, 0.04); break; }
      case 'hurt': this._sweep(170, 48, 'sine', t, 0.28, 0.32); this._sweep(240, 80, 'sawtooth', t, 0.22, 0.07); this._noise(t, 0.18, 0.14, 700, 0.8, 'lowpass', 150); break;
      case 'dash': this._noise(t, 0.2, 0.17, 700, 1.3, 'bandpass', 3400); this._sweep(260, 620, 'sine', t, 0.14, 0.03); break;
      case 'ram': this._sweep(140, 38, 'sine', t, 0.22, 0.34); this._noise(t, 0.12, 0.22, 1800, 1); this._sweep(900, 300, 'square', t, 0.06, 0.03); break;
      case 'dodge': { const ch = K(); this._sweep(1400, 280, 'sine', t, 0.55, 0.06); this._noise(t, 0.5, 0.08, 4000, 1, 'bandpass', 300); ch.forEach((f, i) => this._fm(f, 2.01, 0.8, t + 0.03 + i * 0.04, 1.1, 0.035)); break; }
      case 'reflect': this._fm(1760, 3.5, 2, t, 0.35, 0.06); this._sweep(1900, 3200, 'square', t, 0.05, 0.02); break;
      case 'shield': { const ch = K(); ch.forEach((f, i) => this._tone(f * 2, 'sine', t + i * 0.05, 0.8, 0.035)); this._noise(t, 0.4, 0.03, 7000, 3, 'highpass'); break; }
      case 'shieldBreak': this._noise(t, 0.45, 0.22, 6000, 0.7, 'highpass'); [1760, 1318, 988].forEach((f, i) => this._fm(f, 2.7, 1.5, t + i * 0.05, 0.5, 0.05)); break;
      case 'nova': { const ch = K(); this._sweep(90, 28, 'sine', t, 1.1, 0.4); this._noise(t, 0.9, 0.22, 300, 0.8, 'bandpass', 7000); ch.forEach((f, i) => { this._tone(f, 'triangle', t + 0.05 + i * 0.06, 2, 0.05); this._tone(f * 2, 'sine', t + 0.05 + i * 0.06, 1.5, 0.03); }); break; }
      case 'heat': { const ch = K(); ch.forEach((f, i) => this._tone(f * 2, 'triangle', t + i * 0.06, 0.4, 0.04)); break; }
      case 'stun': for (let i = 0; i < 5; i++) this._fm(i % 2 ? 1046 : 1396, 1.5, 1, t + i * 0.08, 0.2, 0.035); break;
      case 'explode': this._noise(t, 0.6, 0.35, 1400, 0.7, 'lowpass', 90); this._sweep(95, 28, 'sine', t, 0.55, 0.38); break;
      case 'charge': this._sweep(180, 1300, 'sine', t, 0.6, 0.04); this._sweep(185, 1310, 'sawtooth', t, 0.6, 0.012); break;
      case 'zap': this._sweep(2200, 180, 'sawtooth', t, 0.32, 0.05); this._noise(t, 0.3, 0.08, 3000, 3, 'bandpass', 500); break;
      case 'split': this._noise(t, 0.09, 0.14, 5200, 2, 'highpass'); this._fm(2093, 2.76, 1.6, t, 0.6, 0.04); this._fm(2637, 2.76, 1.6, t + 0.04, 0.5, 0.03); break;
      case 'blink': this._sweep(260, 2200, 'sine', t, 0.16, 0.05); this._noise(t, 0.16, 0.06, 900, 1, 'bandpass', 5000); break;
      case 'swoop': this._noise(t, 0.4, 0.12, 2400, 2, 'bandpass', 500); this._sweep(900, 300, 'triangle', t, 0.35, 0.03); break;
      case 'puff': this._noise(t, 0.35, 0.08, 400, 1, 'lowpass', 1200); this._sweep(200, 330, 'sine', t, 0.3, 0.05); break;
      case 'thunder': this._noise(t, 1.4, 0.4, 2500, 0.6, 'lowpass', 70); this._sweep(70, 30, 'sine', t, 1, 0.3); this._noise(t, 0.08, 0.3, 6000, 1, 'highpass'); break;
      case 'freeze': this._sweep(2400, 600, 'sine', t, 0.8, 0.05); [0, 0.1, 0.2].forEach(d => this._fm(1568, 3.01, 2.2, t + d, 0.6, 0.03)); break;
      case 'unfreeze': this._sweep(500, 2600, 'sine', t, 0.5, 0.05); this._noise(t, 0.4, 0.1, 800, 1, 'bandpass', 6000); break;
      case 'burrow': this._noise(t, 0.7, 0.26, 600, 0.8, 'lowpass', 120); this._sweep(120, 50, 'sawtooth', t, 0.6, 0.05); break;
      case 'crack': this._noise(t, 0.12, 0.18, 4000, 1.5, 'bandpass'); this._noise(t + 0.08, 0.1, 0.12, 3000, 1.5, 'bandpass'); break;
      case 'phase': { this._sweep(60, 30, 'sine', t, 1.4, 0.4); this._noise(t, 1.2, 0.2, 200, 0.7, 'lowpass', 2000); const ch = K(); ch.forEach((f, i) => this._tone(f / 2, 'sawtooth', t + i * 0.03, 1.4, 0.03)); break; }
      case 'break': this._noise(t, 0.3, 0.32, 1000, 0.8, 'lowpass', 180); this._tone(110, 'square', t, 0.1, 0.06); this._noise(t + 0.05, 0.15, 0.1, 3000, 2); break;
      case 'pickup': { // sparks picked up in a row climb the chord, like a little glissando
        const ch = K(), i = Math.floor(arg) % 9, f = ch[i % ch.length] * 2 * Math.pow(2, Math.floor(i / ch.length));
        this._tone(f, 'sine', t, 0.16, 0.045); this._tone(f * 2, 'sine', t, 0.08, 0.012); break;
      }
      case 'great': { const ch = K(); [...ch.map(f => f / 2), ...ch].forEach((f, i) => { this._tone(f, 'sine', t + i * 0.08, 2.6, 0.08); this._fm(f * 2, 2, 0.5, t + i * 0.08, 1.4, 0.025); }); this._sweep(70, 40, 'sine', t, 1.2, 0.2); break; }
      case 'shard': { const ch = K(); [...ch, ch[0] * 2].forEach((f, i) => this._fm(f * 2, 3.5, 0.9, t + i * 0.07, 1.1, 0.05)); break; }
      case 'roar': {
        this._sweep(150, 42, 'sawtooth', t, 1.5, 0.16); this._sweep(110, 35, 'square', t, 1.3, 0.06);
        this._noise(t, 1.3, 0.26, 500, 0.6, 'lowpass', 110); this._noise(t + 0.1, 1, 0.12, 180, 4, 'bandpass', 90); break;
      }
      case 'slam': this._sweep(95, 28, 'sine', t, 0.55, 0.42); this._noise(t, 0.4, 0.32, 320, 0.8, 'lowpass', 60); this._noise(t, 0.06, 0.15, 3000, 1); break;
      case 'tell': this._fm(880, 1.5, 1.2, t, 0.35, 0.05); this._sweep(500, 1000, 'triangle', t, 0.3, 0.03); break;
      case 'web': this._noise(t, 0.22, 0.09, 2600, 3); this._sweep(700, 1600, 'sine', t, 0.12, 0.02); break;
      case 'defeat': { this._sweep(420, 36, 'sawtooth', t, 2.2, 0.14); this._noise(t, 2, 0.2, 2000, 0.6, 'lowpass', 80); const ch = K(); [...ch, ch[0] * 2, ch[1] * 2].forEach((f, i) => { this._tone(f, 'sine', t + 1 + i * 0.16, 3, 0.08); this._fm(f * 2, 2, 0.4, t + 1 + i * 0.16, 2, 0.02); }); break; }
      case 'ability': { const ch = K(); [...ch, ...ch.map(f => f * 2)].forEach((f, i) => { this._tone(f, 'triangle', t + i * 0.1, 1.6, 0.06); this._fm(f, 2, 0.4, t + i * 0.1, 1.2, 0.025); }); break; }
      case 'buy': this._fm(1046.5, 3.5, 1, t, 0.4, 0.06); this._fm(1568, 3.5, 1, t + 0.08, 0.6, 0.06); break;
      case 'deny': this._tone(180, 'square', t, 0.12, 0.04); this._tone(150, 'square', t + 0.1, 0.15, 0.04); break;
      case 'talk': { const ch = K(); this._tone(ch[Math.floor(Math.random() * ch.length)] * (arg || 0.5) * (1 + Math.random() * 0.1), 'triangle', t, 0.05, 0.03); break; }
      case 'trophy': { const ch = K(); ch.concat(ch.map(f => f * 2)).forEach((f, i) => this._fm(f, 3.5, 0.9, t + i * 0.07, 1.2, 0.05)); this._noise(t, 0.6, 0.04, 7000, 1, 'highpass'); break; }
      case 'combo': { const ch = K(); [0, 1, 2].forEach(i => this._tone(ch[i % ch.length] * (2 + arg), 'triangle', t + i * 0.05, 0.25, 0.05)); break; }
      case 'clay': this._noise(t, 0.12, 0.2, 2200, 1.2, 'bandpass', 900); this._tone(330 + Math.random() * 120, 'triangle', t, 0.06, 0.06); this._noise(t + 0.03, 0.2, 0.06, 4000, 2, 'highpass'); break;
      case 'wisp': { const ch = K(); ch.forEach((f, i) => this._fm(f * 4, 2.76, 0.7, t + i * 0.04, 0.8, 0.035)); break; }
      case 'phoenix': this._sweep(200, 900, 'sawtooth', t, 0.5, 0.06); this._sweep(300, 1400, 'sine', t, 0.6, 0.12); this._noise(t, 0.8, 0.12, 900, 0.7, 'bandpass', 4000); break;
      case 'crit': this._sweep(1800, 900, 'square', t, 0.05, 0.025); this._noise(t, 0.04, 0.06, 6000, 2, 'highpass'); break;
      case 'caw': this._sweep(760, 380, 'sawtooth', t, 0.24, 0.08); this._sweep(700, 330, 'sawtooth', t + 0.27, 0.3, 0.07); this._noise(t, 0.55, 0.08, 1400, 2); break;
      case 'burn': this._noise(t, 0.2, 0.06, 2400, 1.5, 'bandpass', 900); break;
      case 'ui': this._fm(988, 2, 0.6, t, 0.12, 0.05); break;
      case 'portal': { this._sweep(110, 880, 'sine', t, 0.8, 0.09); this._sweep(220, 1760, 'triangle', t + 0.05, 0.7, 0.03); const ch = K(); ch.forEach((f, i) => this._fm(f * 2, 3, 0.8, t + 0.35 + i * 0.06, 1.4, 0.04)); this._noise(t, 0.9, 0.05, 3000, 0.7, 'bandpass'); break; }
      case 'chime': [392, 587.33, 783.99].forEach((f, i) => this._fm(f, 2.76, 1.2, t + i * 0.02, 2.4, 0.06)); break;
      case 'echo': [659.25, 783.99, 987.77, 1318.5].forEach((f, i) => { this._tone(f, 'sine', t + i * 0.18, 1.8, 0.05, this.echo); this._tone(f, 'sine', t + i * 0.18, 1.8, 0.04); }); break;
      case 'meteor': this._sweep(120, 30, 'sine', t, 0.6, 0.45); this._noise(t, 0.5, 0.32, 900, 0.8, 'lowpass', 80); this._sweep(1500, 200, 'sawtooth', t, 0.12, 0.04); break;
      case 'whirl': { this._noise(t, 0.55, 0.22, 900, 1.2, 'bandpass', 4200); this._sweep(200, 900, 'sawtooth', t, 0.35, 0.05); const ch = K(); ch.forEach((f, i) => this._fm(f * 2, 2, 1.2, t + 0.05 + i * 0.03, 0.5, 0.035)); break; }
      case 'charged': { const ch = K(); this._fm(ch[0] * 4, 3.01, 1, t, 0.5, 0.05); this._tone(ch[2 % ch.length] * 4, 'sine', t + 0.06, 0.4, 0.03); break; }
      case 'lance': this._sweep(2600, 500, 'sawtooth', t, 0.16, 0.05); this._sweep(1300, 260, 'sine', t, 0.2, 0.08); this._noise(t, 0.1, 0.08, 5000, 2, 'highpass'); break;
      case 'chain': this._noise(t, 0.25, 0.14, 4500, 2.5, 'bandpass', 900); this._sweep(3000, 400, 'square', t, 0.12, 0.03); this._sweep(2400, 700, 'square', t + 0.05, 0.1, 0.025); break;
      case 'mirage': this._sweep(600, 1800, 'sine', t, 0.18, 0.05); this._noise(t, 0.2, 0.12, 2400, 1, 'bandpass', 500); this._sweep(110, 50, 'sine', t, 0.2, 0.18); break;
      case 'ward': this._fm(1318.5, 1.5, 2, t, 0.25, 0.05); this._noise(t, 0.08, 0.05, 7000, 2, 'highpass'); break;
      case 'pillar': this._noise(t, 0.5, 0.25, 600, 0.8, 'lowpass', 2400); this._sweep(80, 240, 'sawtooth', t, 0.35, 0.05); break;
      case 'brute': this._sweep(90, 40, 'square', t, 0.4, 0.08); this._noise(t, 0.35, 0.2, 400, 1, 'lowpass', 100); break;
      case 'mortar': this._sweep(300, 90, 'sine', t, 0.25, 0.2); this._noise(t, 0.15, 0.12, 1500, 1); break;
      case 'arm': for (let i = 0; i < 3; i++) this._tone(1760, 'square', t + i * 0.12, 0.05, 0.03); break;
      case 'rage': { this._sweep(220, 40, 'sawtooth', t, 2, 0.16); this._sweep(160, 30, 'square', t, 1.8, 0.08); this._noise(t, 1.8, 0.3, 300, 0.6, 'lowpass', 60); const ch = K(); ch.forEach((f, i) => this._tone(f / 4, 'sawtooth', t + i * 0.05, 2, 0.04)); break; }
      case 'heart': this._sweep(110, 52, 'sine', t, 0.15, 0.26); this._sweep(100, 48, 'sine', t + 0.22, 0.13, 0.17); break;
    }
  }

  over() {
    if (!this.ac) return;
    const t = this.ac.currentTime;
    this._sweep(220, 40, 'sawtooth', t, 1.5, 0.12); this._sweep(110, 30, 'sine', t, 1.6, 0.3);
    [523.25, 466.16, 392, 311.13].forEach((f, i) => this._tone(f, 'triangle', t + 0.3 + i * 0.22, 1.2, 0.05));
  }

  // music: the district's piece; a boss track while a fight lasts, its layers growing with the phase
  zone(name) { this.zoneName = name; if (this.music && !this.inBoss) this.music.play(name); }
  bossMusic(on, kind = 'spider') {
    this.inBoss = on;
    if (!this.music) return;
    if (on) this.music.play('boss:' + kind); else this.music.play(this.zoneName);
  }
  bossPhase(n) { if (this.music && this.inBoss) this.music.intensity = n; }
  ending(on) { this.inBoss = false; if (this.music) this.music.play(on ? 'ending' : this.zoneName); }

  // small sounds of each place between the notes: drips, ringing crystals, wind, the clock
  _ambient() {
    const tick = () => {
      if (!this.ac) return;
      if (this.ac.state === 'running' && !this.inBoss) {
        const t = this.ac.currentTime, z = this.zoneName, r = Math.random();
        if (z === 'catacombs') { const f = 1400 + r * 900; this._sweep(f, f * 1.9, 'sine', t, 0.1, 0.03, this.echo); }
        else if (z === 'crystal') { const f = [1318.5, 1567.98, 1760, 2093, 2637][Math.floor(r * 5)]; this._fm(f, 3.5, 0.5, t, 2.4, 0.015); }
        else if (z === 'lighthouse' || z === 'roofs') { if (r < 0.5) this.wind(); }
        else if (z === 'hub' && r < 0.3) this._noise(t, 1.5, 0.015, 900, 0.5, 'lowpass');
      }
      setTimeout(tick, 1600 + Math.random() * 3000);
    };
    setTimeout(tick, 2000);
  }
}

// small, frequent sounds need a lift to sit above the music
const LOUDER = { clay: 2, crit: 2, shot: 2.2, hit: 2.2, dash: 2.5, pickup: 2.5, talk: 3, ui: 2.5, web: 2.5, burn: 2.5, blink: 2.5, swoop: 2.2, zap: 2.5, tell: 2.2, charge: 2.2, reflect: 2.5, puff: 2.5, unfreeze: 2, break: 1.8, crack: 1.5, deny: 1.6 };

// the orchestra the sequencer plays
class Instruments {
  constructor(s) { this.s = s; this.ac = s.ac; }
  _env(g, t, a, peak, dur, rel = 0.3) {
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak, t + Math.max(a, dur)); g.gain.linearRampToValueAtTime(0.0001, t + Math.max(a, dur) + rel);
  }
  pad(notes, t, dur, c, out) {
    const ac = this.ac, lp = ac.createBiquadFilter(), g = ac.createGain();
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(c.cut * 0.6, t); lp.frequency.linearRampToValueAtTime(c.cut, t + dur * 0.5); lp.Q.value = 0.7;
    this._env(g, t, Math.min(0.35, dur * 0.2), c.vol, dur, 1.1);
    lp.connect(g).connect(out);
    for (const n of notes) for (const det of [-7, 7]) {
      const o = ac.createOscillator(); o.type = c.wave; o.frequency.value = mtof(n); o.detune.value = det + (Math.random() - 0.5) * 4;
      const og = ac.createGain(); og.gain.value = 1 / notes.length; o.connect(og).connect(lp); o.start(t); o.stop(t + dur + 1.2);
    }
  }
  bass(n, t, dur, c, out) {
    const ac = this.ac, f = mtof(n), lp = ac.createBiquadFilter(), g = ac.createGain();
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(c.drive ? 1400 : 700, t); lp.frequency.exponentialRampToValueAtTime(c.drive ? 300 : 240, t + Math.min(0.3, dur)); lp.Q.value = c.drive ? 6 : 2;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(c.vol, t + 0.01); g.gain.setTargetAtTime(c.vol * 0.55, t + 0.05, 0.15); g.gain.setTargetAtTime(0.0001, t + dur, 0.06);
    lp.connect(g).connect(out);
    const a = ac.createOscillator(), b = ac.createOscillator(); a.type = 'sine'; b.type = c.drive ? 'sawtooth' : 'triangle';
    a.frequency.value = f; b.frequency.value = f; b.detune.value = 5;
    const bg = ac.createGain(); bg.gain.value = c.drive ? 0.6 : 0.4; a.connect(lp); b.connect(bg).connect(lp);
    for (const o of [a, b]) { o.start(t); o.stop(t + dur + 0.4); }
  }
  // tuned voices: n is midi
  play(kind, n, t, dur, vol, out) {
    const s = this.s, f = mtof(n);
    switch (kind) {
      case 'bell': s._fm(f, 3.5, 1.4, t, Math.max(0.9, dur * 2.5), vol, out); s._tone(f * 2, 'sine', t, 0.5, vol * 0.3, out); break;
      case 'glass': s._fm(f, 2.76, 0.9, t, Math.max(1.4, dur * 3), vol, out); break;
      case 'box': s._fm(f, 4, 0.7, t, 0.7, vol, out); break;
      case 'tick': s._tone(f, 'square', t, 0.07, vol * 0.6, out); s._noise(t, 0.02, vol * 0.5, 5000, 3, 'bandpass', null, out); break;
      case 'soft': s._tone(f, 'sine', t, 0.35, vol, out); break;
      case 'pluck': case 'harp': case 'saw': {
        const ac = this.ac, o = ac.createOscillator(), lp = ac.createBiquadFilter(), g = ac.createGain();
        o.type = kind === 'saw' ? 'sawtooth' : kind === 'harp' ? 'triangle' : 'square'; o.frequency.value = f;
        lp.type = 'lowpass'; lp.frequency.setValueAtTime(kind === 'harp' ? 4000 : 2600, t); lp.frequency.exponentialRampToValueAtTime(kind === 'saw' ? 500 : 300, t + 0.25);
        const dec = kind === 'harp' ? 1.1 : kind === 'saw' ? 0.18 : 0.35;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
        o.connect(lp).connect(g).connect(out); if (kind !== 'saw') g.connect(s.echo);
        o.start(t); o.stop(t + dec + 0.05); break;
      }
      case 'flute': case 'brass': {
        const ac = this.ac, o = ac.createOscillator(), lfo = ac.createOscillator(), lg = ac.createGain(), lp = ac.createBiquadFilter(), g = ac.createGain();
        o.type = kind === 'brass' ? 'sawtooth' : 'sine'; o.frequency.value = f;
        lfo.frequency.value = 5.2; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.008, t + Math.min(0.4, dur)); lfo.connect(lg).connect(o.frequency);
        lp.type = 'lowpass'; lp.frequency.setValueAtTime(kind === 'brass' ? 500 : 3000, t); if (kind === 'brass') lp.frequency.linearRampToValueAtTime(1800, t + 0.08);
        this._env(g, t, kind === 'brass' ? 0.03 : 0.06, vol, dur, 0.18);
        o.connect(lp).connect(g).connect(out); g.connect(s.echo);
        for (const x of [o, lfo]) { x.start(t); x.stop(t + dur + 0.3); }
        if (kind === 'flute') s._noise(t, 0.08, vol * 0.4, f * 2, 2, 'bandpass', null, out);
        break;
      }
    }
  }
  kick(t, vol, out) { this.s._sweep(150, 42, 'sine', t, 0.32, vol, out); this.s._noise(t, 0.02, vol * 0.3, 1200, 1, 'bandpass', null, out); }
  snare(t, vol, out) { this.s._noise(t, 0.18, vol, 1800, 0.8, 'bandpass', null, out); this.s._sweep(220, 160, 'triangle', t, 0.1, vol * 0.6, out); }
  hat(t, vol, out, tick = false) { if (tick) { this.s._tone(2637, 'square', t, 0.02, vol * 0.25, out); this.s._noise(t, 0.025, vol, 6000, 4, 'bandpass', null, out); } else this.s._noise(t, 0.045, vol, 8000, 1, 'highpass', null, out); }
  tom(n, t, vol, out) { const f = mtof(n); this.s._sweep(f * 2, f, 'sine', t, 0.6, vol, out); this.s._noise(t, 0.05, vol * 0.2, 600, 1, 'lowpass', null, out); }
  crash(t, vol, out) { this.s._noise(t, 1.4, vol, 5000, 0.5, 'highpass', null, out); }
}
