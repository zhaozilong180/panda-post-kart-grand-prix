// audio.js — fully procedural WebAudio: engine drone + one-shot SFX.
// AudioContext is created only after an explicit user gesture (start click).
export class AudioSys {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.engineGain = null;
    this.engineOsc = null;
    this.muted = false;
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.6;
    this.master.connect(this.ctx.destination);
    // Engine: saw osc -> lowpass -> gain; pitch follows speed.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 70;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 480;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;
    this.engineOsc.connect(lp).connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
  }
  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.6;
  }
  // speedNorm 0..1.6 (can exceed 1 while boosting), active = engine audible
  setEngine(speedNorm, active) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(58 + 170 * Math.max(0, speedNorm), t, 0.08);
    this.engineGain.gain.setTargetAtTime(active ? 0.06 + 0.05 * speedNorm : 0, t, 0.1);
  }
  tone(freq, dur, type = 'square', vol = 0.2, when = 0, slideTo = null) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur, vol = 0.25) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const g = this.ctx.createGain();
    g.gain.value = vol;
    src.connect(g).connect(this.master);
    src.start(t);
  }
  sfx(name) {
    if (!this.ctx) return;
    switch (name) {
      case 'countdown': this.tone(440, 0.18, 'square', 0.25); break;
      case 'go':        this.tone(660, 0.4, 'square', 0.3); this.tone(880, 0.5, 'square', 0.2, 0.05); break;
      case 'pickup':    this.tone(523, 0.1, 'triangle', 0.25); this.tone(659, 0.1, 'triangle', 0.25, 0.09); this.tone(784, 0.14, 'triangle', 0.25, 0.18); break;
      case 'itemRoll':  this.tone(392, 0.06, 'square', 0.12); break;
      case 'boost':     this.tone(220, 0.5, 'sawtooth', 0.25, 0, 660); break;
      case 'hit':       this.noise(0.3, 0.35); this.tone(180, 0.25, 'square', 0.2, 0, 90); break;
      case 'shield':    this.tone(330, 0.15, 'triangle', 0.25); this.tone(494, 0.2, 'triangle', 0.25, 0.12); break;
      case 'shieldBreak': this.tone(500, 0.2, 'square', 0.25, 0, 200); this.noise(0.15, 0.2); break;
      case 'spin':      this.tone(300, 0.5, 'sawtooth', 0.2, 0, 120); break;
      case 'bump':      this.noise(0.08, 0.12); break;
      case 'lap':       this.tone(587, 0.12, 'triangle', 0.25); this.tone(880, 0.2, 'triangle', 0.25, 0.1); break;
      case 'finish':    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.28, i * 0.16)); break;
    }
  }
}
