import * as THREE from 'three';

const SHADOW_SIZE = 46;
const SHADOW_RES = 2048;

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xD2E8F0);
    // Warm sunlit low-density fog keeps foreground razor-crisp like the diorama reference
    this.scene.fog = new THREE.FogExp2(0xEFE4CC, 0.0036);

    // Warm bounce HemisphereLight (groundColor dynamically lerps with DayNightCycle!)
    this.hemiLight = new THREE.HemisphereLight(0xB8DFEE, 0x7A8B50, 0.84);
    this.scene.add(this.hemiLight);

    // Key DirectionalLight with player-tracking texel-snapped shadow frustum
    this.sunLight = new THREE.DirectionalLight(0xFFF4D8, 1.38);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(SHADOW_RES, SHADOW_RES);
    const half = SHADOW_SIZE * 0.5;
    this.sunLight.shadow.camera.left = -half;
    this.sunLight.shadow.camera.right = half;
    this.sunLight.shadow.camera.top = half;
    this.sunLight.shadow.camera.bottom = -half;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 130;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.028;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Subtle warm opposite rim fill so faceted low-poly surfaces catch crisp separation
    this.fillLight = new THREE.DirectionalLight(0xFFE5C0, 0.24);
    this.fillLight.position.set(-28, 18, -24);
    this.scene.add(this.fillLight);

    this._texelSize = SHADOW_SIZE / SHADOW_RES;
  }

  updateShadowFocus(focusPos, sunDir) {
    const snappedX = Math.round(focusPos.x / this._texelSize) * this._texelSize;
    const snappedZ = Math.round(focusPos.z / this._texelSize) * this._texelSize;
    this.sunLight.target.position.set(snappedX, 0, snappedZ);
    this.sunLight.position.set(
      snappedX + sunDir.x * 48,
      Math.max(12, sunDir.y * 48),
      snappedZ + sunDir.z * 48
    );
    this.sunLight.target.updateMatrixWorld();
  }

  resize(width, height, camera) {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    if (camera) {
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
    }
  }

  render(camera) {
    this.renderer.render(this.scene, camera);
  }

  getDrawCalls() {
    return this.renderer.info.render.calls;
  }
}
