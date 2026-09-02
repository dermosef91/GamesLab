// ============================================================
// SKYGLIDE — BACKGROUND
// Sky, sun, distant floating islands and cloud sea. Each layer is
// pre-rendered to an offscreen canvas (twice the screen width so it
// tiles) and scrolled horizontally as the path curves.
// ============================================================

class Background {
  constructor() {
    this.W = 0;
    this.H = 0;
    this.pal = null;
    this.sky = null;
    this.far = null;
    this.mid = null;
    this.clouds = null;
    this.seed = 1;
  }

  build(W, H, pal, seed = 1) {
    this.W = W; this.H = H; this.pal = pal; this.seed = seed;
    // Virtual width: keeps scenery the same size on wide/landscape screens
    this.V = Math.min(W, H * CONFIG.VIEW_ASPECT);
    const horizon = H * CONFIG.HORIZON;
    this.horizon = horizon;
    this.sky = this._bakeSky(W, H, pal, horizon);
    this.far = this._bakeIslands(W * 2, H, pal, horizon, 'far', seed);
    this.mid = this._bakeIslands(W * 2, H, pal, horizon, 'mid', seed + 100);
    this.clouds = this._bakeClouds(W * 2, H, pal, horizon, seed + 200);
  }

  // ─── Sky: gradient + sun + optional stars ─────────────────
  _bakeSky(W, H, pal, horizon) {
    const c = Utils.makeCanvas(W, H);
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, pal.skyTop);
    g.addColorStop(CONFIG.HORIZON * 0.55, pal.skyMid);
    g.addColorStop(CONFIG.HORIZON, pal.skyHorizon);
    g.addColorStop(CONFIG.HORIZON + 0.08, pal.haze);
    g.addColorStop(1, pal.cloudShade);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    if (pal.stars) {
      for (let i = 0; i < 90; i++) {
        const x = Utils.hash(i, 3) * W, y = Utils.hash(i, 9) * horizon * 0.9;
        const r = 0.6 + Utils.hash(i, 5) * 1.4;
        ctx.fillStyle = `rgba(255,255,255,${0.35 + Utils.hash(i, 7) * 0.6})`;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Sun / moon with a big soft glow
    const sx = pal.sunX * W, sy = pal.sunY * H;
    const glowR = Math.max(W, H) * 0.55;
    const gg = ctx.createRadialGradient(sx, sy, 0, sx, sy, glowR);
    gg.addColorStop(0, Utils.rgba(pal.sunGlow, 0.85));
    gg.addColorStop(0.25, Utils.rgba(pal.sunGlow, 0.35));
    gg.addColorStop(1, Utils.rgba(pal.sunGlow, 0));
    ctx.fillStyle = gg;
    ctx.fillRect(0, 0, W, H);
    const sunR = this.V * 0.12;
    const dg = ctx.createRadialGradient(sx, sy, 0, sx, sy, sunR);
    dg.addColorStop(0, pal.sun);
    dg.addColorStop(0.35, pal.sun);
    dg.addColorStop(1, Utils.rgba(pal.sun, 0));
    ctx.fillStyle = dg;
    ctx.beginPath(); ctx.arc(sx, sy, sunR, 0, Math.PI * 2); ctx.fill();

    // Light rays fanning down from the sun
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * 0.35 + i * 0.13 + Utils.hash(i, 21) * 0.05;
      const len = H * 1.1;
      const rg = ctx.createLinearGradient(sx, sy, sx + Math.cos(a) * len, sy + Math.sin(a) * len);
      rg.addColorStop(0, Utils.rgba(pal.sun, 0.14));
      rg.addColorStop(1, Utils.rgba(pal.sun, 0));
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(a - 0.03) * len, sy + Math.sin(a - 0.03) * len);
      ctx.lineTo(sx + Math.cos(a + 0.03) * len, sy + Math.sin(a + 0.03) * len);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Horizon haze band (brightest right at the horizon)
    const hg = ctx.createLinearGradient(0, horizon - H * 0.12, 0, horizon + H * 0.1);
    hg.addColorStop(0, Utils.rgba(pal.haze, 0));
    hg.addColorStop(0.6, Utils.rgba(pal.haze, 0.55));
    hg.addColorStop(1, Utils.rgba(pal.haze, 0));
    ctx.fillStyle = hg;
    ctx.fillRect(0, horizon - H * 0.12, W, H * 0.22);
    return c;
  }

  // ─── Floating islands layer ───────────────────────────────
  _bakeIslands(W, H, pal, horizon, depth, seed) {
    const c = Utils.makeCanvas(W, H);
    const ctx = c.getContext('2d');
    const far = depth === 'far';
    const hazeT = far ? 0.72 : 0.48;              // how much the islands melt into the haze
    const rockL = Utils.mixHex(pal.rockLight, pal.haze, hazeT);
    const rockD = Utils.mixHex(pal.rockDark, pal.haze, hazeT * 0.85);
    const grass = Utils.mixHex(pal.grass, pal.haze, hazeT);
    const grassL = Utils.mixHex(Utils.shade(pal.grass, 1.25), pal.haze, hazeT);
    const treeA = Utils.mixHex(pal.treeA, pal.haze, hazeT);
    const treeB = Utils.mixHex(pal.treeB, pal.haze, hazeT);
    const treeC = Utils.mixHex(pal.treeC, pal.haze, hazeT);
    const water = Utils.mixHex(pal.water, '#ffffff', 0.35);
    const V = this.V;
    const count = Math.round((far ? 9 : 6) * (W / 2) / V);
    const baseScale = far ? 0.055 : 0.1;

    const islands = [];
    for (let i = 0; i < count; i++) {
      const x = ((i + Utils.hash(seed, i) * 0.7) / count) * W;
      const w = V * baseScale * (0.6 + Utils.hash(seed + 1, i) * 0.9);
      const h = w * (1.1 + Utils.hash(seed + 2, i) * 0.9);
      const y = far
        ? horizon - H * (0.01 + Utils.hash(seed + 3, i) * 0.09)
        : horizon - H * (-0.03 + Utils.hash(seed + 3, i) * 0.1);
      islands.push({ x, y, w, h, i });
    }

    // Distant spire with a beam of light (only on the far layer)
    if (far) {
      const sx = W * 0.62, top = horizon - H * 0.3;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const bg = ctx.createLinearGradient(0, 0, 0, top + H * 0.1);
      bg.addColorStop(0, Utils.rgba(pal.sun, 0));
      bg.addColorStop(0.5, Utils.rgba(pal.sun, 0.25));
      bg.addColorStop(1, Utils.rgba(pal.sun, 0.5));
      ctx.fillStyle = bg;
      ctx.fillRect(sx - V * 0.006, 0, V * 0.012, top + H * 0.1);
      ctx.restore();
      const sg = ctx.createLinearGradient(0, top, 0, horizon);
      sg.addColorStop(0, Utils.mixHex(pal.rockLight, pal.haze, 0.55));
      sg.addColorStop(1, Utils.mixHex(pal.rockDark, pal.haze, 0.6));
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(sx, top);
      ctx.lineTo(sx + V * 0.024, horizon - H * 0.05);
      ctx.lineTo(sx + V * 0.048, horizon + H * 0.02);
      ctx.lineTo(sx - V * 0.048, horizon + H * 0.02);
      ctx.lineTo(sx - V * 0.024, horizon - H * 0.05);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = Utils.rgba(pal.sun, 0.9);
      ctx.beginPath(); ctx.arc(sx, top, V * 0.01, 0, Math.PI * 2); ctx.fill();
    }

    const drawIsland = (isl, ox) => {
      const { x, y, w, h, i } = isl;
      const cx = x + ox;
      if (cx + w * 2 < 0 || cx - w * 2 > W) return;
      // Rock body: jagged inverted cone
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, rockL);
      g.addColorStop(0.5, Utils.mixHex(rockL, rockD, 0.5));
      g.addColorStop(1, rockD);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx - w, y);
      const n = 8;
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        const px = cx - w + t * 2 * w;
        const taper = Math.pow(Math.sin(t * Math.PI), 0.7);
        const jag = (Utils.hash(seed + 9, i * 10 + k) - 0.5) * h * 0.3;
        ctx.lineTo(px, y + taper * h + jag * taper);
      }
      ctx.lineTo(cx + w, y);
      ctx.closePath();
      ctx.fill();
      // Lit rim on the top edge + darker underside cracks
      ctx.strokeStyle = Utils.rgba('#ffffff', 0.18);
      ctx.lineWidth = Math.max(1, w * 0.04);
      ctx.beginPath(); ctx.moveTo(cx - w * 0.9, y + h * 0.05); ctx.lineTo(cx + w * 0.9, y + h * 0.05); ctx.stroke();
      // Grass top (two tones)
      ctx.fillStyle = grass;
      ctx.beginPath(); ctx.ellipse(cx, y, w, h * 0.08, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = grassL;
      ctx.beginPath(); ctx.ellipse(cx - w * 0.15, y - h * 0.015, w * 0.6, h * 0.04, 0, 0, Math.PI * 2); ctx.fill();
      // Trees
      const trees = 3 + Math.floor(Utils.hash(seed + 4, i) * 4);
      for (let t = 0; t < trees; t++) {
        const tx = cx - w * 0.75 + Utils.hash(seed + 5, i * 10 + t) * w * 1.5;
        const r = w * (0.09 + Utils.hash(seed + 6, i * 10 + t) * 0.1);
        ctx.fillStyle = Utils.mixHex('#5a3f33', pal.haze, hazeT);
        ctx.fillRect(tx - r * 0.12, y - r * 1.6, r * 0.24, r * 1.6);
        const pick = Utils.hash(seed + 7, t + i);
        ctx.fillStyle = pick < 0.4 ? treeA : pick < 0.6 ? treeB : treeC;
        ctx.beginPath(); ctx.arc(tx, y - r * 1.7, r, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(tx - r * 0.5, y - r * 1.3, r * 0.7, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(tx + r * 0.5, y - r * 1.35, r * 0.7, 0, Math.PI * 2); ctx.fill();
      }
      // Waterfall with a bright core
      if (Utils.hash(seed + 8, i) < 0.6) {
        const wx = cx + (Utils.hash(seed + 10, i) - 0.5) * w * 1.1;
        const wg = ctx.createLinearGradient(0, y, 0, y + h * 1.8);
        wg.addColorStop(0, Utils.rgba(water, 0.95));
        wg.addColorStop(0.45, Utils.rgba(water, 0.6));
        wg.addColorStop(1, Utils.rgba(water, 0));
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.moveTo(wx - w * 0.06, y);
        ctx.lineTo(wx + w * 0.06, y);
        ctx.lineTo(wx + w * 0.1, y + h * 1.8);
        ctx.lineTo(wx - w * 0.1, y + h * 1.8);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.fillRect(wx - w * 0.015, y, w * 0.03, h * 1.2);
      }
    };

    for (const isl of islands) { drawIsland(isl, 0); drawIsland(isl, -W); drawIsland(isl, W); }
    return c;
  }

  // ─── Cloud sea under the path ─────────────────────────────
  _bakeClouds(W, H, pal, horizon, seed) {
    const c = Utils.makeCanvas(W, H);
    const ctx = c.getContext('2d');
    const puff = (x, y, r, color, a) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, Utils.rgba(color, a));
      g.addColorStop(0.5, Utils.rgba(color, a * 0.8));
      g.addColorStop(1, Utils.rgba(color, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    };
    const cloudTop = Utils.mixHex(pal.cloud, '#ffffff', 0.35);
    const V = this.V;
    const count = Math.round(60 * (W / 2) / V);
    // Dense band right at the horizon, thinning out below; each cloud is a cluster of puffs
    for (let i = 0; i < count; i++) {
      const t = Utils.hash(seed, i);
      const x = Utils.hash(seed + 1, i) * W;
      const y = horizon + H * (0.005 + t * t * 0.6);
      const r = V * (0.036 + Utils.hash(seed + 2, i) * 0.07) * (0.7 + t * 1.2);
      const draw = (ox) => {
        puff(x + ox, y + r * 0.35, r * 1.3, pal.cloudShade, 0.4);
        puff(x + ox - r * 0.7, y + r * 0.1, r * 0.8, pal.cloud, 0.8);
        puff(x + ox + r * 0.7, y + r * 0.15, r * 0.85, pal.cloud, 0.8);
        puff(x + ox, y - r * 0.15, r, cloudTop, 0.85);
      };
      draw(0);
      if (x < r * 2) draw(W);
      if (x > W - r * 2) draw(-W);
    }
    return c;
  }

  // ─── Draw ─────────────────────────────────────────────────
  // offsets: { far, mid, near } in 0..1 (fraction of the tile width)
  draw(ctx, offsets, time, alpha = 1) {
    if (!this.sky) return;
    const W = this.W, H = this.H;
    ctx.save();
    if (alpha < 1) ctx.globalAlpha = alpha;
    ctx.drawImage(this.sky, 0, 0);
    this._tile(ctx, this.far, offsets.far, 0);
    this._tile(ctx, this.mid, offsets.mid, 0);
    // Cloud sea drifts toward the camera very slowly
    const drift = (time * 6) % (H * 0.08);
    this._tile(ctx, this.clouds, offsets.near, drift);
    ctx.restore();
  }

  // Blit only the visible window of a tiling layer (wrapping at the seam)
  _tile(ctx, layer, offset, dy) {
    const tw = layer.width, th = layer.height, W = this.W;
    const sx = ((offset % 1) + 1) % 1 * tw;
    const first = Math.min(W, tw - sx);
    ctx.drawImage(layer, sx, 0, first, th, 0, dy, first, th);
    if (first < W) ctx.drawImage(layer, 0, 0, W - first, th, first, dy, W - first, th);
  }
}
