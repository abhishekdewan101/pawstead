# PAWSTEAD — Multi-Agent Design Review & Simulated Playtest Critique

Before locking the final Game Design Document and Technical Architecture, the v2 prototype concept was stress-tested by a **5-Agent Design Review Council**. Each specialist imagined playing through Days 1–10 in a browser (desktop mouse + laptop trackpad + muted/headphones modes) and flagged every gameplay friction point, economy exploit, WebGL bottleneck, and emotional disconnect.

---

## Council Roster

1. **Agent A — Cozy Game UX & Pacing Lead** (Focus: chore fatigue, loop cadence, emotional safety, mid-game scaling)
2. **Agent B — Systems & Economy Designer** (Focus: faucets/sinks, Day 1–3 cashflow, trait exploits, softlock prevention)
3. **Agent C — Audio & Game Feel Director** (Focus: Web Audio spatialization, trackpad ergonomics, body-language telegraphing, accessibility)
4. **Agent D — Three.js / WebGL Technical Architect** (Focus: draw calls, shadow maps, 180×180 seamless map performance, procedural dog readability)
5. **Agent E — First-Time Playtester Advocate** (Focus: first 90 seconds onboarding, spatial wayfinding, control friction, frustration points)

---

## Detailed Critique & Resolution Matrix

### 1. Agent A — Cozy Game UX & Pacing Lead

#### Critique A1: Mini-Game Fatigue When Scaling from 2 Dogs to 6+ Dogs
> **Simulated Playtest (Day 7 Morning):** *"I loved playing Scrub-Pluck-Dodge, Bowl Balance, and Lead & Mirror on Day 2 when I had 1 rescue dog. By Day 7, I have 5 rescues and 2 daycare dogs. Doing 5 Bowl Balances, 3 Baths, and 5 Mentor Sessions every morning takes 6+ minutes of real time—before I even leave my yard to explore! The cozy sanctuary turned into Overcooked."*

* **Root Cause:** Linear per-dog chore scaling against a fixed day clock.
* **Adopted Fix (Baked into Final GDD §4 & §5):**
  1. **Frequency Separation:** Baths (*Scrub, Pluck & Dodge*) are only required on initial stray rescue arrival and after muddy/rainy events—not daily.
  2. **Batch Prep & Automation Upgrades:** *Bowl Balance* upgrades into **Pack Batch Pouring** (one slightly heavier scale session preps all bowls at once), and buying the **Gravity Feeder** + **Stone Rainwater Fountain** automates baseline food/water so *Bowl Balance* shifts to an optional high-reward "Gourmet Topper" boost.
  3. **Station Upgrades Shorten Rounds:** Upgrading the Wash Tub adds a warm-water sprayer that clears mud patches 40% faster, keeping every task tactile without ever turning it into a dull single-click button.
  4. **Time Pause During Mini-Games:** The in-game day clock pauses cleanly during mini-games and shop menus so players never feel punished for savoring a care session.

#### Critique A2: Heartbreak & Wasted Effort When Finding a Stray with Full Kennels
> **Simulated Playtest (Day 3 Afternoon):** *"I tracked a faint whimper all the way past the Old Mill, spent 30 seconds carefully coaxing a shy terrier with treats, hit 100% Calm—and THEN got a popup saying 'No open kennels!' That feels awful."*

* **Adopted Fix (Baked into Final GDD §3.3):**
  * If all kennels are occupied when you approach a stray, the prompt shifts smoothly to **"Befriend & Mark Den"**.
  * Completing a quick 1-round treat toss builds **50% Pre-Trust** and pins a cozy paw-den marker on the HUD compass. The stray stays tucked safely at that spot across days so the moment you adopt out a dog or build a new kennel, you can walk straight back and finish the rescue effortlessly.

#### Critique A3: Empty-Feeling Adoptions
> **Simulated Playtest (Day 4 Evening):** *"I spent 3 days rehabilitating Biscuit, teaching him Calm Soul with my mentor dog, and matching him to Barnaby the Baker. If he just disappears into a number, I'll feel sad rather than proud."*

* **Adopted Fix (Baked into Final GDD §7.3):**
  * Adopted dogs persist in the open world! The following morning, Barnaby strolls through Willowbrook Village Square with Biscuit trotting happily at his heel wearing a new color-matched collar. Clicking them triggers a joyful greeting bark and occasional bonus tip coins.

---

### 2. Agent B — Systems & Economy Designer

#### Critique B1: Days 1–2 Cash Crunch vs. Slow First Adoption
> **Simulated Playtest (Days 1–2):** *"Rescuing a stray, curing its street habit, and training a mentor trait takes 2–3 days. Meanwhile, the player needs kibble, rescue treats, and wants to buy their first Extra Kennel quickly so they feel progression. Without an early cash anchor, Day 2 feels broke."*

* **Adopted Fix (Baked into Final GDD §6 & `04_DATA_TABLES_AND_BALANCING.json`):**
  * **Guaranteed Day 1 Daycare Booking:** Barnaby the Baker drops off his cheerful Corgi ("Pip") at 08:00 AM on Day 1 for **Doggy Daycare** (+45 Coins at pickup).
  * **Tuned Starting Kit:** 120 Coins, 6 Kibble, 5 Rescue Treats, 2 Oat Shampoo, 3 Timber.
  * **First Kennel Milestone:** Costs **85 Coins + 6 Timber**. With Day 1 Daycare (+45c) + 1 Bark Board errand (+30c) + 3 foraged Timber logs in Whispering Woods, players cleanly afford their first Extra Kennel by Day 2 afternoon without grinding.

#### Critique B2: Trait Farming Exploit in Lead & Mirror
> **Simulated Playtest (Day 2):** *"What stops me from running Lead & Mirror 4 times back-to-back on the same stray on Day 1, stacking 3 positive traits immediately, and flipping it for 210 Coins before sunset?"*

* **Adopted Fix (Baked into Final GDD §4.4):**
  * Each dog has a **Daily Focus Meter** allowing **1 Mentor Training Session per day**.
  * Feeding a dog a **Wild Berry Gourmet Topper** via *Bowl Balance* grants **+1 Bonus Focus**, rewarding players who forage and cook with a 2-session training day—creating a tight mechanical bridge between Exploration → Meal Prep → Mentor Training → High-Value Adoption.

#### Critique B3: Economy Softlock Edge Case
> **Simulated Playtest:** *"What if a careless player spends all their coins on decorative string lights, wastes all treats missing throws in Read & Toss, and wakes up with 0 Coins and 0 Kibble?"*

* **Adopted Fix (Baked into Final GDD §6.3):**
  * **Zero-Cost Foraging Respawn:** Berries, Herbs, and Timber respawn daily across the woods and creek. 2 Berries + 1 Herb craft free Homemade Biscuits (usable as both Rescue Treats and Meal Substitute) at the cabin table.
  * **Community Safety Net:** If the player wakes up with `< 10 Coins` AND `0 Kibble`, Barnaby leaves a free **"Day-Old Bakery Biscuits" Care Basket** (4 Kibble + 3 Treats) at the Adoption Gate with a warm note.

---

### 3. Agent C — Audio & Game Feel Director

#### Critique C1: Broken Stereo Panning in 3/4 Isometric Camera
> **Simulated Playtest (Headphones):** *"In Three.js, if you attach Web Audio's `AudioListener` orientation to the player avatar's facing direction, walking south toward the camera reverses Left and Right audio relative to the screen! A whimper on the left edge of my monitor plays in my right ear—totally disorienting."*

* **Adopted Fix (Baked into Technical Architecture §5):**
  * Keep the `AudioListener` **position** synced to the player character `(player.x, 2, player.z)`, but lock its **forward/up orientation vectors to the camera's screen-space axes**! Left on screen is ALWAYS left ear; right on screen is ALWAYS right ear.

#### Critique C2: Muted Players & Mono Laptop Speakers
> **Simulated Playtest (Muted MacBook):** *"Half of browser players won't have headphones on, or will play muted at a desk. If stray discovery relies exclusively on audio whimpers, muted play is broken."*

* **Adopted Fix (Baked into Final GDD §3.2):**
  * **Tri-Modal Whimper Tracking:** Every stray audio pulse simultaneously emits:
    1. **Directional Stereo Web Audio Synth** (warm, gentle harmonic whimper/sigh + subtle leaf rustle—never harsh or distressed).
    2. **3D Diegetic Acoustic Ripple Rings** (soft translucent warm-amber rings expanding outward from the bush/log, visible through foliage canopy at `<= 28` units).
    3. **Personal Mentor Dog Pointing Pose** (stops, perks ears, rotates snout directly along the bearing vector toward the nearest hidden stray, and raises one front paw).

#### Critique C3: Trackpad-Friendly Tactile Mini-Games
> **Simulated Playtest (Laptop Trackpad):** *"Click-and-drag scrubbing across a dog AND right-clicking to throw treats feels terrible on a laptop trackpad."*

* **Adopted Fix (Baked into Final GDD §4):**
  * **Zero Right-Click Requirements** across the entire game.
  * *Scrub, Pluck & Dodge:* Moving the cursor over mud automatically scrubs in "Sponge Mode" (no tiring click-hold required); only Burr Plucking uses a gentle click-and-slow-pull; `Space` triggers the Towel Shield on wet shakes.
  * Full **Keyboard + Mouse/Trackpad Parity** documented for every mini-game.

---

### 4. Agent D — Three.js / WebGL Technical Architect

#### Critique D1: Draw-Call Explosion on a 180×180 Open World
> **Simulated Stress Test:** *"Placing 350 low-poly pines, 500 grass tufts, 160 fence posts, 80 boulders, and 60 berry bushes as individual `THREE.Mesh` objects creates 1,100+ draw calls—causing frame drops on laptops and Safari/Chrome integrated GPUs."*

* **Adopted Fix (Baked into Technical Architecture §2.2):**
  * All repeated static scenery MUST use `THREE.InstancedMesh` grouped by shared geometry + material (approx. 12 instanced batches total for the entire world), keeping total scene draw calls **below 65** at a locked 60 FPS.

#### Critique D2: Blurry / Shimmering Shadows Across 180×180 Units
> **Simulated Render Inspection:** *"Stretching one `2048×2048` shadow map across a 180-unit map yields ~11 pixels per meter—ugly jagged blocks on small dogs."*

* **Adopted Fix (Baked into Technical Architecture §2.3):**
  * **Player-Tracking Texel-Snapped Shadow Frustum:** The key `DirectionalLight` orbits a tight `46 × 46` unit orthographic shadow box centered on the player, snapped to shadow-map texel increments each frame so shadows stay razor-sharp around the player and dogs with zero edge shimmering.

#### Critique D3: Visual Readability of Procedural Low-Poly Dogs
> **Simulated Isometric View:** *"From 28 units up, two brown low-poly boxes look identical. Players won't bond with their dogs or read stray body language in Read & Toss."*

* **Adopted Fix (Baked into Technical Architecture §4):**
  * Parameterized **Silhouette-First Dog Rig** (`createDogMesh(breedConfig)`): exaggerated breed proportions (Corgi ultra-short legs + big pointed ears; Husky tall stance + curled tail; Pug compact round torso + dark face mask; Golden Mentor bright red bandana).
  * **High-Contrast Body-Language Poses:** During *Read & Toss*, exaggerated animation states make reading the dog unmistakable from camera height:
    * *Tense:* body lowered, ears pinned flat backward (`-0.8 rad`), tail tucked between legs.
    * *Curious:* head tilted `22°`, ears perked forward, slow tail sway.
    * *Play-Bow (Mentor Dog):* front torso pitched down `30°`, hind raised, fast happy tail wag!

---

### 5. Agent E — First-Time Playtester Advocate

#### Critique E1: Minute-One Overwhelm on a Large Open Map
> **Simulated Fresh Start:** *"If the game drops me into a huge 180×180 map with 5 mini-games, 4 regions, a mentor dog, foraging, and shops all open at once, I won't know what to do first."*

* **Adopted Fix (Baked into Final GDD §8 — Guided Day 1 "First Paws" Arc):**
  * **Beat 1 (0:00–0:45):** Name your Personal Mentor Dog (default *Milo*) → gentle pet → Barnaby arrives at the front gate with Daycare dog *Pip* (teaches *Bowl Balance* with a single bowl).
  * **Beat 2 (0:45–2:15):** A guaranteed gentle whimper pulses just **22 units north** of the sanctuary gate (`Node S1`). Milo perks his ears and points up the trail, naturally guiding the player into their first *Whimper Tracking* + *Read & Toss* rescue without a single modal tutorial wall.
  * **Beat 3 (2:15–3:45):** Walk the muddy stray back into the yard → wash tub sparkles gently (*Scrub, Pluck & Dodge*) → Milo cues a play-bow on the training lawn (*Lead & Mirror* first trait progress).
  * **Beat 4 (3:45–4:30):** Pick up Daycare coins from Barnaby, stroll east down the cobblestone lane to Willowbrook Village to browse Oak & Hammer upgrades, and sleep at the cabin to see the Day 1 Ledger.

#### Critique E2: Wayfinding on a Seamless 180×180 World
> **Simulated Exploration (Day 2):** *"Once I wander deep into Whispering Woods chasing a stray, how do I find my way back to the Sanctuary or the Village without getting disoriented?"*

* **Adopted Fix (Baked into Final GDD §2.2 & Visual Reference `02`):**
  * **Environmental Sightlines:** Distinct path materials (Cobblestone = Village, Warm Dirt = Woods/Creek, Wooden Lantern Posts = Sanctuary perimeter), plus tall landmarks visible at a glance (Sanctuary Chimney Smoke, Village Clock/Fountain Plaza, Old Mill Waterwheel).
  * **Compact Diegetic Compass Ribbon:** Top-center minimal ribbon showing `N / E / S / W` plus subtle icons for Sanctuary Home, Village Square, Marked Stray Dens, and active Bark Board quests.

---

## Summary of Design Sign-Off
All **5 Council Agents** approved the revised architecture once the 12 resolutions above were integrated into `02_FINAL_GAME_DESIGN_DOCUMENT.md`, `03_TECHNICAL_ARCHITECTURE_AND_BUILD_GUIDE.md`, and `04_DATA_TABLES_AND_BALANCING.json`.
