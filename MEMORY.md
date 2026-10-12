# Prehistoric Peril — Session Memory

A 2D HTML5 canvas platformer about a caveman with a bat. Four levels, a boss fight, and a volcano escape. No dependencies — pure vanilla JS.

---

## Architecture

| File | Role |
|---|---|
| `index.html` | Canvas setup, script load order |
| `engine.js` | Game loop, physics, rendering, music, all game state |
| `level1.js` | Level 1 data + enemies (LEVEL1) |
| `level2.js` | Level 2 data + enemies (LEVEL2) |
| `level3.js` | Level 3 boss room data (LEVEL3) |
| `level4.js` | Level 4 data + enemies (LEVEL4) |
| `enemies.js` | State machine utilities + makChaseRaptor factory |
| `debug.js` | Debug overlay (type "debug" while playing) |

**Script load order matters:** levels → enemies → engine → debug.

**Rendering:** offscreen canvas at native resolution, blitted to display canvas with `image-rendering: pixelated`. World coords W=900, H=520. `sx(worldX) = worldX - camX` for screen conversion. Camera Y is fixed.

**Enemy contract:** engine calls only `e.update(e, dt)` — all behavior is self-contained on the enemy object.

**`let`/`const` globals are NOT on `window`** — debug.js and enemies.js reference engine globals by name directly.

---

## Levels

### Level 1 (`level1.js`, `LEVEL1`)
- Outdoor prehistoric landscape, `drawBG()` background
- Ground platforms with gaps, elevated wood platforms
- Enemies: raptors (1 HP, patrol)
- Cave exit at world x=4060

### Level 2 (`level2.js`, `LEVEL2`)
- Dense jungle, `drawBG2()` background (dark green with light shafts, hanging vines)
- Much longer (~8400px), wider gaps
- Enemies: leopards (2 HP, faster patrol) + raptors on elevated platforms
- Cave exit at x=8320
- **Auto-advances to level 3** — no level complete screen shown

### Level 3 (`level3.js`, `LEVEL3`) — Boss Room
- Dark cave interior (`drawBossRoomBG()`), stalactites, torches
- Two platforms: left floor (x=0–500) and right floor (x=890–1090)
- Pond hazard (x=500–890, y=443+) — drowns player
- **Grand Chompy** (alligator boss) at world x=700, snout facing left
- Cave exit at x=1020 (only reachable after boss dies)

#### Boss Fight
- **Boss state:** `let boss, bossProjectiles, bossTriggered` in engine.js
- Boss auto-triggers at level start
- **Attack cycle:** `['waterballs', 'claw', 'tongue']` — repeating
  - **Waterballs:** 32 balls rain over left platform (x=0–500), every 5 frames, 160-frame attack
  - **Claw:** sweeps from x=700 left 480px in 80 frames; hitbox 140×100 world coords
  - **Tongue:** extends 380px left, holds 165 frames; acts as a platform (y=440); player must stand on it and swing bat at mouth
- **Hitting boss:** player on tongue, bat overlaps `{x:635, y:395, w:80, h:70}` — 10 HP total
- **Boss death:** blood particle explosion, disappears, pond drains to solid floor, heart pickup spawns at x=700
- **Heart pickup:** touching it raises `playerMaxHp` 5→6, adds 6th heart to HUD
- **Boss fight music:** 148 BPM E-minor (`startBossMusic()`); reverts to normal on death
- `startMusic()` is guarded: `if (bossMusicScheduler) return` — cannot overlap

### Level 4 (`level4.js`, `LEVEL4`) — Volcano
- Inside a volcano, `drawBG4()` background (lava river at bottom, stalactites, floating embers, pulsing cracks)
- ~5400px wide, two elevated tiers (y≈360 and y≈250) + escape platform (x=2620, y=120)
- Platforms draw as dark basalt with glowing lava-lit bottom edge
- Enemies: leopards on ground (8 total) + mosquitoes in air (8 total)
- **No cave exit** — win via volcano escape sequence

#### Mosquito Enemy
- `type: 'mosquito'`, `hp: 2`, flies (no gravity, no platRef)
- Aggros within 220px, gives up beyond 380px
- Speed 2.6–3.4 px/frame (increases with level position)
- Drawn in `drawMosquito(e)`: translucent oscillating wings, proboscis points at player

#### Volcano Escape Sequence
- **Boulder** (`volcanoRock`) at x=5090, y=370 — 3 bat hits to break
- Breaking it sets `volcanoActive = true`, spawns lava wall at x=5800
- **Lava wall** (`volcanoLavaX`) moves left 3.5 px/frame; kills player on contact, destroys enemies it passes
- **Escape:** run back to x≈2700, jump from tier-2 platform (y=250) → escape platform (y=120) → jump off top of screen
- Win trigger: `volcanoActive && player.y < 0 && player.x in [2620, 2780]`
- Glowing vent in ceiling at x=2620–2780 always visible; bouncing arrow appears when lava is active
- State: `let volcanoRock, volcanoLavaX, volcanoActive` in engine.js

---

## Game Systems

### Player
- `resetPlayer()` → `{ hp: playerMaxHp, maxHp: playerMaxHp, invincible, ... }`
- `playerMaxHp` global (default 5) — only becomes 6 after heart pickup in level 3
- `playerMaxHp` resets to 5 on `resetGame()` (each death/level transition) and New Game
- `debugInvincible` global read by `resetPlayer()` — set via debug menu checkbox
- Bat swing: `batHitbox()` returns world-coord rect; hit window frames `SWING_HIT_START=3` to `SWING_HIT_END=12`

### Heart drops
- Killing an enemy with the bat → `spawnHeartDrop()`, `HEART_DROP_CHANCE = 0.25`
- `heartDrops[]` global; each `{x,y,w:26,h:24,vy,bobT,life,landed}` falls with gravity, lands via `landedOn()`, bobs
- Pickup restores 1 HP (only when `player.hp < player.maxHp`); `HEART_DROP_LIFE = 600` frames, blinks in the last 60
- `updateHeartDrops(dt)` in the play update; `drawHeartDrops()` in the world layer before `drawPlayer()`; cleared in `resetGame()`
- Distinct from the level-3 boss `bossHeart`, which raises max HP instead

### Physics
- `GRAVITY = 1.1` per frame, `JUMP_VEL = -18` → ~147px max jump height
- `WALK_SPD` for horizontal movement
- `landedOn(player, platform, dt)` for platform collision

### Music
- `startMusic()` — normal 110 BPM A-minor pentatonic loop; guarded against starting while boss music plays
- `startBossMusic()` — 148 BPM E-minor, stops normal music first
- `stopBossMusic()` — clears boss scheduler
- `startCutsceneMusic()` — one-shot dramatic orchestral intro
- `startVictoryMusic()` — short fanfare on level complete
- All use Web Audio API with procedural synthesis (no audio files)

### Debug Menu
- Type "debug" during gameplay to open HTML overlay
- Jump to any level, jump to cutscene, toggle invincibility checkbox
- `jumpToLevel(idx)`: sets level, calls `resetGame()` (which picks correct music)
- `jumpToCutscene()`: resets `currentLevelIdx=0` then plays cutscene
- Capture-phase keydown fires before engine — intercepts keys when menu open

### Level Complete / Progression
- `won = true` triggers win screen
- Level 2 auto-advances to level 3 (no screen, `currentLevelIdx === 1` in advance condition)
- Last level (index 3) auto-advances to title screen
- Other levels show "Level N Complete! Press R to continue"
- R skips the wait timer on any level complete screen

### Save/Load
- `saveGame()` stores current level index to `localStorage`
- Load Game on title screen reads it and starts at that level

---

## Key Engine Globals (engine.js)

```
LEVELS = [LEVEL1, LEVEL2, LEVEL3, LEVEL4]
currentLevelIdx, currentLevel
player, enemies, particles
camX (camera X offset; camY fixed)
paused, gameOver, won, wonTimer
titleScreen, cutscene, cutsceneTime
boss, bossProjectiles, bossTriggered, bossHeart
volcanoRock, volcanoLavaX, volcanoActive
playerMaxHp, debugInvincible
musicGain, musicScheduler, bossMusicScheduler
```

---

## Conventions & Gotchas

- World x increases rightward; world y increases downward; y=0 is top of screen
- `sx(worldX)` converts world x to screen x; no analogous `sy()` — y coords ARE screen coords
- Levels use IIFE pattern: `const LEVEL1 = (() => { ... return { platforms, cave, createEnemies }; })()`
- `let`/`const` at top-level do NOT go on `window` — always reference by name
- `player.invincible = Infinity` → infinite invincibility (`Infinity <= 0` is false; `Infinity - dt` stays Infinity)
- `boss.tongueLen` is in world pixels (same scale as world coordinates)
- Platform draw style is selected by `currentLevelIdx` (0=dirt/grass, 1=wood, 2=stone cave, 3=basalt)
- The `drawCave()` call always runs but level 4's cave is at x=99999 (never visible)
- HUD hearts loop to `player.maxHp` (not hardcoded 5)

---

## What Was Last Being Worked On

The last session ended after committing level 4 (`afd39e2`). Everything is clean on `main`. Likely next areas to explore:
- Level tuning (gaps, enemy placement, lava speed)
- Title screen polish
- Sound effects
- More enemy types
- Saving heart pickup state across level transitions
