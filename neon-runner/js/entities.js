// NEON RUNNER — player, enemies, projectiles, particles.
// Movement collides against World; combat/pickup rules live in game.js.

// ------------------------------------------------------------------
// PLAYER
// ------------------------------------------------------------------

class Player {
  constructor(x, y) {
    this.x = x; this.y = y;
    this.w = 10; this.h = 14;
    this.vx = 0; this.vy = 0;
    this.face = 1;
    this.hp = CFG.MAX_HP;
    this.grounded = false;
    this.onOneway = false;
    this.mover = null;
    this.coyote = 0; this.buffer = 0;
    this.inv = 0; this.drop = 0; this.lockT = 0;
    this.dead = false; this.deadT = 0;
    this.animT = 0;
    this.stompCombo = 0;
    this.checkpoint = { x, y };
  }

  update(dt) {
    if (this.dead) {
      this.deadT += dt;
      this.vy = Math.min(this.vy + CFG.GRAV * dt, CFG.MAX_FALL);
      this.y += this.vy * dt;
      return;
    }

    this.coyote -= dt; this.buffer -= dt; this.inv -= dt; this.drop -= dt;
    if (Input.jumpPressed) this.buffer = CFG.BUFFER;

    // Horizontal
    const move = (Input.right ? 1 : 0) - (Input.left ? 1 : 0);
    if (this.lockT > 0) {
      this.lockT -= dt;                 // knockback: input briefly ignored
    } else if (move !== 0) {
      this.face = move;
      const acc = this.grounded ? CFG.ACC : CFG.AIR_ACC;
      this.vx = clamp(this.vx + move * acc * dt, -CFG.RUN, CFG.RUN);
    } else {
      const dec = this.grounded ? CFG.DEC : CFG.AIR_DEC;
      this.vx = approach(this.vx, 0, dec * dt);
    }

    // Jump / drop-through
    if (this.grounded && this.onOneway && !this.mover && Input.down && this.buffer > 0) {
      this.drop = CFG.DROP_TIME;
      this.buffer = -1;
      this.grounded = false;
      this.mover = null;
    } else if (this.buffer > 0 && (this.grounded || this.coyote > 0)) {
      this.vy = -CFG.JUMP_V;
      this.grounded = false; this.mover = null;
      this.coyote = -1; this.buffer = -1;
      Sound.sfx.jump();
      Particles.dust(this.x + this.w / 2, this.y + this.h);
    }
    // Variable jump height
    if (!Input.jumpHeld && this.vy < -CFG.JUMP_V * CFG.JUMP_CUT) {
      this.vy = -CFG.JUMP_V * CFG.JUMP_CUT;
    }

    this.vy = Math.min(this.vy + CFG.GRAV * dt, CFG.MAX_FALL);

    // Carried by a moving platform
    if (this.mover) {
      this.x += this.mover.dx;
      this.y += this.mover.dy;
    }

    const wasGrounded = this.grounded;
    const preVy = this.vy;
    const res = World.moveRect(this, this.vx * dt, this.vy * dt, { oneway: this.drop <= 0 });
    if (res.hitWall) this.vx = 0;
    if (res.hitHead && this.vy < 0) this.vy = 0;
    if (res.landed && this.vy > 0) {
      if (!wasGrounded && preVy > 190) {
        Particles.dust(this.x + this.w / 2, this.y + this.h);
        Sound.sfx.land();
      }
      this.vy = 0;
    }

    // Ground state
    const gp = this.vy >= 0 ? World.groundProbe(this, this.drop <= 0) : { on: false };
    if (gp.on) {
      this.grounded = true;
      this.onOneway = gp.oneway;
      this.mover = gp.mover || null;
      this.stompCombo = 0;
      this.coyote = CFG.COYOTE;
    } else {
      this.grounded = false;
      this.onOneway = false;
      this.mover = null;
    }

    this.animT += dt * (0.4 + Math.abs(this.vx) / CFG.RUN);
  }

  hurt(srcX) {
    if (this.inv > 0 || this.dead) return false;
    this.hp--;
    if (this.hp <= 0) { this.die(); return true; }
    Sound.sfx.hurt();
    this.inv = CFG.HURT_INV;
    this.lockT = 0.22;
    this.vx = (this.x + this.w / 2 < srcX ? -1 : 1) * CFG.KNOCK_X;
    this.vy = -CFG.KNOCK_Y;
    this.grounded = false; this.mover = null;
    Particles.sparks(this.x + this.w / 2, this.y + this.h / 2, PAL.pink, 8);
    return true;
  }

  die() {
    if (this.dead) return;
    this.dead = true;
    this.deadT = 0;
    this.vy = -250;
    this.vx = 0;
    Sound.sfx.die();
    Particles.sparks(this.x + this.w / 2, this.y + this.h / 2, PAL.cyan, 14, 120);
  }

  respawnAt(x, y) {
    this.x = x; this.y = y;
    this.vx = 0; this.vy = 0;
    this.hp = CFG.MAX_HP;
    this.dead = false; this.deadT = 0;
    this.inv = 1.6; this.lockT = 0;
    this.grounded = false; this.mover = null;
    this.stompCombo = 0;
  }

  draw(ctx) {
    if (this.inv > 0 && !this.dead && Math.floor(this.inv * 14) % 2 === 0) return;
    const set = Sprites.S.player[this.face < 0 ? 'l' : 'r'];
    let spr, bob = 0;
    if (this.dead) {
      spr = set.fall;
    } else if (!this.grounded) {
      spr = this.vy < -20 ? set.jump : set.fall;
    } else if (Math.abs(this.vx) > 8) {
      const f = Math.floor(this.animT * 11) % 4;
      spr = f % 2 ? set.run1 : set.run0;
      bob = f === 1 ? 1 : 0;
    } else {
      spr = set.idle;
    }
    const dx = Math.round(this.x + this.w / 2 - 6);
    const dy = Math.round(this.y + this.h - 16) + bob;
    if (this.dead) {
      // tumble: flip vertically once falling
      ctx.save();
      ctx.translate(dx + 6, dy + 8);
      ctx.scale(1, this.vy > 0 ? -1 : 1);
      Sprites.blit(ctx, spr, -6, -8);
      ctx.restore();
    } else {
      Sprites.blit(ctx, spr, dx, dy);
    }
  }
}

// ------------------------------------------------------------------
// ENEMIES
// ------------------------------------------------------------------

class Bot {
  constructor(x, y) {
    this.x = x; this.y = y;
    this.w = 12; this.h = 10;
    this.vy = 0;
    this.dir = -1;
    this.dead = false;
    this.t = Math.random() * 10;
  }
  update(dt) {
    if (this.dead) return;
    this.t += dt;
    this.vy = Math.min(this.vy + CFG.GRAV * dt, CFG.MAX_FALL);
    const res = World.moveRect(this, this.dir * CFG.BOT_SPEED * dt, this.vy * dt,
      { oneway: true, movers: false });
    if (res.landed) this.vy = 0;
    if (res.hitWall) {
      this.dir *= -1;
    } else if (res.landed) {
      const aheadX = this.dir > 0 ? this.x + this.w + 1 : this.x - 1;
      const c = Math.floor(aheadX / CFG.TILE);
      const rFoot = Math.floor((this.y + this.h + 2) / CFG.TILE);
      const rBody = Math.floor((this.y + this.h - 4) / CFG.TILE);
      if (!World.standable(c, rFoot) || World.hazardTile(c, rBody)) this.dir *= -1;
    }
  }
  kill() {
    this.dead = true;
    Particles.sparks(this.x + this.w / 2, this.y + 4, PAL.red, 10, 100);
    Particles.sparks(this.x + this.w / 2, this.y + 4, '#8792c9', 6, 70);
  }
  draw(ctx) {
    if (this.dead) return;
    const fr = Sprites.S.bot[this.dir < 0 ? 'l' : 'r'][Math.floor(this.t * 7) % 2];
    Sprites.blit(ctx, fr, Math.round(this.x + this.w / 2 - 7), Math.round(this.y + this.h - 11));
  }
}

class Drone {
  constructor(x, y) {
    this.cx = x; this.baseY = y;
    this.px = x;
    this.w = 12; this.h = 7;
    this.x = x - 6; this.y = y - 3;
    this.dir = 1;
    this.t = Math.random() * Math.PI * 2;
    this.dead = false;
  }
  update(dt) {
    if (this.dead) return;
    this.t += dt;
    this.px += this.dir * CFG.DRONE_SPEED * dt;
    if (this.px > this.cx + CFG.DRONE_RANGE) { this.px = this.cx + CFG.DRONE_RANGE; this.dir = -1; }
    if (this.px < this.cx - CFG.DRONE_RANGE) { this.px = this.cx - CFG.DRONE_RANGE; this.dir = 1; }
    const frontC = Math.floor((this.px + this.dir * 9) / CFG.TILE);
    if (World.isSolid(frontC, Math.floor(this.baseY / CFG.TILE))) this.dir *= -1;
    this.x = this.px - 6;
    this.y = this.baseY - 3 + Math.sin(this.t * 2.4) * CFG.DRONE_AMP;
  }
  kill() {
    this.dead = true;
    Particles.sparks(this.x + 6, this.y + 3, PAL.cyan, 10, 100);
  }
  draw(ctx) {
    if (this.dead) return;
    const fr = Sprites.S.drone[this.dir < 0 ? 'l' : 'r'][Math.floor(this.t * 10) % 2];
    Sprites.blit(ctx, fr, Math.round(this.x) - 1, Math.round(this.y) - 1);
  }
}

class Turret {
  constructor(x, footY) {
    this.w = 14; this.h = 11;
    this.x = x - 7; this.y = footY - 11;
    this.face = -1;
    this.cd = 1 + Math.random();
    this.flash = 0;
    this.armed = false;
    this.dead = false;
  }
  update(dt, player, bolts) {
    if (this.dead) return;
    this.flash -= dt;
    const cx = this.x + 7;
    const pcx = player.x + player.w / 2;
    this.face = pcx < cx ? -1 : 1;
    const dx = Math.abs(pcx - cx);
    const dy = Math.abs((player.y + player.h / 2) - (this.y + 4));
    this.armed = !player.dead && dx < CFG.TURRET_RANGE && dx > 14 && dy < 52;
    this.cd -= dt;
    if (this.cd <= 0) {
      if (this.armed) {
        bolts.push(new Bolt(cx + this.face * 9, this.y + 4, this.face));
        this.cd = CFG.TURRET_CD + Math.random() * 0.4;
        this.flash = 0.09;
        Sound.sfx.shoot();
      } else {
        this.cd = 0.18;
      }
    }
  }
  kill() {
    this.dead = true;
    Particles.sparks(this.x + 7, this.y + 4, PAL.red, 12, 110);
  }
  draw(ctx) {
    if (this.dead) return;
    const spr = Sprites.S.turret[this.face < 0 ? 'l' : 'r'];
    // red warning glow while charging the next shot
    if (this.armed && this.cd < 0.55 && Math.floor(this.cd * 12) % 2 === 0) {
      ctx.drawImage(Sprites.S.glowPink, this.x - 6, this.y - 9);
    }
    Sprites.blit(ctx, spr, Math.round(this.x), Math.round(this.y));
    if (this.flash > 0) {
      ctx.fillStyle = '#ffd9e8';
      const mx = this.x + 7 + this.face * 11;
      ctx.fillRect(Math.round(mx) - 1, Math.round(this.y + 3), 3, 3);
    }
  }
}

class Bolt {
  constructor(x, y, dir) {
    this.x = x - 3; this.y = y - 1.5;
    this.w = 6; this.h = 3;
    this.vx = dir * CFG.BOLT_SPEED;
    this.t = 0;
    this.dead = false;
  }
  update(dt) {
    if (this.dead) return;
    this.t += dt;
    if (this.t > 4) { this.dead = true; return; }
    this.x += this.vx * dt;
    const edgeX = this.vx > 0 ? this.x + this.w : this.x;
    const c = Math.floor(edgeX / CFG.TILE);
    const r = Math.floor((this.y + 1) / CFG.TILE);
    if (World.isSolid(c, r)) {
      this.dead = true;
      Particles.sparks(this.x + 3, this.y + 1, PAL.pink, 5, 60);
      Sound.sfx.boltHit();
    }
  }
  draw(ctx) {
    if (this.dead) return;
    const spr = this.vx < 0 ? Sprites.S.boltL : Sprites.S.bolt;
    ctx.drawImage(Sprites.S.glowPink, this.x - 9, this.y - 10.5);
    Sprites.blit(ctx, spr, Math.round(this.x), Math.round(this.y));
  }
}

// ------------------------------------------------------------------
// PARTICLES
// ------------------------------------------------------------------

const Particles = (() => {
  let list = [];

  function reset() { list = []; }
  function spawn(p) { if (list.length < 240) list.push(p); }

  function dust(x, y) {
    for (let i = 0; i < 5; i++) {
      spawn({
        x: x + (Math.random() - 0.5) * 8, y: y - Math.random() * 2,
        vx: (Math.random() - 0.5) * 50, vy: -Math.random() * 40,
        grav: 190, life: 0.3 + Math.random() * 0.15, t: 0,
        size: Math.random() < 0.5 ? 1 : 2, color: '#8792c9',
      });
    }
  }

  function sparks(x, y, color, n = 8, spd = 90) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = spd * (0.4 + Math.random() * 0.8);
      spawn({
        x, y,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
        grav: 320, life: 0.35 + Math.random() * 0.25, t: 0,
        size: 1, color,
      });
    }
  }

  function sparkle(x, y, color) {
    for (let i = 0; i < 6; i++) {
      spawn({
        x: x + (Math.random() - 0.5) * 8, y: y + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 24, vy: -20 - Math.random() * 30,
        grav: 0, life: 0.4 + Math.random() * 0.2, t: 0,
        size: 1, color: Math.random() < 0.5 ? color : PAL.white,
      });
    }
  }

  function text(str, x, y, color) {
    spawn({ txt: str, x, y, vx: 0, vy: -24, grav: 0, life: 0.8, t: 0, color });
  }

  function update(dt) {
    for (const p of list) {
      p.t += dt;
      p.vy += (p.grav || 0) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    list = list.filter((p) => p.t < p.life);
  }

  function draw(ctx) {
    for (const p of list) {
      const a = 1 - p.t / p.life;
      ctx.globalAlpha = Math.max(0, a);
      if (p.txt) {
        PixFont.draw(ctx, p.txt, p.x, p.y, p.color, 1, 'center', PAL.ink);
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }
    }
    ctx.globalAlpha = 1;
  }

  return { reset, dust, sparks, sparkle, text, update, draw };
})();
