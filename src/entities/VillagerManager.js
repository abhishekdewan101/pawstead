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

  // Floating Name/Role Canvas Sprite
  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = 68;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
  );
  sprite.scale.set(2.8, 0.8, 1);
  sprite.position.y = 3.1;
  sprite.renderOrder = 21;
  g.add(sprite);

  const setLabel = (text) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!text) {
      sprite.visible = false;
      return;
    }
    ctx.fillStyle = 'rgba(250, 246, 236, 0.94)';
    ctx.strokeStyle = '#5E3B1E';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(8, 8, canvas.width - 16, canvas.height - 16, 22);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#382414';
    ctx.font = 'bold 21px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 1);
    tex.needsUpdate = true;
    sprite.visible = true;
  };
  setLabel(villagerCfg.name.split(' ')[0]);

  return { group: g, legL, legR, setLabel, phase: Math.random() * 6 };
}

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
    this.questItemMesh = null;
    this.questItemJobId = null;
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

    // Spawn Morning Daycare Client right outside Adoption Gate!
    if (gameState.daycare?.active && !gameState.daycare.pickedUp) {
      const vCfg = this.getVillagerConfig(gameState.daycare.villagerId);
      const vis = createVillagerMesh(vCfg);
      const gate = LANDMARKS.adoptionGate;
      const wx = gate.x - 2.2;
      const wz = gate.z - 2.5;
      vis.group.position.set(wx, getTerrainHeight(wx, wz), wz);
      vis.setLabel(`🥐 ${vCfg.name.split(' ')[0]} (Daycare)`);
      this.scene.add(vis.group);
      this.daycareVisitor = {
        villager: vCfg,
        mesh: vis,
        pos: vis.group.position
      };
    }

    // Schedule Villager Adopters LATER (Day 3+, 15:30+, AND only if player has an adoptable dog —
    // unless player invites them via the Gate Signboard!)
    const pool = [...this.gameData.villagerAdopters];
    const v1 = pool[(gameState.day - 1) % pool.length];
    const v2 = pool[(gameState.day + 2) % pool.length];
    this._scheduledAdopters = gameState.day >= 3 ? [v1, v2] : [v1];

    // Starting Day 2+, schedule a friendly villager bringing a found/lost stray dog to your Gate at ~10:30!
    this._rescueDropoffScheduled =
      gameState.day >= 2 && gameState.villagerDropoffHandledDay !== gameState.day;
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

      const orbitRadius = 6.8 + (idx % 3) * 2.2;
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

    // Never rush players early: wait until Day 3+ at 15:30 with a ready dog, OR explicit Gate Invite!
    if (!forceNow) {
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
    const wx = gate.x - 2.2;
    const wz = gate.z - 2.5;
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

  update(dt, gameState, economy, strayManager, onToast) {
    if (
      gameState.daycare?.droppedOff &&
      !gameState.daycare.pickedUp &&
      gameState.timeOfDay >= 16.5 * 60 &&
      !this.daycareVisitor
    ) {
      this.respawnDaycarePickupVisitor(gameState);
      onToast?.(
        `🥐 ${gameState.daycare.villagerName} is at the Gate to pick up ${gameState.daycare.dog.name} (+${gameState.daycare.payout}c)!`
      );
    }

    this.spawnRescueDropoffIfDue(gameState, strayManager, onToast);
    this.spawnAdoptionVisitorsIfDue(gameState, economy, onToast, false);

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
