import * as THREE from 'three';
import {
  WORLD_HALF,
  creekXAtMapZ,
  getTerrainHeight,
  BRIDGE_MAP_Z_CENTER,
  BRIDGE_X,
  BRIDGE_HALF_LEN,
  mapToWorld
} from './WorldCoords.js';
import { makePart, buildMergedMesh } from '../engine/GeoBatcher.js';
import { getTerrainGrainTexture } from '../engine/ProceduralTextures.js';

// Warm sunlit olive-moss diorama palette (matched to 01_sanctuary_diorama_reference.png)
const COL_MEADOW = new THREE.Color('#87A652');
const COL_SANCTUARY_LAWN = new THREE.Color('#9DB860');
const COL_WOODS = new THREE.Color('#5B8346');
const COL_DIRT = new THREE.Color('#CFA972');
const COL_COBBLE = new THREE.Color('#C4B69C');
const COL_RIDGE = new THREE.Color('#7C7870');
const COL_CREEK_BED = new THREE.Color('#897A5E');

const DIRT_TRAILS = [
  [
    [6, -19],
    [0, -10],
    [-4, 5],
    [-4, 21],
    [-12, 34],
    [-16, 48],
    [4, 62],
    [16, 66]
  ],
  [
    [16, 66],
    [32, 48],
    [48, 32],
    [56, 20]
  ],
  [
    [-18, -19],
    [-34, -8],
    [BRIDGE_X + 7, 5],
    [BRIDGE_X - 7, 5],
    [-66, 14]
  ]
];

const COBBLE_PATHS = [
  [
    [21, -24],
    [32, -18],
    [44, -10],
    [52, -4]
  ]
];

function distToSegment(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const c1 = wx * vx + wz * vz;
  if (c1 <= 0) return Math.hypot(px - ax, pz - az);
  const c2 = vx * vx + vz * vz;
  if (c2 <= c1) return Math.hypot(px - bx, pz - bz);
  const t = c1 / c2;
  return Math.hypot(px - (ax + t * vx), pz - (az + t * vz));
}

export function distanceToTrails(mx, mz) {
  let best = 999;
  for (const poly of DIRT_TRAILS) {
    for (let i = 0; i < poly.length - 1; i++) {
      const d = distToSegment(mx, mz, poly[i][0], poly[i][1], poly[i + 1][0], poly[i + 1][1]);
      if (d < best) best = d;
    }
  }
  return best;
}

export function distanceToCobble(mx, mz) {
  let best = 999;
  for (const poly of COBBLE_PATHS) {
    for (let i = 0; i < poly.length - 1; i++) {
      const d = distToSegment(mx, mz, poly[i][0], poly[i][1], poly[i + 1][0], poly[i + 1][1]);
      if (d < best) best = d;
    }
  }
  return best;
}

function hash2(x, z) {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

export class WorldBuilder {
  constructor(scene, collisionGrid) {
    this.scene = scene;
    this.collisionGrid = collisionGrid;
    this.waterMesh = null;
    this._waterBaseY = null;
    this.foamInst = null;
    this._foamData = [];
    this._foamDummy = new THREE.Object3D();
    this._time = 0;
  }

  build() {
    this._buildTerrain();
    this._buildCreekWater();
    this._buildCreekShorelineAndFoam();
    this._buildWoodenBridge();
    this._buildCobblestonePavers();
  }

  _buildTerrain() {
    const segs = 120;
    const plane = new THREE.PlaneGeometry(WORLD_HALF * 2, WORLD_HALF * 2, segs, segs);
    plane.rotateX(-Math.PI / 2);

    const geo = plane.toNonIndexed();
    plane.dispose();

    const pos = geo.attributes.position;
    const count = pos.count;
    const colors = new Float32Array(count * 3);
    const tmpColor = new THREE.Color();

    for (let i = 0; i < count; i++) {
      pos.setY(i, getTerrainHeight(pos.getX(i), pos.getZ(i)));
    }

    for (let i = 0; i < count; i += 3) {
      const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
      const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
      const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
      const mx = cx;
      const mz = -cz;

      const creekDist = Math.abs(mx - creekXAtMapZ(mz));
      const inSanctuary = mx >= -25 && mx <= 21 && mz >= -71 && mz <= -19;
      const inEastWing = mx >= 22 && mx <= 39 && mz >= -71 && mz <= -38;
      const inVillagePlaza = mx >= 43 && mx <= 83 && mz >= -29 && mz <= 22;

      if (creekDist < 6.4) {
        tmpColor.copy(COL_CREEK_BED);
      } else if (mz > 68 || cy > 2.2) {
        tmpColor.copy(COL_RIDGE).lerp(COL_WOODS, Math.max(0, 1 - (cy - 1.2) / 3.5) * 0.6);
      } else if (inVillagePlaza || distanceToCobble(mx, mz) < 3.4) {
        tmpColor.copy(COL_COBBLE);
      } else if (distanceToTrails(mx, mz) < 2.8) {
        tmpColor.copy(COL_DIRT);
      } else if (inSanctuary || inEastWing) {
        tmpColor.copy(COL_SANCTUARY_LAWN);
      } else if (mz > 20) {
        const blend = Math.min(1, (mz - 20) / 18);
        tmpColor.copy(COL_MEADOW).lerp(COL_WOODS, blend);
      } else {
        tmpColor.copy(COL_MEADOW);
      }

      const jitter = (hash2(Math.floor(cx * 2), Math.floor(cz * 2)) - 0.5) * 0.065;
      tmpColor.offsetHSL(0, 0, jitter);

      for (let k = 0; k < 3; k++) {
        colors[(i + k) * 3] = tmpColor.r;
        colors[(i + k) * 3 + 1] = tmpColor.g;
        colors[(i + k) * 3 + 2] = tmpColor.b;
      }
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: getTerrainGrainTexture(),
      flatShading: true,
      roughness: 0.9,
      metalness: 0.02
    });
    const terrain = new THREE.Mesh(geo, mat);
    terrain.receiveShadow = true;
    terrain.name = 'Terrain';
    this.scene.add(terrain);
  }

  _buildCreekWater() {
    const lenSegs = 72;
    const widthSegs = 4;
    const halfWidth = 5.4;
    const positions = [];
    const indices = [];

    for (let i = 0; i <= lenSegs; i++) {
      const mz = -90 + (i / lenSegs) * 180;
      const wz = -mz;
      const cx = creekXAtMapZ(mz);
      for (let j = 0; j <= widthSegs; j++) {
        const u = (j / widthSegs) * 2 - 1;
        positions.push(cx + u * halfWidth, -0.52, wz);
      }
    }

    const row = widthSegs + 1;
    for (let i = 0; i < lenSegs; i++) {
      for (let j = 0; j < widthSegs; j++) {
        const a = i * row + j;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    this._waterBaseY = new Float32Array(positions.length / 3);
    for (let i = 0; i < this._waterBaseY.length; i++) {
      this._waterBaseY[i] = positions[i * 3 + 1];
    }

    const mat = new THREE.MeshStandardMaterial({
      color: 0x569DC4,
      flatShading: true,
      roughness: 0.2,
      metalness: 0.14,
      transparent: true,
      opacity: 0.85
    });

    this.waterMesh = new THREE.Mesh(geo, mat);
    this.waterMesh.receiveShadow = true;
    this.scene.add(this.waterMesh);
  }

  _buildCreekShorelineAndFoam() {
    // 1. Riverbank pebbles (1 InstancedMesh)
    const pebbleGeo = new THREE.DodecahedronGeometry(0.45, 0);
    const pebbleMat = new THREE.MeshStandardMaterial({
      color: 0xFFFFFF,
      flatShading: true,
      roughness: 0.9
    });
    const pebbleCount = 110;
    const pebbles = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebbleCount);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const rockColors = [0x9C9588, 0x868177, 0xA89F90, 0x76736C];
    let pIdx = 0;
    for (let i = 0; i < pebbleCount; i++) {
      const mz = -82 + (i / pebbleCount) * 164;
      if (mz > 0 && mz < 10) continue; // skip bridge deck area
      const side = i % 2 === 0 ? 1 : -1;
      const mx = creekXAtMapZ(mz) + side * (5.2 + hash2(i, mz) * 1.4);
      const w = mapToWorld(mx, mz);
      const y = getTerrainHeight(w.x, w.z);
      dummy.position.set(w.x, y + 0.08, w.z);
      dummy.rotation.set(0, hash2(mz, i) * 6, 0);
      dummy.scale.set(0.7 + hash2(i, 1) * 0.9, 0.45 + hash2(i, 2) * 0.45, 0.7 + hash2(i, 3) * 0.9);
      dummy.updateMatrix();
      pebbles.setMatrixAt(pIdx, dummy.matrix);
      col.setHex(rockColors[i % rockColors.length]);
      pebbles.setColorAt(pIdx, col);
      pIdx++;
    }
    pebbles.count = pIdx;
    pebbles.receiveShadow = true;
    this.scene.add(pebbles);

    // 2. Creekside Cattail Reeds (1 InstancedMesh)
    const reedGeo = new THREE.CylinderGeometry(0.05, 0.07, 1.35, 5);
    reedGeo.translate(0, 0.65, 0);
    const reedMat = new THREE.MeshStandardMaterial({
      color: 0x5C8442,
      flatShading: true,
      roughness: 0.9
    });
    const reedCount = 72;
    const reeds = new THREE.InstancedMesh(reedGeo, reedMat, reedCount);
    let rIdx = 0;
    for (let i = 0; i < reedCount; i++) {
      const mz = -78 + (i / reedCount) * 152;
      if (mz > -1 && mz < 11) continue;
      const side = i % 2 === 0 ? 1 : -1;
      const mx = creekXAtMapZ(mz) + side * (5.6 + hash2(i, 9) * 1.1);
      const w = mapToWorld(mx, mz);
      dummy.position.set(w.x, getTerrainHeight(w.x, w.z) - 0.1, w.z);
      dummy.rotation.set((hash2(i, 4) - 0.5) * 0.25, i * 1.3, (hash2(i, 5) - 0.5) * 0.25);
      dummy.scale.setScalar(0.8 + hash2(i, 6) * 0.55);
      dummy.updateMatrix();
      reeds.setMatrixAt(rIdx++, dummy.matrix);
    }
    reeds.count = rIdx;
    this.scene.add(reeds);

    // 3. Animated Water Foam Glints (1 InstancedMesh drifting downstream!)
    const foamGeo = new THREE.BoxGeometry(0.32, 0.05, 1.15);
    const foamMat = new THREE.MeshBasicMaterial({
      color: 0xE2F5FF,
      transparent: true,
      opacity: 0.62
    });
    const foamCount = 54;
    this.foamInst = new THREE.InstancedMesh(foamGeo, foamMat, foamCount);
    for (let i = 0; i < foamCount; i++) {
      this._foamData.push({
        mz: -84 + (i / foamCount) * 168,
        offsetX: (hash2(i, 12) - 0.5) * 6.8,
        speed: 1.6 + hash2(i, 14) * 1.2,
        scale: 0.7 + hash2(i, 15) * 0.8
      });
    }
    this.scene.add(this.foamInst);
  }

  _buildWoodenBridge() {
    // Merged into 1 single draw call via GeoBatcher!
    const parts = [];
    const bridgeCenter = mapToWorld(BRIDGE_X, BRIDGE_MAP_Z_CENTER);
    const plankCount = 15;
    const totalSpan = BRIDGE_HALF_LEN * 2;
    const plankGeo = new THREE.BoxGeometry(totalSpan / plankCount - 0.08, 0.26, 6.2);

    for (let i = 0; i < plankCount; i++) {
      const lx = -BRIDGE_HALF_LEN + ((i + 0.5) / plankCount) * totalSpan;
      const t = Math.abs(lx) / BRIDGE_HALF_LEN;
      const archY = 0.28 + 0.55 * Math.cos(t * Math.PI * 0.5);
      const slope = -Math.sign(lx) * 0.08 * Math.sin(t * Math.PI * 0.5);
      const plankHex = i % 2 === 0 ? 0x9E6840 : 0x8F5D37;
      parts.push(makePart(plankGeo, plankHex, [bridgeCenter.x + lx, archY, bridgeCenter.z], [0, 0, slope]));
    }
    plankGeo.dispose();

    const postGeo = new THREE.BoxGeometry(0.32, 1.5, 0.32);
    const railGeo = new THREE.BoxGeometry(totalSpan, 0.2, 0.22);
    for (const side of [-1, 1]) {
      const rz = bridgeCenter.z + side * 3.0;
      for (let i = 0; i <= 4; i++) {
        const lx = -BRIDGE_HALF_LEN + (i / 4) * totalSpan;
        const t = Math.abs(lx) / BRIDGE_HALF_LEN;
        const archY = 0.28 + 0.55 * Math.cos(t * Math.PI * 0.5);
        parts.push(makePart(postGeo, 0x6F4626, [bridgeCenter.x + lx, archY + 0.72, rz]));
      }
      parts.push(makePart(railGeo, 0x6F4626, [bridgeCenter.x, 1.55, rz]));
    }
    postGeo.dispose();
    railGeo.dispose();

    this.scene.add(buildMergedMesh(parts, true, true));

    this.collisionGrid.addAABB(
      bridgeCenter.x - BRIDGE_HALF_LEN,
      bridgeCenter.z - 3.6,
      bridgeCenter.x + BRIDGE_HALF_LEN,
      bridgeCenter.z - 2.9
    );
    this.collisionGrid.addAABB(
      bridgeCenter.x - BRIDGE_HALF_LEN,
      bridgeCenter.z + 2.9,
      bridgeCenter.x + BRIDGE_HALF_LEN,
      bridgeCenter.z + 3.6
    );
  }

  _buildCobblestonePavers() {
    // 1 single InstancedMesh for ALL Sanctuary stepping stones, East Village cobble path & Village Fountain rings!
    const slabs = [];

    // Sanctuary interior stepping stones
    const sanctuarySteps = [
      [-5, -39], [-2, -36], [1, -33], [3, -29], [5, -24], [6, -20],
      [-8, -46], [-10, -51], [-12, -56], [-5, -52], [-2, -56], [8, -56], [12, -57]
    ];
    for (const [mx, mz] of sanctuarySteps) {
      slabs.push({ mx, mz, sx: 1.15, sz: 0.95, rot: hash2(mx, mz) * 0.5 });
    }

    // Beveled cobblestones along East Village Path (matching diorama reference!)
    const pathWaypoints = [
      [14, -22], [18, -23], [22, -23.5], [27, -21], [32, -18], [38, -14], [44, -10], [50, -5]
    ];
    for (let i = 0; i < pathWaypoints.length - 1; i++) {
      const [ax, az] = pathWaypoints[i];
      const [bx, bz] = pathWaypoints[i + 1];
      const segLen = Math.hypot(bx - ax, bz - az);
      const yaw = Math.atan2(bz - az, bx - ax);
      const steps = Math.max(3, Math.round(segLen / 1.1));
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        const cx = ax + (bx - ax) * t;
        const cz = az + (bz - az) * t;
        for (const lane of [-1.2, 0, 1.2]) {
          const nx = cx - Math.sin(yaw) * lane + (hash2(cx, s + lane) - 0.5) * 0.35;
          const nz = cz + Math.cos(yaw) * lane + (hash2(cz, s - lane) - 0.5) * 0.35;
          slabs.push({
            mx: nx,
            mz: nz,
            sx: 0.85 + hash2(nx, 1) * 0.45,
            sz: 0.65 + hash2(nz, 2) * 0.35,
            rot: yaw + (hash2(nx, nz) - 0.5) * 0.25
          });
        }
      }
    }

    // Radial cobblestone rings around Willowbrook Fountain (map(62, -4))
    for (const ringR of [5.4, 7.6, 9.8, 12.2]) {
      const count = Math.round(ringR * 4.2);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const mx = 62 + Math.cos(a) * ringR;
        const mz = -4 + Math.sin(a) * ringR;
        slabs.push({
          mx,
          mz,
          sx: 1.05 + hash2(mx, i) * 0.35,
          sz: 0.78 + hash2(mz, i) * 0.28,
          rot: -a
        });
      }
    }

    const slabGeo = new THREE.BoxGeometry(1, 0.11, 1);
    const slabMat = new THREE.MeshStandardMaterial({
      color: 0xFFFFFF,
      flatShading: true,
      roughness: 0.9
    });
    const inst = new THREE.InstancedMesh(slabGeo, slabMat, slabs.length);
    const palette = [0xC8BBA2, 0xB9AC96, 0xD4C9B4, 0xA89E8E];
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    slabs.forEach((s, i) => {
      const w = mapToWorld(s.mx, s.mz);
      const y = getTerrainHeight(w.x, w.z);
      dummy.position.set(w.x, y + 0.03 + (hash2(i, 7) - 0.5) * 0.03, w.z);
      dummy.rotation.set(0, s.rot, 0);
      dummy.scale.set(s.sx, 1, s.sz);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      col.setHex(palette[i % palette.length]);
      inst.setColorAt(i, col);
    });
    inst.receiveShadow = true;
    this.scene.add(inst);
  }

  update(dt) {
    this._time += dt;
    if (this.waterMesh) {
      const pos = this.waterMesh.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const wave = Math.sin(z * 0.35 + this._time * 2.2 + x * 0.2) * 0.055;
        pos.setY(i, this._waterBaseY[i] + wave);
      }
      pos.needsUpdate = true;
    }

    if (this.foamInst) {
      for (let i = 0; i < this._foamData.length; i++) {
        const f = this._foamData[i];
        f.mz -= f.speed * dt;
        if (f.mz < -86) f.mz = 86;
        const mx = creekXAtMapZ(f.mz) + f.offsetX;
        const w = mapToWorld(mx, f.mz);
        this._foamDummy.position.set(w.x, -0.44, w.z);
        this._foamDummy.rotation.set(0, 0.15 * Math.sin(f.mz * 0.05), 0);
        this._foamDummy.scale.set(f.scale, 1, f.scale);
        this._foamDummy.updateMatrix();
        this.foamInst.setMatrixAt(i, this._foamDummy.matrix);
      }
      this.foamInst.instanceMatrix.needsUpdate = true;
    }
  }
}
