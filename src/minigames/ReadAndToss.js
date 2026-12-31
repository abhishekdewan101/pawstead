import * as THREE from 'three';
import { getTerrainHeight } from '../world/WorldCoords.js';
import { updateDogRigAnimation } from '../entities/DogMeshFactory.js';

/**
 * 1. READ & TOSS (In-World 3D Stray Rescue + 4-Move Mentor Calm Submenu!)
 * - Full Mentor Dog Assist Submenu (toggleable right in rescue):
 *   [Q] Friendly Play-Bow (shrinks Red Spook Ring 3.5 -> 2.2 + +14% Calm)
 *   [1] Calming Lie-Down & Sigh (flips Tense -> Curious & -24% Startle)
 *   [2] Gentle Scent Circle (widens Green Comfort Ring 7.5 -> 9.6 for 8s)
 *   [3] Share Foraged Snack (uses 1 Wild Berry/Herb/Chamomile -> +26% Calm & 0 Startle!)
 * - Supports Calming Chamomile Chews (+40% Calm, -10% Startle!)
 */
export class ReadAndTossMiniGame {
  constructor(ctx) {
    this.scene = ctx.scene;
    this.cameraRig = ctx.cameraRig;
    this.spatialAudio = ctx.spatialAudio;
    this.feedbackFX = ctx.feedbackFX;
    this.player = ctx.player;
    this.dogAI = ctx.dogAI;
    this.stray = ctx.stray;
    this.gameState = ctx.gameState;
    this.personality = ctx.personality;
    this.isKennelFull = ctx.isKennelFull;
    this.touchMode = ctx.touchMode;

    this.calm = this.stray.preTrust || 0;
    this.startle = 0;
    this.moodPhase = 'curious';
    this.moodDuration = 3.8;
    this.moodTimer = this.moodDuration;
    this.showingTutorial = !this.gameState.readAndTossTaught;
    this._pulseTime = 0;

    this.mentorMenuOpen = false;
    this.mentorCooldown = 0;
    this.playBowActiveTimer = 0;
    this.circleBuffTimer = 0;
    this.spookRadius = 3.5;
    this.comfortOuter = 7.5;

    this.aimWorld = new THREE.Vector3();
    this.draggingAim = false;
    this.activeTreat = null;
    this.strayBasePos = this.stray.worldPos.clone();
    this.strayVisitState = null;
    this._lastCdSec = -1;
    this._finishTimer = null;
    this._done = false;
    this._onComplete = null;

    this.worldGroup = new THREE.Group();
    this._ui = {};
  }

  mount(container, onComplete) {
    this._onComplete = onComplete;
    const sp = this.strayBasePos;
    const pp = this.player.position;

    let dirX = pp.x - sp.x;
    let dirZ = Math.max(2.5, pp.z - sp.z);
    const d = Math.hypot(dirX, dirZ) || 1;
    dirX /= d;
    dirZ /= d;
    this.player.setPosition(sp.x + dirX * 9.2, sp.z + dirZ * 9.2);

    this.mentorHomePos = new THREE.Vector3(
      this.player.position.x + 2.0,
      getTerrainHeight(this.player.position.x + 2.0, this.player.position.z + 0.4),
      this.player.position.z + 0.4
    );
    this.dogAI.mentorTargetPos = this.mentorHomePos.clone();
    this.dogAI.mentorYaw = Math.atan2(
      sp.x - this.mentorHomePos.x,
      sp.z - this.mentorHomePos.z
    );
    this.dogAI.mentorOverridePose = 'curious';

    this.aimWorld.set(
      sp.x + dirX * 5.2,
      getTerrainHeight(sp.x + dirX * 5.2, sp.z + dirZ * 5.2),
      sp.z + dirZ * 5.2
    );

    const midX = (this.player.position.x + sp.x) * 0.5;
    const midZ = (this.player.position.z + sp.z) * 0.5;
    this.cameraRig.setMiniGameOverride(
      new THREE.Vector3(midX + 3.2, sp.y + 13.0, midZ + 14.0),
      new THREE.Vector3(midX, sp.y + 0.8, midZ)
    );

    this._build3DHelpers();
    this._buildUI(container);
    this._syncUI();
  }

  _build3DHelpers() {
    const sp = this.strayBasePos;
    const y = sp.y + 0.08;

    this.greenRing = new THREE.Mesh(
      new THREE.RingGeometry(this.spookRadius, this.comfortOuter, 36),
      new THREE.MeshBasicMaterial({
        color: 0x5DB863,
        transparent: true,
        opacity: 0.38,
        side: THREE.DoubleSide
      })
    );
    this.greenRing.rotation.x = -Math.PI / 2;
    this.greenRing.position.set(sp.x, y, sp.z);
    this.worldGroup.add(this.greenRing);

    this.redRing = new THREE.Mesh(
      new THREE.CircleGeometry(this.spookRadius, 32),
      new THREE.MeshBasicMaterial({
        color: 0xD9574A,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide
      })
    );
    this.redRing.rotation.x = -Math.PI / 2;
    this.redRing.position.set(sp.x, y + 0.02, sp.z);
    this.worldGroup.add(this.redRing);

    // Unmistakable 3D Mood Halo pulsing right around the stray dog (Green = Curious, Red = Tense!)
    this.moodHalo = new THREE.Mesh(
      new THREE.RingGeometry(1.15, 1.58, 28),
      new THREE.MeshBasicMaterial({
        color: 0x6EE076,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide
      })
    );
    this.moodHalo.rotation.x = -Math.PI / 2;
    this.moodHalo.position.set(sp.x, y + 0.05, sp.z);
    this.worldGroup.add(this.moodHalo);

    this.reticle = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.72, 18),
      new THREE.MeshBasicMaterial({ color: 0x77E07B, side: THREE.DoubleSide })
    );
    this.reticle.rotation.x = -Math.PI / 2;
    this.worldGroup.add(this.reticle);

    this.arcDots = [];
    const dotGeo = new THREE.SphereGeometry(0.11, 6, 6);
    this.arcDotMat = new THREE.MeshBasicMaterial({ color: 0xFAF6EC });
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(dotGeo, this.arcDotMat);
      this.worldGroup.add(m);
      this.arcDots.push(m);
    }

    this.treatMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.18, 0.26),
      new THREE.MeshStandardMaterial({ color: 0xC87A3A, flatShading: true })
    );
    this.treatMesh.visible = false;
    this.worldGroup.add(this.treatMesh);

    this.scene.add(this.worldGroup);
  }

  _buildUI(container) {
    const mName = this.gameState.mentorDog.name;
    const modeNote = this.isKennelFull
      ? 'Kennels Full! Land 1 treat in the Green Ring to <strong>Befriend & Mark Den</strong> (50% Pre-Trust).'
      : this.touchMode
        ? `Drag on the ground to aim into the <strong>Green Ring</strong> & release! Use <strong>${mName} Calm</strong> moves anytime.`
        : `Aim into the <strong>Green Ring</strong> while <strong>Curious</strong>, or open <strong>${mName} Calm</strong> moves!`;

    container.innerHTML = `
      <div class="mg-top-bar">
        <div class="mg-panel" style="display:flex;gap:12px;flex-wrap:wrap;align-items:center;">
          <div class="meter-row">
            <div class="meter-label"><span>💚 Calm / Trust</span><span id="rt-calm-val">0%</span></div>
            <div class="meter-bar"><div class="meter-fill green" id="rt-calm-bar"></div></div>
          </div>
          <div class="meter-row">
            <div class="meter-label"><span>❤️‍🔥 Startle</span><span id="rt-startle-val">0%</span></div>
            <div class="meter-bar"><div class="meter-fill red" id="rt-startle-bar"></div></div>
          </div>
          <div class="tag good" id="rt-mood-tag">🐕 Curious — Toss Now!</div>
        </div>
        <button class="action-btn danger" id="rt-cancel" type="button">✕ Back</button>
      </div>

      <div style="flex:1;pointer-events:none;position:relative;display:flex;flex-direction:column;align-items:center;">
        <!-- Prominent Visual Mood Cue Banner + Countdown Bar (Curious vs Tense at a glance!) -->
        <div class="mood-cue-banner curious ${this.showingTutorial ? 'hidden' : ''}" id="rt-mood-banner">
          <div class="mood-cue-text" id="rt-mood-banner-text">💚 CURIOUS · Toss into the Green Ring!</div>
          <div class="mood-cue-bar-wrap"><div class="mood-cue-bar" id="rt-mood-bar" style="width:100%;"></div></div>
        </div>

        <div class="gesture-hint ${this.showingTutorial ? 'hidden' : ''}" id="rt-gesture"><span class="gesture-hand swipe">👆</span> Drag into Green Ring!</div>

        <!-- First-Rescue Visual Side-by-Side Cue Intro Card -->
        ${
          this.showingTutorial
            ? `<div class="onboarding-card rt-tutorial-card" id="rt-tut-card">
                <img class="breed-portrait lg" src="./portraits/${this.stray.dogData.breedId || 'scruffy_terrier'}.png" alt="${this.stray.dogData.name}" />
                <div class="onboarding-body">
                  <h3>👀 Watch ${this.stray.dogData.name}'s Mood Ring!</h3>
                  <div class="cue-compare-row">
                    <div class="cue-box good"><strong>💚 CURIOUS (Green)</strong><span>Safe! Toss treats into the Green Ring!</span></div>
                    <div class="cue-box bad"><strong>❗ TENSE (Red)</strong><span>Hold your toss — wait or tap <strong>${mName} Calm</strong>!</span></div>
                  </div>
                </div>
                <button class="action-btn primary large" id="rt-tut-go" type="button">🦴 Got It — Coax ${this.stray.dogData.name}!</button>
              </div>`
            : ''
        }
      </div>

      <div style="display:flex;flex-direction:column;gap:6px;align-items:center;pointer-events:none;">
        <!-- 4-Move Personal Mentor Dog Calming Submenu! -->
        <div class="mentor-submenu hidden" id="rt-mentor-submenu" style="pointer-events:auto;">
          <button class="mentor-move-btn" id="mm-playbow" type="button">
            <span>🐾 Play-Bow</span>
            <small>Shrinks Spook Ring · +14% Calm</small>
          </button>
          <button class="mentor-move-btn" id="mm-liedown" type="button">
            <span>😌 Calming Sigh</span>
            <small>Flips Tense → Curious · -24% Startle</small>
          </button>
          <button class="mentor-move-btn" id="mm-circle" type="button">
            <span>🌀 Scent Circle</span>
            <small>Widens Green Ring for 8s</small>
          </button>
          <button class="mentor-move-btn" id="mm-snack" type="button">
            <span id="mm-snack-label">🌼 Share Forage</span>
            <small>+26% Calm · 0 Startle</small>
          </button>
        </div>

        <div class="mg-panel" style="text-align:center;max-width:560px;">
          <p class="mg-sub" id="rt-hint">${modeNote}</p>
        </div>

        <div class="mg-bottom-controls">
          <button class="action-btn amber large" id="rt-mentor-toggle" type="button">🐾 ${mName} Calm ▾</button>
          <button class="action-btn primary large" id="rt-toss" type="button">🦴 Toss Treat</button>
        </div>
      </div>
    `;

    this._ui.calmVal = container.querySelector('#rt-calm-val');
    this._ui.calmBar = container.querySelector('#rt-calm-bar');
    this._ui.startleVal = container.querySelector('#rt-startle-val');
    this._ui.startleBar = container.querySelector('#rt-startle-bar');
    this._ui.moodTag = container.querySelector('#rt-mood-tag');
    this._ui.moodBanner = container.querySelector('#rt-mood-banner');
    this._ui.moodBannerText = container.querySelector('#rt-mood-banner-text');
    this._ui.moodBar = container.querySelector('#rt-mood-bar');
    this._ui.tutCard = container.querySelector('#rt-tut-card');
    this._ui.hint = container.querySelector('#rt-hint');
    this._ui.gesture = container.querySelector('#rt-gesture');
    this._ui.submenu = container.querySelector('#rt-mentor-submenu');
    this._ui.mentorToggle = container.querySelector('#rt-mentor-toggle');
    this._ui.tossBtn = container.querySelector('#rt-toss');
    this._ui.mmPlaybow = container.querySelector('#mm-playbow');
    this._ui.mmLiedown = container.querySelector('#mm-liedown');
    this._ui.mmCircle = container.querySelector('#mm-circle');
    this._ui.mmSnack = container.querySelector('#mm-snack');
    this._ui.mmSnackLabel = container.querySelector('#mm-snack-label');

    container.querySelector('#rt-cancel').addEventListener('click', () => this.onCancel());
    container.querySelector('#rt-tut-go')?.addEventListener('click', () => this._dismissTutorial());
    this._ui.mentorToggle.addEventListener('click', () => this._toggleMentorMenu());
    this._ui.tossBtn.addEventListener('click', () => this.tossTreat());

    this._ui.mmPlaybow.addEventListener('click', () => this.useMentorMove('play_bow'));
    this._ui.mmLiedown.addEventListener('click', () => this.useMentorMove('lie_down'));
    this._ui.mmCircle.addEventListener('click', () => this.useMentorMove('scent_circle'));
    this._ui.mmSnack.addEventListener('click', () => this.useMentorMove('share_snack'));
  }

  _toggleMentorMenu() {
    if (this.showingTutorial) return;
    this.mentorMenuOpen = !this.mentorMenuOpen;
    this._ui.submenu.classList.toggle('hidden', !this.mentorMenuOpen);
    this._syncUI();
  }

  _forageSnackCount() {
    const inv = this.gameState.inventory;
    return (inv.chamomile || 0) + (inv.berries || 0) + (inv.herbs || 0);
  }

  _consumeOneForageSnack() {
    const inv = this.gameState.inventory;
    if ((inv.chamomile || 0) > 0) {
      inv.chamomile--;
      return 'Wild Chamomile 🌼';
    }
    if ((inv.berries || 0) > 0) {
      inv.berries--;
      return 'Wild Berries 🫐';
    }
    if ((inv.herbs || 0) > 0) {
      inv.herbs--;
      return 'Soothing Herbs 🌿';
    }
    return null;
  }

  _availableTreatType() {
    const inv = this.gameState.inventory;
    if ((inv.chamomileChews || 0) > 0) return 'chamomileChews';
    if ((inv.jerkyTreats || 0) > 0) return 'jerkyTreats';
    if ((inv.homemadeBiscuits || 0) > 0) return 'homemadeBiscuits';
    return 'crumb';
  }

  _dismissTutorial() {
    if (!this.showingTutorial) return;
    this.showingTutorial = false;
    this.gameState.readAndTossTaught = true;
    this._ui.tutCard?.remove();
    this._ui.moodBanner?.classList.remove('hidden');
    this._ui.gesture?.classList.remove('hidden');
    if (this.reticle) this.reticle.visible = true;
    for (const d of this.arcDots) d.visible = true;
    this.moodPhase = 'curious';
    this.moodDuration = 4.2;
    this.moodTimer = this.moodDuration;
    this.spatialAudio?.playChime([523.25, 659.25], 0.055);
    this._syncUI();
  }

  _dismissGesture() {
    if (this._ui.gesture) {
      this._ui.gesture.remove();
      this._ui.gesture = null;
    }
  }

  useMentorMove(moveId) {
    if (this._done || this.showingTutorial || this.mentorCooldown > 0) return;
    this._dismissGesture();
    const mName = this.gameState.mentorDog.name;

    if (moveId === 'share_snack') {
      const snack = this._consumeOneForageSnack();
      if (!snack) {
        this.spatialAudio?.playSoftError();
        this._ui.hint.innerHTML = '🌿 Forage Wild Berries, Herbs, or Chamomile to share a fragrant wild snack!';
        return;
      }
      this.mentorCooldown = 6.5;
      this.dogAI.mentorOverridePose = 'play_bow';
      this.calm = Math.min(100, this.calm + 26);
      this.startle = Math.max(0, this.startle - 14);
      this.moodPhase = 'curious';
      this.moodDuration = 4.2;
      this.moodTimer = this.moodDuration;
      this.spatialAudio?.playChime([523.25, 659.25, 880], 0.06);
      this.feedbackFX?.spawnBurst(this.dogAI.mentorPos, 0xFFCF70, 10, 2.0);
      this.feedbackFX?.spawnPopup(this.dogAI.mentorPos, `🌼 ${mName} shared ${snack}! +26%`, '#26562B');
      this._ui.hint.innerHTML = `🌼 <strong>${mName}</strong> gently nudged ${snack} forward! (+26% Calm, 0 Startle)`;
    } else if (moveId === 'lie_down') {
      this.mentorCooldown = 5.5;
      this.dogAI.mentorOverridePose = 'nap';
      this.startle = Math.max(0, this.startle - 24);
      this.calm = Math.min(100, this.calm + 8);
      this.moodPhase = 'curious';
      this.moodDuration = 4.5;
      this.moodTimer = this.moodDuration;
      this.spatialAudio?.playPop(440);
      this.feedbackFX?.spawnBurst(this.dogAI.mentorPos, 0xA8D5E5, 8, 1.5);
      this.feedbackFX?.spawnPopup(this.dogAI.mentorPos, '😌 Calm Sigh! -24% Startle', '#235370');
      this._ui.hint.innerHTML = `😌 <strong>${mName}</strong> lay down peacefully—${this.stray.dogData.name} relaxed into <strong>Curious</strong>!`;
    } else if (moveId === 'scent_circle') {
      this.mentorCooldown = 7.0;
      this.circleBuffTimer = 8.0;
      this.dogAI.mentorOverridePose = 'spin';
      this._updateRingGeometry(this.spookRadius, 9.6);
      this.spatialAudio?.playBark(true);
      this.feedbackFX?.spawnBurst(this.strayBasePos, 0x77E07B, 10, 2.4);
      this.feedbackFX?.spawnPopup(this.dogAI.mentorPos, '🌀 Wide Comfort Ring!', '#26562B');
      this._ui.hint.innerHTML = `🌀 <strong>${mName}</strong> traced a friendly scent circle—Green Comfort Ring widened for 8s!`;
    } else {
      // play_bow
      this.mentorCooldown = 5.5;
      this.playBowActiveTimer = 5.0;
      this.dogAI.mentorOverridePose = 'play_bow';
      this._updateRingGeometry(2.2, this.comfortOuter);
      this.calm = Math.min(100, this.calm + 14);
      this.startle = Math.max(0, this.startle - 10);
      this.moodPhase = 'curious';
      this.moodDuration = 4.0;
      this.moodTimer = this.moodDuration;
      this.spatialAudio?.playBark(true);
      this.feedbackFX?.spawnBurst(this.dogAI.mentorPos, 0xFFCF70, 9, 1.8);
      this.feedbackFX?.spawnPopup(this.dogAI.mentorPos, '🐾 Play-Bow! +14%', '#5E3B1E');
      this._ui.hint.innerHTML = `✨ <strong>${mName}</strong> did a calming Play-Bow! Red Spook Ring shrunk!`;
    }

    this.mentorMenuOpen = false;
    this._ui.submenu.classList.add('hidden');
    this._syncUI();
    this._checkOutcome();
  }

  _updateRingGeometry(spookR, comfortR) {
    this.spookRadius = spookR;
    this.comfortOuter = comfortR;
    this.redRing.geometry.dispose();
    this.redRing.geometry = new THREE.CircleGeometry(spookR, 32);
    this.greenRing.geometry.dispose();
    this.greenRing.geometry = new THREE.RingGeometry(spookR, comfortR, 36);
  }

  tossTreat() {
    if (this._done || this.showingTutorial || this.activeTreat || this.strayVisitState) return;
    this._dismissGesture();

    const treatType = this._availableTreatType();
    if (treatType !== 'crumb') {
      this.gameState.inventory[treatType] = Math.max(0, (this.gameState.inventory[treatType] || 0) - 1);
    }

    const start = this.player.position.clone().add(new THREE.Vector3(0, 1.3, 0));
    const end = this.aimWorld.clone();
    end.y = getTerrainHeight(end.x, end.z) + 0.14;

    this.activeTreat = { start, end, t: 0, duration: 0.56, treatType };
    this.treatMesh.visible = true;
    this.spatialAudio?.playPop(540);
    this._syncUI();
  }

  _evaluateLanding(pos, treatType) {
    const sp = this.strayBasePos;
    const d = Math.hypot(pos.x - sp.x, pos.z - sp.z);
    const startleRate = this.personality?.startleRate || 1.0;
    const isFoodie = this.personality?.id === 'foodie';

    if (d < this.spookRadius) {
      this.treatMesh.visible = false;
      const delta = Math.round(25 * startleRate);
      this.startle = Math.min(100, this.startle + delta);
      this.spatialAudio?.playSoftError();
      this.cameraRig.triggerShake(0.24, 0.2);
      this.feedbackFX?.spawnPopup(sp, `😬 +${delta}% Startle`, '#872A22');
      this._ui.hint.innerHTML = '😬 Too close! Aim into the <strong>Green Comfort Ring</strong> or use Mentor Calm!';
    } else if (d <= this.comfortOuter) {
      if (this.moodPhase === 'tense') {
        this.treatMesh.visible = false;
        this.calm = Math.min(100, this.calm + 12);
        this.startle = Math.min(100, this.startle + Math.round(10 * startleRate));
        this.spatialAudio?.playPop(460);
        this._ui.hint.innerHTML = '🐕 Good throw, though they were Tense—use <strong>Calming Sigh</strong> or wait for Curious!';
      } else {
        let gain =
          treatType === 'chamomileChews'
            ? 40
            : treatType === 'jerkyTreats'
              ? 34
              : treatType === 'homemadeBiscuits'
                ? 28
                : 22;
        if (isFoodie) gain = Math.round(gain * 1.4);
        this.calm = Math.min(100, this.calm + gain);
        if (treatType === 'chamomileChews') {
          this.startle = Math.max(0, this.startle - 12);
        }

        this.strayVisitState = { phase: 'to_treat', targetPos: pos.clone(), timer: 0 };
        this.spatialAudio?.playChime([523.25, 659.25, 783.99], 0.06);
        this.feedbackFX?.spawnBurst(pos, 0x77E07B, 8, 1.5);
        this.feedbackFX?.spawnPopup(pos, `💚 +${gain}% Calm`, '#26562B');
        this._ui.hint.innerHTML = `💚 ${this.stray.dogData.name} trotted out to nibble! (+${gain}% Calm)`;

        if (this.isKennelFull) {
          this._done = true;
          this._finishTimer = setTimeout(() => {
            this._onComplete?.({ outcome: 'marked_den', preTrust: Math.max(50, this.calm) });
          }, 950);
          this._syncUI();
          return;
        }
      }
    } else {
      this.treatMesh.visible = false;
      this.spatialAudio?.playSoftError();
      this._ui.hint.innerHTML = '🌿 Missed the ring! Aim inside the <strong>Green Comfort Ring</strong>.';
    }

    this._syncUI();
    this._checkOutcome();
  }

  _checkOutcome() {
    if (this._done) return;
    if (this.calm >= 100) {
      this._done = true;
      this.spatialAudio?.playChime([523.25, 659.25, 783.99, 1046.5], 0.075);
      this.feedbackFX?.spawnBurst(this.stray.rig.rootGroup.position, 0xFFCF70, 14, 2.4);
      if (this.isKennelFull) {
        this._ui.hint.innerHTML = `🐾 <strong>${this.stray.dogData.name}</strong> trusts you! Marking Den safely until a kennel opens...`;
        this._finishTimer = setTimeout(() => {
          this._onComplete?.({ outcome: 'marked_den', preTrust: 50 });
        }, 900);
      } else {
        this.player.playAction('cheer', 1.4);
        this.strayVisitState = null;
        this._celebratingRescue = true;
        this._ui.hint.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;gap:10px;"><img class="breed-portrait" src="./portraits/${this.stray.dogData.breedId || 'scruffy_terrier'}.png" style="width:44px;height:44px;" /><span>🎉 <strong>New Friend: ${this.stray.dogData.name}!</strong> Slipping on the leash...</span></div>`;
        this._finishTimer = setTimeout(() => {
          this._onComplete?.({ outcome: 'rescued' });
        }, 1250);
      }
    } else if (this.startle >= 100) {
      this._done = true;
      this.spatialAudio?.playSoftError();
      this._ui.hint.innerHTML = `💨 ${this.stray.dogData.name} darted to a nearby bush—you can track them again!`;
      this._finishTimer = setTimeout(() => {
        this._onComplete?.({ outcome: 'spooked' });
      }, 950);
    }
  }

  _syncUI() {
    if (!this._ui.calmVal) return;
    this._ui.calmVal.textContent = `${Math.round(this.calm)}%`;
    this._ui.calmBar.style.width = `${Math.min(100, this.calm)}%`;
    this._ui.startleVal.textContent = `${Math.round(this.startle)}%`;
    this._ui.startleBar.style.width = `${Math.min(100, this.startle)}%`;

    if (this.moodPhase === 'curious') {
      this._ui.moodTag.className = 'tag good';
      this._ui.moodTag.textContent = '💚 Curious — Toss!';
      if (this._ui.moodBanner) {
        this._ui.moodBanner.className = 'mood-cue-banner curious';
        this._ui.moodBannerText.textContent = '💚 CURIOUS · Toss into the Green Ring!';
      }
      this.stray.rig.setStatusLabel('💚 Curious!', 'rgba(220, 248, 224, 0.96)');
      if (this.greenRing) {
        this.greenRing.material.color.setHex(0x5DB863);
        this.greenRing.material.opacity = 0.44;
      }
      if (this.moodHalo) this.moodHalo.material.color.setHex(0x6EE076);
      if (this.arcDotMat) this.arcDotMat.color.setHex(0xFAF6EC);
    } else {
      this._ui.moodTag.className = 'tag bad';
      this._ui.moodTag.textContent = '❗ Tense — Wait!';
      if (this._ui.moodBanner) {
        this._ui.moodBanner.className = 'mood-cue-banner tense';
        this._ui.moodBannerText.textContent = `❗ TENSE · Hold Toss — Wait or Use ${this.gameState.mentorDog.name} Calm!`;
      }
      this.stray.rig.setStatusLabel('❗ TENSE — WAIT!', 'rgba(255, 222, 218, 0.98)');
      if (this.greenRing) {
        this.greenRing.material.color.setHex(0xC96C52);
        this.greenRing.material.opacity = 0.2;
      }
      if (this.moodHalo) this.moodHalo.material.color.setHex(0xF04E42);
      if (this.arcDotMat) this.arcDotMat.color.setHex(0xFF9A8B);
    }

    const inv = this.gameState.inventory;
    const treatsLeft =
      (inv.chamomileChews || 0) + (inv.jerkyTreats || 0) + (inv.homemadeBiscuits || 0);
    const keyToss = this.touchMode ? '' : ' [Space]';
    const treatLabel = (inv.chamomileChews || 0) > 0 ? '🌼 Chamomile Chew' : '🦴 Toss Treat';
    if (this.moodPhase === 'tense') {
      this._ui.tossBtn.className = 'action-btn danger large';
      this._ui.tossBtn.textContent = `✋ Wait — Tense!${keyToss}`;
    } else {
      this._ui.tossBtn.className = 'action-btn primary large';
      this._ui.tossBtn.textContent =
        treatsLeft > 0 ? `${treatLabel} (${treatsLeft})${keyToss}` : `🦴 Pocket Crumb${keyToss}`;
    }

    const mName = this.gameState.mentorDog.name;
    const onCd = this.mentorCooldown > 0;
    const snackCount = this._forageSnackCount();

    this._ui.mentorToggle.disabled = onCd || this.showingTutorial;
    this._ui.mentorToggle.classList.toggle('coach-pulse', !onCd && !this.showingTutorial && this.moodPhase === 'tense');
    this._ui.mentorToggle.textContent = onCd
      ? `🐾 ${mName} Ready in ${Math.ceil(this.mentorCooldown)}s`
      : `🐾 ${mName} Calm ${this.mentorMenuOpen ? '▴' : '▾'}`;

    this._ui.mmPlaybow.disabled = onCd;
    this._ui.mmLiedown.disabled = onCd;
    this._ui.mmCircle.disabled = onCd;
    this._ui.mmSnack.disabled = onCd || snackCount <= 0;
    this._ui.mmSnackLabel.textContent = `🌼 Share Forage (${snackCount})`;
  }

  handleAction(actionName, payload) {
    if (this.showingTutorial) {
      if (actionName === 'space') {
        this._dismissTutorial();
        return true;
      }
      return true;
    }
    if (actionName === 'mentorCue') {
      this.useMentorMove('play_bow');
      return true;
    }
    if (actionName === 'digit') {
      if (payload === 1) this.useMentorMove('lie_down');
      else if (payload === 2) this.useMentorMove('scent_circle');
      else if (payload === 3) this.useMentorMove('share_snack');
      return true;
    }
    if (actionName === 'space') {
      this.tossTreat();
      return true;
    }
    if (actionName === 'canvasPointerDown') {
      this._dismissGesture();
      if (this.mentorMenuOpen) {
        this._toggleMentorMenu();
        return true;
      }
      if (payload && this._raycastAim(payload)) {
        this.draggingAim = true;
      }
      return true;
    }
    if (actionName === 'canvasPointerMove') {
      if (this.draggingAim && payload) {
        this._raycastAim(payload);
      }
      return true;
    }
    if (actionName === 'canvasPointerUp') {
      if (this.draggingAim) {
        this.draggingAim = false;
        this.tossTreat();
      }
      return true;
    }
    return false;
  }

  _raycastAim(pointerEvent) {
    const canvas = document.getElementById('game-canvas');
    if (!canvas) return false;
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((pointerEvent.clientX - rect.left) / rect.width) * 2 - 1,
      -((pointerEvent.clientY - rect.top) / rect.height) * 2 + 1
    );
    const rc = new THREE.Raycaster();
    rc.setFromCamera(ndc, this.cameraRig.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.strayBasePos.y);
    const hit = new THREE.Vector3();
    if (rc.ray.intersectPlane(plane, hit)) {
      const sp = this.strayBasePos;
      const dx = hit.x - sp.x;
      const dz = hit.z - sp.z;
      const d = Math.hypot(dx, dz);
      const clamped = Math.min(11.0, d);
      if (d > 0.01) {
        this.aimWorld.set(
          sp.x + (dx / d) * clamped,
          getTerrainHeight(hit.x, hit.z),
          sp.z + (dz / d) * clamped
        );
      }
      return true;
    }
    return false;
  }

  update(dt, input) {
    this._pulseTime += dt;

    // Live pulsing 3D Mood Halo & Spook Ring visual telegraph (always visible!)
    if (this.moodHalo) {
      const s =
        this.moodPhase === 'tense'
          ? 1.0 + Math.sin(this._pulseTime * 11) * 0.22
          : 1.0 + Math.sin(this._pulseTime * 4) * 0.08;
      this.moodHalo.scale.set(s, s, 1);
      this.moodHalo.position.x = this.stray.rig.rootGroup.position.x;
      this.moodHalo.position.z = this.stray.rig.rootGroup.position.z;
    }
    if (this.redRing) {
      this.redRing.material.opacity =
        this.moodPhase === 'tense'
          ? 0.44 + Math.sin(this._pulseTime * 10) * 0.16
          : 0.26;
    }

    if (this.showingTutorial) {
      if (this.reticle) this.reticle.visible = false;
      for (const d of this.arcDots) d.visible = false;
      updateDogRigAnimation(this.stray.rig, dt, { speed: 0, pose: 'curious', mood: 0.5 });
      return;
    }

    if (this.mentorCooldown > 0) {
      this.mentorCooldown = Math.max(0, this.mentorCooldown - dt);
      const sec = Math.ceil(this.mentorCooldown);
      if (sec !== this._lastCdSec) {
        this._lastCdSec = sec;
        this._syncUI();
      }
    }

    if (this.playBowActiveTimer > 0) {
      this.playBowActiveTimer -= dt;
      if (this.playBowActiveTimer <= 0) {
        this._updateRingGeometry(3.5, this.comfortOuter);
        this.dogAI.mentorOverridePose = 'curious';
      }
    }
    if (this.circleBuffTimer > 0) {
      this.circleBuffTimer -= dt;
      if (this.circleBuffTimer <= 0) {
        this._updateRingGeometry(this.spookRadius, 7.5);
        this.dogAI.mentorOverridePose = 'curious';
      }
    }

    if (!this._done) {
      this.moodTimer -= dt;
      if (this.moodTimer <= 0) {
        this.moodPhase = this.moodPhase === 'curious' ? 'tense' : 'curious';
        this.moodDuration = this.moodPhase === 'curious' ? 3.8 : 2.3;
        this.moodTimer = this.moodDuration;
        if (this.moodPhase === 'tense') {
          this.spatialAudio?.playMuddySigh();
        } else {
          this.spatialAudio?.playPop(640);
        }
        this._syncUI();
      }
      if (this._ui.moodBar) {
        const pct = Math.max(0, Math.min(100, (this.moodTimer / Math.max(0.1, this.moodDuration)) * 100));
        this._ui.moodBar.style.width = `${pct.toFixed(1)}%`;
      }
    }

    const mv = input.getMovementVector();
    if (Math.abs(mv.x) > 0.08 || Math.abs(mv.z) > 0.08) {
      this.aimWorld.x += mv.x * 7.5 * dt;
      this.aimWorld.z += mv.z * 7.5 * dt;
    } else if (!input.touchMode && input.pointerOverCanvas) {
      const hover = input.raycastPlaneY(this.cameraRig.camera, this.strayBasePos.y);
      if (hover) {
        const sp = this.strayBasePos;
        if (Math.hypot(hover.x - sp.x, hover.z - sp.z) < 12.5) {
          this.aimWorld.lerp(hover, Math.min(1, dt * 16));
        }
      }
    }

    const sp = this.strayBasePos;
    const adx = this.aimWorld.x - sp.x;
    const adz = this.aimWorld.z - sp.z;
    const ad = Math.hypot(adx, adz);
    if (ad > 11.0) {
      this.aimWorld.x = sp.x + (adx / ad) * 11.0;
      this.aimWorld.z = sp.z + (adz / ad) * 11.0;
    }
    this.aimWorld.y = getTerrainHeight(this.aimWorld.x, this.aimWorld.z);
    this.reticle.position.set(this.aimWorld.x, this.aimWorld.y + 0.14, this.aimWorld.z);

    const inComfort = ad >= this.spookRadius && ad <= this.comfortOuter;
    this.reticle.material.color.setHex(
      ad < this.spookRadius ? 0xD9574A : inComfort ? 0x77E07B : 0xFFDF78
    );

    const start = this.player.position.clone().add(new THREE.Vector3(0, 1.3, 0));
    for (let i = 0; i < this.arcDots.length; i++) {
      const u = (i + 1) / this.arcDots.length;
      const lx = start.x + (this.aimWorld.x - start.x) * u;
      const lz = start.z + (this.aimWorld.z - start.z) * u;
      const ly = start.y + (this.aimWorld.y - start.y) * u + Math.sin(u * Math.PI) * 3.1;
      this.arcDots[i].position.set(lx, ly, lz);
    }

    if (this.activeTreat) {
      this.activeTreat.t += dt / this.activeTreat.duration;
      const u = Math.min(1, this.activeTreat.t);
      const { start: s, end: e, treatType } = this.activeTreat;
      this.treatMesh.position.set(
        s.x + (e.x - s.x) * u,
        s.y + (e.y - s.y) * u + Math.sin(u * Math.PI) * 3.1,
        s.z + (e.z - s.z) * u
      );
      this.treatMesh.rotation.x += dt * 8;
      if (u >= 1) {
        const landPos = e.clone();
        this.treatMesh.position.copy(landPos);
        this.treatMesh.rotation.x = 0;
        this.activeTreat = null;
        this._evaluateLanding(landPos, treatType);
      }
    }

    const rigPos = this.stray.rig.rootGroup.position;
    if (this.strayVisitState) {
      const vs = this.strayVisitState;
      if (vs.phase === 'to_treat') {
        const dx = vs.targetPos.x - rigPos.x;
        const dz = vs.targetPos.z - rigPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.75) {
          const step = Math.min(dist, 5.2 * dt);
          rigPos.x += (dx / dist) * step;
          rigPos.z += (dz / dist) * step;
          rigPos.y = getTerrainHeight(rigPos.x, rigPos.z);
          this.stray.rig.rootGroup.rotation.y = Math.atan2(dx, dz);
          updateDogRigAnimation(this.stray.rig, dt, { speed: 5.2, pose: 'trot', mood: 0.85 });
        } else {
          vs.phase = 'eat';
          vs.timer = 0.55;
          this.treatMesh.visible = false;
          this.spatialAudio?.playPop(740);
        }
      } else if (vs.phase === 'eat') {
        vs.timer -= dt;
        updateDogRigAnimation(this.stray.rig, dt, { speed: 0, pose: 'play_bow', mood: 0.95 });
        if (vs.timer <= 0) vs.phase = 'return';
      } else if (vs.phase === 'return') {
        const dx = sp.x - rigPos.x;
        const dz = sp.z - rigPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.35) {
          const step = Math.min(dist, 4.6 * dt);
          rigPos.x += (dx / dist) * step;
          rigPos.z += (dz / dist) * step;
          rigPos.y = getTerrainHeight(rigPos.x, rigPos.z);
          this.stray.rig.rootGroup.rotation.y = Math.atan2(dx, dz);
          updateDogRigAnimation(this.stray.rig, dt, { speed: 4.6, pose: 'trot', mood: 0.75 });
        } else {
          rigPos.copy(sp);
          this.strayVisitState = null;
        }
      }
    } else {
      const yaw = Math.atan2(this.player.position.x - rigPos.x, this.player.position.z - rigPos.z);
      this.stray.rig.rootGroup.rotation.y = yaw;
      updateDogRigAnimation(this.stray.rig, dt, {
        speed: 0,
        pose: this._celebratingRescue ? 'happy_hop' : this.moodPhase === 'tense' ? 'tense' : 'curious',
        mood: this._celebratingRescue ? 1.0 : Math.max(0.2, this.calm / 100)
      });
    }
  }

  onCancel() {
    this._onComplete?.({ outcome: 'cancelled' });
  }

  unmount() {
    clearTimeout(this._finishTimer);
    this.player.stopAction();
    this.stray.rig.rootGroup.position.copy(this.strayBasePos);
    this.stray.rig.setStatusLabel('');
    this.scene.remove(this.worldGroup);
    this.worldGroup.traverse((obj) => {
      if (obj.isMesh) {
        obj.geometry?.dispose?.();
        obj.material?.dispose?.();
      }
    });
    this.dogAI.mentorOverridePose = null;
    this.dogAI.mentorTargetPos = null;
  }
}
