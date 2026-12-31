import * as THREE from 'three';

let _contactShadowTex = null;
let _terrainGrainTex = null;
let _woodGrainTex = null;

/**
 * Soft radial ambient-occlusion contact shadow blob texture placed beneath every
 * dog, villager, player, and yard station so low-poly forms feel warmly grounded!
 */
export function getContactShadowTexture() {
  if (_contactShadowTex) return _contactShadowTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(38, 28, 16, 0.44)');
  grad.addColorStop(0.55, 'rgba(38, 28, 16, 0.22)');
  grad.addColorStop(1, 'rgba(38, 28, 16, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  _contactShadowTex = new THREE.CanvasTexture(c);
  _contactShadowTex.colorSpace = THREE.SRGBColorSpace;
  return _contactShadowTex;
}

export function createContactShadowMesh(radiusX = 0.75, radiusZ = 0.95) {
  const geo = new THREE.PlaneGeometry(radiusX * 2, radiusZ * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    depthWrite: false,
    opacity: 0.92
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.035;
  mesh.renderOrder = 2;
  return mesh;
}

/**
 * Subtle painterly noise & grass-stroke tile texture blended softly onto flat-shaded terrain
 * so large ground areas feel hand-painted rather than sterile flat triangles!
 */
export function getTerrainGrainTexture() {
  if (_terrainGrainTex) return _terrainGrainTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#F8F8F4';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle hand-painted grass dabs & warm soil speckles
  for (let i = 0; i < 650; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
    const px = Math.abs(x) * 256;
    const py = Math.abs(y) * 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 240, 0.14)' : 'rgba(65, 82, 36, 0.10)';
    ctx.fillRect(px, py, 2 + (i % 3), 5 + (i % 4));
  }

  _terrainGrainTex = new THREE.CanvasTexture(c);
  _terrainGrainTex.wrapS = THREE.RepeatWrapping;
  _terrainGrainTex.wrapT = THREE.RepeatWrapping;
  _terrainGrainTex.repeat.set(34, 34);
  _terrainGrainTex.colorSpace = THREE.SRGBColorSpace;
  return _terrainGrainTex;
}

/**
 * Subtle warm wood-grain / facet-warmth detail map for merged vertex-colored architecture.
 */
export function getSurfaceDetailTexture() {
  if (_woodGrainTex) return _woodGrainTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#FAFAFA';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? 'rgba(70, 45, 20, 0.06)' : 'rgba(255, 250, 235, 0.06)';
    ctx.fillRect(0, y, 128, 3);
  }
  _woodGrainTex = new THREE.CanvasTexture(c);
  _woodGrainTex.wrapS = THREE.RepeatWrapping;
  _woodGrainTex.wrapT = THREE.RepeatWrapping;
  _woodGrainTex.colorSpace = THREE.SRGBColorSpace;
  return _woodGrainTex;
}
