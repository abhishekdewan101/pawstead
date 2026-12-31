import * as THREE from 'three';
import { LANDMARKS, getTerrainHeight, dist2D } from '../world/WorldCoords.js';

/**
 * Diegetic 3D Visual Onboarding & World Signifiers (Show, Don't Tell!):
 * 1. Glowing 3D Golden Breadcrumb Arrow orbiting softly around the player's feet pointing to
 *    the current Day 1 beat (Milo -> Barnaby -> Meal Bench -> S1 -> Wash Tub -> Training Lawn)
 *    or active Bark Board quest / Gate Visitor!
 * 2. Live 3D Station Signifier Particles:
 *    - Rising soap bubbles over Wash Tub when any rescue dog is muddy (hygiene < 60)
 *    - Rising warm steam wisps over Meal Bench when any dog is hungry (hunger < 65)
 *    - Orbiting golden sparkles over Training Lawn when a rescue has unused Daily Focus
 *    - Pulsing welcoming ring at the Adoption Gate when a visitor is waiting
 */
export class WorldSignifiers {
  constructor(scene) {
    this.scene = scene;
    this._time = 0;

    // 1. 3D Footstep Breadcrumb Arrow
    this.arrowGroup = new THREE.Group();
    const arrowMat = new THREE.MeshBasicMaterial({
      color: 0xFFCF70,
      transparent: true,
      opacity: 0.92
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.72, 4), arrowMat);
    cone.rotation.x = Math.PI / 2;
    cone.position.z = 1.85;
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.42), arrowMat);
    stem.position.z = 1.38;
    this.arrowGroup.add(cone, stem);
    this.arrowGroup.visible = false;
    this.scene.add(this.arrowGroup);

    // 2. Wash Tub Rising Soap Bubbles (6 pooled spheres)
    const bubGeo = new THREE.IcosahedronGeometry(0.14, 1);
    const bubMat = new THREE.MeshBasicMaterial({
      color: 0xD8F4FF,
      transparent: true,
      opacity: 0.78
    });
    this.washBubbles = this._createRisingPool(LANDMARKS.washTub, bubGeo, bubMat, 6, 1.0);

    // 3. Meal Bench Warm Steam Wisps (5 pooled puffs)
    const stmGeo = new THREE.DodecahedronGeometry(0.16, 0);
    const stmMat = new THREE.MeshBasicMaterial({
      color: 0xFFF8E6,
      transparent: true,
      opacity: 0.65
    });
    this.mealSteam = this._createRisingPool(LANDMARKS.mealBench, stmGeo, stmMat, 5, 1.4);

    // 4. Training Lawn Orbiting Golden Stars (4 pooled diamonds)
    const starGeo = new THREE.OctahedronGeometry(0.18, 0);
    const starMat = new THREE.MeshBasicMaterial({
      color: 0xFFD966,
      transparent: true,
      opacity: 0.9
    });
    this.trainStars = this._createOrbitPool(LANDMARKS.trainingLawn, starGeo, starMat, 4, 2.3);

    // 5. Adoption Gate Visitor Pulse Ring
    const gw = LANDMARKS.adoptionGate;
    this.gateRing = new THREE.Mesh(
      new THREE.RingGeometry(1.5, 2.0, 28),
      new THREE.MeshBasicMaterial({
        color: 0xFFCF70,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide
      })
    );
    this.gateRing.rotation.x = -Math.PI / 2;
    this.gateRing.position.set(gw.x, getTerrainHeight(gw.x, gw.z) + 0.08, gw.z - 2.3);
    this.gateRing.visible = false;
    this.scene.add(this.gateRing);
  }

  _createRisingPool(landmark, geo, mat, count, baseY) {
    const group = new THREE.Group();
    const y = getTerrainHeight(landmark.x, landmark.z);
    group.position.set(landmark.x, y, landmark.z);
    const items = [];
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      group.add(m);
      items.push({
        mesh: m,
        phase: i / count,
        ox: Math.cos(i * 1.9) * 0.85,
        oz: Math.sin(i * 1.9) * 0.85,
        baseY
      });
    }
    group.visible = false;
    this.scene.add(group);
    return { group, items };
  }

  _createOrbitPool(landmark, geo, mat, count, radius) {
    const group = new THREE.Group();
    const y = getTerrainHeight(landmark.x, landmark.z);
    group.position.set(landmark.x, y, landmark.z);
    const items = [];
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      group.add(m);
      items.push({ mesh: m, angle: (i / count) * Math.PI * 2, radius });
    }
    group.visible = false;
    this.scene.add(group);
    return { group, items };
  }

  _getCurrentGuideTarget(state, dogAI, strayManager, villagerManager) {
    if (dogAI.leashedRescue) {
      return LANDMARKS.adoptionGate;
    }
    if (state.day === 1) {
      if (state.day1Beat === 0 && dogAI.mentorRig) {
        return dogAI.mentorPos;
      }
      if (state.day1Beat === 1) {
        const s1 = strayManager.activeStrays[0];
        return s1 ? s1.worldPos : null;
      }
      if (state.day1Beat === 2) {
        const dog = state.sanctuaryDogs?.[0];
        if (dog && !dog.bathedSinceArrival) return LANDMARKS.washTub;
        return null; // Open-ended cozy afternoon!
      }
      if (state.day1Beat >= 3) {
        return LANDMARKS.cabinDoor;
      }
    }
    if (state.day === 2) {
      // Morning Daycare First: Welcome Pip at Gate -> Feed Pip at Kitchen Bench before starting chores!
      if (state.daycare?.active && !state.daycare.droppedOff) {
        return villagerManager.daycareVisitor?.pos || LANDMARKS.adoptionGate;
      }
      if (state.daycare?.active && state.daycare.droppedOff && !state.daycare.pickedUp && !state.daycare.dog?.fedToday) {
        return LANDMARKS.mealBench;
      }
      // Step 1 (Forage Timber): NO arrow — let the player explore & forage freely!
      if (state.day2Beat === 2) {
        if (state.pendingBuildItem?.id === 'agility_ramp') return LANDMARKS.sanctuaryCenter;
        return (state.inventory?.timber || 0) >= 4 ? LANDMARKS.oakShop : null;
      }
      if (state.day2Beat === 3) {
        const ramp = (state.placedUpgrades || []).find((u) => u.type === 'agility_ramp');
        return ramp ? { x: ramp.x, z: -ramp.z } : LANDMARKS.sanctuaryCenter;
      }
      if (state.day2Beat === 4) {
        return LANDMARKS.trainingLawn;
      }
      if (state.day2Beat >= 5) {
        if (villagerManager.daycareVisitor?.isPickup) return villagerManager.daycareVisitor.pos;
        return LANDMARKS.cabinDoor;
      }
      return null;
    }
    if (state.day === 3) {
      const d3 = state.day3Beat || 1;
      if (d3 === 1 && state.sanctuaryDogs.length > 0) {
        return LANDMARKS.trainingLawn;
      }
      if (d3 === 2) {
        if (villagerManager.adoptionVisitors.length > 0) return villagerManager.adoptionVisitors[0].pos;
        return LANDMARKS.adoptionGate;
      }
    }
    if (villagerManager.rescueDropoffVisitor) return villagerManager.rescueDropoffVisitor.pos;
    if (villagerManager.daycareVisitor?.isPickup) return villagerManager.daycareVisitor.pos;
    // Never show a GPS arrow to undiscovered wilderness exploration items (Maya's box, etc.) —
    // let the player explore freely and follow Milo's scent when nearby!
    return null;
  }

  update(dt, state, playerPos, dogAI, strayManager, villagerManager, inMiniGame) {
    this._time += dt;

    // 1. Update 3D Breadcrumb Arrow around player's feet
    const guide = inMiniGame
      ? null
      : this._getCurrentGuideTarget(state, dogAI, strayManager, villagerManager);
    if (guide) {
      const d = dist2D(playerPos.x, playerPos.z, guide.x, guide.z);
      if (d > 3.6) {
        this.arrowGroup.visible = true;
        this.arrowGroup.position.set(
          playerPos.x,
          playerPos.y + 0.16 + Math.sin(this._time * 5) * 0.05,
          playerPos.z
        );
        this.arrowGroup.rotation.y = Math.atan2(guide.x - playerPos.x, guide.z - playerPos.z);
      } else {
        this.arrowGroup.visible = false;
      }
    } else {
      this.arrowGroup.visible = false;
    }

    // 2. Wash Tub Rising Soap Bubbles when any sanctuary dog is muddy!
    const hasMuddy = state.sanctuaryDogs.some((d) => d.hygiene < 60);
    this.washBubbles.group.visible = hasMuddy;
    if (hasMuddy) {
      for (const b of this.washBubbles.items) {
        b.phase = (b.phase + dt * 0.55) % 1;
        b.mesh.position.set(
          b.ox + Math.sin(this._time * 3 + b.phase * 6) * 0.18,
          b.baseY + b.phase * 2.1,
          b.oz
        );
        b.mesh.scale.setScalar(0.55 + Math.sin(b.phase * Math.PI) * 0.85);
      }
    }

    // 3. Meal Bench Warm Steam Wisps when any dog (sanctuary or daycare) is hungry!
    const allDogs = [...state.sanctuaryDogs];
    if (state.daycare?.droppedOff && !state.daycare.pickedUp && state.daycare.dog) {
      allDogs.push(state.daycare.dog);
    }
    const hasHungry = allDogs.some((d) => d.hunger < 65);
    this.mealSteam.group.visible = hasHungry;
    if (hasHungry) {
      for (const s of this.mealSteam.items) {
        s.phase = (s.phase + dt * 0.42) % 1;
        s.mesh.position.set(
          s.ox * 0.6 + Math.sin(this._time * 2 + s.phase * 5) * 0.15,
          s.baseY + s.phase * 1.8,
          s.oz * 0.4
        );
        s.mesh.scale.setScalar(0.45 + Math.sin(s.phase * Math.PI) * 0.75);
      }
    }

    // 4. Training Lawn Orbiting Golden Sparkles when any rescue dog has unused Daily Focus!
    const canTrain = state.sanctuaryDogs.some(
      (d) => (d.trainedToday || 0) < (d.dailyFocus || 1)
    );
    this.trainStars.group.visible = canTrain;
    if (canTrain) {
      for (const st of this.trainStars.items) {
        const a = st.angle + this._time * 1.1;
        st.mesh.position.set(
          Math.cos(a) * st.radius,
          1.1 + Math.sin(this._time * 3 + st.angle) * 0.25,
          Math.sin(a) * st.radius
        );
        st.mesh.rotation.y += dt * 3;
      }
    }

    // 5. Adoption Gate Visitor Pulse Ring
    const hasGateVisitor = !!(
      villagerManager.daycareVisitor ||
      villagerManager.rescueDropoffVisitor ||
      villagerManager.adoptionVisitors.length > 0
    );
    this.gateRing.visible = hasGateVisitor;
    if (hasGateVisitor) {
      const s = 0.92 + Math.sin(this._time * 3.5) * 0.16;
      this.gateRing.scale.set(s, s, 1);
    }
  }
}
