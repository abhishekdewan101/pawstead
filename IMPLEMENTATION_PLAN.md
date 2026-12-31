# Pawstead — Polished Vertical Slice Implementation Plan (v2)

**Git Checkpoint Baseline:** `ba626b9` (`Checkpoint: playable Pawstead prototype v1 (before visual fidelity & onboarding polish)`)  
**Workspace:** `/Users/adewan/Documents/workspace/pawstead`

---

## Locked Design Decisions (User-Approved)
1. **Visual Fidelity Path:** **Hybrid** — Sculpted rounded low-poly 3D models + painted procedural textures/contact shadows/clouds + custom 2D cozy illustrated breed portraits & title emblem.
2. **Visual Onboarding:** **Full Visual Onboarding** — 2-second smooth camera glides to key moments + 3D footstep breadcrumb arrow + animated hand-gesture hints in mini-games + minimal visual icon checklist (replacing wordy banners/toasts).
3. **Milo Scent-Tracking:** **Active Lead-and-Wait** — Milo drops his nose to the grass, trails a swirling golden 3D scent ribbon, trots 6–8 units ahead along the scent path, stops & turns back to look at you + wag/boof until you catch up, repeating until reaching the hidden stray / lost item / forest treasure.
4. **Scope:** Polish the **entire Day 1–3 Vertical Slice loop** (Sanctuary + Woods + Village + all 7 mini-games + foraging + adoption), verified by Helium QA subagents, ending with a second clean git checkpoint.

---

## Phased Checklist & Exact File Map

### Phase 0 — Git Checkpoint ✅ DONE
- [x] Created `.gitignore` and committed clean baseline `ba626b9`.

### Phase 1 — Cozy 2D Portraits, Title Emblem & Procedural Surface Textures ✅ DONE
- [x] Created `src/engine/ProceduralTextures.js` (contact shadows, terrain grain, surface detail).
- [x] Generated & sliced 6 cozy 2D breed portraits in `public/portraits/` + sanctuary crest in `public/icons/pawstead_crest.png` (+ upgraded PWA PNG icons).
- [x] Wired portraits into `ShopModal.js` & crest into `index.html`.

### Phase 2 — Sculpted Low-Poly 3D Models, Clouds, Sky & Contact Shadows ✅ DONE
- [x] Upgraded `DogMeshFactory.js`, `PlayerController.js`, `VillagerManager.js` to organic sculpted low-poly silhouettes + grounded contact shadow blobs.
- [x] Added painterly `getTerrainGrainTexture()` to `WorldBuilder.js` + drifting puffy low-poly clouds (`frustumCulled = false`) in `DayNightCycle.js`.

### Phase 3 — Milo's Active "Lead-and-Wait" Scent-Tracking System ✅ DONE
- [x] Implemented `follow → lead_trot → wait_for_player → crouch_point` + 3D golden scent ribbon wisps in `DogAI.js` for strays, lost quest items, and Forest Pinecones!

### Phase 4 — Full Visual Onboarding & Diegetic Show-Don't-Tell ✅ DONE
- [x] Added `CameraRig.playCameraBeat()` 2-second glides to key moments.
- [x] Built `WorldSignifiers.js` (3D footstep breadcrumb arrow, rising Wash Tub bubbles, Meal Bench steam, Training Lawn stars, Gate pulse ring).
- [x] Built compact cached Visual Icon Goal Strip in `HUD.js` + animated ghost hand-gesture cues in mini-games.

### Phase 5 — Final Helium QA Audit, Verification & Git Checkpoint ✅ DONE
- [x] Verified production build + headless Three.js scene/scent/camera check (`0` null geometries).
- [x] Applied all Helium QA catches and created v2 git checkpoint commit.

---

## How to Resume Cleanly (If Ever Interrupted)
1. Check `git log -n 5 --oneline` and read this file (`IMPLEMENTATION_PLAN.md`).
2. Check off completed checkboxes above and continue with the first unchecked item.
3. Verify `public/data/game_data.json` stays synced with `data/game_data.json` and run `npx vite build` after each phase.
