# ⚡ NEON RUNNER

### A mobile-friendly cyberpunk jump'n'run in retro pixel style

Year 2099. You are a courier carrying the last free data out of the corporate
grid. Run the rooftops, stomp the SEC-BOTs, dodge turret fire, and deliver the
data to the top of the Data Spire.

A completely standalone project inside the GamesLab repo — pure HTML5 Canvas +
vanilla JavaScript, **zero dependencies, zero binary assets** (every sprite,
tile, parallax layer and sound is generated procedurally at boot).

---

## 🎮 How to Play

**Open `index.html`** in any modern browser — no server, no install.

| Platform | Move | Jump | Pause | Extras |
|----------|------|------|-------|--------|
| **Mobile** | ◀ ▶ buttons | ▲ button | ⏸ (top-right) | tap `<FS>` for fullscreen |
| **Desktop** | ← → / A D | Space / W / ↑ / Z | P or Esc | M mute · F fullscreen |

- **Stomp** enemies from above — chained stomps double the score (25 → 200).
- Hold jump for a **higher** jump, release early for a short hop.
- **Down + Jump** drops through pink one-way walkways.
- Checkpoint beacons save your respawn point. Falling or losing all 3 hearts
  sends you back to the last checkpoint (deaths are tallied, never punished
  with a game over).
- Grab **data chips** for score and **energy cells** to heal.

## 🏙️ Sectors

| Sector | Name | Hazards |
|--------|------|---------|
| 01 | **Rooftops** | gaps, spikes, SEC-BOTs, a patrol drone |
| 02 | **Neon District** | electro-floors, turrets, moving platforms, drone street |
| 03 | **Data Spire** | spike tunnel, mover chains under fire, the final climb |

Sectors unlock as you clear them; progress and best score persist in
`localStorage`.

## 🕹️ Feel

Tuned like the classics: coyote time (100 ms), jump buffering (130 ms),
variable jump height, stomp bounces, knockback with brief i-frames, and a
camera with facing look-ahead.

## 🎨 Tech

- Internal resolution **320×180** (16 px tiles), integer-ish upscaled with
  `image-rendering: pixelated`, CRT scanlines + vignette on top.
- All pixel art defined as tiny string maps in `js/sprites.js` with an
  auto-outline pass; parallax city (synthwave sun, lit windows, neon signs)
  is generated from a seeded RNG.
- Levels are ASCII chunk maps in `js/levels.js` — trivially editable.
- Audio is a WebAudio chiptune engine in `js/audio.js`: synthesized SFX plus a
  4-bar synthwave loop (kick / hats / saw bass / sparse lead), unlocked on
  first tap as mobile browsers require.
- Multi-touch controls with slide-between-buttons support via Pointer Events.

## 🗂️ File Structure

```
index.html        Entry point
css/style.css     Layout, touch controls, boot splash
js/
  config.js       Tunables (physics, scoring, palette)
  font.js         Built-in 5px pixel font
  audio.js        SFX + music synthesizer
  input.js        Keyboard + multi-touch input
  sprites.js      Procedural pixel art & parallax layers
  levels.js       3 sectors as ASCII chunk maps
  world.js        Tilemap, collision, camera, environment render
  entities.js     Player, SEC-BOT, drone, turret, bolts, particles
  game.js         State machine, HUD, menus, combat rules
  main.js         Boot, scaling, fixed-timestep loop
```
