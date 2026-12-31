import * as THREE from 'three';

export class CameraRig {
  constructor(aspect) {
    this.camera = new THREE.PerspectiveCamera(38, aspect, 0.5, 280);
    this.followOffset = new THREE.Vector3(0, 22, 20);

    this.currentPos = new THREE.Vector3(0, 22, 65);
    this.currentLook = new THREE.Vector3(0, 0.8, 45);
    this.targetPos = this.currentPos.clone();
    this.targetLook = this.currentLook.clone();

    this.overrideActive = false;
    this.overridePos = new THREE.Vector3();
    this.overrideLook = new THREE.Vector3();

    // Non-blocking 2-second visual onboarding camera glides (e.g. Gate Visitor / Wash Tub!)
    this.beatTimer = 0;
    this.beatPos = new THREE.Vector3();
    this.beatLook = new THREE.Vector3();

    this.shakeTime = 0;
    this.shakeIntensity = 0;

    this._zoomScale = 1.0;
    this.updateAspect(aspect);
  }

  updateAspect(aspect) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    if (window.innerHeight < 500) {
      this._zoomScale = 0.88;
    } else if (aspect < 1.0) {
      this._zoomScale = 1.15;
    } else {
      this._zoomScale = 1.0;
    }
  }

  snapToTarget(pos, look) {
    this.currentPos.copy(pos);
    this.currentLook.copy(look);
    this.camera.position.copy(pos);
    this.camera.lookAt(look);
  }

  setMiniGameOverride(pos, look) {
    this.overrideActive = true;
    this.beatTimer = 0;
    this.overridePos.copy(pos);
    this.overrideLook.copy(look);
  }

  clearOverride() {
    this.overrideActive = false;
  }

  /**
   * Smooth 2-second visual camera glide to highlight an important world event
   * (visitor arriving at gate, Wash Tub bubbling, Training Lawn ready) without walls of text!
   */
  playCameraBeat(focusWorldPos, duration = 2.0) {
    if (this.overrideActive || !focusWorldPos) return;
    this.beatTimer = duration;
    this.beatLook.set(focusWorldPos.x, (focusWorldPos.y || 0) + 1.1, focusWorldPos.z);
    this.beatPos.set(
      focusWorldPos.x + 2.5,
      (focusWorldPos.y || 0) + 15.5 * this._zoomScale,
      focusWorldPos.z + 15.0 * this._zoomScale
    );
  }

  triggerShake(intensity = 0.25, duration = 0.22) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  update(dt, playerPos, playerVelocity) {
    if (this.overrideActive) {
      this.targetPos.copy(this.overridePos);
      this.targetLook.copy(this.overrideLook);
    } else if (this.beatTimer > 0) {
      this.beatTimer = Math.max(0, this.beatTimer - dt);
      this.targetPos.copy(this.beatPos);
      this.targetLook.copy(this.beatLook);
    } else {
      const leadX = (playerVelocity?.x || 0) * 0.22;
      const leadZ = (playerVelocity?.z || 0) * 0.22;
      this.targetPos.set(
        playerPos.x + this.followOffset.x * this._zoomScale + leadX * 0.4,
        playerPos.y + this.followOffset.y * this._zoomScale,
        playerPos.z + this.followOffset.z * this._zoomScale + leadZ * 0.4
      );
      this.targetLook.set(playerPos.x + leadX, playerPos.y + 0.9, playerPos.z + leadZ);
    }

    const dampSpeed = this.beatTimer > 0 ? 4.2 : 7.2;
    const alpha = 1 - Math.exp(-dampSpeed * dt);
    this.currentPos.lerp(this.targetPos, alpha);
    this.currentLook.lerp(this.targetLook, alpha);

    this.camera.position.copy(this.currentPos);
    if (this.shakeTime > 0) {
      this.shakeTime -= dt;
      const mag = this.shakeIntensity * Math.max(0, this.shakeTime * 4);
      this.camera.position.x += (Math.random() - 0.5) * mag;
      this.camera.position.y += (Math.random() - 0.5) * mag;
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.lookAt(this.currentLook);
  }
}
