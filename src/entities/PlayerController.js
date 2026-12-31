import * as THREE from 'three';
import { getTerrainHeight, mapToWorld } from '../world/WorldCoords.js';
import { makePart, buildMergedMesh } from '../engine/GeoBatcher.js';

/**
 * Upgraded Cozy Low-Poly Caretaker Rig (01_sanctuary_diorama_reference.png):
 * Yellow knit beanie + pom-pom, rosy cheeks & eye catchlights, green overalls
 * with shoulder straps & brass buttons, cozy brown field satchel, rounded boots!
 */
export class PlayerController {
  constructor(scene, collisionGrid) {
    this.scene = scene;
    this.collisionGrid = collisionGrid;

    this.group = new THREE.Group();
    this.bodyRoot = new THREE.Group();
    this.group.add(this.bodyRoot);

    this.velocity = new THREE.Vector3();
    this.speed = 0;
    this.yaw = Math.PI;
    this.crouching = false;
    this._walkPhase = 0;
    this._stepTimer = 0;

    this._buildRig();

    const start = mapToWorld(0, -34);
    this.group.position.set(start.x, getTerrainHeight(start.x, start.z), start.z);
    this.scene.add(this.group);
  }

  _buildRig() {
    // 1 single merged mesh for Torso + Head + Beanie + Straps + Satchel!
    const parts = [];
    const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);

    // Flannel shirt + Green Overalls + Straps + Brass Buttons
    parts.push(makePart(box(0.76, 0.86, 0.48), 0xC45C46, [0, 1.15, 0]));
    parts.push(makePart(box(0.79, 0.56, 0.52), 0x4E8349, [0, 0.96, 0]));
    for (const sx of [-0.22, 0.22]) {
      parts.push(makePart(box(0.14, 0.44, 0.53), 0x4E8349, [sx, 1.36, 0]));
      parts.push(makePart(new THREE.OctahedronGeometry(0.055, 0), 0xE8B93C, [sx, 1.24, 0.28]));
    }
    // Cozy brown field satchel on back
    parts.push(makePart(box(0.56, 0.54, 0.24), 0x8C5835, [0, 1.15, -0.34]));
    parts.push(makePart(box(0.58, 0.16, 0.26), 0x6F4626, [0, 1.34, -0.34]));

    // Head + Rosy Cheeks + Catchlight Eyes
    parts.push(makePart(box(0.68, 0.66, 0.64), 0xF0C59D, [0, 1.94, 0]));
    for (const ex of [-0.15, 0.15]) {
      parts.push(makePart(box(0.09, 0.1, 0.06), 0x2B1D12, [ex, 1.97, 0.32]));
      parts.push(makePart(box(0.03, 0.03, 0.07), 0xFFFFFF, [ex + 0.02, 2.0, 0.33]));
      parts.push(makePart(box(0.11, 0.07, 0.05), 0xE88F84, [ex * 1.45, 1.86, 0.32]));
    }

    // Yellow Knit Beanie + Ribbed Brim + Cute Pom-Pom!
    parts.push(makePart(new THREE.DodecahedronGeometry(0.45, 0), 0xE8B93C, [0, 2.34, 0], [0, 0, 0], [1.05, 0.8, 1.02]));
    parts.push(makePart(new THREE.CylinderGeometry(0.42, 0.43, 0.17, 8), 0xD4A12D, [0, 2.2, 0]));
    parts.push(makePart(new THREE.DodecahedronGeometry(0.14, 0), 0xF5D25B, [0, 2.68, -0.04]));

    this.bodyRoot.add(buildMergedMesh(parts, true, true));

    // Articulated Limbs (with hands & brown work boots!)
    const makeArm = (px) => {
      const p = new THREE.Group();
      p.position.set(px, 1.5, 0);
      const lp = [
        makePart(box(0.22, 0.54, 0.22), 0xC45C46, [0, -0.27, 0]),
        makePart(box(0.2, 0.18, 0.2), 0xF0C59D, [0, -0.62, 0])
      ];
      p.add(buildMergedMesh(lp, true, false));
      this.bodyRoot.add(p);
      return p;
    };

    const makeLeg = (px) => {
      const p = new THREE.Group();
      p.position.set(px, 0.72, 0);
      const lp = [
        makePart(box(0.26, 0.52, 0.28), 0x4E8349, [0, -0.26, 0]),
        makePart(box(0.28, 0.22, 0.36), 0x6F4626, [0, -0.61, 0.05])
      ];
      p.add(buildMergedMesh(lp, true, false));
      this.bodyRoot.add(p);
      return p;
    };

    this.armL = makeArm(-0.5);
    this.armR = makeArm(0.5);
    this.legL = makeLeg(-0.2);
    this.legR = makeLeg(0.2);

    this.crouchRing = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 1.02, 20),
      new THREE.MeshBasicMaterial({
        color: 0xFAF6EC,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide
      })
    );
    this.crouchRing.rotation.x = -Math.PI / 2;
    this.crouchRing.position.y = 0.06;
    this.crouchRing.visible = false;
    this.group.add(this.crouchRing);
  }

  get position() {
    return this.group.position;
  }

  setPosition(wx, wz) {
    const clamped = this.collisionGrid.resolveCircle(wx, wz, 0.58);
    this.group.position.set(clamped.x, getTerrainHeight(clamped.x, clamped.z), clamped.z);
  }

  update(dt, input, frozen, spatialAudio) {
    if (frozen) {
      this.velocity.set(0, 0, 0);
      this.speed = 0;
      this._animateIdle(dt);
      return;
    }

    const move = input.getMovementVector();
    this.crouching = input.isCrouching();
    this.crouchRing.visible = this.crouching;

    const maxSpeed = this.crouching ? 3.4 : 7.8;
    const vx = move.x * maxSpeed;
    const vz = move.z * maxSpeed;
    this.velocity.set(vx, 0, vz);
    this.speed = Math.hypot(vx, vz);

    if (this.speed > 0.1) {
      const nextX = this.group.position.x + vx * dt;
      const nextZ = this.group.position.z + vz * dt;
      const resolved = this.collisionGrid.resolveCircle(nextX, nextZ, 0.58);
      this.group.position.x = resolved.x;
      this.group.position.z = resolved.z;

      const targetYaw = Math.atan2(vx, vz);
      let diff = targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, dt * 14);
      this.group.rotation.y = this.yaw;

      this._walkPhase += dt * (this.crouching ? 7.5 : 13.5);
      const swing = Math.sin(this._walkPhase) * (this.crouching ? 0.45 : 0.72);
      this.legL.rotation.x = swing;
      this.legR.rotation.x = -swing;
      this.armL.rotation.x = -swing * 0.8;
      this.armR.rotation.x = swing * 0.8;

      this._stepTimer -= dt;
      if (this._stepTimer <= 0 && spatialAudio) {
        spatialAudio.playFootstep(this.crouching);
        this._stepTimer = this.crouching ? 0.48 : 0.31;
      }
    } else {
      this._animateIdle(dt);
    }

    const groundY = getTerrainHeight(this.group.position.x, this.group.position.z);
    const bob = this.speed > 0.1 ? Math.abs(Math.sin(this._walkPhase)) * 0.12 : 0;
    this.group.position.y = groundY;

    const targetCrouchY = this.crouching ? -0.26 : 0;
    const targetPitch = this.crouching ? 0.24 : 0;
    this.bodyRoot.position.y += (targetCrouchY + bob - this.bodyRoot.position.y) * Math.min(1, dt * 14);
    this.bodyRoot.rotation.x += (targetPitch - this.bodyRoot.rotation.x) * Math.min(1, dt * 12);
  }

  _animateIdle(dt) {
    const damp = Math.min(1, dt * 10);
    this.legL.rotation.x *= 1 - damp;
    this.legR.rotation.x *= 1 - damp;
    this.armL.rotation.x *= 1 - damp;
    this.armR.rotation.x *= 1 - damp;
  }
}
