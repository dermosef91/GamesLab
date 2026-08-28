// NEON RUNNER — procedural pixel art. Every sprite is generated at boot from
// tiny string maps or drawing code, so the game ships zero binary assets and
// keeps an authentic chunky retro look.

const Sprites = (() => {
  const S = {};

  function cv(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    return c;
  }

  // Build a sprite from string rows + palette map. '.' (and ' ') = transparent.
  // A 1px dark auto-outline is added around the art (canvas is padded by 1).
  function px(rows, pal, outline = true) {
    const h = rows.length, w = rows[0].length;
    for (const r of rows) {
      if (r.length !== w) console.error('Sprites: ragged pixel rows', rows);
    }
    const c = cv(w + 2, h + 2);
    const x = c.getContext('2d');
    for (let ry = 0; ry < h; ry++) {
      for (let rx = 0; rx < w; rx++) {
        const ch = rows[ry][rx];
        if (ch === '.' || ch === ' ') continue;
        x.fillStyle = pal[ch] || '#ff00ff';
        x.fillRect(rx + 1, ry + 1, 1, 1);
      }
    }
    if (outline) addOutline(c);
    c._pad = 1;
    return c;
  }

  function addOutline(c) {
    const x = c.getContext('2d');
    const img = x.getImageData(0, 0, c.width, c.height);
    const d = img.data, W = c.width, H = c.height;
    const solid = (i, j) => (i >= 0 && j >= 0 && i < W && j < H) && d[(j * W + i) * 4 + 3] > 0;
    const out = [];
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        if (d[(j * W + i) * 4 + 3] > 0) continue;
        if (solid(i - 1, j) || solid(i + 1, j) || solid(i, j - 1) || solid(i, j + 1)) out.push([i, j]);
      }
    }
    x.fillStyle = PAL.ink;
    for (const [i, j] of out) x.fillRect(i, j, 1, 1);
  }

  function flip(c) {
    const f = cv(c.width, c.height);
    const x = f.getContext('2d');
    x.translate(c.width, 0);
    x.scale(-1, 1);
    x.drawImage(c, 0, 0);
    f._pad = c._pad || 0;
    return f;
  }

  // Draw a padded sprite so (x, y) is the top-left of the art itself.
  function blit(ctx, c, x, y) {
    ctx.drawImage(c, Math.round(x) - (c._pad || 0), Math.round(y) - (c._pad || 0));
  }

  function makeGlow(r, rgb) {
    const c = cv(r * 2, r * 2);
    const x = c.getContext('2d');
    const g = x.createRadialGradient(r, r, 1, r, r, r);
    g.addColorStop(0, `rgba(${rgb},0.5)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = g;
    x.fillRect(0, 0, r * 2, r * 2);
    return c;
  }

  // seeded RNG for deterministic city layers
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ------------------------------------------------------------------
  // PLAYER — 12x16, composed from a shared torso + leg variants
  // ------------------------------------------------------------------

  const P_PAL = {
    h: PAL.pink, V: '#0a9fb0', v: '#9ffcff', s: PAL.skin,
    j: '#372a6d', J: '#5a48b8', g: '#20264a', c: PAL.cyan,
    p: '#141a38', b: PAL.pink,
  };

  const P_TOP = [
    '....hhhh....',
    '...hhhhhh...',
    '...hhhhhh...',
    '...VVVVvv...',
    '...ssssss...',
    '....ssss....',
    '...jjjjjj...',
    '..jjJjjJjj..',
    '..gjjjjjjg..',
    '..gjcjjcjg..',
    '...pppppp...',
  ];
  const LEGS = {
    idle: [
      '...pp..pp...',
      '...pp..pp...',
      '...pp..pp...',
      '...bb..bb...',
      '..bbb..bbb..',
    ],
    contact: [
      '...pp..pp...',
      '..ppp..ppp..',
      '..pp....pp..',
      '.bb......bb.',
      '.bb......bb.',
    ],
    pass: [
      '...pppp.....',
      '...pp.pp....',
      '...bb.bb....',
      '............',
      '............',
    ],
    jump: [
      '...pp..pp...',
      '..pp....pp..',
      '..bb....bb..',
      '............',
      '............',
    ],
    fall: [
      '...pp..pp...',
      '...pp..pp...',
      '...bb..bb...',
      '............',
      '............',
    ],
  };

  function playerFrame(legs) { return px(P_TOP.concat(LEGS[legs]), P_PAL); }

  // ------------------------------------------------------------------
  // ENEMIES
  // ------------------------------------------------------------------

  const BOT_PAL = {
    a: PAL.pink, m: '#2a3555', M: '#3d4f7d', d: '#10142c',
    e: PAL.red, c: PAL.cyan, t: '#151a33', w: '#57679b',
  };
  function botFrame(eye, tread) {
    const slit = eye === 0 ? 'deeddddddd' : 'dddddddeed';
    const tr = tread === 0 ? 'twtwtwtwtwtw' : 'wtwtwtwtwtwt';
    return px([
      '......a.......',
      '......m.......',
      '..MMMMMMMMMM..',
      '.MmmmmmmmmmmM.',
      `.M${slit}M.`,
      '.MmmmmmmmmmmM.',
      '.MmccmmmmccmM.',
      '..mmmmmmmmmm..',
      '..tttttttttt..',
      `.${tr}.`,
      '..tttttttttt..',
    ], BOT_PAL);
  }

  const DRONE_PAL = { r: '#9ffcff', m: '#323d66', M: '#49589a', e: PAL.red, g: PAL.cyan };
  function droneFrame(f) {
    const rot = f === 0 ? '.rr........rr.' : 'rrr........rrr';
    const th1 = f === 0 ? '...g......g...' : '...gg....gg...';
    const th2 = f === 0 ? '..............' : '....g....g....';
    return px([
      rot,
      '.mmmmmmmmmmmm.',
      'mmMMmmmmmmMMmm',
      'mmmmmmmmmmeemm',
      '.mmmmmmmmmmmm.',
      th1,
      th2,
    ], DRONE_PAL);
  }

  const TURRET_PAL = { B: '#3a4b7e', e: PAL.red, m: '#57679b', b: '#2c3a63', c: PAL.cyan };
  const TURRET_ART = [
    '....BBBBB.....',
    '...BBBBBBB....',
    '..BBBeeBBBB...',
    '..BBBeeBBBmmmm',
    '..BBBBBBBBmmmm',
    '...BBBBBBB....',
    '..bbbbbbbbbb..',
    '.bbbbbbbbbbbb.',
    '.bccbbbbbbccb.',
    '.bbbbbbbbbbbb.',
    'BBBBBBBBBBBBBB',
  ];

  const BOLT_ART = ['.pppp.', 'pwwwwp', '.pppp.'];
  const BOLT_PAL = { p: PAL.pink, w: '#ffd9e8' };

  // ------------------------------------------------------------------
  // PICKUPS / OBJECTS
  // ------------------------------------------------------------------

  const CHIP_PAL = { c: PAL.cyan, C: '#a8fbff', g: PAL.yellow };
  const CHIP_F = [
    ['.cccccc.', 'cCCCCCCc', 'cCgCCgCc', 'cCCCCCCc', 'cCgCCgCc', 'cCCCCCCc', '.cccccc.'],
    ['..cccc..', '..cCCc..', '..cgCc..', '..cCCc..', '..cgCc..', '..cCCc..', '..cccc..'],
    ['...CC...', '...CC...', '...CC...', '...CC...', '...CC...', '...CC...', '...CC...'],
  ];

  const CELL_PAL = { m: '#3d4f7d', e: '#0a4f5f', y: '#ffe95c' };
  const CELL_ART = [
    '...mm...',
    '.mmmmmm.',
    '.meeyem.',
    '.meyyem.',
    '.meyeem.',
    '.myyeem.',
    '.mmmmmm.',
  ];

  const HEART_PAL = { h: PAL.pink, H: '#ff8fb3', e: '#3a2040' };
  const HEART_FULL = [
    '.hh..hh.',
    'hHhhhhhh',
    'hhhhhhhh',
    '.hhhhhh.',
    '..hhhh..',
    '...hh...',
  ];
  const HEART_EMPTY = [
    '.ee..ee.',
    'e..ee..e',
    'e......e',
    '.e....e.',
    '..e..e..',
    '...ee...',
  ];

  function checkpointFrame(mode) {
    // mode: 0 off, 1 on-a, 2 on-b
    const d = mode === 0 ? { a: '#4a4a66', A: '#5c5c78' } :
      mode === 1 ? { a: PAL.cyan, A: '#9ffcff' } : { a: '#9ffcff', A: PAL.white };
    const pal = { ...d, q: '#39406e', Q: '#2c3a63' };
    const rows = [
      '....aa....',
      '...aAAa...',
      '..aAAAAa..',
      '...aAAa...',
      '....aa....',
    ];
    for (let i = 0; i < 15; i++) rows.push('....qq....');
    rows.push('..QQQQQQ..');
    rows.push('.QQQQQQQQ.');
    return px(rows, pal);
  }

  // Exit gate frame, 22x26; portal interior is animated at draw time
  function gateFrame() {
    const c = cv(22, 26);
    const x = c.getContext('2d');
    x.fillStyle = '#5a48b8'; x.fillRect(0, 0, 22, 26);
    x.fillStyle = '#9f8bff'; x.fillRect(0, 0, 22, 2);
    x.fillStyle = '#39406e'; x.fillRect(0, 24, 22, 2);
    x.fillStyle = PAL.ink; x.fillRect(3, 3, 16, 21);
    x.fillStyle = PAL.cyan;
    x.fillRect(1, 4, 1, 2); x.fillRect(20, 4, 1, 2);
    x.fillRect(1, 20, 1, 2); x.fillRect(20, 20, 1, 2);
    return c;
  }

  // ------------------------------------------------------------------
  // TILES (16x16 atlas pieces, code-drawn)
  // ------------------------------------------------------------------

  function tileSolid(variant) {
    const c = cv(16, 16);
    const x = c.getContext('2d');
    x.fillStyle = PAL.metal; x.fillRect(0, 0, 16, 16);
    x.fillStyle = PAL.metalD; x.fillRect(0, 15, 16, 1); x.fillRect(15, 0, 1, 16);
    x.fillStyle = '#1c2444';
    if (variant === 0) {
      x.fillRect(2, 2, 1, 1); x.fillRect(13, 2, 1, 1);
      x.fillRect(2, 13, 1, 1); x.fillRect(13, 13, 1, 1);
    } else if (variant === 1) {
      x.fillRect(0, 7, 16, 1);
      x.fillStyle = PAL.metalL; x.fillRect(0, 8, 16, 1);
    } else if (variant === 2) {
      x.fillRect(7, 0, 1, 16);
      x.fillStyle = PAL.metalL; x.fillRect(3, 3, 1, 1); x.fillRect(11, 11, 1, 1);
    } else {
      // vent slits
      x.fillStyle = '#0d1226';
      x.fillRect(4, 5, 8, 1); x.fillRect(4, 8, 8, 1); x.fillRect(4, 11, 8, 1);
      x.fillStyle = PAL.metalL; x.fillRect(4, 4, 8, 1);
    }
    return c;
  }

  function tileTopTrim() {
    const c = cv(16, 3);
    const x = c.getContext('2d');
    x.fillStyle = 'rgba(110,235,255,0.85)'; x.fillRect(0, 0, 16, 1);
    x.fillStyle = '#26406e'; x.fillRect(0, 1, 16, 1);
    x.fillStyle = 'rgba(38,64,110,0.45)'; x.fillRect(0, 2, 16, 1);
    return c;
  }

  function tileOneWay() {
    const c = cv(16, 16);
    const x = c.getContext('2d');
    x.fillStyle = '#ff8fb3'; x.fillRect(0, 0, 16, 1);
    x.fillStyle = PAL.pink; x.fillRect(0, 1, 16, 1);
    x.fillStyle = '#8f1f46'; x.fillRect(0, 2, 16, 1);
    x.fillStyle = '#39406e';
    x.fillRect(2, 3, 2, 4); x.fillRect(12, 3, 2, 4);
    return c;
  }

  function tileSpike(down) {
    const c = cv(16, 16);
    const x = c.getContext('2d');
    // 4 spikes, each 4px wide, 7px tall, sitting on the tile floor
    for (let i = 0; i < 4; i++) {
      const bx = i * 4;
      for (let r = 0; r < 7; r++) {          // r=0 tip
        const w = Math.min(4, 1 + Math.floor(r * 0.6));
        const sx = bx + Math.floor((4 - w) / 2);
        x.fillStyle = r === 0 ? PAL.red : (r < 3 ? '#8792c9' : '#57679b');
        x.fillRect(sx, 9 + r, w, 1);
      }
    }
    x.fillStyle = '#151a33'; x.fillRect(0, 15, 16, 1);
    if (!down) return c;
    const f = cv(16, 16);
    const fx = f.getContext('2d');
    fx.translate(0, 16); fx.scale(1, -1);
    fx.drawImage(c, 0, 0);
    return f;
  }

  function tileZapBase() {
    const c = cv(16, 16);
    const x = c.getContext('2d');
    x.fillStyle = '#39406e';
    x.fillRect(0, 8, 3, 8); x.fillRect(13, 8, 3, 8);
    x.fillStyle = '#2c3a63';
    x.fillRect(0, 15, 16, 1);
    x.fillStyle = PAL.cyan;
    x.fillRect(1, 8, 1, 1); x.fillRect(14, 8, 1, 1);
    return c;
  }

  function decorAntenna() {
    const c = cv(7, 13);
    const x = c.getContext('2d');
    x.fillStyle = '#39406e';
    x.fillRect(3, 2, 1, 11);
    x.fillRect(1, 5, 5, 1);
    x.fillRect(2, 8, 3, 1);
    x.fillStyle = PAL.red; x.fillRect(3, 0, 1, 2);
    return c;
  }

  function decorVent() {
    const c = cv(10, 6);
    const x = c.getContext('2d');
    x.fillStyle = '#243059'; x.fillRect(0, 0, 10, 6);
    x.fillStyle = '#0d1226';
    x.fillRect(1, 1, 8, 1); x.fillRect(1, 3, 8, 1);
    x.fillStyle = PAL.metalD; x.fillRect(0, 5, 10, 1);
    return c;
  }

  // ------------------------------------------------------------------
  // PARALLAX CITY LAYERS
  // ------------------------------------------------------------------

  function buildSky() {
    const c = cv(CFG.W, CFG.H);
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, CFG.H);
    g.addColorStop(0, '#030014');
    g.addColorStop(0.45, '#0d0428');
    g.addColorStop(0.75, '#221046');
    g.addColorStop(1, '#3b1c60');
    x.fillStyle = g; x.fillRect(0, 0, CFG.W, CFG.H);

    const rnd = mulberry32(1337);
    for (let i = 0; i < 90; i++) {
      const sx = Math.floor(rnd() * CFG.W);
      const sy = Math.floor(rnd() * CFG.H * 0.62);
      x.fillStyle = rnd() < 0.25 ? 'rgba(5,217,232,0.6)' : `rgba(244,247,255,${0.15 + rnd() * 0.5})`;
      x.fillRect(sx, sy, 1, 1);
    }

    // synthwave sun with scan gaps
    const sun = cv(64, 64);
    const sx2 = sun.getContext('2d');
    const sg = sx2.createLinearGradient(0, 0, 0, 60);
    sg.addColorStop(0, PAL.pink);
    sg.addColorStop(0.55, '#ff5c4d');
    sg.addColorStop(1, PAL.amber);
    sx2.fillStyle = sg;
    sx2.beginPath(); sx2.arc(32, 32, 30, 0, Math.PI * 2); sx2.fill();
    for (let yy = 34; yy < 64; yy += 5) sx2.clearRect(0, yy, 64, 2 + (yy - 30) / 14);
    const glow = x.createRadialGradient(252, 58, 6, 252, 58, 66);
    glow.addColorStop(0, 'rgba(255,42,109,0.28)');
    glow.addColorStop(1, 'rgba(255,42,109,0)');
    x.fillStyle = glow; x.fillRect(186, -8, 132, 132);
    x.drawImage(sun, 220, 26);
    return c;
  }

  const SIGN_TEXTS = ['BAR', 'NET', 'CRYO', 'DATA', 'SUSHI', 'MOTEL', 'N-RUN', 'GRID', 'RAMEN'];

  function buildFar() {
    const W = 512, H = CFG.H;
    const c = cv(W, H);
    const x = c.getContext('2d');
    const rnd = mulberry32(4242);
    let bx = 0;
    while (bx < W + 50) {
      const bw = 18 + Math.floor(rnd() * 28);
      const bh = 45 + Math.floor(rnd() * 72);
      const drawAt = (ox) => {
        x.fillStyle = '#0b0726';
        x.fillRect(ox, H - bh, bw, bh);
        // windows
        for (let wy = H - bh + 4; wy < H - 6; wy += 6) {
          for (let wx = ox + 3; wx < ox + bw - 3; wx += 5) {
            if (rnd() < 0.08) {
              const col = ['#ff2a6d', '#05d9e8', '#ffd23f'][Math.floor(rnd() * 3)];
              x.fillStyle = col;
              x.globalAlpha = 0.4;
              x.fillRect(wx, wy, 1, 2);
              x.globalAlpha = 1;
            }
          }
        }
        if (rnd() < 0.4) {
          x.fillStyle = '#191040';
          x.fillRect(ox + Math.floor(bw / 2), H - bh - 7, 1, 7);
          x.fillStyle = PAL.red; x.globalAlpha = 0.7;
          x.fillRect(ox + Math.floor(bw / 2), H - bh - 8, 1, 1);
          x.globalAlpha = 1;
        }
      };
      drawAt(bx);
      if (bx + bw > W) drawAt(bx - W); // wrap for seamless tiling
      bx += bw + 2 + Math.floor(rnd() * 6);
    }
    return c;
  }

  function buildMid() {
    const W = 512, H = CFG.H;
    const c = cv(W, H);
    const x = c.getContext('2d');
    const rnd = mulberry32(9001);
    let bx = 6, signI = 0;
    while (bx < W + 60) {
      const bw = 30 + Math.floor(rnd() * 38);
      const bh = 72 + Math.floor(rnd() * 76);
      const drawAt = (ox) => {
        x.fillStyle = '#140d33';
        x.fillRect(ox, H - bh, bw, bh);
        x.fillStyle = '#1f1547';
        x.fillRect(ox, H - bh, 1, bh);
        x.fillRect(ox, H - bh, bw, 1);
        for (let wy = H - bh + 6; wy < H - 8; wy += 8) {
          for (let wx = ox + 4; wx < ox + bw - 5; wx += 7) {
            if (rnd() < 0.12) {
              const col = ['#ff2a6d', '#05d9e8', '#ffd23f', '#c04df0'][Math.floor(rnd() * 4)];
              x.fillStyle = col;
              x.globalAlpha = 0.5;
              x.fillRect(wx, wy, 2, 3);
              x.globalAlpha = 1;
            }
          }
        }
        // neon sign on some buildings
        if (rnd() < 0.55 && bw > 34) {
          const txt = SIGN_TEXTS[signI++ % SIGN_TEXTS.length];
          const col = [PAL.cyan, PAL.pink, PAL.yellow][signI % 3];
          const tw = PixFont.width(txt, 1);
          const sxp = ox + Math.floor((bw - tw - 6) / 2);
          const syp = H - bh + 8 + Math.floor(rnd() * 16);
          x.globalAlpha = 0.13;
          x.fillStyle = col;
          x.fillRect(sxp - 2, syp - 3, tw + 10, 13);
          x.globalAlpha = 1;
          x.fillStyle = '#0a0616';
          x.fillRect(sxp, syp - 1, tw + 6, 9);
          x.strokeStyle = col;
          x.lineWidth = 1;
          x.strokeRect(sxp + 0.5, syp - 0.5, tw + 5, 8);
          PixFont.draw(x, txt, sxp + 3, syp + 1, col, 1);
        }
      };
      drawAt(bx);
      if (bx + bw > W) drawAt(bx - W);
      bx += bw + 4 + Math.floor(rnd() * 10);
    }
    return c;
  }

  function buildVignette() {
    const c = cv(CFG.W, CFG.H);
    const x = c.getContext('2d');
    const g = x.createRadialGradient(CFG.W / 2, CFG.H / 2, 60, CFG.W / 2, CFG.H / 2, 210);
    g.addColorStop(0, 'rgba(3,0,12,0)');
    g.addColorStop(1, 'rgba(3,0,12,0.5)');
    x.fillStyle = g; x.fillRect(0, 0, CFG.W, CFG.H);
    return c;
  }

  function buildScan() {
    const c = cv(1, 2);
    const x = c.getContext('2d');
    x.fillStyle = 'rgba(0,0,0,0.15)';
    x.fillRect(0, 1, 1, 1);
    return c;
  }

  // ------------------------------------------------------------------
  // BUILD ALL
  // ------------------------------------------------------------------

  function build() {
    const pr = {
      idle: playerFrame('idle'),
      run0: playerFrame('contact'),
      run1: playerFrame('pass'),
      jump: playerFrame('jump'),
      fall: playerFrame('fall'),
    };
    S.player = { r: pr, l: {} };
    for (const k in pr) S.player.l[k] = flip(pr[k]);

    const botR = [botFrame(1, 0), botFrame(1, 1)];
    const botL = [botFrame(0, 0), botFrame(0, 1)];
    S.bot = { r: botR, l: botL };

    const dr = [droneFrame(0), droneFrame(1)];
    S.drone = { r: dr, l: dr.map(flip) };

    const tur = px(TURRET_ART, TURRET_PAL);
    S.turret = { r: tur, l: flip(tur) };

    S.bolt = px(BOLT_ART, BOLT_PAL);
    S.boltL = flip(S.bolt);

    S.chip = CHIP_F.map((f) => px(f, CHIP_PAL));
    S.cell = px(CELL_ART, CELL_PAL);
    S.heartFull = px(HEART_FULL, HEART_PAL);
    S.heartEmpty = px(HEART_EMPTY, HEART_PAL, false);

    S.checkpoint = { off: checkpointFrame(0), on: [checkpointFrame(1), checkpointFrame(2)] };
    S.gate = gateFrame();

    S.tiles = {
      solid: [tileSolid(0), tileSolid(1), tileSolid(2), tileSolid(3)],
      topTrim: tileTopTrim(),
      oneway: tileOneWay(),
      spike: tileSpike(false),
      spikeDown: tileSpike(true),
      zap: tileZapBase(),
    };
    S.decor = { antenna: decorAntenna(), vent: decorVent() };

    S.layers = { sky: buildSky(), far: buildFar(), mid: buildMid() };
    S.vignette = buildVignette();
    S.scan = buildScan();

    S.glowCyan = makeGlow(12, '5,217,232');
    S.glowPink = makeGlow(12, '255,42,109');
    S.glowBig = makeGlow(26, '5,217,232');
  }

  return { S, build, blit, flip, cv };
})();
