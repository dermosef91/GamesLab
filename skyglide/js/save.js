// ============================================================
// SKYGLIDE — SAVE
// Persistent wallet, inventory, upgrades and bests (localStorage).
// ============================================================

const Save = {
  data: null,

  defaults() {
    return {
      gems: CONFIG.START_GEMS,
      bestScore: 0,
      bestDistance: 0,
      totalStars: 0,
      runs: 0,
      inventory: { wings: CONFIG.START_INVENTORY.wings, magnet: CONFIG.START_INVENTORY.magnet },
      upgrades: { wingsUp: 0, magnetUp: 0 },
      muted: false,
      hintSeen: false,
    };
  },

  load() {
    const base = this.defaults();
    try {
      const raw = localStorage.getItem(CONFIG.SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        Object.assign(base, parsed);
        base.inventory = Object.assign(this.defaults().inventory, parsed.inventory || {});
        base.upgrades  = Object.assign(this.defaults().upgrades,  parsed.upgrades  || {});
      }
    } catch (_) { /* corrupted or unavailable storage — start fresh */ }
    this.data = base;
    return base;
  },

  commit() {
    try { localStorage.setItem(CONFIG.SAVE_KEY, JSON.stringify(this.data)); } catch (_) {}
  },

  addGems(n)  { this.data.gems = Math.max(0, this.data.gems + n); this.commit(); },
  spendGems(n) {
    if (this.data.gems < n) return false;
    this.data.gems -= n;
    this.commit();
    return true;
  },

  addCharge(id, n = 1) { this.data.inventory[id] = (this.data.inventory[id] || 0) + n; this.commit(); },
  useCharge(id) {
    if ((this.data.inventory[id] || 0) <= 0) return false;
    this.data.inventory[id]--;
    this.commit();
    return true;
  },

  upgradeLevel(id) { return this.data.upgrades[id] || 0; },

  // Record end-of-run stats; returns { newBestScore, newBestDistance }
  recordRun(score, distance, stars) {
    const d = this.data;
    const result = { newBestScore: score > d.bestScore, newBestDistance: distance > d.bestDistance };
    d.bestScore    = Math.max(d.bestScore, Math.floor(score));
    d.bestDistance = Math.max(d.bestDistance, Math.floor(distance));
    d.totalStars  += stars;
    d.runs++;
    this.commit();
    return result;
  },
};
