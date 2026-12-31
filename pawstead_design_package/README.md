# PAWSTEAD — Complete Game Design & Three.js Build Package

**Working Title:** Pawstead  
**Genre:** Cozy 3D Dog Sanctuary Sim + Exploration & Rehabilitation (Stardew Valley × Animal Crossing)  
**Target Platform:** Web Browser (HTML5 + ES Modules + Three.js + Web Audio API, zero external 3D asset files)  
**Locked Art Direction:** Procedural Cozy Low-Poly 3D (`flatShading: true`, warm sunlit shadows, parameterized procedural dog rigs)

---

## What Is Inside This Archive

| File / Folder | Purpose |
| :--- | :--- |
| `01_MULTI_AGENT_CRITIQUE_REPORT.md` | Full simulated gameplay critique from 5 specialist agents (UX/Pacing, Systems/Economy, Audio/Game Feel, Three.js Technical Architecture, and First-Time Playtester) with every issue found and the exact fix baked into the final design. |
| `02_FINAL_GAME_DESIGN_DOCUMENT.md` | The finalized, production-ready Game Design Document covering the Personal Mentor Dog, seamless 180×180 open map, audio-first whimper tracking, 5 tactile mini-games, trait transfer, 5-stream economy, adoption matchmaking, and vertical slice scope. |
| `03_TECHNICAL_ARCHITECTURE_AND_BUILD_GUIDE.md` | Complete Three.js + HTML5 engineering specification: folder layout, InstancedMesh batching, player-following shadow frustum, procedural dog rig math, screen-space Web Audio spatializer, fixed-timestep loop, state machines, `localStorage` save schema, and Milestones M1–M6. |
| `04_DATA_TABLES_AND_BALANCING.json` | Production-ready JSON data tables (6 procedural dog breeds, 5 personalities, negative habits, mentor traits, 6 villager adopters, shop catalog, sanctuary upgrades, economy tuning constants, and 12 stray spawn coordinates) ready to import directly into code. |
| `05_CODING_AGENT_IMPLEMENTATION_PROMPT.md` | Self-contained handoff prompt engineered for feeding into a coding agent or following step-by-step to implement the Vertical Slice cleanly from scratch. |
| `visual_references/` | Visual style guide (`VISUAL_STYLE_GUIDE.md`) plus 5 high-resolution visual references: Sanctuary Diorama (`01`), 180×180 World Map Blueprint (`02`), Economy & Core Loop Diagram (`03`), 4-Panel Tactile Mini-Game Wireframes (`04`), and Three.js Color Palette & Procedural Dog Rig Spec (`05`). |

---

## Quick-Start Recommendation for Building

1. Read `01_MULTI_AGENT_CRITIQUE_REPORT.md` to understand **why** specific safeguards exist (e.g., screen-space stereo listener lock, kennel-full "Mark Den" flow, batch/mastery scaling for mini-games, Day-1 guided beat).
2. Load `04_DATA_TABLES_AND_BALANCING.json` as your single source of truth for game tuning.
3. Follow Milestones **M1 → M6** in `03_TECHNICAL_ARCHITECTURE_AND_BUILD_GUIDE.md` (or hand `05_CODING_AGENT_IMPLEMENTATION_PROMPT.md` + `04_DATA_TABLES_AND_BALANCING.json` directly to your coding agent).
