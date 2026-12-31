import * as THREE from 'three';
import { makePart, buildMergedMesh } from '../engine/GeoBatcher.js';

function makeStatusSprite() {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 72;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const spriteMat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false
  });
  const sprite = new THREE.Sprite(spriteMat);
  sprite.scale.set(2.1, 0.95, 1);
  sprite.visible = false;
  sprite.renderOrder = 20;
  return { sprite, canvas, ctx, tex, lastText: '' };
}

/**
 * Upgraded Parameterized Low-Poly Dog Rig (Merged-Per-Pivot for tiny draw-call footprint!)
 * Features silhouette-first proportions, tapered chests, rounded paws, glossy catchlight eyes,
 * angled expressive eyebrows, inner-ear pink accents, and rich breed-specific hero details.
 */
export function createDogRig(breedConfig, options = {}) {
  const rootGroup = new THREE.Group();
  const bodyPivot = new THREE.Group();
  rootGroup.add(bodyPivot);

  const [bLen, bH, bW] = breedConfig.bodyScale;
  const legLen = breedConfig.legLength;
  const primaryHex = breedConfig.primaryColor;
  const secondaryHex = breedConfig.secondaryColor;
  const darkHex = 0x221912;
  const torsoY = legLen + bH * 0.48;

  // --- 1. MERGED TORSO + COAT PATTERN + COLLAR/BANDANA ---
  const bodyParts = [];
  bodyParts.push(makePart(new THREE.BoxGeometry(bW, bH, bLen), primaryHex, [0, torsoY, 0]));
  // Tapered cozy front chest puff & rounded rump
  bodyParts.push(
    makePart(new THREE.BoxGeometry(bW * 0.88, bH * 0.88, bLen * 0.24), primaryHex, [0, torsoY - bH * 0.04, bLen * 0.44])
  );
  bodyParts.push(
    makePart(new THREE.BoxGeometry(bW * 0.86, bH * 0.84, bLen * 0.22), primaryHex, [0, torsoY - bH * 0.04, -bLen * 0.44])
  );

  // Breed-specific torso silhouettes & coat markings
  if (breedConfig.id === 'golden_mentor') {
    // Feathered warm cream chest ruff
    bodyParts.push(makePart(new THREE.DodecahedronGeometry(bW * 0.42, 0), 0xF7E3B0, [0, torsoY - 0.04, bLen * 0.48]));
  } else if (breedConfig.id === 'corgi') {
    // Big fluffy white chest puff + iconic fluffy white heart rump!
    bodyParts.push(makePart(new THREE.DodecahedronGeometry(bW * 0.46, 0), secondaryHex, [0, torsoY - 0.04, bLen * 0.46]));
    bodyParts.push(makePart(new THREE.DodecahedronGeometry(bW * 0.36, 0), secondaryHex, [-0.12, torsoY, -bLen * 0.48]));
    bodyParts.push(makePart(new THREE.DodecahedronGeometry(bW * 0.36, 0), secondaryHex, [0.12, torsoY, -bLen * 0.48]));
  } else if (breedConfig.id === 'arctic_husky') {
    // Fluffy white neck ruff + dark saddle + white underbelly
    bodyParts.push(makePart(new THREE.DodecahedronGeometry(bW * 0.48, 0), secondaryHex, [0, torsoY + 0.04, bLen * 0.46]));
    bodyParts.push(makePart(new THREE.BoxGeometry(bW * 0.92, bH * 0.44, bLen * 0.92), secondaryHex, [0, torsoY - bH * 0.3, 0]));
  } else if (breedConfig.id === 'spotted_mutt') {
    // 8 crisp low-profile Dalmatian/Shepherd spots
    const spots = [
      [bW * 0.49, torsoY + 0.08, 0.16, 0.13],
      [-bW * 0.49, torsoY - 0.04, -0.18, 0.15],
      [0.12, torsoY + bH * 0.49, -0.12, 0.16],
      [-0.14, torsoY + bH * 0.49, 0.2, 0.13],
      [bW * 0.49, torsoY - 0.1, -0.24, 0.11],
      [-bW * 0.49, torsoY + 0.1, 0.24, 0.12],
      [0.04, torsoY + bH * 0.49, -0.34, 0.12],
      [bW * 0.49, torsoY + 0.12, -0.02, 0.1]
    ];
    for (const [sx, sy, sz, sr] of spots) {
      const flatTop = sy > torsoY + bH * 0.4;
      bodyParts.push(
        makePart(
          new THREE.DodecahedronGeometry(sr, 0),
          secondaryHex,
          [sx, sy, sz],
          [0, 0, 0],
          flatTop ? [1, 0.25, 1] : [0.25, 1, 1]
        )
      );
    }
  } else if (breedConfig.id === 'scruffy_terrier') {
    // Tousled scruffy back ridge
    bodyParts.push(makePart(new THREE.BoxGeometry(bW * 0.46, 0.12, bLen * 0.72), secondaryHex, [0, torsoY + bH * 0.5, 0]));
  } else if (breedConfig.id === 'senior_pug') {
    // Barrel chest puff
    bodyParts.push(makePart(new THREE.BoxGeometry(bW * 1.04, bH * 0.82, bLen * 0.52), primaryHex, [0, torsoY - 0.02, bLen * 0.18]));
  }

  // Sculpted Mentor Red Bandana OR Villager Collar
  let gearBadge = null;
  if (breedConfig.accent === 'red_bandana' || options.isMentor) {
    bodyParts.push(makePart(new THREE.BoxGeometry(bW * 1.08, 0.17, 0.2), 0xC73E3A, [0, torsoY + bH * 0.18, bLen * 0.47]));
    bodyParts.push(makePart(new THREE.ConeGeometry(bW * 0.44, 0.44, 3), 0xC73E3A, [0, torsoY - 0.06, bLen * 0.56], [Math.PI, 0, 0]));
    bodyParts.push(makePart(new THREE.DodecahedronGeometry(0.11, 0), 0x9E2B28, [0, torsoY + bH * 0.22, bLen * 0.36]));
    gearBadge = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.12, 0),
      new THREE.MeshStandardMaterial({ color: 0xFFCF70, flatShading: true, roughness: 0.35, metalness: 0.55 })
    );
    gearBadge.position.set(0, torsoY - 0.02, bLen * 0.65);
    gearBadge.visible = false;
    bodyPivot.add(gearBadge);
  } else if (options.collarColor) {
    bodyParts.push(makePart(new THREE.BoxGeometry(bW * 1.06, 0.16, 0.18), options.collarColor, [0, torsoY + bH * 0.16, bLen * 0.46]));
    bodyParts.push(makePart(new THREE.OctahedronGeometry(0.09, 0), 0xFFCF70, [0, torsoY + 0.02, bLen * 0.55]));
  }

  const torsoMesh = buildMergedMesh(bodyParts, true, true);
  bodyPivot.add(torsoMesh);

  // Mud Overlays (1 merged mesh toggled by hygiene < 60%)
  const mudParts = [];
  const mudCoords = [
    [bW * 0.49, torsoY - 0.05, 0.18],
    [-bW * 0.49, torsoY + 0.04, -0.15],
    [0.06, torsoY + bH * 0.49, 0.02],
    [bW * 0.45, torsoY - 0.12, -0.26],
    [-bW * 0.45, torsoY - 0.08, 0.24]
  ];
  for (const [mx, my, mz] of mudCoords) {
    mudParts.push(makePart(new THREE.IcosahedronGeometry(0.14, 0), 0x5E3E22, [mx, my, mz]));
  }
  const mudOverlaysGroup = buildMergedMesh(mudParts, false, false);
  mudOverlaysGroup.visible = false;
  bodyPivot.add(mudOverlaysGroup);

  // --- 2. MERGED HEAD (Cranium + Cheeks + Layered Snout + Catchlight Eyes + Eyebrows + Breed Face!) ---
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, torsoY + bH * 0.34, bLen * 0.44);
  bodyPivot.add(neckPivot);

  const headGroup = new THREE.Group();
  neckPivot.add(headGroup);

  const headSize = bW * 0.92;
  const headParts = [];
  headParts.push(makePart(new THREE.BoxGeometry(headSize, headSize * 0.88, headSize * 0.94), primaryHex, [0, headSize * 0.38, headSize * 0.18]));
  // Soft cheek puffs
  const cheekCol = breedConfig.id === 'arctic_husky' || breedConfig.id === 'corgi' ? secondaryHex : primaryHex;
  headParts.push(makePart(new THREE.BoxGeometry(headSize * 1.08, headSize * 0.38, headSize * 0.48), cheekCol, [0, headSize * 0.24, headSize * 0.36]));

  // Layered snout
  const snoutCol =
    breedConfig.id === 'senior_pug'
      ? secondaryHex
      : breedConfig.id === 'arctic_husky' || breedConfig.id === 'corgi'
        ? secondaryHex
        : primaryHex;
  const snoutLen = breedConfig.id === 'senior_pug' ? headSize * 0.32 : headSize * 0.56;
  headParts.push(
    makePart(new THREE.BoxGeometry(headSize * 0.58, headSize * 0.42, snoutLen), snoutCol, [0, headSize * 0.22, headSize * 0.62 + snoutLen * 0.32])
  );
  // Glossy dark nose
  headParts.push(
    makePart(new THREE.DodecahedronGeometry(headSize * 0.15, 0), darkHex, [0, headSize * 0.34, headSize * 0.62 + snoutLen * 0.84])
  );

  // Expressive Eyes with White Specular Catchlight Dots + Eyebrow Tufts!
  for (const ex of [-1, 1]) {
    headParts.push(makePart(new THREE.BoxGeometry(0.1, 0.11, 0.06), darkHex, [ex * headSize * 0.27, headSize * 0.48, headSize * 0.65]));
    headParts.push(makePart(new THREE.BoxGeometry(0.036, 0.036, 0.07), 0xFFFFFF, [ex * headSize * 0.27 + 0.02, headSize * 0.51, headSize * 0.66]));
    const browCol = breedConfig.id === 'scruffy_terrier' ? secondaryHex : breedConfig.id === 'arctic_husky' ? secondaryHex : primaryHex;
    headParts.push(
      makePart(new THREE.BoxGeometry(0.16, 0.06, 0.08), browCol, [ex * headSize * 0.27, headSize * 0.6, headSize * 0.64], [0, 0, ex * -0.18])
    );
  }

  // Breed facial hero accents
  if (breedConfig.id === 'scruffy_terrier') {
    // Scruffy bearded mustache wedge!
    headParts.push(makePart(new THREE.BoxGeometry(headSize * 0.66, headSize * 0.28, headSize * 0.42), secondaryHex, [0, headSize * 0.08, headSize * 0.72]));
  } else if (breedConfig.id === 'senior_pug') {
    // Wrinkled brow folds + frosted senior chin
    headParts.push(makePart(new THREE.BoxGeometry(headSize * 0.56, 0.07, 0.08), secondaryHex, [0, headSize * 0.54, headSize * 0.66]));
    headParts.push(makePart(new THREE.BoxGeometry(headSize * 0.46, 0.12, 0.22), 0xD2C8BA, [0, headSize * 0.05, headSize * 0.74]));
  } else if (breedConfig.id === 'arctic_husky') {
    // Crisp white facial mask band recessed slightly behind eyes to prevent z-fighting
    headParts.push(makePart(new THREE.BoxGeometry(headSize * 0.84, headSize * 0.44, 0.06), secondaryHex, [0, headSize * 0.36, headSize * 0.62]));
  } else if (breedConfig.id === 'spotted_mutt') {
    // Charming left eye patch!
    headParts.push(makePart(new THREE.BoxGeometry(0.22, 0.22, 0.06), secondaryHex, [-headSize * 0.27, headSize * 0.48, headSize * 0.64]));
  }

  headGroup.add(buildMergedMesh(headParts, true, true));

  // --- 3. EARS (With Inner-Ear Pink/Cream Inset Facets!) ---
  const earPivotL = new THREE.Group();
  const earPivotR = new THREE.Group();
  earPivotL.position.set(-headSize * 0.42, headSize * 0.78, headSize * 0.14);
  earPivotR.position.set(headSize * 0.42, headSize * 0.78, headSize * 0.14);
  const earHex =
    breedConfig.pattern === 'spotted' || breedConfig.pattern === 'mask'
      ? secondaryHex
      : primaryHex;

  const makeEarMesh = () => {
    const ep = [];
    if (breedConfig.earStyle === 'pointed') {
      ep.push(makePart(new THREE.ConeGeometry(headSize * 0.26, headSize * 0.72, 4), earHex, [0, headSize * 0.3, 0]));
      ep.push(makePart(new THREE.ConeGeometry(headSize * 0.14, headSize * 0.45, 3), 0xEFA8A8, [0, headSize * 0.24, headSize * 0.12]));
    } else if (breedConfig.earStyle === 'button') {
      ep.push(makePart(new THREE.BoxGeometry(headSize * 0.24, headSize * 0.38, headSize * 0.28), earHex, [0, -headSize * 0.04, 0], [0, 0, 0.25]));
    } else {
      ep.push(makePart(new THREE.BoxGeometry(headSize * 0.2, headSize * 0.58, headSize * 0.35), earHex, [0, -headSize * 0.2, 0]));
    }
    return buildMergedMesh(ep, true, false);
  };
  earPivotL.add(makeEarMesh());
  earPivotR.add(makeEarMesh());
  headGroup.add(earPivotL, earPivotR);

  // --- 4. TAIL ---
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, torsoY + bH * 0.32, -bLen * 0.48);
  bodyPivot.add(tailPivot);

  const tailParts = [];
  if (breedConfig.tailStyle === 'stub') {
    tailParts.push(makePart(new THREE.DodecahedronGeometry(0.15, 0), secondaryHex, [0, 0.08, -0.1]));
  } else if (breedConfig.tailStyle === 'curled') {
    // Fluffy 3-segment curled spitz/pug tail!
    tailParts.push(makePart(new THREE.DodecahedronGeometry(0.16, 0), secondaryHex, [0, 0.14, -0.12]));
    tailParts.push(makePart(new THREE.DodecahedronGeometry(0.18, 0), secondaryHex, [0, 0.32, -0.08]));
    tailParts.push(makePart(new THREE.DodecahedronGeometry(0.14, 0), primaryHex, [0, 0.34, 0.08]));
  } else {
    // Tapered feathered plume tail
    tailParts.push(makePart(new THREE.BoxGeometry(0.16, 0.18, 0.42), primaryHex, [0, 0.12, -0.2], [0.48, 0, 0]));
    tailParts.push(makePart(new THREE.ConeGeometry(0.13, 0.36, 5), secondaryHex, [0, 0.28, -0.44], [-1.1, 0, 0]));
  }
  tailPivot.add(buildMergedMesh(tailParts, true, false));

  // --- 5. FOUR ARTICULATED LEGS WITH ROUNDED PAW CAPS ---
  const legW = Math.max(0.14, bW * 0.26);
  const legHex = breedConfig.pattern === 'tuxedo' || breedConfig.pattern === 'saddle' ? secondaryHex : primaryHex;
  const pawHex =
    breedConfig.id === 'corgi' || breedConfig.id === 'arctic_husky' ? secondaryHex : primaryHex;

  const makeLeg = (lx, lz) => {
    const p = new THREE.Group();
    p.position.set(lx, legLen, lz);
    const lp = [
      makePart(new THREE.BoxGeometry(legW, legLen, legW), legHex, [0, -legLen * 0.5, 0]),
      makePart(new THREE.BoxGeometry(legW * 1.18, 0.12, legW * 1.38), pawHex, [0, -legLen + 0.06, legW * 0.16])
    ];
    p.add(buildMergedMesh(lp, true, false));
    bodyPivot.add(p);
    return p;
  };

  const legX = bW * 0.34;
  const legZ = bLen * 0.34;
  const legPivotFL = makeLeg(-legX, legZ);
  const legPivotFR = makeLeg(legX, legZ);
  const legPivotBL = makeLeg(-legX, -legZ);
  const legPivotBR = makeLeg(legX, -legZ);

  const status = makeStatusSprite();
  status.sprite.position.set(0, torsoY + bH + 0.95, 0);
  rootGroup.add(status.sprite);

  return {
    rootGroup,
    bodyPivot,
    torsoMesh,
    mudOverlaysGroup,
    neckPivot,
    headGroup,
    earPivotL,
    earPivotR,
    tailPivot,
    legPivotFL,
    legPivotFR,
    legPivotBL,
    legPivotBR,
    status,
    breedConfig,
    animPhase: Math.random() * Math.PI * 2,
    wagPhase: Math.random() * Math.PI * 2,
    setMuddy(isMuddy) {
      mudOverlaysGroup.visible = !!isMuddy;
    },
    setMentorGear(hasBandana, hasWhistle) {
      if (gearBadge) gearBadge.visible = !!(hasBandana || hasWhistle);
    },
    setStatusLabel(text, bgColor = 'rgba(250, 246, 236, 0.94)') {
      if (!text) {
        status.sprite.visible = false;
        status.lastText = '';
        return;
      }
      if (status.lastText === text) {
        status.sprite.visible = true;
        return;
      }
      status.lastText = text;
      const { ctx, canvas, tex } = status;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = bgColor;
      ctx.strokeStyle = '#5E3B1E';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(8, 10, canvas.width - 16, canvas.height - 20, 24);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#382414';
      ctx.font = 'bold 26px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 1);
      tex.needsUpdate = true;
      status.sprite.visible = true;
    }
  };
}

export function updateDogRigAnimation(rig, dt, opts = {}) {
  const { speed = 0, pose = 'idle', mood = 0.7 } = opts;
  const damp = Math.min(1, dt * 11);

  const wagHz = pose === 'play_bow' ? 14 : pose === 'tense' ? 1.5 : 2 + 9 * mood;
  rig.wagPhase += dt * wagHz * Math.PI * 2;
  const wagAmp = pose === 'tense' ? 0.08 : pose === 'nap' ? 0.04 : 0.42;
  rig.tailPivot.rotation.z = Math.sin(rig.wagPhase) * wagAmp;

  let targetBodyPitch = 0;
  let targetBodyY = 0;
  let targetHeadPitch = 0;
  let targetHeadRoll = 0;
  let targetEarX = 0;
  let targetTailX = 0;
  let targetFL = 0;
  let targetFR = 0;
  let targetBL = 0;
  let targetBR = 0;

  if (pose === 'trot' || speed > 0.25) {
    rig.animPhase += dt * (8.5 + speed * 1.35);
    const swing = Math.sin(rig.animPhase) * 0.65;
    targetFL = swing;
    targetBR = swing;
    targetFR = -swing;
    targetBL = -swing;
    targetBodyY = Math.abs(Math.sin(rig.animPhase)) * 0.13;
  } else if (pose === 'play_bow') {
    targetBodyPitch = 0.42;
    targetBodyY = -0.14;
    targetFL = -0.75;
    targetFR = -0.75;
    targetBL = 0.15;
    targetBR = 0.15;
    targetHeadPitch = -0.35;
    targetEarX = 0.3;
  } else if (pose === 'point_whimper') {
    targetFL = -0.9;
    targetEarX = 0.42;
    targetHeadPitch = -0.08;
    targetTailX = 0.2;
  } else if (pose === 'sit') {
    targetBodyPitch = -0.34;
    targetBodyY = -0.12;
    targetBL = -0.8;
    targetBR = -0.8;
    targetHeadPitch = 0.2;
  } else if (pose === 'tense') {
    targetBodyY = -0.18;
    targetEarX = -0.82;
    targetTailX = -0.95;
    targetHeadPitch = 0.18;
  } else if (pose === 'curious') {
    targetHeadRoll = 0.38;
    targetEarX = 0.35;
    targetTailX = 0.15;
  } else if (pose === 'nap') {
    targetBodyY = -rig.breedConfig.legLength * 0.72;
    targetFL = -1.2;
    targetFR = -1.2;
    targetBL = 1.1;
    targetBR = 1.1;
    targetHeadPitch = 0.32;
  } else if (pose === 'squirm') {
    rig.animPhase += dt * 28;
    targetHeadRoll = Math.sin(rig.animPhase) * 0.45;
    targetBodyY = Math.abs(Math.sin(rig.animPhase)) * 0.1;
    targetEarX = -0.6;
  } else if (pose === 'shake_telegraph') {
    rig.animPhase += dt * 36;
    targetBodyPitch = 0.15;
    targetEarX = Math.sin(rig.animPhase) * 0.55;
    targetHeadRoll = Math.sin(rig.animPhase * 0.8) * 0.28;
  } else if (pose === 'spin') {
    rig.bodyPivot.rotation.y += dt * 7.5;
    targetBodyY = 0.15;
  }

  if (pose !== 'spin') {
    rig.bodyPivot.rotation.y *= 1 - damp;
  }

  rig.bodyPivot.rotation.x += (targetBodyPitch - rig.bodyPivot.rotation.x) * damp;
  rig.bodyPivot.position.y += (targetBodyY - rig.bodyPivot.position.y) * damp;
  rig.headGroup.rotation.x += (targetHeadPitch - rig.headGroup.rotation.x) * damp;
  rig.headGroup.rotation.z += (targetHeadRoll - rig.headGroup.rotation.z) * damp;
  rig.earPivotL.rotation.x += (targetEarX - rig.earPivotL.rotation.x) * damp;
  rig.earPivotR.rotation.x += (targetEarX - rig.earPivotR.rotation.x) * damp;
  rig.tailPivot.rotation.x += (targetTailX - rig.tailPivot.rotation.x) * damp;
  rig.legPivotFL.rotation.x += (targetFL - rig.legPivotFL.rotation.x) * damp;
  rig.legPivotFR.rotation.x += (targetFR - rig.legPivotFR.rotation.x) * damp;
  rig.legPivotBL.rotation.x += (targetBL - rig.legPivotBL.rotation.x) * damp;
  rig.legPivotBR.rotation.x += (targetBR - rig.legPivotBR.rotation.x) * damp;
}
