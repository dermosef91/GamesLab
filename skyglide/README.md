# ✦ Skyglide ✦
### Drag-to-glide endless runner above the clouds

A mobile-first browser game: ride a glowing hoverboard along a winding stone path that
snakes between floating islands, waterfalls and crystal lamps. Collect stars and gems,
dodge boulders and collapsed sections of path, and see how far you can glide.

---

## 🎮 How to Play

**Open `index.html`** in any modern browser — no server required, no dependencies to install.

| Platform | Steer | Wings | Magnet | Pause |
|----------|-------|-------|--------|-------|
| **Mobile** | Drag anywhere left / right | Left button | Right button | ⏸ (top-right) |
| **Desktop** | ← → or A / D | `1` / `Q` | `2` / `E` | `P` or `Esc` |

The glider moves forward on its own. Curves push you outward, so keep dragging to stay on
the path — fall off the edge, hit a rock, or ride onto a collapsed section and the run ends.

---

## ⭐ Collectibles & Scoring

| Pickup | Effect |
|--------|--------|
| ⭐ **Star** | +25 points × streak multiplier. Collect stars back-to-back to build a streak (up to ×4). Missing one resets it. |
| 💎 **Gem** | +100 points and +5 gems in your wallet (persistent currency). |
| 🪶 **Wing pickup** | +1 wing charge. |
| 🧲 **Magnet pickup** | +1 magnet charge. |

Distance also scores (2 points per metre). Every zone is 600 m long with three checkpoints
(+150 each) and a zone-clear bonus (+750). Each new zone changes the palette and raises the
speed, curve strength and hazard density.

### Zones
1. **Golden Dawn** — violet sky, warm sunlight
2. **Rose Dusk** — pink and orange with autumn trees
3. **Violet Night** — starry sky, glowing cyan crystals
4. **Aurora Isles** — teal skies over emerald islands
5. **Ember Peaks** — fiery sunset (then the cycle repeats, faster)

---

## 🪶 Power-ups

| Power-up | What it does |
|----------|--------------|
| **Wings** | Soar above the path for 6 s — immune to rocks, collapses and falling. |
| **Magnet** | Pulls stars and gems within reach onto your line for 8 s. |
| **Revive** | Once per run, spend 100 gems on the game-over screen to continue with a short grace period. |

Charges are consumables. Buy more, or extend their duration, in the **Shop** with gems.
New players start with 2 wings, 3 magnets and 200 gems.

---

## 🎨 Technical Details

- Pure **HTML5 Canvas + Vanilla JavaScript** — zero dependencies, ~3,300 lines
- Pseudo-3D "segment" road projection (OutRun style) tuned for portrait phones, with
  hills, curves and painter's-order occlusion so nearer path strips hide scenery behind them
- All scenery (islands, trees, lamps, rocks, stars, gems) is drawn with canvas paths and
  baked to offscreen sprites once per zone palette; the character is drawn procedurally
- Parallax sky: gradient, sun with light rays, two island layers and a drifting cloud sea,
  pre-rendered per zone and cross-faded on zone changes
- DOM/CSS HUD with SVG icons; procedural Web Audio sound effects (no audio files)
- Progress (gems, charges, upgrades, best score, sound setting) persists via **localStorage**
- Canvas uses `devicePixelRatio` scaling (capped at 2×) for crisp rendering

---

## 🗂️ File Structure

```
index.html          Entry point, HUD markup, inline SVG icon library
css/style.css       Mobile-first layout, HUD, menus, shop
js/
  config.js         All tunable constants, zone palettes, shop items, difficulty table
  utils.js          Math, easing, colour blending, canvas helpers
  save.js           localStorage wallet / inventory / bests
  audio.js          Web Audio synth sound bank
  sprites.js        Baked decoration, obstacle and collectible sprites
  background.js     Sky, sun, parallax islands, cloud sea
  particles.js      Sparkle trail, bursts, floating text
  track.js          Procedural path: curves, hills, star patterns, hazards, scenery
  player.js         Steering, lean, power-up timers, character drawing
  renderer.js       Pseudo-3D projection and painting
  hud.js            DOM HUD and screens (menu, pause, game over, shop)
  main.js           Game loop, state machine, input, collisions, zones
```
