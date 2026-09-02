// ============================================================
// SKYGLIDE — CONFIG
// Every tunable constant lives here. Units:
//   world units  — abstract 3D units (1 segment = SEGMENT_LENGTH units)
//   road units   — lateral position, -1 = left edge, +1 = right edge
//   meters       — displayed distance (SEGMENT_LENGTH units = 1 m)
// ============================================================

const CONFIG = {
  TITLE: 'Skyglide',
  SAVE_KEY: 'skyglide_save_v1',
  MAX_DPR: 2,

  // ─── Camera / projection ────────────────────────────────
  FOV: 100,                 // vertical field of view (degrees)
  CAMERA_HEIGHT: 3200,      // camera height above the path (world units)
  HORIZON: 0.42,            // horizon line as a fraction of screen height
  PLAYER_SCREEN_Y: 0.80,    // where the glider's board sits on screen
  VIEW_ASPECT: 0.62,        // projection uses min(W, H * VIEW_ASPECT) as the virtual width
  DRAW_DISTANCE: 150,       // segments rendered ahead of the camera
  FOG_DENSITY: 5,         // how fast distant segments melt into the haze
  CAMERA_FOLLOW: 0.55,      // 0 = fixed camera, 1 = camera glued to the glider
  PARALLAX: { far: 0.0007, mid: 0.0014, near: 0.0024 }, // layer scroll per (curve × segments travelled)

  // ─── Road ───────────────────────────────────────────────
  SEGMENT_LENGTH: 250,
  ROAD_WIDTH: 1000,         // half-width in world units
  RUMBLE_LENGTH: 3,         // segments per alternating stone shade
  UNITS_PER_METER: 250,     // 1 segment == 1 m of displayed distance
  STONE_SEGMENTS: 26,       // nearest segments that get cobblestone detail

  // Curve strength (world-unit offset added per segment, accumulates)
  CURVE: { EASY: 3.2, MEDIUM: 5.2, HARD: 7.5 },
  // Hill height (total rise over a chunk, world units)
  HILL: { LOW: 600, MEDIUM: 1100, HIGH: 1900 },
  // Chunk lengths in segments (enter / hold / leave)
  LENGTH: { SHORT: 25, MEDIUM: 45, LONG: 80 },

  // ─── Movement ───────────────────────────────────────────
  BASE_SPEED: 4600,         // world units / s at zone 1 (~18 segments/s)
  MAX_SPEED_MULT: 2.0,
  START_RAMP: 1.8,          // seconds to accelerate from standstill
  STEER_SENSITIVITY: 1 / 115, // road units per CSS pixel dragged
  STEER_SMOOTH: 16,         // how quickly the glider follows the drag target
  KEY_STEER_SPEED: 2.6,     // road units / s with keyboard
  CENTRIFUGAL: 0.07,        // how hard curves push the glider outward
  EDGE_LIMIT: 1.06,         // |x| beyond this = fall (unless flying)
  PLAYER_HALF_W: 0.17,      // collision half-width in road units
  SAFE_SEGMENTS: 60,        // no hazards in the first segments of a run

  // ─── Zones ─────────────────────────────────────────────
  ZONE_LENGTH_M: 600,
  CHECKPOINTS: [0.25, 0.5, 0.75],
  ZONE_FADE: 2.2,           // seconds to blend palettes at a zone change

  // ─── Scoring ───────────────────────────────────────────
  SCORE_PER_METER: 2,
  STAR_SCORE: 25,
  GEM_SCORE: 100,
  GEM_VALUE: 5,             // wallet gems per gem picked up
  CHECKPOINT_SCORE: 150,
  ZONE_SCORE: 750,
  STREAK_STEP: 8,           // stars per multiplier step
  STREAK_MAX_MULT: 4,

  // ─── Power-ups ─────────────────────────────────────────
  WINGS_DURATION: 6,        // seconds (+WINGS_LEVEL_BONUS per upgrade level)
  WINGS_LEVEL_BONUS: 2,
  MAGNET_DURATION: 8,
  MAGNET_LEVEL_BONUS: 2,
  MAGNET_RANGE_SEG: 16,     // segments ahead the magnet reaches
  MAGNET_LEVEL_RANGE: 3,
  MAGNET_RANGE_X: 3.0,      // road units either side
  MAGNET_PULL: 9,           // lateral pull speed (road units / s)
  REVIVE_COST: 100,
  REVIVE_INVULN: 2.5,       // seconds of immunity after a revive
  REVIVE_CLEAR_SEG: 45,     // hazards removed ahead after a revive
  START_INVENTORY: { wings: 2, magnet: 3 },
  START_GEMS: 200,
  PICKUP_CHANCE: 0.14,      // chance per chunk to spawn a power-up pickup

  // ─── Shop ──────────────────────────────────────────────
  SHOP: [
    { id: 'wings',    kind: 'charge',  name: 'Wing Charge',    desc: 'Soar above every hazard for a few seconds.', cost: 120 },
    { id: 'magnet',   kind: 'charge',  name: 'Magnet Charge',  desc: 'Pull nearby stars and gems onto your path.', cost: 90 },
    { id: 'wingsUp',  kind: 'upgrade', name: 'Feather Light',  desc: '+2 s of flight per level.',          costs: [300, 600, 1000] },
    { id: 'magnetUp', kind: 'upgrade', name: 'Magnet Reach',   desc: '+2 s and a longer reach per level.', costs: [250, 500, 900] },
  ],

  // ─── Difficulty per zone (index clamps to the last entry) ──
  //   obstacles — hazards per 100 segments
  //   collapse  — share of hazards that are collapsed-path sections
  //   curve     — multiplier on curve strength
  //   hill      — multiplier on hill height
  //   speed     — multiplier on BASE_SPEED
  DIFFICULTY: [
    { obstacles: 1.6, collapse: 0.00, curve: 0.70, hill: 0.55, speed: 1.00 },
    { obstacles: 2.4, collapse: 0.25, curve: 0.85, hill: 0.75, speed: 1.08 },
    { obstacles: 3.2, collapse: 0.35, curve: 1.00, hill: 0.90, speed: 1.16 },
    { obstacles: 4.0, collapse: 0.40, curve: 1.10, hill: 1.00, speed: 1.24 },
    { obstacles: 4.6, collapse: 0.45, curve: 1.20, hill: 1.00, speed: 1.32 },
    { obstacles: 5.2, collapse: 0.50, curve: 1.30, hill: 1.10, speed: 1.40 },
  ],
  SPEED_STEP_AFTER_TABLE: 0.05,

  // ─── Zone palettes (cycle) ─────────────────────────────
  ZONES: [
    {
      name: 'Golden Dawn',
      skyTop: '#2b1f6f', skyMid: '#6b4fd0', skyHorizon: '#ffd7a6',
      sun: '#fff0c2', sunGlow: '#ffb86b', sunX: 0.74, sunY: 0.30,
      haze: '#e3d2ff',
      roadLight: '#8474ad', roadDark: '#7e6ea6', roadRim: '#c1afe3', roadWall: '#3e3169', roadStone: '#6d5f95',
      rockDark: '#4a3b7a', rockLight: '#7b6bb0', grass: '#55b26e', grassDark: '#2f8a4f',
      treeA: '#e8569f', treeB: '#ff86be', treeC: '#6cc25e', water: '#b8f0ff',
      cloud: '#f6ecff', cloudShade: '#c9b3f0',
      lamp: '#c77dff', lantern: '#ffb347',
      stars: false,
    },
    {
      name: 'Rose Dusk',
      skyTop: '#3b1257', skyMid: '#a53c82', skyHorizon: '#ffb27b',
      sun: '#fff2d0', sunGlow: '#ff9a5c', sunX: 0.28, sunY: 0.34,
      haze: '#f3bcd4',
      roadLight: '#8f6190', roadDark: '#875b89', roadRim: '#dba7cc', roadWall: '#3f1f4c', roadStone: '#754b76',
      rockDark: '#5a2f60', rockLight: '#9a5f95', grass: '#d4a24f', grassDark: '#a4712c',
      treeA: '#ff6b6b', treeB: '#ffb347', treeC: '#e05c8a', water: '#ffd6e8',
      cloud: '#ffd9e3', cloudShade: '#f0a8bf',
      lamp: '#ff8ac6', lantern: '#ffd166',
      stars: false,
    },
    {
      name: 'Violet Night',
      skyTop: '#05051f', skyMid: '#1c1656', skyHorizon: '#5e42a6',
      sun: '#f2ecff', sunGlow: '#9a7bff', sunX: 0.70, sunY: 0.22,
      haze: '#7d67c4',
      roadLight: '#524a8c', roadDark: '#4c4484', roadRim: '#9187d8', roadWall: '#1d1742', roadStone: '#3f397a',
      rockDark: '#221d55', rockLight: '#4a4290', grass: '#2f7f6d', grassDark: '#1f5a4d',
      treeA: '#9b5de5', treeB: '#4cc9f0', treeC: '#5ee0c8', water: '#a8e8ff',
      cloud: '#8f80da', cloudShade: '#5f52a8',
      lamp: '#7ef0ff', lantern: '#ffb347',
      stars: true,
    },
    {
      name: 'Aurora Isles',
      skyTop: '#0a2a3c', skyMid: '#1f6f7e', skyHorizon: '#aef2d6',
      sun: '#eafff4', sunGlow: '#7fe0c0', sunX: 0.32, sunY: 0.26,
      haze: '#b6ebdc',
      roadLight: '#64818f', roadDark: '#5e7a88', roadRim: '#aed6da', roadWall: '#23414b', roadStone: '#4f6b78',
      rockDark: '#2f5462', rockLight: '#5a8898', grass: '#6fd39a', grassDark: '#3f9c6a',
      treeA: '#63e6be', treeB: '#ffd166', treeC: '#8ad36b', water: '#d6fff5',
      cloud: '#dafff2', cloudShade: '#9fe0cc',
      lamp: '#9dfff1', lantern: '#ffd166',
      stars: false,
    },
    {
      name: 'Ember Peaks',
      skyTop: '#2c0b10', skyMid: '#7d2b1e', skyHorizon: '#ffc36e',
      sun: '#fff4b8', sunGlow: '#ff8a3c', sunX: 0.68, sunY: 0.32,
      haze: '#f2ad84',
      roadLight: '#7e5d59', roadDark: '#775754', roadRim: '#cfa593', roadWall: '#3c1d1a', roadStone: '#664745',
      rockDark: '#4a2a28', rockLight: '#8a5a52', grass: '#c08a3e', grassDark: '#8a5f26',
      treeA: '#ff8c42', treeB: '#ffd166', treeC: '#d95d39', water: '#ffe0c2',
      cloud: '#ffd8b4', cloudShade: '#f0a878',
      lamp: '#ffb86b', lantern: '#ffe08a',
      stars: false,
    },
  ],
};
