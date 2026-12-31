import * as THREE from 'three';
import { createDogRig, updateDogRigAnimation } from './DogMeshFactory.js';
import { getTerrainHeight, mapToWorld, dist2D } from '../world/WorldCoords.js';

function lerpYaw(current, target, alpha) {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

/**
 * Manages the Personal Mentor Dog (Milo), Sanctuary Rescues, Daycare Dogs,
 * and newly rescued leashed followers.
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
    this.mentorState = 'follow'; // follow | point_whimper | play_bow | demo | fetch
    this.mentorBoofCooldown = 0;
    this.mentorOverridePose = null;
    this.mentorTargetPos = null;

    // Active sanctuary + daycare dog visual entities: Map<dogId, Entity>
    this.sanctuaryEntities = new Map();

    // Currently leashed newly rescued dog walking home with player
    this.leashedRescue = null;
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
    this.mentorPos.set(playerPos.x + 2.2, getTerrainHeight(playerPos.x + 2.2, playerPos.z + 1.5), playerPos.z + 1.5);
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

      // Sync visual hygiene & status icon
      ent.rig.setMuddy(dog.hygiene < 60);
      this._updateDogStatusLabel(ent, dog);
    }

    // Remove departed or adopted dogs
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
    // Open sunlit central lawn clearly in front of the Caretaker Cabin & away from fences/tub!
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

  /**
   * Called every morning wake-up (and on save load) so every rescued dog is visibly waiting
   * on the sunlit central Sanctuary lawn and never hidden behind the Cabin or stuck!
   */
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
      ent.rig.setStatusLabel('❤️ ' + dog.name);
      return;
    }
    if (dog.isDaycare) {
      ent.rig.setStatusLabel(dog.hunger < 65 ? `🥣 ${dog.name}` : `⭐ ${dog.name}`);
      return;
    }
    if (dog.hygiene < 60) {
      ent.rig.setStatusLabel(`🫧 Muddy`, 'rgba(241, 224, 198, 0.95)');
    } else if (dog.hunger < 55) {
      ent.rig.setStatusLabel(`🥣 Hungry`, 'rgba(255, 240, 200, 0.95)');
    } else if (dog.trust >= 70 && dog.hygiene >= 70 && dog.hunger >= 50) {
      ent.rig.setStatusLabel(`💌 Ready!`, 'rgba(225, 243, 226, 0.95)');
    } else {
      ent.rig.setStatusLabel(dog.name);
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
    rig.setStatusLabel('🐾 Follow Home');
    this.scene.add(rig.rootGroup);
    this.leashedRescue = {
      dogData,
      rig,
      yaw: 0
    };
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
      ent.rig.setStatusLabel('❤️ ' + ent.dog.name);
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

  update(dt, ctx) {
    const {
      playerPos,
      gameState,
      nearestStray,
      activeQuestTarget,
      fetchBall,
      inMiniGame
    } = ctx;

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
        this._updateMentorFreeRoam(dt, playerPos, gameState, nearestStray, activeQuestTarget, fetchBall);
      }
    }

    // 2. Update Sanctuary & Daycare Dogs (+ passive Zoomie Gremlin & Agility Ramp enrichment perks!)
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

      this._updateYardDog(dt, ent, fetchBall);
    }

    // 3. Update Leashed Rescue Dog following player back to Sanctuary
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

  _updateMentorFreeRoam(dt, playerPos, gameState, nearestStray, activeQuestTarget, fetchBall) {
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

    // Check stray tracking or Bark Board lost-item sniffing
    let pointTarget = null;
    let pointLabel = '';
    if (nearestStray && nearestStray.dist <= trackRadius && nearestStray.dist > 5.5) {
      pointTarget = nearestStray.worldPos;
      pointLabel = '🐾 Scent!';
    } else if (activeQuestTarget && dist2D(playerPos.x, playerPos.z, activeQuestTarget.x, activeQuestTarget.z) <= trackRadius) {
      pointTarget = activeQuestTarget;
      pointLabel = '🔎 Sniff!';
    }

    const distToPlayer = dist2D(this.mentorPos.x, this.mentorPos.z, playerPos.x, playerPos.z);

    if (pointTarget && distToPlayer < 9.0) {
      // Point toward stray / lost item!
      const bx = pointTarget.x - this.mentorPos.x;
      const bz = pointTarget.z - this.mentorPos.z;
      const bearing = Math.atan2(bx, bz);
      this.mentorYaw = lerpYaw(this.mentorYaw, bearing, Math.min(1, dt * 8));
      this.mentorRig.rootGroup.rotation.y = this.mentorYaw;
      this.mentorRig.rootGroup.position.copy(this.mentorPos);
      if (this._mentorHeartTimer <= 0) {
        this.mentorRig.setStatusLabel(pointLabel, 'rgba(255, 232, 175, 0.96)');
      }
      if (this.mentorBoofCooldown <= 0) {
        this.spatialAudio?.playBark(false);
        this.mentorBoofCooldown = 7.5;
      }
      updateDogRigAnimation(this.mentorRig, dt, {
        speed: 0,
        pose: 'point_whimper',
        mood: 0.78
      });
      return;
    }

    if (this._mentorHeartTimer <= 0) {
      this.mentorRig.setStatusLabel('');
    }

    // Follow player at cozy heel distance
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

  _updateYardDog(dt, ent, fetchBall) {
    const pos = ent.rig.rootGroup.position;
    let target = ent.waypoint;
    let spd = 0;
    let pose = 'idle';

    // Chase thrown tennis ball inside sanctuary!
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

    ent.timer -= dt;
    if (ent.timer <= 0) {
      if (ent.state === 'wander') {
        ent.state = ent.dog.personality === 'senior_napper' ? 'nap' : Math.random() < 0.32 ? 'nap' : 'idle';
        ent.timer = 2.5 + Math.random() * 4.0;
      } else {
        ent.state = 'wander';
        ent.timer = 3.5 + Math.random() * 4.0;
        // Keep yard wander waypoints in the visible open lawn inside the fence!
        const maxX = this._yardMaxX ? Math.min(this._yardMaxX - 2, 35) : 17;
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
        // Clamp strictly inside the Sanctuary fence (respecting unexpanded vs expanded East Wing!)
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
