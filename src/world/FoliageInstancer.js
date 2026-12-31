import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/three/BufferGeometryUtils.js';
import { creekXAtMapZ, getTerrainHeight, mapToWorld } from './WorldCoords.js';
import { distanceToTrails, distanceToCobble } from './WorldBuilder.js';
import { makePart, buildMergedMesh } from '../engine/GeoBatcher.js';

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function jitterGeometry(geo, amount = 0.08) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const key = Math.round(x * 10) * 73 + Math.round(y * 10) * 151 + Math.round(z * 10) * 283;
    const s = Math.sin(key) * 43758.5453;
    const f = s - Math.floor(s);
    const scale = 1 + (f - 0.5) * 2 * amount;
    pos.setXYZ(i, x * scale, y * scale, z * scale);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * InstancedMesh environment batcher (<12 draw calls for the entire 180x180 forest,
 * branched autumn/olive oaks, 3-bloom wildflower clusters, boulders & chamfered fences).
 */
export class FoliageInstancer {
  constructor(scene, collisionGrid, gameData) {
    this.scene = scene;
    this.collisionGrid = collisionGrid;
    this.gameData = gameData;
    this.eastFenceCollisionIds = [];
    this.eastFenceGroup = null;
  }

  build() {
    const rand = seededRand(20261230);
    const strayNodes = this.gameData.worldNodes.straySpawnNodes;

    const isClearForScenery = (mx, mz, minRadius = 3.0) => {
      if (mx >= -28 && mx <= 42 && mz >= -74 && mz <= -16) return false;
      if (mx >= 40 && mx <= 86 && mz >= -33 && mz <= 26) return false;
      if (mx >= -84 && mx <= -60 && mz >= 8 && mz <= 30) return false;
      if (mx >= -82 && mx <= -60 && mz >= -38 && mz <= -20) return false;
      if (Math.abs(mx - creekXAtMapZ(mz)) < 8.5) return false;
      if (distanceToTrails(mx, mz) < 4.5 || distanceToCobble(mx, mz) < 4.8) return false;
      for (const node of strayNodes) {
        if (Math.hypot(mx - node.x, mz - node.z) < 5.5) return false;
      }
      if (Math.abs(mx) > 85 || Math.abs(mz) > 85) return false;
      return minRadius > 0;
    };

    const pinePositions = [];
    let tries = 0;
    while (pinePositions.length < 235 && tries < 2500) {
      tries++;
      const mx = (rand() * 2 - 1) * 84;
      const mz = rand() < 0.72 ? 18 + rand() * 66 : -82 + rand() * 102;
      if (!isClearForScenery(mx, mz)) continue;
      if (pinePositions.some((p) => Math.hypot(p.mx - mx, p.mz - mz) < 4.4)) continue;
      pinePositions.push({ mx, mz, s: 0.85 + rand() * 0.65, rot: rand() * Math.PI * 2 });
    }
    this._buildPines(pinePositions);

    const oakPositions = [];
    tries = 0;
    while (oakPositions.length < 86 && tries < 1400) {
      tries++;
      const mx = (rand() * 2 - 1) * 83;
      const mz = -80 + rand() * 120;
      if (!isClearForScenery(mx, mz)) continue;
      if (pinePositions.some((p) => Math.hypot(p.mx - mx, p.mz - mz) < 4.5)) continue;
      if (oakPositions.some((p) => Math.hypot(p.mx - mx, p.mz - mz) < 5.5)) continue;
      oakPositions.push({ mx, mz, s: 0.9 + rand() * 0.55, rot: rand() * Math.PI * 2, tone: rand() });
    }
    // Curated warm framing oaks around Sanctuary exterior (matching 01_sanctuary_diorama_reference!)
    const scenicOaks = [
      [-29, -32, 1.2, 0.2],
      [-30, -58, 1.15, 0.88],
      [26, -14, 1.1, 0.18],
      [41, -36, 1.14, 0.92],
      [-18, -76, 1.08, 0.4],
      [15, -76, 1.16, 0.82]
    ];
    for (const [mx, mz, s, tone] of scenicOaks) {
      oakPositions.push({ mx, mz, s, rot: rand() * Math.PI * 2, tone });
    }
    this._buildOaks(oakPositions);

    const bushPositions = [];
    tries = 0;
    while (bushPositions.length < 105 && tries < 1200) {
      tries++;
      const mx = (rand() * 2 - 1) * 82;
      const mz = (rand() * 2 - 1) * 82;
      if (!isClearForScenery(mx, mz)) continue;
      bushPositions.push({ mx, mz, s: 0.65 + rand() * 0.65, rot: rand() * Math.PI * 2 });
    }
    this._buildBushes(bushPositions);

    const rockPositions = [];
    tries = 0;
    while (rockPositions.length < 68 && tries < 1000) {
      tries++;
      const mx = (rand() * 2 - 1) * 82;
      const mz = (rand() * 2 - 1) * 82;
      if (!isClearForScenery(mx, mz)) continue;
      rockPositions.push({
        mx,
        mz,
        sx: 0.7 + rand() * 1.1,
        sy: 0.55 + rand() * 0.8,
        sz: 0.7 + rand() * 1.1,
        rot: rand() * Math.PI * 2
      });
    }
    this._buildBoulders(rockPositions);

    this._buildGrassAndFlowers(rand);
    this._buildSanctuaryFences();
  }

  _buildPines(list) {
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.38, 2.2, 6);
    trunkGeo.translate(0, 1.1, 0);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x7A4E2D,
      flatShading: true,
      roughness: 0.9
    });

    const c1 = new THREE.ConeGeometry(1.75, 2.7, 7);
    c1.translate(0, 2.9, 0);
    const c2 = new THREE.ConeGeometry(1.38, 2.4, 7);
    c2.translate(0, 4.4, 0);
    const c3 = new THREE.ConeGeometry(0.92, 1.9, 7);
    c3.translate(0, 5.7, 0);
    const canopyGeo = mergeGeometries([c1, c2, c3]);
    c1.dispose();
    c2.dispose();
    c3.dispose();

    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0xFFFFFF,
      flatShading: true,
      roughness: 0.88
    });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, list.length);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, list.length);
    trunks.castShadow = true;
    trunks.receiveShadow = true;
    canopies.castShadow = true;
    canopies.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    list.forEach((p, i) => {
      const w = mapToWorld(p.mx, p.mz);
      const y = getTerrainHeight(w.x, w.z);
      dummy.position.set(w.x, y - 0.1, w.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      canopies.setMatrixAt(i, dummy.matrix);

      color.setHex(i % 3 === 0 ? 0x4A7540 : i % 3 === 1 ? 0x578649 : 0x3F6A39);
      canopies.setColorAt(i, color);
      this.collisionGrid.addCircle(w.x, w.z, 0.55 * p.s, 'tree');
    });

    this.scene.add(trunks, canopies);
  }

  _buildOaks(list) {
    // Branched oak trunk geometry merged into 1 single InstancedMesh!
    const mainTrunk = new THREE.CylinderGeometry(0.28, 0.45, 2.7, 6);
    mainTrunk.translate(0, 1.35, 0);
    const b1 = new THREE.CylinderGeometry(0.14, 0.2, 1.15, 5);
    b1.rotateZ(0.65);
    b1.translate(-0.45, 2.4, 0.1);
    const b2 = new THREE.CylinderGeometry(0.13, 0.19, 1.05, 5);
    b2.rotateZ(-0.6);
    b2.translate(0.42, 2.3, -0.1);
    const trunkGeo = mergeGeometries([mainTrunk, b1, b2]);
    mainTrunk.dispose();
    b1.dispose();
    b2.dispose();

    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x82512E,
      flatShading: true,
      roughness: 0.9
    });

    const s1 = jitterGeometry(new THREE.IcosahedronGeometry(1.75, 1), 0.08);
    s1.translate(0, 3.65, 0);
    const s2 = jitterGeometry(new THREE.IcosahedronGeometry(1.26, 1), 0.08);
    s2.translate(0.95, 3.15, 0.45);
    const s3 = jitterGeometry(new THREE.IcosahedronGeometry(1.16, 1), 0.08);
    s3.translate(-0.88, 3.22, -0.45);
    const canopyGeo = mergeGeometries([s1, s2, s3]);
    s1.dispose();
    s2.dispose();
    s3.dispose();

    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0xFFFFFF,
      flatShading: true,
      roughness: 0.86
    });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, list.length);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, list.length);
    trunks.castShadow = true;
    canopies.castShadow = true;
    canopies.receiveShadow = true;

    // Warm sunlit olive-greens + cozy ochre & terracotta autumn accents!
    const palette = [0x82A648, 0x99B44F, 0x6F9644, 0xD4A24A, 0xC87A52];
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    list.forEach((p, i) => {
      const w = mapToWorld(p.mx, p.mz);
      const y = getTerrainHeight(w.x, w.z);
      dummy.position.set(w.x, y - 0.1, w.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      canopies.setMatrixAt(i, dummy.matrix);

      const hex = p.tone > 0.8 ? palette[4] : p.tone > 0.64 ? palette[3] : palette[i % 3];
      col.setHex(hex);
      canopies.setColorAt(i, col);
      this.collisionGrid.addCircle(w.x, w.z, 0.6 * p.s, 'tree');
    });

    this.scene.add(trunks, canopies);
  }

  _buildBushes(list) {
    const geo = new THREE.DodecahedronGeometry(0.95, 0);
    geo.scale(1.15, 0.82, 1.15);
    geo.translate(0, 0.55, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xFFFFFF,
      flatShading: true,
      roughness: 0.9
    });
    const inst = new THREE.InstancedMesh(geo, mat, list.length);
    inst.castShadow = true;
    inst.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    list.forEach((b, i) => {
      const w = mapToWorld(b.mx, b.mz);
      const y = getTerrainHeight(w.x, w.z);
      dummy.position.set(w.x, y - 0.05, w.z);
      dummy.rotation.set(0, b.rot, 0);
      dummy.scale.setScalar(b.s);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      col.setHex(i % 4 === 0 ? 0x99A54A : i % 2 === 0 ? 0x6F9444 : 0x7DA14B);
      inst.setColorAt(i, col);
    });
    this.scene.add(inst);
  }

  _buildBoulders(list) {
    const geo = new THREE.DodecahedronGeometry(0.85, 0);
    geo.translate(0, 0.45, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x8E8B82,
      flatShading: true,
      roughness: 0.92
    });
    const inst = new THREE.InstancedMesh(geo, mat, list.length);
    inst.castShadow = true;
    inst.receiveShadow = true;

    const dummy = new THREE.Object3D();
    list.forEach((r, i) => {
      const w = mapToWorld(r.mx, r.mz);
      const y = getTerrainHeight(w.x, w.z);
      dummy.position.set(w.x, y - 0.08, w.z);
      dummy.rotation.set(0, r.rot, 0);
      dummy.scale.set(r.sx, r.sy, r.sz);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      this.collisionGrid.addCircle(w.x, w.z, 0.72 * Math.max(r.sx, r.sz), 'rock');
    });
    this.scene.add(inst);
  }

  _buildGrassAndFlowers(rand) {
    const g1 = new THREE.ConeGeometry(0.14, 0.55, 4);
    g1.translate(-0.1, 0.25, 0);
    g1.rotateZ(0.2);
    const g2 = new THREE.ConeGeometry(0.14, 0.48, 4);
    g2.translate(0.1, 0.22, 0.06);
    g2.rotateZ(-0.22);
    const grassGeo = mergeGeometries([g1, g2]);
    g1.dispose();
    g2.dispose();

    const grassMat = new THREE.MeshStandardMaterial({
      color: 0x7BA44F,
      flatShading: true,
      roughness: 0.92
    });

    const grassCount = 300;
    const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
    const dummy = new THREE.Object3D();
    let placed = 0;
    let tries = 0;
    while (placed < grassCount && tries < 2000) {
      tries++;
      const mx = (rand() * 2 - 1) * 80;
      const mz = (rand() * 2 - 1) * 80;
      if (Math.abs(mx - creekXAtMapZ(mz)) < 6.8) continue;
      if (mx >= 43 && mx <= 83 && mz >= -29 && mz <= 22) continue;
      const w = mapToWorld(mx, mz);
      dummy.position.set(w.x, getTerrainHeight(w.x, w.z), w.z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.setScalar(0.75 + rand() * 0.65);
      dummy.updateMatrix();
      grassInst.setMatrixAt(placed++, dummy.matrix);
    }
    grassInst.count = placed;
    this.scene.add(grassInst);

    // 3-Bloom Daisy Wildflower Clusters (1 single InstancedMesh!)
    const b1 = new THREE.DodecahedronGeometry(0.14, 0);
    b1.translate(-0.14, 0.26, 0.06);
    const b2 = new THREE.DodecahedronGeometry(0.12, 0);
    b2.translate(0.15, 0.22, -0.05);
    const b3 = new THREE.DodecahedronGeometry(0.11, 0);
    b3.translate(0.02, 0.3, -0.14);
    const flowerGeo = mergeGeometries([b1, b2, b3]);
    b1.dispose();
    b2.dispose();
    b3.dispose();

    const flowerMat = new THREE.MeshStandardMaterial({
      color: 0xFFFFFF,
      flatShading: true,
      roughness: 0.78
    });
    const flowerCount = 160;
    const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
    const flowerColors = [0xFFD95A, 0xF28482, 0xFFFDF5, 0x89C2E8, 0xF4A261];
    const col = new THREE.Color();
    let fPlaced = 0;
    tries = 0;
    while (fPlaced < flowerCount && tries < 1500) {
      tries++;
      const nearSanctuary = fPlaced < 72;
      const mx = nearSanctuary ? -25 + rand() * 52 : (rand() * 2 - 1) * 76;
      const mz = nearSanctuary ? -71 + rand() * 54 : (rand() * 2 - 1) * 76;
      if (Math.abs(mx - creekXAtMapZ(mz)) < 7.0) continue;
      if (mx >= 43 && mx <= 83 && mz >= -29 && mz <= 22) continue;
      const w = mapToWorld(mx, mz);
      dummy.position.set(w.x, getTerrainHeight(w.x, w.z), w.z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.setScalar(0.85 + rand() * 0.55);
      dummy.updateMatrix();
      flowerInst.setMatrixAt(fPlaced, dummy.matrix);
      col.setHex(flowerColors[fPlaced % flowerColors.length]);
      flowerInst.setColorAt(fPlaced, col);
      fPlaced++;
    }
    flowerInst.count = fPlaced;
    this.scene.add(flowerInst);
  }

  _buildSanctuaryFences() {
    const postPositions = [];
    const railSegments = [];

    const addFenceRun = (ax, az, bx, bz, registerCollider = true, targetIds = null) => {
      const len = Math.hypot(bx - ax, bz - az);
      const steps = Math.max(1, Math.round(len / 3.0));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        postPositions.push({ mx: ax + (bx - ax) * t, mz: az + (bz - az) * t });
      }
      for (let i = 0; i < steps; i++) {
        const t0 = i / steps;
        const t1 = (i + 1) / steps;
        railSegments.push({
          mx0: ax + (bx - ax) * t0,
          mz0: az + (bz - az) * t0,
          mx1: ax + (bx - ax) * t1,
          mz1: az + (bz - az) * t1
        });
      }
      if (registerCollider) {
        const wa = mapToWorld(ax, az);
        const wb = mapToWorld(bx, bz);
        const id = this.collisionGrid.addAABB(
          Math.min(wa.x, wb.x) - 0.35,
          Math.min(wa.z, wb.z) - 0.35,
          Math.max(wa.x, wb.x) + 0.35,
          Math.max(wa.z, wb.z) + 0.35,
          'fence'
        );
        if (targetIds) targetIds.push(id);
      }
    };

    addFenceRun(-25, -19, 2.5, -19);
    addFenceRun(9.5, -19, 21, -19);
    addFenceRun(-25, -71, -25, -19);
    addFenceRun(-25, -71, 21, -71);
    addFenceRun(21, -21, 21, -19);
    addFenceRun(21, -38, 21, -27);

    // Removable east divider fence (X=21, Z=-71..-38)
    const dividerPosts = [];
    const dividerRails = [];
    const divSteps = 11;
    for (let i = 0; i <= divSteps; i++) {
      dividerPosts.push({ mx: 21, mz: -71 + (i / divSteps) * 33 });
    }
    for (let i = 0; i < divSteps; i++) {
      dividerRails.push({
        mx0: 21,
        mz0: -71 + (i / divSteps) * 33,
        mx1: 21,
        mz1: -71 + ((i + 1) / divSteps) * 33
      });
    }
    const waDiv = mapToWorld(21, -71);
    const wbDiv = mapToWorld(21, -38);
    this.eastFenceCollisionIds.push(
      this.collisionGrid.addAABB(
        Math.min(waDiv.x, wbDiv.x) - 0.35,
        Math.min(waDiv.z, wbDiv.z) - 0.35,
        Math.max(waDiv.x, wbDiv.x) + 0.35,
        Math.max(waDiv.z, wbDiv.z) + 0.35,
        'east_divider_fence'
      )
    );

    // Chamfered Post + Beveled Cap geometry merged into 1 InstancedMesh!
    const pShaft = new THREE.BoxGeometry(0.28, 1.32, 0.28);
    const pCap = new THREE.ConeGeometry(0.24, 0.2, 4);
    pCap.rotateY(Math.PI / 4);
    pCap.translate(0, 0.74, 0);
    const postGeo = mergeGeometries([pShaft, pCap]);
    pShaft.dispose();
    pCap.dispose();

    const fenceMat = new THREE.MeshStandardMaterial({
      color: 0x9E6840,
      flatShading: true,
      roughness: 0.88
    });
    const railGeo = new THREE.BoxGeometry(1, 0.16, 0.12);

    const postInst = new THREE.InstancedMesh(postGeo, fenceMat, postPositions.length);
    postInst.castShadow = true;
    postInst.receiveShadow = true;
    const dummy = new THREE.Object3D();

    postPositions.forEach((p, i) => {
      const w = mapToWorld(p.mx, p.mz);
      dummy.position.set(w.x, getTerrainHeight(w.x, w.z) + 0.65, w.z);
      dummy.rotation.set(0, ((i % 3) - 1) * 0.03, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postInst.setMatrixAt(i, dummy.matrix);
    });

    const railInst = new THREE.InstancedMesh(railGeo, fenceMat, railSegments.length * 2);
    railInst.castShadow = true;
    let rIdx = 0;
    railSegments.forEach((seg) => {
      const a = mapToWorld(seg.mx0, seg.mz0);
      const b = mapToWorld(seg.mx1, seg.mz1);
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const yaw = Math.atan2(-(b.z - a.z), b.x - a.x);
      const cx = (a.x + b.x) * 0.5;
      const cz = (a.z + b.z) * 0.5;
      const y = getTerrainHeight(cx, cz);

      for (const h of [0.45, 0.96]) {
        dummy.position.set(cx, y + h, cz);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(len, 1, 1);
        dummy.updateMatrix();
        railInst.setMatrixAt(rIdx++, dummy.matrix);
      }
    });

    this.scene.add(postInst, railInst);

    // Removable east divider fence
    this.eastFenceGroup = new THREE.Group();
    const divPostInst = new THREE.InstancedMesh(postGeo, fenceMat, dividerPosts.length);
    divPostInst.castShadow = true;
    dividerPosts.forEach((p, i) => {
      const w = mapToWorld(p.mx, p.mz);
      dummy.position.set(w.x, getTerrainHeight(w.x, w.z) + 0.65, w.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      divPostInst.setMatrixAt(i, dummy.matrix);
    });
    const divRailInst = new THREE.InstancedMesh(railGeo, fenceMat, dividerRails.length * 2);
    let dr = 0;
    dividerRails.forEach((seg) => {
      const a = mapToWorld(seg.mx0, seg.mz0);
      const b = mapToWorld(seg.mx1, seg.mz1);
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const yaw = Math.atan2(-(b.z - a.z), b.x - a.x);
      const cx = (a.x + b.x) * 0.5;
      const cz = (a.z + b.z) * 0.5;
      for (const h of [0.45, 0.96]) {
        dummy.position.set(cx, getTerrainHeight(cx, cz) + h, cz);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(len, 1, 1);
        dummy.updateMatrix();
        divRailInst.setMatrixAt(dr++, dummy.matrix);
      }
    });
    this.eastFenceGroup.add(divPostInst, divRailInst);
    this.scene.add(this.eastFenceGroup);
  }

  unlockEastExpansion() {
    if (!this.eastFenceGroup || !this.eastFenceGroup.visible) return;
    this.eastFenceGroup.visible = false;
    for (const id of this.eastFenceCollisionIds) {
      this.collisionGrid.removeById(id);
    }
    this.eastFenceCollisionIds = [];

    // Merged outer perimeter fence (posts + rails in 1 draw call!)
    const parts = [];
    const postGeo = new THREE.BoxGeometry(0.28, 1.35, 0.28);
    const runs = [
      [21, -71, 39, -71],
      [39, -71, 39, -38],
      [21, -38, 39, -38]
    ];
    for (const [ax, az, bx, bz] of runs) {
      const wa = mapToWorld(ax, az);
      const wb = mapToWorld(bx, bz);
      const len = Math.hypot(wb.x - wa.x, wb.z - wa.z);
      const yaw = Math.atan2(-(wb.z - wa.z), wb.x - wa.x);
      const railGeo = new THREE.BoxGeometry(len, 0.17, 0.13);
      for (const h of [0.45, 0.96]) {
        parts.push(
          makePart(railGeo, 0x9E6840, [(wa.x + wb.x) * 0.5, h, (wa.z + wb.z) * 0.5], [0, yaw, 0])
        );
      }
      railGeo.dispose();

      const steps = Math.max(2, Math.round(len / 3.0));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = wa.x + (wb.x - wa.x) * t;
        const pz = wa.z + (wb.z - wa.z) * t;
        parts.push(makePart(postGeo, 0x8C5835, [px, 0.67, pz]));
      }

      this.collisionGrid.addAABB(
        Math.min(wa.x, wb.x) - 0.35,
        Math.min(wa.z, wb.z) - 0.35,
        Math.max(wa.x, wb.x) + 0.35,
        Math.max(wa.z, wb.z) + 0.35,
        'fence'
      );
    }
    postGeo.dispose();
    this.scene.add(buildMergedMesh(parts, true, true));
  }
}
