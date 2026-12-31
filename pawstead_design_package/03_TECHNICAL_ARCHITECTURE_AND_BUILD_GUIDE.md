# PAWSTEAD — Technical Architecture & Three.js Build Guide

This document provides complete engineering instructions for building the **Pawstead** Vertical Slice using **HTML5 + ES Modules + Three.js (r165+)** and the **Web Audio API**, with **zero external 3D asset files** (`.glb`/`.obj` not required) and **locked 60 FPS** on laptops and desktops.

---

## 1. Recommended Project Structure

Use vanilla ES Modules (served via Vite or a simple static HTTP server with an `<script type="importmap">` pointing to Three.js CDN or local `node_modules/three`):

```text
pawstead/
├── index.html                  # Canvas container + minimal semantic HUD/Mini-Game overlays
├── styles.css                  # Cozy warm parchment UI theme, responsive HUD, non-blocking animations
├── data/
│   └── game_data.json          # Drop in 04_DATA_TABLES_AND_BALANCING.json directly here
└── src/
    ├── main.js                 # Entry point, fixed-timestep loop, state router, auto-save
    ├── engine/
    │   ├── Renderer.js         # WebGLRenderer, ACESFilmicToneMapping, player-tracking shadow frustum
    │   ├── CameraRig.js        # Isometric 3/4 follow cam + smooth damped mini-game dolly transitions
    │   ├── InputManager.js     # Unified WASD/Arrows, Shift crouch, Mouse/Trackpad raycast, Key parity
    │   ├── SpatialAudio.js     # Procedural Web Audio synth (whimpers, SFX) + screen-space stereo panner
    │   └── CollisionGrid.js    # Lightweight 2D spatial hash (cellSize = 4u) for smooth circle-vs-AABB sliding
    ├── world/
    │   ├── WorldBuilder.js     # 180×180 heightfield terrain, creek spline mesh, trails, bridges, regions
    │   ├── FoliageInstancer.js # THREE.InstancedMesh batcher for pines, oaks, bushes, rocks, grass, fences
    │   ├── BuildingFactory.js  # Procedural low-poly Cabin, Shops, Bakery, Old Mill, Kennels, Stations
    │   ├── ForageSystem.js     # Daily spawning Berries, Herbs, Timber pickups + sparkle feedback
    │   └── DayNightCycle.js    # Sun arc, hemisphere colors, fog tint, evening lantern point-light fade
    ├── entities/
    │   ├── DogMeshFactory.js   # Parameterized procedural low-poly dog rig (6 breeds + joint pivots)
    │   ├── DogAI.js            # Finite State Machine (Idle, Patrol, Follow, PointWhimper, Nap, Play, AdoptWalk)
    │   ├── PlayerController.js # Low-poly caretaker rig, walk/crouch bob, interact ray/proximity trigger
    │   ├── StrayManager.js     # Daily spawning across S1–S12, audio/ripple pulse scheduler, flush/den memory
    │   └── VillagerManager.js  # Daycare drop-offs, adoption visitors, persistent post-adoption town walkers
    ├── minigames/
    │   ├── MiniGameHost.js     # Pauses world clock, lerps camera, mounts/unmounts active mini-game cleanly
    │   ├── ReadAndToss.js      # Parabolic treat arc physics, live 3D stray body language, Mentor Q play-bow
    │   ├── ScrubPluckDodge.js  # Canvas/3D wash tub mud scrub, velocity-checked burr pull, shake-dodge timing
    │   ├── BowlBalance.js      # Live tipping scale physics, green target zone, dietary topper selector
    │   ├── LeadAndMirror.js    # Mentor trick demo, shrinking attention ring, butterfly distraction, clicker
    │   └── BankShotFetch.js    # In-yard ball physics with fence reflection & agility ramp boost detection
    ├── systems/
    │   ├── GameState.js        # Central reactive store (coins, inventory, dogs, upgrades, day, rep, dens)
    │   ├── EconomySystem.js    # Adoption payout formula, Daycare payouts, Bark Board jobs, anti-softlock check
    │   ├── SanctuaryBuilder.js # Grid-snapped placement mode inside Sanctuary bounds + upgrade effects
    │   └── SaveSystem.js       # Versioned JSON serialization to localStorage (`pawstead_save_v1`)
    └── ui/
        ├── HUD.js              # Compass ribbon, clock, coins, hotbar, contextual interact prompt
        ├── ShopModal.js        # Paws & Provisions, Oak & Hammer, Crafting Bench, Bark Board, Adoption Card
        └── DailyLedger.js      # End-of-day cozy summary parchment breakdown
```

---

## 2. Core Rendering & Performance Specs (`Renderer.js` & `FoliageInstancer.js`)

### 2.1 Renderer & Visual Style Setup
```js
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;
```
* **Material Rule:** Every world/character material uses `THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.85, metalness: 0.04 })` (exception: creek water uses `roughness: 0.25, opacity: 0.82, transparent: true`).
* **Distance Fog:** `scene.fog = new THREE.FogExp2(0xE8E2D0, 0.0065)` — softens distant horizon edges while keeping foreground crisp.

### 2.2 Mandatory `InstancedMesh` Batching (Target: < 65 Draw Calls)
Never create individual meshes for repeated environment assets. Pre-allocate `THREE.InstancedMesh` pools in `FoliageInstancer.js`:
* `pineTrunks` (CylinderGeometry, 6 radial segments) & `pineCanopies` (3 stacked ConeGeometries merged via `BufferGeometryUtils.mergeGeometries`) — ~260 instances
* `oakTrunks` & `oakCanopies` (IcosahedronGeometry detail 1, jittered vertices) — ~90 instances
* `bushClusters` (DodecahedronGeometry detail 0) — ~110 instances
* `boulders` (DodecahedronGeometry detail 0, non-uniform scale) — ~75 instances
* `grassTufts` & `wildflowers` — ~450 instances (no shadow casting on grass tufts to save GPU fillrate)
* `fencePosts` & `fenceRails` — ~140 instances

### 2.3 Player-Tracking Texel-Snapped Shadow Frustum
To keep crisp shadows across a `180 × 180` world without shimmer:
```js
const SHADOW_SIZE = 46;
const SHADOW_RES = 2048;
const texelSize = SHADOW_SIZE / SHADOW_RES;

// Inside update(playerPos, sunDir):
const snappedX = Math.round(playerPos.x / texelSize) * texelSize;
const snappedZ = Math.round(playerPos.z / texelSize) * texelSize;
sunLight.target.position.set(snappedX, 0, snappedZ);
sunLight.position.set(
  snappedX + sunDir.x * 45,
  sunDir.y * 45,
  snappedZ + sunDir.z * 45
);
sunLight.target.updateMatrixWorld();
```

### 2.4 Isometric 3/4 Camera & Mini-Game Dolly (`CameraRig.js`)
* **Exploration Mode:** `PerspectiveCamera(38, aspect, 0.5, 260)` positioned at offset `(0, 22, 20)` from player (`lookAt` player + slight forward lead). Narrow FOV (`38°`) gives the charming miniature diorama feel of an orthographic isometric game while preserving 3D depth!
* **Mini-Game Mode:** Smooth exponential damping (`1 - Math.exp(-7 * dt)`) transitions camera to the station's authored anchor (e.g., Wash Tub close-up offset `(2.8, 3.2, 3.5)`, Rescue framing midpoint between player & stray).

---

## 3. Procedural Terrain & Collision (`WorldBuilder.js` & `CollisionGrid.js`)

### 3.1 Heightfield Function `getTerrainHeight(x, z)`
Keep core gameplay areas (Sanctuary Yard, Village Plaza, Trails) gently flat (`y ≈ 0.0`) so building placement and dog animations stay clean, while adding cozy sculpted elevation on borders:
* **Creek Bed Depression:** Along the creek spline `creekX(z) = -50 + 10 * sin(z * 0.045) - 0.08 * z`, carve a smooth `-1.4` depression of half-width `6.5u`; render a flat animated low-poly water plane at `y = -0.55`.
* **Bridge Deck Override:** Inside `z ∈ [1, 9]` and `|x - creekX(5)| < 8`, return an arched deck height `y = 0.35 + 0.55 * cos((x - bridgeX) / 8 * PI/2)`.
* **Northern Ridge Rise:** For `z > 65`, smoothly ramp hills up to `+6.5u` using multi-frequency sine/simplex noise to form a natural scenic boundary.
* **Vertex Colors:** Color terrain triangles directly via `geometry.attributes.color` blending Meadow Grass (`#8DB360`), Woods Moss (`#618A4B`), Dirt Trails (`#C9A978`), Village Cobble (`#C9BCA3`), and Ridge Stone (`#7C7870`) with subtle per-triangle jitter (`±3%` lightness) for crisp low-poly texture.

### 3.2 Lightweight 2D Collision (`CollisionGrid.js`)
* Avoid heavy 3D physics engines (no Cannon/Ammo needed).
* Register static obstacles (buildings, fences, boulders, creek banks outside bridge, world bounds `[-86, 86]`) as 2D AABBs or circles inside a uniform `4 × 4` spatial hash grid.
* Resolve player & dog movement with simple circle-vs-AABB push-out so characters slide smoothly around fence corners and trees.

---

## 4. Parameterized Procedural Dog Rig (`DogMeshFactory.js`)

*(See `visual_references/05_palette_and_procedural_rig_spec.png`.)*

Every dog is constructed as a hierarchical `THREE.Group` with explicit animated pivots:
```text
rootGroup (position, yaw, bounceY, pitch for play-bow/sit)
├── torsoMesh (faceted box/beveled extrusion scaled by breed.bodyScale)
├── collarOrBandanaMesh (Mentor: crimson triangle prism bandana; Adopted: villager color collar)
├── mudOverlaysGroup (4–6 brown icosahedrons, visibility toggled by hygiene < 60%)
├── neckPivot
│   └── headGroup (cranium + snout box + black nose dodecahedron + dark eyes + optional face mask)
│       ├── earPivotL (rotated back -0.8rad when startled, forward +0.3rad when tracking)
│       └── earPivotR
├── tailPivot (Z-wag frequency = 2Hz + 10Hz * mood; X-pitch tucked -0.9rad when shy)
├── legPivotFL, legPivotFR, legPivotBL, legPivotBR (sinusoidal trot phase offset)
└── statusBillboard (canvas sprite for Heart, Zzz, Paw, Mud, or Attention Ring)
```

### Procedural Animation Equations (60 FPS, Zero Keyframe Clips)
* **Trot Cycle:** When `speed > 0.2`, `phase += dt * (8 + speed * 1.4)`:
  * `legFL.rotation.x = legBR.rotation.x = Math.sin(phase) * 0.65`
  * `legFR.rotation.x = legBL.rotation.x = -Math.sin(phase) * 0.65`
  * `rootGroup.position.y = terrainY + Math.abs(Math.sin(phase)) * 0.14`
* **Play-Bow (Mentor Rescue Cue / Goofball):** `torso pitch = +0.38 rad`, front legs splayed forward, `tail wag = 14 Hz`.
* **Pointing at Whimper (Mentor Dog):** Stops moving, smoothly slerps yaw toward stray node bearing, perks ears `+0.4 rad`, lifts `legFL.rotation.x = -0.85 rad`.

---

## 5. Spatial Web Audio Synthesizer (`SpatialAudio.js`)

Unlock `AudioContext` on the first user pointer/key gesture. Generate all game audio procedurally (zero external `.mp3`/`.wav` dependencies):

### 5.1 Screen-Space Stereo Listener (Critique C1 Fix)
```js
// Update every frame — position follows player, orientation locks to camera screen axes!
const ctx = this.audioCtx;
ctx.listener.positionX.value = playerPos.x;
ctx.listener.positionY.value = playerPos.y + 2.0;
ctx.listener.positionZ.value = playerPos.z;

// Camera looks toward -Z (north) in world space:
ctx.listener.forwardX.value = 0;
ctx.listener.forwardY.value = -0.5;
ctx.listener.forwardZ.value = -0.866;
ctx.listener.upX.value = 0;
ctx.listener.upY.value = 0.866;
ctx.listener.upZ.value = -0.5;
```

### 5.2 Procedural Sound Recipes
* **Gentle Stray Whimper (Spatialized via `PannerNode`, `panningModel: 'HRTF'`, `refDistance: 5`, `maxDistance: 32`, `rolloffFactor: 1.4`):**
  * Dual detuned `triangle` + `sine` oscillators sweeping softly from `560 Hz → 640 Hz → 430 Hz` over `0.42s`, passed through a `BiquadFilterNode` (`lowpass`, `1150 Hz`) with a soft attack/release ADSR envelope (`0.08s / 0.25s`). Warm, wistful, never piercing.
* **Bush Rustle:** Short `0.25s` white-noise buffer filtered through a sweeping `bandpass` (`900 Hz → 1600 Hz`).
* **Training Clicker (*Lead & Mirror*):** Crisp dual-impulse `1800 Hz` + `3200 Hz` high-Q ping (`0.035s`) — unmistakable tactile satisfaction.
* **Sponge Scrub / Water Splash:** Bandpass-filtered pink noise modulated by cursor speed; wet shake triggers rhythmic low-pass noise bursts.
* **Coin / Trait Unlock Chime:** Ascending pentatonic triad (`C5 → E5 → G5 → C6`) using soft sine + bell harmonics.

---

## 6. Mini-Game Technical Specifications

1. **Read & Toss (`ReadAndToss.js`):**
   * Raycast mouse onto horizontal plane at `y = terrainY` to place target reticle.
   * Parabolic ballistic preview rendered via a 16-point `THREE.Line` or dot-chain (`y(t) = y0 + vy*t - 0.5*g*t^2`).
   * Evaluate landing distance `d` to stray: `d < 3.5` = Spook (`+25% Startle`), `3.5 <= d <= 7.5` = Comfort Hit (`+25% Calm`, stray trots to treat mesh and eats).
   * Pressing `Q` triggers Mentor Dog Play-Bow (`cooldown: 6s`), temporarily shrinking Spook radius `3.5 → 2.2` and adding `+12% Calm`.
2. **Scrub, Pluck & Dodge (`ScrubPluckDodge.js`):**
   * Spawns 5 mud spots + 2 burrs mapped to 2D overlay coordinates synced to the 3D dog's screen projection (`vector.project(camera)`).
   * Track pointer velocity `v = hypot(dx, dy) / dt`. Scrubbing accumulates suds cleanly at any velocity; dragging a burr advances pluck progress ONLY while `v < 260 px/s` (exceeding threshold triggers dog squirm animation and resets that burr 30%).
   * Rinse triggers 2 telegraphed shakes (`earTwitch` visual + audio cue for `0.75s`, followed by `0.45s` hit window for `Space` Towel Shield).
3. **Bowl Balance (`BowlBalance.js`):**
   * Simulated spring-damper seesaw angle `theta` driven by `(currentGrams - targetGrams)`.
   * Holding `Space`/`LMB` increases `currentGrams` at `75 g/s` and emits falling kibble particles into the 3D bowl.
   * Releasing within `±12%` of `targetGrams` triggers "Balanced Pour" (`0.7×` kibble consumed).
4. **Lead & Mirror (`LeadAndMirror.js`):**
   * State cycle: `CUE_WAIT` → `MENTOR_DEMO (1.0s)` → `RESCUE_MIRROR_RING (1.6s shrinking ring)` → `EVALUATE`.
   * Random `35%` chance per beat of a fluttering butterfly mesh crossing between the dogs, briefly pausing/jittering the ring speed so players read the actual ring rather than blind-tapping.
   * Green clicker window: normalized ring radius `∈ [0.18, 0.36]` (widened to `[0.12, 0.42]` with *Brass Training Whistle*).
5. **Bank-Shot Fetch (`BankShotFetch.js`):**
   * 3D ball physics with gravity `g = 22`, ground bounce restitution `0.58`, and Sanctuary Fence AABB reflection (`vx = -vx * 0.85` or `vz = -vz * 0.85`).
   * Track flags `hitFence` and `hitRamp` on the thrown ball; when a dog retrieves it, compute `enrichment = 15 * (1 + hitFence + hitRamp)`.

---

## 7. Save Schema (`SaveSystem.js` — `localStorage`)

Auto-save every time the player sleeps at the cabin, completes a rescue, or buys an upgrade (`key: "pawstead_save_v1"`):
```json
{
  "version": 1,
  "day": 1,
  "timeOfDay": 420,
  "coins": 120,
  "reputation": 0,
  "charm": 2,
  "mentorDog": {
    "name": "Milo",
    "breed": "golden_mentor",
    "unlockedTraits": ["calm_soul", "gentle_play"],
    "gear": { "scentBandana": false, "trainingWhistle": false }
  },
  "inventory": { "kibble": 6, "jerkyTreats": 5, "shampoo": 2, "berries": 0, "herbs": 0, "timber": 3, "biscuits": 0 },
  "sanctuaryDogs": [],
  "markedDens": [],
  "adoptedHistory": [],
  "placedUpgrades": [
    { "id": "kennel_starter_1", "type": "wooden_kennel", "x": 8, "z": -62 },
    { "id": "kennel_starter_2", "type": "wooden_kennel", "x": 14, "z": -62 }
  ],
  "yardExpanded": false
}
```

---

## 8. Phased Vertical Slice Build Roadmap (Milestones M1–M6)

Build and verify one milestone at a time—never leave the game in an unplayable state:

| Milestone | Scope & Deliverables | Acceptance Criteria |
| :--- | :--- | :--- |
| **M1: World & Movement** | `Renderer`, `WorldBuilder` (180×180 terrain + creek + bridge), `FoliageInstancer`, `BuildingFactory`, `PlayerController`, `CameraRig`, `CollisionGrid`, `DayNightCycle` | Walk seamlessly across all 4 regions at 60 FPS (<65 draw calls), smooth sliding collision, crisp player-tracking shadows, Shift crouch visibly slows & lowers stance. |
| **M2: Mentor Dog & Whimper Tracking** | `DogMeshFactory` (all 6 breeds), `DogAI`, `SpatialAudio`, `StrayManager`, Compass HUD | Milo follows you, stops and points toward hidden strays; stereo screen-space whimpers + 3D amber ripple rings lead you to `S1`; sprinting flushes stray, crouching lets you approach. |
| **M3: Rescue & Bath Mini-Games** | `MiniGameHost`, `ReadAndToss`, `ScrubPluckDodge`, full-kennel `Mark Den` flow | Complete a full stray rescue with parabolic throws + `Q` Mentor Play-Bow, walk stray home, scrub mud, slow-pull burrs, and block wet shake with `Space` towel shield. |
| **M4: Meal Prep, Mentor Training & Fetch** | `BowlBalance`, `LeadAndMirror`, `BankShotFetch`, Foraging pickups | Forage Berries/Herbs/Timber, balance a kibble bowl with topper bonus, cure a stray's negative habit via 3-hit *Lead & Mirror*, bounce a ball off the fence/ramp in yard. |
| **M5: Economy, Shops, Daycare & Building** | `EconomySystem`, `VillagerManager`, `SanctuaryBuilder`, `ShopModal`, `DailyLedger` | Barnaby drops off Daycare dog on Day 1, buy supplies & upgrades in Willowbrook Village, place new kennels/fountain on yard grid, complete Bark Board jobs, craft biscuits. |
| **M6: Adoption Payoff, Polish & Save** | Adoption matchmaking cards, persistent village dog walkers, Day 1 guided beat, `SaveSystem`, audio mute toggle | Adopt out a mentor-trained dog for multiplied payout, sleep to view Daily Ledger, reload browser to verify `localStorage` persistence, spot adopted dog walking in town next day! |
