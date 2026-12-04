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
  suspend() { if (this.ac) this.ac.suspend(); }
  resume() { if (this.ac) this.ac.resume(); }

  _tone(freq, type, t0, dur, vol, dest = this.master) {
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
    src.connect(bp).connect(g).connect(this.master); src.start(t); src.stop(t + 2.1);
  }

  over() {
    if (!this.ac) return;
    const ac = this.ac, t = ac.currentTime;
    const o = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(40, t + 1.4);
    lp.type = 'lowpass'; lp.frequency.value = 600;
    g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
    o.connect(lp).connect(g).connect(this.master); o.start(t); o.stop(t + 1.6);
  }

  startAmbient() {
    if (!this.ac || this.ambientOn) return;
    this.ambientOn = true;
    const ac = this.ac, out = ac.createGain(); out.gain.value = 0.05;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    lp.connect(out).connect(this.master);
    for (const [f, det] of [[130.81, -4], [196, 3], [261.63, 6], [329.63, -2]]) {
      const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = det;
      const g = ac.createGain(); g.gain.value = 0.25;
      const lfo = ac.createOscillator(); lfo.frequency.value = 0.07 + Math.random() * 0.1;
      const lg = ac.createGain(); lg.gain.value = 0.2; lfo.connect(lg).connect(g.gain);
      o.connect(g).connect(lp); o.start(); lfo.start();
    }
    // gentle twinkles
    const twinkle = () => {
      if (!this.ac) return;
      const n = NOTES[Math.floor(Math.random() * NOTES.length)] * 2;
      this._tone(n, 'sine', this.ac.currentTime, 1.5, 0.025);
      setTimeout(twinkle, 1500 + Math.random() * 3000);
    };
    setTimeout(twinkle, 2000);
  }
}
