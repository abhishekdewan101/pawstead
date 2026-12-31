import * as THREE from 'three';
import { getTerrainHeight, mapToWorld } from '../world/WorldCoords.js';
import { makePart, buildMergedMesh } from '../engine/GeoBatcher.js';
import { createContactShadowMesh } from '../engine/ProceduralTextures.js';

/**
 * Sculpted Cozy Low-Poly Caretaker Rig (rounded faceted silhouette + soft contact shadow!):
 * Tapered flannel shirt & green overalls, brass buttons, field satchel, rounded head with
 * tiny nose, rosy cheeks & catchlight eyes, knit yellow beanie + pom-pom, rounded boots.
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
    this.actionAnim = null; // null | 'kneel_pet' | 'toss_treat' | 'cheer' | 'tug_rope'
    this.actionTimer = 0;
    this._actionPhase = 0;
    this._walkPhase = 0;
    this._stepTimer = 0;

    this._buildRig();

    const start = mapToWorld(0, -34);
    this.group.position.set(start.x, getTerrainHeight(start.x, start.z), start.z);
    this.scene.add(this.group);
  }

  _buildRig() {
    this.group.add(createContactShadowMesh(0.65, 0.65));

    const parts = [];
    // Tapered rounded torso (flannel + green overalls)
    parts.push(makePart(new THREE.CylinderGeometry(0.36, 0.42, 0.86, 8), 0xC45C46, [0, 1.15, 0], [0, 0, 0], [1.05, 1, 0.78]));
    parts.push(makePart(new THREE.CylinderGeometry(0.41, 0.44, 0.54, 8), 0x4E8349, [0, 0.96, 0], [0, 0, 0], [1.06, 1, 0.82]));
    for (const sx of [-0.19, 0.19]) {
      parts.push(makePart(new THREE.BoxGeometry(0.13, 0.44, 0.56), 0x4E8349, [sx, 1.36, 0]));
      parts.push(makePart(new THREE.OctahedronGeometry(0.055, 0), 0xE8B93C, [sx, 1.24, 0.31]));
    }
    // Cozy brown field satchel on back
    parts.push(makePart(new THREE.BoxGeometry(0.54, 0.52, 0.24), 0x8C5835, [0, 1.16, -0.36]));
    parts.push(makePart(new THREE.BoxGeometry(0.56, 0.16, 0.26), 0x6F4626, [0, 1.34, -0.36]));

    // Rounded sculpted head + tiny nose + rosy cheeks + glossy catchlight eyes
    parts.push(makePart(new THREE.IcosahedronGeometry(0.39, 1), 0xF0C59D, [0, 1.94, 0], [0, 0, 0], [1.0, 0.96, 0.96]));
    parts.push(makePart(new THREE.IcosahedronGeometry(0.06, 0), 0xE4AE84, [0, 1.91, 0.38]));
    for (const ex of [-0.14, 0.14]) {
      parts.push(makePart(new THREE.IcosahedronGeometry(0.055, 1), 0x2B1D12, [ex, 1.98, 0.34]));
      parts.push(makePart(new THREE.IcosahedronGeometry(0.02, 0), 0xFFFFFF, [ex + 0.018, 2.0, 0.38]));
      parts.push(makePart(new THREE.IcosahedronGeometry(0.065, 0), 0xE88F84, [ex * 1.55, 1.87, 0.32], [0, 0, 0], [1.1, 0.65, 0.45]));
    }

    // Yellow Knit Beanie + Ribbed Cuff + Fluffy Pom-Pom
    parts.push(makePart(new THREE.IcosahedronGeometry(0.43, 1), 0xE8B93C, [0, 2.28, -0.02], [0, 0, 0], [1.04, 0.78, 1.02]));
    parts.push(makePart(new THREE.TorusGeometry(0.37, 0.085, 5, 10), 0xD4A12D, [0, 2.15, 0], [Math.PI / 2, 0, 0]));
    parts.push(makePart(new THREE.IcosahedronGeometry(0.14, 1), 0xF5D25B, [0, 2.62, -0.05]));

    this.bodyRoot.add(buildMergedMesh(parts, true, true));

    // Tapered cylindrical limbs with rounded hands & cozy leather boots
    const makeArm = (px) => {
      const p = new THREE.Group();
      p.position.set(px, 1.5, 0);
      const lp = [
        makePart(new THREE.CylinderGeometry(0.11, 0.1, 0.54, 6), 0xC45C46, [0, -0.27, 0]),
        makePart(new THREE.IcosahedronGeometry(0.11, 1), 0xF0C59D, [0, -0.58, 0])
      ];
      p.add(buildMergedMesh(lp, true, false));
      this.bodyRoot.add(p);
      return p;
    };

    const makeLeg = (px) => {
      const p = new THREE.Group();
      p.position.set(px, 0.72, 0);
      const lp = [
        makePart(new THREE.CylinderGeometry(0.14, 0.12, 0.52, 6), 0x4E8349, [0, -0.26, 0]),
        makePart(new THREE.IcosahedronGeometry(0.16, 1), 0x6F4626, [0, -0.6, 0.06], [0, 0, 0], [0.95, 0.75, 1.28])
      ];
      p.add(buildMergedMesh(lp, true, false));
      this.bodyRoot.add(p);
      return p;
    };

    this.armL = makeArm(-0.47);
    this.armR = makeArm(0.47);
    this.legL = makeLeg(-0.19);
    this.legR = makeLeg(0.19);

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

  playAction(name, duration = 1.0) {
    this.actionAnim = name;
    this.actionTimer = duration;
    this._actionPhase = 0;
  }

  stopAction() {
    this.actionAnim = null;
    this.actionTimer = 0;
  }

  facePoint(wx, wz) {
    this.yaw = Math.atan2(wx - this.group.position.x, wz - this.group.position.z);
    this.group.rotation.y = this.yaw;
  }

  update(dt, input, frozen, spatialAudio) {
    if (this.actionAnim) {
      this._actionPhase += dt * 9.5;
      if (this.actionTimer > 0) {
        this.actionTimer -= dt;
        if (this.actionTimer <= 0) {
          this.actionAnim = null;
        }
      }
      if (frozen || this.actionAnim === 'kneel_pet' || this.actionAnim === 'tug_rope') {
        this.velocity.set(0, 0, 0);
        this.speed = 0;
        this._animateAction(dt);
        return;
      }
    }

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

  _animateAction(dt) {
    const damp = Math.min(1, dt * 12);
    const p = this._actionPhase;
    if (this.actionAnim === 'kneel_pet') {
      // Kneel low beside the dog and gently stroke back & forth!
      this.bodyRoot.position.y += (-0.42 - this.bodyRoot.position.y) * damp;
      this.bodyRoot.rotation.x += (0.38 - this.bodyRoot.rotation.x) * damp;
      this.legL.rotation.x += (-0.95 - this.legL.rotation.x) * damp;
      this.legR.rotation.x += (-0.85 - this.legR.rotation.x) * damp;
      this.armL.rotation.x = -0.95 + Math.sin(p * 1.1) * 0.25;
      this.armR.rotation.x = -1.05 + Math.cos(p * 1.1) * 0.3;
    } else if (this.actionAnim === 'tug_rope') {
      // Lean back pulling braided rope in playful tug-of-war!
      const pull = Math.sin(p * 1.2) * 0.16;
      this.bodyRoot.position.y += (-0.12 - this.bodyRoot.position.y) * damp;
      this.bodyRoot.rotation.x += (-0.18 + pull - this.bodyRoot.rotation.x) * damp;
      this.armL.rotation.x = -1.25 + pull;
      this.armR.rotation.x = -1.25 + pull;
      this.legL.rotation.x = 0.25;
      this.legR.rotation.x = -0.25;
    } else if (this.actionAnim === 'toss_treat') {
      this.bodyRoot.position.y += (0 - this.bodyRoot.position.y) * damp;
      this.bodyRoot.rotation.x += (0.12 - this.bodyRoot.rotation.x) * damp;
      this.armR.rotation.x = -1.6 + Math.sin(Math.min(Math.PI, p * 0.8)) * 1.9;
      this.armL.rotation.x *= 1 - damp;
    } else if (this.actionAnim === 'cheer') {
      const hop = Math.abs(Math.sin(p * 1.1)) * 0.28;
      this.bodyRoot.position.y += (hop - this.bodyRoot.position.y) * damp;
      this.bodyRoot.rotation.x *= 1 - damp;
      this.armL.rotation.x = -2.4 + Math.sin(p * 1.6) * 0.25;
      this.armR.rotation.x = -2.4 - Math.sin(p * 1.6) * 0.25;
    }
  }

  _animateIdle(dt) {
    const damp = Math.min(1, dt * 10);
    this.bodyRoot.position.y *= 1 - damp;
    this.bodyRoot.rotation.x *= 1 - damp;
    this.legL.rotation.x *= 1 - damp;
    this.legR.rotation.x *= 1 - damp;
    this.armL.rotation.x *= 1 - damp;
    this.armR.rotation.x *= 1 - damp;
  }
}
