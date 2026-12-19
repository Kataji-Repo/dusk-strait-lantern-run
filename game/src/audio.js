// Synthesised sound for Dusk Strait. No audio files: the engine is a
// pair of detuned oscillators through a lowpass, the wind is filtered
// noise, and every chime is a short struck tone. Everything starts on
// the first user gesture, as browsers require, and M mutes it all.

export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    this.master.connect(ctx.destination);

    // Engine: two saws a few cents apart plus a sub sine, lowpassed.
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    this.engineFilter = filter;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc = [];
    for (const detune of [-7, 5]) {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = 62;
      osc.detune.value = detune;
      osc.connect(filter);
      osc.start();
      this.engineOsc.push(osc);
    }
    const sub = ctx.createOscillator();
    sub.type = "sine";
    sub.frequency.value = 31;
    sub.connect(filter);
    sub.start();
    this.subOsc = sub;

    // Wind: looping noise buffer through a bandpass.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28;
      data[i] = last * 1.6;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 700;
    band.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    noise.connect(band);
    band.connect(this.windGain);
    this.windGain.connect(this.master);
    noise.start();
  }

  // Called every frame while flying. throttle and speed are 0..1-ish.
  update(throttle, speed, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = 52 + throttle * 58 + speed * 12;
    for (const osc of this.engineOsc) {
      osc.frequency.setTargetAtTime(rpm, t, 0.08);
    }
    this.subOsc.frequency.setTargetAtTime(rpm / 2, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(300 + throttle * 620, t, 0.1);
    this.engineGain.gain.setTargetAtTime(flying ? 0.045 + throttle * 0.05 : 0, t, 0.15);
    this.windGain.gain.setTargetAtTime(flying ? Math.min(0.16, speed * 0.13) : 0, t, 0.2);
  }

  tone(freq, dur, type, gain, when, slideTo) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + (when || 0);
    const osc = ctx.createOscillator();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(gain || 0.12, start + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  ring(combo) {
    const base = 660 * Math.pow(2, Math.min(combo, 8) / 12);
    this.tone(base, 0.5, "sine", 0.14, 0);
    this.tone(base * 1.5, 0.65, "sine", 0.1, 0.07);
    this.tone(base * 2, 0.8, "triangle", 0.06, 0.14);
  }

  satchel() {
    this.tone(880, 0.22, "triangle", 0.12, 0);
    this.tone(1318, 0.34, "triangle", 0.1, 0.09);
  }

  thud() {
    this.tone(96, 0.4, "sine", 0.3, 0, 42);
    this.tone(180, 0.18, "square", 0.05, 0);
  }

  alarm() {
    this.tone(1174, 0.16, "square", 0.045, 0);
    this.tone(1174, 0.16, "square", 0.045, 0.22);
  }

  splash() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const len = ctx.sampleRate * 0.7;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(2400, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(300, ctx.currentTime + 0.7);
    const g = ctx.createGain();
    g.gain.value = 0.35;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start();
  }

  fanfare() {
    const notes = [523, 659, 784, 1046, 784, 1046];
    notes.forEach((n, i) => this.tone(n, 0.55, "triangle", 0.13, i * 0.16));
  }

  click() {
    this.tone(740, 0.08, "triangle", 0.07, 0);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.8;
    return this.muted;
  }
}
