import * as THREE from 'three';
import { getTerrainHeight, mapToWorld, worldToMap } from '../world/WorldCoords.js';

/**
 * Grid-snapped Sanctuary Placement Mode (supports Mouse, Keyboard, and Touch).
 * Lets the player place newly purchased Kennels, Agility Ramp, Stone Fountain,
 * Gravity Feeder, and String Lights anywhere inside the Sanctuary bounds!
 */
export class SanctuaryBuilder {
  constructor(scene, buildingFactory, spatialAudio) {
    this.scene = scene;
    this.buildingFactory = buildingFactory;
    this.spatialAudio = spatialAudio;

    this.active = false;
    this.itemDef = null;
    this.gridMapX = 4;
    this.gridMapZ = -48;
    this.rotY = 0;
    this.valid = true;
    this._onPlaced = null;

    // Translucent low-poly placement preview footprint
    this.ghostGroup = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 1.8, 2.6),
      new THREE.MeshBasicMaterial({
        color: 0x62C466,
        transparent: true,
        opacity: 0.45,
        wireframe: false
      })
    );
    box.position.y = 0.9;
    const border = new THREE.Mesh(
      new THREE.RingGeometry(1.6, 1.95, 24),
      new THREE.MeshBasicMaterial({
        color: 0x62C466,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide
      })
    );
    border.rotation.x = -Math.PI / 2;
    border.position.y = 0.08;
    this.ghostBox = box;
    this.ghostRing = border;
    this.ghostGroup.add(box, border);
    this.ghostGroup.visible = false;
    this.scene.add(this.ghostGroup);
  }

  enter(itemDef, playerPos, gameState, onPlaced) {
    this.active = true;
    this.itemDef = itemDef;
    this._onPlaced = onPlaced;
    this.rotY = 0;

    // Default near player snapped to 2u grid inside sanctuary bounds
    const m = worldToMap(playerPos.x, playerPos.z);
    this.gridMapX = Math.round(m.x / 2) * 2;
    this.gridMapZ = Math.round(m.z / 2) * 2;
    this._clampToBounds(gameState.yardExpanded);

    this.ghostGroup.visible = true;
    this._syncGhost(gameState);

    const bar = document.getElementById('build-bar');
    const info = document.getElementById('build-bar-info');
    if (bar && info) {
      info.textContent = `Placing: ${itemDef.name} — Tap/Move in yard & press Place`;
      bar.classList.remove('hidden');
    }
  }

  exit() {
    this.active = false;
    this.itemDef = null;
    this._onPlaced = null;
    this.ghostGroup.visible = false;
    document.getElementById('build-bar')?.classList.add('hidden');
  }

  rotate() {
    if (!this.active) return;
    this.rotY = (this.rotY + Math.PI / 2) % (Math.PI * 2);
    this.ghostGroup.rotation.y = this.rotY;
    this.spatialAudio?.playPop(620);
  }

  _clampToBounds(yardExpanded) {
    const maxX = yardExpanded ? 36 : 18;
    this.gridMapX = Math.max(-22, Math.min(maxX, this.gridMapX));
    this.gridMapZ = Math.max(-68, Math.min(-24, this.gridMapZ));
    // If inside east wing, clamp Z to east wing bounds [-68, -40]
    if (this.gridMapX > 20) {
      this.gridMapZ = Math.min(-42, this.gridMapZ);
    }
  }

  _checkValidity(gameState) {
    // Keep clear of Cabin, Wash Tub, Meal Bench, Nap Blanket, Training Lawn, and existing upgrades
    const forbidden = [
      { x: -12, z: -41, r: 6.0 }, // cabin
      { x: -12, z: -48, r: 3.0 }, // craft bench
      { x: -14, z: -60, r: 3.2 }, // wash tub
      { x: -2, z: -60, r: 3.4 }, // meal bench
      { x: 10, z: -49, r: 3.2 }, // starter nap blanket
      { x: 4, z: -30, r: 3.2 }, // training lawn
      { x: 6, z: -21, r: 4.0 } // adoption gate entrance
    ];
    for (const f of forbidden) {
      if (Math.hypot(this.gridMapX - f.x, this.gridMapZ - f.z) < f.r) return false;
    }
    for (const up of gameState.placedUpgrades) {
      if (up.x === undefined || up.z === undefined) continue;
      if (Math.hypot(this.gridMapX - up.x, this.gridMapZ - up.z) < 3.4) return false;
    }
    return true;
  }

  _syncGhost(gameState) {
    this.valid = this._checkValidity(gameState);
    const w = mapToWorld(this.gridMapX, this.gridMapZ);
    const y = getTerrainHeight(w.x, w.z);
    this.ghostGroup.position.set(w.x, y, w.z);
    const hex = this.valid ? 0x62C466 : 0xD9574A;
    this.ghostBox.material.color.setHex(hex);
    this.ghostRing.material.color.setHex(hex);
  }

  moveToWorldPoint(worldHit, gameState) {
    if (!this.active || !worldHit) return;
    const m = worldToMap(worldHit.x, worldHit.z);
    this.gridMapX = Math.round(m.x / 2) * 2;
    this.gridMapZ = Math.round(m.z / 2) * 2;
    this._clampToBounds(gameState.yardExpanded);
    this._syncGhost(gameState);
  }

  update(dt, input, camera, gameState) {
    if (!this.active) return;

    // Move placement cursor via pointer on desktop or WASD/Joystick
    const mv = input.getMovementVector();
    if (Math.abs(mv.x) > 0.12 || Math.abs(mv.z) > 0.12) {
      this._moveAccumX = (this._moveAccumX || 0) + mv.x * dt * 10;
      this._moveAccumZ = (this._moveAccumZ || 0) - mv.z * dt * 10;
      if (Math.abs(this._moveAccumX) >= 1.2) {
        this.gridMapX += Math.sign(this._moveAccumX) * 2;
        this._moveAccumX = 0;
      }
      if (Math.abs(this._moveAccumZ) >= 1.2) {
        this.gridMapZ += Math.sign(this._moveAccumZ) * 2;
        this._moveAccumZ = 0;
      }
      this._clampToBounds(gameState.yardExpanded);
      this._syncGhost(gameState);
    } else if (!input.touchMode) {
      const hit = input.raycastPlaneY(camera, 0);
      if (hit) {
        this.moveToWorldPoint(hit, gameState);
      }
    }
  }

  confirm(gameState) {
    if (!this.active || !this.itemDef) return false;
    this._syncGhost(gameState);
    if (!this.valid) {
      this.spatialAudio?.playSoftError();
      return false;
    }

    const record = {
      id: `${this.itemDef.id}_${Date.now()}`,
      type: this.itemDef.id,
      x: this.gridMapX,
      z: this.gridMapZ,
      rotY: this.rotY
    };

    gameState.placedUpgrades.push(record);
    gameState.charm += this.itemDef.charmAdd || 0;
    this.buildingFactory.spawnPlacedUpgrade(record);
    this.spatialAudio?.playChime([523.25, 659.25, 783.99, 1046.5], 0.06);

    const cb = this._onPlaced;
    this.exit();
    if (cb) cb(record);
    return true;
  }
}
