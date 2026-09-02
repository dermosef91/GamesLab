// ============================================================
// SKYGLIDE — MAIN
// Game state machine, loop, input, collisions, scoring and zones.
// States: 'menu' | 'running' | 'paused' | 'dying' | 'gameover' | 'shop'
// ============================================================

class Game {
  constructor() {
    this.canvas = document.getElementById('gameCanvas');
    this.dpr = Math.min(window.devicePixelRatio || 1, CONFIG.MAX_DPR);
    Save.load();
    Sfx.muted = !!Save.data.muted;

    this.state = 'menu';
    this.time = 0;
    this.lastTs = 0;
    this.flash = 0;

    this.track = new Track();
    this.player = new Player();
    this.particles = new ParticleSystem();
    this.renderer = new Renderer(this.canvas);
    this.hud = new HUD(this);

    // Zones / palette blending
    this.zoneIndex = 0;
    this.palette = CONFIG.ZONES[0];
    this.paletteFrom = null;
    this.paletteTo = null;
    this.zoneBlendT = 1;
    this.spriteRebakes = [];
    this.bgA = new Background();
    this.bgB = null;
    this.parallax = { far: 0, mid: 0, near: 0 };
    this.trail = [];

    // Input
    this.dragging = false;
    this.dragLastX = 0;
    this.dragTravel = 0;
    this.keys = new Set();

    this._bindInput();
    this._resize();
    window.addEventListener('resize', () => this._resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this._resize(), 200));
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'running') this.pause(); });

    this.resetRun();
    this.hud.refreshMenu();
    this.hud.show('menuScreen');
    this.hud.hideLoading();
    requestAnimationFrame((ts) => this._loop(ts));
  }

  // ─── Setup ────────────────────────────────────────────────
  _resize() {
    const W = window.innerWidth, H = window.innerHeight;
    this.W = W; this.H = H;
    this.renderer.resize(W, H, this.dpr);
    this.bgA.build(W, H, this.paletteTo && this.zoneBlendT < 1 ? this.paletteFrom : this.palette, this.zoneIndex);
    if (this.bgB) this.bgB.build(W, H, this.paletteTo, this.zoneIndex + 1);
    this.trail.length = 0;
  }

  resetRun() {
    this.position = 0;
    this.speed = 0;
    this.distance = 0;
    this.bonus = 0;
    this.score = 0;
    this.stars = 0;
    this.gemsRun = 0;
    this.streak = 0;
    this.mult = 1;
    this.zoneIndex = 0;
    this.zoneStartM = 0;
    this.zoneProgress = 0;
    this.checkpointsHit = 0;
    this.revived = false;
    this.deathReason = null;
    this.dyingT = 0;
    this.lastPlayerIndex = 0;
    this.parallax.far = this.parallax.mid = this.parallax.near = 0;
    this.trail.length = 0;
    this.player.reset();
    this.particles.reset();
    this.track.reset();
    this._setZone(0, true);
    this.track.ensure(CONFIG.DRAW_DISTANCE + 30, 0);
    this.lastPlayerIndex = this.track.indexAt(this.position + this.renderer.playerZ);
  }

  _zoneDef(i) { return CONFIG.ZONES[i % CONFIG.ZONES.length]; }

  _setZone(i, instant) {
    this.zoneIndex = i;
    const target = this._zoneDef(i);
    if (instant) {
      this.palette = target;
      this.paletteFrom = this.paletteTo = null;
      this.zoneBlendT = 1;
      this.bgB = null;
      this.spriteRebakes = [];
      this.bgA.build(this.W, this.H, target, i);
      Sprites.build(target);
    } else {
      this.paletteFrom = this.palette;
      this.paletteTo = target;
      this.zoneBlendT = 0;
      this.bgB = new Background();
      this.bgB.build(this.W, this.H, target, i);
      this.spriteRebakes = [0.35, 0.7, 1];
    }
  }

  _speedMult() {
    const table = CONFIG.DIFFICULTY;
    const z = this.zoneIndex;
    const base = z < table.length ? table[z].speed : table[table.length - 1].speed + (z - table.length + 1) * CONFIG.SPEED_STEP_AFTER_TABLE;
    return Math.min(CONFIG.MAX_SPEED_MULT, base);
  }

  // ─── State transitions ────────────────────────────────────
  startRun() {
    this.resetRun();
    this.state = 'running';
    this.hud.hideScreens();
    this.hud.showHud(true);
    this.hud.showHint(!Save.data.hintSeen);
    this.dragTravel = 0;
    this.hud.banner(`ZONE 1 · ${this.palette.name}`, 2600);
    this.hud.update(this);
  }

  pause() {
    if (this.state !== 'running') return;
    this.state = 'paused';
    this.dragging = false;
    this.hud.setSoundLabels();
    this.hud.show('pauseScreen');
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'running';
    this.hud.hideScreens();
  }

  returnToMenu() {
    this.state = 'menu';
    this.resetRun();
    this.hud.showHud(false);
    this.hud.refreshMenu();
    this.hud.show('menuScreen');
  }

  openShop() {
    this.state = 'shop';
    this.hud.refreshShop();
    this.hud.show('shopScreen');
  }

  closeShop() {
    this.state = 'menu';
    this.hud.refreshMenu();
    this.hud.show('menuScreen');
  }

  toggleSound() {
    Save.data.muted = !Save.data.muted;
    Save.commit();
    Sfx.setMuted(Save.data.muted);
    this.hud.setSoundLabels();
    if (!Save.data.muted) Sfx.click();
  }

  buy(id) {
    const item = CONFIG.SHOP.find(s => s.id === id);
    if (!item) return;
    let ok = false;
    if (item.kind === 'charge') {
      ok = Save.spendGems(item.cost);
      if (ok) Save.addCharge(item.id);
    } else {
      const lvl = Save.upgradeLevel(item.id);
      if (lvl < item.costs.length && Save.spendGems(item.costs[lvl])) {
        Save.data.upgrades[item.id] = lvl + 1;
        Save.commit();
        ok = true;
      }
    }
    if (ok) Sfx.buy(); else Sfx.denied();
    this.hud.refreshShop();
  }

  usePower(id) {
    if (this.state !== 'running' || !this.player.alive) return;
    const p = this.player;
    if (id === 'wings') {
      if (p.wingsTimer > 0 || !Save.useCharge('wings')) { Sfx.denied(); return; }
      p.activateWings(CONFIG.WINGS_DURATION + Save.upgradeLevel('wingsUp') * CONFIG.WINGS_LEVEL_BONUS);
      Sfx.wings();
      this.particles.burst(this.renderer.playerScreen.x, this.renderer.playerScreen.y - this.renderer.playerSize * 0.4, ['#ffffff', '#9ad7ff', '#ffe066'], 18, 220);
    } else if (id === 'magnet') {
      if (p.magnetTimer > 0 || !Save.useCharge('magnet')) { Sfx.denied(); return; }
      p.activateMagnet(CONFIG.MAGNET_DURATION + Save.upgradeLevel('magnetUp') * CONFIG.MAGNET_LEVEL_BONUS);
      Sfx.magnet();
      this.particles.burst(this.renderer.playerScreen.x, this.renderer.playerScreen.y - this.renderer.playerSize * 0.4, ['#ff9ab4', '#ff5ee6', '#ffffff'], 18, 220);
    }
  }

  _die(reason) {
    if (!this.player.alive) return;
    this.deathReason = reason;
    this.dyingT = 0;
    this.state = 'dying';
    this.dragging = false;
    if (reason === 'fall') { this.player.fall(); Sfx.fall(); }
    else { this.player.crash(); Sfx.crash(); this.renderer.addShake(14, 0.5); }
    this.particles.burst(this.renderer.playerScreen.x, this.renderer.playerScreen.y - this.renderer.playerSize * 0.3, ['#ffffff', '#ffb347', '#c9b3f0'], 24, 260);
  }

  _gameOver() {
    this.state = 'gameover';
    const result = Save.recordRun(this.score, this.distance, this.stars);
    const reviveOffered = !this.revived;
    this.hud.showGameOver({
      reason: this.deathReason,
      score: this.score,
      distance: this.distance,
      stars: this.stars,
      gems: this.gemsRun,
      newBest: result.newBestScore,
      reviveOffered,
      canAffordRevive: reviveOffered && Save.data.gems >= CONFIG.REVIVE_COST,
    });
  }

  revive() {
    if (this.state !== 'gameover' || this.revived) return;
    if (!Save.spendGems(CONFIG.REVIVE_COST)) { Sfx.denied(); return; }
    this.revived = true;
    const idx = this.track.indexAt(this.position + this.renderer.playerZ);
    this.track.clearHazards(idx - 2, idx + CONFIG.REVIVE_CLEAR_SEG);
    this.player.revive();
    this.speed = 0;
    this.flash = 0.8;
    this.state = 'running';
    this.hud.hideScreens();
    Sfx.revive();
  }

  // ─── Loop ─────────────────────────────────────────────────
  _loop(ts) {
    const dt = Math.min((ts - this.lastTs) / 1000 || 0.016, 0.05);
    this.lastTs = ts;
    this._update(dt);
    this.renderer.render(this, dt);
    requestAnimationFrame((t) => this._loop(t));
  }

  _update(dt) {
    this.time += dt;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 1.6);
    this._updateZoneBlend(dt);

    switch (this.state) {
      case 'running':
        this._updateRun(dt);
        break;
      case 'dying':
        this.dyingT += dt;
        if (this.deathReason === 'crash') this.speed = Math.max(0, this.speed - this.speed * 4 * dt);
        this.position += this.speed * dt;
        this.player.update(dt, 0, 0);
        this.particles.update(dt);
        this._updateTrail(dt);
        if (this.dyingT > 1.2) this._gameOver();
        break;
      case 'menu':
      case 'shop':
        // Attract mode: glide slowly along the opening straight
        this.speed = CONFIG.BASE_SPEED * 0.35;
        this.position += this.speed * dt;
        this.player.x = Math.sin(this.time * 0.5) * 0.35;
        this.player.lean = Math.cos(this.time * 0.5) * 0.4;
        this._advanceTrack();
        this._updateParallax(dt);
        this._updateTrail(dt);
        this._emitTrail(1);
        this.particles.update(dt);
        break;
      default:
        break;
    }
  }

  _updateZoneBlend(dt) {
    if (this.zoneBlendT >= 1) return;
    this.zoneBlendT = Math.min(1, this.zoneBlendT + dt / CONFIG.ZONE_FADE);
    this.palette = Utils.mixPalette(this.paletteFrom, this.paletteTo, this.zoneBlendT);
    if (this.spriteRebakes.length && this.zoneBlendT >= this.spriteRebakes[0]) {
      this.spriteRebakes.shift();
      Sprites.build(this.palette);
    }
    if (this.zoneBlendT >= 1) {
      this.palette = this.paletteTo;
      this.bgA = this.bgB;
      this.bgB = null;
      this.paletteFrom = this.paletteTo = null;
      if (Sprites.palette !== this.palette) Sprites.build(this.palette);
    }
  }

  _advanceTrack() {
    const baseIndex = this.track.indexAt(this.position);
    this.track.ensure(baseIndex + CONFIG.DRAW_DISTANCE + 30, this.zoneIndex);
    this.track.prune(baseIndex - 4);
  }

  _updateRun(dt) {
    const p = this.player;
    const R = this.renderer;

    // Speed ramps up at the start, then follows the zone multiplier
    const target = CONFIG.BASE_SPEED * this._speedMult();
    if (this.speed < target) this.speed = Math.min(target, this.speed + (target / CONFIG.START_RAMP) * dt);
    else this.speed += (target - this.speed) * Math.min(1, dt);
    const speedPct = this.speed / (CONFIG.BASE_SPEED * CONFIG.MAX_SPEED_MULT);

    const prevIndex = this.track.indexAt(this.position + R.playerZ);
    this.position += this.speed * dt;
    this.distance = this.position / CONFIG.UNITS_PER_METER;
    this._advanceTrack();

    const playerIndex = this.track.indexAt(this.position + R.playerZ);
    const playerSeg = this.track.segmentAt(playerIndex);
    const curve = playerSeg ? playerSeg.curve : 0;

    // Keyboard → steering direction
    p.keyDir = (this.keys.has('right') ? 1 : 0) - (this.keys.has('left') ? 1 : 0);
    const wasFlying = p.flying;
    p.update(dt, curve, speedPct);
    if (wasFlying && !p.flying) p.land();

    // Collisions & pickups on every segment crossed this frame
    for (let idx = prevIndex + 1; idx <= playerIndex; idx++) {
      const seg = this.track.segmentAt(idx);
      if (!seg) continue;
      this._collectItems(seg);
      this._checkHazards(seg);
      if (!p.alive) break;
    }
    if (p.alive && Math.abs(p.x) > CONFIG.EDGE_LIMIT && !p.flying && p.hover < 0.5) this._die('fall');

    if (p.alive) this._updateMagnet(playerIndex, dt);

    // Score & zone progress
    this.score = Math.floor(this.distance * CONFIG.SCORE_PER_METER) + this.bonus;
    this._updateZoneProgress();

    this._updateParallax(dt);
    this._updateTrail(dt);
    this._emitTrail(speedPct);
    this.particles.update(dt);

    if (this.dragTravel > 40 && !Save.data.hintSeen) {
      Save.data.hintSeen = true;
      Save.commit();
      this.hud.showHint(false);
    }
    this.hud.update(this);
  }

  _collectItems(seg) {
    const p = this.player;
    const ps = this.renderer.playerScreen;
    for (const it of seg.items) {
      if (it.taken) continue;
      const hit = it.attracted || Math.abs(it.x - p.x) < p.halfW + 0.28;
      if (!hit) {
        if (it.type === 'star' && this.streak > 0) { this.streak = 0; this.mult = 1; }
        continue;
      }
      it.taken = true;
      const px = ps.x, py = ps.y - this.renderer.playerSize * 0.5;
      if (it.type === 'star') {
        this.stars++;
        this.streak++;
        const newMult = Math.min(CONFIG.STREAK_MAX_MULT, 1 + Math.floor(this.streak / CONFIG.STREAK_STEP));
        this.bonus += CONFIG.STAR_SCORE * this.mult;
        if (newMult !== this.mult) {
          this.mult = newMult;
          this.particles.pop(px, py - 40, `×${newMult} STREAK!`, '#ffd93d', 22);
        }
        Sfx.star(this.streak % 11);
        this.particles.burst(px, py, ['#ffd93d', '#fff3b0'], 8, 140, { size: 4 });
        this.hud.bump('hudStars');
      } else if (it.type === 'gem') {
        this.gemsRun += CONFIG.GEM_VALUE;
        Save.addGems(CONFIG.GEM_VALUE);
        this.bonus += CONFIG.GEM_SCORE;
        Sfx.gem();
        this.particles.burst(px, py, ['#ff5ee6', '#ffb7f5', '#ffffff'], 12, 180, { size: 5 });
        this.particles.pop(px, py - 30, `+${CONFIG.GEM_SCORE}`, '#ff9af0', 20);
        this.hud.bump('hudGems');
      } else {
        Save.addCharge(it.type);
        Sfx.pickup();
        this.particles.burst(px, py, ['#ffffff', it.type === 'wings' ? '#9ad7ff' : '#ff9ab4'], 14, 200);
        this.particles.pop(px, py - 30, it.type === 'wings' ? '+1 WINGS' : '+1 MAGNET', '#ffffff', 20);
      }
    }
  }

  _checkHazards(seg) {
    const p = this.player;
    if (!p.alive || p.flying || p.hover >= 0.5 || p.invuln > 0) return;
    if (seg.hazard === 'left' && p.x < 0.05) { this._die('fall'); return; }
    if (seg.hazard === 'right' && p.x > -0.05) { this._die('fall'); return; }
    for (const sp of seg.sprites) {
      if (sp.solid && Math.abs(sp.x - p.x) < sp.halfW + p.halfW) { this._die('crash'); return; }
    }
  }

  _updateMagnet(playerIndex, dt) {
    const p = this.player;
    if (p.magnetTimer <= 0) return;
    const range = CONFIG.MAGNET_RANGE_SEG + Save.upgradeLevel('magnetUp') * CONFIG.MAGNET_LEVEL_RANGE;
    const pull = Math.min(1, dt * CONFIG.MAGNET_PULL);
    for (let idx = playerIndex + 1; idx <= playerIndex + range; idx++) {
      const seg = this.track.segmentAt(idx);
      if (!seg) continue;
      for (const it of seg.items) {
        if (it.taken) continue;
        if (!it.attracted && Math.abs(it.x - p.x) < CONFIG.MAGNET_RANGE_X) it.attracted = true;
        if (it.attracted) it.x += (p.x - it.x) * pull;
      }
    }
  }

  _updateZoneProgress() {
    const zoneM = this.distance - this.zoneStartM;
    this.zoneProgress = zoneM / CONFIG.ZONE_LENGTH_M;
    const cps = CONFIG.CHECKPOINTS;
    if (this.checkpointsHit < cps.length && this.zoneProgress >= cps[this.checkpointsHit]) {
      this.bonus += CONFIG.CHECKPOINT_SCORE;
      this.hud.pulseNode(this.checkpointsHit);
      this.checkpointsHit++;
      Sfx.checkpoint();
      this.particles.pop(this.W / 2, this.H * 0.3, `CHECKPOINT +${CONFIG.CHECKPOINT_SCORE}`, '#ffffff', 20);
    }
    if (this.zoneProgress >= 1) {
      this.bonus += CONFIG.ZONE_SCORE;
      this.zoneStartM += CONFIG.ZONE_LENGTH_M;
      this.checkpointsHit = 0;
      this.zoneProgress = 0;
      this._setZone(this.zoneIndex + 1, false);
      this.hud.pulseEnd();
      this.hud.banner(`ZONE ${this.zoneIndex + 1} · ${this._zoneDef(this.zoneIndex).name}`, 2600);
      this.particles.pop(this.W / 2, this.H * 0.3, `ZONE CLEAR +${CONFIG.ZONE_SCORE}`, '#ffd93d', 24);
      this.flash = 0.45;
      Sfx.zone();
    }
  }

  _updateParallax(dt) {
    const seg = this.track.findSegment(this.position + this.renderer.playerZ);
    const curve = seg ? seg.curve : 0;
    const dz = (this.speed * dt) / CONFIG.SEGMENT_LENGTH;
    const k = curve * dz;
    this.parallax.far  += k * CONFIG.PARALLAX.far;
    this.parallax.mid  += k * CONFIG.PARALLAX.mid;
    this.parallax.near += k * CONFIG.PARALLAX.near;
  }

  // The light trail: recent board positions that slide down-screen and fan out with perspective
  _updateTrail(dt) {
    const R = this.renderer;
    const seg = this.track.findSegment(this.position + R.playerZ);
    const segPx = seg ? Math.max(8, seg.p1.screen.y - seg.p2.screen.y) : 30;
    const vy = (this.speed / CONFIG.SEGMENT_LENGTH) * segPx;
    const cx = this.W / 2, hy = R.horizonY;
    for (let i = this.trail.length - 1; i >= 0; i--) {
      const t = this.trail[i];
      t.y += vy * dt;
      t.x = cx + (t.x0 - cx) * ((t.y - hy) / (t.y0 - hy));
      if (t.y > this.H + 60) this.trail.splice(i, 1);
    }
    const ps = R.playerScreen;
    const boardY = ps.y + R.playerSize * 0.08;
    if (this.player.state !== 'falling') this.trail.unshift({ x: ps.x, y: boardY, x0: ps.x, y0: boardY });
    if (this.trail.length > 28) this.trail.length = 28;
  }

  _emitTrail(speedPct) {
    if (speedPct <= 0.05 || !this.player.alive) return;
    const ps = this.renderer.playerScreen;
    const y = ps.y + this.renderer.playerSize * 0.1;
    const n = 1 + Math.floor(speedPct * 2);
    const colors = ['#ffffff', '#ffe066', '#ffb347', '#ff9af0'];
    for (let i = 0; i < n; i++) this.particles.sparkle(ps.x, y, 500 * speedPct + 200, Utils.randFrom(colors));
  }

  // ─── Input ────────────────────────────────────────────────
  _bindInput() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      Sfx.unlock();
      if (this.state !== 'running') return;
      this.dragging = true;
      this.dragLastX = e.clientX;
      c.classList.add('dragging');
      try { c.setPointerCapture(e.pointerId); } catch (_) {}
    });
    c.addEventListener('pointermove', (e) => {
      if (!this.dragging || this.state !== 'running') return;
      const dx = e.clientX - this.dragLastX;
      this.dragLastX = e.clientX;
      this.player.drag(dx);
      this.dragTravel += Math.abs(dx);
    });
    const end = () => { this.dragging = false; c.classList.remove('dragging'); };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener('lostpointercapture', end);

    window.addEventListener('keydown', (e) => {
      switch (e.code) {
        case 'ArrowLeft': case 'KeyA': this.keys.add('left'); e.preventDefault(); break;
        case 'ArrowRight': case 'KeyD': this.keys.add('right'); e.preventDefault(); break;
        case 'Digit1': case 'KeyQ': this.usePower('wings'); break;
        case 'Digit2': case 'KeyE': this.usePower('magnet'); break;
        case 'KeyP': case 'Escape':
          if (this.state === 'running') this.pause(); else if (this.state === 'paused') this.resume();
          break;
        case 'Space': case 'Enter':
          if (this.state === 'menu') { Sfx.unlock(); this.startRun(); }
          else if (this.state === 'paused') this.resume();
          e.preventDefault();
          break;
      }
      if (this.keys.size) this.dragTravel = 100;
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.delete('left');
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.delete('right');
    });
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window._game = new Game();
});
