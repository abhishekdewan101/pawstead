# PAWSTEAD — Final Game Design Document (v3.0 — Council-Approved)

> **Elevator Pitch:** *Stardew Valley* meets *Animal Crossing* in a cozy, sunlit low-poly 3D village where you and your loyal **Personal Mentor Dog** roam a seamless open countryside, track hidden strays by ear and pawprint, rehabilitate them through inventive tactile mini-games, teach them good habits through dog-to-dog mentorship, and match them with loving villagers who walk them through town.

---

## 1. Core Design Pillars

1. **Cozy Routine, Zero Grim Fail-States:** Dogs never die, starve permanently, or get euthanized. Low care results in mud, restlessness, or slower trust—easily restored with warmth and attention.
2. **Your Dog Is Your Partner:** Your Personal Mentor Dog is a permanent co-protagonist who tracks whimpers in the wild, calms frightened strays during rescues, and actively teaches positive traits to rescues back at the yard.
3. **Every Interaction Is Tactile & Inventive:** No "walk up, press E, done" chores. Rescuing, bathing, meal prep, mentoring, and playing each feature a crisp 10–25 second physical mini-game designed for both mouse/trackpad and keyboard—with upgrades that reduce repetition at scale without stripping away charm.
4. **Seamless Living World:** One continuous `180 × 180` Three.js world with zero loading screens, audio-first stray discovery, daily forageables, and villagers who visibly walk the dogs you adopt out.

---

## 2. World Architecture (Seamless 180 × 180 Open Map)

*(See `visual_references/02_world_map_blueprint.png` for exact Three.js coordinates.)*

### 2.1 Four Connected Regions
| Region | World Coordinates | Biome & Visual Signature | Gameplay Role |
| :--- | :--- | :--- | :--- |
| **1. Sanctuary Homestead** | `X: [-26, +40]`, `Z: [-72, -18]` | Sunlit meadow lawn, timber fence, smoking cabin chimney, flowerbeds | Home base: Sleep/Save, Craft Bench, Wash Tub, Meal Prep Bench, Kennels, Training Lawn, Adoption Gate, Tier-2 East Yard Expansion |
| **2. Willowbrook Village** | `X: [+42, +84]`, `Z: [-30, +24]` | Cobblestone plaza, stone fountain, half-timbered cottages with colorful awnings | Economy hub: *Paws & Provisions* (supplies), *Oak & Hammer* (sanctuary builds), *Barnaby's Bakery* (daycare & safety net), *Bark Board & Craft Stall* |
| **3. Whispering Woods** | `X: [-45, +75]`, `Z: [+22, +86]` | Layered low-poly pine canopy, winding dirt trails, hollow logs, mossy boulders, northern ridge | Primary stray hiding grounds (`S1–S4, S11`), rich forage clusters (Wild Berries, Fallen Timber) |
| **4. Creekside & Old Mill** | `X: [-86, -28]`, `Z: [-75, +45]` | Sparkling low-poly stream, arched wooden footbridge, turning waterwheel mill barn, hay bales | Secluded hiding spots for shy/senior strays (`S5–S7, S10, S12`), Soothing Herbs along the banks |

### 2.2 Time, Weather & Day Pacing
* **Real-Time Length:** ~4.5 minutes per in-game day (`07:00` → `21:00`).
* **Smart Clock Pause:** Time automatically pauses during all 5 tactile mini-games, Shop/Build menus, and Adoption dialogues so players never feel rushed.
* **Dynamic Lighting Arc:** Crisp warm Morning (`#FFF4D8`) → Bright Midday (`#FFFFFF`) → Rich Golden Hour (`#FFB067`) → Cozy Lantern-Lit Dusk (`#52669E` with warm `#FFCF70` point lights turning on automatically at `18:30`).
* **Light Weather (Stretch/Day 3+):** Occasional "Sunshower" mornings make wild trails muddy (increasing stray muddiness and boosting Herb growth) without harsh darkness.
* **Wayfinding:** Cobblestone vs. dirt trail colors, tall sightline landmarks (cabin smoke, village fountain, mill wheel), and a minimal top-center compass ribbon showing Home, Village, and Marked Stray Dens.

---

## 3. Personal Mentor Dog & Whimper-Tracking Discovery

### 3.1 Your Personal Mentor Dog (Default Name: *Milo*)
* **Permanent Companion:** Named during Day 1 intro; never adopted out, never needs adoption upkeep (eats automatically from your cabin bowl).
* **Field Partner Abilities:**
  * **Alert & Point:** Within `32 units` of a hidden stray (expandable to `44 units` with the *Scent-Tracker Bandana*), Milo halts, perks his ears, raises one front paw, and points his snout directly along the bearing to the stray while letting out a soft attentive *"boof"*.
  * **Calming Play-Bow (`Q` in Rescue):** During *Read & Toss*, cueing Milo makes him drop into a friendly play-bow near you—shrinking the stray's Startle zone by 30% and granting +12% passive Calm.
  * **Bark Board Sniffer:** Tracks lost villager items during odd-job quests.
* **Pack Mentor Abilities:**
  * Starts with **2 Core Mentor Traits**: *Calm Soul* (cures *Skittish*) and *Gentle Play* (cures *Leash-Puller* / *Barky*).
  * Unlocks **3 Advanced Mentor Traits** as your Sanctuary Reputation rises: *House-Trained* (Rep Lv 1), *Trail Buddy* (Rep Lv 2), and *Trick Star* (Rep Lv 3).

### 3.2 Audio-First "Whimper & Track" Discovery (Tri-Modal)
Strays spawn dynamically each morning across 12 curated hiding nodes (`S1–S12`: hollow logs, hay bales, berry thickets, village back-porches). Up to 3 strays populate the map daily (Node `S1` is guaranteed on Day 1 for guided onboarding).

1. **Spatialized Web Audio Cue (Headphone-Accurate):** Within `30 units`, procedural formant synthesis plays a gentle, curious whimper/sigh every 3.5–5 seconds alongside subtle foliage rustles. Stereo panning is locked to **camera screen-space** (not character facing) so left-on-screen always plays in the left ear.
2. **Visual Acoustic Ripples (Muted-Friendly):** Each audio pulse spawns 2 translucent amber concentric rings expanding gently in 3D space from the hiding spot, plus faint pawprints along adjacent dirt patches.
3. **Approach Physics:**
   * **Running** (`WASD` default speed `7.5 u/s`) within `10 units` of a bush startles the stray, flushing it to an adjacent hiding node `15–20 units` away (never despawning permanently!).
   * **Crouching / Soft-Walk** (`Shift`, speed `3.4 u/s`) lets you slip within `8 units`, visually spot the stray peeking out, and smoothly transition camera focus into **Read & Toss**.

### 3.3 Full-Kennel Graceful Handling ("Befriend & Mark Den")
If all sanctuary kennels are full when you find a stray, you are never punished with wasted travel:
* You can toss 1 treat to **Befriend & Mark Den**—locking **50% Starter Trust** and pinning a golden paw icon on your compass.
* The stray safely nests at that spot across days until you build a new kennel or complete an adoption, letting you return and finish the leash-walk home in seconds.

---

## 4. The 5 Inventive, Tactile Mini-Games

*(See `visual_references/04_minigames_and_hud_wireframes.png` for exact layouts and controls.)*

### 4.1 *Read & Toss* (Stray Rescue — In-World 3D)
* **Loop:** Camera frames you, your Mentor Dog, and the hidden stray. You must fill **Calm/Trust to 100%** before **Startle hits 100%**.
* **Live 3D Body Language Reading:**
  * *Pinned Ears + Crouched Stance (Tense):* Do NOT step forward; wait or press `Q` for Mentor Dog's play-bow.
  * *Head Tilt + Perked Ears (Curious):* Ideal moment to toss a treat!
* **Mechanics:** Aim with mouse cursor (or Arrow keys); hold and release `Left-Click` (or `Space`) to arc a parabolic treat throw.
  * Land inside the **Green Comfort Ring** (`3.5–7.5 u` from stray) → stray trots out to eat (`+22–35% Calm`, higher with Jerky Treats).
  * Land inside the **Red Personal Space Ring** (`< 3.5 u`) → startles stray (`+25% Startle`).
  * Land outside ring → wasted treat.
* **Finish:** At `100% Calm`, approach slowly and slip on the leash; the rescued dog trots beside you and Milo all the way back to the Sanctuary gate.

### 4.2 *Scrub, Pluck & Dodge* (Wash Tub Grooming)
* **Frequency:** Required on rescue arrival (strays arrive muddy/burr-tangled) and after rainy/mud-magnet days—NOT daily, preventing chore bloat.
* **Phase 1 — Scrub Mud:** Camera dollies smoothly to the wooden wash tub. Sweep cursor over dark mud decals (no death-grip hold required) to build white foamy suds until all patches are lathered.
* **Phase 2 — Slow-Pull Burrs:** Click-and-pull tangled burrs outward at a **gentle speed**. Pulling too fast makes the dog squirm and snaps the burr back; smooth slow pulls pop them cleanly with a chime.
* **Phase 3 — Rinse & Wet-Shake Dodge:** Rinse suds away; watch the dog's **ear-twitch + shoulder hunch telegraph** (~0.8s warning), then tap `Space` (or click Towel) on beat to raise the towel shield, blocking the splash for a **Sparkling Clean (+15% Wellness)** bonus!
* **Upgrade Relief:** *Deluxe Warm-Water Tub* increases scrub radius by 40% and widens the Towel Shield beat window.

### 4.3 *Bowl Balance* (Meal Prep & Dietary Toppers)
* **Location:** Sanctuary Meal Prep Bench (contains a physical low-poly tipping balance scale).
* **Phase 1 — Precision Pour:** Hold `Left-Click` or `Space` to pour kibble into the left bowl; the scale beam tips dynamically. Release inside the **Green Target Weight Zone** (varies by small/medium/large dog breed) to stretch your supply (**saves 30% kibble** via precision portioning).
* **Phase 2 — Foraged Dietary Toppers:** Click or press `1–3` to drop 1–2 foraged toppers matched to the dog's dietary quirk:
  * `[1] Wild Berries` → **+1 Bonus Focus** (unlocks a 2nd Mentor Training session today!).
  * `[2] Soothing Herbs` → Satisfies *Sensitive Belly* quirk (+20% Wellness).
  * `[3] Pumpkin / Homemade Biscuit` → Satisfies *Picky Eater* quirk (+15% Trust).
* **Mid-Game Scaling:** Purchasing the **Gravity Feeder** automatically satisfies baseline daily hunger for all dogs; *Bowl Balance* then becomes an optional high-reward **Pack Batch Gourmet Prep** (one pour feeds the whole pack a bonus topper meal!).

### 4.4 *Lead & Mirror* (Mentor Dog Trait Transfer)
* **Location:** Sanctuary Training Lawn (1 session per dog per day; 2 with Berry Topper).
* **Purpose:** Your Personal Mentor Dog teaches one of their known Mentor Traits to a rescue dog—either **curing a negative street habit** (e.g., *Skittish* → *Calm Soul*) or **adding a high-value positive trait** (*Trail Buddy*, *Trick Star*).
* **Mechanics (Call-and-Response Rhythm):**
  1. Press `1`, `2`, or `3` to cue your Mentor Dog to demonstrate a behavior (*Sit*, *Play-Bow*, *Spin/Heel*).
  2. Watch the rescue dog's **Attention Ring** contract around them as they imitate your Mentor Dog.
  3. Occasionally a **Distraction** (a fluttering low-poly butterfly or distant bird chirp) drifts past, briefly wobbling the ring.
  4. Press `Space` / `Left-Click` to **fire the Clicker + toss a treat** inside the green mirror window!
  5. Landing **3 clean clicker hits** in a session grants +50% Trait Mastery (2 sessions = permanent trait unlock; 1 session with the *Brass Training Whistle* upgrade).

### 4.5 *Bank-Shot Fetch* (Yard Enrichment & Cross-Dog Bonding)
* **Location:** Anywhere inside the fenced Sanctuary Yard.
* **Mechanics:** Aim and charge a physics-based tennis ball throw with realistic bounce/friction.
  * Direct catch = `+15% Enrichment`.
  * **Bank-Shot** off the wooden fence or rolling over the **Agility Ramp** = `2× Enrichment` (`+30%`) + joyful multi-dog chase!
  * Drawing your Mentor Dog and a Shy Rescue to chase the same ball passively builds **Pack Trust (+10%)**.

---

## 5. Dog Generation, Personalities & Trait Matrix

Every rescued stray is procedurally assembled from:
* **6 Visual Breeds** (see `04_DATA_TABLES_AND_BALANCING.json` & `visual_references/05_palette_and_procedural_rig_spec.png`): *Golden Retriever (Mentor)*, *Scruffy Terrier*, *Corgi*, *Spotted Mutt*, *Arctic Husky*, *Senior Pug*.
* **5 Personality Archetypes:**
  1. **Goofball:** High play drive; 1.5× Enrichment from *Bank-Shot Fetch*; occasional mud magnet.
  2. **Shy Bean:** Arrives with low Trust (25%) and *Skittish*; heals rapidly when paired with a cozy covered kennel and Milo's *Calm Soul*.
  3. **Foodie:** Gains double Trust from *Bowl Balance* toppers; easiest to coax in *Read & Toss*.
  4. **Zoomie Gremlin:** Energetic; boosts nearby dogs' Enrichment passively; craves Agility Ramp.
  5. **Senior Napper:** Calm, zero mess, loves soft beds and gentle brushing; high adoption bonus with quiet villagers.
* **Street Habits (Negative — Cured by Mentor Dog) → Adoptable Traits (Positive — Taught by Mentor Dog):**
  * *Skittish* → cured into **Calm Soul** (`+45%` adoption value)
  * *Leash-Puller* → cured into **Trail Buddy** (`+40%` adoption value)
  * *Barky* → cured into **Gentle Play** (`+35%` adoption value)
  * *Food-Guarding* → cured into **House-Trained** (`+40%` adoption value)
  * Bonus Advanced Trait: **Trick Star** (`+55%` adoption value)

---

## 6. Balanced 5-Stream Economy (Faucets, Sinks & Progression)

*(See `visual_references/03_economy_and_core_loop_diagram.png` and `04_DATA_TABLES_AND_BALANCING.json`.)*

### 6.1 Five Income Faucets
1. **Doggy Daycare (Early Cash Anchor):** Morning drop-offs from villagers (`40–65 Coins/day`). Guaranteed booking on Day 1 so players always have income while rescuing/rehabbing their first stray.
2. **Adoption Stipends (Primary Payday):**
   `Payout = BaseStipend (70c) × WellnessFactor (0.8–1.25) × TraitMultiplier (1.0–2.4) × MatchBonus (1.0 or 1.35)` → ranges from **~75 Coins** (basic clean dog) up to **220+ Coins** (mentor-trained Perfect Match!).
3. **Village Bark Board Odd Jobs (Active Exploration Quests):** 2 daily rotating tasks (`+25–50 Coins` + Reputation), e.g., *"Use Milo to sniff out Carpenter Hal's lost hammer near the Creek"* or *"Deliver 3 Wild Berries to Barnaby's Bakery"*.
4. **Crafted Goods Market Stall (Forage → Coins):** Craft excess Berries & Herbs at your Cabin Table into Homemade Biscuits (`18 Coins` at stall) or Soothing Oat Wash (`24 Coins` at stall), or keep them to slash daily shop expenses.
5. **Gate Donation Box & Mayor Grants (Scaling Passive):** Daily gate donations scale with `Sanctuary Charm` (`5c + 3c × CharmLevel`), plus lump-sum **Town Grants** (`+100c / +200c`) at 2 and 5 total adoptions.

### 6.2 Key Progression Sinks
| Upgrade / Item | Cost | Gameplay Effect |
| :--- | :--- | :--- |
| **Extra Wooden Kennel** | `85 Coins + 6 Timber` | Increases Sanctuary Dog Capacity (`2 → 3 → 4 → 6`) |
| **Agility Ramp** | `60 Coins + 4 Timber` | Unlocks Bank-Shot Fetch 2× multiplier + passive Zoomie enrichment |
| **Scent-Tracker Bandana** | `95 Coins` | Equip on Mentor Dog: extends whimper detection radius `32u → 44u` |
| **Brass Training Whistle** | `110 Coins` | Equip on Mentor Dog: widens *Lead & Mirror* clicker window + 1-session trait mastery |
| **Deluxe Warm Wash Tub** | `120 Coins + 5 Timber` | +40% scrub speed, easier burr pull & shake dodge |
| **Stone Rainwater Fountain** | `140 Coins + 8 Timber` | Automates Hydration for all sanctuary dogs + `+4 Charm` |
| **Gravity Kibble Feeder** | `160 Coins + 6 Timber` | Automates baseline daily feeding; turns *Bowl Balance* into optional Pack Gourmet Boost |
| **String Lights & Flowerbeds** | `70 Coins + 3 Timber` | `+5 Sanctuary Charm` (boosts daily Gate Donation Box) |
| **East Yard Expansion** | `280 Coins + 14 Timber` | Unlocks east paddock; raises max capacity to `10 dogs` |

### 6.3 Anti-Softlock Safeguard
* If `Coins < 10` and `Kibble === 0` at morning wake-up, Barnaby leaves a free **Bakery Care Basket** (`4 Kibble + 3 Treats`) at the Adoption Gate.
* Wild Berries, Herbs, and Timber regenerate across the map every morning.

---

## 7. Adoption Matchmaking & Living Village Payoff

1. **Daily Visitors:** Starting Day 2 afternoon (`14:00–18:30`), 1–2 villagers walk from Willowbrook Village down the cobblestone path to your Adoption Gate.
2. **Clear Preference Cards:** Each visitor displays 2–3 lifestyle icons (e.g., *Maya the Florist: Calm Soul + Gentle Play*; *Leo the Ranger: Trail Buddy + Energetic*; *Grandma Mei: Senior Napper + Calm Soul*).
3. **Adoption Eligibility:** Any rescue dog with `Trust >= 70%`, `Hygiene >= 70%`, and `Hunger >= 50%` can be introduced.
4. **Living World Payoff:** Upon adoption, the villager walks away with their new dog on a leash. On all future days, that specific dog spawns alongside that villager in Willowbrook Village Square!

---

## 8. Guided Day 1 "First Paws" Onboarding & Vertical Slice Scope

### Day 1 Organic Flow (No Text-Wall Tutorials)
1. **07:00:** Name your Personal Mentor Dog (*Milo*). Pet Milo (`E`) to feel responsiveness.
2. **08:00:** Barnaby drops off *Pip* for Daycare at the Adoption Gate → prompts your first **Bowl Balance** meal prep.
3. **10:00:** Faint amber ripple + gentle whimper pulses from **Node S1** just north of the sanctuary fence → Milo perks ears and points → first **Whimper Tracking** + **Read & Toss** rescue!
4. **13:00:** Lead muddy rescue home → wash tub glints softly → first **Scrub, Pluck & Dodge** bath.
5. **15:30:** Milo trots to the Training Lawn → first **Lead & Mirror** mentor session.
6. **18:00:** Barnaby picks up Pip (`+45 Coins`), invites you to visit Willowbrook Village east down the road. Sleep at the Cabin to view the **Daily Ledger**.

### Vertical Slice Definition of Done
A single browser-playable HTML5 + Three.js application containing:
* Full seamless `180 × 180` procedural low-poly map (all 4 regions, `InstancedMesh` foliage, dynamic day/night sky & lanterns, player-tracking shadow map).
* Personal Mentor Dog AI (follow, whimper-point, play-bow rescue assist, mentor demo animations).
* Spatialized Web Audio synthesizer (screen-space stereo whimpers, rustles, footsteps, clicker, splash, chimes) + visual ripple accessibility rings.
* All 5 playable tactile mini-games (*Read & Toss*, *Scrub, Pluck & Dodge*, *Bowl Balance*, *Lead & Mirror*, *Bank-Shot Fetch*).
* Complete economy & progression loop (Foraging, Daycare, Crafting, Bark Board, Village Shops, Sanctuary Placement/Upgrades, Adoption Matchmaking with persistent village dog walkers, and `localStorage` auto-save).
