# PAWSTEAD — Coding Agent Handoff & Implementation Prompt

Use this prompt directly with your preferred coding agent (or follow it step-by-step yourself) alongside `02_FINAL_GAME_DESIGN_DOCUMENT.md`, `03_TECHNICAL_ARCHITECTURE_AND_BUILD_GUIDE.md`, `04_DATA_TABLES_AND_BALANCING.json`, and the `visual_references/` assets.

---

## Copy-Paste System / Build Prompt

> You are building **Pawstead**, a playable HTML5 + Three.js Vertical Slice of a cozy 3D village dog sanctuary game combining *Stardew Valley* and *Animal Crossing*.
>
> ### Non-Negotiable Constraints
> 1. **Zero External Assets:** All 3D models, dogs, buildings, foliage, terrain, UI icons, and audio MUST be generated procedurally in JavaScript using Three.js primitives (`flatShading: true`, `MeshStandardMaterial`, `ACESFilmicToneMapping`) and the Web Audio API.
> 2. **Single Seamless `180 × 180` World:** No loading screens between zones. Build the Sanctuary Homestead (south-center), Willowbrook Village (east), Whispering Woods (north), and Creekside & Old Mill (west) using the exact coordinates in `04_DATA_TABLES_AND_BALANCING.json`.
> 3. **60 FPS Performance Discipline:** Use `THREE.InstancedMesh` for all repeated trees, bushes, rocks, grass tufts, and fence posts (<65 draw calls total). Attach the `DirectionalLight` shadow camera (`46 × 46`, `2048 × 2048`, texel-snapped) to follow the player.
> 4. **Screen-Space Stereo Audio + Accessibility:** Lock Web Audio `AudioListener` orientation to the camera's screen-space axes (NOT the player mesh facing vector) so left-on-screen whimpers always play in the left ear. Always pair audio whimpers with 3D translucent amber ripple rings and Personal Mentor Dog pointing posture for muted play.
> 5. **Personal Mentor Dog:** The player starts with a permanent companion dog (default *Milo*, red bandana) who follows the player, points toward hidden whimpers, performs a calming Play-Bow (`Q`) during rescues, and demonstrates behaviors during *Lead & Mirror* to cure negative street habits and teach positive traits.
> 6. **No "Click-and-Done" Mini-Games:** Implement all 5 tactile mini-games with Mouse/Trackpad + Keyboard parity (zero right-click required) and pause the day clock while inside mini-games:
>    - **Read & Toss** (parabolic treat arc into green comfort ring vs red spook ring; live 3D ear/tail body language; `Q` Mentor Play-Bow; graceful "Befriend & Mark Den" when kennels are full).
>    - **Scrub, Pluck & Dodge** (hover/sweep mud scrubbing, slow-velocity burr pulling, `Space` towel shield on telegraphed wet shake).
>    - **Bowl Balance** (tipping scale hold-to-pour into green weight zone + `[1-3]` foraged dietary toppers).
>    - **Lead & Mirror** (Mentor trick demo → shrinking attention ring with occasional butterfly distraction → `Space`/Click clicker timing, 3 hits per session).
>    - **Bank-Shot Fetch** (physics ball bounce off fence or agility ramp for 2× yard enrichment).
> 7. **Complete Economy & Living Village Loop:** Load all prices, breeds, traits, villagers, and spawn coordinates from `04_DATA_TABLES_AND_BALANCING.json`. Implement Day 1 guided beat (Barnaby's Daycare drop-off + guaranteed `S1` stray), Foraging & Crafting, Village Shops, Sanctuary Yard Build Mode, Adoption Matchmaking with persistent adopted dogs walking in Willowbrook Village the next day, Anti-Softlock Bakery Care Basket, and `localStorage` persistence (`pawstead_save_v1`).
>
> ### Execution Order
> Build incrementally following Milestones **M1 → M6** in `03_TECHNICAL_ARCHITECTURE_AND_BUILD_GUIDE.md`. After each milestone, verify in a headless or live browser that there are zero console errors, frame rate stays smooth, and every acceptance criterion passes before advancing to the next milestone.
