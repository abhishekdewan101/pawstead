import * as THREE from 'three';
import { createDogRig, updateDogRigAnimation } from './DogMeshFactory.js';
import { LANDMARKS, getTerrainHeight, mapToWorld, dist2D } from '../world/WorldCoords.js';
import { makePart, buildMergedMesh } from '../engine/GeoBatcher.js';
import { createContactShadowMesh } from '../engine/ProceduralTextures.js';

function mat(hex, roughness = 0.85) {
  return new THREE.MeshStandardMaterial({
    color: hex,
    flatShading: true,
    roughness,
    metalness: 0.03
  });
}

function createVillagerMesh(villagerCfg) {
  const g = new THREE.Group();
  g.add(createContactShadowMesh(0.62, 0.62));

  const coatHex = villagerCfg.coatColor || '#7B6B9E';
  const hatHex = villagerCfg.collarColor || '#E6A83A';
  const parts = [
    makePart(new THREE.CylinderGeometry(0.35, 0.45, 1.05, 8), coatHex, [0, 1.1, 0], [0, 0, 0], [1.05, 1, 0.8]),
    makePart(new THREE.IcosahedronGeometry(0.36, 1), 0xF0C59D, [0, 1.96, 0]),
    makePart(new THREE.IcosahedronGeometry(0.055, 0), 0xE2AE84, [0, 1.93, 0.35]),
    makePart(new THREE.IcosahedronGeometry(0.048, 0), 0x2B1D12, [-0.13, 1.99, 0.31]),
    makePart(new THREE.IcosahedronGeometry(0.048, 0), 0x2B1D12, [0.13, 1.99, 0.31]),
    makePart(new THREE.CylinderGeometry(0.34, 0.42, 0.24, 8), hatHex, [0, 2.34, 0]),
    makePart(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 8), hatHex, [0, 2.23, 0])
  ];
  g.add(buildMergedMesh(parts, true, true));

  const legMat = mat(0x4F3826);
  const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.11, 0.62, 6), legMat);
  legL.position.set(-0.18, 0.31, 0);
  const legR = legL.clone();
  legR.position.x = 0.18;
  g.add(legL, legR);

  // Floating Cartoon Speech Bubble Canvas Sprite (with comic tail!)
  const canvas = document.createElement('canvas');
  canvas.width = 300;
  canvas.height = 84;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
  );
  sprite.scale.set(3.4, 0.96, 1);
  sprite.position.y = 3.22;
  sprite.renderOrder = 21;
  g.add(sprite);

  const setLabel = (text) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!text) {
      sprite.visible = false;
      return;
    }
    ctx.fillStyle = 'rgba(255, 253, 246, 0.96)';
    ctx.strokeStyle = '#5E3B1E';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(10, 8, canvas.width - 20, canvas.height - 26, 22);
    ctx.fill();
    ctx.stroke();
    // Little cartoon speech bubble tail pointing down at NPC!
    ctx.beginPath();
    ctx.moveTo(canvas.width / 2 - 10, canvas.height - 20);
    ctx.lineTo(canvas.width / 2, canvas.height - 6);
    ctx.lineTo(canvas.width / 2 + 10, canvas.height - 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Mask stroke inside bubble join
    ctx.fillStyle = 'rgba(255, 253, 246, 0.98)';
    ctx.fillRect(canvas.width / 2 - 11, canvas.height - 24, 22, 6);

    ctx.fillStyle = '#382414';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, (canvas.height - 16) / 2 + 2, canvas.width - 36);
    tex.needsUpdate = true;
    sprite.visible = true;
  };
  setLabel(villagerCfg.name.split(' ')[0]);

  return { group: g, legL, legR, setLabel, phase: Math.random() * 6 };
}

const TOWN_RESIDENT_SPECS = [
  {
    id: 'barnaby_baker',
    name: 'Barnaby the Baker',
    icon: '🥐',
    coatColor: '#D97B4A',
    collarColor: '#FAF6EC',
    homeMap: [51, -15],
    patrolRadius: 1.5,
    bubbles: ['🥐 Fresh warm scones!', '🐕 Pip loves your yard!', '🫐 Need Wild Berries!'],
    dialogue:
      "Morning neighbor! The bakery oven's piping hot. Want to earn some extra coins? Bring me a handful of Wild Berries for my famous berry scones!",
    tip: 'Tip: Completing all Daycare Wishes before evening pickup earns generous bonus tips & Reputation!',
    commission: { reqItem: 'berries', reqQty: 2, reward: 32, label: 'Deliver 2 🫐 Wild Berries' }
  },
  {
    id: 'maya_florist',
    name: 'Maya the Florist',
    icon: '💐',
    coatColor: '#6D9E5B',
    collarColor: '#F5B84B',
    homeMap: [66, -11],
    patrolRadius: 1.8,
    bubbles: ['🌼 Gazebo SE blooms!', '💐 Craft Bouquets = 🪙!', '☀️ Such sunny petals!'],
    dialogue:
      "Hiya! Have you visited the Sunlit Wildflower Gazebo southeast of here? Chamomile grows thick there! Craft a Wildflower Bouquet at your bench and I'll pay top coin!",
    tip: 'Tip: Wildflower Bouquets craft from 1 Chamomile + 1 Berry + 1 Herb and sell for big coins!',
    commission: { reqItem: 'bouquets', reqQty: 1, reward: 48, label: 'Bring 1 💐 Wildflower Bouquet' }
  },
  {
    id: 'hal_carpenter',
    name: 'Hal the Carpenter',
    icon: '🔨',
    coatColor: '#5B88A8',
    collarColor: '#C45C46',
    homeMap: [67, 7],
    patrolRadius: 1.5,
    bubbles: ['🔨 Build a Ramp!', '🏖️ Sandbox = treasure!', '🪵 Need 3 Timber!'],
    dialogue:
      "Everything I craft at Oak & Hammer is built to PLAY on! Try training your pups on the Agility Ramp, or let 'em dig for shiny trinkets in the Sandbox!",
    tip: 'Tip: Walk up to ANY upgrade you place in your yard to play with it — nothing is just for show!',
    commission: { reqItem: 'timber', reqQty: 3, reward: 38, label: 'Deliver 3 🪵 Fallen Timber' }
  },
  {
    id: 'tessa_post',
    name: 'Tessa the Carrier',
    icon: '📮',
    coatColor: '#7B6B9E',
    collarColor: '#F2CA74',
    homeMap: [56, 7],
    patrolRadius: 1.6,
    bubbles: ['📮 Letters delivered!', '🌊 Waterfall NW shines!', '🌼 Chamomile smells yum!'],
    dialogue:
      "Just got back from my route up past the Mossy Waterfall Grotto northwest of the creek! My feet are sore — could you bring me 2 Wild Chamomile for a foot soak?",
    tip: 'Tip: Dogs express what they need! Listen for hungry whines, muddy sighs, or playful double-yips!',
    commission: { reqItem: 'chamomile', reqQty: 2, reward: 35, label: 'Deliver 2 🌼 Wild Chamomile' }
  },
  {
    id: 'grandma_mei',
    name: 'Grandma Mei',
    icon: '🍵',
    coatColor: '#B86B82',
    collarColor: '#E8D5A8',
    homeMap: [57, 1],
    patrolRadius: 1.2,
    bubbles: ['🍵 Lovely fountain!', '🐾 Take time to bond~', '🌿 Need 2 Herbs!'],
    dialogue:
      "Oh hello dear! Isn't Willowbrook Plaza cheerful with the new bunting? Take your time bonding with each rescue pup — a happy small sanctuary warms the whole valley.",
    tip: 'Tip: Try curling up on the Cozy Nap Blanket in your yard to restore your pups’ Daily Focus!',
    commission: { reqItem: 'herbs', reqQty: 2, reward: 32, label: 'Deliver 2 🌿 Soothing Herbs' }
  },
  {
    id: 'leo_ranger',
    name: 'Ranger Leo',
    icon: '🏕️',
    coatColor: '#4E7A42',
    collarColor: '#D97B4A',
    homeMap: [21, 63],
    patrolRadius: 1.6,
    bubbles: ['🏕️ Warm fire here!', '🍄 Pinecones up north!', '🐾 Sneak softly!'],
    dialogue:
      "Welcome to Whispering Pines Camp! You made it all the way up the northern ridge. If you spot 2 Forest Pinecones nearby, I'll trade you coins for kindling!",
    tip: 'Tip: Strays are rare in our small valley — follow Milo’s golden scent ribbon when a new one wanders in!',
    commission: { reqItem: 'pinecones', reqQty: 2, reward: 36, label: 'Deliver 2 🍄 Forest Pinecones' }
  }
];

/**
 * Handles:
 * - Daycare client arrival & pickup at the Adoption Gate
 * - Afternoon Adoption Visitors arriving at the Adoption Gate (Day 2+)
 * - Persistent Post-Adoption Village Walkers strolling Willowbrook Village Square with their adopted dogs!
 * - Glowing 3D lost item props for active Bark Board scent-tracking quests
 */
export class VillagerManager {
  constructor(scene, gameData, spatialAudio) {
    this.scene = scene;
    this.gameData = gameData;
    this.spatialAudio = spatialAudio;

    this.daycareVisitor = null;
    this.rescueDropoffVisitor = null; // Villager bringing a found stray dog to the Adoption Gate!
    this.adoptionVisitors = [];
    this.townWalkers = [];
    this.townNPCs = []; // 6 lively resident NPCs with floating cartoon speech bubbles!
    this.questItemMesh = null;
    this.questItemJobId = null;
    this._buildTownResidents();
  }

  _buildTownResidents() {
    for (const spec of TOWN_RESIDENT_SPECS) {
      const mesh = createVillagerMesh(spec);
      const w = mapToWorld(spec.homeMap[0], spec.homeMap[1]);
      mesh.group.position.set(w.x, getTerrainHeight(w.x, w.z), w.z);
      mesh.setLabel(spec.bubbles[0]);
      this.scene.add(mesh.group);
      this.townNPCs.push({
        spec,
        mesh,
        homeX: w.x,
        homeZ: w.z,
        angle: Math.random() * Math.PI * 2,
        bubbleIdx: 0,
        bubbleTimer: 2.5 + Math.random() * 3.5,
        showingPrompt: false
      });
    }
  }

  getClosestTownNPC(pos, maxDist = 4.2) {
    let best = null;
    let bestD = maxDist;
    for (const npc of this.townNPCs) {
      if (!npc.mesh.group.visible) continue;
      const p = npc.mesh.group.position;
      const d = dist2D(pos.x, pos.z, p.x, p.z);
      if (d < bestD) {
        bestD = d;
        best = npc;
      }
    }
    return best;
  }

  getVillagerConfig(id) {
    return (
      this.gameData.villagerAdopters.find((v) => v.id === id) ||
      this.gameData.villagerAdopters[0]
    );
  }

  setupDay(gameState) {
    this._clearDailyVisitors();
    this._rebuildTownWalkers(gameState);
    this._syncQuestItem(gameState);

    // Spawn Morning Daycare Client (or Evening Pickup on reload!)
    if (gameState.daycare?.active && !gameState.daycare.pickedUp) {
      if (!gameState.daycare.droppedOff) {
        const vCfg = this.getVillagerConfig(gameState.daycare.villagerId);
        const vis = createVillagerMesh(vCfg);
        const gate = LANDMARKS.adoptionGate;
        const wx = gate.x - 1.4;
        const wz = gate.z - 1.7;
        vis.group.position.set(wx, getTerrainHeight(wx, wz), wz);
        vis.setLabel(`🥐 ${vCfg.name.split(' ')[0]} (Daycare)`);
        this.scene.add(vis.group);
        this.daycareVisitor = {
          villager: vCfg,
          mesh: vis,
          pos: vis.group.position
        };
      } else if (gameState.timeOfDay >= 16.5 * 60) {
        this.respawnDaycarePickupVisitor(gameState);
      }
    }

    // Schedule Villager Adopters LATER (Day 3+, 15:30+, AND only if player has an adoptable dog —
    // unless player invites them via the Gate Signboard!)
    const pool = [...this.gameData.villagerAdopters];
    const v1 = pool[(gameState.day - 1) % pool.length];
    const v2 = pool[(gameState.day + 2) % pool.length];
    this._scheduledAdopters = gameState.day >= 3 ? [v1, v2] : [v1];

    // Sparing small-town pacing: only Day 3+, with at least a 2-day breathing window since last rescue
    // and fewer than 3 sanctuary dogs so the player has joyful time to bond!
    const daysSinceRescue = gameState.day - (gameState.lastRescueDay || 0);
    this._rescueDropoffScheduled =
      gameState.day >= 3 &&
      daysSinceRescue >= 2 &&
      (gameState.sanctuaryDogs?.length || 0) < 3 &&
      gameState.villagerDropoffHandledDay !== gameState.day;
    this._rescueDropoffVillager = pool[(gameState.day + 1) % pool.length];
  }

  _clearDailyVisitors() {
    if (this.daycareVisitor) {
      this.scene.remove(this.daycareVisitor.mesh.group);
      this.daycareVisitor = null;
    }
    if (this.rescueDropoffVisitor) {
      this.scene.remove(this.rescueDropoffVisitor.mesh.group);
      this.scene.remove(this.rescueDropoffVisitor.dogRig.rootGroup);
      this.rescueDropoffVisitor = null;
    }
    for (const a of this.adoptionVisitors) {
      this.scene.remove(a.mesh.group);
    }
    this.adoptionVisitors = [];
  }

  _rebuildTownWalkers(gameState) {
    for (const tw of this.townWalkers) {
      this.scene.remove(tw.villagerMesh.group);
      this.scene.remove(tw.dogRig.rootGroup);
    }
    this.townWalkers = [];

    // Every adopted dog spawns alongside their adopter strolling around Willowbrook Village Square!
    const sq = LANDMARKS.villageSquare;
    gameState.adoptedHistory.forEach((rec, idx) => {
      const vCfg = this.getVillagerConfig(rec.villagerId);
      const breed =
        this.gameData.dogBreeds.find((b) => b.id === rec.breedId) ||
        this.gameData.dogBreeds[1];

      const vMesh = createVillagerMesh(vCfg);
      vMesh.setLabel(`${vCfg.name.split(' ')[0]} & ${rec.dogName}`);
      const dRig = createDogRig(breed, { collarColor: vCfg.collarColor });
      dRig.setStatusLabel(`❤️ ${rec.dogName}`);

      const orbitRadius = 8.4 + (idx % 2) * 1.3;
      const angle = (idx / Math.max(1, gameState.adoptedHistory.length)) * Math.PI * 2;
      const vx = sq.x + Math.cos(angle) * orbitRadius;
      const vz = sq.z + Math.sin(angle) * orbitRadius;

      vMesh.group.position.set(vx, getTerrainHeight(vx, vz), vz);
      dRig.rootGroup.position.set(vx + 1.2, getTerrainHeight(vx + 1.2, vz), vz);

      this.scene.add(vMesh.group, dRig.rootGroup);
      this.townWalkers.push({
        record: rec,
        villager: vCfg,
        villagerMesh: vMesh,
        dogRig: dRig,
        orbitRadius,
        angle,
        tippedToday: false
      });
    });
  }

  _syncQuestItem(gameState) {
    if (this.questItemMesh) {
      this.scene.remove(this.questItemMesh);
      this.questItemMesh = null;
      this.questItemJobId = null;
    }
    const sniffJob = gameState.barkBoardJobs?.find(
      (j) => j.type === 'sniff' && !j.foundItem && !j.completed
    );
    if (!sniffJob) return;

    const g = new THREE.Group();
    const y = getTerrainHeight(sniffJob.worldX, sniffJob.worldZ);
    g.position.set(sniffJob.worldX, y, sniffJob.worldZ);

    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.42, 0.5),
      mat(0xD49A4A, 0.65)
    );
    crate.position.y = 0.25;
    crate.castShadow = true;
    const beacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      new THREE.MeshBasicMaterial({ color: 0xFFCF70 })
    );
    beacon.position.y = 1.15;
    g.add(crate, beacon);

    this.scene.add(g);
    this.questItemMesh = g;
    this.questItemJobId = sniffJob.id;
  }

  collectQuestItem(gameState) {
    const job = gameState.barkBoardJobs?.find((j) => j.id === this.questItemJobId);
    if (!job || job.foundItem) return null;
    job.foundItem = true;
    if (this.questItemMesh) {
      this.scene.remove(this.questItemMesh);
      this.questItemMesh = null;
      this.questItemJobId = null;
    }
    return job;
  }

  getActiveQuestTarget(gameState) {
    if (!this.questItemMesh) return null;
    const job = gameState.barkBoardJobs?.find((j) => j.id === this.questItemJobId);
    if (!job || job.foundItem) return null;
    return { x: job.worldX, z: job.worldZ, job };
  }

  spawnRescueDropoffIfDue(gameState, strayManager, onToast) {
    if (!this._rescueDropoffScheduled || this.rescueDropoffVisitor) return;
    if (gameState.timeOfDay < 10.5 * 60) return;
    this._rescueDropoffScheduled = false;

    const vCfg = this._rescueDropoffVillager || this.gameData.villagerAdopters[1];
    const dogData = strayManager.createRandomFoundDogData();
    const breed =
      this.gameData.dogBreeds.find((b) => b.id === dogData.breedId) ||
      this.gameData.dogBreeds[1];

    const vMesh = createVillagerMesh(vCfg);
    const gate = LANDMARKS.adoptionGate;
    const wx = gate.x + 0.6;
    const wz = gate.z - 2.9;
    vMesh.group.position.set(wx, getTerrainHeight(wx, wz), wz);
    vMesh.setLabel(`🐕 ${vCfg.name.split(' ')[0]} (Found Stray!)`);

    const dRig = createDogRig(breed, {});
    dRig.setMuddy(true);
    dRig.rootGroup.position.set(wx + 1.15, getTerrainHeight(wx + 1.15, wz), wz + 0.2);
    dRig.setStatusLabel(`🐾 ${dogData.name}`);

    this.scene.add(vMesh.group, dRig.rootGroup);
    this.rescueDropoffVisitor = {
      villager: vCfg,
      dogData,
      mesh: vMesh,
      dogRig: dRig,
      pos: vMesh.group.position
    };
    onToast?.(
      `🐕 ${vCfg.name} brought a lost stray (${dogData.name}) they found on their route to your Adoption Gate!`
    );
  }

  dismissRescueDropoff() {
    if (!this.rescueDropoffVisitor) return;
    this.scene.remove(this.rescueDropoffVisitor.mesh.group);
    this.scene.remove(this.rescueDropoffVisitor.dogRig.rootGroup);
    this.rescueDropoffVisitor = null;
  }

  spawnAdoptionVisitorsIfDue(gameState, economy, onToast, forceNow = false) {
    if (!this._scheduledAdopters || this._scheduledAdopters.length === 0) return;
    if (this.adoptionVisitors.length > 0) return;
    if (gameState.pauseAdoptersToday && !forceNow) return;

    const hasReadyDog = (gameState.sanctuaryDogs || []).some((d) => economy.isDogAdoptable(d));
    const hour = gameState.timeOfDay / 60;

    // Never rush players early:
    // - On Day 3, wait until after the player completes morning training (day3Beat >= 2)!
    // - Otherwise wait until Day 3+ at 15:30 with a ready dog, OR explicit Gate Invite!
    if (!forceNow) {
      if (gameState.day === 3 && (gameState.day3Beat || 1) < 2) return;
      if (gameState.day < 3 && !gameState.inviteAdoptersToday) return;
      if (!hasReadyDog) return;
      if (hour < 15.5 && !gameState.inviteAdoptersToday) return;
    }

    const gate = LANDMARKS.adoptionGate;
    this._scheduledAdopters.forEach((vCfg, i) => {
      const mesh = createVillagerMesh(vCfg);
      const wx = gate.x + 2.6 + i * 2.5;
      const wz = gate.z - 2.6;
      mesh.group.position.set(wx, getTerrainHeight(wx, wz), wz);
      mesh.setLabel(`💌 ${vCfg.name.split(' ')[0]} (Adopt)`);
      this.scene.add(mesh.group);
      this.adoptionVisitors.push({
        villager: vCfg,
        mesh,
        pos: mesh.group.position,
        adoptedToday: false
      });
    });

    onToast?.('💌 Villager adopters arrived at your Adoption Gate!', 'info');
  }

  removeAdoptionVisitor(villagerId) {
    const idx = this.adoptionVisitors.findIndex((a) => a.villager.id === villagerId);
    if (idx >= 0) {
      this.scene.remove(this.adoptionVisitors[idx].mesh.group);
      this.adoptionVisitors.splice(idx, 1);
    }
  }

  dismissDaycareVisitor() {
    if (this.daycareVisitor) {
      this.scene.remove(this.daycareVisitor.mesh.group);
      this.daycareVisitor = null;
    }
  }

  respawnDaycarePickupVisitor(gameState) {
    if (this.daycareVisitor || !gameState.daycare?.droppedOff || gameState.daycare.pickedUp) return;
    const vCfg = this.getVillagerConfig(gameState.daycare.villagerId);
    const vis = createVillagerMesh(vCfg);
    const gate = LANDMARKS.adoptionGate;
    const wx = gate.x - 1.4;
    const wz = gate.z - 1.7;
    vis.group.position.set(wx, getTerrainHeight(wx, wz), wz);
    vis.setLabel(`🪙 ${vCfg.name.split(' ')[0]} (Pickup!)`);
    this.scene.add(vis.group);
    this.daycareVisitor = {
      villager: vCfg,
      mesh: vis,
      pos: vis.group.position,
      isPickup: true
    };
  }

  getClosestTownWalker(pos, maxDist = 4.2) {
    for (const tw of this.townWalkers) {
      const p = tw.villagerMesh.group.position;
      if (dist2D(pos.x, pos.z, p.x, p.z) < maxDist) return tw;
    }
    return null;
  }

  update(dt, gameState, economy, strayManager, onToast, playerPos = null) {
    if (
      gameState.daycare?.droppedOff &&
      !gameState.daycare.pickedUp &&
      gameState.timeOfDay >= 16.5 * 60 &&
      !this.daycareVisitor
    ) {
      this.respawnDaycarePickupVisitor(gameState);
      const wishBonus = (gameState.daycare.objectives || []).filter((w) => w.done).length * 15;
      onToast?.(
        `🥐 ${gameState.daycare.villagerName} is at the Gate to pick up ${gameState.daycare.dog.name} (+${gameState.daycare.payout + wishBonus}c)!`
      );
    }

    this.spawnRescueDropoffIfDue(gameState, strayManager, onToast);
    this.spawnAdoptionVisitorsIfDue(gameState, economy, onToast, false);

    // Hide town copy of an NPC while they are visiting your Gate (no twin villagers!)
    const gateIds = new Set();
    if (this.daycareVisitor?.villager?.id) gateIds.add(this.daycareVisitor.villager.id);
    if (this.rescueDropoffVisitor?.villager?.id) gateIds.add(this.rescueDropoffVisitor.villager.id);
    for (const av of this.adoptionVisitors) gateIds.add(av.villager.id);

    // Animate 6 lively resident NPCs strolling & chatting in cartoon speech bubbles!
    for (const npc of this.townNPCs) {
      const atGate = gateIds.has(npc.spec.id);
      npc.mesh.group.visible = !atGate;
      if (atGate) continue;
      const p = npc.mesh.group.position;
      const distPlayer = playerPos ? dist2D(playerPos.x, playerPos.z, p.x, p.z) : 99;
      if (distPlayer < 4.8 && playerPos) {
        // Pause stroll and turn warmly toward player!
        npc.mesh.group.rotation.y = Math.atan2(playerPos.x - p.x, playerPos.z - p.z);
        npc.mesh.legL.rotation.x *= 0.85;
        npc.mesh.legR.rotation.x *= 0.85;
        if (!npc.showingPrompt) {
          npc.showingPrompt = true;
          const done = (gameState.npcCommissionsDone || []).includes(npc.spec.id);
          npc.mesh.setLabel(
            done ? `${npc.spec.icon} Hi friend!` : `💬 ${npc.spec.name.split(' ')[0]}!`
          );
        }
      } else {
        if (npc.showingPrompt) {
          npc.showingPrompt = false;
          npc.mesh.setLabel(npc.spec.bubbles[npc.bubbleIdx]);
        }
        npc.angle += dt * 0.34;
        const nx = npc.homeX + Math.cos(npc.angle) * npc.spec.patrolRadius;
        const nz = npc.homeZ + Math.sin(npc.angle) * npc.spec.patrolRadius;
        const yaw = Math.atan2(nx - p.x, nz - p.z);
        p.set(nx, getTerrainHeight(nx, nz), nz);
        npc.mesh.group.rotation.y = yaw;
        npc.mesh.phase += dt * 5.6;
        npc.mesh.legL.rotation.x = Math.sin(npc.mesh.phase) * 0.34;
        npc.mesh.legR.rotation.x = -Math.sin(npc.mesh.phase) * 0.34;

        npc.bubbleTimer -= dt;
        if (npc.bubbleTimer <= 0) {
          npc.bubbleTimer = 4.6 + Math.random() * 2.4;
          npc.bubbleIdx = (npc.bubbleIdx + 1) % npc.spec.bubbles.length;
          npc.mesh.setLabel(npc.spec.bubbles[npc.bubbleIdx]);
        }
      }
    }

    if (this.rescueDropoffVisitor) {
      updateDogRigAnimation(this.rescueDropoffVisitor.dogRig, dt, {
        speed: 0,
        pose: 'curious',
        mood: 0.45
      });
    }

    // Animate glowing quest item beacon
    if (this.questItemMesh) {
      const beacon = this.questItemMesh.children[1];
      if (beacon) {
        beacon.rotation.y += dt * 2.5;
        beacon.position.y = 1.15 + Math.sin(performance.now() * 0.004) * 0.16;
      }
    }

    // Animate persistent post-adoption town walkers strolling around Village Fountain!
    const sq = LANDMARKS.villageSquare;
    for (const tw of this.townWalkers) {
      tw.angle += dt * 0.24;
      const vx = sq.x + Math.cos(tw.angle) * tw.orbitRadius;
      const vz = sq.z + Math.sin(tw.angle) * tw.orbitRadius;
      const yaw = Math.atan2(-Math.sin(tw.angle), Math.cos(tw.angle));
      tw.villagerMesh.group.position.set(vx, getTerrainHeight(vx, vz), vz);
      tw.villagerMesh.group.rotation.y = yaw;
      tw.villagerMesh.phase += dt * 7;
      tw.villagerMesh.legL.rotation.x = Math.sin(tw.villagerMesh.phase) * 0.45;
      tw.villagerMesh.legR.rotation.x = -Math.sin(tw.villagerMesh.phase) * 0.45;

      // Adopted dog trots happily at villager's heel!
      const dx = sq.x + Math.cos(tw.angle - 0.14) * (tw.orbitRadius - 1.0);
      const dz = sq.z + Math.sin(tw.angle - 0.14) * (tw.orbitRadius - 1.0);
      tw.dogRig.rootGroup.position.set(dx, getTerrainHeight(dx, dz), dz);
      tw.dogRig.rootGroup.rotation.y = yaw;
      updateDogRigAnimation(tw.dogRig, dt, { speed: 2.6, pose: 'trot', mood: 1.0 });
    }
  }
}
