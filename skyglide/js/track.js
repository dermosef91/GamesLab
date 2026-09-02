// ============================================================
// SKYGLIDE — TRACK
// Endless procedural path: a sliding window of road segments with
// curves and hills, populated with stars, gems, hazards, power-up
// pickups and roadside scenery.
// ============================================================

class Track {
  constructor() {
    this.segments = [];
    this.startIndex = 0;   // absolute index of segments[0]
    this.nextIndex = 0;    // absolute index of the next segment to add
    this.lastY = 0;
    this.lastCurveDir = 1;
    this.lastHazardIndex = -999;
  }

  reset() {
    this.segments.length = 0;
    this.startIndex = 0;
    this.nextIndex = 0;
    this.lastY = 0;
    this.lastCurveDir = Utils.chance(0.5) ? 1 : -1;
    this.lastHazardIndex = -999;
    // Opening straight: gentle, empty, lets the player find their feet
    const range = this.addRoad(CONFIG.LENGTH.MEDIUM, CONFIG.LENGTH.MEDIUM, CONFIG.LENGTH.SHORT, 0, 0);
    this._decorate(range[0] + 10, range[1], 0.22);
    this._starPattern(range[0] + 30, 'line', 0);
    this._starPattern(range[0] + 55, 'wave', 0);
  }

  // ─── Access ───────────────────────────────────────────────
  segmentAt(index) {
    const i = index - this.startIndex;
    return (i >= 0 && i < this.segments.length) ? this.segments[i] : null;
  }
  findSegment(z) { return this.segmentAt(Math.floor(z / CONFIG.SEGMENT_LENGTH)); }
  indexAt(z) { return Math.floor(z / CONFIG.SEGMENT_LENGTH); }

  ensure(uptoIndex, zoneIndex) {
    let guard = 0;
    while (this.nextIndex < uptoIndex && guard++ < 50) this.addChunk(zoneIndex);
  }

  prune(beforeIndex) {
    const n = beforeIndex - this.startIndex;
    if (n > 0) {
      this.segments.splice(0, n);
      this.startIndex += n;
    }
  }

  // Remove hazards ahead (after a revive)
  clearHazards(fromIndex, toIndex) {
    for (let i = fromIndex; i < toIndex; i++) {
      const s = this.segmentAt(i);
      if (!s) continue;
      s.hazard = null;
      s.sprites = s.sprites.filter(sp => !sp.solid && sp.name !== 'rubble');
    }
  }

  // ─── Geometry ─────────────────────────────────────────────
  addSegment(curve, y) {
    const index = this.nextIndex++;
    const z1 = index * CONFIG.SEGMENT_LENGTH;
    this.segments.push({
      index,
      curve,
      p1: { world: { x: 0, y: this.lastY, z: z1 }, camera: { x: 0, y: 0, z: 0 }, screen: { x: 0, y: 0, w: 0, scale: 0 } },
      p2: { world: { x: 0, y, z: z1 + CONFIG.SEGMENT_LENGTH }, camera: { x: 0, y: 0, z: 0 }, screen: { x: 0, y: 0, w: 0, scale: 0 } },
      shade: Math.floor(index / CONFIG.RUMBLE_LENGTH) % 2,
      hazard: null,
      sprites: [],
      items: [],
      clip: 0,
      visible: false,
      fog: 0,
    });
    this.lastY = y;
  }

  // Eased curve + hill over enter/hold/leave segments; returns [start, end)
  addRoad(enter, hold, leave, curve, hillDelta) {
    const start = this.nextIndex;
    const startY = this.lastY;
    const endY = startY + hillDelta;
    const total = enter + hold + leave;
    for (let n = 0; n < enter; n++) this.addSegment(Utils.easeIn(0, curve, n / enter), Utils.easeInOut(startY, endY, n / total));
    for (let n = 0; n < hold; n++)  this.addSegment(curve, Utils.easeInOut(startY, endY, (enter + n) / total));
    for (let n = 0; n < leave; n++) this.addSegment(Utils.easeInOut(curve, 0, n / leave), Utils.easeInOut(startY, endY, (enter + hold + n) / total));
    return [start, this.nextIndex];
  }

  difficulty(zoneIndex) {
    const table = CONFIG.DIFFICULTY;
    return table[Math.min(zoneIndex, table.length - 1)];
  }

  // Adds one chunk of road (shape + content)
  addChunk(zoneIndex) {
    const diff = this.difficulty(zoneIndex);
    const L = CONFIG.LENGTH, C = CONFIG.CURVE, Hh = CONFIG.HILL;
    // Alternate curve direction more often than not so the path snakes
    const dir = Utils.chance(0.7) ? -this.lastCurveDir : this.lastCurveDir;
    const shape = Utils.weighted([
      { v: 'straight', w: 2 },
      { v: 'easy', w: 4 },
      { v: 'medium', w: 3 },
      { v: 'hard', w: zoneIndex >= 1 ? 2 : 0.5 },
      { v: 'sBend', w: 2.5 },
      { v: 'hill', w: 2.5 },
    ]);
    const hillSign = Utils.chance(0.5) ? 1 : -1;
    // Keep the path from drifting too high or too low
    const hillClamp = (h) => {
      const next = this.lastY + h;
      if (next > 4000) return -Math.abs(h);
      if (next < -4000) return Math.abs(h);
      return h;
    };
    let range;
    switch (shape) {
      case 'straight':
        range = this.addRoad(L.SHORT, L.MEDIUM, L.SHORT, 0, hillClamp(hillSign * Hh.LOW * diff.hill * Math.random()));
        break;
      case 'easy':
        range = this.addRoad(L.MEDIUM, L.MEDIUM, L.MEDIUM, dir * C.EASY * diff.curve, hillClamp(hillSign * Hh.LOW * diff.hill));
        this.lastCurveDir = dir;
        break;
      case 'medium':
        range = this.addRoad(L.MEDIUM, L.SHORT, L.MEDIUM, dir * C.MEDIUM * diff.curve, hillClamp(hillSign * Hh.MEDIUM * diff.hill * Math.random()));
        this.lastCurveDir = dir;
        break;
      case 'hard':
        range = this.addRoad(L.SHORT, L.MEDIUM, L.SHORT, dir * C.HARD * diff.curve, 0);
        this.lastCurveDir = dir;
        break;
      case 'sBend': {
        const a = this.addRoad(L.SHORT, L.SHORT, L.SHORT, dir * C.MEDIUM * diff.curve, hillClamp(hillSign * Hh.LOW * diff.hill));
        const b = this.addRoad(L.SHORT, L.SHORT, L.SHORT, -dir * C.MEDIUM * diff.curve, hillClamp(-hillSign * Hh.LOW * diff.hill));
        range = [a[0], b[1]];
        this.lastCurveDir = -dir;
        break;
      }
      case 'hill':
      default:
        range = this.addRoad(L.MEDIUM, L.SHORT, L.MEDIUM, dir * C.EASY * diff.curve * 0.5, hillClamp(hillSign * Hh.HIGH * diff.hill));
        this.lastCurveDir = dir;
        break;
    }
    this._populate(range[0], range[1], diff, zoneIndex);
  }

  // ─── Content ──────────────────────────────────────────────
  _populate(a, b, diff, zoneIndex) {
    const hazardsPlaced = this._hazards(a, b, diff, zoneIndex);
    this._decorate(a, b, 0.24);
    // Star patterns fill the gaps between hazards
    let i = a + Utils.randInt(2, 8);
    while (i < b - 6) {
      const pattern = Utils.weighted([
        { v: 'line', w: 4 }, { v: 'wave', w: 3 }, { v: 'zigzag', w: 2.5 }, { v: 'double', w: 2 }, { v: 'arc', w: 2 },
      ]);
      const used = this._starPattern(i, pattern, zoneIndex);
      i += used + Utils.randInt(6, 18);
    }
    // Lone gems
    for (let j = a; j < b; j++) {
      if (Utils.chance(0.012)) this._addItem(j, 'gem', Utils.rand(-0.6, 0.6));
    }
    // Power-up pickups
    if (Utils.chance(CONFIG.PICKUP_CHANCE) && a > CONFIG.SAFE_SEGMENTS) {
      const idx = Utils.randInt(a + 5, b - 5);
      this._addItem(idx, Utils.chance(0.5) ? 'wings' : 'magnet', Utils.rand(-0.5, 0.5));
    }
    return hazardsPlaced;
  }

  _hazards(a, b, diff, zoneIndex) {
    const len = b - a;
    let count = Math.round(diff.obstacles * len / 100 + Utils.rand(-0.5, 0.5));
    const minGap = Math.max(9, 16 - zoneIndex);
    let placed = 0;
    let attempts = 0;
    while (placed < count && attempts++ < 30) {
      const idx = Utils.randInt(a + 6, b - 12);
      if (idx < CONFIG.SAFE_SEGMENTS) continue;
      if (Math.abs(idx - this.lastHazardIndex) < minGap) continue;
      // Avoid overlapping an existing hazard
      let clash = false;
      for (let k = idx - minGap; k <= idx + minGap; k++) {
        const s = this.segmentAt(k);
        if (s && (s.hazard || s.sprites.some(sp => sp.solid))) { clash = true; break; }
      }
      if (clash) continue;

      if (Utils.chance(diff.collapse)) {
        this._collapse(idx, Utils.chance(0.5) ? -1 : 1, Utils.randInt(6, 10));
      } else if (zoneIndex >= 1 && Utils.chance(0.3)) {
        // Gate: two rocks with a gap in the middle
        this._obstacle(idx, -0.62, 'boulder');
        this._obstacle(idx, 0.62, Utils.chance(0.5) ? 'boulder' : 'crystal');
      } else {
        this._obstacle(idx, Utils.rand(-0.62, 0.62), Utils.chance(0.6) ? 'boulder' : 'crystal');
      }
      this.lastHazardIndex = idx;
      placed++;
    }
    return placed;
  }

  _obstacle(index, x, name) {
    const s = this.segmentAt(index);
    if (!s) return;
    s.sprites.push({ name, x, solid: true, halfW: name === 'boulder' ? 0.3 : 0.24 });
  }

  _collapse(index, side, length) {
    for (let i = index; i < index + length; i++) {
      const s = this.segmentAt(i);
      if (!s) continue;
      s.hazard = side < 0 ? 'left' : 'right';
      if ((i - index) % 3 === 1) {
        s.sprites.push({ name: 'rubble', x: side * Utils.rand(0.45, 0.9), solid: false, float: Utils.rand(0, Math.PI * 2) });
      }
    }
  }

  _decorate(a, b, density) {
    const lastSide = { '-1': -99, '1': -99 };
    for (let i = a; i < b; i++) {
      for (const side of [-1, 1]) {
        if (!Utils.chance(density)) continue;
        const type = Utils.weighted([
          { v: 'bush', w: 3 }, { v: 'lamp', w: 2.2 }, { v: 'lantern', w: 1.4 },
          { v: 'treePink', w: 2 }, { v: 'treeRose', w: 1.4 }, { v: 'treeGreen', w: 2 },
          { v: 'islandA', w: 1.2 }, { v: 'islandB', w: 1 }, { v: 'islandSmall', w: 1.4 },
        ]);
        const isIsland = type.startsWith('island');
        const gap = isIsland ? 14 : (type === 'lamp' || type === 'lantern' ? 6 : 3);
        if (i - lastSide[side] < gap) continue;
        let x;
        if (isIsland) x = side * Utils.rand(2.6, 4.0);
        else if (type === 'lamp' || type === 'lantern') x = side * Utils.rand(1.28, 1.38);
        else if (type === 'bush') x = side * Utils.rand(1.35, 1.8);
        else x = side * Utils.rand(1.7, 2.8);
        const s = this.segmentAt(i);
        if (!s) continue;
        s.sprites.push({ name: type, x, solid: false });
        lastSide[side] = i;
      }
    }
  }

  // Places a pattern of stars starting at index; returns segments used
  _starPattern(start, pattern, zoneIndex) {
    const spacing = 2;
    let n, xs = [];
    switch (pattern) {
      case 'wave': {
        n = Utils.randInt(8, 12);
        const amp = Utils.rand(0.4, 0.6), phase = Utils.rand(0, Math.PI * 2);
        for (let i = 0; i < n; i++) xs.push(Math.sin(phase + i * 0.7) * amp);
        break;
      }
      case 'zigzag': {
        n = Utils.randInt(6, 10);
        for (let i = 0; i < n; i++) xs.push((Math.floor(i / 2) % 2 === 0 ? -1 : 1) * 0.45);
        break;
      }
      case 'double': {
        n = Utils.randInt(5, 8);
        for (let i = 0; i < n; i++) xs.push(null); // handled below
        break;
      }
      case 'arc': {
        n = Utils.randInt(7, 10);
        const from = Utils.rand(-0.6, 0.6), to = -from;
        for (let i = 0; i < n; i++) xs.push(Utils.easeInOut(from, to, i / (n - 1)));
        break;
      }
      case 'line':
      default: {
        n = Utils.randInt(5, 9);
        const x0 = Utils.rand(-0.6, 0.6);
        for (let i = 0; i < n; i++) xs.push(x0);
      }
    }
    for (let i = 0; i < n; i++) {
      const idx = start + i * spacing;
      if (pattern === 'double') {
        this._addItem(idx, 'star', this._avoidHazards(idx, -0.45));
        this._addItem(idx, 'star', this._avoidHazards(idx, 0.45));
      } else {
        this._addItem(idx, 'star', this._avoidHazards(idx, xs[i]));
      }
    }
    // Reward at the end of the trail
    if (Utils.chance(0.45)) {
      const idx = start + n * spacing;
      this._addItem(idx, 'gem', this._avoidHazards(idx, pattern === 'double' ? 0 : xs[n - 1]));
    }
    return n * spacing;
  }

  // Nudges a star away from hazards near this segment so trails guide the player
  _avoidHazards(index, x) {
    for (let k = index - 4; k <= index + 4; k++) {
      const s = this.segmentAt(k);
      if (!s) continue;
      if (s.hazard) return s.hazard === 'left' ? 0.5 : -0.5;
      const solids = s.sprites.filter(sp => sp.solid);
      if (solids.length >= 2) return 0;                       // gate → go through the middle
      if (solids.length === 1) {
        const ox = solids[0].x;
        if (Math.abs(x - ox) < solids[0].halfW + 0.3) return -Utils.sign(ox) * 0.5;
      }
    }
    return Utils.clamp(x, -0.75, 0.75);
  }

  _addItem(index, type, x) {
    const s = this.segmentAt(index);
    if (!s) return;
    // Don't stack collectibles on top of solids
    if (s.sprites.some(sp => sp.solid && Math.abs(sp.x - x) < sp.halfW + 0.2)) return;
    if (s.hazard && ((s.hazard === 'left' && x < 0.05) || (s.hazard === 'right' && x > -0.05))) return;
    if (s.items.some(it => Math.abs(it.x - x) < 0.25)) return;
    s.items.push({ type, x, taken: false, attracted: false, bob: Utils.rand(0, Math.PI * 2) });
  }
}
