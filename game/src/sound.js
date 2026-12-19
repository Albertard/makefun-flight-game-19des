// Procedural sound: a puttering engine, wind rush, ring chimes and a landing
// bell. Everything is synthesised — no audio files, no network.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
    this.wind = null;
  }

  ensure() {
    if (this.ctx || typeof AudioContext === "undefined") return;
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);
    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    const oscA = ctx.createOscillator(), oscB = ctx.createOscillator();
    oscA.type = "sawtooth"; oscB.type = "square";
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = 420;
    const gain = ctx.createGain(); gain.gain.value = 0.0;
    oscA.connect(filter); oscB.connect(filter);
    filter.connect(gain); gain.connect(this.master);
    oscA.start(); oscB.start();
    this.engine = { oscA, oscB, filter, gain };
    // Wind: looped filtered noise, level follows airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer; src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass"; bp.frequency.value = 700; bp.Q.value = 0.6;
    const windGain = ctx.createGain(); windGain.gain.value = 0;
    src.connect(bp); bp.connect(windGain); windGain.connect(this.master);
    src.start();
    this.wind = { bp, gain: windGain };
  }

  update(flight, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const on = flying && !this.muted;
    const rpm = 52 + flight.throttle * 96;
    this.engine.oscA.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engine.oscB.frequency.setTargetAtTime(rpm * 0.5 + 2, t, 0.08);
    this.engine.filter.frequency.setTargetAtTime(300 + flight.throttle * 700, t, 0.1);
    this.engine.gain.gain.setTargetAtTime(on ? 0.055 + flight.throttle * 0.05 : 0, t, 0.12);
    this.wind.gain.gain.setTargetAtTime(on ? Math.min(0.11, flight.speed / 1400) : 0, t, 0.15);
    this.wind.bp.frequency.setTargetAtTime(420 + flight.speed * 7, t, 0.15);
  }

  tone(freq, dur, type = "sine", vol = 0.16, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  ring(combo) {
    const base = 660 * Math.pow(1.059, Math.min(combo, 8));
    this.tone(base, 0.5, "sine", 0.18);
    this.tone(base * 1.5, 0.65, "sine", 0.12, 0.07);
    this.tone(base * 2, 0.8, "triangle", 0.08, 0.14);
  }

  missed() { this.tone(196, 0.4, "triangle", 0.14); this.tone(147, 0.55, "triangle", 0.12, 0.12); }

  stallWarn() { this.tone(880, 0.12, "square", 0.045); }

  landed() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.9, "sine", 0.15, i * 0.13));
    this.tone(1319, 1.4, "triangle", 0.1, 0.55);
  }

  crashed() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t0 = ctx.currentTime;
    const len = ctx.sampleRate * 0.7;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buffer;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 320;
    const gain = ctx.createGain(); gain.gain.value = 0.5;
    src.connect(lp); lp.connect(gain); gain.connect(this.master);
    src.start(t0);
    this.tone(82, 0.9, "sine", 0.3);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
