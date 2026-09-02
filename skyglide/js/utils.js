// ============================================================
// SKYGLIDE — UTILS
// Math helpers, easing, colour blending, seeded random.
// ============================================================

const Utils = {
  rand(min, max) { return min + Math.random() * (max - min); },
  randInt(min, max) { return Math.floor(min + Math.random() * (max - min + 1)); },
  randFrom(arr) { return arr[Math.floor(Math.random() * arr.length)]; },
  chance(p) { return Math.random() < p; },
  clamp(v, min, max) { return v < min ? min : (v > max ? max : v); },
  lerp(a, b, t) { return a + (b - a) * t; },
  sign(v) { return v < 0 ? -1 : 1; },

  // Weighted pick: [{ v, w }, ...]
  weighted(items) {
    let total = 0;
    for (const it of items) total += it.w;
    let r = Math.random() * total;
    for (const it of items) {
      r -= it.w;
      if (r <= 0) return it.v;
    }
    return items[items.length - 1].v;
  },

  // Easing (t in 0..1)
  easeIn(a, b, t)    { return a + (b - a) * t * t; },
  easeOut(a, b, t)   { return a + (b - a) * (1 - (1 - t) * (1 - t)); },
  easeInOut(a, b, t) { return a + (b - a) * ((-Math.cos(t * Math.PI) / 2) + 0.5); },

  // Exponential fog: 0 = clear, 1 = fully hazed
  fog(distance, density) { return 1 - 1 / Math.exp(distance * distance * density); },

  // Deterministic pseudo-random in [0, 1) from integer inputs
  hash(a, b = 0) {
    let h = (a * 374761393 + b * 668265263) | 0;
    h = (h ^ (h >>> 13)) * 1274126177;
    h = h ^ (h >>> 16);
    return ((h >>> 0) % 100000) / 100000;
  },

  // ─── Colours ─────────────────────────────────────────────
  hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  },
  rgbToHex(r, g, b) {
    return '#' + ((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1);
  },
  // Blend two hex colours (t=0 → a, t=1 → b)
  mixHex(a, b, t) {
    const A = Utils.hexToRgb(a), B = Utils.hexToRgb(b);
    return Utils.rgbToHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
  },
  rgba(hex, alpha) {
    const c = Utils.hexToRgb(hex);
    return `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
  },
  // Lighten/darken a hex colour by a factor (1.2 = 20% lighter)
  shade(hex, f) {
    const c = Utils.hexToRgb(hex);
    return Utils.rgbToHex(Utils.clamp(c[0] * f, 0, 255), Utils.clamp(c[1] * f, 0, 255), Utils.clamp(c[2] * f, 0, 255));
  },

  // Blend every colour key of two palettes
  mixPalette(a, b, t) {
    if (t <= 0) return a;
    if (t >= 1) return b;
    const out = {};
    for (const k of Object.keys(a)) {
      const va = a[k], vb = b[k];
      if (typeof va === 'string' && va[0] === '#' && typeof vb === 'string') out[k] = Utils.mixHex(va, vb, t);
      else if (typeof va === 'number' && typeof vb === 'number') out[k] = va + (vb - va) * t;
      else out[k] = t < 0.5 ? va : vb;
    }
    return out;
  },

  // ─── Formatting ─────────────────────────────────────────
  formatNumber(n) { return Math.floor(n).toLocaleString('en-US'); },
  formatDistance(m) { return `${Math.floor(m).toLocaleString('en-US')} m`; },

  // Canvas helpers
  roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  },

  // Five-point star path centred at (cx, cy)
  starPath(ctx, cx, cy, outer, inner, rotation = -Math.PI / 2) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = (i % 2 === 0) ? outer : inner;
      const a = rotation + i * Math.PI / 5;
      const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  },

  polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.lineTo(x4, y4);
    ctx.closePath();
    ctx.fill();
  },

  makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  },
};
