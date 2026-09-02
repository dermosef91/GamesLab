// ============================================================
// SKYGLIDE — PARTICLES
// Screen-space sparkles, bursts and floating text pops.
// ============================================================

class ParticleSystem {
  constructor() {
    this.parts = [];
    this.pops = [];
  }

  reset() {
    this.parts.length = 0;
    this.pops.length = 0;
  }

  // Generic particle
  emit(x, y, opts = {}) {
    if (this.parts.length > 160) this.parts.shift();
    this.parts.push({
      x, y,
      vx: opts.vx || 0,
      vy: opts.vy || 0,
      life: opts.life || 0.6,
      maxLife: opts.life || 0.6,
      size: opts.size || 3,
      color: opts.color || '#ffffff',
      gravity: opts.gravity || 0,
      drag: opts.drag || 0,
      shape: opts.shape || 'dot',
      spin: opts.spin || 0,
      rot: Math.random() * Math.PI * 2,
    });
  }

  // Trail sparkle behind the hoverboard (drifts down-screen with the world)
  sparkle(x, y, worldSpeedPx, color) {
    this.emit(x + Utils.rand(-6, 6), y + Utils.rand(-2, 4), {
      vx: Utils.rand(-30, 30),
      vy: worldSpeedPx * Utils.rand(0.5, 0.9) + Utils.rand(-10, 40),
      life: Utils.rand(0.35, 0.8),
      size: Utils.rand(1.5, 4),
      color,
      shape: Math.random() < 0.2 ? 'star' : 'dot',
      spin: Utils.rand(-4, 4),
    });
  }

  // Radial burst (collect, hit)
  burst(x, y, color, n = 10, speed = 140, opts = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * Utils.rand(0.4, 1);
      this.emit(x, y, {
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: Utils.rand(0.3, 0.7),
        size: Utils.rand(2, opts.size || 5),
        color: Array.isArray(color) ? Utils.randFrom(color) : color,
        gravity: opts.gravity || 160,
        drag: 2,
        shape: opts.shape || (Math.random() < 0.5 ? 'star' : 'dot'),
        spin: Utils.rand(-6, 6),
      });
    }
  }

  // Floating text ("+25", "x2 STREAK")
  pop(x, y, text, color = '#ffffff', size = 18) {
    if (this.pops.length > 12) this.pops.shift();
    this.pops.push({ x, y, text, color, size, life: 0.9, maxLife: 0.9, vy: -55 });
  }

  update(dt) {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life -= dt;
      if (p.life <= 0) { this.parts.splice(i, 1); continue; }
      p.vy += p.gravity * dt;
      if (p.drag) { p.vx -= p.vx * p.drag * dt; p.vy -= p.vy * p.drag * dt; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
    }
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const t = this.pops[i];
      t.life -= dt;
      if (t.life <= 0) { this.pops.splice(i, 1); continue; }
      t.y += t.vy * dt;
      t.vy *= (1 - 1.5 * dt);
    }
  }

  draw(ctx) {
    if (this.parts.length) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const p of this.parts) {
        const k = p.life / p.maxLife;
        ctx.globalAlpha = Math.min(1, k * 1.4);
        ctx.fillStyle = p.color;
        const s = p.size * (0.4 + 0.6 * k);
        if (p.shape === 'star') {
          Utils.starPath(ctx, p.x, p.y, s * 1.6, s * 0.7, p.rot);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, s, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
    if (this.pops.length) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const t of this.pops) {
        const k = t.life / t.maxLife;
        const scale = 1 + (1 - k) * 0.25;
        ctx.globalAlpha = Math.min(1, k * 2);
        ctx.font = `800 ${Math.round(t.size * scale)}px ${ParticleSystem.FONT}`;
        ctx.lineWidth = 4;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(20,10,50,0.75)';
        ctx.strokeText(t.text, t.x, t.y);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);
      }
      ctx.restore();
    }
  }
}

ParticleSystem.FONT = '-apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
