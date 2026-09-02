// ============================================================
// SKYGLIDE — RENDERER
// Pseudo-3D "segment" projection (OutRun style) tuned for a portrait
// phone. Pass 1 projects segments near→far (to find the visible ones
// and hill clipping), pass 2 paints far→near so nearer path strips
// naturally occlude the scenery behind them.
// ============================================================

const FOG_LEVELS = 20;

class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.W = 0; this.H = 0; this.dpr = 1;
    this.cameraDepth = 1 / Math.tan((CONFIG.FOV / 2) * Math.PI / 180);
    this.fogTable = [];
    this.fogPalette = null;
    this.fogColors = null;
    this.shake = 0;
    this.shakeT = 0;
    this.playerScreen = { x: 0, y: 0, w: 0 };
  }

  resize(W, H, dpr) {
    this.W = W; this.H = H; this.dpr = dpr;
    this.canvas.width = Math.round(W * dpr);
    this.canvas.height = Math.round(H * dpr);
    this.canvas.style.width = W + 'px';
    this.canvas.style.height = H + 'px';
    this.F = Math.min(W, H * CONFIG.VIEW_ASPECT) / 2;
    this.horizonY = H * CONFIG.HORIZON;
    this.playerScreenY = H * CONFIG.PLAYER_SCREEN_Y;
    // Distance from camera to the glider so the path under it lands on PLAYER_SCREEN_Y
    this.playerZ = this.cameraDepth * CONFIG.CAMERA_HEIGHT * this.F / (this.playerScreenY - this.horizonY);
    this.playerRoadW = (this.playerScreenY - this.horizonY) / CONFIG.CAMERA_HEIGHT * CONFIG.ROAD_WIDTH;
    this.playerSize = this.playerRoadW * 1.7;
    this.fogTable.length = 0;
    for (let n = 0; n <= CONFIG.DRAW_DISTANCE; n++) this.fogTable.push(Utils.fog(n / CONFIG.DRAW_DISTANCE, CONFIG.FOG_DENSITY));
  }

  addShake(intensity, duration) { this.shake = intensity; this.shakeT = duration; }

  // Quantised road colours blended toward the haze, cached per palette object
  _fogColors(pal) {
    if (this.fogPalette === pal) return this.fogColors;
    const make = (base) => {
      const arr = [];
      for (let k = 0; k < FOG_LEVELS; k++) arr.push(Utils.mixHex(base, pal.haze, k / (FOG_LEVELS - 1)));
      return arr;
    };
    this.fogColors = {
      light: make(pal.roadLight), dark: make(pal.roadDark), rim: make(pal.roadRim),
      wall: make(pal.roadWall), stone: make(pal.roadStone), breakEdge: make(Utils.shade(pal.roadWall, 0.8)),
    };
    this.fogPalette = pal;
    return this.fogColors;
  }

  _project(p, camX, camY, camZ) {
    const cz = p.world.z - camZ;
    const scale = this.cameraDepth / cz;
    p.camera.z = cz;
    p.screen.scale = scale;
    p.screen.x = this.W / 2 + scale * (p.world.x - camX) * this.F;
    p.screen.y = this.horizonY - scale * (p.world.y - camY) * this.F;
    p.screen.w = scale * CONFIG.ROAD_WIDTH * this.F;
  }

  // ─── Frame ────────────────────────────────────────────────
  render(game, dt) {
    const ctx = this.ctx, W = this.W, H = this.H;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Screen shake
    let ox = 0, oy = 0;
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const k = this.shake * Math.min(1, this.shakeT * 4);
      ox = (Math.random() - 0.5) * 2 * k;
      oy = (Math.random() - 0.5) * 2 * k;
    }
    ctx.save();
    ctx.translate(ox, oy);

    // Background (cross-fades between zones)
    game.bgA.draw(ctx, game.parallax, game.time, 1);
    if (game.zoneBlendT < 1 && game.bgB) game.bgB.draw(ctx, game.parallax, game.time, Utils.clamp(game.zoneBlendT, 0, 1));

    const pal = game.palette;
    const fc = this._fogColors(pal);
    const track = game.track;
    const segLen = CONFIG.SEGMENT_LENGTH;
    const position = game.position;
    const player = game.player;

    const baseSeg = track.findSegment(position);
    const playerSeg = track.findSegment(position + this.playerZ);
    if (!baseSeg || !playerSeg) { ctx.restore(); return; }
    const basePercent = (position % segLen) / segLen;
    const playerPercent = ((position + this.playerZ) % segLen) / segLen;
    const playerY = Utils.lerp(playerSeg.p1.world.y, playerSeg.p2.world.y, playerPercent);
    const camX = player.x * CONFIG.ROAD_WIDTH * CONFIG.CAMERA_FOLLOW;
    const camY = playerY + CONFIG.CAMERA_HEIGHT;

    // ── Pass 1: project near → far
    let x = 0, dx = -(baseSeg.curve * basePercent), maxy = H;
    let playerCurveX = 0;
    const drawn = [];
    for (let n = 0; n < CONFIG.DRAW_DISTANCE; n++) {
      const seg = track.segmentAt(baseSeg.index + n);
      if (!seg) break;
      this._project(seg.p1, camX - x, camY, position);
      this._project(seg.p2, camX - x - dx, camY, position);
      if (seg === playerSeg) playerCurveX = x + dx * playerPercent;
      x += dx;
      dx += seg.curve;
      seg.clip = maxy;
      seg.fog = this.fogTable[n];
      seg.n = n;
      seg.visible = false;
      if (seg.p1.camera.z <= this.cameraDepth || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxy) continue;
      seg.visible = true;
      drawn.push(seg);
      maxy = seg.p1.screen.y;
    }

    // Glider screen position
    const scaleP = this.cameraDepth / this.playerZ;
    const ps = this.playerScreen;
    ps.w = this.playerRoadW;
    ps.x = W / 2 + playerCurveX * scaleP * this.F + player.x * (1 - CONFIG.CAMERA_FOLLOW) * ps.w;
    ps.y = this.playerScreenY - player.hover * H * 0.11;

    // ── Pass 2: paint far → near. Sub-pixel far strips are batched into one
    //    fill per fog level; near strips get walls, rims and cobblestones.
    let batchOpen = false, batchK = -1;
    const flush = () => { if (batchOpen) { ctx.fill(); batchOpen = false; batchK = -1; } };
    for (let i = drawn.length - 1; i >= 0; i--) {
      const seg = drawn[i];
      const p1 = seg.p1.screen, p2 = seg.p2.screen;
      if (p1.y - p2.y < 1.6 && !seg.hazard) {
        const k = Math.round(seg.fog * (FOG_LEVELS - 1));
        if (batchOpen && k !== batchK) flush();
        if (!batchOpen) { ctx.fillStyle = fc.light[k]; ctx.beginPath(); batchOpen = true; batchK = k; }
        ctx.moveTo(p1.x - p1.w * 1.1, p1.y);
        ctx.lineTo(p1.x + p1.w * 1.1, p1.y);
        ctx.lineTo(p2.x + p2.w * 1.1, p2.y);
        ctx.lineTo(p2.x - p2.w * 1.1, p2.y);
        ctx.closePath();
        if (seg.sprites.length || seg.items.length) {
          flush();
          if (seg.sprites.length) this._drawSprites(ctx, seg, game);
          if (seg.items.length) this._drawItems(ctx, seg, game);
        }
        continue;
      }
      flush();
      this._drawSegment(ctx, seg, fc);
      if (seg.sprites.length) this._drawSprites(ctx, seg, game);
      if (seg.items.length) this._drawItems(ctx, seg, game);
    }
    flush();

    // Glider: trail, shadow, character
    this._drawTrail(ctx, game);
    if (player.state !== 'falling') player.drawShadow(ctx, ps.x, this.playerScreenY + this.playerSize * 0.06, this.playerSize);
    if (player.flying || player.hover > 0.05) this._drawWings(ctx, ps.x, ps.y, this.playerSize, player.hover, game.time);
    player.draw(ctx, ps.x, ps.y, this.playerSize, game.time);
    if (player.magnetTimer > 0) this._drawMagnetField(ctx, ps.x, ps.y, this.playerSize, game.time);

    game.particles.draw(ctx);

    // Flash
    if (game.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${game.flash})`;
      ctx.fillRect(-20, -20, W + 40, H + 40);
    }
    ctx.restore();
  }

  // ─── Path strip ───────────────────────────────────────────
  _drawSegment(ctx, seg, fc) {
    const p1 = seg.p1.screen, p2 = seg.p2.screen;
    const k = Math.round(seg.fog * (FOG_LEVELS - 1));
    let L1 = p1.x - p1.w, R1 = p1.x + p1.w, L2 = p2.x - p2.w, R2 = p2.x + p2.w;
    const surface = seg.shade ? fc.dark[k] : fc.light[k];
    const tall = p1.y - p2.y;

    // Collapsed half: the missing side simply isn't painted, sky shows through
    if (seg.hazard) {
      const jag = 0.02 + Utils.hash(seg.index, 77) * 0.1;
      if (seg.hazard === 'left') { L1 = p1.x + p1.w * jag; L2 = p2.x + p2.w * jag; }
      else { R1 = p1.x - p1.w * jag; R2 = p2.x - p2.w * jag; }
    }

    // Tiny far-away strips: a single fill is all that shows
    if (tall < 1.6) {
      Utils.polygon(ctx, L1 - p1.w * 0.1, p1.y, R1 + p1.w * 0.1, p1.y, R2 + p2.w * 0.1, p2.y, L2 - p2.w * 0.1, p2.y, surface);
      return;
    }

    // Surface, then thin rims and outer walls (little overdraw)
    const rim1 = p1.w * 0.09, rim2 = p2.w * 0.09;
    const drop1 = p1.w * 0.14, drop2 = p2.w * 0.14;
    Utils.polygon(ctx, L1, p1.y, R1, p1.y, R2, p2.y, L2, p2.y, surface);
    const rim = fc.rim[k], wall = fc.wall[k];
    if (seg.hazard !== 'left') {
      Utils.polygon(ctx, L1, p1.y, L1 + rim1, p1.y, L2 + rim2, p2.y, L2, p2.y, rim);
      Utils.polygon(ctx, L1, p1.y, L1 - p1.w * 0.1, p1.y + drop1, L2 - p2.w * 0.1, p2.y + drop2, L2, p2.y, wall);
    }
    if (seg.hazard !== 'right') {
      Utils.polygon(ctx, R1 - rim1, p1.y, R1, p1.y, R2, p2.y, R2 - rim2, p2.y, rim);
      Utils.polygon(ctx, R1, p1.y, R1 + p1.w * 0.1, p1.y + drop1, R2 + p2.w * 0.1, p2.y + drop2, R2, p2.y, wall);
    }

    // Broken edge of a collapse gets a darker lip
    if (seg.hazard === 'left')  Utils.polygon(ctx, L1, p1.y, L1 + rim1, p1.y, L2 + rim2, p2.y, L2, p2.y, fc.breakEdge[k]);
    if (seg.hazard === 'right') Utils.polygon(ctx, R1 - rim1, p1.y, R1, p1.y, R2, p2.y, R2 - rim2, p2.y, fc.breakEdge[k]);

    // Cobblestones on the nearest segments
    if (seg.n < CONFIG.STONE_SEGMENTS && tall > 6) {
      ctx.fillStyle = fc.stone[k];
      ctx.globalAlpha = 0.28 * (1 - seg.n / CONFIG.STONE_SEGMENTS);
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const t = Utils.hash(seg.index, i * 3 + 1);
        const hx = (Utils.hash(seg.index, i * 3 + 2) - 0.5) * 1.5;
        if (seg.hazard === 'left' && hx < 0.15) continue;
        if (seg.hazard === 'right' && hx > -0.15) continue;
        const y = Utils.lerp(p1.y, p2.y, t);
        const w = Utils.lerp(p1.w, p2.w, t);
        const cx = Utils.lerp(p1.x, p2.x, t) + hx * w;
        const rx = w * (0.09 + Utils.hash(seg.index, i * 3 + 3) * 0.07);
        ctx.moveTo(cx + rx, y);
        ctx.ellipse(cx, y, rx, Math.max(1, tall * 0.16), 0, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  // ─── Scenery & obstacles ──────────────────────────────────
  _drawSprites(ctx, seg, game) {
    for (const sp of seg.sprites) {
      const sprite = Sprites.get(sp.name);
      if (!sprite) continue;
      let hover = 0;
      if (sp.name === 'rubble') {
        const p1 = seg.p1.screen;
        hover = p1.w * (0.25 + Math.sin(game.time * 2 + sp.float) * 0.12);
      }
      this._drawSprite(ctx, sprite, seg, sp.x, 0, sp.solid || sp.name === 'rubble' ? seg.clip : 0, seg.fog, hover);
    }
  }

  _drawItems(ctx, seg, game) {
    for (const it of seg.items) {
      if (it.taken) continue;
      const sprite = Sprites.get(it.type === 'star' ? 'star' : it.type === 'gem' ? 'gem' : it.type === 'wings' ? 'pickupWings' : 'pickupMagnet');
      if (!sprite) continue;
      const w = Utils.lerp(seg.p1.screen.w, seg.p2.screen.w, 0.5);
      const destW = w * sprite.worldW;
      const destH = destW * (sprite.canvas.height / sprite.canvas.width);
      const hover = destH * sprite.hover + Math.sin(game.time * 3.2 + it.bob) * destH * 0.09;
      this._drawSprite(ctx, sprite, seg, it.x, 0.5, seg.clip, seg.fog, hover);
    }
  }

  // Draws a baked sprite anchored on the path at lateral x (road units)
  _drawSprite(ctx, sprite, seg, x, frac, clipY, fog, hoverPx) {
    const p1 = seg.p1.screen, p2 = seg.p2.screen;
    const sy = Utils.lerp(p1.y, p2.y, frac);
    const sx = Utils.lerp(p1.x, p2.x, frac);
    const w = Utils.lerp(p1.w, p2.w, frac);
    const c = sprite.canvas;
    const destW = w * sprite.worldW;
    if (destW < 1.5) return;
    const destH = destW * (c.height / c.width);
    const destX = sx + x * w - destW / 2;
    const destY = sy - destH * (1 - sprite.anchor) - hoverPx;
    if (destX > this.W || destX + destW < 0 || destY > this.H) return;
    const alpha = 1 - fog * 0.92;
    if (alpha <= 0.02) return;
    ctx.globalAlpha = alpha;
    if (clipY && clipY < destY + destH) {
      const visible = clipY - destY;
      if (visible > 0) ctx.drawImage(c, 0, 0, c.width, c.height * (visible / destH), destX, destY, destW, visible);
    } else {
      ctx.drawImage(c, destX, destY, destW, destH);
    }
    ctx.globalAlpha = 1;
  }

  // ─── Glider effects ───────────────────────────────────────
  _drawTrail(ctx, game) {
    const pts = game.trail;
    if (pts.length < 3) return;
    const S = this.playerSize;
    const n = pts.length;
    // Build a tapered ribbon: width grows with age (perspective), alpha fades
    const left = [], right = [];
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const k = i / (n - 1);                    // 0 = freshest
      const w = S * (0.1 + k * 0.28);
      const nx = i < n - 1 ? pts[i + 1].x - p.x : p.x - pts[i - 1].x;
      const ny = i < n - 1 ? pts[i + 1].y - p.y : p.y - pts[i - 1].y;
      const len = Math.hypot(nx, ny) || 1;
      const px = -ny / len, py = nx / len;      // perpendicular
      left.push([p.x + px * w, p.y + py * w]);
      right.push([p.x - px * w, p.y - py * w]);
    }
    const g = ctx.createLinearGradient(0, pts[0].y, 0, pts[n - 1].y);
    g.addColorStop(0, 'rgba(255, 250, 220, 0.8)');
    g.addColorStop(0.35, 'rgba(255, 190, 90, 0.42)');
    g.addColorStop(0.75, 'rgba(255, 120, 170, 0.18)');
    g.addColorStop(1, 'rgba(255, 120, 170, 0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (let i = 1; i < n; i++) ctx.lineTo(left[i][0], left[i][1]);
    for (let i = n - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
    ctx.closePath();
    ctx.fill();
    // bright core line
    ctx.strokeStyle = 'rgba(255, 255, 240, 0.5)';
    ctx.lineWidth = S * 0.05;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < n; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
    ctx.restore();
  }

  _drawWings(ctx, x, y, S, hover, t) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Utils.clamp(hover, 0, 1) * 0.75;
    ctx.translate(x, y - S * 0.5);
    const flap = Math.sin(t * 9) * 0.2;
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.scale(s, 1);
      ctx.rotate(-0.15 + flap);
      const g = ctx.createLinearGradient(0, 0, S * 0.42, -S * 0.18);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(0.6, 'rgba(200,230,255,0.5)');
      g.addColorStop(1, 'rgba(160,220,255,0)');
      ctx.fillStyle = g;
      // three soft feathers
      for (let f = 0; f < 3; f++) {
        const a = -0.35 + f * 0.28;
        ctx.save();
        ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(S * 0.06, 0);
        ctx.quadraticCurveTo(S * 0.24, -S * 0.12, S * 0.44, -S * 0.06);
        ctx.quadraticCurveTo(S * 0.24, S * 0.015, S * 0.06, S * 0.045);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  _drawMagnetField(ctx, x, y, S, t) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const r = S * (0.55 + Math.sin(t * 5) * 0.04);
    const g = ctx.createRadialGradient(x, y - S * 0.35, r * 0.4, x, y - S * 0.35, r);
    g.addColorStop(0, 'rgba(255, 120, 200, 0)');
    g.addColorStop(0.85, 'rgba(255, 120, 200, 0.08)');
    g.addColorStop(1, 'rgba(255, 180, 230, 0.28)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y - S * 0.35, r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}
