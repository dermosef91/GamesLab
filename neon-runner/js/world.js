// NEON RUNNER — tile world: parsing, collision, camera, environment rendering.

const World = (() => {
  const T = CFG.TILE;
  const EMPTY = 0, SOLID = 1, ONEWAY = 2, SPIKE = 3, SPIKE_DOWN = 4, ZAP = 5;

  const W = {
    grid: [], wTiles: 0, hTiles: 0, wpx: 0, hpx: 0,
    spawn: { x: 32, y: 0 },
    gate: null,          // {x, y} art anchor (bottom-center based)
    chips: [], cells: [], checks: [], movers: [],
    botSpawns: [], droneSpawns: [], turretSpawns: [],
    camX: 0, camY: 0,
    time: 0,
    rain: [],
  };

  // ---------------- parsing ----------------

  function parse(level) {
    const rows = level.map;
    W.hTiles = rows.length;
    W.wTiles = rows[0].length;
    W.wpx = W.wTiles * T;
    W.hpx = W.hTiles * T;
    W.grid = [];
    W.chips = []; W.cells = []; W.checks = []; W.movers = [];
    W.botSpawns = []; W.droneSpawns = []; W.turretSpawns = [];
    W.gate = null;
    W.time = 0;

    for (let r = 0; r < W.hTiles; r++) {
      const line = rows[r];
      const g = new Uint8Array(W.wTiles);
      for (let c = 0; c < W.wTiles; c++) {
        const ch = line[c];
        const px = c * T, py = r * T;
        switch (ch) {
          case '#': g[c] = SOLID; break;
          case '-': g[c] = ONEWAY; break;
          case '^': g[c] = SPIKE; break;
          case 'v': g[c] = SPIKE_DOWN; break;
          case 'z': g[c] = ZAP; break;
          case 'c': W.chips.push({ x: px + 8, y: py + 8, got: false, t: Math.random() * 4 }); break;
          case 'h': W.cells.push({ x: px + 8, y: py + 8, got: false, t: Math.random() * 4 }); break;
          case 'C': W.checks.push({ x: px + 8, y: py + T, on: false }); break;
          case 'S': W.spawn = { x: px + 3, y: py + T - 14 }; break;
          case 'X': W.gate = { x: px + 8, y: py + T }; break;   // bottom-center
          case 'b': W.botSpawns.push({ x: px + 1, y: py + T - 10 }); break;
          case 'd': W.droneSpawns.push({ x: px + 8, y: py + 8 }); break;
          case 't': W.turretSpawns.push({ x: px + 8, y: py + T }); break;  // feet
          case 'M': W.movers.push(makeMover(px + 8, py, false)); break;
          case 'V': W.movers.push(makeMover(px + 8, py, true)); break;
        }
        if (g[c] === undefined) g[c] = EMPTY;
      }
      W.grid.push(g);
    }

    if (!W.gate) console.error('Level has no exit gate');
    W.camX = clamp(W.spawn.x - CFG.W / 2, 0, Math.max(0, W.wpx - CFG.W));
    W.camY = clamp(W.spawn.y - CFG.H * 0.58, 0, Math.max(0, W.hpx - CFG.H));
    initRain();
  }

  function makeMover(cx, topY, vertical) {
    const dist = vertical ? CFG.VMOVER_DIST : CFG.MOVER_DIST;
    const omega = vertical ? CFG.VMOVER_OMEGA : CFG.MOVER_OMEGA;
    const phase = (hash2(cx, topY) % 2) ? 0 : Math.PI;
    return {
      cx, cy: topY, vertical, dist, omega, phase,
      w: CFG.MOVER_W, h: 6,
      x: cx - CFG.MOVER_W / 2, y: topY,
      prevTop: topY, dx: 0, dy: 0, t: 0,
    };
  }

  function updateMovers(dt) {
    for (const m of W.movers) {
      m.t += dt;
      m.prevTop = m.y;
      const off = Math.sin(m.t * m.omega + m.phase) * m.dist;
      const nx = m.vertical ? m.cx - m.w / 2 : m.cx - m.w / 2 + off;
      const ny = m.vertical ? m.cy + off : m.cy;
      m.dx = nx - m.x; m.dy = ny - m.y;
      m.x = nx; m.y = ny;
    }
  }

  // ---------------- queries ----------------

  function tileAt(c, r) {
    if (c < 0 || c >= W.wTiles) return SOLID;   // side walls
    if (r < 0 || r >= W.hTiles) return EMPTY;   // open sky / pit
    return W.grid[r][c];
  }
  const isSolid = (c, r) => tileAt(c, r) === SOLID;

  // Move a rect entity by (dx, dy) with tile + mover collision.
  // opts: { oneway: true } to land on one-way platforms.
  function moveRect(e, dx, dy, opts = {}) {
    const res = { hitWall: false, hitHead: false, landed: false, mover: null };

    // X axis
    e.x += dx;
    if (dx > 0) {
      const c = Math.floor((e.x + e.w - 0.001) / T);
      const r0 = Math.floor(e.y / T), r1 = Math.floor((e.y + e.h - 0.001) / T);
      for (let r = r0; r <= r1; r++) {
        if (isSolid(c, r)) { e.x = c * T - e.w; res.hitWall = true; break; }
      }
    } else if (dx < 0) {
      const c = Math.floor(e.x / T);
      const r0 = Math.floor(e.y / T), r1 = Math.floor((e.y + e.h - 0.001) / T);
      for (let r = r0; r <= r1; r++) {
        if (isSolid(c, r)) { e.x = (c + 1) * T; res.hitWall = true; break; }
      }
    }

    // Y axis
    const prevBottom = e.y + e.h;
    e.y += dy;
    const c0 = Math.floor(e.x / T), c1 = Math.floor((e.x + e.w - 0.001) / T);
    if (dy > 0) {
      const r = Math.floor((e.y + e.h - 0.001) / T);
      for (let c = c0; c <= c1; c++) {
        const t = tileAt(c, r);
        if (t === SOLID || (t === ONEWAY && opts.oneway !== false && prevBottom <= r * T + 1.5)) {
          e.y = r * T - e.h;
          res.landed = true;
          break;
        }
      }
      if (!res.landed && opts.movers !== false) {
        for (const m of W.movers) {
          if (e.x + e.w > m.x && e.x < m.x + m.w &&
              prevBottom <= m.prevTop + 2 && e.y + e.h >= m.y) {
            e.y = m.y - e.h;
            res.landed = true;
            res.mover = m;
            break;
          }
        }
      }
    } else if (dy < 0) {
      const r = Math.floor(e.y / T);
      for (let c = c0; c <= c1; c++) {
        if (isSolid(c, r)) { e.y = (r + 1) * T; res.hitHead = true; break; }
      }
    }
    return res;
  }

  // What is the entity standing on right now? -> {on, oneway, mover}
  function groundProbe(e, allowOneway = true) {
    const bottom = e.y + e.h;
    const r = Math.floor((bottom + 0.5) / T);
    const c0 = Math.floor(e.x / T), c1 = Math.floor((e.x + e.w - 0.001) / T);
    for (let c = c0; c <= c1; c++) {
      const t = tileAt(c, r);
      if (t === SOLID) return { on: true, oneway: false, mover: null };
      if (t === ONEWAY && allowOneway && Math.abs(r * T - bottom) < 1.2) {
        return { on: true, oneway: true, mover: null };
      }
    }
    for (const m of W.movers) {
      if (e.x + e.w > m.x && e.x < m.x + m.w && Math.abs(m.y - bottom) < 1.6) {
        return { on: true, oneway: true, mover: m };
      }
    }
    return { on: false, oneway: false, mover: null };
  }

  // Can something walk on tile (c, r)? Used by bots for edge/hazard turns.
  function standable(c, r) {
    const t = tileAt(c, r);
    return t === SOLID || t === ONEWAY;
  }
  function hazardTile(c, r) {
    const t = tileAt(c, r);
    return t === SPIKE || t === SPIKE_DOWN || t === ZAP;
  }

  // Does a rect overlap any damaging tile? Returns hazard center x or null.
  function hazardHit(x, y, w, h) {
    const c0 = Math.floor(x / T), c1 = Math.floor((x + w - 0.001) / T);
    const r0 = Math.floor(y / T), r1 = Math.floor((y + h - 0.001) / T);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const t = tileAt(c, r);
        let hx = c * T, hy, hw = T, hh;
        if (t === SPIKE) { hy = r * T + 9; hh = 7; }
        else if (t === SPIKE_DOWN) { hy = r * T; hh = 7; }
        else if (t === ZAP) { hy = r * T + 7; hh = 9; }
        else continue;
        if (rectsOverlap(x, y, w, h, hx, hy, hw, hh)) return hx + hw / 2;
      }
    }
    return null;
  }

  // ---------------- camera ----------------

  function updateCamera(dt, focus, snap = false) {
    const tx = clamp(focus.x + focus.w / 2 + focus.face * CFG.CAM_LOOK - CFG.W / 2,
      0, Math.max(0, W.wpx - CFG.W));
    const ty = clamp(focus.y + focus.h / 2 - CFG.H * 0.56,
      0, Math.max(0, W.hpx - CFG.H));
    if (snap) { W.camX = tx; W.camY = ty; return; }
    W.camX += (tx - W.camX) * Math.min(1, CFG.CAM_SPEED_X * dt);
    W.camY += (ty - W.camY) * Math.min(1, CFG.CAM_SPEED_Y * dt);
  }

  // ---------------- rain ----------------

  function initRain() {
    W.rain = [];
    for (let i = 0; i < 64; i++) {
      const near = i < 22;
      W.rain.push({
        x: Math.random() * CFG.W, y: Math.random() * CFG.H,
        vy: near ? 300 : 190, vx: near ? -36 : -22,
        len: near ? 9 : 5, a: near ? 0.28 : 0.13,
      });
    }
  }
  function updateRain(dt) {
    for (const d of W.rain) {
      d.x += d.vx * dt; d.y += d.vy * dt;
      if (d.y > CFG.H + 10) { d.y = -10; d.x = Math.random() * (CFG.W + 40); }
      if (d.x < -10) d.x += CFG.W + 20;
    }
  }
  function drawRain(ctx) {
    ctx.strokeStyle = '#9fd8ff';
    ctx.lineWidth = 1;
    for (const d of W.rain) {
      ctx.globalAlpha = d.a;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x + d.vx * 0.03, d.y + d.len);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // ---------------- rendering ----------------

  function drawLayers(ctx) {
    const S = Sprites.S;
    ctx.drawImage(S.layers.sky, 0, 0);
    const drawTiled = (img, f, yF) => {
      const iw = img.width;
      let off = -((W.camX * f) % iw);
      const oy = Math.round(-W.camY * yF);
      for (let x = off - iw; x < CFG.W + iw; x += iw) {
        ctx.drawImage(img, Math.round(x), oy);
      }
    };
    drawTiled(S.layers.far, 0.15, 0.06);
    drawTiled(S.layers.mid, 0.35, 0.12);
  }

  function drawTiles(ctx) {
    const S = Sprites.S;
    const c0 = Math.max(0, Math.floor(W.camX / T) - 1);
    const c1 = Math.min(W.wTiles - 1, Math.floor((W.camX + CFG.W) / T) + 1);
    const r0 = Math.max(0, Math.floor(W.camY / T) - 1);
    const r1 = Math.min(W.hTiles - 1, Math.floor((W.camY + CFG.H) / T) + 1);

    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const t = W.grid[r][c];
        if (t === EMPTY) continue;
        const x = c * T, y = r * T;
        if (t === SOLID) {
          const h = hash2(c, r);
          ctx.drawImage(S.tiles.solid[h % 4], x, y);
          if (tileAt(c, r - 1) !== SOLID) {
            ctx.drawImage(S.tiles.topTrim, x, y);
            // deterministic rooftop decor
            const hd = h % 29;
            if (hd === 3 && tileAt(c - 1, r - 1) === EMPTY && tileAt(c + 1, r - 1) === EMPTY) {
              ctx.drawImage(S.decor.antenna, x + 4, y - 13);
            } else if (hd === 11) {
              ctx.drawImage(S.decor.vent, x + 3, y - 6);
            }
          }
        } else if (t === ONEWAY) {
          ctx.drawImage(S.tiles.oneway, x, y);
        } else if (t === SPIKE) {
          ctx.drawImage(S.tiles.spike, x, y);
        } else if (t === SPIKE_DOWN) {
          ctx.drawImage(S.tiles.spikeDown, x, y);
        } else if (t === ZAP) {
          ctx.drawImage(S.tiles.zap, x, y);
          drawZapArc(ctx, x, y, c, r);
        }
      }
    }

    // movers
    for (const m of W.movers) {
      const mx = Math.round(m.x), my = Math.round(m.y);
      ctx.fillStyle = '#39406e';
      ctx.fillRect(mx, my + 2, m.w, 4);
      ctx.fillStyle = PAL.cyan;
      ctx.fillRect(mx, my, m.w, 1);
      ctx.fillStyle = '#9ffcff';
      ctx.fillRect(mx + 2, my, 3, 1);
      ctx.fillStyle = 'rgba(5,217,232,0.35)';
      const puls = Math.sin(W.time * 6) * 0.5 + 0.5;
      ctx.fillRect(mx + 3, my + 6, m.w - 6, 1 + puls);
    }
  }

  function drawZapArc(ctx, x, y, c, r) {
    // flickering electric arc between the two emitters
    const ph = (Math.floor(W.time * 24) + hash2(c, r)) % 7;
    if (ph === 6) return; // brief gaps in the arc
    ctx.strokeStyle = ph % 2 ? PAL.cyan : '#d8feff';
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    let px = x + 3;
    ctx.moveTo(px, y + 11);
    while (px < x + 13) {
      px += 2;
      ctx.lineTo(px, y + 9 + ((hash2(px, Math.floor(W.time * 20)) % 5)));
    }
    ctx.stroke();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = PAL.cyan;
    ctx.fillRect(x + 1, y + 5, 14, 11);
    ctx.globalAlpha = 1;
  }

  function drawGate(ctx) {
    if (!W.gate) return;
    const S = Sprites.S;
    const gx = Math.round(W.gate.x - 11), gy = Math.round(W.gate.y - 26);
    // glow + animated portal
    ctx.drawImage(S.glowBig, W.gate.x - 26, gy - 14);
    ctx.drawImage(S.gate, gx, gy);
    const cols = [PAL.cyan, '#0a9fb0', PAL.purple, PAL.pink, '#0a9fb0'];
    for (let i = 0; i < 10; i++) {
      const yy = gy + 3 + i * 2;
      ctx.fillStyle = cols[(i + Math.floor(W.time * 10)) % cols.length];
      ctx.globalAlpha = 0.55;
      ctx.fillRect(gx + 3, yy, 16, 2);
    }
    ctx.globalAlpha = 1;
    PixFont.draw(ctx, 'EXIT', W.gate.x, gy - 8, PAL.yellow, 1, 'center', PAL.ink);
  }

  function drawObjects(ctx) {
    const S = Sprites.S;
    // checkpoints
    for (const ck of W.checks) {
      const f = ck.on ? S.checkpoint.on[Math.floor(W.time * 4) % 2] : S.checkpoint.off;
      if (ck.on) ctx.drawImage(S.glowCyan, ck.x - 12, ck.y - 22 - 10);
      Sprites.blit(ctx, f, ck.x - 5, ck.y - 22);
    }
    // chips
    for (const ch of W.chips) {
      if (ch.got) continue;
      const tt = W.time + ch.t;
      const bob = Math.sin(tt * 3) * 1.5;
      const fi = [0, 1, 2, 1][Math.floor(tt * 6) % 4];
      ctx.drawImage(S.glowCyan, ch.x - 12, ch.y - 12 + bob);
      Sprites.blit(ctx, S.chip[fi], ch.x - 4, ch.y - 3.5 + bob);
    }
    // energy cells
    for (const ce of W.cells) {
      if (ce.got) continue;
      const tt = W.time + ce.t;
      const bob = Math.sin(tt * 2.4) * 1.5;
      ctx.drawImage(S.glowPink, ce.x - 12, ce.y - 12 + bob);
      Sprites.blit(ctx, S.cell, ce.x - 4, ce.y - 3.5 + bob);
    }
  }

  return {
    get data() { return W; },
    EMPTY, SOLID, ONEWAY, SPIKE, SPIKE_DOWN, ZAP,
    parse, tileAt, isSolid, moveRect, groundProbe, standable, hazardTile, hazardHit,
    updateMovers, updateCamera, updateRain,
    drawLayers, drawTiles, drawGate, drawObjects, drawRain,
  };
})();
