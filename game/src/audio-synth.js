// Synthesized WebAudio: engine hum, drift hiss, pickups, boosts, countdown
// and finish fanfare. No audio files, everything is oscillators and noise.

export class HarborAudio {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
  }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);
    // Two detuned saws through a lowpass make a puttering kart engine.
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineSub = ctx.createOscillator();
    this.engineSub.type = 'square';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(filter);
    this.engineSub.connect(filter);
    filter.connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
    this.engineSub.start();
  }

  engine(speedRatio, drifting, boosting) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const base = 55 + speedRatio * 165 + (boosting ? 35 : 0);
    this.engineOsc.frequency.setTargetAtTime(base, t, 0.06);
    this.engineSub.frequency.setTargetAtTime(base * 0.5 + 2, t, 0.06);
    this.engineGain.gain.setTargetAtTime(0.05 + speedRatio * 0.05, t, 0.1);
    if (drifting && Math.random() < 0.3) this.noiseBurst(0.05, 2600, 0.03);
  }

  tone(freq, dur, type = 'sine', gain = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noiseBurst(dur, freq, gain) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filter).connect(g).connect(this.master);
    src.start();
  }

  pickup() { this.tone(880, 0.14, 'sine', 0.18, 1320); }
  token() { this.tone(1560, 0.1, 'triangle', 0.12, 2090); }
  boost() { this.noiseBurst(0.5, 900, 0.16); this.tone(220, 0.5, 'sawtooth', 0.07, 660); }
  hit() { this.tone(320, 0.4, 'square', 0.14, 90); this.noiseBurst(0.25, 500, 0.14); }
  shieldPop() { this.tone(620, 0.22, 'sine', 0.18, 1240); }
  gull() { this.tone(1450, 0.16, 'sawtooth', 0.06, 980); this.tone(1450, 0.16, 'sawtooth', 0.06, 900, 0.2); }
  countBeep(final) { this.tone(final ? 1046 : 523, final ? 0.55 : 0.22, 'square', 0.14); }
  fanfare() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.42, 'triangle', 0.2, null, i * 0.16));
  }
}
