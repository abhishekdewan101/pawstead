# Pawstead — v4 Sanctuary & Living Town Overhaul Plan

**Git Checkpoint Baseline:** `671c81b` (v3)  
**Workspace:** `/Users/adewan/Documents/workspace/pawstead`

## 12-Point User Feedback Roadmap (v4)
1. **Daycare + Rescue Combined & Evening Owner Pickup**: Owners drop off dogs with **2–3 specific Care Wishes** (e.g., Meal, Belly Rub, Tug, Brush, Agility), returning in the evening (`17:30`) to pick them up with bonus coins & **Reputation (`+1..+3 ⭐`)** scaled to wishes completed!
2. **Sparing Strays & Bond Pacing**: Max **1 wild stray active** at a time + a **1-day bonding cooldown** after rescuing so you get cozy time to bond with your current dogs before more arrive; Daycare expands calmly as Reputation grows.
3. **Expressive Dog Voices & Needs**: Procedural `playHungryWhine()`, `playPlayfulYip()`, `playMuddySigh()`, `playHappyChuff()` + live animations (puppy-dog sit + tilt when hungry, play-bow + yip when bored, shiver shake when muddy) whenever you walk near your dogs!
4. **Playful "Sneaky Snout!" Cozy Dog Kitchen**: While scooping kibble & mixing foraged ingredients, your dog's mischievous snout pops in trying to sneak a bite — gently **Boop / Wait!** their nose for a Patience Bonus (or laugh as crumbs fly if they steal a nibble)!
5. **100% Interactable Yard Props (Nothing Just For Show!)**:
   - **Agility Ramp** → playable **Agility Sprint** rhythm mini-game (`AgilityRunMiniGame.js`)!
   - **Rainwater Fountain / Splash Pool** → **Splash Play** party (`+Fun`, `+Hygiene`, `+Trust`)!
   - **Gravity Feeder** → **Ring Dinner Bell** calling the whole pack to eat together!
   - **String Lights** → **Toggle Lantern Firefly Dance** (`+Trust` + evening charm tips)!
   - **Digging Sandbox** (new buildable!) → let dogs dig up shiny buried trinkets to sell for coins!
   - **Cozy Yard Nap Blanket** (starter prop!) → curl up with your dog to restore Focus & Wellness!
6. **Lively Zous'd-Up Willowbrook Village + 6 Cartoon-Bubble NPCs**:
   - Overhead festival bunting, Welcome Archway, café pastry tables, flower planters, fountain water plume, and benches!
   - 6 named NPCs (Barnaby, Maya, Hal, Tessa, Leo, Grandma Mei) strolling/gardening with floating **Cartoon Speech Bubbles**, interactive **Dialogue Bubble UI**, town hints, and **paid mini-commissions**!
7. **More Ways to Earn Coins**: Daycare Objective tips, NPC town commissions, Sandbox buried treasures, Wildflower Bouquet crafting (`38c`).
8. **3 New Explorable Areas**:
   - **Sunlit Wildflower Gazebo** (SE, `map(62, -60)`)
   - **Ranger Leo's Campfire Clearing** (N Ridge, `map(16, 66)`)
   - **Mossy Creek Waterfall Grotto** (NW, `map(-62, 62)`)
