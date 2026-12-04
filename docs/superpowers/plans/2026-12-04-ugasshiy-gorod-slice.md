# «Угасший город» — вертикальный срез: план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the endless-climb game with a playable metroidvania slice: hub (Нижний город) + Катакомбы, three enemy types, boss Паучиха-Тень, the Рывок ability with plank gates, Great-lantern saves, death with a dropped spark-bundle, a map screen, a lamplighter NPC with a tiny shop.

**Architecture:** The world becomes a finite 2D tile grid built once from an authored room graph (`src/map.js`) whose room interiors are filled by deterministic per-zone generators; it is split into 2D chunks for rendering. Game logic (player, enemies, combat, boss, save) is pure JS with no DOM and is unit-tested with `node --test`; rendering reuses the existing per-pixel tile shaders, two-map lighting, particles, background and font, generalised to a 2D camera.

**Tech Stack:** Vanilla ES modules, Canvas 2D, Web Audio, service worker PWA, `node:test`, Playwright (preinstalled; load via `createRequire`).

**Spec:** `docs/superpowers/specs/2026-12-04-ugasshiy-gorod-design.md` (graphics requirements from `docs/design.md` still apply).

## Global Constraints

- iPhone Safari PWA, portrait, one finger; offline via `sw.js` (bump `VERSION` and list every new file in `FILES`).
- 60 fps target; internal buffer ~270 px wide with integer nearest-neighbour scaling (`computeView`, unchanged).
- No external libraries or assets; all art generated in code; palette stays saturated night colours (no grey).
- Tile y grows upward; world pixel Y of a tile's top = `-(y+1)*8`; `TS = 8`. Keep this convention so sprites/particles keep working.
- All player-facing text in Russian, drawn with `src/font.js`; every character must have a glyph (font test scans `src/ui.js` and `src/dialogue.js`).
- Controls: drag = fly toward finger; tap (< 0.2 s and < 6 buffer px of movement) = dash toward the tap; auto-fire sparks at the nearest enemy in light radius.
- Health = flame pips: start 4, max 8. Damage −1 pip + 1.0 s invulnerability.
- Death → respawn at last lit Great lantern; carried sparks drop as a bundle at the death spot; dying again before picking it up deletes it.
- Save to localStorage key `fonar.save.v1` at Great lanterns and on ability/boss/shard events; app close never loses more than progress since the last save.
- The old endless mode is removed.

## Review Focus

1. Backgrounding mid-fight / mid-dash then returning → game paused, no dt spike (dt clamp 0.05 stays), no damage taken while hidden.
2. Corrupt or old-format save in localStorage → ignored, title offers «Новая игра» only, no crash (test in Task 6).
3. Tap vs drag misclassification on a real finger → small jitter while holding still must not trigger dashes repeatedly (test in Task 3: a held finger that moves < 6 px for 1 s triggers no dash).
4. Dash into walls/gates at high speed → never tunnels through solid tiles or into the world edge (test in Task 3).
5. Long session → chunk canvases are evicted (LRU cap) so memory stays bounded (test in Task 2).

---

### Task 1: Authored 2D world (map graph + zone generators)

**Files:**
- Create: `src/map.js`, `src/zones/hub.js`, `src/zones/catacombs.js`
- Rewrite: `src/world.js`
- Test: `tests/world.test.mjs` (replace old)

**Interfaces:**
- Produces in `src/world.js`:
  - `TILE` = existing values plus `WATER: 9` (not solid), `PLANK: 10` (solid, breakable by dash), `BONE: 11` (solid, catacomb material). `isSolid(t)` true for 1–8, 10, 11.
  - `WALL` = existing values plus `CRYPT: 9` (catacomb back wall).
  - `CELL_W = 36, CELL_H = 40` (one map cell = one chunk).
  - `class World { constructor(seed=1); W; H /*tiles*/; get(x,y); getWall(x,y); set(x,y,t); version; lanterns; decor; spawns; items; rooms; roomAt(x,y) -> room|null; chunkKey(cx,cy) }`
  - `lanterns: [{x,y,color,lit,mount,t,great?:true,id?}]`; Great lanterns have `great:true` and a string `id`.
  - `spawns: [{kind:'flyer'|'crawler'|'spitter'|'boss', x, y, room}]`, `items: [{kind:'shard'|'ember'|'resident', id, x, y}]`, `npcs: [{kind:'lamplighter', x, y}]`.
  - Out-of-bounds `get` returns `TILE.STONE`.
- Produces in `src/map.js`: `ROOMS: [{id, zone:'hub'|'catacombs', cx, cy, w, h /*cells*/, exits:[{to, gate?:'dash'}], content:{great?:id, boss?:true, npc?:'lamplighter', items?:[...], enemies?:[...]}}]`, `START = {room:'hub-street'}`. Grid origin: cell (0,0) is the street level of the hub; catacombs extend to negative `cy`.

Map for the slice (my call; builder may tune positions, not topology): hub 5 rooms (street with houses and the lamplighter's shop + Great lantern «Площадь»; two side alleys; a rooftop room whose upward exit is a dash gate leading to a sealed «Крыши» door with a sign «ДАЛЬШЕ — В СЛЕДУЮЩЕМ ОБНОВЛЕНИИ»; a well room going down). Catacombs 12 rooms: well shaft, flooded hall (water pools to avoid), mushroom grotto, bone corridors, a Great lantern «Крипта» midway, spitter gallery, crawler tunnels, a dead-end with a dash-gated secret (shard), pre-boss room, boss arena (2×2 cells), and a dash-gated shortcut back up to the hub. 4 flame shards in the slice (one bought, three found, two of them behind dash gates).

- [ ] **Step 1: Write failing tests** in `tests/world.test.mjs`:
  - `world size matches the room grid` — `W`/`H` cover every room; `get(-1,0)===TILE.STONE`.
  - `every room is reachable from START with all abilities` — BFS over non-solid tiles where `PLANK` counts as passable; all `rooms` contain a visited tile.
  - `without dash, plank-gated areas are unreachable and everything else is` — BFS treating `PLANK` as solid: the boss arena, the Great lantern «Крипта» and the start are reachable; the two dash-gated shard items and the Крыши gate are not.
  - `every exit with gate:'dash' has PLANK tiles across its opening`.
  - `Great lanterns: hub «Площадь» and catacombs «Крипта» exist with ids 'square' and 'crypt'`.
  - `catacomb rooms have back walls (no moon light) and hub street has open sky`.
  - `deterministic: two Worlds with the same seed have identical fg arrays`.
- [ ] **Step 2:** Run `npm test` → world tests FAIL (old World has no `W`/`rooms`).
- [ ] **Step 3:** Implement. Whole world is solid rock (`STONE`/`DIRT` by fbm, back wall `STONE`) then each room's rectangle is carved by its zone generator (`fillRoom(world, room, rng)` in `src/zones/*.js`), then exits are carved as openings ≥ 4 tiles wide on the shared border (gated ones filled with `PLANK`), then a guaranteed-path pass carves a 4-tile-wide winding tunnel between every pair of connected exits inside each room so procedural fill can never block a route. Hub generator reuses the old house/garland/lamppost code (moved from old `world.js`); catacombs generator uses bone/dirt/stone with alcoves, mushrooms, crystals, water pools at room bottoms, back wall `CRYPT`.
- [ ] **Step 4:** `npm test` → PASS. `node tools/dump.mjs` updated to print the whole map at 1 char per 2×2 tiles; eyeball it.
- [ ] **Step 5:** Commit `feat: authored 2D world from a room graph (hub + catacombs)`.

### Task 2: 2D rendering and camera

**Files:**
- Modify: `src/render.js`, `src/tiles.js`, `src/scene.js`, `src/sprites.js`, `src/particles.js`, `src/palette.js`, `src/background.js`
- Test: `tests/render.test.mjs`

**Interfaces:**
- Consumes: `World` from Task 1.
- Produces: `renderChunk(world, cx, cy, createCanvas) -> {wall, front}` (288×320 canvases); `class ChunkCache { constructor(world, cap=30); get(cx,cy); size }` (LRU, evicts beyond `cap`, builds at most one new chunk per frame via `budget()` reset each frame, returning `null` for not-yet-built chunks); `visibleChunks(cam, viewW, viewH) -> [[cx,cy],...]`; `Lighting.update` windowed in x and y; `SceneRenderer.render(ctx, cam, view, t, dt, state)` where `state = {player, enemies, projectiles, items, npcs, boss, effects}`; `clampCamera(cam, world, view)`.
- New palette ramps: `bone`, `wCrypt`, `water` (deep teal-blue, animated surface highlight).

- [ ] **Step 1: Failing tests**: `ChunkCache evicts least-recently-used beyond cap` (fake world 10×10 chunks, touch 40 → `size<=30`); `visibleChunks covers the view rectangle in both axes`; `clampCamera keeps the view inside the world`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement: chunk = one map cell; tile shaders gain `BONE`, `PLANK` (dark weathered boards with cracks, slightly glowing nail heads so gates read), `WATER` (drawn in the emit pass as translucent animated layer, not baked), wall `CRYPT`. Light window `ceil(view/8)+2*MARGIN` in both axes, fixed size (keep the flicker fix). Moon only for air cells with `WALL.NONE`. Background parallax only shows where back wall is absent (hub sky); underground rooms get a deep dark gradient instead. Camera: smooth follow, `clampCamera` at the end. Remove `darkness.js` use from the scene (keep file for boss effects).
- [ ] **Step 4:** `npm test` → PASS; `node tools/shot.mjs "?scene=shot&room=hub-street" shots/w1.png` and `...room=catacombs-grotto...` — check: hub looks like before (colour, light, houses), catacombs dark with mushroom/crystal/lantern light, no seams at chunk borders. `node tools/flicker.mjs` max jump ≤ 1.
- [ ] **Step 5:** Commit `feat: 2D chunked rendering, windowed lighting, 2D camera`.

### Task 3: Player flight, dash, health, water

**Files:**
- Create: `src/player.js`, `src/input.js`
- Test: `tests/player.test.mjs`, `tests/input.test.mjs`

**Interfaces:**
- Produces: `class Player { constructor(x,y); x,y,vx,vy; hp; maxHp; inv /*s of invulnerability*/; dashT; dashCd; abilities:Set<string>; update(dt, world, target /*{x,y}|null*/); dash(dirX, dirY) -> boolean; hurt(n=1, fromX, fromY) -> boolean /*false while invulnerable*/; heal(n); get dead }`. Constants: `MAX_SPEED=110`, `DASH_SPEED=380`, `DASH_TIME=0.16`, `DASH_CD=0.45`, `R=3` (collision half-size), `INV_TIME=1.0`, `WATER_DPS`: 1 pip per 0.8 s while centre is in `WATER`.
- Dash breaks `PLANK` tiles it touches (sets AIR, bumps `world.version`, emits `onBreak(x,y)` callback) and gives invulnerability for its duration. Without `'dash'` in `abilities`, `dash()` returns false.
- `class TouchInput { down(x,y,t); move(x,y,t); up(x,y,t) -> {tap:{x,y}}|null; get holding; get point }` — tap = released within 0.2 s and total travel < 6 px.

- [ ] **Step 1: Failing tests**: flies toward target and never ends inside solid (port old test); `dash moves ≥ 50 px in 0.16 s and cannot tunnel through a 1-tile wall` (sub-stepping ≤ 2 px); `dash breaks PLANK, not STONE`; `dash unavailable without ability`; `hurt removes one pip then is ignored for 1.0 s`; `water hurts over time`; `input: quick release is a tap; 1 s hold with < 6 px jitter is not a tap; drag is not a tap`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement with axis-separated sub-stepped collision. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: player flight, dash through planks, health, water`.

### Task 4: Combat and enemies

**Files:**
- Create: `src/combat.js`, `src/enemies.js`
- Test: `tests/combat.test.mjs`, `tests/enemies.test.mjs`

**Interfaces:**
- Produces: `class Combat { constructor(); shots; update(dt, player, enemies, world) ; fireRate=3.2 /*shots/s*/; range=56 /*px*/; damage=1 }` — auto-targets nearest live enemy in range with line of sight (tile raycast), shots travel 220 px/s, die on solid tiles. Enemy shots live in the same list with `hostile:true` and hurt the player.
- `makeEnemy(kind, x, y) -> {kind,x,y,vx,vy,hp,alive,...}`; `updateEnemy(e, dt, ctx)` where `ctx={player, world, combat, rng}`; `drawEnemy(ctx2d, e, cam, t)`. Kinds: `flyer` (hp 3, homes in when player within 90 px, recoils on hit, contact damage), `crawler` (hp 4, crawls along solid surfaces clockwise incl. walls/ceilings), `spitter` (hp 5, stationary on a floor, every 2.2 s lobs a hostile glob in an arc toward the player if within 120 px).
- Drops on death: 3–6 sparks (`{kind:'spark', x,y}` pickups that drift to the player within 24 px) and 20% chance of a heal drop.
- Enemies respawn when the player rests at a Great lantern (classic metroidvania rule — my call).

- [ ] **Step 1: Failing tests**: `auto-fire hits a flyer in range and kills it after 3 hits`; `no shots through walls (line of sight)`; `crawler stays attached to surfaces for 10 s of simulation`; `spitter glob hurts the player once`; `dead enemy drops sparks; sparks picked up within 24 px increase player.sparks`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement; pixel sprites via `art()` from `sprites.js`: shadow creatures — near-black violet bodies with glowing magenta/cyan eyes, 2–4 frame animation, hit flash white. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: auto-firing sparks, three shadow enemies, drops`.

### Task 5: Boss — Паучиха-Тень

**Files:**
- Create: `src/boss.js`
- Test: `tests/boss.test.mjs`

**Interfaces:**
- Produces: `class SpiderBoss { constructor(arena /*{x0,y0,x1,y1} tiles*/); hp=60; phase /*1..3*/; state; alive; update(dt, ctx); draw(ctx2d, cam, t); onDefeat }`. Arena doors close (set `BONE` tiles across exits) when the player enters and reopen on defeat.
- Attacks (each with a ≥ 0.6 s visible tell — shake + eye flare): phase 1 (hp > 40) descends on a thread to the player's x and slams; phase 2 (hp 20–40) adds web shots in a 3-way spread; phase 3 (hp < 20) summons 2 flyers and moves faster. Defeat → Great lantern in the arena lights, player gets `'dash'`, dialogue line, save.

- [ ] **Step 1: Failing tests**: `phases change at 40 and 20 hp`; `every attack is preceded by a tell of ≥ 0.6 s`; `doors close on entry and open on defeat`; `defeat grants dash and fires onDefeat once`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement; boss sprite ~40×28 px: black-violet body, 8 jointed legs animated procedurally, rows of glowing eyes, web thread line. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: boss Паучиха-Тень with three phases`.

### Task 6: Game state, lanterns, saves, death

**Files:**
- Rewrite: `src/game.js`
- Create: `src/save.js`, `src/dialogue.js`
- Test: `tests/game.test.mjs` (replace old), `tests/save.test.mjs`

**Interfaces:**
- Produces: `class Game { constructor(seed, store /*{load():string|null, save(s)}*/, saveData=null); world; player; enemies; combat; boss; pickups; sparks /*currency*/; visited:Set<roomId>; litLanterns:Set<string>; lastGreat; bundle /*{x,y,amount}|null*/; dialogue /*{lines,i}|null*/; events /*queue of {type,...} for audio/fx*/; update(dt, input /*{target, tap}*/); rest(); buy(item) -> boolean; serialize() -> object; get canContinue }`.
- `src/save.js`: `serialize(game) -> object`, `parseSave(str) -> object|null` (returns null on bad JSON, wrong `v`, or missing fields), `KEY='fonar.save.v1'`.
- Rules: touching a normal lantern lights it (+light, stays lit, saved). Touching a Great lantern: lights it, `rest()` = full heal, respawn enemies, save, sets `lastGreat`. Death: if a bundle exists it is deleted; new bundle `{x,y,amount:sparks}`, `sparks=0`, respawn at `lastGreat`, hp full. Touching the bundle returns its sparks. Entering a room adds it to `visited`.
- Lamplighter (hub): first meeting plays the intro (`dialogue.js` lines); shop sells «Карта катакомб» (30 искр, reveals catacomb rooms on the map) and «Осколок пламени» (60 искр, once). 4 shards → `maxHp+1`.
- `dialogue.js` exports `LINES = { intro:[...], lamplighter:[...], dashGot:[...], rooftopsSign:[...], residents:{...} }` — short Russian lines, ≤ 30 characters per line.

- [ ] **Step 1: Failing tests**: `touching a lantern lights it and it stays lit after save→load`; `Great lantern heals, respawns enemies, saves`; `death drops a bundle, respawns at lastGreat; second death deletes the first bundle`; `picking up the bundle restores sparks`; `four shards raise maxHp by one`; `parseSave rejects garbage, wrong version, and missing fields` (Review Focus 2); `buy fails without enough sparks and succeeds once for the shard`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: game state, Great-lantern saves, death bundle, shop`.

### Task 7: Screens, HUD, map, dialogue, main loop, audio

**Files:**
- Rewrite: `src/main.js`, `src/ui.js`
- Modify: `src/audio.js`, `src/font.js` (glyphs as needed), `sw.js`, `index.html` (none expected), `tests/font.test.mjs`, `tests/pwa.test.mjs`
- Delete: `src/darkness.js` only if unused by the boss; old `tools/playtest.mjs` rewritten for the new game.

**Interfaces:**
- Consumes everything above.
- Modes: `title` (live hub scene; «ПРОДОЛЖИТЬ» if `canContinue`, «НОВАЯ ИГРА»; new game over an existing save asks «ТОЧНО? ПРОГРЕСС ПРОПАДЁТ»), `play`, `map`, `dialogue` (tap advances), `shop`, `paused`.
- HUD: flame pips top-left (glowing pixel flames, empty = dim ember), sparks counter, top-right buttons map + pause (≥ 15 buffer px, safe-area aware). Area name banner fades in when entering a new zone («НИЖНИЙ ГОРОД», «КАТАКОМБЫ»).
- Map screen: visited rooms as filled cells coloured per zone, current room blinking, Great lanterns and shop icons, unvisited-but-known rooms (bought map) as outlines, dash gates marked once seen.
- Audio additions: shot tick, enemy hit, enemy death pop, player hurt, dash whoosh, plank break, lantern bell (existing), Great lantern chord, boss roar + boss music layer, per-zone ambient (hub warm major pad, catacombs low minor drone with drips).

- [ ] **Step 1: Failing tests**: font test scans `src/ui.js` and `src/dialogue.js`; pwa test checks every `src/**/*.js` is listed in `sw.js` FILES.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS; `node tools/playtest.mjs` bot (fly room to room along BFS path) runs 60 s without page errors, fps ≥ 55 unthrottled; screenshots of title, hub, catacombs fight, map, dialogue, boss — inspect against the graphics checklist.
- [ ] **Step 5:** Commit `feat: new screens, HUD, map, dialogue, audio; remove endless mode`, bump `sw.js` VERSION, push `main` and `gh-pages`.

## Self-review notes

- Spec coverage for the slice: hub + catacombs (T1), free flight + tap dash + auto-fire (T3, T4), flame pips/invulnerability (T3), death bundle (T6), enemies of the zone (T4: flyer, crawler, spitter; spec's «тёмная рыба» belongs with the bubble ability, deferred), boss + dash reward (T5), Great lantern save/heal/respawn (T6), map (T7), lamplighter/shop (T6/T7), short dialogue (T6), audio (T7), offline/icon (T7). Fast travel, other zones, Вспышка, bubble, ghost light: later plans.
- Water in the slice hurts (no bubble yet) — consistent with the spec.
