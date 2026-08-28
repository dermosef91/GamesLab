// NEON RUNNER — game state machine, HUD, menus, combat & pickup rules.

const Game = (() => {
  const G = {
    canvas: null, ctx: null,
    state: 'title',           // title | play | pause | clear | win
    levelIdx: 0,
    player: null,
    bots: [], drones: [], turrets: [], bolts: [],
    score: 0, runChips: 0, chipsGot: 0, chipsTotal: 0,
    stomps: 0, deaths: 0, levelTime: 0, runTime: 0,
    snap: null,               // sector-start snapshot for RESTART
    best: 0, unlocked: 0,
    shakeT: 0, shakeMag: 0,
    introT: 0, titleT: 0, glitchT: 0,
    titleSel: 0, pauseSel: 0,
    clearStats: null, newBest: false,
    hot: [],                  // tap targets for the current screen
  };

  // ---------------- persistence ----------------

  function loadSave() {
    try { return JSON.parse(localStorage.getItem(CFG.SAVE_KEY)) || {}; }
    catch (e) { return {}; }
  }
  function persist() {
    try {
      localStorage.setItem(CFG.SAVE_KEY, JSON.stringify({
        best: G.best, unlocked: G.unlocked, muted: Sound.isMuted() ? 1 : 0,
      }));
    } catch (e) { /* private mode */ }
  }

  // ---------------- setup ----------------

  function init(canvas) {
    G.canvas = canvas;
    G.ctx = canvas.getContext('2d');
    G.ctx.imageSmoothingEnabled = false;
    const s = loadSave();
    G.best = s.best | 0;
    G.unlocked = Math.min(2, s.unlocked | 0);
    Sound.setMuted(!!s.muted);
    Sound.startMusic();
    setupAttract();
  }

  // Parse level 1 so the title screen has a living city behind it
  function setupAttract() {
    World.parse(Levels[0]);
    spawnEnemies();
    G.player = null;
    G.state = 'title';
    G.titleT = 0;
  }

  function spawnEnemies() {
    const D = World.data;
    G.bots = D.botSpawns.map((s) => new Bot(s.x, s.y));
    G.drones = D.droneSpawns.map((s) => new Drone(s.x, s.y));
    G.turrets = D.turretSpawns.map((s) => new Turret(s.x, s.y));
    G.bolts = [];
  }

  function startRun(idx) {
    G.score = 0; G.runChips = 0; G.stomps = 0; G.deaths = 0; G.runTime = 0;
    loadLevel(idx);
  }

  function loadLevel(idx) {
    G.levelIdx = idx;
    G.snap = { score: G.score, runChips: G.runChips, stomps: G.stomps, deaths: G.deaths, runTime: G.runTime };
    World.parse(Levels[idx]);
    Particles.reset();
    spawnEnemies();
    const D = World.data;
    G.player = new Player(D.spawn.x, D.spawn.y);
    G.player.checkpoint = { x: D.spawn.x, y: D.spawn.y };
    G.chipsGot = 0;
    G.chipsTotal = D.chips.length;
    G.levelTime = 0;
    G.introT = 2.3;
    World.updateCamera(0, G.player, true);
    G.state = 'play';
    Input.reset();
  }

  function restartSector() {
    Object.assign(G, G.snap);
    loadLevel(G.levelIdx);
  }

  function shake(mag, t) { G.shakeMag = mag; G.shakeT = t; }

  function toggleFullscreen() {
    const el = document.documentElement;
    if (document.fullscreenElement) {
      if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
  }

  function toggleMute() {
    Sound.setMuted(!Sound.isMuted());
    persist();
    Sound.sfx.select();
  }

  // ---------------- update ----------------

  function update(dt) {
    if (Input.mutePressed) toggleMute();
    if (Input.fullPressed) toggleFullscreen();

    switch (G.state) {
      case 'title': updateTitle(dt); break;
      case 'play': updatePlay(dt); break;
      case 'pause': updatePause(); break;
      case 'clear': updateClear(); break;
      case 'win': updateWin(); break;
    }
  }

  function updateTitle(dt) {
    G.titleT += dt;
    World.data.time += dt;
    // attract camera: slow ping-pong across the level
    const m = Math.max(1, World.data.wpx - CFG.W);
    const p = (G.titleT * 26) % (2 * m);
    World.data.camX = m - Math.abs(p - m);
    World.data.camY = Math.max(0, World.data.hpx - CFG.H);
    for (const b of G.bots) b.update(dt);
    for (const d of G.drones) d.update(dt);
    World.updateMovers(dt);
    World.updateRain(dt);
    Particles.update(dt);

    if (Input.navLeft) { G.titleSel = Math.max(0, G.titleSel - 1); Sound.sfx.select(); }
    if (Input.navRight) {
      if (G.titleSel < Math.min(2, G.unlocked)) { G.titleSel++; Sound.sfx.select(); }
      else Sound.sfx.denied();
    }
    if (Input.confirmPressed) startRun(G.titleSel);
  }

  function updatePlay(dt) {
    const D = World.data;
    const p = G.player;
    if (G.introT > 0) G.introT -= dt;
    D.time += dt;
    G.levelTime += dt;
    G.runTime += dt;
    if (G.shakeT > 0) G.shakeT -= dt;

    World.updateMovers(dt);
    p.update(dt);
    for (const b of G.bots) b.update(dt);
    for (const d of G.drones) d.update(dt);
    for (const t of G.turrets) t.update(dt, p, G.bolts);
    for (const b of G.bolts) b.update(dt);
    G.bolts = G.bolts.filter((b) => !b.dead);
    World.updateRain(dt);
    Particles.update(dt);

    if (!p.dead) {
      interactions();
      // pit death
      if (p.y > D.hpx + 26) p.die();
    } else if (p.deadT > 1.35) {
      respawn();
    }

    World.updateCamera(dt, p);

    if (Input.pausePressed) {
      G.state = 'pause';
      G.pauseSel = 0;
      Sound.sfx.select();
    }
  }

  function interactions() {
    const p = G.player;

    // hazard tiles (slightly forgiving hitbox)
    const hx = World.hazardHit(p.x + 1, p.y + 2, p.w - 2, p.h - 2);
    if (hx !== null) {
      if (p.hurt(hx)) shake(2, 0.2);
    }

    // enemies
    const foes = [...G.bots, ...G.drones, ...G.turrets];
    for (const e of foes) {
      if (e.dead || p.dead) continue;
      if (!rectsOverlap(p.x, p.y, p.w, p.h, e.x, e.y, e.w, e.h)) continue;
      const falling = p.vy > 40;
      const fromTop = (p.y + p.h) - e.y < 9;
      if (falling && fromTop) {
        e.kill();
        G.stomps++;
        p.stompCombo++;
        const pts = Math.min(CFG.SCORE_STOMP * Math.pow(2, p.stompCombo - 1), CFG.SCORE_STOMP_CAP);
        G.score += pts;
        Particles.text('+' + pts, e.x + e.w / 2, e.y - 4, PAL.pinkL);
        p.vy = Input.jumpHeld ? -CFG.STOMP_V_HELD : -CFG.STOMP_V;
        p.grounded = false;
        Sound.sfx.stomp(p.stompCombo);
        shake(1.5, 0.12);
      } else if (p.hurt(e.x + e.w / 2)) {
        shake(2, 0.2);
      }
    }

    // bolts
    for (const b of G.bolts) {
      if (b.dead || p.dead) continue;
      if (rectsOverlap(p.x, p.y, p.w, p.h, b.x, b.y, b.w, b.h)) {
        if (p.hurt(b.x + b.w / 2)) { b.dead = true; shake(2, 0.2); }
      }
    }

    const D = World.data;
    // chips
    for (const c of D.chips) {
      if (c.got) continue;
      if (rectsOverlap(p.x, p.y, p.w, p.h, c.x - 5, c.y - 5, 10, 10)) {
        c.got = true;
        G.chipsGot++; G.runChips++;
        G.score += CFG.SCORE_CHIP;
        Sound.sfx.chip();
        Particles.sparkle(c.x, c.y, PAL.cyan);
      }
    }
    // energy cells
    for (const c of D.cells) {
      if (c.got) continue;
      if (rectsOverlap(p.x, p.y, p.w, p.h, c.x - 5, c.y - 5, 10, 10)) {
        c.got = true;
        if (p.hp < CFG.MAX_HP) {
          p.hp++;
          Particles.text('+HP', c.x, c.y - 6, PAL.pinkL);
        } else {
          G.score += CFG.SCORE_CELL;
          Particles.text('+' + CFG.SCORE_CELL, c.x, c.y - 6, PAL.yellow);
        }
        Sound.sfx.heal();
        Particles.sparkle(c.x, c.y, PAL.pink);
      }
    }
    // checkpoints
    for (const ck of D.checks) {
      if (ck.on) continue;
      if (rectsOverlap(p.x, p.y, p.w, p.h, ck.x - 8, ck.y - 24, 16, 24)) {
        ck.on = true;
        p.checkpoint = { x: ck.x - p.w / 2, y: ck.y - p.h };
        Sound.sfx.check();
        Particles.text('SAVED', ck.x, ck.y - 28, PAL.cyanL);
        Particles.sparkle(ck.x, ck.y - 18, PAL.cyan);
      }
    }
    // exit gate
    if (D.gate && rectsOverlap(p.x, p.y, p.w, p.h, D.gate.x - 8, D.gate.y - 24, 16, 24)) {
      levelClear();
    }
  }

  function respawn() {
    G.deaths++;
    const cp = G.player.checkpoint;
    G.player.respawnAt(cp.x, cp.y);
    World.updateCamera(0, G.player, true);
  }

  function levelClear() {
    G.score += CFG.SCORE_CLEAR;
    G.clearStats = {
      chips: G.chipsGot, total: G.chipsTotal,
      time: G.levelTime, score: G.score,
    };
    G.unlocked = Math.max(G.unlocked, Math.min(2, G.levelIdx + 1));
    persist();
    Sound.sfx.clear();
    G.state = 'clear';
    Input.reset();
  }

  function updatePause() {
    if (Input.pausePressed) { G.state = 'play'; return; }
    if (Input.navUp) { G.pauseSel = (G.pauseSel + 3) % 4; Sound.sfx.select(); }
    if (Input.navDown) { G.pauseSel = (G.pauseSel + 1) % 4; Sound.sfx.select(); }
    if (Input.confirmPressed) pauseAction(G.pauseSel);
  }

  function pauseAction(i) {
    Sound.sfx.select();
    if (i === 0) G.state = 'play';
    else if (i === 1) restartSector();
    else if (i === 2) toggleMute();
    else if (i === 3) setupAttract();
  }

  function updateClear() {
    World.data.time += CFG.STEP;
    Particles.update(CFG.STEP);
    if (Input.confirmPressed) {
      if (G.levelIdx < Levels.length - 1) loadLevel(G.levelIdx + 1);
      else winGame();
    }
  }

  function winGame() {
    G.newBest = G.score > G.best;
    if (G.newBest) { G.best = G.score; persist(); }
    Sound.sfx.win();
    G.state = 'win';
    Input.reset();
  }

  function updateWin() {
    World.data.time += CFG.STEP;
    if (Input.confirmPressed) setupAttract();
  }

  // ---------------- tap targets ----------------

  function pointerDown(x, y) {
    for (const h of G.hot) {
      if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) { h.cb(); return; }
    }
    // generic confirm on tap for these screens
    if (G.state === 'clear') {
      if (G.levelIdx < Levels.length - 1) loadLevel(G.levelIdx + 1); else winGame();
    } else if (G.state === 'win') {
      setupAttract();
    } else if (G.state === 'title') {
      startRun(G.titleSel);
    }
  }

  // ---------------- rendering ----------------

  function render() {
    const ctx = G.ctx;
    G.hot = [];
    ctx.clearRect(0, 0, CFG.W, CFG.H);
    World.drawLayers(ctx);

    // world-space pass
    ctx.save();
    let sx = 0, sy = 0;
    if (G.shakeT > 0) {
      sx = Math.round((Math.random() - 0.5) * 2 * G.shakeMag);
      sy = Math.round((Math.random() - 0.5) * 2 * G.shakeMag);
    }
    ctx.translate(-Math.round(World.data.camX) + sx, -Math.round(World.data.camY) + sy);
    World.drawTiles(ctx);
    World.drawGate(ctx);
    World.drawObjects(ctx);
    for (const b of G.bots) b.draw(ctx);
    for (const d of G.drones) d.draw(ctx);
    for (const t of G.turrets) t.draw(ctx);
    for (const b of G.bolts) b.draw(ctx);
    if (G.player && G.state !== 'title') G.player.draw(ctx);
    Particles.draw(ctx);
    ctx.restore();

    World.drawRain(ctx);

    // CRT dressing
    ctx.fillStyle = ctx.createPattern(Sprites.S.scan, 'repeat');
    ctx.fillRect(0, 0, CFG.W, CFG.H);
    ctx.drawImage(Sprites.S.vignette, 0, 0);

    switch (G.state) {
      case 'title': renderTitle(ctx); break;
      case 'play': renderHUD(ctx); renderIntro(ctx); renderDeathFade(ctx); break;
      case 'pause': renderHUD(ctx); renderPause(ctx); break;
      case 'clear': renderClear(ctx); break;
      case 'win': renderWin(ctx); break;
    }
  }

  function panel(ctx, x, y, w, h) {
    ctx.fillStyle = 'rgba(4,2,20,0.86)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = PAL.cyan;
    ctx.globalAlpha = 0.8;
    ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1);
    ctx.fillRect(x, y, 1, h); ctx.fillRect(x + w - 1, y, 1, h);
    ctx.globalAlpha = 1;
    ctx.fillStyle = PAL.pink;
    ctx.fillRect(x - 1, y - 1, 3, 3); ctx.fillRect(x + w - 2, y - 1, 3, 3);
    ctx.fillRect(x - 1, y + h - 2, 3, 3); ctx.fillRect(x + w - 2, y + h - 2, 3, 3);
  }

  function logo(ctx, cx, y, s) {
    // chromatic aberration + occasional glitch jitter
    G.glitchT -= CFG.STEP;
    let jx = 0;
    if (G.glitchT < 0) {
      if (Math.random() < 0.008) G.glitchT = 0.12;
    } else {
      jx = Math.round((Math.random() - 0.5) * 3);
    }
    const txt = 'NEON RUNNER';
    PixFont.draw(ctx, txt, cx - 1 + jx, y, PAL.pink, s, 'center');
    PixFont.draw(ctx, txt, cx + 1 + jx, y, PAL.cyan, s, 'center');
    PixFont.draw(ctx, txt, cx + jx, y, PAL.white, s, 'center');
  }

  function renderTitle(ctx) {
    // dark wash so UI pops over the city
    ctx.fillStyle = 'rgba(3,1,15,0.45)';
    ctx.fillRect(0, 0, CFG.W, CFG.H);

    logo(ctx, CFG.W / 2, 30, 3);
    PixFont.draw(ctx, "A CYBERPUNK JUMP'N'RUN", CFG.W / 2, 52, PAL.cyanL, 1, 'center', PAL.ink);
    if (G.best > 0) {
      PixFont.draw(ctx, 'BEST SCORE ' + G.best, CFG.W / 2, 63, PAL.yellow, 1, 'center', PAL.ink);
    }

    // sector select
    PixFont.draw(ctx, 'SELECT SECTOR', CFG.W / 2, 80, PAL.steel, 1, 'center', PAL.ink);
    const bw = 40, bh = 26, gap = 12;
    const total = 3 * bw + 2 * gap;
    let bx = (CFG.W - total) / 2;
    for (let i = 0; i < 3; i++) {
      const locked = i > G.unlocked;
      const sel = i === G.titleSel;
      const y0 = 90;
      ctx.fillStyle = sel ? 'rgba(255,42,109,0.16)' : 'rgba(5,217,232,0.07)';
      ctx.fillRect(bx, y0, bw, bh);
      ctx.fillStyle = sel ? PAL.pink : (locked ? '#2c3a63' : PAL.cyan);
      ctx.fillRect(bx, y0, bw, 1); ctx.fillRect(bx, y0 + bh - 1, bw, 1);
      ctx.fillRect(bx, y0, 1, bh); ctx.fillRect(bx + bw - 1, y0, 1, bh);
      if (locked) {
        PixFont.draw(ctx, '0' + (i + 1), bx + bw / 2, y0 + 5, '#2c3a63', 2, 'center');
        PixFont.draw(ctx, 'LOCKED', bx + bw / 2, y0 + 18, '#2c3a63', 1, 'center');
      } else {
        PixFont.draw(ctx, '0' + (i + 1), bx + bw / 2, y0 + 5, sel ? PAL.white : PAL.cyanL, 2, 'center');
        PixFont.draw(ctx, Levels[i].sub.split(' ')[0], bx + bw / 2, y0 + 18, sel ? PAL.pinkL : PAL.steel, 1, 'center');
      }
      const idx = i;
      G.hot.push({
        x: bx - 2, y: y0 - 2, w: bw + 4, h: bh + 4,
        cb: () => {
          if (idx > G.unlocked) { Sound.sfx.denied(); return; }
          G.titleSel = idx;
          startRun(idx);
        },
      });
      bx += bw + gap;
    }

    // start prompt
    if (Math.floor(G.titleT * 2.2) % 2 === 0) {
      const prompt = Input.isTouch ? 'TAP A SECTOR TO START' : 'PRESS ENTER TO START';
      PixFont.draw(ctx, prompt, CFG.W / 2, 128, PAL.white, 1, 'center', PAL.ink);
    }
    const help = Input.isTouch
      ? 'MOVE < >  ·  JUMP ^  ·  STOMP THE BOTS'
      : 'ARROWS/WASD MOVE · SPACE JUMP · M MUTE · F FULLSCREEN';
    PixFont.draw(ctx, help, CFG.W / 2, 143, PAL.steel, 1, 'center', PAL.ink);
    PixFont.draw(ctx, 'YEAR 2099 · YOU CARRY THE LAST FREE DATA', CFG.W / 2, 155, '#7a6fa8', 1, 'center', PAL.ink);

    // corner buttons: sound / fullscreen
    const sndTxt = Sound.isMuted() ? 'SND:OFF' : 'SND:ON';
    PixFont.draw(ctx, sndTxt, 6, 5, Sound.isMuted() ? PAL.steel : PAL.cyan, 1, 'left', PAL.ink);
    G.hot.push({ x: 0, y: 0, w: 46, h: 16, cb: toggleMute });
    PixFont.draw(ctx, '<FS>', CFG.W - 6, 5, PAL.cyan, 1, 'right', PAL.ink);
    G.hot.push({ x: CFG.W - 34, y: 0, w: 34, h: 16, cb: toggleFullscreen });
  }

  function renderHUD(ctx) {
    const p = G.player;
    // hearts
    for (let i = 0; i < CFG.MAX_HP; i++) {
      const spr = i < p.hp ? Sprites.S.heartFull : Sprites.S.heartEmpty;
      Sprites.blit(ctx, spr, 5 + i * 11, 5);
    }
    // score (center)
    PixFont.draw(ctx, String(G.score).padStart(6, '0'), CFG.W / 2, 5, PAL.white, 1, 'center', PAL.ink);
    // chips (right, before pause button)
    Sprites.blit(ctx, Sprites.S.chip[0], CFG.W - 62, 4);
    PixFont.draw(ctx, G.chipsGot + '/' + G.chipsTotal, CFG.W - 52, 5, PAL.cyanL, 1, 'left', PAL.ink);
    // pause button
    ctx.fillStyle = PAL.white;
    ctx.fillRect(CFG.W - 14, 4, 3, 8);
    ctx.fillRect(CFG.W - 9, 4, 3, 8);
    G.hot.push({
      x: CFG.W - 22, y: 0, w: 22, h: 18,
      cb: () => { if (G.state === 'play') { G.state = 'pause'; G.pauseSel = 0; Sound.sfx.select(); } },
    });
  }

  function renderIntro(ctx) {
    if (G.introT <= 0) return;
    const a = Math.min(1, G.introT / 0.5);
    ctx.globalAlpha = a;
    const lv = Levels[G.levelIdx];
    panel(ctx, CFG.W / 2 - 90, 56, 180, 52);
    PixFont.draw(ctx, lv.name, CFG.W / 2, 64, PAL.cyan, 2, 'center');
    PixFont.draw(ctx, lv.sub, CFG.W / 2, 80, PAL.pink, 2, 'center');
    PixFont.draw(ctx, lv.hint, CFG.W / 2, 96, PAL.steel, 1, 'center');
    ctx.globalAlpha = 1;
  }

  function renderDeathFade(ctx) {
    const p = G.player;
    if (!p || !p.dead) return;
    ctx.fillStyle = `rgba(120,0,40,${Math.min(0.4, p.deadT * 0.4)})`;
    ctx.fillRect(0, 0, CFG.W, CFG.H);
  }

  function renderPause(ctx) {
    ctx.fillStyle = 'rgba(3,1,15,0.62)';
    ctx.fillRect(0, 0, CFG.W, CFG.H);
    panel(ctx, CFG.W / 2 - 70, 38, 140, 104);
    PixFont.draw(ctx, 'PAUSED', CFG.W / 2, 46, PAL.white, 2, 'center');
    const items = ['RESUME', 'RESTART SECTOR', Sound.isMuted() ? 'SOUND: OFF' : 'SOUND: ON', 'EXIT TO TITLE'];
    for (let i = 0; i < items.length; i++) {
      const y = 66 + i * 16;
      const sel = i === G.pauseSel;
      if (sel) PixFont.draw(ctx, '>', CFG.W / 2 - 58, y, PAL.pink, 1, 'left');
      PixFont.draw(ctx, items[i], CFG.W / 2, y, sel ? PAL.cyanL : PAL.steel, 1, 'center');
      const idx = i;
      G.hot.push({ x: CFG.W / 2 - 60, y: y - 5, w: 120, h: 14, cb: () => { G.pauseSel = idx; pauseAction(idx); } });
    }
  }

  function fmtTime(t) {
    const m = Math.floor(t / 60), s = Math.floor(t % 60);
    return m + ':' + String(s).padStart(2, '0');
  }

  function renderClear(ctx) {
    ctx.fillStyle = 'rgba(3,1,15,0.55)';
    ctx.fillRect(0, 0, CFG.W, CFG.H);
    panel(ctx, CFG.W / 2 - 80, 34, 160, 106);
    PixFont.draw(ctx, 'SECTOR CLEAR!', CFG.W / 2, 44, PAL.pink, 2, 'center');
    const st = G.clearStats;
    PixFont.draw(ctx, 'CHIPS', CFG.W / 2 - 62, 68, PAL.steel, 1, 'left');
    PixFont.draw(ctx, st.chips + '/' + st.total, CFG.W / 2 + 62, 68, PAL.cyanL, 1, 'right');
    PixFont.draw(ctx, 'TIME', CFG.W / 2 - 62, 82, PAL.steel, 1, 'left');
    PixFont.draw(ctx, fmtTime(st.time), CFG.W / 2 + 62, 82, PAL.cyanL, 1, 'right');
    PixFont.draw(ctx, 'SCORE', CFG.W / 2 - 62, 96, PAL.steel, 1, 'left');
    PixFont.draw(ctx, String(G.score), CFG.W / 2 + 62, 96, PAL.yellow, 1, 'right');
    const next = G.levelIdx < Levels.length - 1 ? 'NEXT SECTOR' : 'FINISH RUN';
    if (Math.floor(World.data.time * 2.2) % 2 === 0) {
      PixFont.draw(ctx, (Input.isTouch ? 'TAP' : 'ENTER') + ' > ' + next, CFG.W / 2, 122, PAL.white, 1, 'center');
    }
  }

  function renderWin(ctx) {
    ctx.fillStyle = 'rgba(3,1,15,0.62)';
    ctx.fillRect(0, 0, CFG.W, CFG.H);
    panel(ctx, CFG.W / 2 - 92, 24, 184, 128);
    PixFont.draw(ctx, 'DATA DELIVERED', CFG.W / 2, 34, PAL.cyan, 2, 'center');
    PixFont.draw(ctx, 'THE GRID IS FREE', CFG.W / 2, 50, PAL.pink, 1, 'center');
    PixFont.draw(ctx, 'SCORE', CFG.W / 2 - 70, 70, PAL.steel, 1, 'left');
    PixFont.draw(ctx, String(G.score), CFG.W / 2 + 70, 70, PAL.yellow, 1, 'right');
    if (G.newBest) PixFont.draw(ctx, 'NEW BEST!', CFG.W / 2, 82, PAL.yellow, 1, 'center');
    PixFont.draw(ctx, 'CHIPS', CFG.W / 2 - 70, 94, PAL.steel, 1, 'left');
    PixFont.draw(ctx, String(G.runChips), CFG.W / 2 + 70, 94, PAL.cyanL, 1, 'right');
    PixFont.draw(ctx, 'DEATHS', CFG.W / 2 - 70, 106, PAL.steel, 1, 'left');
    PixFont.draw(ctx, String(G.deaths), CFG.W / 2 + 70, 106, PAL.cyanL, 1, 'right');
    PixFont.draw(ctx, 'TIME', CFG.W / 2 - 70, 118, PAL.steel, 1, 'left');
    PixFont.draw(ctx, fmtTime(G.runTime), CFG.W / 2 + 70, 118, PAL.cyanL, 1, 'right');
    PixFont.draw(ctx, 'THANKS FOR PLAYING', CFG.W / 2, 136, PAL.steel, 1, 'center');
    if (Math.floor(World.data.time * 2.2) % 2 === 0) {
      PixFont.draw(ctx, (Input.isTouch ? 'TAP' : 'ENTER') + ' FOR TITLE', CFG.W / 2, 158, PAL.white, 1, 'center');
    }
  }

  return {
    init, update, render, pointerDown,
    get state() { return G.state; },
    set state(s) { G.state = s; },
    get data() { return G; },
  };
})();
