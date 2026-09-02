// ============================================================
// SKYGLIDE — PLAYER
// The glider: lateral steering, lean, power-up timers and the
// procedurally drawn character on the hoverboard.
// ============================================================

class Player {
  constructor() { this.reset(); }

  reset() {
    this.x = 0;              // road units (-1 .. 1)
    this.targetX = 0;        // where the drag wants us to be
    this.lean = 0;           // -1 .. 1 visual tilt
    this.vx = 0;             // smoothed lateral velocity (for lean)
    this.state = 'riding';   // riding | falling | crashed
    this.stateT = 0;
    this.flying = false;
    this.wingsTimer = 0;
    this.wingsTotal = 0;
    this.magnetTimer = 0;
    this.magnetTotal = 0;
    this.invuln = 0;
    this.hover = 0;          // 0..1 how high above the path (wings)
    this.bob = 0;
    this.keyDir = 0;
  }

  get halfW() { return CONFIG.PLAYER_HALF_W; }
  get alive() { return this.state === 'riding'; }

  // Relative steering from a drag (CSS pixels)
  drag(dxPx) {
    if (!this.alive) return;
    this.targetX += dxPx * CONFIG.STEER_SENSITIVITY;
    this.targetX = Utils.clamp(this.targetX, -1.35, 1.35);
  }

  activateWings(duration) {
    this.flying = true;
    this.wingsTimer = duration;
    this.wingsTotal = duration;
  }

  activateMagnet(duration) {
    this.magnetTimer = duration;
    this.magnetTotal = duration;
  }

  crash() { this.state = 'crashed'; this.stateT = 0; }
  fall()  { this.state = 'falling'; this.stateT = 0; }

  revive() {
    this.state = 'riding';
    this.stateT = 0;
    this.x = Utils.clamp(this.x, -0.6, 0.6);
    this.targetX = this.x;
    this.invuln = CONFIG.REVIVE_INVULN;
  }

  // curve: current segment curve, speedPct: 0..1 of max speed
  update(dt, curve, speedPct) {
    this.stateT += dt;
    this.bob += dt;
    if (this.invuln > 0) this.invuln -= dt;

    // Power-up timers
    if (this.wingsTimer > 0) {
      this.wingsTimer -= dt;
      if (this.wingsTimer <= 0) { this.wingsTimer = 0; this.flying = false; }
    }
    if (this.magnetTimer > 0) {
      this.magnetTimer -= dt;
      if (this.magnetTimer <= 0) this.magnetTimer = 0;
    }
    // Hover height eases in/out
    const hoverTarget = this.flying ? 1 : 0;
    this.hover += (hoverTarget - this.hover) * Math.min(1, dt * 4);

    if (!this.alive) return;

    // Keyboard steering moves the drag target
    if (this.keyDir) this.targetX = Utils.clamp(this.targetX + this.keyDir * CONFIG.KEY_STEER_SPEED * dt, -1.35, 1.35);

    // Curves push the glider outward; the drag target drifts with it
    const push = curve * speedPct * CONFIG.CENTRIFUGAL * dt;
    this.targetX -= push;

    // Landing after flight: ease back onto the path
    if (!this.flying && this.hover < 0.3 && Math.abs(this.targetX) > CONFIG.EDGE_LIMIT - 0.1 && Math.abs(this.x) > CONFIG.EDGE_LIMIT - 0.1) {
      // still flying down — handled by main (fall check) once hover settles
    }

    const prevX = this.x;
    this.x += (this.targetX - this.x) * Math.min(1, dt * CONFIG.STEER_SMOOTH);
    const instVx = (this.x - prevX) / Math.max(dt, 1e-4);
    this.vx += (instVx - this.vx) * Math.min(1, dt * 8);
    const leanTarget = Utils.clamp(this.vx * 0.55 + curve * 0.06, -1, 1);
    this.lean += (leanTarget - this.lean) * Math.min(1, dt * 6);
  }

  // Snap back onto the path when wings run out over the void
  land() {
    const lim = CONFIG.EDGE_LIMIT - 0.2;
    if (Math.abs(this.x) > lim) {
      this.x = Utils.sign(this.x) * lim;
      this.targetX = this.x;
    } else {
      this.targetX = Utils.clamp(this.targetX, -lim, lim);
    }
  }

  // ─── Drawing ──────────────────────────────────────────────
  // (x, y) = board centre on screen, size = character height in px
  draw(ctx, x, y, size, t) {
    const S = size;
    ctx.save();
    ctx.translate(x, y);

    let alpha = 1;
    if (this.state === 'crashed') {
      const k = Math.min(1, this.stateT / 0.9);
      ctx.translate(0, -Math.sin(k * Math.PI) * S * 0.4 + k * S * 0.3);
      ctx.rotate(k * Math.PI * 1.5 * (this.lean >= 0 ? 1 : -1));
      alpha = 1 - k * 0.9;
    } else if (this.state === 'falling') {
      const k = Math.min(1, this.stateT / 1.1);
      ctx.translate(this.lean * S * 0.4 * k, k * k * S * 3.2);
      ctx.rotate(Utils.sign(this.x) * k * 1.2);
      const scale = 1 - k * 0.55;
      ctx.scale(scale, scale);
    }
    if (this.invuln > 0 && Math.floor(this.invuln * 10) % 2 === 0) alpha *= 0.45;
    ctx.globalAlpha = alpha;

    const lean = this.lean;
    ctx.rotate(lean * 0.3);
    const bobY = Math.sin(t * 4) * S * 0.012;
    ctx.translate(0, bobY);

    // Under-board glow (exhaust) — behind everything
    const glow = ctx.createRadialGradient(0, S * 0.1, 0, 0, S * 0.1, S * 0.5);
    glow.addColorStop(0, 'rgba(255, 225, 150, 0.85)');
    glow.addColorStop(0.4, 'rgba(255, 165, 70, 0.4)');
    glow.addColorStop(1, 'rgba(255, 120, 40, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.ellipse(0, S * 0.1, S * 0.5, S * 0.24, 0, 0, Math.PI * 2); ctx.fill();

    // Board: delta-wing seen from behind (tip points away from the camera)
    const bw = S * 0.44, bh = S * 0.12;
    const bg = ctx.createLinearGradient(0, -bh * 2.2, 0, bh);
    bg.addColorStop(0, '#fffdf7');
    bg.addColorStop(0.6, '#f6eef8');
    bg.addColorStop(1, '#f2b25e');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(0, -bh * 2.2);                                   // nose
    ctx.quadraticCurveTo(bw * 0.55, -bh * 0.9, bw, bh * 0.1);   // right wing edge
    ctx.quadraticCurveTo(bw * 0.55, bh * 0.75, 0, bh * 0.55);   // trailing edge to the notch
    ctx.quadraticCurveTo(-bw * 0.55, bh * 0.75, -bw, bh * 0.1);
    ctx.quadraticCurveTo(-bw * 0.55, -bh * 0.9, 0, -bh * 2.2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffa63a';
    ctx.lineWidth = Math.max(1.5, S * 0.016);
    ctx.stroke();
    // orange chevron rune
    ctx.strokeStyle = 'rgba(255, 150, 60, 0.75)';
    ctx.beginPath(); ctx.moveTo(-bw * 0.5, bh * 0.15); ctx.lineTo(0, -bh * 0.9); ctx.lineTo(bw * 0.5, bh * 0.15); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-bw * 0.3, bh * 0.35); ctx.lineTo(0, -bh * 0.3); ctx.lineTo(bw * 0.3, bh * 0.35); ctx.stroke();
    // engine light at the back
    const eg = ctx.createRadialGradient(0, bh * 0.7, 0, 0, bh * 0.7, S * 0.13);
    eg.addColorStop(0, 'rgba(255,255,255,0.95)');
    eg.addColorStop(0.5, 'rgba(255, 200, 90, 0.6)');
    eg.addColorStop(1, 'rgba(255, 140, 60, 0)');
    ctx.fillStyle = eg;
    ctx.beginPath(); ctx.arc(0, bh * 0.7, S * 0.13, 0, Math.PI * 2); ctx.fill();

    // ── Character (chibi, seen from behind) ──
    const navy = '#2b2844', navyL = '#3a3760';
    const legW = S * 0.085, legH = S * 0.16;
    const footY = -bh * 0.2;
    const hipY = footY - legH;
    // legs
    ctx.fillStyle = navy;
    Utils.roundRect(ctx, -S * 0.15 - legW / 2, hipY, legW, legH, legW * 0.35); ctx.fill();
    Utils.roundRect(ctx, S * 0.15 - legW / 2, hipY - S * 0.015, legW, legH, legW * 0.35); ctx.fill();
    // boots
    ctx.fillStyle = '#7d4b2b';
    Utils.roundRect(ctx, -S * 0.15 - legW * 0.72, footY - S * 0.045, legW * 1.44, S * 0.055, S * 0.02); ctx.fill();
    Utils.roundRect(ctx, S * 0.15 - legW * 0.72, footY - S * 0.06, legW * 1.44, S * 0.055, S * 0.02); ctx.fill();
    // torso (jacket) — slightly wider at the shoulders
    const torsoH = S * 0.27, torsoW = S * 0.3;
    const torsoY = hipY - torsoH + S * 0.02;
    ctx.fillStyle = navy;
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.42, torsoY + torsoH);
    ctx.lineTo(torsoW * 0.42, torsoY + torsoH);
    ctx.lineTo(torsoW * 0.5, torsoY + S * 0.03);
    ctx.quadraticCurveTo(torsoW * 0.5, torsoY, torsoW * 0.35, torsoY);
    ctx.lineTo(-torsoW * 0.35, torsoY);
    ctx.quadraticCurveTo(-torsoW * 0.5, torsoY, -torsoW * 0.5, torsoY + S * 0.03);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = navyL;
    Utils.roundRect(ctx, -torsoW * 0.5 + S * 0.02, torsoY + S * 0.04, torsoW * 0.28, torsoH * 0.75, S * 0.03); ctx.fill();
    // arms outstretched (sleeves) with hands
    const armY = torsoY + S * 0.05;
    const flap = Math.sin(t * 5) * S * 0.012;
    const lH = armY - S * 0.04 + lean * S * 0.09 + flap;
    const rH = armY - S * 0.04 - lean * S * 0.09 - flap;
    ctx.strokeStyle = navy;
    ctx.lineCap = 'round';
    ctx.lineWidth = S * 0.08;
    ctx.beginPath(); ctx.moveTo(-torsoW * 0.42, armY + S * 0.01); ctx.lineTo(-S * 0.4, lH); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(torsoW * 0.42, armY + S * 0.01);  ctx.lineTo(S * 0.4, rH); ctx.stroke();
    ctx.fillStyle = '#f5c9a2';
    ctx.beginPath(); ctx.arc(-S * 0.42, lH, S * 0.042, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(S * 0.42, rH, S * 0.042, 0, Math.PI * 2); ctx.fill();
    // scarf: collar + two tails fluttering down the back
    const flutter = Math.sin(t * 8) * S * 0.03;
    const tail = (x0, dir, col) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(x0, torsoY + S * 0.03);
      ctx.quadraticCurveTo(x0 + dir * S * 0.07 + flutter, torsoY + S * 0.14, x0 + dir * S * 0.05 + flutter * 1.6, torsoY + S * 0.25);
      ctx.lineTo(x0 + dir * S * 0.12 + flutter * 1.6, torsoY + S * 0.23);
      ctx.quadraticCurveTo(x0 + dir * S * 0.09 + flutter, torsoY + S * 0.12, x0 + dir * S * 0.08, torsoY + S * 0.03);
      ctx.closePath();
      ctx.fill();
    };
    tail(-S * 0.09, 1, '#ff7a2f');
    tail(S * 0.0, 1, '#ff9a3c');
    // emblem on the scarf
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = S * 0.012;
    ctx.beginPath(); ctx.arc(-S * 0.03, torsoY + S * 0.13, S * 0.035, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(-S * 0.03, torsoY + S * 0.13, S * 0.014, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ff8a3a';
    Utils.roundRect(ctx, -S * 0.16, torsoY - S * 0.035, S * 0.32, S * 0.075, S * 0.037); ctx.fill();
    // head: round head seen from behind — neck, ears, then a mop of white hair with soft tufts
    const headR = S * 0.125;
    const headY = torsoY - S * 0.025 - headR;
    ctx.fillStyle = '#f5c9a2';
    Utils.roundRect(ctx, -S * 0.045, headY + headR * 0.55, S * 0.09, S * 0.09, S * 0.02); ctx.fill();   // neck
    ctx.beginPath(); ctx.arc(-headR * 0.98, headY + headR * 0.15, headR * 0.17, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(headR * 0.98, headY + headR * 0.15, headR * 0.17, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0, headY + headR * 0.2, headR * 0.9, 0, Math.PI * 2); ctx.fill();          // skull
    // hair mass (slightly darker base + bright top)
    ctx.fillStyle = '#dcd8f4';
    ctx.beginPath(); ctx.arc(0, headY, headR * 1.02, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f7f6ff';
    ctx.beginPath(); ctx.arc(0, headY - headR * 0.1, headR * 0.95, 0, Math.PI * 2); ctx.fill();
    // tufts around the crown
    ctx.beginPath();
    const tufts = [[-1.0, 0.05, -1.25, -0.5, -0.7, -0.6], [-0.7, -0.6, -0.6, -1.25, -0.15, -0.85], [-0.15, -0.85, 0.1, -1.3, 0.4, -0.85], [0.4, -0.85, 0.85, -1.05, 0.85, -0.5], [0.85, -0.5, 1.25, -0.35, 0.98, 0.1]];
    for (const tf of tufts) {
      ctx.moveTo(tf[0] * headR, headY + tf[1] * headR);
      ctx.lineTo(tf[2] * headR, headY + tf[3] * headR);
      ctx.lineTo(tf[4] * headR, headY + tf[5] * headR);
      ctx.closePath();
    }
    ctx.fill();
    // shading for volume
    ctx.fillStyle = 'rgba(150, 140, 200, 0.22)';
    ctx.beginPath(); ctx.arc(0, headY + headR * 0.2, headR * 0.8, 0.2, Math.PI - 0.2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.ellipse(-headR * 0.3, headY - headR * 0.4, headR * 0.3, headR * 0.18, -0.4, 0, Math.PI * 2); ctx.fill();

    ctx.restore();
  }

  // Soft shadow on the path (fades while flying)
  drawShadow(ctx, x, y, size) {
    const k = 1 - this.hover * 0.8;
    const w = size * (0.42 - this.hover * 0.12);
    const g = ctx.createRadialGradient(x, y, 0, x, y, w);
    g.addColorStop(0, `rgba(20, 10, 50, ${0.45 * k})`);
    g.addColorStop(1, 'rgba(20, 10, 50, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.32, 0, 0, Math.PI * 2); ctx.fill();
  }
}
