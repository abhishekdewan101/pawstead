import * as THREE from 'three';
import { LANDMARKS, getTerrainHeight, mapToWorld } from './WorldCoords.js';
import { makePart, buildMergedMesh } from '../engine/GeoBatcher.js';

function mat(hex, roughness = 0.85, metalness = 0.04, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color: hex,
    flatShading: true,
    roughness,
    metalness,
    ...extra
  });
}

const EMISSIVE_BULB_MAT = new THREE.MeshStandardMaterial({
  color: 0xFFDF88,
  emissive: 0xFFAF3A,
  emissiveIntensity: 0.9,
  flatShading: true
});

const WATER_MAT = new THREE.MeshStandardMaterial({
  color: 0x6EC4E8,
  flatShading: true,
  roughness: 0.2,
  metalness: 0.12,
  transparent: true,
  opacity: 0.86
});

/**
 * Procedural Cozy Low-Poly Architecture & Sanctuary Diorama Props
 * Batched via GeoBatcher (buildMergedMesh) to match 01_sanctuary_diorama_reference.png
 * while slashing draw calls to stay comfortably under 65 total!
 */
export class BuildingFactory {
  constructor(scene, collisionGrid, dayNightCycle, gameData) {
    this.scene = scene;
    this.collisionGrid = collisionGrid;
    this.dayNightCycle = dayNightCycle;
    this.gameData = gameData;

    this.millWheel = null;
    this.smokePuffs = [];
    this.scaleBeam = null;
    this.washTubGroup = null;
    this.washTubSprayer = null;
    this.placedMeshes = new Map();
    this.placedColliders = new Map();
    this.agilityRampBounds = null;
    this._time = 0;
  }

  buildAll() {
    this._buildCaretakerCabin();
    this._buildSanctuaryDioramaProps();
    this._buildCraftBench();
    this._buildWashTubStation();
    this._buildMealPrepBench();
    this._buildAdoptionGateAndDonationBox();
    this._buildTrainingLawnSign();
    this._buildWillowbrookVillage();
    this._buildOldMillAndHayDock();
    this._buildStrayCoverNodes();
  }

  _addLanternBulb(parent, x, y, z, addPointLight = false, maxIntensity = 1.9) {
    const bulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), EMISSIVE_BULB_MAT);
    bulb.position.set(x, y, z);
    parent.add(bulb);
    if (addPointLight) {
      const light = new THREE.PointLight(0xFFCF70, 0, 16, 1.4);
      light.position.set(x, y - 0.15, z);
      parent.add(light);
      this.dayNightCycle.registerLantern(light, maxIntensity);
    }
  }

  _buildCaretakerCabin() {
    const w = LANDMARKS.cabin;
    const g = new THREE.Group();
    g.position.set(w.x, getTerrainHeight(w.x, w.z), w.z);

    const parts = [];
    const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
    const cyl = (rt, rb, h, s = 6) => new THREE.CylinderGeometry(rt, rb, h, s);

    // Timber porch platform & foundation
    parts.push(makePart(box(9.2, 0.48, 7.8), 0x6A4122, [0.45, 0.24, 0]));
    parts.push(makePart(box(6.8, 3.7, 6.4), 0x9C653D, [-0.5, 2.2, 0]));

    // Notched projecting horizontal timber logs on all 4 walls + dark cross-cut end caps!
    const logSide = cyl(0.24, 0.24, 7.65, 6);
    const logEnd = cyl(0.24, 0.24, 7.25, 6);
    const capGeo = cyl(0.2, 0.2, 0.08, 6);
    for (let i = 0; i < 6; i++) {
      const ly = 0.72 + i * 0.56;
      const logCol = i % 2 === 0 ? 0x8E5933 : 0x9A633A;
      // Front/back running along X
      parts.push(makePart(logSide, logCol, [-0.5, ly, 3.24], [0, 0, Math.PI / 2]));
      parts.push(makePart(logSide, logCol, [-0.5, ly, -3.24], [0, 0, Math.PI / 2]));
      // Left/right running along Z (alternating half-step notch!)
      parts.push(makePart(logEnd, logCol, [-3.92, ly + 0.24, 0], [Math.PI / 2, 0, 0]));
      parts.push(makePart(logEnd, logCol, [2.92, ly + 0.24, 0], [Math.PI / 2, 0, 0]));
      // Dark cross-cut end caps
      parts.push(makePart(capGeo, 0x5A361C, [3.33, ly, 3.24], [0, 0, Math.PI / 2]));
      parts.push(makePart(capGeo, 0x5A361C, [-4.33, ly, 3.24], [0, 0, Math.PI / 2]));
    }
    logSide.dispose();
    logEnd.dispose();
    capGeo.dispose();

    // Layered Shingled Gable Roof + Ridge Beam + Protruding Rafter Tails
    const shingleColors = [0xAD663B, 0xBA7143, 0xA35D34];
    for (let s = 0; s < 3; s++) {
      const offset = (s - 1) * 1.45;
      const dropY = -Math.abs(s) * 0.04;
      const sh = box(9.3, 0.26, 1.72);
      parts.push(makePart(sh, shingleColors[s], [0.45, 5.18 - s * 0.72 + 0.65 + dropY, -0.82 - s * 1.15], [-0.58, 0, 0]));
      parts.push(makePart(sh, shingleColors[s], [0.45, 5.18 - s * 0.72 + 0.65 + dropY, 0.82 + s * 1.15], [0.58, 0, 0]));
      sh.dispose();
      void offset;
    }
    // Peaked timber ridge cap
    parts.push(makePart(box(9.5, 0.34, 0.44), 0x6F4626, [0.45, 6.32, 0]));
    // Protruding rafter tails along eaves
    const rafter = box(0.24, 0.22, 0.6);
    for (let i = 0; i < 6; i++) {
      const rx = -3.6 + i * 1.62;
      parts.push(makePart(rafter, 0x5E3B1E, [rx, 3.72, 3.85], [0.58, 0, 0]));
      parts.push(makePart(rafter, 0x5E3B1E, [rx, 3.72, -3.85], [-0.58, 0, 0]));
    }
    rafter.dispose();

    // Front gable triangle & Signature Bone-Shaped Signboard!
    const gableGeo = new THREE.ConeGeometry(3.45, 2.35, 4);
    parts.push(makePart(gableGeo, 0x8A5633, [3.0, 5.0, 0], [0, Math.PI / 4, 0], [0.18, 1.0, 1.38]));
    gableGeo.dispose();

    parts.push(makePart(box(0.2, 0.4, 1.48), 0xECD092, [3.35, 4.78, 0]));
    const knobGeo = new THREE.DodecahedronGeometry(0.21, 0);
    for (const sz of [-0.74, 0.74]) {
      for (const sy of [-0.19, 0.19]) {
        parts.push(makePart(knobGeo, 0xECD092, [3.35, 4.78 + sy, sz]));
      }
    }
    knobGeo.dispose();

    // Paneled Front Door + Brass Doorknob
    parts.push(makePart(box(0.22, 2.55, 1.62), 0x4F2F17, [3.0, 1.72, 0]));
    parts.push(makePart(box(0.26, 2.35, 1.38), 0x6D4223, [3.02, 1.68, 0]));
    parts.push(makePart(new THREE.OctahedronGeometry(0.09, 0), 0xE6B94D, [3.18, 1.55, 0.45]));

    // Framed Cross-Mullioned Windows (South & East porch!)
    const addWindow = (wx, wy, wz, rotY = 0) => {
      parts.push(makePart(box(1.32, 1.22, 0.2), 0x5A361C, [wx, wy, wz], [0, rotY, 0]));
      parts.push(makePart(box(1.06, 0.96, 0.24), 0xFFE394, [wx, wy, wz], [0, rotY, 0]));
      parts.push(makePart(box(1.1, 0.1, 0.28), 0x5A361C, [wx, wy, wz], [0, rotY, 0]));
      parts.push(makePart(box(0.1, 1.0, 0.28), 0x5A361C, [wx, wy, wz], [0, rotY, 0]));
      parts.push(makePart(box(1.48, 0.14, 0.34), 0x6F4626, [wx, wy - 0.62, wz], [0, rotY, 0]));
    };
    addWindow(-0.5, 2.25, 3.32, 0);
    addWindow(3.05, 2.35, 1.85, Math.PI / 2);

    // Porch Posts, Wrap-Around Railings, Balusters & Double Stairs
    for (const pz of [-2.95, 2.95]) {
      parts.push(makePart(box(0.3, 3.65, 0.3), 0x6F4626, [4.55, 2.15, pz]));
      // Side porch rails
      parts.push(makePart(box(1.6, 0.16, 0.16), 0x7E4E2B, [3.8, 1.25, pz]));
      for (const bx of [3.4, 3.85, 4.3]) {
        parts.push(makePart(box(0.12, 0.92, 0.12), 0x7E4E2B, [bx, 0.8, pz]));
      }
    }
    // Front porch rails flanking stairs
    for (const pz of [-2.05, 2.05]) {
      parts.push(makePart(box(0.16, 0.16, 1.75), 0x7E4E2B, [4.55, 1.25, pz]));
      for (const bz of [-0.5, 0, 0.5]) {
        parts.push(makePart(box(0.12, 0.92, 0.12), 0x7E4E2B, [4.55, 0.8, pz + bz]));
      }
    }
    // Double wooden steps
    parts.push(makePart(box(0.7, 0.24, 2.25), 0x8C5835, [5.15, 0.32, 0]));
    parts.push(makePart(box(0.7, 0.2, 2.35), 0x7C4D2B, [5.72, 0.12, 0]));

    // Porch Pennant Bunting + Curved Cord
    const flagColors = [0xD9574A, 0xE6A83A, 0x5B88A8, 0x62A85E, 0xF2CA74];
    const flagGeo = new THREE.ConeGeometry(0.22, 0.42, 3);
    for (let i = 0; i < 7; i++) {
      const t = (i / 6) * 2 - 1;
      const fy = 3.55 - Math.cos(t * 1.1) * 0.26;
      parts.push(makePart(flagGeo, flagColors[i % flagColors.length], [4.58, fy, t * 2.4], [Math.PI, 0, 0]));
    }
    flagGeo.dispose();

    // Lantern Housings on timber arms
    for (const pz of [-2.65, 2.65]) {
      parts.push(makePart(box(0.55, 0.12, 0.12), 0x4F2F17, [4.75, 3.45, pz]));
      parts.push(makePart(cyl(0.17, 0.14, 0.36, 6), 0x3F2510, [4.95, 3.22, pz]));
    }

    // Stepped Stone Chimney + Cap
    parts.push(makePart(box(1.2, 3.4, 1.2), 0x867F76, [-2.2, 5.9, -1.6]));
    parts.push(makePart(box(1.48, 0.28, 1.48), 0x726C64, [-2.2, 7.65, -1.6]));

    // Porch Dog Bowl & Signature Hollow Log resting beside Cabin wall!
    parts.push(makePart(cyl(0.36, 0.42, 0.18, 8), 0x5B88A8, [3.85, 0.56, 1.8]));
    parts.push(makePart(cyl(0.28, 0.28, 0.1, 8), 0x7C4F2B, [3.85, 0.66, 1.8]));
    parts.push(makePart(cyl(0.55, 0.62, 2.3, 8), 0x6E4728, [-2.2, 0.55, 4.15], [0, 0.2, Math.PI / 2]));
    parts.push(makePart(cyl(0.38, 0.38, 2.35, 8), 0x342010, [-2.2, 0.55, 4.15], [0, 0.2, Math.PI / 2]));

    // 1 single merged static mesh for the ENTIRE Hero Cabin!
    g.add(buildMergedMesh(parts, true, true));

    // Only 1 hero PointLight shared for cabin porch + 2 emissive lantern bulbs
    this._addLanternBulb(g, 4.95, 3.16, -2.65, false);
    this._addLanternBulb(g, 4.95, 3.16, 2.65, true, 2.2);

    // Rising Cozy Smoke Puffs (sightline landmark!)
    const puffMat = new THREE.MeshStandardMaterial({
      color: 0xFAF6EC,
      flatShading: true,
      transparent: true,
      opacity: 0.62,
      roughness: 1
    });
    const puffGeo = new THREE.DodecahedronGeometry(0.45, 0);
    for (let i = 0; i < 5; i++) {
      const puff = new THREE.Mesh(puffGeo, puffMat);
      puff.position.set(w.x - 2.2, 8.0 + i * 1.4, w.z - 1.6);
      this.scene.add(puff);
      this.smokePuffs.push({ mesh: puff, baseX: w.x - 2.2, baseZ: w.z - 1.6, phase: i / 5 });
    }

    this.scene.add(g);
    this.collisionGrid.addAABB(w.x - 4.4, w.z - 4.0, w.x + 5.0, w.z + 4.1, 'cabin');
  }

  /**
   * Signature Diorama Props from 01_sanctuary_diorama_reference.png merged into 1 single draw call:
   * - Tennis ball pile near cabin porch
   * - Scattered bone chew toys across the yard
   * - Wishing Well (stone ring + twin posts + mini peaked shingle roof + wooden bucket) NE of yard
   * - Wooden Garden Bench & Mailbox outside Adoption Gate
   * - Low Curved Stone Border Wall lining the East cobble path toward Willowbrook Village
   */
  _buildSanctuaryDioramaProps() {
    const parts = [];
    const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
    const cyl = (rt, rb, h, s = 8) => new THREE.CylinderGeometry(rt, rb, h, s);

    // 1. Tennis ball pile near cabin steps (map(-4.5, -45))
    const ballSpot = mapToWorld(-4.8, -45.5);
    const by = getTerrainHeight(ballSpot.x, ballSpot.z);
    const ballGeo = new THREE.IcosahedronGeometry(0.22, 1);
    const ballOffsets = [
      [0, 0.22, 0], [0.42, 0.22, 0.14], [-0.38, 0.22, 0.24], [0.12, 0.22, -0.4],
      [-0.36, 0.22, -0.28], [0.44, 0.22, -0.32], [0.06, 0.56, 0.04], [-0.2, 0.54, -0.05]
    ];
    for (const [ox, oy, oz] of ballOffsets) {
      parts.push(makePart(ballGeo, 0xBEEB45, [ballSpot.x + ox, by + oy, ballSpot.z + oz]));
    }
    ballGeo.dispose();

    // 2. Scattered Bone Chew Toys in Sanctuary Yard
    const boneSpots = [
      [-1, -48, 0.5],
      [6, -54, -0.4],
      [11, -46, 1.1],
      [-7, -54, 0.2]
    ];
    const bBar = box(0.65, 0.16, 0.18);
    const bEnd = new THREE.DodecahedronGeometry(0.14, 0);
    for (const [mx, mz, rot] of boneSpots) {
      const w = mapToWorld(mx, mz);
      const y = getTerrainHeight(w.x, w.z) + 0.1;
      parts.push(makePart(bBar, 0xE8D4AE, [w.x, y, w.z], [0, rot, 0]));
      const cx = Math.cos(rot) * 0.34;
      const cz = -Math.sin(rot) * 0.34;
      parts.push(makePart(bEnd, 0xE8D4AE, [w.x + cx, y, w.z + cz]));
      parts.push(makePart(bEnd, 0xE8D4AE, [w.x - cx, y, w.z - cz]));
    }
    bBar.dispose();
    bEnd.dispose();

    // 3. Cozy Wishing Well (map(17, -14)) right outside NE Sanctuary Fence!
    const ww = mapToWorld(17, -14);
    const wy = getTerrainHeight(ww.x, ww.z);
    parts.push(makePart(cyl(1.15, 1.28, 0.95, 8), 0x9C9486, [ww.x, wy + 0.48, ww.z]));
    parts.push(makePart(cyl(0.88, 0.88, 0.98, 8), 0x3A6E8C, [ww.x, wy + 0.48, ww.z]));
    parts.push(makePart(box(0.22, 2.2, 0.22), 0x6F4626, [ww.x - 0.95, wy + 1.8, ww.z]));
    parts.push(makePart(box(0.22, 2.2, 0.22), 0x6F4626, [ww.x + 0.95, wy + 1.8, ww.z]));
    parts.push(makePart(box(2.5, 0.18, 1.45), 0xA85F36, [ww.x, wy + 3.05, ww.z - 0.45], [-0.55, 0, 0]));
    parts.push(makePart(box(2.5, 0.18, 1.45), 0xB5693E, [ww.x, wy + 3.05, ww.z + 0.45], [0.55, 0, 0]));
    // Wooden bucket beside well
    parts.push(makePart(cyl(0.32, 0.26, 0.48, 7), 0x8C5835, [ww.x + 1.55, wy + 0.24, ww.z + 0.6]));
    this.collisionGrid.addCircle(ww.x, ww.z, 1.35, 'well');

    // 4. Wooden Garden Bench & Mailbox outside Adoption Gate
    const benchW = mapToWorld(14.5, -16);
    const benchY = getTerrainHeight(benchW.x, benchW.z);
    parts.push(makePart(box(2.4, 0.18, 0.82), 0x9E6840, [benchW.x, benchY + 0.58, benchW.z]));
    parts.push(makePart(box(2.4, 0.65, 0.16), 0x8C5835, [benchW.x, benchY + 1.0, benchW.z + 0.34], [-0.15, 0, 0]));
    parts.push(makePart(box(0.2, 0.58, 0.72), 0x5E3B1E, [benchW.x - 0.95, benchY + 0.29, benchW.z]));
    parts.push(makePart(box(0.2, 0.58, 0.72), 0x5E3B1E, [benchW.x + 0.95, benchY + 0.29, benchW.z]));
    this.collisionGrid.addAABB(benchW.x - 1.3, benchW.z - 0.55, benchW.x + 1.3, benchW.z + 0.55, 'bench');

    const mbW = mapToWorld(1.2, -16.5);
    const mbY = getTerrainHeight(mbW.x, mbW.z);
    parts.push(makePart(box(0.2, 1.15, 0.2), 0x6F4626, [mbW.x, mbY + 0.58, mbW.z]));
    parts.push(makePart(box(0.45, 0.42, 0.72), 0xB8523E, [mbW.x, mbY + 1.25, mbW.z]));
    parts.push(makePart(box(0.08, 0.35, 0.12), 0xE6A83A, [mbW.x + 0.26, mbY + 1.38, mbW.z + 0.1]));

    // 5. Low Stone Border Wall curving along the East Village Cobble Path!
    const wallPts = [
      [23.5, -27.2], [26.5, -26.0], [29.8, -24.2], [33.0, -22.2],
      [36.5, -19.8], [40.0, -17.4], [43.5, -14.8]
    ];
    for (let i = 0; i < wallPts.length - 1; i++) {
      const a = mapToWorld(wallPts[i][0], wallPts[i][1]);
      const b = mapToWorld(wallPts[i + 1][0], wallPts[i + 1][1]);
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const yaw = Math.atan2(-(b.z - a.z), b.x - a.x);
      const cx = (a.x + b.x) * 0.5;
      const cz = (a.z + b.z) * 0.5;
      const cy = getTerrainHeight(cx, cz);
      const segGeo = box(len + 0.12, 0.72, 0.65);
      const capGeo = box(len + 0.18, 0.16, 0.76);
      parts.push(makePart(segGeo, i % 2 === 0 ? 0xA8A194 : 0x9C9588, [cx, cy + 0.36, cz], [0, yaw, 0]));
      parts.push(makePart(capGeo, 0xC2BAAF, [cx, cy + 0.78, cz], [0, yaw, 0]));
      segGeo.dispose();
      capGeo.dispose();
    }

    this.scene.add(buildMergedMesh(parts, true, true));
  }

  _buildCraftBench() {
    const w = LANDMARKS.craftBench;
    const y = getTerrainHeight(w.x, w.z);
    const parts = [];
    const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);

    parts.push(makePart(box(2.6, 0.22, 1.3), 0xA66E44, [w.x, y + 1.0, w.z]));
    for (const lx of [-1.05, 1.05]) {
      for (const lz of [-0.45, 0.45]) {
        parts.push(makePart(box(0.2, 1.0, 0.2), 0x6F4626, [w.x + lx, y + 0.5, w.z + lz]));
      }
    }
    parts.push(
      makePart(new THREE.CylinderGeometry(0.22, 0.24, 0.45, 6), 0xE8C88A, [w.x - 0.6, y + 1.32, w.z])
    );
    parts.push(
      makePart(new THREE.DodecahedronGeometry(0.25, 0), 0x5F9A4A, [w.x + 0.55, y + 1.25, w.z + 0.1])
    );
    this.scene.add(buildMergedMesh(parts, true, true));
    this.collisionGrid.addAABB(w.x - 1.4, w.z - 0.8, w.x + 1.4, w.z + 0.8, 'craft_bench');
  }

  _buildWashTubStation() {
    const w = LANDMARKS.washTub;
    const g = new THREE.Group();
    g.position.set(w.x, getTerrainHeight(w.x, w.z), w.z);

    const parts = [];
    parts.push(makePart(new THREE.CylinderGeometry(1.58, 1.34, 1.15, 10), 0x8E5B36, [0, 0.58, 0]));
    parts.push(makePart(new THREE.TorusGeometry(1.48, 0.05, 5, 12), 0x5D6166, [0, 0.35, 0], [Math.PI / 2, 0, 0]));
    parts.push(makePart(new THREE.TorusGeometry(1.53, 0.05, 5, 12), 0x5D6166, [0, 0.88, 0], [Math.PI / 2, 0, 0]));
    // Yellow sponge + soap bar on rim
    parts.push(makePart(new THREE.BoxGeometry(0.42, 0.2, 0.3), 0xF5D25B, [1.5, 1.14, 0.4]));
    parts.push(makePart(new THREE.BoxGeometry(0.28, 0.12, 0.22), 0xF7C6D0, [-1.45, 1.14, 0.5]));
    g.add(buildMergedMesh(parts, true, true));

    const water = new THREE.Mesh(new THREE.CylinderGeometry(1.44, 1.44, 0.08, 10), WATER_MAT);
    water.position.y = 1.02;
    g.add(water);

    // Deluxe brass warm-water sprayer (merged into 1 mesh!)
    const spParts = [
      makePart(new THREE.CylinderGeometry(0.08, 0.1, 2.2, 6), 0xD4A23A, [-1.55, 1.1, -0.4]),
      makePart(new THREE.BoxGeometry(1.1, 0.1, 0.1), 0xD4A23A, [-1.05, 2.15, -0.4]),
      makePart(new THREE.ConeGeometry(0.24, 0.3, 6), 0xE8BE5A, [-0.55, 1.98, -0.4])
    ];
    const sprayer = buildMergedMesh(spParts, true, false);
    sprayer.visible = false;
    g.add(sprayer);

    this.washTubGroup = g;
    this.washTubSprayer = sprayer;
    this.scene.add(g);
    this.collisionGrid.addCircle(w.x, w.z, 1.65, 'wash_tub');
  }

  _buildMealPrepBench() {
    const w = LANDMARKS.mealBench;
    const g = new THREE.Group();
    g.position.set(w.x, getTerrainHeight(w.x, w.z), w.z);

    const parts = [];
    parts.push(makePart(new THREE.BoxGeometry(3.2, 0.22, 1.5), 0xA66E44, [0, 1.05, 0]));
    for (const lx of [-1.35, 1.35]) {
      for (const lz of [-0.55, 0.55]) {
        parts.push(makePart(new THREE.BoxGeometry(0.22, 1.05, 0.22), 0x6F4626, [lx, 0.52, lz]));
      }
    }
    parts.push(makePart(new THREE.ConeGeometry(0.28, 0.95, 6), 0xD4A23A, [0, 1.6, 0]));
    parts.push(makePart(new THREE.DodecahedronGeometry(0.55, 0), 0xDEC9A4, [2.05, 0.55, 0], [0, 0, 0], [0.9, 1.2, 0.85]));
    g.add(buildMergedMesh(parts, true, true));

    // Live tipping 3D brass balance beam (1 merged dynamic mesh!)
    const beamParts = [
      makePart(new THREE.BoxGeometry(1.75, 0.1, 0.12), 0xD4A23A, [0, 0, 0]),
      makePart(new THREE.CylinderGeometry(0.38, 0.26, 0.22, 8), 0x5B88A8, [-0.78, -0.25, 0]),
      makePart(new THREE.CylinderGeometry(0.24, 0.28, 0.3, 6), 0x8C5835, [0.78, -0.22, 0])
    ];
    const beamPivot = new THREE.Group();
    beamPivot.position.set(0, 2.02, 0);
    beamPivot.add(buildMergedMesh(beamParts, true, false));
    g.add(beamPivot);
    this.scaleBeam = beamPivot;

    this.scene.add(g);
    this.collisionGrid.addAABB(w.x - 1.75, w.z - 0.9, w.x + 2.4, w.z + 0.9, 'meal_bench');
  }

  _buildAdoptionGateAndDonationBox() {
    const w = LANDMARKS.adoptionGate;
    const g = new THREE.Group();
    g.position.set(w.x, getTerrainHeight(w.x, w.z), w.z);

    const parts = [];
    parts.push(makePart(new THREE.BoxGeometry(0.42, 3.6, 0.42), 0x6F4626, [-3.3, 1.8, 0]));
    parts.push(makePart(new THREE.BoxGeometry(0.42, 3.6, 0.42), 0x6F4626, [3.3, 1.8, 0]));
    parts.push(makePart(new THREE.BoxGeometry(7.4, 0.42, 0.48), 0x9E6840, [0, 3.55, 0]));
    parts.push(makePart(new THREE.BoxGeometry(2.7, 0.76, 0.2), 0xFAF6EC, [0, 3.55, 0.25]));
    // Charming swung-open wooden gate leaf on left post!
    parts.push(makePart(new THREE.BoxGeometry(2.1, 1.05, 0.14), 0x9E6840, [-2.75, 0.72, 1.05], [0, 0.95, 0]));
    // Gate Donation Box right beside gate
    const dw = LANDMARKS.donationBox;
    const dx = dw.x - w.x;
    const dz = dw.z - w.z;
    parts.push(makePart(new THREE.BoxGeometry(0.24, 1.2, 0.24), 0x6F4626, [dx, 0.6, dz]));
    parts.push(makePart(new THREE.BoxGeometry(0.76, 0.62, 0.56), 0xC45C46, [dx, 1.35, dz]));
    parts.push(makePart(new THREE.BoxGeometry(0.35, 0.08, 0.1), 0x3F2510, [dx, 1.68, dz]));

    g.add(buildMergedMesh(parts, true, true));

    // 1 shared PointLight on gate arch + 2 emissive bulbs
    this._addLanternBulb(g, -3.3, 3.1, 0.4, false);
    this._addLanternBulb(g, 3.3, 3.1, 0.4, true, 1.8);

    this.scene.add(g);
    this.collisionGrid.addCircle(w.x - 3.3, w.z, 0.45);
    this.collisionGrid.addCircle(w.x + 3.3, w.z, 0.45);
    this.collisionGrid.addCircle(dw.x, dw.z, 0.55);
  }

  _buildTrainingLawnSign() {
    const w = LANDMARKS.trainingLawn;
    const g = new THREE.Group();
    g.position.set(w.x, getTerrainHeight(w.x, w.z), w.z);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 3.05, 18),
      mat(0xE6D3A3, 0.95, 0, { side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    g.add(ring);

    const signParts = [
      makePart(new THREE.BoxGeometry(0.2, 1.5, 0.2), 0x6F4626, [3.4, 0.75, -1.2]),
      makePart(new THREE.BoxGeometry(1.15, 0.58, 0.14), 0xE0A84B, [3.4, 1.35, -1.2])
    ];
    g.add(buildMergedMesh(signParts, true, false));
    this.scene.add(g);
  }

  _buildVillageCottage(mx, mz, roofHex, awningHex, facingZ = 1, signType = 'bone') {
    const w = mapToWorld(mx, mz);
    const g = new THREE.Group();
    g.position.set(w.x, getTerrainHeight(w.x, w.z), w.z);

    const parts = [];
    const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);

    // Stone foundation plinth + cream plaster walls
    parts.push(makePart(box(8.5, 0.45, 6.7), 0x9C9588, [0, 0.22, 0]));
    parts.push(makePart(box(8.2, 4.1, 6.4), 0xF2E8D5, [0, 2.3, 0]));

    // Half-timber corner & horizontal beams
    for (const bx of [-4.05, 4.05]) {
      for (const bz of [-3.15, 3.15]) {
        parts.push(makePart(box(0.32, 4.3, 0.32), 0x4F3826, [bx, 2.25, bz]));
      }
    }
    parts.push(makePart(box(8.35, 0.24, 6.55), 0x4F3826, [0, 4.28, 0]));

    // Pitched cottage roof + small stone chimney
    parts.push(makePart(new THREE.ConeGeometry(6.35, 3.1, 4), roofHex, [0, 5.85, 0], [0, Math.PI / 4, 0], [1.14, 1.0, 0.9]));
    parts.push(makePart(box(0.95, 2.2, 0.95), 0x867F76, [-2.4, 6.2, -1.2]));

    const frontZ = facingZ * 3.25;
    // Paneled door
    parts.push(makePart(box(1.62, 2.5, 0.25), 0x4F3826, [0, 1.45, frontZ]));
    parts.push(makePart(box(1.36, 2.28, 0.28), 0x6F4626, [0, 1.42, frontZ]));

    // Alternating Striped Awning Slats!
    for (let i = 0; i < 7; i++) {
      const sx = -2.4 + i * 0.8;
      const col = i % 2 === 0 ? awningHex : 0xFAF6EC;
      parts.push(makePart(box(0.78, 0.2, 1.85), col, [sx, 3.05, frontZ + facingZ * 0.78], [facingZ * 0.28, 0, 0]));
    }

    // Framed Cross-Mullioned Windows + Flower Boxes with Blossoms!
    const blossomCols = [0xD9574A, 0xFFD95A, 0x79BCE6];
    for (const wx of [-2.45, 2.45]) {
      parts.push(makePart(box(1.42, 1.24, 0.22), 0x4F3826, [wx, 2.2, frontZ]));
      parts.push(makePart(box(1.18, 0.98, 0.26), 0xFFE394, [wx, 2.2, frontZ]));
      parts.push(makePart(box(1.2, 0.08, 0.28), 0x4F3826, [wx, 2.2, frontZ]));
      parts.push(makePart(box(0.08, 1.0, 0.28), 0x4F3826, [wx, 2.2, frontZ]));
      // Flower box
      parts.push(makePart(box(1.48, 0.34, 0.44), 0x7C4D2B, [wx, 1.46, frontZ + facingZ * 0.22]));
      for (let f = -1; f <= 1; f++) {
        parts.push(
          makePart(
            new THREE.DodecahedronGeometry(0.18, 0),
            blossomCols[(f + 1) % 3],
            [wx + f * 0.42, 1.72, frontZ + facingZ * 0.24]
          )
        );
      }
    }

    // Hanging Wrought-Iron Shop Sign with 3D Emblem (Bone / Hammer / Loaf)!
    const signX = 3.55;
    const signZ = frontZ + facingZ * 0.75;
    parts.push(makePart(box(0.14, 0.14, 1.25), 0x3A3532, [signX, 3.6, frontZ + facingZ * 0.55]));
    parts.push(makePart(box(1.15, 0.85, 0.16), 0xFAF6EC, [signX, 3.05, signZ]));
    if (signType === 'bone') {
      parts.push(makePart(box(0.75, 0.22, 0.24), 0xD49A4A, [signX, 3.05, signZ]));
    } else if (signType === 'hammer') {
      parts.push(makePart(box(0.16, 0.55, 0.24), 0x8C5835, [signX, 2.95, signZ]));
      parts.push(makePart(box(0.52, 0.22, 0.26), 0x6E7780, [signX, 3.22, signZ]));
    } else {
      parts.push(makePart(new THREE.DodecahedronGeometry(0.28, 0), 0xE0A84B, [signX, 3.05, signZ], [0, 0, 0], [1.4, 0.85, 0.7]));
    }

    g.add(buildMergedMesh(parts, true, true));
    this._addLanternBulb(g, 2.2, 2.8, frontZ + facingZ * 0.82, false);

    this.scene.add(g);
    this.collisionGrid.addAABB(w.x - 4.4, w.z - 3.6, w.x + 4.4, w.z + 3.6, 'village_building');
  }

  _buildWillowbrookVillage() {
    this._buildVillageCottage(52, 13, 0xC45C46, 0xE6A83A, 1, 'bone');
    this._buildVillageCottage(72, 13, 0x8C5835, 0x5B88A8, 1, 'hammer');
    this._buildVillageCottage(52, -20, 0xD49A4A, 0xD9574A, -1, 'loaf');

    // Bark Board & Craft Market Stall (1 merged mesh!)
    const bw = LANDMARKS.barkBoard;
    const bg = new THREE.Group();
    bg.position.set(bw.x, getTerrainHeight(bw.x, bw.z), bw.z);
    const bParts = [];
    const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);

    bParts.push(makePart(box(4.4, 1.1, 1.8), 0x9E6840, [0, 0.55, 0]));
    for (const px of [-2.0, 2.0]) {
      bParts.push(makePart(box(0.22, 3.0, 0.22), 0x5E3B1E, [px, 1.5, -0.7]));
    }
    for (let i = 0; i < 6; i++) {
      bParts.push(makePart(box(0.78, 0.2, 2.45), i % 2 === 0 ? 0x5B88A8 : 0xFAF6EC, [-2.0 + i * 0.8, 3.02, 0], [-0.18, 0, 0]));
    }
    // Crates & biscuit basket beside stall
    bParts.push(makePart(box(0.9, 0.8, 0.9), 0x8C5835, [-2.9, 0.4, 0.2]));
    bParts.push(makePart(box(2.6, 1.9, 0.2), 0x6F4626, [3.4, 1.6, 0]));
    for (let i = 0; i < 3; i++) {
      bParts.push(makePart(box(0.62, 0.72, 0.08), 0xFAF6EC, [2.65 + i * 0.75, 1.65 + (i % 2) * 0.14, -0.14]));
    }
    bg.add(buildMergedMesh(bParts, true, true));
    this._addLanternBulb(bg, 3.4, 2.75, -0.25, false);
    this.scene.add(bg);
    this.collisionGrid.addAABB(bw.x - 3.3, bw.z - 1.2, bw.x + 4.8, bw.z + 1.2, 'bark_board');

    // Central Willowbrook Stone Fountain (1 merged static mesh + water + 1 hero PointLight!)
    const fw = LANDMARKS.villageSquare;
    const fg = new THREE.Group();
    fg.position.set(fw.x, getTerrainHeight(fw.x, fw.z), fw.z);
    const fParts = [
      makePart(new THREE.CylinderGeometry(3.45, 3.75, 1.0, 8), 0xB8B0A0, [0, 0.5, 0]),
      makePart(new THREE.CylinderGeometry(0.55, 0.78, 3.0, 8), 0xB8B0A0, [0, 1.6, 0]),
      makePart(new THREE.CylinderGeometry(1.32, 0.5, 0.55, 8), 0xC6BEB0, [0, 3.0, 0])
    ];
    fg.add(buildMergedMesh(fParts, true, true));
    const water = new THREE.Mesh(new THREE.CylinderGeometry(2.98, 2.98, 0.12, 8), WATER_MAT);
    water.position.y = 0.92;
    fg.add(water);
    this._addLanternBulb(fg, 0, 3.7, 0, true, 2.4);
    this.scene.add(fg);
    this.collisionGrid.addCircle(fw.x, fw.z, 3.7, 'village_fountain');
  }

  _buildOldMillAndHayDock() {
    const mw = LANDMARKS.oldMill;
    const mg = new THREE.Group();
    mg.position.set(mw.x, getTerrainHeight(mw.x, mw.z), mw.z);

    const barnParts = [
      makePart(new THREE.BoxGeometry(8.5, 5.4, 6.8), 0x8C5835, [0, 2.7, 0]),
      makePart(new THREE.ConeGeometry(6.4, 3.6, 4), 0x69452C, [0, 7.1, 0], [0, Math.PI / 4, 0], [1.15, 1.0, 0.92])
    ];
    mg.add(buildMergedMesh(barnParts, true, true));

    // Rotating Waterwheel (1 merged animated mesh!)
    const wheelParts = [
      makePart(new THREE.TorusGeometry(2.3, 0.22, 6, 12), 0x5E3B1E, [0, 0, 0], [0, Math.PI / 2, 0])
    ];
    for (let i = 0; i < 4; i++) {
      wheelParts.push(makePart(new THREE.BoxGeometry(0.95, 0.22, 4.9), 0x7C4F2B, [0, 0, 0], [(i * Math.PI) / 4, 0, 0]));
    }
    const wheel = buildMergedMesh(wheelParts, true, false);
    wheel.position.set(4.65, 2.2, 0);
    mg.add(wheel);
    this.millWheel = wheel;

    this._addLanternBulb(mg, 4.4, 4.0, 2.6, false);
    this.scene.add(mg);
    this.collisionGrid.addAABB(mw.x - 4.6, mw.z - 3.8, mw.x + 5.2, mw.z + 3.8, 'old_mill');

    // Hay Bales & Creek Dock (1 merged mesh!)
    const hw = LANDMARKS.hayDock;
    const hy = getTerrainHeight(hw.x, hw.z);
    const hayParts = [];
    const baleGeo = new THREE.CylinderGeometry(0.75, 0.75, 1.3, 8);
    for (const [bx, by, bz] of [[0, 0.7, 0], [1.8, 0.7, 0.5], [0.8, 1.9, 0.2], [-1.5, 0.7, 1.2]]) {
      hayParts.push(makePart(baleGeo, 0xE0B85A, [hw.x + bx, hy + by, hw.z + bz], [0, 0, Math.PI / 2]));
    }
    baleGeo.dispose();
    this.scene.add(buildMergedMesh(hayParts, true, true));
    this.collisionGrid.addAABB(hw.x - 2.4, hw.z - 1.2, hw.x + 2.8, hw.z + 2.1, 'hay_bales');
  }

  _buildStrayCoverNodes() {
    // Merge ALL 12 stray hiding cover props into 1 single draw call!
    const parts = [];
    for (const node of this.gameData.worldNodes.straySpawnNodes) {
      const w = mapToWorld(node.x, node.z);
      const y = getTerrainHeight(w.x, w.z);

      if (node.coverType === 'hollow_log' || node.coverType === 'fallen_timber') {
        parts.push(makePart(new THREE.CylinderGeometry(0.78, 0.88, 3.6, 8), 0x6E4728, [w.x, y + 0.65, w.z - 0.9], [0, 0.35, Math.PI / 2]));
        parts.push(makePart(new THREE.DodecahedronGeometry(0.6, 0), 0x668E45, [w.x + 0.9, y + 1.15, w.z - 0.9]));
      } else if (node.coverType === 'hay_bales' || node.coverType === 'mill_crates') {
        const col = node.coverType === 'hay_bales' ? 0xDFB654 : 0x9A6A3E;
        parts.push(makePart(new THREE.BoxGeometry(1.5, 1.3, 1.5), col, [w.x - 0.6, y + 0.65, w.z - 0.9]));
        parts.push(makePart(new THREE.BoxGeometry(1.2, 1.05, 1.2), col, [w.x + 0.85, y + 0.52, w.z - 1.0]));
      } else if (node.coverType === 'boulder_alcove') {
        parts.push(makePart(new THREE.DodecahedronGeometry(1.4, 0), 0x88847C, [w.x - 0.8, y + 0.8, w.z - 1.0]));
        parts.push(makePart(new THREE.DodecahedronGeometry(1.1, 0), 0x7C7870, [w.x + 0.9, y + 0.65, w.z - 1.1]));
      } else {
        const bushCol = node.coverType === 'berry_bush' ? 0x5D8A43 : 0x4E7A42;
        parts.push(makePart(new THREE.DodecahedronGeometry(1.25, 0), bushCol, [w.x - 0.7, y + 0.85, w.z - 1.0]));
        parts.push(makePart(new THREE.DodecahedronGeometry(1.05, 0), 0x6D964B, [w.x + 0.85, y + 0.72, w.z - 0.95]));
      }
    }
    this.scene.add(buildMergedMesh(parts, true, true));
  }

  /**
   * Builds and places a Sanctuary Upgrade mesh from placedUpgrades (using map coordinates).
   * Peaked gabled colorful doghouses, slatted Agility Ramp, and Splash Fountain match 01_sanctuary_diorama_reference.png!
   */
  spawnPlacedUpgrade(record) {
    if (this.placedMeshes.has(record.id)) return;
    const w = mapToWorld(record.x, record.z);
    const y = getTerrainHeight(w.x, w.z);
    const g = new THREE.Group();
    g.position.set(w.x, y, w.z);
    g.rotation.y = record.rotY || 0;

    let colliderRadius = 1.6;
    const parts = [];

    if (record.type === 'wooden_kennel' || record.type === 'deluxe_kennel') {
      // Colorful Peaked Gabled A-Frame Doghouses matching 01_sanctuary_diorama_reference.png!
      const palette = [
        { wall: 0xC85143, roof: 0xA83D31, matCol: 0xE6A85C }, // Red
        { wall: 0x5B92B8, roof: 0x467698, matCol: 0xC9B99B }, // Blue
        { wall: 0xE8B948, roof: 0xC9962B, matCol: 0x6FA2C4 }, // Yellow
        { wall: 0x629E5A, roof: 0x4A7E44, matCol: 0xE0C89B }  // Green
      ];
      const theme = palette[this.placedMeshes.size % palette.length];
      const scale = record.type === 'deluxe_kennel' ? 1.16 : 1.0;

      // Walls + Gable peak
      parts.push(makePart(new THREE.BoxGeometry(2.25, 1.45, 2.2), theme.wall, [0, 0.72, 0]));
      parts.push(
        makePart(new THREE.ConeGeometry(1.62, 1.1, 4), theme.wall, [0, 1.98, 0], [0, Math.PI / 4, 0], [1.0, 1.0, 0.96])
      );
      // True Peaked A-Frame Roof Slabs + Ridge Trim
      parts.push(makePart(new THREE.BoxGeometry(1.85, 0.16, 2.65), theme.roof, [-0.68, 1.98, 0], [0, 0, 0.72]));
      parts.push(makePart(new THREE.BoxGeometry(1.85, 0.16, 2.65), theme.roof, [0.68, 1.98, 0], [0, 0, -0.72]));
      parts.push(makePart(new THREE.BoxGeometry(0.24, 0.2, 2.7), 0xFAF6EC, [0, 2.64, 0]));

      // Cream-white framed arched doorway
      parts.push(makePart(new THREE.BoxGeometry(1.12, 1.15, 0.12), 0xFAF6EC, [0, 0.58, -1.1]));
      parts.push(makePart(new THREE.BoxGeometry(0.86, 0.98, 0.16), 0x2B190C, [0, 0.5, -1.12]));

      // Beveled wooden porch mat + two-tone food bowl
      parts.push(makePart(new THREE.BoxGeometry(1.45, 0.12, 0.85), theme.matCol, [0, 0.06, -1.48]));
      parts.push(makePart(new THREE.CylinderGeometry(0.32, 0.36, 0.16, 8), 0x5B88A8, [0.92, 0.08, -1.45]));
      parts.push(makePart(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 8), 0x7C4F2B, [0.92, 0.16, -1.45]));

      if (record.type === 'deluxe_kennel') {
        parts.push(makePart(new THREE.BoxGeometry(1.15, 0.16, 0.72), 0xFAF6EC, [0, 0.14, -1.48]));
      }
      g.add(buildMergedMesh(parts, true, true));
      g.scale.setScalar(scale);
      colliderRadius = 1.45 * scale;
    } else if (record.type === 'agility_ramp') {
      // Upgraded Wooden Agility Ramp with tread cross-slats, curbs & supports!
      parts.push(makePart(new THREE.BoxGeometry(2.4, 0.18, 1.5), 0xA66E44, [0, 1.15, 0]));
      parts.push(makePart(new THREE.BoxGeometry(2.2, 0.16, 1.5), 0x9C653C, [-2.05, 0.6, 0], [0, 0, 0.54]));
      parts.push(makePart(new THREE.BoxGeometry(2.2, 0.16, 1.5), 0x9C653C, [2.05, 0.6, 0], [0, 0, -0.54]));
      // Support legs
      for (const lx of [-1.05, 1.05]) {
        for (const lz of [-0.6, 0.6]) {
          parts.push(makePart(new THREE.BoxGeometry(0.18, 1.15, 0.18), 0x6F4626, [lx, 0.58, lz]));
        }
      }
      // Cross-slat treads lifted cleanly above plank top face
      for (let i = 0; i < 4; i++) {
        const d = 1.35 + i * 0.48;
        const h = 1.16 - i * 0.28;
        parts.push(makePart(new THREE.BoxGeometry(0.12, 0.08, 1.42), 0x6F4626, [-d, h, 0], [0, 0, 0.54]));
        parts.push(makePart(new THREE.BoxGeometry(0.12, 0.08, 1.42), 0x6F4626, [d, h, 0], [0, 0, -0.54]));
      }
      g.add(buildMergedMesh(parts, true, true));
      colliderRadius = 0;
      this.agilityRampBounds = { x: w.x, z: w.z, radius: 3.1 };
    } else if (record.type === 'rainwater_fountain') {
      // Blue Octagonal Splash Pool / Fountain matching 01_sanctuary_diorama_reference.png!
      parts.push(makePart(new THREE.CylinderGeometry(1.85, 1.98, 0.68, 8), 0x5691BA, [0, 0.34, 0]));
      parts.push(makePart(new THREE.TorusGeometry(1.75, 0.14, 5, 8), 0x72ABD2, [0, 0.68, 0], [Math.PI / 2, 0, 0]));
      parts.push(makePart(new THREE.CylinderGeometry(0.22, 0.32, 1.15, 6), 0xB8B0A0, [0, 0.65, 0]));
      g.add(buildMergedMesh(parts, true, true));
      const water = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.62, 0.08, 8), WATER_MAT);
      water.position.y = 0.62;
      g.add(water);
      colliderRadius = 1.85;
    } else if (record.type === 'gravity_feeder') {
      parts.push(makePart(new THREE.BoxGeometry(1.5, 0.35, 1.2), 0x6F4626, [0, 0.18, 0]));
      parts.push(makePart(new THREE.CylinderGeometry(0.48, 0.55, 1.4, 8), 0xE8D9B5, [0, 1.0, 0.2]));
      parts.push(makePart(new THREE.ConeGeometry(0.45, 0.3, 7), 0x7C4F2B, [0, 0.42, -0.35]));
      g.add(buildMergedMesh(parts, true, true));
      colliderRadius = 1.0;
    } else if (record.type === 'string_lights') {
      parts.push(makePart(new THREE.CylinderGeometry(0.1, 0.12, 3.6, 6), 0x5E3B1E, [-2.5, 1.8, 0]));
      parts.push(makePart(new THREE.CylinderGeometry(0.1, 0.12, 3.6, 6), 0x5E3B1E, [2.5, 1.8, 0]));
      parts.push(makePart(new THREE.BoxGeometry(5.0, 0.05, 0.05), 0x3F2510, [0, 3.45, 0]));
      g.add(buildMergedMesh(parts, true, false));
      for (let i = 0; i < 5; i++) {
        const lx = -2.0 + i * 1.0;
        const sag = -0.32 * Math.sin((i / 4) * Math.PI);
        this._addLanternBulb(g, lx, 3.35 + sag, 0, i === 2, 2.0);
      }
      colliderRadius = 0.4;
    } else if (record.type === 'deluxe_wash_tub') {
      if (this.washTubSprayer) this.washTubSprayer.visible = true;
      colliderRadius = 0;
    }

    this.scene.add(g);
    this.placedMeshes.set(record.id, g);
    if (colliderRadius > 0) {
      const cid = this.collisionGrid.addCircle(w.x, w.z, colliderRadius, 'upgrade');
      this.placedColliders.set(record.id, cid);
    }
  }

  setScaleTilt(radians) {
    if (this.scaleBeam) {
      this.scaleBeam.rotation.z = radians;
    }
  }

  update(dt) {
    this._time += dt;
    if (this.millWheel) {
      this.millWheel.rotation.x += dt * 0.72;
    }
    for (const puff of this.smokePuffs) {
      puff.phase = (puff.phase + dt * 0.16) % 1;
      const p = puff.phase;
      puff.mesh.position.set(
        puff.baseX + Math.sin(p * 4 + this._time * 0.5) * 0.55,
        7.9 + p * 6.5,
        puff.baseZ - p * 1.1
      );
      puff.mesh.scale.setScalar(0.5 + p * 1.15);
    }
  }
}
