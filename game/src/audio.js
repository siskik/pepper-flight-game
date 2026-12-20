// audio.js — every sound synthesized with WebAudio: the little prop engine,
// wind over the canopy, ring chimes, scrapes and the stall horn. No assets,
// nothing loaded; the context starts on the pilot's first gesture.

export class CourierAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);

    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineSub = ctx.createOscillator();
    this.engineSub.type = 'square';
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 420;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter);
    this.engineSub.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain).connect(this.master);
    this.engineOsc.start(); this.engineSub.start();

    // Wind: looped filtered noise, gain follows airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 3.2;
    }
    this.wind = ctx.createBufferSource();
    this.wind.buffer = buffer; this.wind.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 700;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    this.wind.connect(this.windFilter).connect(this.windGain).connect(this.master);
    this.wind.start();
  }

  update(flight, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = flying ? 52 + flight.throttle * 88 + flight.speed * 0.24 : 0;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engineSub.frequency.setTargetAtTime(rpm / 2 + 1.5, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(320 + flight.throttle * 900, t, 0.1);
    this.engineGain.gain.setTargetAtTime(
      this.muted || !flying ? 0 : 0.028 + flight.throttle * 0.075, t, 0.1);
    this.windFilter.frequency.setTargetAtTime(420 + flight.speed * 11, t, 0.15);
    this.windGain.gain.setTargetAtTime(
      this.muted || !flying ? 0 : Math.min(0.16, flight.speed * 0.0016), t, 0.15);
  }

  tone(freq, dur, type = 'sine', gain = 0.16, when = 0, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime + when;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  event(type) {
    if (!this.ctx || this.muted) return;
    if (type === 'ring') { this.tone(880, 0.16, 'sine', 0.18); this.tone(1318, 0.28, 'sine', 0.16, 0.09); }
    else if (type === 'ring-missed') this.tone(220, 0.3, 'triangle', 0.14, 0, 164);
    else if (type === 'takeoff') { this.tone(523, 0.14, 'triangle', 0.12); this.tone(784, 0.2, 'triangle', 0.12, 0.1); }
    else if (type === 'scrape' || type === 'crash') this.tone(96, 0.5, 'sawtooth', 0.24, 0, 42);
    else if (type === 'touchdown') { this.tone(392, 0.18, 'triangle', 0.15); this.tone(587, 0.3, 'triangle', 0.15, 0.12); }
    else if (type === 'fuel-empty') this.tone(330, 0.5, 'square', 0.07, 0, 196);
    else if (type === 'stall') this.tone(1046, 0.12, 'square', 0.05);
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }
}
