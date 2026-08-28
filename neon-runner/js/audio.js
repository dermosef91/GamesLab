// NEON RUNNER — WebAudio chiptune SFX + a small synthwave loop.
// Everything is synthesized: no audio files. Unlocked on first user gesture.

const Sound = (() => {
  let ctx = null;
  let master = null;      // master gain (mute target)
  let musicGain = null;
  let sfxGain = null;
  let noiseBuf = null;
  let muted = false;
  let unlocked = false;

  // --- music sequencer state ---
  const BPM = 112;
  const SPB16 = 60 / BPM / 4;         // seconds per 16th
  let musicOn = false;
  let step = 0, nextT = 0, timer = null;

  function init() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.6;
    master.connect(ctx.destination);
    sfxGain = ctx.createGain();
    sfxGain.gain.value = 1.0;
    sfxGain.connect(master);
    musicGain = ctx.createGain();
    musicGain.gain.value = 0.5;
    musicGain.connect(master);
    // 1s of white noise, reused for percussion / impacts
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  function unlock() {
    init();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    unlocked = true;
    if (musicOn && !timer) startScheduler();
  }

  function setMuted(m) {
    muted = m;
    if (master) master.gain.value = m ? 0 : 0.6;
  }
  function isMuted() { return muted; }

  // ---- primitive voices ----

  function beep(type, f0, f1, dur, vol, delay = 0, lp = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    let node = o;
    if (lp) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = lp;
      o.connect(f); node = f;
    }
    node.connect(g); g.connect(sfxGain);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function noise(dur, vol, delay = 0, hp = 0, lp = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + delay;
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    s.loop = true;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    let node = s;
    if (hp) { const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp; node.connect(f); node = f; }
    if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; node.connect(f); node = f; }
    node.connect(g); g.connect(sfxGain);
    s.start(t); s.stop(t + dur + 0.02);
  }

  // ---- game SFX ----

  const sfx = {
    jump()      { beep('square', 250, 540, 0.12, 0.14); },
    land()      { noise(0.05, 0.05, 0, 0, 900); },
    chip()      { beep('square', 1245, 1245, 0.05, 0.10); beep('square', 1865, 1865, 0.08, 0.10, 0.05); },
    stomp(n=1)  { noise(0.1, 0.16, 0, 0, 1400); beep('square', 320 + n * 60, 90, 0.12, 0.13); },
    hurt()      { beep('sawtooth', 300, 70, 0.28, 0.18); noise(0.12, 0.1, 0, 0, 700); },
    die()       { beep('sawtooth', 330, 60, 0.5, 0.16); beep('square', 220, 55, 0.4, 0.1, 0.12); },
    check()     { beep('triangle', 523, 523, 0.08, 0.14); beep('triangle', 659, 659, 0.08, 0.14, 0.08); beep('triangle', 784, 784, 0.14, 0.14, 0.16); },
    heal()      { beep('triangle', 660, 990, 0.16, 0.14); },
    shoot()     { beep('square', 950, 300, 0.09, 0.09); },
    boltHit()   { noise(0.06, 0.08, 0, 800, 0); },
    clear()     { const n = [523, 659, 784, 1046]; n.forEach((f, i) => beep('square', f, f, 0.14, 0.13, i * 0.11)); },
    win()       { const n = [392, 523, 659, 784, 1046, 1318]; n.forEach((f, i) => beep('square', f, f, 0.16, 0.12, i * 0.12)); },
    select()    { beep('square', 700, 700, 0.05, 0.09); },
    denied()    { beep('square', 160, 120, 0.12, 0.1); },
  };

  // ---- music: 4-bar loop, Am F Dm E ----

  const ROOTS = [45, 41, 38, 40];  // midi A2 F2 D2 E2
  const NF = (n) => 440 * Math.pow(2, (n - 69) / 12);
  // Sparse lead over 4 bars (64 sixteenths), 0 = rest
  const MEL = [
    69, 0, 0, 0, 76, 0, 74, 0, 72, 0, 0, 0, 69, 0, 0, 0,
    72, 0, 0, 0, 69, 0, 65, 0, 69, 0, 0, 0, 0, 0, 0, 0,
    74, 0, 0, 0, 77, 0, 74, 0, 72, 0, 0, 0, 0, 0, 0, 0,
    76, 0, 0, 0, 68, 0, 64, 0, 68, 0, 0, 0, 0, 0, 72, 74,
  ];

  function scheduleStep(s, t) {
    const bar = (s >> 4) & 3;
    const pos = s & 15;
    const root = ROOTS[bar];

    // kick: four on the floor
    if (pos % 4 === 0) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(130, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.1);
      g.gain.setValueAtTime(0.5, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      o.connect(g); g.connect(musicGain);
      o.start(t); o.stop(t + 0.14);
    }
    // hats: offbeat 8ths
    if (pos % 4 === 2) {
      const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 6500;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.06, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
      src.connect(f); f.connect(g); g.connect(musicGain);
      src.start(t); src.stop(t + 0.05);
    }
    // bass: pulsing 8ths, root/octave/fifth
    if (pos % 2 === 0) {
      const i8 = pos / 2;
      const semis = [0, 12, 0, 7, 0, 12, 0, 10][i8];
      const o = ctx.createOscillator(), g = ctx.createGain();
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 750;
      o.type = 'sawtooth';
      o.frequency.value = NF(root + semis);
      g.gain.setValueAtTime(0.26, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + SPB16 * 1.7);
      o.connect(f); f.connect(g); g.connect(musicGain);
      o.start(t); o.stop(t + SPB16 * 2);
    }
    // lead + faint echo
    const m = MEL[s & 63];
    if (m) {
      [[0, 0.10], [0.19, 0.035]].forEach(([dl, v]) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'square';
        o.frequency.value = NF(m);
        g.gain.setValueAtTime(v, t + dl);
        g.gain.exponentialRampToValueAtTime(0.001, t + dl + 0.22);
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2600;
        o.connect(f); f.connect(g); g.connect(musicGain);
        o.start(t + dl); o.stop(t + dl + 0.26);
      });
    }
  }

  function startScheduler() {
    if (!ctx || timer) return;
    nextT = ctx.currentTime + 0.06;
    step = 0;
    timer = setInterval(() => {
      if (!musicOn) return;
      while (nextT < ctx.currentTime + 0.16) {
        scheduleStep(step, nextT);
        step = (step + 1) & 63;
        nextT += SPB16;
      }
    }, 30);
  }

  function startMusic() {
    musicOn = true;
    if (unlocked) startScheduler();
  }
  function stopMusic() {
    musicOn = false;
    if (timer) { clearInterval(timer); timer = null; }
  }

  return { unlock, setMuted, isMuted, sfx, startMusic, stopMusic };
})();
