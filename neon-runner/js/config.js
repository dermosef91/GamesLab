// NEON RUNNER — global constants & palette
// Internal resolution is 320x180 (20x11.25 tiles of 16px), scaled to fit the screen.

const CFG = {
  W: 320, H: 180, TILE: 16, STEP: 1 / 60,

  // Player physics (px, px/s, px/s^2)
  GRAV: 900,
  MAX_FALL: 320,
  RUN: 120,          // max run speed
  ACC: 1500,         // ground acceleration
  DEC: 2200,         // ground deceleration
  AIR_ACC: 950,
  AIR_DEC: 260,
  JUMP_V: 278,       // apex ~43px => clears 2-tile steps, not 3
  JUMP_CUT: 0.42,    // release jump early => velocity clamped to JUMP_V*JUMP_CUT
  COYOTE: 0.10,      // grace after leaving a ledge
  BUFFER: 0.13,      // jump input buffered before landing
  DROP_TIME: 0.22,   // one-way drop-through window

  STOMP_V: 175,      // bounce off a stomped enemy
  STOMP_V_HELD: 292, // ...while holding jump
  HURT_INV: 1.3,     // invulnerability after a hit
  KNOCK_X: 130,
  KNOCK_Y: 175,
  MAX_HP: 3,

  // Enemies
  BOT_SPEED: 26,
  DRONE_SPEED: 30,
  DRONE_RANGE: 56,
  DRONE_AMP: 11,
  TURRET_CD: 2.3,
  TURRET_RANGE: 150,
  BOLT_SPEED: 92,

  // Moving platforms (sinusoidal ping-pong)
  MOVER_W: 48,       // 3 tiles wide
  MOVER_DIST: 56,    // horizontal half-travel
  MOVER_OMEGA: 0.9,  // rad/s
  VMOVER_DIST: 40,   // vertical half-travel
  VMOVER_OMEGA: 1.1,

  // Scoring
  SCORE_CHIP: 10,
  SCORE_STOMP: 25,   // doubles per combo, capped
  SCORE_STOMP_CAP: 200,
  SCORE_CELL: 50,    // when picked up at full health
  SCORE_CLEAR: 200,

  // Camera
  CAM_LOOK: 22,
  CAM_SPEED_X: 6,
  CAM_SPEED_Y: 5,

  SAVE_KEY: 'neonrunner.v1',
};

// Cyberpunk palette
const PAL = {
  ink:    '#06030f',  // auto-outline / darkest
  bg:     '#05010f',
  metalD: '#0a0e20',
  metal:  '#121a36',
  metalL: '#243059',
  metalXL:'#3a4b7e',
  steel:  '#57679b',
  cyan:   '#05d9e8',
  cyanL:  '#9ffcff',
  cyanD:  '#0a7f8f',
  pink:   '#ff2a6d',
  pinkL:  '#ff8fb3',
  purple: '#7a2bff',
  violet: '#2a1a5e',
  indigo: '#150a33',
  yellow: '#ffd23f',
  amber:  '#ffb800',
  red:    '#ff3860',
  white:  '#f4f7ff',
  skin:   '#f0b48c',
};

// Small helpers used everywhere
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function approach(v, target, amount) {
  return v < target ? Math.min(v + amount, target) : Math.max(v - amount, target);
}
function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}
// Deterministic 2D hash for tile decor
function hash2(x, y) {
  let n = (x * 374761393 + y * 668265263) | 0;
  n = ((n ^ (n >>> 13)) * 1274126177) | 0;
  return ((n ^ (n >>> 16)) >>> 0);
}
