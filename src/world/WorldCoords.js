/**
 * Coordinate conversions & shared world geometry helpers.
 *
 * Blueprint / game_data.json uses:
 *   mapX: -90 (West)  -> +90 (East)
 *   mapZ: -90 (South) -> +90 (North)
 *
 * Three.js world space uses standard right-handed axes with isometric camera
 * looking North (-Z), East (+X), Up (+Y):
 *   worldX = mapX
 *   worldZ = -mapZ
 */

export const WORLD_HALF = 90;
export const WORLD_PLAY_BOUND = 85.5;

export function mapToWorld(mx, mz) {
  return { x: mx, z: -mz };
}

export function worldToMap(wx, wz) {
  return { x: wx, z: -wz };
}

export function creekXAtMapZ(mz) {
  return -50 + 10 * Math.sin(mz * 0.045) - 0.08 * mz;
}

export function creekXAtWorldZ(wz) {
  return creekXAtMapZ(-wz);
}

export const BRIDGE_MAP_Z_MIN = 1;
export const BRIDGE_MAP_Z_MAX = 9;
export const BRIDGE_MAP_Z_CENTER = 5;
export const BRIDGE_X = creekXAtMapZ(BRIDGE_MAP_Z_CENTER);
export const BRIDGE_HALF_LEN = 8.2;

export function isOnBridgeWorld(wx, wz) {
  const mz = -wz;
  return (
    mz >= BRIDGE_MAP_Z_MIN &&
    mz <= BRIDGE_MAP_Z_MAX &&
    Math.abs(wx - BRIDGE_X) <= BRIDGE_HALF_LEN
  );
}

/**
 * Authoritative terrain heightfield at Three.js world coordinates (wx, wz).
 */
export function getTerrainHeight(wx, wz) {
  const mz = -wz;

  // Bridge arched deck override
  if (isOnBridgeWorld(wx, wz)) {
    const t = Math.min(1, Math.abs(wx - BRIDGE_X) / BRIDGE_HALF_LEN);
    return 0.35 + 0.55 * Math.cos(t * Math.PI * 0.5);
  }

  let h = 0;

  // Creek bed depression
  const cx = creekXAtMapZ(mz);
  const distCreek = Math.abs(wx - cx);
  if (distCreek < 7.2) {
    const u = distCreek / 7.2;
    const smooth = 0.5 * (1 + Math.cos(u * Math.PI));
    h -= 1.45 * smooth;
  }

  // Northern scenic ridge rise (mapZ > 64)
  if (mz > 64) {
    const t = Math.min(1, (mz - 64) / 26);
    const smoothT = t * t * (3 - 2 * t);
    const ripple =
      0.55 +
      0.28 * Math.sin(wx * 0.085 + 0.7) +
      0.17 * Math.cos(wx * 0.16 - mz * 0.09);
    h += smoothT * 6.5 * ripple;
  }

  // Gentle perimeter berms along extreme edges (except village/creek)
  const edgeX = Math.max(0, Math.abs(wx) - 82) / 8;
  const edgeS = Math.max(0, -mz - 78) / 12;
  if (edgeX > 0) h += edgeX * edgeX * 1.4;
  if (edgeS > 0) h += edgeS * edgeS * 1.2;

  // Subtle organic undulation outside flat yards & village plaza
  const inSanctuary = wx >= -26 && wx <= 40 && mz >= -72 && mz <= -18;
  const inVillage = wx >= 40 && wx <= 85 && mz >= -32 && mz <= 26;
  if (!inSanctuary && !inVillage && distCreek >= 7.2) {
    h +=
      0.18 * Math.sin(wx * 0.06) * Math.cos(mz * 0.06) +
      0.08 * Math.sin((wx + mz) * 0.11);
  }

  return h;
}

export function getRegionName(wx, wz) {
  const mz = -wz;
  if (wx >= -26 && wx <= 40 && mz >= -72 && mz <= -18) {
    return 'Sanctuary Homestead';
  }
  if (wx >= 41 && wx <= 88 && mz >= -32 && mz <= 26) {
    return 'Willowbrook Village';
  }
  if (wx >= 42 && mz <= -36) {
    return 'Wildflower Gazebo';
  }
  if (wx >= -8 && wx <= 44 && mz >= 48) {
    return 'Whispering Pines Camp';
  }
  if (wx <= -36 && mz >= 44) {
    return 'Waterfall Grotto';
  }
  if (wx <= -28 && mz <= 46) {
    return 'Creekside & Old Mill';
  }
  if (mz >= 16) {
    return 'Whispering Woods';
  }
  return 'Sunlit Meadow';
}

export const LANDMARKS = {
  sanctuaryCenter: mapToWorld(-2, -45),
  adoptionGate: mapToWorld(6, -19),
  donationBox: mapToWorld(12, -19),
  cabin: mapToWorld(-12, -41),
  cabinDoor: mapToWorld(-6.5, -41),
  craftBench: mapToWorld(-12, -48),
  washTub: mapToWorld(-14, -60),
  mealBench: mapToWorld(-2, -60),
  trainingLawn: mapToWorld(4, -30),
  napBlanket: mapToWorld(10, -49),
  villageSquare: mapToWorld(62, -4),
  pawsShop: mapToWorld(52, 13),
  oakShop: mapToWorld(72, 13),
  bakery: mapToWorld(52, -20),
  barkBoard: mapToWorld(72, -20),
  oldMill: mapToWorld(-73, 18),
  hayDock: mapToWorld(-72, -29),
  wildflowerGazebo: mapToWorld(62, -60),
  campfireClearing: mapToWorld(16, 66),
  waterfallGrotto: mapToWorld(-62, 62),
  bridge: mapToWorld(BRIDGE_X, BRIDGE_MAP_Z_CENTER)
};

export function dist2D(ax, az, bx, bz) {
  return Math.hypot(ax - bx, az - bz);
}
