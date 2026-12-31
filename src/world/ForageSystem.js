import * as THREE from 'three';
import { getTerrainHeight, mapToWorld, dist2D } from './WorldCoords.js';
import { makePart, buildMergedMesh } from '../engine/GeoBatcher.js';

const FORAGE_META = {
  berries: { label: 'Wild Berries', icon: '🫐', key: 'berries' },
  herbs: { label: 'Soothing Herbs', icon: '🌿', key: 'herbs' },
  chamomile: { label: 'Wild Chamomile', icon: '🌼', key: 'chamomile' },
  pinecones: { label: 'Forest Pinecone', icon: '🍄', key: 'pinecones' },
  timber: { label: 'Fallen Timber', icon: '🪵', key: 'timber' }
};

const SPARKLE_GEO = new THREE.OctahedronGeometry(0.12, 0);
const SPARKLE_MAT = new THREE.MeshBasicMaterial({ color: 0xFFE68F });

/**
 * Daily respawning Wild Berries, Soothing Herbs, Wild Chamomile, Forest Pinecones,
 * and Fallen Timber across all forageClusters in data/game_data.json.
 */
export class ForageSystem {
  constructor(scene, gameData) {
    this.scene = scene;
    this.gameData = gameData;
    this.items = [];
    this._time = 0;
  }

  respawnDaily(isSunshower = false) {
    for (const item of this.items) {
      this.scene.remove(item.group);
    }
    this.items = [];

    let idx = 0;
    for (const cluster of this.gameData.worldNodes.forageClusters) {
      const bonus = isSunshower && (cluster.type === 'herbs' || cluster.type === 'chamomile') ? 1 : 0;
      const count = cluster.count + bonus;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + idx * 0.4;
        const rad = 1.8 + (i % 2) * 1.4;
        const mx = cluster.x + Math.cos(angle) * rad;
        const mz = cluster.z + Math.sin(angle) * rad;
        const w = mapToWorld(mx, mz);
        const y = getTerrainHeight(w.x, w.z);
        this._spawnPickup(cluster.type, w.x, y, w.z, `forage_${idx++}`);
      }
    }
  }

  _spawnPickup(type, wx, wy, wz, id) {
    const g = new THREE.Group();
    g.position.set(wx, wy, wz);

    const parts = [];
    parts.push(makePart(new THREE.CylinderGeometry(0.55, 0.62, 0.08, 7), 0x628A44, [0, 0.03, 0]));

    if (type === 'berries') {
      parts.push(makePart(new THREE.DodecahedronGeometry(0.45, 0), 0x4E8349, [0, 0.36, 0]));
      for (const [bx, by, bz] of [[0.26, 0.52, 0.2], [-0.24, 0.48, 0.24], [0.05, 0.65, -0.18]]) {
        parts.push(makePart(new THREE.OctahedronGeometry(0.14, 0), 0xB84266, [bx, by, bz]));
      }
    } else if (type === 'herbs') {
      for (let i = 0; i < 4; i++) {
        parts.push(
          makePart(
            new THREE.ConeGeometry(0.18, 0.65, 4),
            0x52B788,
            [Math.cos(i * 1.57) * 0.16, 0.32, Math.sin(i * 1.57) * 0.16],
            [Math.sin(i * 1.57) * 0.32, 0, Math.cos(i * 1.57) * 0.32]
          )
        );
      }
      parts.push(makePart(new THREE.OctahedronGeometry(0.14, 0), 0xFAF6EC, [0, 0.62, 0]));
    } else if (type === 'chamomile') {
      // Cozy daisy-like golden-centered chamomile blossoms!
      for (const [cx, cz, ch] of [[-0.2, 0.12, 0.52], [0.18, -0.1, 0.62], [0.0, 0.22, 0.46]]) {
        parts.push(makePart(new THREE.CylinderGeometry(0.03, 0.04, ch, 5), 0x5B8F45, [cx, ch * 0.5, cz]));
        parts.push(makePart(new THREE.CylinderGeometry(0.22, 0.18, 0.08, 6), 0xFFFDF5, [cx, ch, cz]));
        parts.push(makePart(new THREE.DodecahedronGeometry(0.11, 0), 0xF4C430, [cx, ch + 0.06, cz]));
      }
    } else if (type === 'pinecones') {
      // Forest Pinecone / Truffle cluster
      parts.push(makePart(new THREE.DodecahedronGeometry(0.28, 0), 0x7A4928, [-0.14, 0.28, 0.06], [0, 0, 0], [0.9, 1.25, 0.9]));
      parts.push(makePart(new THREE.DodecahedronGeometry(0.22, 0), 0x945D37, [0.22, 0.22, -0.08], [0, 0, 0], [0.9, 1.15, 0.9]));
    } else {
      parts.push(makePart(new THREE.CylinderGeometry(0.2, 0.24, 1.35, 6), 0x8C5835, [0, 0.22, 0], [0, 0.5, Math.PI / 2]));
    }

    g.add(buildMergedMesh(parts, true, false));

    const sparkle = new THREE.Mesh(SPARKLE_GEO, SPARKLE_MAT);
    sparkle.position.y = 1.1;
    g.add(sparkle);

    this.scene.add(g);
    this.items.push({
      id,
      type,
      meta: FORAGE_META[type],
      worldPos: new THREE.Vector3(wx, wy, wz),
      group: g,
      sparkle,
      collected: false
    });
  }

  getClosestPickup(playerPos, maxDist = 3.2) {
    let best = null;
    let bestD = maxDist;
    for (const item of this.items) {
      if (item.collected) continue;
      const d = dist2D(playerPos.x, playerPos.z, item.worldPos.x, item.worldPos.z);
      if (d < bestD) {
        bestD = d;
        best = item;
      }
    }
    return best;
  }

  /**
   * Finds nearest uncollected Forest Pinecone/Truffle so Milo can actively sniff & lead you to it!
   */
  getNearestTreasure(playerPos, maxDist = 18) {
    let best = null;
    let bestD = maxDist;
    for (const item of this.items) {
      if (item.collected || item.type !== 'pinecones') continue;
      const d = dist2D(playerPos.x, playerPos.z, item.worldPos.x, item.worldPos.z);
      if (d < bestD) {
        bestD = d;
        best = item;
      }
    }
    return best;
  }

  collect(item) {
    if (!item || item.collected) return false;
    item.collected = true;
    item.group.visible = false;
    return true;
  }

  update(dt) {
    this._time += dt;
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (it.collected) continue;
      it.sparkle.position.y = 1.08 + Math.sin(this._time * 3.2 + i) * 0.14;
      it.sparkle.rotation.y += dt * 2.4;
    }
  }
}
