// audio.js — tiny synthesized sound effects, no audio files.
// Everything is an oscillator or a noise burst through WebAudio, so the game
// loads nothing over the network and needs no assets.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.lastThud = 0;
  }

  /** Must be called from a user gesture at least once (browser autoplay rule). */
  ensure() {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noise(dur, gain = 0.15, lowpass = 900) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.ctx.destination);
    src.start(t);
  }

  /** A wooden thunk, scaled by impact speed. Throttled so chaos stays quiet. */
  thud(speed) {
    const now = performance.now();
    if (now - this.lastThud < 70) return;
    this.lastThud = now;
    const v = Math.min(1, speed / 900);
    this.noise(0.09, 0.05 + v * 0.16, 500 + v * 700);
    this.tone(90 + v * 60, 0.1, 'sine', 0.05 + v * 0.1, 55);
  }

  pop() {
    this.tone(520, 0.08, 'triangle', 0.1, 760);
  }

  erase() {
    this.tone(300, 0.12, 'sawtooth', 0.05, 120);
  }

  chime() {
    // A little major arpeggio when a target falls.
    [523, 659, 784, 1047].forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.22, 'triangle', 0.1), i * 70);
    });
  }

  fanfare() {
    [523, 659, 784, 1047, 1319].forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.3, 'triangle', 0.11), i * 90);
    });
  }
}
