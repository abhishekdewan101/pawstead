# PAWSTEAD — Visual Style Guide (Procedural Cozy Low-Poly 3D)

## Reference Index (Included in This Folder)
1. `01_sanctuary_diorama_reference.png` — Overall lighting, cozy faceted low-poly proportions, wood/grass contrast, and cheerful diorama mood.
2. `02_world_map_blueprint.png` — Authoritative `180 × 180` Three.js coordinate map, creek spline, road/trail network, 12 stray whimper nodes (`S1–S12`), and forage clusters.
3. `03_economy_and_core_loop_diagram.png` — End-to-end loop, 5 income faucets, progression sinks, and 4.5-minute day timeline.
4. `04_minigames_and_hud_wireframes.png` — UI/UX layouts and control parity for all 4 core tactile mini-games.
5. `05_palette_and_procedural_rig_spec.png` — Exact Three.js hex color swatches (biomes, architecture, dog coats, time-of-day lighting) and procedural dog joint hierarchy.

---

## Three.js Material & Lighting Recipe

* **Shading Style:** Flat-shaded low-poly (`flatShading: true` on `MeshStandardMaterial`). Keep geometry triangle counts crisp and intentional (6–8 radial segments on cylinders/cones, detail `0–1` on icosahedrons/dodecahedrons with subtle vertex displacement for organic foliage/rocks).
* **Material Roughness:**
  * Wood, grass, soil, dog fur: `roughness: 0.88`, `metalness: 0.02`
  * Painted roof shingles, cloth bandanas, toys: `roughness: 0.72`, `metalness: 0.05`
  * Creek water & wash-tub surface: `roughness: 0.22`, `metalness: 0.1`, `transparent: true`, `opacity: 0.82`
  * Brass scale / training whistle / lantern glass: `roughness: 0.35`, `metalness: 0.55`
* **Lighting Rig:**
  * `HemisphereLight(0xA8D5E5, 0x6F8752, 0.78)` for warm natural bounce light in shadows (never pitch-black shadows!).
  * `DirectionalLight(0xFFF4D8, 1.45)` casting `PCFSoftShadowMap` (`2048 × 2048`) on a player-tracking `46 × 46` ortho frustum.
  * Warm `PointLight(0xFFCF70, 0 -> 1.8, 14)` on Sanctuary Cabin Porch, Village Square Lamps, and String Lights fading in automatically from `17:45` to `19:00`.
* **HUD Aesthetic:** Warm cream parchment cards (`#FAF6EC`), espresso timber borders (`#5E3B1E`), rounded corners (`12px`), soft drop shadows, legible sans-serif typography, and high-contrast colorblind-safe indicators (shape + color + label).
