import {
  WORLD_PLAY_BOUND,
  creekXAtWorldZ,
  isOnBridgeWorld
} from '../world/WorldCoords.js';

/**
 * Lightweight 2D spatial hash (cellSize = 4u) for smooth circle-vs-AABB and
 * circle-vs-circle sliding collision across the 180x180 world.
 */
export class CollisionGrid {
  constructor(cellSize = 4) {
    this.cellSize = cellSize;
    this.cells = new Map();
    this.dynamicIds = new Map();
    this._nextId = 1;
  }

  _key(cx, cz) {
    return `${cx},${cz}`;
  }

  addAABB(minX, minZ, maxX, maxZ, tag = 'static') {
    const id = this._nextId++;
    const shape = { id, type: 'aabb', minX, minZ, maxX, maxZ, tag };
    const cx0 = Math.floor(minX / this.cellSize);
    const cx1 = Math.floor(maxX / this.cellSize);
    const cz0 = Math.floor(minZ / this.cellSize);
    const cz1 = Math.floor(maxZ / this.cellSize);
    const keys = [];
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const k = this._key(cx, cz);
        if (!this.cells.has(k)) this.cells.set(k, []);
        this.cells.get(k).push(shape);
        keys.push(k);
      }
    }
    this.dynamicIds.set(id, { shape, keys });
    return id;
  }

  addCircle(x, z, r, tag = 'static') {
    const id = this._nextId++;
    const shape = { id, type: 'circle', x, z, r, tag };
    const cx0 = Math.floor((x - r) / this.cellSize);
    const cx1 = Math.floor((x + r) / this.cellSize);
    const cz0 = Math.floor((z - r) / this.cellSize);
    const cz1 = Math.floor((z + r) / this.cellSize);
    const keys = [];
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const k = this._key(cx, cz);
        if (!this.cells.has(k)) this.cells.set(k, []);
        this.cells.get(k).push(shape);
        keys.push(k);
      }
    }
    this.dynamicIds.set(id, { shape, keys });
    return id;
  }

  removeById(id) {
    const entry = this.dynamicIds.get(id);
    if (!entry) return;
    for (const k of entry.keys) {
      const arr = this.cells.get(k);
      if (!arr) continue;
      const idx = arr.indexOf(entry.shape);
      if (idx >= 0) arr.splice(idx, 1);
    }
    this.dynamicIds.delete(id);
  }

  /**
   * Resolves a circle at (x, z) with radius `r`, returning pushed-out { x, z }.
   */
  resolveCircle(x, z, r = 0.65) {
    let rx = Math.max(-WORLD_PLAY_BOUND, Math.min(WORLD_PLAY_BOUND, x));
    let rz = Math.max(-WORLD_PLAY_BOUND, Math.min(WORLD_PLAY_BOUND, z));

    // Keep characters out of deep creek channel unless crossing the wooden bridge
    if (!isOnBridgeWorld(rx, rz)) {
      const cx = creekXAtWorldZ(rz);
      const creekHalfWidth = 4.6;
      const dx = rx - cx;
      if (Math.abs(dx) < creekHalfWidth + r) {
        rx = cx + (dx >= 0 ? creekHalfWidth + r : -(creekHalfWidth + r));
      }
    }

    // Two solver passes prevent corner jitter
    const visited = new Set();
    for (let pass = 0; pass < 2; pass++) {
      visited.clear();
      const cx0 = Math.floor((rx - r - 0.5) / this.cellSize);
      const cx1 = Math.floor((rx + r + 0.5) / this.cellSize);
      const cz0 = Math.floor((rz - r - 0.5) / this.cellSize);
      const cz1 = Math.floor((rz + r + 0.5) / this.cellSize);

      for (let cx = cx0; cx <= cx1; cx++) {
        for (let cz = cz0; cz <= cz1; cz++) {
          const list = this.cells.get(this._key(cx, cz));
          if (!list) continue;
          for (let i = 0; i < list.length; i++) {
            const s = list[i];
            if (visited.has(s.id)) continue;
            visited.add(s.id);

            if (s.type === 'aabb') {
              const closestX = Math.max(s.minX, Math.min(rx, s.maxX));
              const closestZ = Math.max(s.minZ, Math.min(rz, s.maxZ));
              const dx = rx - closestX;
              const dz = rz - closestZ;
              const distSq = dx * dx + dz * dz;
              if (distSq < r * r) {
                if (distSq > 1e-6) {
                  const d = Math.sqrt(distSq);
                  const push = r - d;
                  rx += (dx / d) * push;
                  rz += (dz / d) * push;
                } else {
                  // Center inside AABB — push toward nearest edge
                  const leftPen = Math.abs(rx - s.minX);
                  const rightPen = Math.abs(s.maxX - rx);
                  const topPen = Math.abs(rz - s.minZ);
                  const botPen = Math.abs(s.maxZ - rz);
                  const m = Math.min(leftPen, rightPen, topPen, botPen);
                  if (m === leftPen) rx = s.minX - r;
                  else if (m === rightPen) rx = s.maxX + r;
                  else if (m === topPen) rz = s.minZ - r;
                  else rz = s.maxZ + r;
                }
              }
            } else if (s.type === 'circle') {
              const dx = rx - s.x;
              const dz = rz - s.z;
              const minD = r + s.r;
              const distSq = dx * dx + dz * dz;
              if (distSq < minD * minD) {
                const d = Math.sqrt(distSq) || 0.001;
                const push = minD - d;
                rx += (dx / d) * push;
                rz += (dz / d) * push;
              }
            }
          }
        }
      }
    }

    rx = Math.max(-WORLD_PLAY_BOUND, Math.min(WORLD_PLAY_BOUND, rx));
    rz = Math.max(-WORLD_PLAY_BOUND, Math.min(WORLD_PLAY_BOUND, rz));
    return { x: rx, z: rz };
  }
}
