// ============================================================
// SKYGLIDE — SFX
// Tiny procedural sound bank built on the Web Audio API.
// No audio files: everything is synthesised on the fly.
// ============================================================

const Sfx = {
  ctx: null,
  master: null,
  noiseBuffer: null,
  muted: false,
  volume: 0.45,

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(this.ctx.destination);

      // One second of white noise, reused for whooshes and crashes
      const len = this.ctx.sampleRate;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } catch (_) { this.ctx = null; }
  },

  // Must be called from a user gesture on mobile browsers
  unlock() {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  },

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : this.volume;
  },

  get ready() { return !!this.ctx && !this.muted; },

  // ─── Primitives ─────────────────────────────────────────
  tone({ freq = 440, to = null, type = 'sine', dur = 0.2, vol = 0.3, delay = 0, attack = 0.005, curve = 'exp' }) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + attack);
    if (curve === 'exp') g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    else g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  },

  noise({ dur = 0.3, vol = 0.3, delay = 0, filter = 'lowpass', freq = 800, to = null, q = 1 }) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.setValueAtTime(freq, t0);
    if (to) f.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  },

  // ─── Bank ───────────────────────────────────────────────
  star(step = 0) {
    // Rising pentatonic ding — pitch climbs with the streak
    const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
    const semi = scale[Math.min(step, scale.length - 1)];
    const f = 880 * Math.pow(2, semi / 12);
    this.tone({ freq: f, type: 'sine', dur: 0.18, vol: 0.22 });
    this.tone({ freq: f * 2, type: 'triangle', dur: 0.12, vol: 0.08 });
  },
  gem() {
    this.tone({ freq: 1318, type: 'sine', dur: 0.14, vol: 0.2 });
    this.tone({ freq: 1975, type: 'sine', dur: 0.25, vol: 0.18, delay: 0.07 });
    this.tone({ freq: 2637, type: 'triangle', dur: 0.3, vol: 0.06, delay: 0.12 });
  },
  pickup() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone({ freq: f, type: 'square', dur: 0.12, vol: 0.08, delay: i * 0.06 }));
  },
  wings() {
    this.noise({ dur: 0.7, vol: 0.25, filter: 'bandpass', freq: 600, to: 2400, q: 0.8 });
    this.tone({ freq: 330, to: 990, type: 'sine', dur: 0.6, vol: 0.12 });
  },
  magnet() {
    this.tone({ freq: 110, to: 220, type: 'sawtooth', dur: 0.35, vol: 0.12 });
    this.tone({ freq: 880, type: 'sine', dur: 0.2, vol: 0.1, delay: 0.1 });
  },
  checkpoint() {
    this.tone({ freq: 784, type: 'triangle', dur: 0.15, vol: 0.16 });
    this.tone({ freq: 1175, type: 'triangle', dur: 0.3, vol: 0.16, delay: 0.1 });
  },
  zone() {
    [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone({ freq: f, type: 'triangle', dur: 0.35, vol: 0.14, delay: i * 0.09 }));
    this.noise({ dur: 0.8, vol: 0.08, filter: 'highpass', freq: 3000 });
  },
  crash() {
    this.noise({ dur: 0.45, vol: 0.4, filter: 'lowpass', freq: 1200, to: 200 });
    this.tone({ freq: 120, to: 40, type: 'square', dur: 0.4, vol: 0.2 });
  },
  fall() {
    this.tone({ freq: 700, to: 90, type: 'sine', dur: 0.9, vol: 0.2, curve: 'lin' });
    this.noise({ dur: 0.9, vol: 0.12, filter: 'bandpass', freq: 900, to: 200 });
  },
  revive() {
    [392, 523, 659, 784, 1046].forEach((f, i) => this.tone({ freq: f, type: 'sine', dur: 0.3, vol: 0.14, delay: i * 0.07 }));
  },
  click() {
    this.tone({ freq: 1200, type: 'square', dur: 0.05, vol: 0.06 });
  },
  buy() {
    this.tone({ freq: 660, type: 'triangle', dur: 0.1, vol: 0.12 });
    this.tone({ freq: 990, type: 'triangle', dur: 0.2, vol: 0.12, delay: 0.08 });
  },
  denied() {
    this.tone({ freq: 200, to: 150, type: 'square', dur: 0.18, vol: 0.08 });
  },
};
