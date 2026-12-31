import * as THREE from 'three';
import { LANDMARKS, getTerrainHeight } from '../world/WorldCoords.js';

const TRICK_CATALOG = {
  sit_stay: {
    id: 'sit_stay',
    icon: '🪑',
    label: 'Sit & Stay',
    pose: 'sit',
    ask: (dog) => `"Can ${dog} show me a proud Sit & Stay?!"`,
    praise: 'Aww! Best sit in Willowbrook! 💖'
  },
  gentle_paws: {
    id: 'gentle_paws',
    icon: '🐾',
    label: 'Shake Paw',
    pose: 'shake_paw',
    ask: (dog) => `"Ooh, can ${dog} give me a gentle Shake Paw?"`,
    praise: 'What polite little paws!! 🐾✨'
  },
  calm_greeter: {
    id: 'calm_greeter',
    icon: '🐾',
    label: 'Polite Paw Hello',
    pose: 'shake_paw',
    ask: (dog) => `"Hello sweetheart! Can ${dog} say hi with a paw?"`,
    praise: 'So gentle and sweet!! 💛'
  },
  good_recall: {
    id: 'good_recall',
    icon: '🌀',
    label: 'Happy Spin',
    pose: 'spin',
    ask: (dog) => `"Let’s see ${dog} do a joyful Happy Spin!"`,
    praise: 'WHOA! Look at that twirl!! 🌟'
  },
  playful_bow: {
    id: 'playful_bow',
    icon: '🎀',
    label: 'Play Bow',
    pose: 'play_bow',
    ask: (dog) => `"Can ${dog} show me a cheeky Play Bow?"`,
    praise: 'Oh my heart, what a goofball!! 💕'
  },
  happy_hop: {
    id: 'happy_hop',
    icon: '⭐',
    label: 'Joyful Leap',
    pose: 'happy_hop',
    ask: (dog) => `"Can ${dog} show me a big happy hop?!"`,
    praise: 'Pure sunshine on four paws!! ☀️'
  }
};

const CONFETTI_COLORS = [
  '#FFCF70',
  '#FF7B9C',
  '#6ED38B',
  '#70C8FF',
  '#FF9E5E',
  '#C59BFF',
  '#FFF2A6'
];

/**
 * JOYFUL ADOPTION SHOWCASE MINI-GAME + CONFETTI CELEBRATION!
 * - Stage 1 (Showcase): Your rescue dog performs 3 skills (always starting with Sit + learned traits/tricks)
 *   right in front of the visiting adopter! Hit the glowing golden zone for Dazzling Bonus Tips!
 * - Stage 2 (Agreement): Warm Forever Home confirmation card while the dog & adopter beam in 3D!
 * - Stage 3 (Celebrate): Full-screen fluttering Confetti Cannon + 3D fireworks + happy dog/adopter celebration dance!
 */
export class AdoptionShowcaseMiniGame {
  constructor(ctx) {
    this.cameraRig = ctx.cameraRig;
    this.spatialAudio = ctx.spatialAudio;
    this.feedbackFX = ctx.feedbackFX;
    this.player = ctx.player;
    this.dogAI = ctx.dogAI;
    this.dog = ctx.dog;
    this.dogEnt = ctx.dogEnt;
    this.villager = ctx.villager;
    this.adopterVisitor = ctx.adopterVisitor || null;
    this.offer = ctx.offer;
    this.gameData = ctx.gameData;
    this.touchMode = !!ctx.touchMode;

    this.stage = 'showcase'; // 'showcase' | 'confirm' | 'celebrate'
    this.skills = this._buildSkillLineup();
    this.skillIdx = 0;
    this.dazzlingCount = 0;
    this.tipCoins = 0;

    this.needlePos = 0.15;
    this.needleDir = 1;
    this.performingTimer = 0;
    this.currentPose = 'curious';
    this.adopterHopTimer = 0;
    this.celebrateTime = 0;
    this._confettiCanvas = null;
    this._confettiCtx = null;
    this._confetti = [];
    this._fireworkWave = 0;
    this._finishTimer = null;
    this._audioTimers = [];
    this._onResize = null;
    this._done = false;
    this._onComplete = null;

    this._savedDogPos = null;
    this._savedDogYaw = 0;
    this._savedAdopterPos = null;
    this._savedAdopterYaw = 0;
    this._savedPlayerPos = null;
    this._savedPlayerYaw = 0;
    this._adopterBaseY = 0;
    this._stageCenter = new THREE.Vector3();
  }

  _buildSkillLineup() {
    const picked = [];
    const seenPoses = new Set();
    const pushSkill = (entry) => {
      if (!entry || picked.length >= 3) return;
      if (seenPoses.has(entry.pose)) return;
      seenPoses.add(entry.pose);
      picked.push(entry);
    };

    // Always showcase Sit first (classic skill everyone loves seeing!)
    pushSkill(TRICK_CATALOG.sit_stay);

    // Prioritize traits this rescue actually learned at the Training Lawn!
    const learned = this.dog.positiveTraits || [];
    for (const tid of learned) {
      if (TRICK_CATALOG[tid]) {
        pushSkill(TRICK_CATALOG[tid]);
      } else {
        const traitMeta = this.gameData?.traits?.mentorTraits?.find((t) => t.id === tid);
        if (traitMeta) {
          const fallbackPose = !seenPoses.has('shake_paw')
            ? 'shake_paw'
            : !seenPoses.has('spin')
              ? 'spin'
              : 'play_bow';
          pushSkill({
            id: tid,
            icon: '🌟',
            label: traitMeta.label,
            pose: fallbackPose,
            ask: (dog) => `"I heard ${dog} learned ${traitMeta.label}! Show me!"`,
            praise: `Bravo!! ${traitMeta.label} mastered! 🌟`
          });
        }
      }
    }

    // Fill remaining slots up to 3 with joyful classic tricks
    pushSkill(TRICK_CATALOG.gentle_paws);
    pushSkill(TRICK_CATALOG.good_recall);
    pushSkill(TRICK_CATALOG.playful_bow);
    pushSkill(TRICK_CATALOG.happy_hop);
    return picked.slice(0, 3);
  }

  mount(container, onComplete) {
    this._onComplete = onComplete;
    this.container = container;

    const gate = LANDMARKS.adoptionGate;
    const baseZ = gate.z - 2.4;
    const dogX = gate.x - 1.35;
    const adopterX = gate.x + 1.35;
    const dogY = getTerrainHeight(dogX, baseZ);
    const adopterY = getTerrainHeight(adopterX, baseZ);
    this._adopterBaseY = adopterY;
    this._stageCenter.set(gate.x, (dogY + adopterY) * 0.5, baseZ);

    if (this.dogEnt) {
      this._savedDogPos = this.dogEnt.rig.rootGroup.position.clone();
      this._savedDogYaw = this.dogEnt.yaw || 0;
      const targetYaw = Math.atan2(adopterX - dogX, 0);
      this.dogEnt.overridePos = new THREE.Vector3(dogX, dogY, baseZ);
      this.dogEnt.overridePose = this.currentPose;
      this.dogEnt.yaw = targetYaw;
      this.dogEnt.rig.rootGroup.position.set(dogX, dogY, baseZ);
      this.dogEnt.rig.rootGroup.rotation.y = targetYaw;
      this.dogEnt.rig.setStatusLabel('');
    }
    if (this.adopterVisitor?.mesh?.group) {
      const grp = this.adopterVisitor.mesh.group;
      this._savedAdopterPos = grp.position.clone();
      this._savedAdopterYaw = grp.rotation.y;
      grp.position.set(adopterX, adopterY, baseZ);
      grp.rotation.y = Math.atan2(dogX - adopterX, 0);
    }
    if (this.player) {
      this._savedPlayerPos = this.player.position.clone();
      this._savedPlayerYaw = this.player.yaw || 0;
      // Step caretaker cleanly to the side behind the showcase so they never block the camera!
      this.player.setPosition(gate.x - 2.6, baseZ - 1.5);
      this.player.facePoint(gate.x, baseZ);
    }

    this.cameraRig.setMiniGameOverride(
      new THREE.Vector3(gate.x, this._stageCenter.y + 2.35, baseZ + 5.15),
      new THREE.Vector3(gate.x, this._stageCenter.y + 0.9, baseZ)
    );

    this.spatialAudio?.playChime([523.25, 659.25, 783.99], 0.055);
    this._renderShowcaseUI();
  }

  _renderShowcaseUI() {
    const firstName = this.villager.name.split(' ')[0];
    const skill = this.skills[this.skillIdx];
    const heartsHtml = this.skills
      .map((_, i) => `<span class="showcase-heart ${i < this.skillIdx ? 'filled' : ''}">${i < this.skillIdx ? '💖' : '🤍'}</span>`)
      .join('');

    this.container.innerHTML = `
      <div class="mg-top-bar">
        <div class="mg-panel" style="display:flex;align-items:center;gap:12px;">
          <img class="breed-portrait" src="./portraits/${this.dog.breedId || 'scruffy_terrier'}.png" alt="${this.dog.name}" />
          <div>
            <h3 class="mg-title">🌟 Adoption Showcase · ${this.dog.name} & ${firstName}</h3>
            <p class="mg-sub" id="as-speech">${firstName}: ${skill.ask(this.dog.name)}</p>
          </div>
          <div class="showcase-hearts" id="as-hearts">${heartsHtml}</div>
        </div>
        <button class="action-btn danger" id="as-cancel" type="button">✕ Later</button>
      </div>

      <div style="flex:1;pointer-events:none;"></div>

      <div class="mg-panel scale-gauge-card showcase-cue-card">
        <div class="showcase-skill-pill" id="as-pill">
          <span>Trick ${this.skillIdx + 1}/3:</span>
          <strong>${skill.icon} ${skill.label}</strong>
        </div>
        <div class="scale-track">
          <div class="scale-green-zone" style="left:33%;width:34%;"></div>
          <div class="scale-needle" id="as-needle" style="left:15%;"></div>
        </div>
        <div class="mg-bottom-controls" style="margin-top:8px;">
          <button class="action-btn primary large" id="as-cue-btn" type="button">
            ${skill.icon} Cue ${skill.label}! ${this.touchMode ? '[Tap]' : '[Space / Click]'}
          </button>
        </div>
      </div>
    `;

    this.speechEl = this.container.querySelector('#as-speech');
    this.heartsEl = this.container.querySelector('#as-hearts');
    this.pillEl = this.container.querySelector('#as-pill');
    this.needleEl = this.container.querySelector('#as-needle');
    this.cueBtn = this.container.querySelector('#as-cue-btn');

    this.container.querySelector('#as-cancel')?.addEventListener('click', () => this.onCancel());
    this.cueBtn?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.triggerSkillCue();
    });
  }

  triggerSkillCue() {
    if (this._done || this.stage !== 'showcase' || this.performingTimer > 0) return;

    const skill = this.skills[this.skillIdx];
    const inSweetSpot = this.needlePos >= 0.31 && this.needlePos <= 0.69;
    if (inSweetSpot) {
      this.dazzlingCount += 1;
      this.tipCoins += 10;
    }

    this.currentPose = skill.pose;
    this.performingTimer = 1.45;
    this.adopterHopTimer = 1.2;

    const dogPos = this.dogEnt ? this.dogEnt.rig.rootGroup.position : this._stageCenter;
    const adopterPos = this.adopterVisitor?.mesh?.group?.position || this._stageCenter;

    if (skill.pose === 'happy_hop' || skill.pose === 'spin') {
      this.spatialAudio?.playPlayfulYip();
    } else {
      this.spatialAudio?.playBark(true);
    }
    this.spatialAudio?.playChime(
      inSweetSpot ? [523.25, 659.25, 783.99, 1046.5] : [523.25, 659.25, 783.99],
      0.055
    );

    this.feedbackFX?.spawnBurst(dogPos, inSweetSpot ? 0xFFCF70 : 0xFF9FB0, inSweetSpot ? 14 : 9, 2.2);
    this.feedbackFX?.spawnBurst(adopterPos, 0xFF8FA3, 8, 1.8);
    this.feedbackFX?.spawnPopup(
      dogPos,
      inSweetSpot ? `✨ Dazzling ${skill.label}! +10 🪙` : `💛 Good ${skill.label}!`,
      inSweetSpot ? '#26562B' : '#5E3B1E'
    );

    if (this.speechEl) {
      this.speechEl.innerHTML = `<strong>${this.villager.name.split(' ')[0]}:</strong> "${skill.praise}"`;
    }
    if (this.cueBtn) {
      this.cueBtn.disabled = true;
      this.cueBtn.textContent = inSweetSpot ? `✨ Dazzling ${skill.label}!` : `💛 Sweet ${skill.label}!`;
    }

    // Light up the completed delight heart immediately!
    const completedCount = this.skillIdx + 1;
    if (this.heartsEl) {
      this.heartsEl.innerHTML = this.skills
        .map(
          (_, i) =>
            `<span class="showcase-heart ${i < completedCount ? 'filled pop' : ''}">${i < completedCount ? '💖' : '🤍'}</span>`
        )
        .join('');
    }
  }

  _advanceToNextOrConfirm() {
    this.skillIdx += 1;
    if (this.skillIdx >= this.skills.length) {
      this.stage = 'confirm';
      this.currentPose = 'look_back';
      this._renderConfirmUI();
      return;
    }

    this.currentPose = 'curious';
    this.needlePos = 0.14;
    this.needleDir = 1;
    const firstName = this.villager.name.split(' ')[0];
    const skill = this.skills[this.skillIdx];
    if (this.speechEl) {
      this.speechEl.textContent = `${firstName}: ${skill.ask(this.dog.name)}`;
    }
    if (this.pillEl) {
      this.pillEl.innerHTML = `<span>Trick ${this.skillIdx + 1}/3:</span><strong>${skill.icon} ${skill.label}</strong>`;
    }
    if (this.cueBtn) {
      this.cueBtn.disabled = false;
      this.cueBtn.textContent = `${skill.icon} Cue ${skill.label}! ${this.touchMode ? '[Tap]' : '[Space / Click]'}`;
    }
  }

  _renderConfirmUI() {
    const firstName = this.villager.name.split(' ')[0];
    const totalCoins = this.offer.payout + this.tipCoins;
    const repGain = this.offer.perfectMatch ? 2 : 1;

    this.spatialAudio?.playChime([523.25, 659.25, 783.99, 1046.5], 0.065);

    this.container.innerHTML = `
      <div class="mg-top-bar">
        <div class="mg-panel" style="display:flex;align-items:center;gap:10px;">
          <span style="font-size:22px;">💖💖💖</span>
          <div>
            <h3 class="mg-title">${firstName} Fell in Love with ${this.dog.name}!</h3>
            <p class="mg-sub">✨ ${this.dazzlingCount}/3 Dazzling Tricks · Showcase Tip +${this.tipCoins} 🪙</p>
          </div>
        </div>
      </div>

      <div style="flex:1;pointer-events:none;"></div>

      <div class="mg-panel adopt-confirm-card">
        <img class="breed-portrait lg" src="./portraits/${this.dog.breedId || 'scruffy_terrier'}.png" alt="${this.dog.name}" />
        <div class="adopt-confirm-body">
          <h3>💌 "${this.dog.name} is PERFECT!! Can they come home with me?"</h3>
          <p>
            <strong>🪙 +${totalCoins} Coins</strong> (${this.offer.payout}c stipend${this.tipCoins ? ` + ${this.tipCoins}c showcase tip` : ''})
            · <strong>+${repGain} ⭐ Rep</strong>${this.offer.perfectMatch ? ' · <span class="tag good">✨ Perfect Match!</span>' : ''}
          </p>
          <div class="adopt-confirm-actions">
            <button class="action-btn primary large adopt-yes-btn" id="as-confirm-yes" type="button">
              🎉 Yes! Welcome to Your Forever Home!
            </button>
            <button class="action-btn" id="as-confirm-later" type="button">Maybe Later</button>
          </div>
        </div>
      </div>
    `;

    this.container.querySelector('#as-confirm-yes')?.addEventListener('click', () => this._startCelebration());
    this.container.querySelector('#as-confirm-later')?.addEventListener('click', () => this.onCancel());
  }

  _startCelebration() {
    if (this.stage === 'celebrate' || this._done) return;
    this.stage = 'celebrate';
    this.celebrateTime = 0;
    this._fireworkWave = 0;
    this.currentPose = 'happy_hop';
    this.adopterHopTimer = 4.5;

    const firstName = this.villager.name.split(' ')[0];
    const totalCoins = this.offer.payout + this.tipCoins;
    const repGain = this.offer.perfectMatch ? 2 : 1;

    // Joyful fanfare + celebratory dog yips!
    this.spatialAudio?.playChime([523.25, 659.25, 783.99, 1046.5, 1318.5], 0.075);
    this.spatialAudio?.playPlayfulYip();
    this._audioTimers.push(setTimeout(() => this.spatialAudio?.playBark(true), 420));
    this._audioTimers.push(
      setTimeout(() => this.spatialAudio?.playChime([659.25, 783.99, 1046.5, 1318.5], 0.06), 720)
    );

    // Build celebration banner + full-screen 2D confetti canvas!
    this.container.innerHTML = `
      <canvas class="confetti-canvas" id="as-confetti"></canvas>
      <div style="flex:1;pointer-events:none;"></div>
      <div class="mg-panel adopt-celebrate-banner">
        <img class="breed-portrait lg" src="./portraits/${this.dog.breedId || 'scruffy_terrier'}.png" alt="${this.dog.name}" />
        <div class="adopt-confirm-body">
          <h3>🎊 Forever Home Found!!</h3>
          <p>
            <strong>${this.dog.name}</strong> & <strong>${firstName}</strong> are heading off to Willowbrook Village!
            <br /><strong>+${totalCoins} 🪙 Coins</strong> · <strong>+${repGain} ⭐ Reputation</strong>
          </p>
        </div>
        <button class="action-btn primary large" id="as-celebrate-done" type="button">🐾 Hooray!</button>
      </div>
    `;

    this._initConfettiCanvas(this.container.querySelector('#as-confetti'));
    this._fire3DFireworks();

    this.container.querySelector('#as-celebrate-done')?.addEventListener('click', () => this._finishAdopted());
    this._finishTimer = setTimeout(() => this._finishAdopted(), 4300);
  }

  _initConfettiCanvas(canvas) {
    if (!canvas) return;
    this._confettiCanvas = canvas;
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      this._confettiCtx = canvas.getContext('2d');
      this._confettiCtx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    this._onResize = resize;
    window.addEventListener('resize', resize);
    const w = window.innerWidth;
    const h = window.innerHeight;

    this._confetti = [];
    // Left & Right Confetti Cannons + Top Rain!
    for (let i = 0; i < 110; i++) {
      const mode = i % 3;
      const startX = mode === 0 ? w * 0.08 : mode === 1 ? w * 0.92 : Math.random() * w;
      const startY = mode === 2 ? -20 - Math.random() * 140 : h * 0.88;
      const vx =
        mode === 0
          ? 200 + Math.random() * 440
          : mode === 1
            ? -(200 + Math.random() * 440)
            : (Math.random() - 0.5) * 140;
      const vy =
        mode === 2
          ? 120 + Math.random() * 200
          : -(460 + Math.random() * 420);

      this._confetti.push({
        x: startX,
        y: startY,
        vx,
        vy,
        size: 7 + Math.random() * 7,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        shape: i % 5 === 0 ? 'heart' : i % 4 === 0 ? 'circle' : 'ribbon',
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 10,
        flipPhase: Math.random() * Math.PI * 2,
        flipSpeed: 4 + Math.random() * 6
      });
    }
  }

  _updateConfetti(dt) {
    if (!this._confettiCtx || !this._confettiCanvas) return;
    const ctx = this._confettiCtx;
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);

    for (const c of this._confetti) {
      c.vx *= 1 - Math.min(0.9, dt * 1.15);
      c.vy += 580 * dt; // soft festive gravity
      c.x += c.vx * dt + Math.sin(c.flipPhase * 0.7) * 24 * dt;
      c.y += c.vy * dt;
      c.rot += c.rotSpeed * dt;
      c.flipPhase += c.flipSpeed * dt;

      if (c.y > h + 40) continue;

      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.scale(1, Math.cos(c.flipPhase) * 0.85 + 0.15);
      ctx.fillStyle = c.color;

      if (c.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, c.size * 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else if (c.shape === 'heart') {
        const s = c.size * 0.55;
        ctx.beginPath();
        ctx.moveTo(0, s * 0.55);
        ctx.bezierCurveTo(-s, -s * 0.15, -s * 0.7, -s, 0, -s * 0.35);
        ctx.bezierCurveTo(s * 0.7, -s, s, -s * 0.15, 0, s * 0.55);
        ctx.fill();
      } else {
        ctx.fillRect(-c.size * 0.6, -c.size * 0.3, c.size * 1.2, c.size * 0.6);
      }
      ctx.restore();
    }
  }

  _fire3DFireworks() {
    const dogPos = this.dogEnt ? this.dogEnt.rig.rootGroup.position : this._stageCenter;
    const adopterPos = this.adopterVisitor?.mesh?.group?.position || this._stageCenter;
    this.feedbackFX?.spawnBurst(dogPos, 0xFFCF70, 18, 3.2);
    this.feedbackFX?.spawnBurst(adopterPos, 0xFF8FA3, 18, 3.0);
    this.feedbackFX?.spawnBurst(
      new THREE.Vector3(this._stageCenter.x, this._stageCenter.y + 1.4, this._stageCenter.z),
      0x70C8FF,
      16,
      3.4
    );
    this.feedbackFX?.spawnPopup(
      new THREE.Vector3(this._stageCenter.x, this._stageCenter.y + 1.6, this._stageCenter.z),
      `🎉 Forever Home!! 💖`,
      '#26562B'
    );
  }

  _finishAdopted() {
    if (this._done) return;
    this._done = true;
    clearTimeout(this._finishTimer);
    this._onComplete?.({
      adopted: true,
      tipCoins: this.tipCoins,
      dazzlingCount: this.dazzlingCount
    });
  }

  handleAction(actionName) {
    if (actionName === 'canvasPointerDown') {
      if (this.stage === 'showcase') {
        this.triggerSkillCue();
        return true;
      }
      return false;
    }
    if (actionName === 'space' || actionName === 'interact') {
      if (this.stage === 'showcase') {
        this.triggerSkillCue();
        return true;
      }
      if (this.stage === 'confirm') {
        this._startCelebration();
        return true;
      }
      if (this.stage === 'celebrate') {
        this._finishAdopted();
        return true;
      }
    }
    return false;
  }

  update(dt) {
    if (this.stage === 'showcase') {
      if (this.performingTimer > 0) {
        this.performingTimer -= dt;
        if (this.performingTimer <= 0) {
          this._advanceToNextOrConfirm();
        }
      } else {
        // Smooth gliding cue needle
        this.needlePos += this.needleDir * dt * 0.78;
        if (this.needlePos >= 0.94) {
          this.needlePos = 0.94;
          this.needleDir = -1;
        } else if (this.needlePos <= 0.06) {
          this.needlePos = 0.06;
          this.needleDir = 1;
        }
        if (this.needleEl) {
          this.needleEl.style.left = `${(this.needlePos * 100).toFixed(1)}%`;
        }
      }
    } else if (this.stage === 'celebrate') {
      this.celebrateTime += dt;
      this._updateConfetti(dt);
      // Alternate joyful leap & happy spin while camera gently orbits!
      this.currentPose = Math.floor(this.celebrateTime * 1.1) % 2 === 0 ? 'happy_hop' : 'spin';
      const orbitA = Math.sin(this.celebrateTime * 1.15) * 0.34;
      this.cameraRig.setMiniGameOverride(
        new THREE.Vector3(
          this._stageCenter.x + Math.sin(orbitA) * 5.2,
          this._stageCenter.y + 2.45,
          this._stageCenter.z + Math.cos(orbitA) * 5.2
        ),
        new THREE.Vector3(this._stageCenter.x, this._stageCenter.y + 0.95, this._stageCenter.z)
      );
      if (this._fireworkWave === 0 && this.celebrateTime > 1.15) {
        this._fireworkWave = 1;
        this._fire3DFireworks();
      } else if (this._fireworkWave === 1 && this.celebrateTime > 2.35) {
        this._fireworkWave = 2;
        this._fire3DFireworks();
      }
    }

    // Keep DogAI's single-step rig animator synced to our showcase pose (no double-stepping!)
    if (this.dogEnt) {
      this.dogEnt.overridePose = this.currentPose;
    }

    // Animate 3D adopter hopping excitedly in delight!
    if (this.adopterVisitor?.mesh?.group) {
      const grp = this.adopterVisitor.mesh.group;
      if (this.adopterHopTimer > 0) {
        this.adopterHopTimer = Math.max(0, this.adopterHopTimer - dt);
        const hop = Math.abs(Math.sin(performance.now() * 0.011)) * 0.28;
        grp.position.y = this._adopterBaseY + hop;
      } else {
        grp.position.y += (this._adopterBaseY - grp.position.y) * Math.min(1, dt * 10);
      }
    }
  }

  onCancel() {
    if (this._done || this.stage === 'celebrate') return;
    this._done = true;
    clearTimeout(this._finishTimer);
    this._onComplete?.({ adopted: false });
  }

  unmount() {
    clearTimeout(this._finishTimer);
    for (const id of this._audioTimers) clearTimeout(id);
    this._audioTimers = [];
    if (this._onResize) {
      window.removeEventListener('resize', this._onResize);
      this._onResize = null;
    }
    if (this.dogEnt) {
      this.dogEnt.overridePos = null;
      this.dogEnt.overridePose = null;
      if (this._savedDogPos) {
        this.dogEnt.rig.rootGroup.position.copy(this._savedDogPos);
        this.dogEnt.yaw = this._savedDogYaw;
        this.dogEnt.rig.rootGroup.rotation.y = this._savedDogYaw;
      }
      this.dogEnt.rig.bodyPivot.rotation.set(0, 0, 0);
      this.dogEnt.rig.bodyPivot.position.y = 0;
      this.dogAI?._updateDogStatusLabel?.(this.dogEnt, this.dog);
    }
    if (this.adopterVisitor?.mesh?.group && this._savedAdopterPos) {
      this.adopterVisitor.mesh.group.position.copy(this._savedAdopterPos);
      this.adopterVisitor.mesh.group.rotation.y = this._savedAdopterYaw;
    }
    if (this.player && this._savedPlayerPos) {
      this.player.setPosition(this._savedPlayerPos.x, this._savedPlayerPos.z);
      this.player.yaw = this._savedPlayerYaw;
    }
  }
}
