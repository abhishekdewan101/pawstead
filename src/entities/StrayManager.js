import * as THREE from 'three';
import { createDogRig, updateDogRigAnimation } from './DogMeshFactory.js';
import { getTerrainHeight, mapToWorld, dist2D } from '../world/WorldCoords.js';

const STRAY_NAMES = [
  'Biscuit', 'Clover', 'Maple', 'Pebble', 'Waffles', 'Acorn',
  'Hazel', 'Rusty', 'Muffin', 'Sprout', 'Ginger', 'Poppy',
  'Barnacle', 'Nutmeg', 'Otis', 'Luna', 'Truffle', 'Bramble'
];

/**
 * Dynamic Stray Spawning, Tri-Modal Whimper Tracking (Stereo Web Audio +
 * 3D Translucent Amber Ripple Rings + Pawprints), Approach Flush Physics,
 * and Persistent Marked Dens.
 */
export class StrayManager {
  constructor(scene, gameData, spatialAudio) {
    this.scene = scene;
    this.gameData = gameData;
    this.spatialAudio = spatialAudio;

    this.activeStrays = []; // { id, nodeId, worldPos, dogData, rig, pulseTimer, revealed, flushCooldown, markedDen, pawGroup }
    this.ripples = []; // expanding 3D translucent amber rings
    this._rippleGeo = new THREE.RingGeometry(0.45, 0.72, 24);
    this._rippleGeo.rotateX(-Math.PI / 2);
  }

  populateForDay(day, markedDens = [], lastRescueDay = 0) {
    // Clear existing stray meshes
    for (const s of this.activeStrays) {
      this.scene.remove(s.rig.rootGroup);
      if (s.pawGroup) this.scene.remove(s.pawGroup);
    }
    this.activeStrays = [];

    const nodes = this.gameData.worldNodes.straySpawnNodes;
    const usedNodeIds = new Set();

    // 1. Always restore any previously befriended Marked Dens so they wait safely!
    for (const den of markedDens) {
      let node = nodes.find((n) => n.id === den.nodeId);
      if (!node && typeof den.wx === 'number' && typeof den.wz === 'number') {
        node = { id: den.nodeId, x: den.wx, z: -den.wz };
      }
      if (!node) continue;
      usedNodeIds.add(node.id);
      this._spawnStrayAtNode(node, den.dogData, true, den.preTrust || 50);
    }

    // 2. Sparing, Realistic Small-Town Stray Pacing:
    //    - Day 1 spawns Biscuit (S1) ONLY AFTER you bond with Milo (via spawnDay1GuidedStray) so
    //      the opening stays strictly one-thing-at-a-time!
    //    - Day 2+ spawns at most 1 NEW wild stray after a 2-day cozy bonding cooldown.
    if (day === 1) {
      return;
    }

    const cooldownReady = !lastRescueDay || day - lastRescueDay >= 2;
    const wildCount = this.activeStrays.filter((s) => !s.markedDen).length;
    if (cooldownReady && wildCount === 0) {
      const available = nodes.filter((n) => !usedNodeIds.has(n.id));
      if (available.length > 0) {
        const node = available[Math.floor(Math.random() * available.length)];
        const dogData = this._generateStrayDogData();
        this._spawnStrayAtNode(node, dogData, false, 0);
      }
    }
  }

  spawnDay1GuidedStray() {
    if (this.activeStrays.some((s) => s.nodeId === 'S1')) return this.activeStrays[0];
    const s1 = this.gameData.worldNodes.straySpawnNodes.find((n) => n.id === 'S1');
    if (!s1) return null;
    const dogData = this._generateStrayDogData('scruffy_terrier', 'shy_bean', 'skittish', 'Biscuit');
    this._spawnStrayAtNode(s1, dogData, false, 0);
    const created = this.activeStrays[this.activeStrays.length - 1];
    this.spatialAudio?.playSpatialWhimper(created.worldPos, 1.12);
    this._spawnAcousticRipples(created.worldPos);
    return created;
  }

  _generateStrayDogData(forceBreed = null, forcePersonality = null, forceHabit = null, forceName = null) {
    const strayBreeds = this.gameData.dogBreeds.filter((b) => b.id !== 'golden_mentor');
    const breed = forceBreed
      ? this.gameData.dogBreeds.find((b) => b.id === forceBreed) || strayBreeds[0]
      : strayBreeds[Math.floor(Math.random() * strayBreeds.length)];
    const personality = forcePersonality
      ? this.gameData.personalities.find((p) => p.id === forcePersonality) || this.gameData.personalities[0]
      : this.gameData.personalities[Math.floor(Math.random() * this.gameData.personalities.length)];
    const habits = this.gameData.traits.negativeHabits;
    const habit = forceHabit
      ? habits.find((h) => h.id === forceHabit) || habits[0]
      : habits[Math.floor(Math.random() * habits.length)];

    const name = forceName || STRAY_NAMES[Math.floor(Math.random() * STRAY_NAMES.length)];

    return {
      id: `dog_${Date.now()}_${Math.floor(Math.random() * 9999)}`,
      name,
      breedId: breed.id,
      personality: personality.id,
      negativeHabits: [habit.id],
      positiveTraits: [],
      traitProgress: {},
      trust: personality.startingTrust,
      hygiene: 25, // arrives muddy + burr-tangled!
      hunger: 55,
      enrichment: 50,
      hydration: 75,
      dailyFocus: 1,
      trainedToday: 0,
      fedToday: false,
      bathedSinceArrival: false
    };
  }

  _spawnStrayAtNode(node, dogData, markedDen = false, preTrust = 0) {
    const w = mapToWorld(node.x, node.z);
    const y = getTerrainHeight(w.x, w.z);
    const breed = this.gameData.dogBreeds.find((b) => b.id === dogData.breedId) || this.gameData.dogBreeds[1];
    const rig = createDogRig(breed, {});
    rig.setMuddy(true);
    rig.rootGroup.position.set(w.x, y, w.z);
    rig.rootGroup.scale.setScalar(0.95);
    this.scene.add(rig.rootGroup);

    const pawGroup = this._createPawprints(w.x, w.z);
    this.scene.add(pawGroup);

    this.activeStrays.push({
      id: dogData.id,
      nodeId: node.id,
      worldPos: new THREE.Vector3(w.x, y, w.z),
      dogData,
      rig,
      pawGroup,
      pulseTimer: 0.8 + Math.random() * 1.8,
      revealed: markedDen,
      flushCooldown: 0,
      markedDen,
      preTrust
    });
  }

  _createPawprints(wx, wz) {
    const pawGroup = new THREE.Group();
    const pawMat = new THREE.MeshBasicMaterial({
      color: 0x7E5B3A,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide
    });
    const pawGeo = new THREE.CircleGeometry(0.2, 6);
    pawGeo.rotateX(-Math.PI / 2);
    for (let i = 1; i <= 4; i++) {
      const p = new THREE.Mesh(pawGeo, pawMat);
      const px = wx + (i % 2 === 0 ? 0.35 : -0.35);
      const pz = wz + i * 1.4;
      p.position.set(px, getTerrainHeight(px, pz) + 0.06, pz);
      pawGroup.add(p);
    }
    return pawGroup;
  }

  _spawnAcousticRipples(pos) {
    for (let i = 0; i < 2; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xFFCF70,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthTest: false
      });
      const mesh = new THREE.Mesh(this._rippleGeo, mat);
      mesh.position.set(pos.x, pos.y + 0.35 + i * 0.25, pos.z);
      mesh.renderOrder = 15;
      this.scene.add(mesh);
      this.ripples.push({
        mesh,
        mat,
        age: -i * 0.28,
        maxAge: 1.55
      });
    }
  }

  removeStray(strayId) {
    const idx = this.activeStrays.findIndex((s) => s.id === strayId);
    if (idx < 0) return;
    const s = this.activeStrays[idx];
    this.scene.remove(s.rig.rootGroup);
    if (s.pawGroup) this.scene.remove(s.pawGroup);
    this.activeStrays.splice(idx, 1);
  }

  markStrayDen(stray, preTrust = 50) {
    stray.markedDen = true;
    stray.preTrust = Math.max(stray.preTrust, preTrust);
    stray.revealed = true;
    stray.rig.setStatusLabel('🐾 Marked Den', 'rgba(255, 224, 150, 0.96)');
  }

  /**
   * Dynamic "Bush Rustle!" scared stray encounter triggered while foraging in the wild!
   */
  spawnForageSurpriseStray(nearWorldPos, collisionGrid = null) {
    if (this.activeStrays.length >= 4) return null;
    const used = new Set(this.activeStrays.map((s) => s.nodeId));
    const offsetX = (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 4);
    const offsetZ = -6 - Math.random() * 4;
    let wx = Math.max(-78, Math.min(78, nearWorldPos.x + offsetX));
    let wz = Math.max(-78, Math.min(78, nearWorldPos.z + offsetZ));
    if (collisionGrid) {
      const safe = collisionGrid.resolveCircle(wx, wz, 1.2);
      wx = safe.x;
      wz = safe.z;
    }
    const fakeNode = {
      id: `FORAGE_${Date.now()}_${Math.floor(Math.random() * 99)}`,
      x: wx,
      z: -wz
    };
    if (used.has(fakeNode.id)) return null;

    const dogData = this._generateStrayDogData();
    this._spawnStrayAtNode(fakeNode, dogData, false, 0);
    const created = this.activeStrays[this.activeStrays.length - 1];
    created.revealed = true;
    created.flushCooldown = 5.0;
    this.spatialAudio?.playSpatialWhimper(created.worldPos, 1.08);
    this._spawnAcousticRipples(created.worldPos);
    return created;
  }

  createRandomFoundDogData() {
    return this._generateStrayDogData();
  }

  getNearestStray(pos) {
    let best = null;
    let bestD = Infinity;
    for (const s of this.activeStrays) {
      const d = dist2D(pos.x, pos.z, s.worldPos.x, s.worldPos.z);
      if (d < bestD) {
        bestD = d;
        best = { stray: s, dist: d, worldPos: s.worldPos };
      }
    }
    return best;
  }

  /**
   * Flushes a startled stray to an adjacent hiding node 15-35u away (never despawns!).
   */
  _flushStray(stray, onToast) {
    const used = new Set(this.activeStrays.map((s) => s.nodeId));
    const candidates = this.gameData.worldNodes.straySpawnNodes
      .filter((n) => !used.has(n.id))
      .map((n) => {
        const w = mapToWorld(n.x, n.z);
        return { node: n, w, d: dist2D(w.x, w.z, stray.worldPos.x, stray.worldPos.z) };
      })
      .sort((a, b) => Math.abs(a.d - 22) - Math.abs(b.d - 22));

    const next = candidates[0];
    if (!next) return;

    stray.nodeId = next.node.id;
    const ny = getTerrainHeight(next.w.x, next.w.z);
    stray.worldPos.set(next.w.x, ny, next.w.z);
    stray.rig.rootGroup.position.copy(stray.worldPos);
    stray.flushCooldown = 4.0;
    stray.revealed = false;
    if (stray.pawGroup) {
      this.scene.remove(stray.pawGroup);
    }
    stray.pawGroup = this._createPawprints(next.w.x, next.w.z);
    this.scene.add(stray.pawGroup);

    this.spatialAudio?.playSpatialWhimper(stray.worldPos, 1.15);
    this._spawnAcousticRipples(stray.worldPos);
    onToast?.('You startled a hiding stray! Hold Shift / Sneak to approach gently.', 'warn');
  }

  update(dt, playerPos, playerSpeed, playerCrouching, inMiniGame, onToast) {
    // Animate expanding 3D translucent amber acoustic ripple rings
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.age += dt;
      if (r.age < 0) {
        r.mesh.visible = false;
        continue;
      }
      r.mesh.visible = true;
      const t = r.age / r.maxAge;
      if (t >= 1) {
        this.scene.remove(r.mesh);
        r.mat.dispose();
        this.ripples.splice(i, 1);
      } else {
        const scale = 1 + t * 6.5;
        r.mesh.scale.set(scale, scale, 1);
        r.mat.opacity = (1 - t) * 0.68;
      }
    }

    if (inMiniGame) return;

    for (const s of this.activeStrays) {
      if (s.flushCooldown > 0) s.flushCooldown -= dt;
      const d = dist2D(playerPos.x, playerPos.z, s.worldPos.x, s.worldPos.z);

      // Tri-modal whimper + 3D amber ripple rings within 30u
      if (d <= 32) {
        s.pulseTimer -= dt;
        if (s.pulseTimer <= 0) {
          this.spatialAudio?.playSpatialWhimper(s.worldPos, s.dogData.breedId === 'scruffy_terrier' ? 1.12 : 0.96);
          this._spawnAcousticRipples(s.worldPos);
          s.pulseTimer = 3.4 + Math.random() * 1.4;
        }
      }

      // Approach physics: running within 9.5u startles unmarked strays!
      // On Day 1 S1, give a gentle coaching warning before flushing so new players learn Sneak safely!
      if (!s.markedDen && s.flushCooldown <= 0 && d < 9.5 && playerSpeed > 5.0 && !playerCrouching) {
        if (s.nodeId === 'S1' && !s._warnedOnce) {
          s._warnedOnce = true;
          s.flushCooldown = 2.8;
          this.spatialAudio?.playSpatialWhimper(s.worldPos, 1.18);
          this._spawnAcousticRipples(s.worldPos);
          onToast?.(`🤫 Careful! Hold Shift or tap 🤫 Sneak so you don't spook ${s.dogData.name}!`, 'warn');
          continue;
        }
        this._flushStray(s, onToast);
        continue;
      }

      // Crouching or walking gently reveals the peeking stray within 11u
      if (d < 11 && (playerCrouching || s.markedDen || playerSpeed <= 4.5)) {
        s.revealed = true;
      }

      // Face player cautiously when nearby
      const yaw = Math.atan2(playerPos.x - s.worldPos.x, playerPos.z - s.worldPos.z);
      s.rig.rootGroup.rotation.y = yaw;
      s.rig.setStatusLabel(
        s.markedDen
          ? `🐾 ${s.dogData.name} (Den)`
          : s.revealed
            ? `🐕 ${s.dogData.name}`
            : ''
      );

      updateDogRigAnimation(s.rig, dt, {
        speed: 0,
        pose: s.markedDen ? 'curious' : d < 12 ? 'tense' : 'nap',
        mood: s.markedDen ? 0.65 : 0.25
      });
    }
  }
}
