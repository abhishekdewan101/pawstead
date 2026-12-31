import * as THREE from 'three';
import { LANDMARKS, getTerrainHeight } from '../world/WorldCoords.js';

/**
 * 2. SCRUB, PLUCK & DODGE (Wash Tub Grooming)
 * - Dynamic breed-aware tub elevation so small dogs (Corgi, Pug, Terrier) sit cleanly above the tub rim!
 * - 3D-projected mud & burr coordinates with minimum screen separation (zero piling up on mobile landscape!)
 * - Distance-normalized scrub speed (60Hz touch feels identical to 240Hz desktop mouse)
 * - Window-captured burr drag with visible outward pull translation & squirm feedback
 * - Non-occluding shake alert + safe completion timer cleanup
 */
export class ScrubPluckDodgeMiniGame {
  constructor(ctx) {
    this.cameraRig = ctx.cameraRig;
    this.spatialAudio = ctx.spatialAudio;
    this.feedbackFX = ctx.feedbackFX;
    this.dogAI = ctx.dogAI;
    this.dogEnt = ctx.dogEnt;
    this.gameState = ctx.gameState || null;
    this.hasDeluxeTub = ctx.hasDeluxeTub;
    this.touchMode = ctx.touchMode;

    this.showingTutorial = this.gameState ? !this.gameState.bathTaught : false;
    this.phase = 'scrub';
    this.mudSpots = [];
    this.burrs = [];
    this.activeBurr = null;
    this.activeBurrPointerId = null;
    this._squirmTimer = null;
    this.shakesRemaining = 2;
    this.shakeState = 'wait';
    this.shakeDuration = 1.05;
    this.shakeTimer = this.shakeDuration;
    this.blocksHit = 0;
    this._scrubSoundCd = 0;
    this._lastScrubPos = null;
    this._finishTimer = null;
    this._onComplete = null;
  }

  mount(container, onComplete) {
    this._onComplete = onComplete;
    const w = LANDMARKS.washTub;
    const y = getTerrainHeight(w.x, w.z);

    // Raise dog dynamically by breed legLength so EVERY breed's torso + ears sit clearly above tub rim (y + 1.15)!
    const legLen = this.dogEnt.rig.breedConfig?.legLength || 0.45;
    const tubLift = Math.max(0.84, 1.18 - legLen * 0.55);
    this.dogEnt.overridePos = new THREE.Vector3(w.x, y + tubLift, w.z);
    this.dogEnt.yaw = 0.28;
    this.dogEnt.overridePose = 'idle';

    this.cameraRig.setMiniGameOverride(
      new THREE.Vector3(w.x + 1.7, y + 3.25, w.z + 4.35),
      new THREE.Vector3(w.x, y + 1.45, w.z)
    );

    this._buildUI(container);
    if (!this.showingTutorial) {
      this._spawnMudPhase();
    }
  }

  _dismissTutorial() {
    if (!this.showingTutorial) return;
    this.showingTutorial = false;
    if (this.gameState) this.gameState.bathTaught = true;
    this.tutCard?.remove();
    this.tutBackdrop?.remove();
    this.gestureEl?.classList.remove('hidden');
    this.spatialAudio?.playPop(640);
    this._spawnMudPhase();
  }

  _buildUI(container) {
    const towelLabel = this.touchMode
      ? '🛡️ Raise Towel Shield!'
      : '🛡️ Raise Towel Shield! [Space]';

    container.innerHTML = `
      <div class="mg-top-bar">
        <div class="mg-panel" style="display:flex;align-items:center;gap:10px;">
          <img class="breed-portrait" src="./portraits/${this.dogEnt.dog.breedId || 'scruffy_terrier'}.png" alt="${this.dogEnt.dog.name}" />
          <div>
            <h3 class="mg-title" id="bath-title">🫧 Bath Time — ${this.dogEnt.dog.name}</h3>
            <p class="mg-sub" id="bath-sub">Step 1/3: Swipe over all 5 mud spots to lather suds!</p>
          </div>
        </div>
        <button class="action-btn danger" id="bath-cancel" type="button">✕ Exit</button>
      </div>

      <div style="display:flex;justify-content:center;pointer-events:none;">
        <div class="mood-cue-banner curious hidden" id="bath-cue-banner">
          <div class="mood-cue-text" id="bath-cue-text">🫧 Rinsing...</div>
          <div class="mood-cue-bar-wrap"><div class="mood-cue-bar" id="bath-cue-bar" style="width:100%;"></div></div>
        </div>
      </div>

      <div class="bath-stage" id="bath-stage"></div>
      <div class="gesture-hint ${this.showingTutorial ? 'hidden' : ''}" id="bath-gesture"><span class="gesture-hand swipe">🧽</span> Swipe Mud!</div>

      ${
        this.showingTutorial
          ? `<div class="onboarding-backdrop" id="bath-tut-backdrop"></div>
             <div class="onboarding-card rt-tutorial-card" id="bath-tut-card">
              <button class="card-close-x" id="bath-tut-x" type="button" aria-label="Close">✕</button>
              <img class="breed-portrait lg" src="./portraits/${this.dogEnt.dog.breedId || 'scruffy_terrier'}.png" alt="${this.dogEnt.dog.name}" />
              <div class="onboarding-body">
                <h3>🫧 How Bath Time Works!</h3>
                <div class="cue-compare-row bath-3">
                  <div class="cue-box good"><strong>🟤 1. Scrub Mud</strong><span>Swipe all 5 spots!</span></div>
                  <div class="cue-box warn"><strong>✳ 2. Slow Burrs</strong><span>Grab & pull gently!</span></div>
                  <div class="cue-box info"><strong>🛡️ 3. Towel Shield</strong><span>Tap ONLY on green 💦 SHAKE!</span></div>
                </div>
              </div>
              <button class="action-btn primary large" id="bath-tut-go" type="button">🫧 Start Bath!</button>
            </div>`
          : ''
      }

      <div style="display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:auto;">
        <div class="bath-shake-pill hidden" id="bath-shake-pill"></div>
        <div class="mg-bottom-controls">
          <button class="action-btn primary large hidden" id="bath-towel-btn" type="button">${towelLabel}</button>
        </div>
      </div>
    `;

    this.stageEl = container.querySelector('#bath-stage');
    this.gestureEl = container.querySelector('#bath-gesture');
    this.tutCard = container.querySelector('#bath-tut-card');
    this.tutBackdrop = container.querySelector('#bath-tut-backdrop');
    this.cueBanner = container.querySelector('#bath-cue-banner');
    this.cueText = container.querySelector('#bath-cue-text');
    this.cueBar = container.querySelector('#bath-cue-bar');
    this.titleEl = container.querySelector('#bath-title');
    this.subEl = container.querySelector('#bath-sub');
    this.shakePill = container.querySelector('#bath-shake-pill');
    this.towelBtn = container.querySelector('#bath-towel-btn');

    container.querySelector('#bath-cancel').addEventListener('click', () => this.onCancel());
    container.querySelector('#bath-tut-go')?.addEventListener('click', () => this._dismissTutorial());
    container.querySelector('#bath-tut-x')?.addEventListener('click', () => this._dismissTutorial());
    container.querySelector('#bath-tut-backdrop')?.addEventListener('click', () => this._dismissTutorial());
    this.towelBtn.addEventListener('click', () => this._triggerTowelShield());

    this._onPointerMove = (e) => {
      if (this.showingTutorial) return;
      if (this.phase === 'scrub') {
        this._handleScrubMove(e.clientX, e.clientY);
      } else if (
        this.phase === 'burrs' &&
        this.activeBurr &&
        (this.activeBurrPointerId === null || e.pointerId === this.activeBurrPointerId)
      ) {
        this._handleBurrMove(e.clientX, e.clientY);
      }
    };
    this._onPointerUp = (e) => {
      this._lastScrubPos = null;
      if (
        this.activeBurr &&
        (this.activeBurrPointerId === null || !e || e.pointerId === this.activeBurrPointerId)
      ) {
        this.activeBurr.el.classList.remove('pulling', 'too-fast');
        this.activeBurr.pullOffsetX = 0;
        this.activeBurr.pullOffsetY = 0;
        this.activeBurr = null;
        this.activeBurrPointerId = null;
      }
    };

    this.stageEl.addEventListener('pointerdown', (e) => {
      if (this.showingTutorial) return;
      if (this.phase === 'scrub') {
        this._lastScrubPos = { x: e.clientX, y: e.clientY };
        this._handleScrubMove(e.clientX, e.clientY, 16);
      }
    });
    window.addEventListener('pointermove', this._onPointerMove, { passive: true });
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);
  }

  _projectToStage(localOffset) {
    const stageRect = this.stageEl.getBoundingClientRect();
    const canvasRect = document.getElementById('game-canvas').getBoundingClientRect();
    const worldPos = this.dogEnt.rig.rootGroup.position.clone().add(localOffset);
    worldPos.project(this.cameraRig.camera);
    const sx = ((worldPos.x + 1) * 0.5) * canvasRect.width + canvasRect.left - stageRect.left;
    const sy = ((-worldPos.y + 1) * 0.5) * canvasRect.height + canvasRect.top - stageRect.top;
    return {
      x: Math.max(36, Math.min(stageRect.width - 36, sx)),
      y: Math.max(30, Math.min(stageRect.height - 30, sy))
    };
  }

  _spawnMudPhase() {
    this.phase = 'scrub';
    this.stageEl.innerHTML = '';
    const [bLen, bH, bW] = this.dogEnt.rig.breedConfig.bodyScale;
    const torsoY = this.dogEnt.rig.breedConfig.legLength + bH * 0.55;

    // 5 spread 3D offsets around the dog's torso & head so they stay cleanly separated even on 375px-tall phones!
    const anchors = [
      new THREE.Vector3(-bW * 0.9, torsoY + 0.15, bLen * 0.2),
      new THREE.Vector3(0, torsoY + bH * 0.85, 0.05),
      new THREE.Vector3(bW * 0.95, torsoY + 0.12, -bLen * 0.15),
      new THREE.Vector3(-bW * 0.55, torsoY - 0.35, -bLen * 0.35),
      new THREE.Vector3(bW * 0.6, torsoY - 0.32, bLen * 0.35)
    ];

    this.mudSpots = anchors.map((offset, i) => {
      const el = document.createElement('div');
      el.className = 'bath-target bath-mud';
      el.textContent = '🟤';
      this.stageEl.appendChild(el);
      return { id: i, el, offset, progress: 0, clean: false };
    });
    this._syncProjectedTargets();
  }

  _syncProjectedTargets() {
    if (!this.stageEl) return;
    const rect = this.stageEl.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    if (this.phase === 'scrub') {
      // Spread out slightly on compact screens so touch targets never stack
      const spreadScale = rect.height < 260 ? 1.35 : 1.05;
      const center = this._projectToStage(new THREE.Vector3(0, 0.9, 0));
      for (const spot of this.mudSpots) {
        const p = this._projectToStage(spot.offset);
        const px = Math.max(38, Math.min(rect.width - 38, center.x + (p.x - center.x) * spreadScale));
        const py = Math.max(32, Math.min(rect.height - 32, center.y + (p.y - center.y) * spreadScale));
        spot.el.style.left = `${px}px`;
        spot.el.style.top = `${py}px`;
      }
    } else if (this.phase === 'burrs') {
      for (const b of this.burrs) {
        if (b.removed) continue;
        const p = this._projectToStage(b.offset);
        b.el.style.left = `${p.x + (b.pullOffsetX || 0)}px`;
        b.el.style.top = `${p.y + (b.pullOffsetY || 0)}px`;
      }
    }
  }

  _handleScrubMove(clientX, clientY, forcedDist = null) {
    let moveDist = forcedDist;
    if (moveDist === null) {
      if (this._lastScrubPos) {
        moveDist = Math.hypot(clientX - this._lastScrubPos.x, clientY - this._lastScrubPos.y);
      } else {
        moveDist = 8;
      }
      this._lastScrubPos = { x: clientX, y: clientY };
    }
    if (moveDist < 2) return;

    const scrubBoost = this.hasDeluxeTub ? 1.45 : 1.0;
    const hitRadius = this.hasDeluxeTub ? 58 : 48;
    // Distance-normalized progress so 60Hz phone touch matches 240Hz desktop mouse!
    const deltaProg = Math.min(34, moveDist * 0.85 * scrubBoost);
    if (this.gestureEl && moveDist > 12) {
      this.gestureEl.remove();
      this.gestureEl = null;
    }

    let cleanCount = 0;
    for (const spot of this.mudSpots) {
      if (spot.clean) {
        cleanCount++;
        continue;
      }
      const r = spot.el.getBoundingClientRect();
      const cx = r.left + r.width * 0.5;
      const cy = r.top + r.height * 0.5;
      if (Math.hypot(clientX - cx, clientY - cy) < hitRadius) {
        if (this.gestureEl) {
          this.gestureEl.remove();
          this.gestureEl = null;
        }
        spot.progress = Math.min(100, spot.progress + deltaProg);
        spot.el.style.transform = `translate(-50%, -50%) scale(${1 + (spot.progress / 100) * 0.16})`;
        if (this._scrubSoundCd <= 0) {
          this.spatialAudio?.playScrub(0.6);
          this._scrubSoundCd = 0.08;
        }
        if (spot.progress >= 100) {
          spot.clean = true;
          spot.el.classList.add('sudsy');
          spot.el.textContent = '🫧';
          this.spatialAudio?.playPop(680);
          this.feedbackFX?.spawnBurst(this.dogEnt.rig.rootGroup.position, 0xD8F2FF, 5, 1.4);
          cleanCount++;
        }
      }
    }

    if (cleanCount >= this.mudSpots.length) {
      this.dogEnt.rig.setMuddy(false);
      this._startBurrPhase();
    }
  }

  _startBurrPhase() {
    this.phase = 'burrs';
    this.subEl.textContent =
      'Step 2/3: Grab & SLOWLY pull each green burr outward! Pulling too fast makes them squirm.';
    this.stageEl.innerHTML = '';
    if (this.cueBanner) {
      this.cueBanner.className = 'mood-cue-banner curious';
      this.cueText.textContent = '🐢 Grab Burr & Pull SLOWLY Outward!';
      this.cueBar.style.width = '100%';
    }
    if (this.gestureEl) {
      this.gestureEl.innerHTML = '<span class="gesture-hand swipe">🤏</span> Pull Burr Slowly!';
      this.gestureEl.classList.remove('hidden');
    }

    const [bLen, bH, bW] = this.dogEnt.rig.breedConfig.bodyScale;
    const torsoY = this.dogEnt.rig.breedConfig.legLength + bH * 0.55;
    const anchors = [
      new THREE.Vector3(-bW * 0.75, torsoY + 0.18, bLen * 0.12),
      new THREE.Vector3(bW * 0.8, torsoY + 0.08, -bLen * 0.2)
    ];

    this.burrs = anchors.map((offset, i) => {
      const el = document.createElement('div');
      el.className = 'bath-target bath-burr';
      el.textContent = '✳';
      this.stageEl.appendChild(el);

      const burr = {
        id: i,
        el,
        offset,
        progress: 0,
        removed: false,
        pullOffsetX: 0,
        pullOffsetY: 0,
        lastX: 0,
        lastY: 0,
        lastTime: 0
      };

      el.addEventListener('pointerdown', (e) => {
        if (burr.removed) return;
        e.preventDefault();
        e.stopPropagation();
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        this.activeBurr = burr;
        this.activeBurrPointerId = e.pointerId;
        burr.lastX = e.clientX;
        burr.lastY = e.clientY;
        burr.lastTime = performance.now();
        el.classList.add('pulling');
      });
      return burr;
    });
    this._syncProjectedTargets();
  }

  _handleBurrMove(clientX, clientY) {
    const b = this.activeBurr;
    if (!b || b.removed) return;
    const now = performance.now();
    const dt = Math.max(0.014, (now - b.lastTime) / 1000);
    const dx = clientX - b.lastX;
    const dy = clientY - b.lastY;
    const dist = Math.hypot(dx, dy);
    const vel = dist / dt;
    b.lastX = clientX;
    b.lastY = clientY;
    b.lastTime = now;

    const maxGentleVel = this.hasDeluxeTub ? 420 : 310;
    if (vel > maxGentleVel && dist > 6) {
      b.progress = Math.max(0, b.progress - 24);
      b.pullOffsetX *= 0.3;
      b.pullOffsetY *= 0.3;
      b.el.classList.add('too-fast');
      this.dogEnt.overridePose = 'squirm';
      this.spatialAudio?.playSoftError();
      this.subEl.textContent = '😬 Too fast! Slide gently and slowly so the burr pops right out.';
      if (this.cueBanner) {
        this.cueBanner.className = 'mood-cue-banner tense';
        this.cueText.textContent = '⚡ TOO FAST! Slide Gently & Slowly!';
      }
      clearTimeout(this._squirmTimer);
      this._squirmTimer = setTimeout(() => {
        if (this.dogEnt.overridePose === 'squirm') this.dogEnt.overridePose = 'idle';
        b.el.classList.remove('too-fast');
        if (this.phase === 'burrs' && this.cueBanner) {
          this.cueBanner.className = 'mood-cue-banner curious';
          this.cueText.textContent = '🐢 Gentle Pull — Keep Going!';
        }
      }, 360);
    } else if (dist > 1.2) {
      if (this.gestureEl) {
        this.gestureEl.classList.add('hidden');
      }
      b.progress = Math.min(100, b.progress + dist * 0.8);
      b.pullOffsetX = Math.max(-42, Math.min(42, b.pullOffsetX + dx * 0.45));
      b.pullOffsetY = Math.max(-42, Math.min(42, b.pullOffsetY + dy * 0.45));
      b.el.textContent = `${Math.round(b.progress)}%`;
      if (this.cueBanner && this.phase === 'burrs') {
        this.cueBanner.className = 'mood-cue-banner curious';
        this.cueText.textContent = `🐢 Gentle Pull ✓ (${Math.round(b.progress)}%)`;
        this.cueBar.style.width = `${Math.round(b.progress)}%`;
      }
      if (b.progress >= 100) {
        b.removed = true;
        b.el.remove();
        this.activeBurr = null;
        this.activeBurrPointerId = null;
        this.spatialAudio?.playChime([659.25, 880], 0.06);
        this.feedbackFX?.spawnBurst(this.dogEnt.rig.rootGroup.position, 0x77E07B, 7, 1.5);
        if (this.burrs.every((x) => x.removed)) {
          this._startRinsePhase();
        }
      }
    }
  }

  _startRinsePhase() {
    this.phase = 'rinse';
    this.stageEl.innerHTML = '';
    this.gestureEl?.classList.add('hidden');
    this.towelBtn.classList.remove('hidden', 'coach-pulse', 'primary');
    this.towelBtn.classList.add('amber');
    this.towelBtn.disabled = false;
    this.towelBtn.textContent = '⏳ Wait for Wet Shake...';
    this.subEl.textContent =
      'Step 3/3: Wait for the dog’s ears to twitch, then tap Towel Shield right on the GREEN SHAKE cue!';
    if (this.cueBanner) {
      this.cueBanner.className = 'mood-cue-banner wait';
      this.cueText.textContent = '🫧 Rinsing... Hold Your Towel!';
      this.cueBar.style.width = '100%';
    }
    this.spatialAudio?.playSplash();
    this.shakesRemaining = 2;
    this.shakeState = 'wait';
    this.shakeDuration = 1.05;
    this.shakeTimer = this.shakeDuration;
  }

  _triggerTowelShield() {
    if (this.phase !== 'rinse') return;
    if (this.shakeState === 'window' || (this.shakeState === 'telegraph' && this.shakeTimer < 0.25)) {
      this.blocksHit++;
      this.towelBtn.classList.remove('coach-pulse');
      this.spatialAudio?.playChime([523.25, 783.99, 1046.5], 0.06);
      this.feedbackFX?.spawnBurst(this.dogEnt.rig.rootGroup.position, 0xFFCF70, 10, 2.0);
      this.dogEnt.rig.setStatusLabel('🛡️ Blocked!', 'rgba(220, 248, 224, 0.96)');
      if (this.cueBanner) {
        this.cueBanner.className = 'mood-cue-banner curious';
        this.cueText.textContent = '🛡️ PERFECT TOWEL BLOCK! Sparkling Clean!';
        this.cueBar.style.width = '100%';
      }
      this._showShakePill('🛡️ Perfect Towel Block!');
      this._advanceShake();
    } else if (this.shakeState === 'telegraph' || this.shakeState === 'wait') {
      this.spatialAudio?.playSoftError();
      if (this.cueBanner) {
        this.cueBanner.className = 'mood-cue-banner tense';
        this.cueText.textContent = '⏳ Too Early! Wait for GREEN 💦 SHAKE NOW!';
      }
      this._showShakePill('⏳ Wait for the GREEN 💦 SHAKE cue!');
    }
  }

  _showShakePill(text) {
    if (!this.shakePill) return;
    if (!text) {
      this.shakePill.classList.add('hidden');
      return;
    }
    this.shakePill.textContent = text;
    this.shakePill.classList.remove('hidden');
  }

  _advanceShake() {
    this.shakesRemaining--;
    this.dogEnt.overridePose = 'idle';
    if (this.shakesRemaining <= 0) {
      this.phase = 'done';
      this.towelBtn.classList.add('hidden');
      const bonus = this.blocksHit >= 2;
      this._showShakePill(
        bonus ? '✨ Sparkling Clean! (+15% Bonus Wellness!)' : '🫧 Clean & Fluffy!'
      );
      this._finishTimer = setTimeout(() => {
        this._onComplete?.({
          completed: true,
          sparklingBonus: bonus,
          blocksHit: this.blocksHit
        });
      }, 900);
    } else {
      this.shakeState = 'cooldown';
      this.shakeDuration = 1.0;
      this.shakeTimer = this.shakeDuration;
      this.towelBtn.classList.remove('coach-pulse', 'primary');
      this.towelBtn.classList.add('amber');
      this.towelBtn.textContent = '⏳ Wait for Next Shake...';
    }
  }

  handleAction(actionName) {
    if (actionName === 'space') {
      if (this.showingTutorial) {
        this._dismissTutorial();
        return true;
      }
      if (this.phase === 'rinse') {
        this._triggerTowelShield();
        return true;
      }
    }
    return false;
  }

  update(dt) {
    if (this._scrubSoundCd > 0) this._scrubSoundCd -= dt;
    if (this.showingTutorial) return;
    if (this.phase === 'scrub' || this.phase === 'burrs') {
      this._syncProjectedTargets();
    }

    if (this.phase === 'rinse') {
      this.shakeTimer -= dt;
      if (this.cueBar && this.shakeDuration > 0 && this.shakeState !== 'cooldown') {
        const pct = Math.max(0, Math.min(100, (this.shakeTimer / this.shakeDuration) * 100));
        this.cueBar.style.width = `${pct.toFixed(1)}%`;
      }

      if (this.shakeState === 'wait' && this.shakeTimer <= 0) {
        this.shakeState = 'telegraph';
        this.shakeDuration = 0.85;
        this.shakeTimer = this.shakeDuration;
        this.dogEnt.overridePose = 'shake_telegraph';
        this.dogEnt.rig.setStatusLabel('👀 Ears Twitch!', 'rgba(255, 240, 192, 0.96)');
        this.spatialAudio?.playPop(420);
        if (this.cueBanner) {
          this.cueBanner.className = 'mood-cue-banner warn';
          this.cueText.textContent = '👀 EARS TWITCHING... GET READY!';
        }
        this.towelBtn.textContent = '👀 Get Ready...';
        this._showShakePill('👀 Ear-Twitch Telegraph — Get Ready!');
      } else if (this.shakeState === 'telegraph' && this.shakeTimer <= 0) {
        this.shakeState = 'window';
        this.shakeDuration = this.hasDeluxeTub ? 0.98 : 0.82;
        this.shakeTimer = this.shakeDuration;
        this.dogEnt.rig.setStatusLabel('💦 SHAKE NOW!', 'rgba(218, 252, 222, 0.98)');
        this.spatialAudio?.playSplash();
        if (this.cueBanner) {
          this.cueBanner.className = 'mood-cue-banner curious';
          this.cueText.textContent = '🛡️ WET SHAKE NOW!! TAP TOWEL SHIELD!';
        }
        this.towelBtn.classList.remove('amber');
        this.towelBtn.classList.add('primary', 'coach-pulse');
        this.towelBtn.textContent = this.touchMode
          ? '🛡️ TAP TOWEL SHIELD NOW!!'
          : '🛡️ RAISE TOWEL SHIELD! [Space]';
        this._showShakePill('💦 WET SHAKE! Tap Towel Shield NOW!');
      } else if (this.shakeState === 'window' && this.shakeTimer <= 0) {
        this.towelBtn.classList.remove('coach-pulse', 'primary');
        this.towelBtn.classList.add('amber');
        this.cameraRig.triggerShake(0.22, 0.22);
        this.spatialAudio?.playSplash();
        this.dogEnt.rig.setStatusLabel('💦 Splash!', 'rgba(220, 240, 255, 0.96)');
        if (this.cueBanner) {
          this.cueBanner.className = 'mood-cue-banner tense';
          this.cueText.textContent = '💦 Splashed! Watch for the next shake!';
        }
        this._showShakePill('💦 Whoa—Splashed! Still getting clean!');
        this._advanceShake();
      } else if (this.shakeState === 'cooldown' && this.shakeTimer <= 0) {
        this._showShakePill('');
        this.dogEnt.rig.setStatusLabel('');
        if (this.cueBanner) {
          this.cueBanner.className = 'mood-cue-banner wait';
          this.cueText.textContent = '🫧 Rinsing... Hold Your Towel!';
        }
        this.shakeState = 'wait';
        this.shakeDuration = 0.85;
        this.shakeTimer = this.shakeDuration;
      }
    }
  }

  onCancel() {
    this._onComplete?.({ completed: false });
  }

  unmount() {
    clearTimeout(this._finishTimer);
    clearTimeout(this._squirmTimer);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerUp);
    this.dogEnt.overridePos = null;
    this.dogEnt.overridePose = null;
    this.dogEnt.rig.setStatusLabel('');
    // Step dog cleanly out onto dry grass beside the Wash Tub so it never remains stuck inside tub collider!
    const w = LANDMARKS.washTub;
    const outX = w.x + 2.6;
    const outZ = w.z - 1.2;
    this.dogEnt.rig.rootGroup.position.set(outX, getTerrainHeight(outX, outZ), outZ);
  }
}
