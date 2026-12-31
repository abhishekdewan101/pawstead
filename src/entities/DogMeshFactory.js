import * as THREE from 'three';
import { makePart, buildMergedMesh } from '../engine/GeoBatcher.js';
import { createContactShadowMesh } from '../engine/ProceduralTextures.js';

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
  sprite.scale.set(2.0, 0.9, 1);
  sprite.visible = false;
  sprite.renderOrder = 20;
  return { sprite, canvas, ctx, tex, lastText: '' };
}

/**
 * Sculpted Organic Low-Poly 6-Breed Dog Rig (Merged-Per-Pivot!)
 * Uses faceted Icosahedrons & tapered Cylinders instead of sharp cubes so dogs look
 * warm, plush, and handcrafted like the diorama reference & breed portraits.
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
  const torsoY = legLen + bH * 0.46;

  // Soft grounded AO contact shadow beneath paws
  const contactShadow = createContactShadowMesh(bW * 0.85, bLen * 0.78);
  rootGroup.add(contactShadow);

  // --- 1. SCULPTED ORGANIC TORSO (Tapered Ribcage + Rounded Chest + Haunches) ---
  const bodyParts = [];
  // Tapered main barrel torso
  bodyParts.push(
    makePart(
      new THREE.CylinderGeometry(bW * 0.52, bW * 0.46, bLen * 0.74, 7),
      primaryHex,
      [0, torsoY, 0],
      [Math.PI / 2, 0, 0],
      [1.0, 1.0, bH / bW]
    )
  );
  // Sculpted rounded chest & haunch spheres (detail 1 icosahedron for crisp facets!)
  bodyParts.push(
    makePart(
      new THREE.IcosahedronGeometry(bW * 0.54, 1),
      primaryHex,
      [0, torsoY + 0.02, bLen * 0.34],
      [0, 0, 0],
      [0.98, (bH / bW) * 0.96, 0.88]
    )
  );
  bodyParts.push(
    makePart(
      new THREE.IcosahedronGeometry(bW * 0.5, 1),
      primaryHex,
      [0, torsoY, -bLen * 0.34],
      [0, 0, 0],
      [0.96, (bH / bW) * 0.92, 0.86]
    )
  );

  // Breed-specific sculpted silhouettes & coat markings
  if (breedConfig.id === 'golden_mentor') {
    bodyParts.push(
      makePart(new THREE.IcosahedronGeometry(bW * 0.45, 1), 0xF7E3B0, [0, torsoY - 0.04, bLen * 0.46], [0, 0, 0], [0.92, 0.96, 0.75])
    );
  } else if (breedConfig.id === 'corgi') {
    // Plush white chest puff + iconic fluffy white heart rump!
    bodyParts.push(
      makePart(new THREE.IcosahedronGeometry(bW * 0.48, 1), secondaryHex, [0, torsoY - 0.04, bLen * 0.45], [0, 0, 0], [1.0, 0.94, 0.82])
    );
    bodyParts.push(makePart(new THREE.IcosahedronGeometry(bW * 0.34, 1), secondaryHex, [-0.12, torsoY, -bLen * 0.46]));
    bodyParts.push(makePart(new THREE.IcosahedronGeometry(bW * 0.34, 1), secondaryHex, [0.12, torsoY, -bLen * 0.46]));
  } else if (breedConfig.id === 'arctic_husky') {
    bodyParts.push(
      makePart(new THREE.IcosahedronGeometry(bW * 0.5, 1), secondaryHex, [0, torsoY + 0.04, bLen * 0.44], [0, 0, 0], [1.04, 0.92, 0.78])
    );
    bodyParts.push(
      makePart(new THREE.CylinderGeometry(bW * 0.44, bW * 0.4, bLen * 0.74, 7), secondaryHex, [0, torsoY - bH * 0.24, 0], [Math.PI / 2, 0, 0], [0.98, 1.0, 0.55])
    );
  } else if (breedConfig.id === 'spotted_mutt') {
    const spots = [
      [bW * 0.46, torsoY + 0.06, 0.16, 0.13],
      [-bW * 0.46, torsoY - 0.04, -0.18, 0.15],
      [0.12, torsoY + bH * 0.44, -0.12, 0.16],
      [-0.14, torsoY + bH * 0.44, 0.2, 0.13],
      [bW * 0.44, torsoY - 0.08, -0.24, 0.11],
      [-bW * 0.44, torsoY + 0.08, 0.24, 0.12]
    ];
    for (const [sx, sy, sz, sr] of spots) {
      const flatTop = sy > torsoY + bH * 0.36;
      bodyParts.push(
        makePart(
          new THREE.DodecahedronGeometry(sr, 0),
          secondaryHex,
          [sx, sy, sz],
          [0, 0, 0],
          flatTop ? [1, 0.28, 1] : [0.28, 1, 1]
        )
      );
    }
  } else if (breedConfig.id === 'scruffy_terrier') {
    bodyParts.push(
      makePart(new THREE.IcosahedronGeometry(bW * 0.32, 0), secondaryHex, [0, torsoY + bH * 0.38, 0.05], [0, 0, 0], [0.85, 0.55, 1.85])
    );
  } else if (breedConfig.id === 'senior_pug') {
    bodyParts.push(
      makePart(new THREE.IcosahedronGeometry(bW * 0.56, 1), primaryHex, [0, torsoY - 0.02, bLen * 0.12], [0, 0, 0], [1.06, 0.92, 1.05])
    );
  }

  // Sculpted Draped Crimson Mentor Bandana OR Villager Collar
  let gearBadge = null;
  if (breedConfig.accent === 'red_bandana' || options.isMentor) {
    bodyParts.push(
      makePart(new THREE.TorusGeometry(bW * 0.45, 0.095, 5, 10), 0xC73E3A, [0, torsoY + bH * 0.18, bLen * 0.44], [0.35, 0, 0])
    );
    bodyParts.push(
      makePart(new THREE.ConeGeometry(bW * 0.44, 0.46, 4), 0xC73E3A, [0, torsoY - 0.06, bLen * 0.58], [Math.PI, Math.PI / 4, 0], [1.0, 1.0, 0.45])
    );
    gearBadge = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      new THREE.MeshStandardMaterial({ color: 0xFFCF70, flatShading: true, roughness: 0.35, metalness: 0.55 })
    );
    gearBadge.position.set(0, torsoY - 0.02, bLen * 0.68);
    gearBadge.visible = false;
    bodyPivot.add(gearBadge);
  } else if (options.collarColor) {
    bodyParts.push(
      makePart(new THREE.TorusGeometry(bW * 0.44, 0.085, 5, 10), options.collarColor, [0, torsoY + bH * 0.18, bLen * 0.44], [0.35, 0, 0])
    );
    bodyParts.push(makePart(new THREE.OctahedronGeometry(0.085, 0), 0xFFCF70, [0, torsoY + 0.02, bLen * 0.58]));
  }

  const torsoMesh = buildMergedMesh(bodyParts, true, true);
  bodyPivot.add(torsoMesh);

  // Mud Overlays (1 merged mesh toggled by hygiene < 60%)
  const mudParts = [];
  const mudCoords = [
    [bW * 0.48, torsoY - 0.04, 0.18],
    [-bW * 0.48, torsoY + 0.04, -0.15],
    [0.06, torsoY + bH * 0.46, 0.02],
    [bW * 0.44, torsoY - 0.12, -0.26],
    [-bW * 0.44, torsoY - 0.08, 0.24]
  ];
  for (const [mx, my, mz] of mudCoords) {
    mudParts.push(makePart(new THREE.IcosahedronGeometry(0.14, 0), 0x5E3E22, [mx, my, mz]));
  }
  const mudOverlaysGroup = buildMergedMesh(mudParts, false, false);
  mudOverlaysGroup.visible = false;
  bodyPivot.add(mudOverlaysGroup);

  // --- 2. SCULPTED HEAD (Domed Cranium + Rounded Muzzle + Soft Cheeks + Catchlight Eyes) ---
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, torsoY + bH * 0.34, bLen * 0.45);
  bodyPivot.add(neckPivot);

  const headGroup = new THREE.Group();
  neckPivot.add(headGroup);

  const headR = bW * 0.54;
  const headParts = [];
  // Domed faceted cranium
  headParts.push(
    makePart(new THREE.IcosahedronGeometry(headR, 1), primaryHex, [0, headR * 0.72, headR * 0.22], [0, 0, 0], [1.0, 0.92, 1.04])
  );
  // Soft cheek puffs
  const cheekCol = breedConfig.id === 'arctic_husky' || breedConfig.id === 'corgi' ? secondaryHex : primaryHex;
  for (const sx of [-1, 1]) {
    headParts.push(
      makePart(new THREE.IcosahedronGeometry(headR * 0.46, 1), cheekCol, [sx * headR * 0.62, headR * 0.45, headR * 0.54], [0, 0, 0], [0.9, 0.78, 0.9])
    );
  }

  // Tapered rounded snout + cute pink smiling tongue accent on happy breeds!
  const snoutCol =
    breedConfig.id === 'senior_pug' || breedConfig.id === 'arctic_husky' || breedConfig.id === 'corgi'
      ? secondaryHex
      : primaryHex;
  const snoutLen = breedConfig.id === 'senior_pug' ? headR * 0.52 : headR * 0.92;
  headParts.push(
    makePart(
      new THREE.CylinderGeometry(headR * 0.36, headR * 0.5, snoutLen, 7),
      snoutCol,
      [0, headR * 0.45, headR * 0.92 + snoutLen * 0.25],
      [Math.PI / 2, 0, 0],
      [1.06, 1.0, 0.8]
    )
  );
  // Glossy dark rounded button nose
  headParts.push(
    makePart(
      new THREE.IcosahedronGeometry(headR * 0.24, 1),
      darkHex,
      [0, headR * 0.58, headR * 0.92 + snoutLen * 0.74],
      [0, 0, 0],
      [1.15, 0.85, 0.85]
    )
  );

  // Glossy Eyes with Bright White Specular Catchlights + Expressive Angled Eyebrows!
  for (const ex of [-1, 1]) {
    headParts.push(
      makePart(new THREE.IcosahedronGeometry(0.072, 1), darkHex, [ex * headR * 0.48, headR * 0.84, headR * 0.98])
    );
    headParts.push(
      makePart(new THREE.IcosahedronGeometry(0.025, 0), 0xFFFFFF, [ex * headR * 0.48 + 0.022, headR * 0.88, headR * 1.04])
    );
    const browCol =
      breedConfig.id === 'scruffy_terrier' || breedConfig.id === 'arctic_husky'
        ? secondaryHex
        : primaryHex;
    headParts.push(
      makePart(new THREE.BoxGeometry(0.15, 0.055, 0.07), browCol, [ex * headR * 0.48, headR * 1.02, headR * 0.96], [0, 0, ex * -0.2])
    );
  }

  // Breed facial hero accents
  if (breedConfig.id === 'scruffy_terrier') {
    headParts.push(
      makePart(new THREE.IcosahedronGeometry(headR * 0.52, 0), secondaryHex, [0, headR * 0.24, headR * 1.06], [0, 0, 0], [1.22, 0.65, 0.78])
    );
  } else if (breedConfig.id === 'senior_pug') {
    headParts.push(makePart(new THREE.BoxGeometry(headR * 0.95, 0.06, 0.07), secondaryHex, [0, headR * 0.95, headR * 1.02]));
    headParts.push(makePart(new THREE.IcosahedronGeometry(headR * 0.36, 0), 0xD4CABC, [0, headR * 0.2, headR * 1.06], [0, 0, 0], [1.1, 0.45, 0.6]));
  } else if (breedConfig.id === 'arctic_husky') {
    headParts.push(makePart(new THREE.IcosahedronGeometry(headR * 0.72, 1), secondaryHex, [0, headR * 0.56, headR * 0.64], [0, 0, 0], [1.15, 0.74, 0.52]));
  } else if (breedConfig.id === 'spotted_mutt') {
    headParts.push(makePart(new THREE.IcosahedronGeometry(0.12, 0), secondaryHex, [-headR * 0.48, headR * 0.84, headR * 0.92], [0, 0, 0], [1.15, 1.15, 0.35]));
  }

  headGroup.add(buildMergedMesh(headParts, true, true));

  // --- 3. SCULPTED EARS WITH INNER-EAR PINK FACETS ---
  const earPivotL = new THREE.Group();
  const earPivotR = new THREE.Group();
  earPivotL.position.set(-headR * 0.72, headR * 1.32, headR * 0.16);
  earPivotR.position.set(headR * 0.72, headR * 1.32, headR * 0.16);
  const earHex =
    breedConfig.pattern === 'spotted' || breedConfig.pattern === 'mask'
      ? secondaryHex
      : primaryHex;

  const makeEarMesh = (side) => {
    const ep = [];
    if (breedConfig.earStyle === 'pointed') {
      ep.push(makePart(new THREE.ConeGeometry(headR * 0.44, headR * 1.18, 5), earHex, [0, headR * 0.5, 0], [0, 0, side * -0.14], [1.0, 1.0, 0.65]));
      ep.push(makePart(new THREE.ConeGeometry(headR * 0.24, headR * 0.74, 4), 0xF2A8A8, [0, headR * 0.42, headR * 0.15], [0, 0, side * -0.14], [1.0, 1.0, 0.45]));
    } else if (breedConfig.earStyle === 'button') {
      ep.push(makePart(new THREE.IcosahedronGeometry(headR * 0.4, 1), earHex, [side * 0.04, -headR * 0.08, 0.04], [0, 0, side * 0.35], [0.6, 1.05, 0.78]));
    } else {
      // Soft plush floppy ears
      ep.push(makePart(new THREE.IcosahedronGeometry(headR * 0.46, 1), earHex, [side * 0.06, -headR * 0.36, 0], [0, 0, side * 0.18], [0.48, 1.25, 0.78]));
    }
    return buildMergedMesh(ep, true, false);
  };
  earPivotL.add(makeEarMesh(-1));
  earPivotR.add(makeEarMesh(1));
  headGroup.add(earPivotL, earPivotR);

  // --- 4. SCULPTED TAIL ---
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, torsoY + bH * 0.28, -bLen * 0.46);
  bodyPivot.add(tailPivot);

  const tailParts = [];
  if (breedConfig.tailStyle === 'stub') {
    tailParts.push(makePart(new THREE.IcosahedronGeometry(0.15, 1), secondaryHex, [0, 0.08, -0.1]));
  } else if (breedConfig.tailStyle === 'curled') {
    tailParts.push(makePart(new THREE.IcosahedronGeometry(0.16, 1), secondaryHex, [0, 0.14, -0.12]));
    tailParts.push(makePart(new THREE.IcosahedronGeometry(0.18, 1), secondaryHex, [0, 0.32, -0.07]));
    tailParts.push(makePart(new THREE.IcosahedronGeometry(0.14, 1), primaryHex, [0, 0.35, 0.09]));
  } else {
    tailParts.push(makePart(new THREE.CylinderGeometry(0.08, 0.11, 0.44, 6), primaryHex, [0, 0.16, -0.2], [1.0, 0, 0]));
    tailParts.push(makePart(new THREE.IcosahedronGeometry(0.14, 1), secondaryHex, [0, 0.32, -0.44], [0, 0, 0], [0.85, 0.85, 1.35]));
  }
  tailPivot.add(buildMergedMesh(tailParts, true, false));

  // --- 5. FOUR TAPERED LEGS WITH SOFT ROUNDED PAWS ---
  const legR = Math.max(0.08, bW * 0.15);
  const legHex = breedConfig.pattern === 'tuxedo' || breedConfig.pattern === 'saddle' ? secondaryHex : primaryHex;
  const pawHex =
    breedConfig.id === 'corgi' || breedConfig.id === 'arctic_husky' ? secondaryHex : primaryHex;

  const makeLeg = (lx, lz) => {
    const p = new THREE.Group();
    p.position.set(lx, legLen, lz);
    const lp = [
      makePart(new THREE.CylinderGeometry(legR * 1.12, legR * 0.86, legLen, 6), legHex, [0, -legLen * 0.5, 0]),
      makePart(new THREE.IcosahedronGeometry(legR * 1.24, 1), pawHex, [0, -legLen + 0.07, legR * 0.32], [0, 0, 0], [1.05, 0.65, 1.28])
    ];
    p.add(buildMergedMesh(lp, true, false));
    bodyPivot.add(p);
    return p;
  };

  const legX = bW * 0.32;
  const legZ = bLen * 0.32;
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

/**
 * Procedural 60 FPS joint animation solver.
 * Includes new `sniff_lead` (nose-to-ground active scent trot) and `look_back` (eager wait-for-player bounce)!
 */
export function updateDogRigAnimation(rig, dt, opts = {}) {
  const { speed = 0, pose = 'idle', mood = 0.7 } = opts;
  const damp = Math.min(1, dt * 11);

  const wagHz =
    pose === 'play_bow' || pose === 'look_back'
      ? 14
      : pose === 'sniff_lead'
        ? 10
        : pose === 'tense'
          ? 1.5
          : 2 + 9 * mood;
  rig.wagPhase += dt * wagHz * Math.PI * 2;
  const wagAmp = pose === 'tense' ? 0.08 : pose === 'nap' ? 0.04 : 0.45;
  rig.tailPivot.rotation.z = Math.sin(rig.wagPhase) * wagAmp;

  let targetBodyPitch = 0;
  let targetBodyRoll = 0;
  let targetBodyY = 0;
  let targetHeadPitch = 0;
  let targetHeadRoll = 0;
  let targetEarX = 0;
  let targetTailX = 0;
  let targetFL = 0;
  let targetFR = 0;
  let targetBL = 0;
  let targetBR = 0;

  if (pose === 'belly_rub') {
    // Rolls playfully onto back, paws tucked up in the air, hind leg thumping/kicking blissfully!
    const kickSpeed = 14 + mood * 14;
    rig.animPhase += dt * kickSpeed;
    targetBodyRoll = Math.PI * 0.94;
    targetBodyY = rig.breedConfig.legLength + rig.breedConfig.bodyScale[1] * 0.72;
    targetHeadPitch = -0.22;
    targetHeadRoll = Math.sin(rig.animPhase * 0.35) * 0.22;
    targetEarX = -0.35;
    targetFL = 0.65 + Math.sin(rig.animPhase * 0.5) * 0.22;
    targetFR = 0.55 - Math.sin(rig.animPhase * 0.5) * 0.22;
    targetBL = 0.35 + Math.sin(rig.animPhase) * 0.58; // iconic happy hind-leg thump!
    targetBR = 0.45 - Math.sin(rig.animPhase * 0.7) * 0.3;
  } else if (pose === 'happy_hop') {
    // Joyful vertical celebration hops + 15Hz tail wag!
    rig.animPhase += dt * 13.5;
    targetBodyY = Math.abs(Math.sin(rig.animPhase)) * 0.42;
    targetBodyPitch = -Math.sin(rig.animPhase) * 0.22;
    targetFL = -0.55;
    targetFR = -0.55;
    targetBL = 0.35;
    targetBR = 0.35;
    targetEarX = 0.38;
  } else if (pose === 'tug_pull') {
    // Braced low playful tug-of-war crouch pulling backward!
    rig.animPhase += dt * 18;
    targetBodyPitch = 0.28;
    targetBodyY = -0.14;
    targetHeadRoll = Math.sin(rig.animPhase) * 0.26;
    targetHeadPitch = -0.22;
    targetEarX = 0.4;
    targetFL = -0.55;
    targetFR = -0.55;
    targetBL = 0.42;
    targetBR = 0.42;
  } else if (pose === 'chew_toy') {
    // Sphinx lie-down happily bobbing head over chew bone!
    rig.animPhase += dt * 9.5;
    targetBodyY = -rig.breedConfig.legLength * 0.58;
    targetFL = -1.1;
    targetFR = -1.1;
    targetBL = 0.95;
    targetBR = 0.95;
    targetHeadPitch = 0.34 + Math.sin(rig.animPhase) * 0.16;
    targetHeadRoll = Math.sin(rig.animPhase * 0.5) * 0.15;
  } else if (pose === 'sniff_lead') {
    // Nose pitched down to grass while trotting eagerly along scent trail!
    rig.animPhase += dt * (9.5 + speed * 1.4);
    const swing = Math.sin(rig.animPhase) * 0.62;
    targetFL = swing;
    targetBR = swing;
    targetFR = -swing;
    targetBL = -swing;
    targetBodyPitch = 0.16;
    targetHeadPitch = 0.56;
    targetHeadRoll = Math.sin(rig.animPhase * 0.6) * 0.18;
    targetEarX = 0.36;
    targetBodyY = Math.abs(Math.sin(rig.animPhase)) * 0.1;
  } else if (pose === 'look_back') {
    // Stops, looks back eagerly at player with playful inviting hop!
    rig.animPhase += dt * 7.5;
    targetBodyY = Math.max(0, Math.sin(rig.animPhase)) * 0.12;
    targetHeadRoll = 0.28;
    targetEarX = 0.36;
    targetTailX = 0.25;
  } else if (pose === 'trot' || speed > 0.25) {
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
    // Low crouched point cueing the player to sneak!
    targetBodyY = -0.1;
    targetFL = -0.9;
    targetEarX = 0.42;
    targetHeadPitch = -0.06;
    targetTailX = 0.22;
  } else if (pose === 'sit') {
    targetBodyPitch = -0.34;
    targetBodyY = -0.12;
    targetBL = -0.8;
    targetBR = -0.8;
    targetHeadPitch = 0.2;
  } else if (pose === 'shake_paw') {
    // Sits neatly and waves front-right paw enthusiastically!
    rig.animPhase += dt * 10;
    targetBodyPitch = -0.32;
    targetBodyY = -0.1;
    targetBL = -0.82;
    targetBR = -0.82;
    targetFR = -1.15 + Math.sin(rig.animPhase) * 0.28;
    targetHeadPitch = 0.14;
    targetHeadRoll = 0.26;
    targetEarX = 0.36;
  } else if (pose === 'tense') {
    // Unmistakable visual nervous body language: low defensive crouch, pinned-back ears, tucked tail & fine shiver!
    rig.animPhase += dt * 26;
    targetBodyY = -0.24;
    targetBodyPitch = -0.14;
    targetEarX = -1.08;
    targetTailX = -1.18;
    targetHeadPitch = 0.24;
    targetHeadRoll = Math.sin(rig.animPhase) * 0.09;
  } else if (pose === 'curious') {
    // Unmistakable relaxed curious body language: soft head tilt, perked forward ears & gentle wag!
    targetHeadRoll = 0.44;
    targetEarX = 0.5;
    targetTailX = 0.3;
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
  rig.bodyPivot.rotation.z += (targetBodyRoll - rig.bodyPivot.rotation.z) * damp;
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
