// ============================================================
// SKYGLIDE — HUD
// DOM overlay: counters, progress bar, power buttons and the
// menu / pause / game-over / shop screens.
// ============================================================

class HUD {
  constructor(game) {
    this.game = game;
    const ids = [
      'hud', 'hudGems', 'hudStars', 'progressFill', 'progressEnd', 'zoneBanner', 'hudScore', 'hudMult',
      'btnPause', 'btnWings', 'wingsRing', 'wingsCount', 'btnMagnet', 'magnetRing', 'magnetCount', 'dragHint',
      'menuScreen', 'pauseScreen', 'gameOverScreen', 'shopScreen',
      'menuBest', 'menuBestDist', 'menuGems', 'btnPlay', 'btnShop', 'btnSound',
      'btnResume', 'btnRestart', 'btnSoundPause', 'btnPauseMenu',
      'overTitle', 'newBest', 'overScore', 'overDist', 'overStars', 'overGems', 'btnRevive', 'reviveCost', 'btnRetry', 'btnOverMenu',
      'shopGems', 'shopItems', 'btnShopBack', 'loadingScreen',
    ];
    this.el = {};
    for (const id of ids) this.el[id] = document.getElementById(id);
    this.nodes = Array.from(document.querySelectorAll('.progress-node'));
    this.cache = {};
    this.bannerTimer = null;
    this._bind();
  }

  _bind() {
    const g = this.game;
    const tap = (el, fn, evt = 'click') => {
      el.addEventListener(evt, (e) => { e.preventDefault(); e.stopPropagation(); Sfx.unlock(); fn(); });
    };
    tap(this.el.btnPlay, () => { Sfx.click(); g.startRun(); });
    tap(this.el.btnShop, () => { Sfx.click(); g.openShop(); });
    tap(this.el.btnSound, () => g.toggleSound());
    tap(this.el.btnSoundPause, () => g.toggleSound());
    tap(this.el.btnPause, () => g.pause(), 'pointerdown');
    tap(this.el.btnResume, () => { Sfx.click(); g.resume(); });
    tap(this.el.btnRestart, () => { Sfx.click(); g.startRun(); });
    tap(this.el.btnPauseMenu, () => { Sfx.click(); g.returnToMenu(); });
    tap(this.el.btnRevive, () => g.revive());
    tap(this.el.btnRetry, () => { Sfx.click(); g.startRun(); });
    tap(this.el.btnOverMenu, () => { Sfx.click(); g.returnToMenu(); });
    tap(this.el.btnShopBack, () => { Sfx.click(); g.closeShop(); });
    tap(this.el.btnWings, () => g.usePower('wings'), 'pointerdown');
    tap(this.el.btnMagnet, () => g.usePower('magnet'), 'pointerdown');
    this.el.reviveCost.textContent = CONFIG.REVIVE_COST;
  }

  // ─── Screens ──────────────────────────────────────────────
  hideLoading() {
    const ls = this.el.loadingScreen;
    if (!ls) return;
    ls.classList.add('hidden-fade');
    setTimeout(() => ls.remove(), 600);
  }

  show(name) {
    for (const s of ['menuScreen', 'pauseScreen', 'gameOverScreen', 'shopScreen']) this.el[s].classList.toggle('hidden', s !== name);
  }
  hideScreens() { this.show(null); }
  showHud(on) { this.el.hud.classList.toggle('hidden', !on); }
  showHint(on) { this.el.dragHint.classList.toggle('show', on); }

  _set(id, value) {
    if (this.cache[id] === value) return;
    this.cache[id] = value;
    this.el[id].textContent = value;
  }

  bump(id) {
    const el = this.el[id].parentElement;
    el.classList.remove('bump');
    void el.offsetWidth; // restart animation
    el.classList.add('bump');
  }

  // ─── Per-frame ────────────────────────────────────────────
  update(game) {
    this._set('hudGems', Utils.formatNumber(Save.data.gems));
    this._set('hudStars', Utils.formatNumber(game.stars));
    this._set('hudScore', Utils.formatNumber(game.score));
    const multText = game.mult > 1 ? `×${game.mult} streak` : '';
    this._set('hudMult', multText);
    this.el.hudMult.classList.toggle('show', game.mult > 1);

    const pct = Utils.clamp(game.zoneProgress, 0, 1) * 100;
    const pctText = pct.toFixed(1) + '%';
    if (this.cache.progress !== pctText) { this.cache.progress = pctText; this.el.progressFill.style.width = pctText; }
    for (let i = 0; i < this.nodes.length; i++) this.nodes[i].classList.toggle('lit', game.checkpointsHit > i);

    this._power('wings', this.el.btnWings, this.el.wingsRing, 'wingsCount', Save.data.inventory.wings, game.player.wingsTimer, game.player.wingsTotal);
    this._power('magnet', this.el.btnMagnet, this.el.magnetRing, 'magnetCount', Save.data.inventory.magnet, game.player.magnetTimer, game.player.magnetTotal);
  }

  _power(id, btn, ring, countId, count, timer, total) {
    this._set(countId, String(count));
    const active = timer > 0;
    btn.classList.toggle('active', active);
    btn.classList.toggle('empty', count <= 0 && !active);
    if (active) {
      const pct = Math.round((timer / total) * 100);
      if (this.cache[id + 'ring'] !== pct) { this.cache[id + 'ring'] = pct; ring.style.setProperty('--pct', pct + '%'); }
    }
  }

  pulseNode(i) {
    const n = this.nodes[i];
    if (!n) return;
    n.classList.remove('pulse'); void n.offsetWidth; n.classList.add('pulse');
  }
  pulseEnd() {
    const e = this.el.progressEnd;
    e.classList.remove('lit'); void e.offsetWidth; e.classList.add('lit');
  }

  banner(text, ms = 2200) {
    const b = this.el.zoneBanner;
    b.textContent = text;
    b.classList.add('show');
    clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => b.classList.remove('show'), ms);
  }

  // ─── Menu / shop / game over ──────────────────────────────
  refreshMenu() {
    const d = Save.data;
    this.el.menuBest.textContent = Utils.formatNumber(d.bestScore);
    this.el.menuBestDist.textContent = Utils.formatDistance(d.bestDistance);
    this.el.menuGems.textContent = Utils.formatNumber(d.gems);
    this.setSoundLabels();
  }

  setSoundLabels() {
    const label = Save.data.muted ? 'SOUND OFF' : 'SOUND ON';
    this.el.btnSound.querySelector('span').textContent = label;
    this.el.btnSoundPause.querySelector('span').textContent = label;
  }

  showGameOver(stats) {
    this.el.overTitle.textContent = stats.reason === 'fall' ? 'YOU FELL!' : 'CRASHED!';
    this.el.newBest.classList.toggle('hidden', !stats.newBest);
    this.el.overScore.textContent = Utils.formatNumber(stats.score);
    this.el.overDist.textContent = Utils.formatDistance(stats.distance);
    this.el.overStars.textContent = Utils.formatNumber(stats.stars);
    this.el.overGems.textContent = Utils.formatNumber(stats.gems);
    this.el.btnRevive.classList.toggle('hidden', !stats.reviveOffered);
    this.el.btnRevive.disabled = !stats.canAffordRevive;
    this.show('gameOverScreen');
  }

  refreshShop() {
    const d = Save.data;
    this.el.shopGems.textContent = Utils.formatNumber(d.gems);
    const wrap = this.el.shopItems;
    wrap.innerHTML = '';
    for (const item of CONFIG.SHOP) {
      const row = document.createElement('div');
      row.className = 'shop-item';
      const info = document.createElement('div');
      const name = document.createElement('div'); name.className = 'shop-item-name'; name.textContent = item.name;
      const desc = document.createElement('div'); desc.className = 'shop-item-desc'; desc.textContent = item.desc;
      const meta = document.createElement('div'); meta.className = 'shop-item-meta';
      info.append(name, desc, meta);
      const buy = document.createElement('button');
      buy.className = 'shop-buy';
      let cost, maxed = false;
      if (item.kind === 'charge') {
        cost = item.cost;
        meta.textContent = `OWNED: ${d.inventory[item.id] || 0}`;
      } else {
        const lvl = d.upgrades[item.id] || 0;
        maxed = lvl >= item.costs.length;
        cost = maxed ? 0 : item.costs[lvl];
        meta.textContent = 'LEVEL ' + '●'.repeat(lvl) + '○'.repeat(item.costs.length - lvl);
      }
      if (maxed) {
        buy.textContent = 'MAX';
        buy.classList.add('maxed');
        buy.disabled = true;
      } else {
        buy.innerHTML = `<svg class="inline-icon"><use href="#ic-gem"/></svg><span>${cost}</span>`;
        buy.disabled = d.gems < cost;
        buy.addEventListener('click', (e) => { e.preventDefault(); Sfx.unlock(); this.game.buy(item.id); });
      }
      row.append(info, buy);
      wrap.appendChild(row);
    }
  }
}
