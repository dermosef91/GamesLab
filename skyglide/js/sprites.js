// ============================================================
// SKYGLIDE — SPRITES
// Everything is drawn with canvas paths and baked into offscreen
// canvases once per palette, so the hot render loop only calls
// drawImage. worldW = width in road half-widths, anchor = the
// fraction of the sprite that hangs BELOW the path surface.
// ============================================================

const Sprites = {
  bank: {},
  palette: null,

  get(name) { return this.bank[name]; },

  // Bake every sprite for a palette
  build(pal) {
    this.palette = pal;
    const defs = this.definitions();
    for (const name of Object.keys(defs)) {
      const d = defs[name];
      const c = Utils.makeCanvas(d.w, d.h);
      const ctx = c.getContext('2d');
      d.draw(ctx, d.w, d.h, pal);
      this.bank[name] = { canvas: c, worldW: d.worldW, anchor: d.anchor || 0, hover: d.hover || 0 };
    }
  },

  // ─── Helpers ──────────────────────────────────────────────
  glow(ctx, x, y, r, color, alpha = 0.55) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, Utils.rgba(color, alpha));
    g.addColorStop(0.5, Utils.rgba(color, alpha * 0.35));
    g.addColorStop(1, Utils.rgba(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  },

  canopy(ctx, cx, cy, r, color, seed = 1) {
    // A fluffy tree top: several overlapping discs + highlight
    const blobs = [[0, 0, 1], [-0.55, 0.15, 0.75], [0.55, 0.18, 0.75], [-0.25, -0.5, 0.7], [0.3, -0.48, 0.68]];
    ctx.fillStyle = Utils.shade(color, 0.72);
    for (const b of blobs) { ctx.beginPath(); ctx.arc(cx + b[0] * r + r * 0.06, cy + b[1] * r + r * 0.12, b[2] * r, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = color;
    for (const b of blobs) { ctx.beginPath(); ctx.arc(cx + b[0] * r, cy + b[1] * r, b[2] * r, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = Utils.shade(color, 1.28);
    for (const b of blobs) { ctx.beginPath(); ctx.arc(cx + b[0] * r - r * 0.18, cy + b[1] * r - r * 0.22, b[2] * r * 0.55, 0, Math.PI * 2); ctx.fill(); }
    // sparkle dots
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 5; i++) {
      const a = Utils.hash(seed, i) * Math.PI * 2, d = Utils.hash(seed + 7, i) * r * 0.9;
      ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.7, r * 0.06, 0, Math.PI * 2); ctx.fill();
    }
  },

  trunk(ctx, x, yTop, yBot, w) {
    ctx.fillStyle = '#5a3f33';
    ctx.beginPath();
    ctx.moveTo(x - w * 0.35, yTop);
    ctx.lineTo(x + w * 0.35, yTop);
    ctx.lineTo(x + w * 0.5, yBot);
    ctx.lineTo(x - w * 0.5, yBot);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x - w * 0.3, yTop, w * 0.18, yBot - yTop);
  },

  // Floating rock body with a grassy top surface
  rock(ctx, cx, topY, w, h, pal, seed, waterfallX = null) {
    const grad = ctx.createLinearGradient(0, topY, 0, topY + h);
    grad.addColorStop(0, pal.rockLight);
    grad.addColorStop(0.45, Utils.mixHex(pal.rockLight, pal.rockDark, 0.5));
    grad.addColorStop(1, pal.rockDark);
    ctx.fillStyle = grad;
    ctx.beginPath();
    const n = 9;
    // jagged underside polygon
    ctx.moveTo(cx - w / 2, topY + h * 0.06);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const px = cx - w / 2 + t * w;
      const bulge = Math.sin(t * Math.PI);
      const jag = (Utils.hash(seed, i) - 0.5) * h * 0.18;
      ctx.lineTo(px, topY + h * 0.08 + bulge * h * 0.92 + jag);
    }
    ctx.lineTo(cx + w / 2, topY + h * 0.06);
    ctx.closePath();
    ctx.fill();
    // rock cracks / facets
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = Math.max(1, w * 0.012);
    for (let i = 0; i < 4; i++) {
      const sx = cx - w * 0.35 + Utils.hash(seed + 3, i) * w * 0.7;
      const sy = topY + h * (0.25 + Utils.hash(seed + 5, i) * 0.4);
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + w * 0.08, sy + h * 0.18); ctx.lineTo(sx + w * 0.02, sy + h * 0.3); ctx.stroke();
    }
    // grassy top (ellipse)
    ctx.fillStyle = pal.grassDark;
    ctx.beginPath(); ctx.ellipse(cx, topY + h * 0.07, w * 0.5, h * 0.09, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = pal.grass;
    ctx.beginPath(); ctx.ellipse(cx, topY + h * 0.05, w * 0.48, h * 0.075, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = Utils.shade(pal.grass, 1.25);
    ctx.beginPath(); ctx.ellipse(cx - w * 0.1, topY + h * 0.035, w * 0.3, h * 0.035, 0, 0, Math.PI * 2); ctx.fill();
    // waterfall
    if (waterfallX !== null) {
      const wx = cx + waterfallX * w * 0.5;
      const wg = ctx.createLinearGradient(0, topY + h * 0.08, 0, topY + h * 1.1);
      wg.addColorStop(0, Utils.rgba(pal.water, 0.95));
      wg.addColorStop(0.6, Utils.rgba(pal.water, 0.6));
      wg.addColorStop(1, Utils.rgba(pal.water, 0));
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.moveTo(wx - w * 0.045, topY + h * 0.08);
      ctx.lineTo(wx + w * 0.045, topY + h * 0.08);
      ctx.lineTo(wx + w * 0.08, topY + h * 1.1);
      ctx.lineTo(wx - w * 0.08, topY + h * 1.1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillRect(wx - w * 0.012, topY + h * 0.1, w * 0.02, h * 0.7);
      // splash mist
      this.glow(ctx, wx, topY + h * 0.95, w * 0.12, pal.water, 0.5);
    }
  },

  // ─── Sprite definitions ───────────────────────────────────
  definitions() {
    const S = this;
    return {
      bush: {
        w: 96, h: 72, worldW: 0.4, anchor: 0.06,
        draw(ctx, w, h, pal) {
          S.canopy(ctx, w * 0.5, h * 0.55, w * 0.3, pal.grass, 11);
          ctx.fillStyle = pal.treeA;
          for (let i = 0; i < 4; i++) {
            ctx.beginPath(); ctx.arc(w * (0.25 + i * 0.17), h * (0.42 + (i % 2) * 0.22), w * 0.035, 0, Math.PI * 2); ctx.fill();
          }
        },
      },
      treePink: {
        w: 128, h: 168, worldW: 0.72, anchor: 0.05,
        draw(ctx, w, h, pal) {
          S.trunk(ctx, w * 0.5, h * 0.55, h * 0.96, w * 0.14);
          S.canopy(ctx, w * 0.5, h * 0.38, w * 0.3, pal.treeA, 21);
        },
      },
      treeRose: {
        w: 128, h: 150, worldW: 0.66, anchor: 0.05,
        draw(ctx, w, h, pal) {
          S.trunk(ctx, w * 0.5, h * 0.6, h * 0.96, w * 0.12);
          S.canopy(ctx, w * 0.5, h * 0.42, w * 0.28, pal.treeB, 31);
        },
      },
      treeGreen: {
        w: 128, h: 176, worldW: 0.68, anchor: 0.05,
        draw(ctx, w, h, pal) {
          S.trunk(ctx, w * 0.5, h * 0.5, h * 0.96, w * 0.13);
          // layered conifer-ish canopy
          for (let i = 0; i < 3; i++) {
            S.canopy(ctx, w * 0.5, h * (0.5 - i * 0.14), w * (0.3 - i * 0.06), pal.treeC, 41 + i);
          }
        },
      },
      lamp: {
        w: 64, h: 200, worldW: 0.28, anchor: 0.03,
        draw(ctx, w, h, pal) {
          S.glow(ctx, w * 0.5, h * 0.18, w * 0.5, pal.lamp, 0.7);
          ctx.fillStyle = Utils.shade(pal.rockDark, 0.9);
          Utils.roundRect(ctx, w * 0.42, h * 0.28, w * 0.16, h * 0.7, w * 0.05); ctx.fill();
          ctx.fillStyle = pal.rockLight;
          Utils.roundRect(ctx, w * 0.3, h * 0.9, w * 0.4, h * 0.08, w * 0.05); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.15)';
          ctx.fillRect(w * 0.44, h * 0.3, w * 0.05, h * 0.6);
          // crystal
          ctx.fillStyle = pal.lamp;
          ctx.beginPath();
          ctx.moveTo(w * 0.5, h * 0.03); ctx.lineTo(w * 0.72, h * 0.18); ctx.lineTo(w * 0.5, h * 0.32); ctx.lineTo(w * 0.28, h * 0.18); ctx.closePath(); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.75)';
          ctx.beginPath();
          ctx.moveTo(w * 0.5, h * 0.05); ctx.lineTo(w * 0.62, h * 0.16); ctx.lineTo(w * 0.5, h * 0.2); ctx.closePath(); ctx.fill();
        },
      },
      lantern: {
        w: 72, h: 150, worldW: 0.3, anchor: 0.04,
        draw(ctx, w, h, pal) {
          S.glow(ctx, w * 0.5, h * 0.4, w * 0.62, pal.lantern, 0.6);
          ctx.fillStyle = Utils.shade(pal.rockDark, 0.9);
          ctx.fillRect(w * 0.42, h * 0.55, w * 0.16, h * 0.41);
          ctx.fillRect(w * 0.28, h * 0.9, w * 0.44, h * 0.08);
          // lamp box
          ctx.fillStyle = Utils.shade(pal.rockDark, 1.1);
          Utils.roundRect(ctx, w * 0.24, h * 0.25, w * 0.52, h * 0.32, w * 0.06); ctx.fill();
          ctx.fillStyle = pal.lantern;
          Utils.roundRect(ctx, w * 0.32, h * 0.3, w * 0.36, h * 0.22, w * 0.04); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.7)';
          ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.41, w * 0.09, h * 0.06, 0, 0, Math.PI * 2); ctx.fill();
          // roof
          ctx.fillStyle = Utils.shade(pal.rockDark, 1.3);
          ctx.beginPath(); ctx.moveTo(w * 0.5, h * 0.1); ctx.lineTo(w * 0.85, h * 0.27); ctx.lineTo(w * 0.15, h * 0.27); ctx.closePath(); ctx.fill();
        },
      },
      islandA: {
        w: 256, h: 232, worldW: 2.4, anchor: 0.62,
        draw(ctx, w, h, pal) {
          S.rock(ctx, w * 0.5, h * 0.3, w * 0.96, h * 0.68, pal, 3, 0.55);
          S.trunk(ctx, w * 0.32, h * 0.16, h * 0.33, w * 0.05);
          S.canopy(ctx, w * 0.32, h * 0.12, w * 0.11, pal.treeA, 51);
          S.trunk(ctx, w * 0.58, h * 0.2, h * 0.33, w * 0.045);
          S.canopy(ctx, w * 0.58, h * 0.17, w * 0.09, pal.treeC, 52);
          S.glow(ctx, w * 0.8, h * 0.3, w * 0.06, pal.lamp, 0.8);
        },
      },
      islandB: {
        w: 256, h: 220, worldW: 2.2, anchor: 0.6,
        draw(ctx, w, h, pal) {
          S.rock(ctx, w * 0.5, h * 0.3, w * 0.96, h * 0.68, pal, 8, null);
          S.trunk(ctx, w * 0.45, h * 0.12, h * 0.33, w * 0.05);
          S.canopy(ctx, w * 0.45, h * 0.1, w * 0.12, pal.treeB, 61);
          S.canopy(ctx, w * 0.7, h * 0.27, w * 0.07, pal.grass, 62);
          // crystals
          for (let i = 0; i < 3; i++) {
            const cx = w * (0.2 + i * 0.09), cy = h * 0.3;
            S.glow(ctx, cx, cy - h * 0.03, w * 0.05, pal.lamp, 0.7);
            ctx.fillStyle = pal.lamp;
            ctx.beginPath(); ctx.moveTo(cx, cy - h * (0.07 + i * 0.015)); ctx.lineTo(cx + w * 0.02, cy); ctx.lineTo(cx - w * 0.02, cy); ctx.closePath(); ctx.fill();
          }
        },
      },
      islandSmall: {
        w: 128, h: 128, worldW: 1.15, anchor: 0.6,
        draw(ctx, w, h, pal) {
          S.rock(ctx, w * 0.5, h * 0.32, w * 0.92, h * 0.64, pal, 13, null);
          S.canopy(ctx, w * 0.5, h * 0.25, w * 0.16, pal.treeA, 71);
        },
      },
      boulder: {
        w: 128, h: 112, worldW: 0.62, anchor: 0.08,
        draw(ctx, w, h, pal) {
          ctx.fillStyle = 'rgba(0,0,0,0.25)';
          ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.92, w * 0.46, h * 0.08, 0, 0, Math.PI * 2); ctx.fill();
          const g = ctx.createLinearGradient(0, h * 0.1, 0, h * 0.95);
          g.addColorStop(0, '#8d86ad'); g.addColorStop(0.6, '#5f5880'); g.addColorStop(1, '#3a3456');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(w * 0.12, h * 0.85);
          ctx.lineTo(w * 0.08, h * 0.5);
          ctx.lineTo(w * 0.25, h * 0.18);
          ctx.lineTo(w * 0.55, h * 0.08);
          ctx.lineTo(w * 0.85, h * 0.25);
          ctx.lineTo(w * 0.94, h * 0.6);
          ctx.lineTo(w * 0.82, h * 0.9);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          ctx.beginPath(); ctx.moveTo(w * 0.27, h * 0.22); ctx.lineTo(w * 0.55, h * 0.12); ctx.lineTo(w * 0.5, h * 0.35); ctx.lineTo(w * 0.3, h * 0.4); ctx.closePath(); ctx.fill();
          ctx.fillStyle = pal.grass;
          ctx.beginPath(); ctx.ellipse(w * 0.62, h * 0.2, w * 0.16, h * 0.07, -0.3, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(w * 0.6, h * 0.45); ctx.lineTo(w * 0.7, h * 0.62); ctx.lineTo(w * 0.64, h * 0.8); ctx.stroke();
        },
      },
      crystal: {
        w: 112, h: 136, worldW: 0.52, anchor: 0.07,
        draw(ctx, w, h) {
          S.glow(ctx, w * 0.5, h * 0.55, w * 0.55, '#d58cff', 0.5);
          ctx.fillStyle = 'rgba(0,0,0,0.25)';
          ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.93, w * 0.4, h * 0.06, 0, 0, Math.PI * 2); ctx.fill();
          const shards = [[0.5, 0.06, 0.2, '#c77dff'], [0.24, 0.32, 0.14, '#ff5ee6'], [0.76, 0.28, 0.15, '#8f5cff']];
          for (const s of shards) {
            const cx = w * s[0], top = h * s[1], hw = w * s[2];
            ctx.fillStyle = s[3];
            ctx.beginPath(); ctx.moveTo(cx, top); ctx.lineTo(cx + hw, h * 0.6); ctx.lineTo(cx + hw * 0.6, h * 0.92); ctx.lineTo(cx - hw * 0.6, h * 0.92); ctx.lineTo(cx - hw, h * 0.6); ctx.closePath(); ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.55)';
            ctx.beginPath(); ctx.moveTo(cx, top); ctx.lineTo(cx - hw, h * 0.6); ctx.lineTo(cx - hw * 0.25, h * 0.6); ctx.closePath(); ctx.fill();
            ctx.fillStyle = 'rgba(0,0,0,0.2)';
            ctx.beginPath(); ctx.moveTo(cx + hw, h * 0.6); ctx.lineTo(cx + hw * 0.6, h * 0.92); ctx.lineTo(cx + hw * 0.1, h * 0.92); ctx.lineTo(cx + hw * 0.3, h * 0.6); ctx.closePath(); ctx.fill();
          }
        },
      },
      rubble: {
        w: 64, h: 56, worldW: 0.22, anchor: 0.5,
        draw(ctx, w, h, pal) {
          ctx.fillStyle = pal.rockLight;
          ctx.beginPath(); ctx.moveTo(w * 0.15, h * 0.6); ctx.lineTo(w * 0.3, h * 0.15); ctx.lineTo(w * 0.75, h * 0.2); ctx.lineTo(w * 0.9, h * 0.6); ctx.lineTo(w * 0.55, h * 0.9); ctx.closePath(); ctx.fill();
          ctx.fillStyle = pal.rockDark;
          ctx.beginPath(); ctx.moveTo(w * 0.9, h * 0.6); ctx.lineTo(w * 0.55, h * 0.9); ctx.lineTo(w * 0.15, h * 0.6); ctx.lineTo(w * 0.5, h * 0.55); ctx.closePath(); ctx.fill();
        },
      },
      star: {
        w: 112, h: 112, worldW: 0.48, hover: 0.5,
        draw(ctx, w, h) {
          S.glow(ctx, w * 0.5, h * 0.5, w * 0.5, '#ffe066', 0.75);
          Utils.starPath(ctx, w * 0.5, h * 0.52, w * 0.3, w * 0.14);
          ctx.fillStyle = '#ffd93d';
          ctx.fill();
          ctx.lineWidth = w * 0.03; ctx.lineJoin = 'round';
          ctx.strokeStyle = '#ffb703'; ctx.stroke();
          Utils.starPath(ctx, w * 0.5, h * 0.52, w * 0.16, w * 0.07);
          ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.fill();
        },
      },
      gem: {
        w: 96, h: 112, worldW: 0.38, hover: 0.5,
        draw(ctx, w, h) {
          S.glow(ctx, w * 0.5, h * 0.5, w * 0.5, '#ff7bf0', 0.6);
          const top = h * 0.18, mid = h * 0.42, bot = h * 0.88;
          ctx.fillStyle = '#ff5ee6';
          ctx.beginPath(); ctx.moveTo(w * 0.28, top); ctx.lineTo(w * 0.72, top); ctx.lineTo(w * 0.92, mid); ctx.lineTo(w * 0.5, bot); ctx.lineTo(w * 0.08, mid); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#c92bd9';
          ctx.beginPath(); ctx.moveTo(w * 0.08, mid); ctx.lineTo(w * 0.92, mid); ctx.lineTo(w * 0.5, bot); ctx.closePath(); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.7)';
          ctx.beginPath(); ctx.moveTo(w * 0.28, top); ctx.lineTo(w * 0.5, mid); ctx.lineTo(w * 0.08, mid); ctx.closePath(); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          ctx.beginPath(); ctx.moveTo(w * 0.28, top); ctx.lineTo(w * 0.72, top); ctx.lineTo(w * 0.5, mid); ctx.closePath(); ctx.fill();
        },
      },
      pickupWings: {
        w: 112, h: 112, worldW: 0.52, hover: 0.5,
        draw(ctx, w, h) {
          S.glow(ctx, w * 0.5, h * 0.5, w * 0.5, '#9ad7ff', 0.7);
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, w * 0.3, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = w * 0.03;
          ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, w * 0.3, 0, Math.PI * 2); ctx.stroke();
          // wing pair
          ctx.fillStyle = '#ffffff';
          for (const s of [-1, 1]) {
            ctx.beginPath();
            ctx.moveTo(w * 0.5, h * 0.55);
            ctx.quadraticCurveTo(w * (0.5 + s * 0.12), h * 0.3, w * (0.5 + s * 0.3), h * 0.33);
            ctx.quadraticCurveTo(w * (0.5 + s * 0.2), h * 0.45, w * (0.5 + s * 0.24), h * 0.5);
            ctx.quadraticCurveTo(w * (0.5 + s * 0.16), h * 0.55, w * (0.5 + s * 0.18), h * 0.62);
            ctx.quadraticCurveTo(w * (0.5 + s * 0.08), h * 0.66, w * 0.5, h * 0.7);
            ctx.closePath(); ctx.fill();
          }
        },
      },
      pickupMagnet: {
        w: 112, h: 112, worldW: 0.52, hover: 0.5,
        draw(ctx, w, h) {
          S.glow(ctx, w * 0.5, h * 0.5, w * 0.5, '#ff9ab4', 0.7);
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, w * 0.3, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = w * 0.03;
          ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, w * 0.3, 0, Math.PI * 2); ctx.stroke();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = w * 0.09; ctx.lineCap = 'butt';
          ctx.beginPath(); ctx.arc(w * 0.5, h * 0.52, w * 0.13, Math.PI, Math.PI * 2, true); ctx.stroke();
          ctx.strokeStyle = '#ff4d6d';
          ctx.beginPath(); ctx.moveTo(w * 0.37, h * 0.52); ctx.lineTo(w * 0.37, h * 0.4); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(w * 0.63, h * 0.52); ctx.lineTo(w * 0.63, h * 0.4); ctx.stroke();
        },
      },
    };
  },
};
