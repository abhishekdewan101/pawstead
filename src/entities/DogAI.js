import * as THREE from 'three';
import { createDogRig, updateDogRigAnimation } from './DogMeshFactory.js';
import { LANDMARKS, getTerrainHeight, mapToWorld, dist2D } from '../world/WorldCoords.js';

function lerpYaw(current, target, alpha) {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

/**
 * Manages the Personal Mentor Dog (Milo), Sanctuary Rescues, Daycare Dogs,
 * and newly rescued leashed followers.
 *
 * Features Milo's Active "Lead-and-Wait" Scent-Tracking with 3D Golden Scent Ribbons:
 *   follow -> lead_trot (nose down, 6-8u ahead, swirling scent wisps) ->
 *   wait_for_player (turns back, wags, boofs until you catch up) ->
 *   crouch_point (low crouched point outside hiding spot!)
 */
export class DogAIManager {
  constructor(scene, collisionGrid, gameData, spatialAudio) {
    this.scene = scene;
    this.collisionGrid = collisionGrid;
    this.gameData = gameData;
    this.spatialAudio = spatialAudio;

    this.mentorRig = null;
    this.mentorPos = new THREE.Vector3();
    this.mentorYaw = 0;
    this.mentorScentMode = 'follow'; // 'follow' | 'lead_trot' | 'wait_for_player' | 'crouch_point'
    this.mentorBoofCooldown = 0;
    this.mentorOverridePose = null;
    this.mentorTargetPos = null;

    // 3D Swirling Golden Scent Ribbon Wisps emitted from Milo's nose toward active scent!
    this._scentWisps = [];
    this._scentSpawnTimer = 0;
    this._scentGeo = new THREE.OctahedronGeometry(0.11, 0);

    this.sanctuaryEntities = new Map();
    this.leashedRescue = null;
    this._yardExpanded = false;
    this._yardMaxX = 19;
  }

  getBreed(breedId) {
    return (
      this.gameData.dogBreeds.find((b) => b.id === breedId) ||
      this.gameData.dogBreeds[0]
    );
  }

  spawnMentor(mentorState, playerPos) {
    if (this.mentorRig) {
      this.scene.remove(this.mentorRig.rootGroup);
    }
    const breed = this.getBreed(mentorState.breed || 'golden_mentor');
    this.mentorRig = createDogRig(breed, { isMentor: true });
    this.mentorRig.setMentorGear(
      mentorState.gear?.scentBandana,
      mentorState.gear?.trainingWhistle
    );
    this.mentorPos.set(
      playerPos.x + 2.2,
      getTerrainHeight(playerPos.x + 2.2, playerPos.z + 1.5),
      playerPos.z + 1.5
    );
    this.mentorRig.rootGroup.position.copy(this.mentorPos);
    this.scene.add(this.mentorRig.rootGroup);
  }

  syncSanctuaryDogs(sanctuaryDogs, daycareDog, yardExpanded) {
    const activeIds = new Set();
    const allDogs = [...sanctuaryDogs];
    if (daycareDog) allDogs.push(daycareDog);

    for (const dog of allDogs) {
      activeIds.add(dog.id);
      let ent = this.sanctuaryEntities.get(dog.id);
      if (!ent) {
        const breed = this.getBreed(dog.breedId);
        const rig = createDogRig(breed, {
          collarColor: dog.isDaycare ? '#E6A83A' : null
        });
        const spawn = this._getSafeLawnSpot(this.sanctuaryEntities.size, yardExpanded);
        rig.rootGroup.position.set(spawn.x, getTerrainHeight(spawn.x, spawn.z), spawn.z);
        this.scene.add(rig.rootGroup);
        ent = {
          dog,
          rig,
          yaw: Math.random() * Math.PI * 2,
          state: 'wander',
          timer: 1 + Math.random() * 3,
          waypoint: new THREE.Vector3(spawn.x, 0, spawn.z),
          overridePose: null,
          overridePos: null
        };
        this.sanctuaryEntities.set(dog.id, ent);
      } else {
        ent.dog = dog;
      }

      ent.rig.setMuddy(dog.hygiene < 60);
      this._updateDogStatusLabel(ent, dog);
    }

    for (const [id, ent] of this.sanctuaryEntities.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(ent.rig.rootGroup);
        this.sanctuaryEntities.delete(id);
      }
    }
    this._yardExpanded = !!yardExpanded;
    this._yardMaxX = yardExpanded ? 37 : 19;
  }

  _getSafeLawnSpot(index, yardExpanded = false) {
    const slots = [
      [2, -38], [6, -42], [10, -37], [3, -47], [9, -48],
      [13, -43], [-2, -49], [14, -52], [26, -50], [31, -55]
    ];
    const [mx, mz] = slots[index % slots.length];
    const clampedX = yardExpanded ? mx : Math.min(16, mx);
    const w = mapToWorld(clampedX, mz);
    const res = this.collisionGrid.resolveCircle(w.x, w.z, 0.55);
    return { x: res.x, z: res.z };
  }

  gatherSanctuaryDogsForMorning(yardExpanded) {
    let idx = 0;
    for (const ent of this.sanctuaryEntities.values()) {
      ent.overridePos = null;
      ent.overridePose = null;
      const spot = this._getSafeLawnSpot(idx++, yardExpanded);
      const y = getTerrainHeight(spot.x, spot.z);
      ent.rig.rootGroup.position.set(spot.x, y, spot.z);
      ent.rig.rootGroup.visible = true;
      ent.waypoint.set(spot.x, y, spot.z);
      ent.state = 'idle';
      ent.timer = 1.5 + Math.random() * 2.5;
    }
  }

  _updateDogStatusLabel(ent, dog) {
    if (ent.tempHeartTimer > 0) {
      ent.rig.setStatusLabel('❤️');
      return;
    }
    if (dog.isDaycare) {
      ent.rig.setStatusLabel(dog.hunger < 65 ? '🥣' : '⭐');
      return;
    }
    if (dog.hygiene < 60) {
      ent.rig.setStatusLabel('🫧', 'rgba(241, 224, 198, 0.95)');
    } else if (dog.hunger < 55) {
      ent.rig.setStatusLabel('🥣', 'rgba(255, 240, 200, 0.95)');
    } else if (dog.trust >= 70 && dog.hygiene >= 70 && dog.hunger >= 50) {
      ent.rig.setStatusLabel('💌', 'rgba(225, 243, 226, 0.95)');
    } else {
      ent.rig.setStatusLabel('');
    }
  }

  startLeashedRescue(dogData, startWorldPos) {
    if (this.leashedRescue) {
      this.scene.remove(this.leashedRescue.rig.rootGroup);
    }
    const breed = this.getBreed(dogData.breedId);
    const rig = createDogRig(breed, {});
    rig.setMuddy(true);
    rig.rootGroup.position.copy(startWorldPos);
    rig.setStatusLabel('🐾');
    this.scene.add(rig.rootGroup);
    this.leashedRescue = { dogData, rig, yaw: 0 };
  }

  clearLeashedRescue() {
    if (!this.leashedRescue) return null;
    const data = this.leashedRescue.dogData;
    this.scene.remove(this.leashedRescue.rig.rootGroup);
    this.leashedRescue = null;
    return data;
  }

  petDog(dogId) {
    const ent = this.sanctuaryEntities.get(dogId);
    if (ent) {
      ent.tempHeartTimer = 2.6;
      ent.rig.setStatusLabel('❤️');
    }
  }

  petMentor(name) {
    if (this.mentorRig) {
      this._mentorHeartTimer = 2.6;
      this.mentorRig.setStatusLabel(`❤️ ${name}`);
    }
  }

  getClosestSanctuaryDog(pos, maxDist = 4.2) {
    let best = null;
    let bestD = maxDist;
    for (const ent of this.sanctuaryEntities.values()) {
      const d = dist2D(pos.x, pos.z, ent.rig.rootGroup.position.x, ent.rig.rootGroup.position.z);
      if (d < bestD) {
        bestD = d;
        best = ent;
      }
    }
    return best;
  }

  _spawnScentWisp(fromPos, toPos, hexColor = 0xFFD966) {
    const mat = new THREE.MeshBasicMaterial({
      color: hexColor,
      transparent: true,
      opacity: 0.85
    });
    const mesh = new THREE.Mesh(this._scentGeo, mat);
    mesh.position.set(fromPos.x, fromPos.y + 0.55, fromPos.z);
    const dx = toPos.x - fromPos.x;
    const dz = toPos.z - fromPos.z;
    const len = Math.hypot(dx, dz) || 1;
    const speed = 3.4;
    this.scene.add(mesh);
    this._scentWisps.push({
      mesh,
      mat,
      vx: (dx / len) * speed,
      vz: (dz / len) * speed,
      age: 0,
      maxAge: 1.45,
      swirlSeed: Math.random() * 6.28
    });
  }

  _updateScentWisps(dt) {
    for (let i = this._scentWisps.length - 1; i >= 0; i--) {
      const w = this._scentWisps[i];
      w.age += dt;
      const t = w.age / w.maxAge;
      if (t >= 1) {
        this.scene.remove(w.mesh);
        w.mat.dispose();
        this._scentWisps.splice(i, 1);
      } else {
        w.mesh.position.x += w.vx * dt + Math.sin(w.age * 7 + w.swirlSeed) * 0.65 * dt;
        w.mesh.position.z += w.vz * dt + Math.cos(w.age * 7 + w.swirlSeed) * 0.65 * dt;
        w.mesh.position.y += (0.45 + Math.sin(w.age * 5) * 0.25) * dt;
        w.mesh.rotation.y += dt * 4;
        const s = 0.7 + Math.sin(t * Math.PI) * 0.75;
        w.mesh.scale.setScalar(s);
        w.mat.opacity = Math.sin(t * Math.PI) * 0.85;
      }
    }
  }

  update(dt, ctx) {
    const {
      playerPos,
      gameState,
      nearestStray,
      activeQuestTarget,
      nearestTreasureForage,
      fetchBall,
      inMiniGame
    } = ctx;

    this._updateScentWisps(dt);

    if (this._mentorHeartTimer > 0) {
      this._mentorHeartTimer -= dt;
      if (this._mentorHeartTimer <= 0 && this.mentorRig) {
        this.mentorRig.setStatusLabel('');
      }
    }
    if (this.mentorBoofCooldown > 0) this.mentorBoofCooldown -= dt;

    // 1. Update Personal Mentor Dog (Milo)
    if (this.mentorRig) {
      this.mentorRig.setMentorGear(
        gameState.mentorDog.gear?.scentBandana,
        gameState.mentorDog.gear?.trainingWhistle
      );

      if (inMiniGame && this.mentorOverridePose) {
        if (this.mentorTargetPos) {
          this.mentorPos.lerp(this.mentorTargetPos, Math.min(1, dt * 8));
          this.mentorRig.rootGroup.position.copy(this.mentorPos);
        }
        this.mentorRig.rootGroup.rotation.y = lerpYaw(
          this.mentorRig.rootGroup.rotation.y,
          this.mentorYaw,
          Math.min(1, dt * 10)
        );
        updateDogRigAnimation(this.mentorRig, dt, {
          speed: 0,
          pose: this.mentorOverridePose,
          mood: 0.9
        });
      } else {
        this._updateMentorFreeRoam(
          dt,
          playerPos,
          gameState,
          nearestStray,
          activeQuestTarget,
          nearestTreasureForage,
          fetchBall
        );
      }
    }

    // 2. Update Sanctuary & Daycare Dogs (+ passive Zoomie Gremlin & Agility Ramp perks!)
    const hasRamp = gameState.placedUpgrades?.some((u) => u.type === 'agility_ramp');
    const hasZoomie = gameState.sanctuaryDogs?.some((d) => d.personality === 'zoomie_gremlin');
    for (const ent of this.sanctuaryEntities.values()) {
      if (!inMiniGame && !ent.dog.isDaycare) {
        if (hasZoomie && ent.dog.personality !== 'zoomie_gremlin') {
          ent.dog.enrichment = Math.min(100, (ent.dog.enrichment || 50) + dt * 0.45);
        }
        if (hasRamp && ent.dog.personality === 'zoomie_gremlin') {
          ent.dog.enrichment = Math.min(100, (ent.dog.enrichment || 50) + dt * 0.75);
        }
      }
      if (ent.tempHeartTimer > 0) {
        ent.tempHeartTimer -= dt;
        if (ent.tempHeartTimer <= 0) this._updateDogStatusLabel(ent, ent.dog);
      }

      if (ent.overridePos) {
        ent.rig.rootGroup.position.lerp(ent.overridePos, Math.min(1, dt * 8));
        ent.rig.rootGroup.rotation.y = lerpYaw(ent.rig.rootGroup.rotation.y, ent.yaw, Math.min(1, dt * 10));
        updateDogRigAnimation(ent.rig, dt, {
          speed: 0,
          pose: ent.overridePose || 'idle',
          mood: Math.max(0.25, ent.dog.trust / 100)
        });
        continue;
      }

      this._updateYardDog(dt, ent, fetchBall, playerPos, inMiniGame);
    }

    // 3. Update Leashed Rescue Dog
    if (this.leashedRescue) {
      const pos = this.leashedRescue.rig.rootGroup.position;
      const targetX = playerPos.x - 1.7;
      const targetZ = playerPos.z + 1.4;
      const dx = targetX - pos.x;
      const dz = targetZ - pos.z;
      const d = Math.hypot(dx, dz);
      let spd = 0;
      if (d > 1.3) {
        spd = Math.min(8.0, d * 2.5);
        pos.x += (dx / d) * spd * dt;
        pos.z += (dz / d) * spd * dt;
        pos.y = getTerrainHeight(pos.x, pos.z);
        this.leashedRescue.yaw = lerpYaw(this.leashedRescue.yaw, Math.atan2(dx, dz), Math.min(1, dt * 10));
        this.leashedRescue.rig.rootGroup.rotation.y = this.leashedRescue.yaw;
      }
      updateDogRigAnimation(this.leashedRescue.rig, dt, {
        speed: spd,
        pose: spd > 0.3 ? 'trot' : 'idle',
        mood: 0.72
      });
    }
  }

  _updateMentorFreeRoam(
    dt,
    playerPos,
    gameState,
    nearestStray,
    activeQuestTarget,
    nearestTreasureForage,
    fetchBall
  ) {
    const trackRadius = gameState.mentorDog.gear?.scentBandana
      ? this.gameData.startingState.mentorDog.bandanaTrackingRadius
      : this.gameData.startingState.mentorDog.baseTrackingRadius;

    // Fetch ball chase takes priority in yard!
    if (fetchBall && fetchBall.active) {
      const dx = fetchBall.pos.x - this.mentorPos.x;
      const dz = fetchBall.pos.z - this.mentorPos.z;
      const d = Math.hypot(dx, dz);
      if (d > 1.1) {
        const spd = 8.4;
        const resolved = this.collisionGrid.resolveCircle(
          this.mentorPos.x + (dx / d) * spd * dt,
          this.mentorPos.z + (dz / d) * spd * dt,
          0.45
        );
        this.mentorPos.set(resolved.x, getTerrainHeight(resolved.x, resolved.z), resolved.z);
        this.mentorYaw = lerpYaw(this.mentorYaw, Math.atan2(dx, dz), Math.min(1, dt * 12));
        this.mentorRig.rootGroup.position.copy(this.mentorPos);
        this.mentorRig.rootGroup.rotation.y = this.mentorYaw;
        updateDogRigAnimation(this.mentorRig, dt, { speed: spd, pose: 'trot', mood: 1.0 });
        return;
      }
    }

    // Priority scent targets: 1) Hidden Stray (unlimited range on Day 1 Beat 1 so Milo immediately leads from yard!),
    // 2) Lost Quest Item, 3) Nearby Forest Pinecone/Truffle!
    const day1GuidedLead = gameState.day === 1 && gameState.day1Beat === 1 && !this.leashedRescue;
    let scent = null;
    if (!this.leashedRescue && nearestStray && (day1GuidedLead || nearestStray.dist <= trackRadius)) {
      scent = {
        pos: nearestStray.worldPos,
        stopDist: 8.8, // halt gently outside cover so Milo never spooks the stray!
        kind: 'stray',
        leadIcon: '🐾 Follow!',
        pointIcon: '🤫 Sneak!',
        wispHex: 0xFFCF70
      };
    } else if (
      activeQuestTarget &&
      dist2D(playerPos.x, playerPos.z, activeQuestTarget.x, activeQuestTarget.z) <= trackRadius
    ) {
      scent = {
        pos: new THREE.Vector3(activeQuestTarget.x, 0, activeQuestTarget.z),
        stopDist: 3.0,
        kind: 'quest',
        leadIcon: '🔎 Follow!',
        pointIcon: '🔎 Here!',
        wispHex: 0x9AD9F5
      };
    } else if (
      nearestTreasureForage &&
      dist2D(playerPos.x, playerPos.z, nearestTreasureForage.worldPos.x, nearestTreasureForage.worldPos.z) <= 18
    ) {
      scent = {
        pos: nearestTreasureForage.worldPos,
        stopDist: 2.6,
        kind: 'forage',
        leadIcon: '🍄 Scent!',
        pointIcon: '🍄 Here!',
        wispHex: 0xA8E07B
      };
    }

    if (scent) {
      const distMiloToTarget = dist2D(this.mentorPos.x, this.mentorPos.z, scent.pos.x, scent.pos.z);
      const distMiloToPlayer = dist2D(this.mentorPos.x, this.mentorPos.z, playerPos.x, playerPos.z);

      // Continuously stream gentle golden 3D scent ribbon wisps from Milo toward the target!
      this._scentSpawnTimer -= dt;
      if (this._scentSpawnTimer <= 0) {
        this._spawnScentWisp(this.mentorPos, scent.pos, scent.wispHex);
        this._scentSpawnTimer = 0.24;
      }

      // Stage 3: Arrived right outside hiding spot -> Low crouched point toward target!
      if (distMiloToTarget <= scent.stopDist) {
        this.mentorScentMode = 'crouch_point';
        const bearing = Math.atan2(scent.pos.x - this.mentorPos.x, scent.pos.z - this.mentorPos.z);
        this.mentorYaw = lerpYaw(this.mentorYaw, bearing, Math.min(1, dt * 9));
        this.mentorRig.rootGroup.rotation.y = this.mentorYaw;
        this.mentorRig.rootGroup.position.copy(this.mentorPos);
        if (this._mentorHeartTimer <= 0) {
          this.mentorRig.setStatusLabel(scent.pointIcon, 'rgba(255, 232, 175, 0.96)');
        }
        updateDogRigAnimation(this.mentorRig, dt, { speed: 0, pose: 'point_whimper', mood: 0.8 });
        return;
      }

      // Transition between lead_trot & wait_for_player so Milo leads 6-8u ahead, then waits & looks back!
      if (this.mentorScentMode === 'wait_for_player') {
        if (distMiloToPlayer <= 4.8) {
          this.mentorScentMode = 'lead_trot';
        }
      } else {
        if (distMiloToPlayer >= 7.6) {
          this.mentorScentMode = 'wait_for_player';
          if (this.mentorBoofCooldown <= 0) {
            this.spatialAudio?.playBark(true);
            this.mentorBoofCooldown = 4.2;
          }
        } else {
          this.mentorScentMode = 'lead_trot';
        }
      }

      if (this.mentorScentMode === 'wait_for_player') {
        // Turn back to face player, wag eagerly & bounce until you catch up!
        const toPlayerYaw = Math.atan2(
          playerPos.x - this.mentorPos.x,
          playerPos.z - this.mentorPos.z
        );
        this.mentorYaw = lerpYaw(this.mentorYaw, toPlayerYaw, Math.min(1, dt * 8));
        this.mentorRig.rootGroup.rotation.y = this.mentorYaw;
        this.mentorRig.rootGroup.position.copy(this.mentorPos);
        if (this._mentorHeartTimer <= 0) {
          this.mentorRig.setStatusLabel(scent.leadIcon, 'rgba(255, 232, 175, 0.96)');
        }
        updateDogRigAnimation(this.mentorRig, dt, { speed: 0, pose: 'look_back', mood: 0.98 });
        return;
      }

      // Stage 1: Active Lead-Trot — route cleanly through the Adoption Gate if Milo is inside the fenced yard!
      const gate = LANDMARKS.adoptionGate;
      const needGateRoute =
        this.mentorPos.z > gate.z + 1.2 &&
        scent.pos.z < gate.z - 1.2 &&
        Math.abs(this.mentorPos.x - gate.x) > 2.2;
      const steerX = needGateRoute ? gate.x : scent.pos.x;
      const steerZ = needGateRoute ? gate.z - 2.0 : scent.pos.z;

      const dx = steerX - this.mentorPos.x;
      const dz = steerZ - this.mentorPos.z;
      const d = Math.hypot(dx, dz) || 1;
      const leadSpd = 5.6;
      const resolved = this.collisionGrid.resolveCircle(
        this.mentorPos.x + (dx / d) * leadSpd * dt,
        this.mentorPos.z + (dz / d) * leadSpd * dt,
        0.45
      );
      this.mentorPos.set(resolved.x, getTerrainHeight(resolved.x, resolved.z), resolved.z);
      this.mentorYaw = lerpYaw(this.mentorYaw, Math.atan2(dx, dz), Math.min(1, dt * 10));
      this.mentorRig.rootGroup.position.copy(this.mentorPos);
      this.mentorRig.rootGroup.rotation.y = this.mentorYaw;
      if (this._mentorHeartTimer <= 0) {
        this.mentorRig.setStatusLabel(scent.leadIcon, 'rgba(255, 232, 175, 0.96)');
      }
      updateDogRigAnimation(this.mentorRig, dt, { speed: leadSpd, pose: 'sniff_lead', mood: 0.92 });
      return;
    }

    // No active scent — follow player happily at heel!
    this.mentorScentMode = 'follow';
    if (this._mentorHeartTimer <= 0) {
      this.mentorRig.setStatusLabel('');
    }

    const desiredDist = 2.6;
    const dx = playerPos.x - this.mentorPos.x;
    const dz = playerPos.z - this.mentorPos.z;
    const d = Math.hypot(dx, dz);
    let spd = 0;

    if (d > desiredDist) {
      spd = d > 9 ? 9.4 : Math.min(7.8, (d - desiredDist + 1.2) * 2.4);
      const nx = this.mentorPos.x + (dx / d) * spd * dt;
      const nz = this.mentorPos.z + (dz / d) * spd * dt;
      const resolved = this.collisionGrid.resolveCircle(nx, nz, 0.45);
      this.mentorPos.set(resolved.x, getTerrainHeight(resolved.x, resolved.z), resolved.z);
      this.mentorYaw = lerpYaw(this.mentorYaw, Math.atan2(dx, dz), Math.min(1, dt * 10));
    }

    this.mentorRig.rootGroup.position.copy(this.mentorPos);
    this.mentorRig.rootGroup.rotation.y = this.mentorYaw;
    updateDogRigAnimation(this.mentorRig, dt, {
      speed: spd,
      pose: spd > 0.3 ? 'trot' : 'idle',
      mood: 0.92
    });
  }

  _updateYardDog(dt, ent, fetchBall, playerPos, inMiniGame) {
    const pos = ent.rig.rootGroup.position;
    let target = ent.waypoint;
    let spd = 0;
    let pose = 'idle';

    if (this._globalVoiceCd > 0) this._globalVoiceCd -= dt;
    if (ent.voiceCooldown > 0) ent.voiceCooldown -= dt;
    const wasExpressing = ent.expressTimer > 0;
    if (ent.expressTimer > 0) ent.expressTimer -= dt;
    if (wasExpressing && ent.expressTimer <= 0) {
      this._updateDogStatusLabel(ent, ent.dog);
    }

    // Fetch Ball ALWAYS takes top priority over idle vocalization!
    if (fetchBall && fetchBall.active) {
      const dx = fetchBall.pos.x - pos.x;
      const dz = fetchBall.pos.z - pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 1.0) {
        spd = ent.dog.personality === 'zoomie_gremlin' ? 7.6 : 6.0;
        const resolved = this.collisionGrid.resolveCircle(
          pos.x + (dx / d) * spd * dt,
          pos.z + (dz / d) * spd * dt,
          0.45
        );
        pos.set(resolved.x, getTerrainHeight(resolved.x, resolved.z), resolved.z);
        ent.yaw = lerpYaw(ent.yaw, Math.atan2(dx, dz), Math.min(1, dt * 10));
        ent.rig.rootGroup.rotation.y = ent.yaw;
        updateDogRigAnimation(ent.rig, dt, { speed: spd, pose: 'trot', mood: 0.95 });
        return;
      }
    }

    // Expressive Dog Voices & Body Language when you walk nearby!
    if (!inMiniGame && playerPos) {
      const distP = dist2D(pos.x, pos.z, playerPos.x, playerPos.z);
      if (
        distP < 6.8 &&
        (!ent.voiceCooldown || ent.voiceCooldown <= 0) &&
        (!this._globalVoiceCd || this._globalVoiceCd <= 0)
      ) {
        if (ent.dog.hunger < 60) {
          ent.voiceCooldown = 9.5;
          this._globalVoiceCd = 2.2;
          ent.expressTimer = 2.6;
          ent.expressPose = 'sit';
          ent.rig.setStatusLabel('🥺🥣', 'rgba(255, 240, 200, 0.96)');
          this.spatialAudio?.playHungryWhine();
        } else if (!ent.dog.isDaycare && ent.dog.hygiene < 60) {
          ent.voiceCooldown = 10.5;
          this._globalVoiceCd = 2.2;
          ent.expressTimer = 2.2;
          ent.expressPose = 'shake_telegraph';
          ent.rig.setStatusLabel('🫧!', 'rgba(241, 224, 198, 0.96)');
          this.spatialAudio?.playMuddySigh();
        } else if ((ent.dog.enrichment || 60) < 62) {
          ent.voiceCooldown = 10.0;
          this._globalVoiceCd = 2.2;
          ent.expressTimer = 2.4;
          ent.expressPose = 'play_bow';
          ent.rig.setStatusLabel('🎾!', 'rgba(232, 247, 220, 0.96)');
          this.spatialAudio?.playPlayfulYip();
        }
      }

      if (ent.expressTimer > 0 && distP < 8.5) {
        const faceYaw = Math.atan2(playerPos.x - pos.x, playerPos.z - pos.z);
        ent.yaw = lerpYaw(ent.yaw, faceYaw, Math.min(1, dt * 8));
        ent.rig.rootGroup.rotation.y = ent.yaw;
        updateDogRigAnimation(ent.rig, dt, {
          speed: 0,
          pose: ent.expressPose || 'curious',
          mood: Math.max(0.3, (ent.dog.trust || 60) / 100)
        });
        return;
      }
    }

    ent.timer -= dt;
    if (ent.timer <= 0) {
      if (ent.state === 'wander') {
        ent.state = ent.dog.personality === 'senior_napper' ? 'nap' : Math.random() < 0.32 ? 'nap' : 'idle';
        ent.timer = 2.5 + Math.random() * 4.0;
      } else {
        ent.state = 'wander';
        ent.timer = 3.5 + Math.random() * 4.0;
        const maxX = this._yardExpanded ? 35 : 17;
        const mx = -4 + Math.random() * (maxX + 4);
        const mz = mx > 19 ? -66 + Math.random() * 24 : -58 + Math.random() * 32;
        const w = mapToWorld(mx, mz);
        ent.waypoint.set(w.x, getTerrainHeight(w.x, w.z), w.z);
      }
    }

    if (ent.state === 'wander') {
      const dx = target.x - pos.x;
      const dz = target.z - pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.7) {
        spd = ent.dog.personality === 'zoomie_gremlin' ? 4.4 : 2.5;
        const resolved = this.collisionGrid.resolveCircle(
          pos.x + (dx / d) * spd * dt,
          pos.z + (dz / d) * spd * dt,
          0.45
        );
        const maxAllowedX = this._yardExpanded && resolved.z > 39 ? 37.5 : 19.2;
        const clampedX = Math.max(-23.2, Math.min(maxAllowedX, resolved.x));
        const clampedZ = Math.max(21.2, Math.min(68.8, resolved.z));
        pos.set(clampedX, getTerrainHeight(clampedX, clampedZ), clampedZ);
        ent.yaw = lerpYaw(ent.yaw, Math.atan2(dx, dz), Math.min(1, dt * 8));
        pose = 'trot';
      } else {
        ent.state = 'idle';
      }
    } else if (ent.state === 'nap') {
      pose = 'nap';
    } else {
      pose = 'idle';
    }

    ent.rig.rootGroup.rotation.y = ent.yaw;
    updateDogRigAnimation(ent.rig, dt, {
      speed: spd,
      pose,
      mood: Math.max(0.25, (ent.dog.trust || 60) / 100)
    });
  }
}
