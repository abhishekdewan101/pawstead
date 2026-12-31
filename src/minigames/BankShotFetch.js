import * as THREE from 'three';
import { getTerrainHeight, worldToMap } from '../world/WorldCoords.js';

/**
 * 5. BANK-SHOT FETCH (In-Yard Physics Tennis Ball Enrichment & Pack Bonding)
 * - Hold F (or Fetch touch button) to charge & preview the 3D bounce trajectory!
 * - Preview dots glow GOLD when your shot will bank off a Sanctuary Fence or Agility Ramp!
 * - Exact L-shape Sanctuary bounds for both Starter Yard & East Courtyard Expansion.
 * - Milo can retrieve if no rescue catches within 3.2s; clean timeout handling.
 */
export class BankShotFetch {
  constructor(scene, spatialAudio, buildingFactory, feedbackFX) {
    this.scene = scene;
    this.spatialAudio = spatialAudio;
    this.buildingFactory = buildingFactory;
    this.feedbackFX = feedbackFX;

    this.active = false;
    this.aiming = false;
    this.charge = 0.55;
    this.chargeDir = 1;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.hitFence = false;
    this.hitRamp = false;
    this.lifetime = 0;

    this.mesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.24, 1),
      new THREE.MeshStandardMaterial({
        color: 0xC8F03E,
        flatShading: true,
        roughness: 0.55
      })
    );
    this.mesh.castShadow = true;
    this.mesh.visible = false;
    this.scene.add(this.mesh);

    // 14-dot bounce preview arc
    this.previewGroup = new THREE.Group();
    this.previewDots = [];
    const dotGeo = new THREE.SphereGeometry(0.11, 6, 6);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(
        dotGeo,
        new THREE.MeshBasicMaterial({ color: 0xFAF6EC })
      );
      this.previewGroup.add(m);
      this.previewDots.push(m);
    }
    this.previewGroup.visible = false;
    this.scene.add(this.previewGroup);
  }

  /**
   * Exact L-shape Sanctuary bounds:
   * Main yard: mapX [-25..21], mapZ [-71..-19]  (worldZ [19..71])
   * East wing: mapX [21..39],  mapZ [-71..-38]  (worldZ [38..71])
   */
  isInsideSanctuary(worldPos, yardExpanded) {
    const m = worldToMap(worldPos.x, worldPos.z);
    const inMain = m.x >= -25 && m.x <= 21 && m.z >= -71 && m.z <= -19;
    const inEast = yardExpanded && m.x >= 21 && m.x <= 39 && m.z >= -71 && m.z <= -38;
    return inMain || inEast;
  }

  _reflectFence(p, v, yardExpanded) {
    let bounced = false;
    const minX = -24.3;
    const maxZ = 70.3;
    const minZMain = 19.7;
    const minZEast = 38.7;
    const maxXMain = 20.3;
    const maxXEast = 38.3;

    if (p.x < minX) {
      p.x = minX;
      v.x = Math.abs(v.x) * 0.85;
      bounced = true;
    }
    if (p.z > maxZ) {
      p.z = maxZ;
      v.z = -Math.abs(v.z) * 0.85;
      bounced = true;
    }

    if (!yardExpanded) {
      if (p.x > maxXMain) {
        p.x = maxXMain;
        v.x = -Math.abs(v.x) * 0.85;
        bounced = true;
      }
      if (p.z < minZMain) {
        p.z = minZMain;
        v.z = Math.abs(v.z) * 0.85;
        bounced = true;
      }
    } else {
      // Exact L-shape interior reflection
      if (p.x > maxXEast) {
        p.x = maxXEast;
        v.x = -Math.abs(v.x) * 0.85;
        bounced = true;
      }
      if (p.z < minZMain) {
        p.z = minZMain;
        v.z = Math.abs(v.z) * 0.85;
        bounced = true;
      }
      // Re-entrant notch (East meadow outside fence: x > 20.3 && z < 38.7)
      if (p.x > maxXMain && p.z < minZEast) {
        const dx = p.x - maxXMain;
        const dz = minZEast - p.z;
        if (dx < dz) {
          p.x = maxXMain;
          v.x = -Math.abs(v.x) * 0.85;
        } else {
          p.z = minZEast;
          v.z = Math.abs(v.z) * 0.85;
        }
        bounced = true;
      }
    }
    return bounced;
  }

  startAim(yardExpanded) {
    if (this.active) return;
    this.aiming = true;
    this.charge = 0.55;
    this.chargeDir = 1;
    this.yardExpanded = yardExpanded;
    this.previewGroup.visible = true;
  }

  cancelAim() {
    this.aiming = false;
    this.previewGroup.visible = false;
  }

  updateAimPreview(dt, playerPos, playerYaw, yardExpanded) {
    if (!this.aiming) return;
    this.charge += this.chargeDir * dt * 0.95;
    if (this.charge >= 1.0) {
      this.charge = 1.0;
      this.chargeDir = -1;
    } else if (this.charge <= 0.35) {
      this.charge = 0.35;
      this.chargeDir = 1;
    }

    const speed = 10.5 + this.charge * 10.5;
    const dirX = Math.sin(playerYaw);
    const dirZ = Math.cos(playerYaw);
    const simP = new THREE.Vector3(
      playerPos.x + dirX * 1.0,
      playerPos.y + 1.35,
      playerPos.z + dirZ * 1.0
    );
    const simV = new THREE.Vector3(dirX * speed, 5.4 + this.charge * 3.0, dirZ * speed);

    let willBank = false;
    const ramp = this.buildingFactory.agilityRampBounds;
    const stepDt = 0.085;
    for (let i = 0; i < this.previewDots.length; i++) {
      simV.y -= 22 * stepDt;
      simP.addScaledVector(simV, stepDt);
      const gy = getTerrainHeight(simP.x, simP.z) + 0.24;
      if (simP.y <= gy) {
        simP.y = gy;
        if (Math.abs(simV.y) > 1.4) simV.y = -simV.y * 0.58;
        else simV.y = 0;
      }
      if (this._reflectFence(simP, simV, yardExpanded)) willBank = true;
      if (ramp && Math.hypot(simP.x - ramp.x, simP.z - ramp.z) < ramp.radius) willBank = true;
      this.previewDots[i].position.copy(simP);
    }

    const col = willBank ? 0xFFCF70 : 0xFAF6EC;
    for (const d of this.previewDots) d.material.color.setHex(col);
  }

  releaseThrow(playerPos, playerYaw, yardExpanded) {
    const power = this.aiming ? this.charge : 0.65;
    this.aiming = false;
    this.previewGroup.visible = false;
    if (this.active) return;

    this.active = true;
    this.hitFence = false;
    this.hitRamp = false;
    this.lifetime = 0;
    this.yardExpanded = yardExpanded;

    const speed = 10.5 + power * 10.5;
    const dirX = Math.sin(playerYaw);
    const dirZ = Math.cos(playerYaw);
    this.pos.set(playerPos.x + dirX * 1.0, playerPos.y + 1.35, playerPos.z + dirZ * 1.0);
    this.vel.set(dirX * speed, 5.4 + power * 3.0, dirZ * speed);

    this.mesh.position.copy(this.pos);
    this.mesh.visible = true;
    this.spatialAudio?.playPop(600);
  }

  update(dt, dogAI, onCaught) {
    if (!this.active) return;
    this.lifetime += dt;

    this.vel.y -= 22 * dt;
    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;
    this.pos.z += this.vel.z * dt;

    const gy = getTerrainHeight(this.pos.x, this.pos.z) + 0.24;
    if (this.pos.y <= gy) {
      this.pos.y = gy;
      if (Math.abs(this.vel.y) > 1.4) {
        this.vel.y = -this.vel.y * 0.58;
        this.spatialAudio?.playBounce();
        this.feedbackFX?.spawnBurst(this.pos, 0xD2C6AE, 4, 1.0);
      } else {
        this.vel.y = 0;
      }
      this.vel.x *= Math.pow(0.45, dt);
      this.vel.z *= Math.pow(0.45, dt);
    }

    if (this._reflectFence(this.pos, this.vel, this.yardExpanded)) {
      this.hitFence = true;
      this.spatialAudio?.playBounce();
      this.feedbackFX?.spawnBurst(this.pos, 0xFFCF70, 6, 1.5);
    }

    const ramp = this.buildingFactory.agilityRampBounds;
    if (ramp && !this.hitRamp) {
      if (Math.hypot(this.pos.x - ramp.x, this.pos.z - ramp.z) < ramp.radius) {
        this.hitRamp = true;
        this.vel.y = Math.max(this.vel.y, 4.6);
        this.spatialAudio?.playChime([659.25, 880], 0.05);
        this.feedbackFX?.spawnBurst(this.pos, 0xFFCF70, 8, 1.8);
      }
    }

    this.mesh.position.copy(this.pos);
    this.mesh.rotation.x += dt * 7;

    if (this.lifetime > 0.45) {
      let retriever = null;
      let mentorNearby = false;
      let nearestRescueDist = Infinity;

      for (const ent of dogAI.sanctuaryEntities.values()) {
        const d = Math.hypot(
          ent.rig.rootGroup.position.x - this.pos.x,
          ent.rig.rootGroup.position.z - this.pos.z
        );
        if (d < nearestRescueDist) nearestRescueDist = d;
        if (d < 1.55) {
          retriever = ent;
          break;
        }
      }

      if (dogAI.mentorRig) {
        const md = Math.hypot(dogAI.mentorPos.x - this.pos.x, dogAI.mentorPos.z - this.pos.z);
        if (md < 4.5) mentorNearby = true;
        if (
          !retriever &&
          md < 1.45 &&
          (dogAI.sanctuaryEntities.size === 0 || (this.lifetime > 3.2 && nearestRescueDist > 3.0))
        ) {
          retriever = { isMentor: true };
        }
      }

      if (retriever || this.lifetime > 7.0) {
        const mult = 1 + (this.hitFence ? 1 : 0) + (this.hitRamp ? 1 : 0);
        const result = {
          retriever,
          timedOut: !retriever,
          hitFence: this.hitFence,
          hitRamp: this.hitRamp,
          multiplier: mult,
          enrichment: 15 * mult,
          packBond: !!(retriever && !retriever.isMentor && mentorNearby)
        };
        this.active = false;
        this.mesh.visible = false;
        if (retriever) this.spatialAudio?.playBark(true);
        onCaught?.(result);
      }
    }
  }
}
