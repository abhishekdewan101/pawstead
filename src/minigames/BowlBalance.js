import * as THREE from 'three';
import { LANDMARKS, getTerrainHeight } from '../world/WorldCoords.js';

/**
 * 3. BOWL BALANCE (Meal Prep Bench & Dietary Toppers)
 * - Fixed dedicated buttonPouring + setPointerCapture so Mouse, Touch & Space all pour smoothly!
 * - 0.25s post-lock cooldown prevents accidental double-tap Space serving.
 * - Mobile-landscape-aware camera framing keeps the 3D tipping brass balance scale clearly visible!
 */
export class BowlBalanceMiniGame {
  constructor(ctx) {
    this.cameraRig = ctx.cameraRig;
    this.buildingFactory = ctx.buildingFactory;
    this.spatialAudio = ctx.spatialAudio;
    this.feedbackFX = ctx.feedbackFX;
    this.gameState = ctx.gameState;
    this.dog = ctx.dog;
    this.breed = ctx.breed;
    this.personality = ctx.personality;
    this.isBatchMode = ctx.isBatchMode;
    this.touchMode = ctx.touchMode;

    this.targetGrams = this.isBatchMode ? 180 : this.breed?.targetMealGrams || 110;
    this.maxGrams = Math.round(this.targetGrams * 1.65);
    this.currentGrams = 0;

    this.buttonPouring = false;
    this.pourPointerId = null;
    this.spacePouring = false;
    this.pourLocked = false;
    this.lockCooldown = 0;
    this.balancedPour = false;

    this.scaleAngle = -0.34;
    this.scaleVel = 0;
    this.selectedToppers = new Set();
    this._tickSound = 0;
    this._onComplete = null;
  }

  mount(container, onComplete) {
    this._onComplete = onComplete;
    const w = LANDMARKS.mealBench;
    const y = getTerrainHeight(w.x, w.z);

    // On short landscape screens, aim slightly lower so the 3D brass scale sits in the upper half above the gauge!
    const compact = window.innerHeight < 500;
    this.cameraRig.setMiniGameOverride(
      new THREE.Vector3(w.x + 0.35, y + (compact ? 2.95 : 3.2), w.z + (compact ? 4.6 : 4.1)),
      new THREE.Vector3(w.x, y + (compact ? 1.15 : 1.55), w.z)
    );

    this._buildUI(container);
    this._updateGaugeUI();
  }

  _buildUI(container) {
    const quirkHint = this.isBatchMode
      ? 'Pack Batch Gourmet Prep! One balanced pour boosts the whole pack!'
      : `${this.dog.name} (${this.breed.name}, target ${this.targetGrams}g) — Loves <strong>${this._topperName(this.personality?.preferredTopper)}</strong>`;

    const greenLowPct = ((this.targetGrams * 0.88) / this.maxGrams) * 100;
    const greenWidthPct = ((this.targetGrams * 0.24) / this.maxGrams) * 100;

    const inv = this.gameState.inventory;
    // If kibble === 0, reserve 1 biscuit for the meal base so player can't double-spend it as topper!
    const availableBiscuitToppers =
      inv.kibble <= 0 ? Math.max(0, inv.homemadeBiscuits - 1) : inv.homemadeBiscuits;

    const pourLabel = this.touchMode
      ? '🥣 HOLD to Pour Kibble'
      : '🥣 HOLD to Pour Kibble [Space]';

    container.innerHTML = `
      <div class="mg-top-bar">
        <div class="mg-panel">
          <h3 class="mg-title">⚖️ Bowl Balance — ${this.isBatchMode ? 'Pack Batch Meal' : this.dog.name}</h3>
          <p class="mg-sub">${quirkHint}</p>
        </div>
        <button class="action-btn danger" id="bb-cancel" type="button">✕ Exit</button>
      </div>

      <div style="flex:1;pointer-events:none;position:relative;">
        <div class="gesture-hint" id="bb-gesture"><span class="gesture-hand pulse">👇</span> Hold Pour → Release in Green!</div>
      </div>

      <div class="mg-panel scale-gauge-card">
        <div class="meter-label">
          <span>Poured: <strong id="bb-grams">0g</strong> / ${this.targetGrams}g</span>
          <span id="bb-status">Hold Pour & Release in Green Zone!</span>
        </div>
        <div class="scale-track">
          <div class="scale-green-zone" style="left:${greenLowPct}%;width:${greenWidthPct}%;"></div>
          <div class="scale-needle" id="bb-needle" style="left:0%;"></div>
        </div>

        <div class="topper-grid">
          <button class="topper-btn" id="bb-top-1" data-top="berries" type="button" ${inv.berries <= 0 ? 'disabled' : ''}>
            <span>${this.touchMode ? '' : '[1] '}🫐 Berries (${inv.berries})</span>
            <small>+1 Focus</small>
          </button>
          <button class="topper-btn" id="bb-top-2" data-top="herbs" type="button" ${inv.herbs <= 0 ? 'disabled' : ''}>
            <span>${this.touchMode ? '' : '[2] '}🌿 Herbs (${inv.herbs})</span>
            <small>Belly +20%</small>
          </button>
          <button class="topper-btn" id="bb-top-3" data-top="homemadeBiscuits" type="button" ${availableBiscuitToppers <= 0 ? 'disabled' : ''}>
            <span>${this.touchMode ? '' : '[3] '}🍪 Biscuit (${availableBiscuitToppers})</span>
            <small>Trust +15%</small>
          </button>
        </div>

        <div class="mg-bottom-controls" style="margin-top:8px;">
          <button class="action-btn amber large" id="bb-pour" type="button">${pourLabel}</button>
          <button class="action-btn primary large hidden" id="bb-serve" type="button">✓ Serve Meal!</button>
        </div>
      </div>
    `;

    this.gramsEl = container.querySelector('#bb-grams');
    this.statusEl = container.querySelector('#bb-status');
    this.needleEl = container.querySelector('#bb-needle');
    this.pourBtn = container.querySelector('#bb-pour');
    this.gestureEl = container.querySelector('#bb-gesture');
    this.serveBtn = container.querySelector('#bb-serve');

    container.querySelector('#bb-cancel').addEventListener('click', () => this.onCancel());
    this.serveBtn.addEventListener('click', () => this._serveMeal());

    this.pourBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.pourLocked) return;
      try {
        this.pourBtn.setPointerCapture(e.pointerId);
      } catch {
        // ignore if unsupported
      }
      this.pourPointerId = e.pointerId;
      this.buttonPouring = true;
    });

    const stopBtnPour = (e) => {
      if (!this.buttonPouring) return;
      if (this.pourPointerId !== null && e && e.pointerId !== this.pourPointerId) return;
      this.buttonPouring = false;
      this.pourPointerId = null;
      if (!this.spacePouring && !this.pourLocked) {
        this._lockPour();
      }
    };
    this.pourBtn.addEventListener('pointerup', stopBtnPour);
    this.pourBtn.addEventListener('pointercancel', stopBtnPour);
    window.addEventListener('pointerup', stopBtnPour);
    window.addEventListener('pointercancel', stopBtnPour);
    this._stopBtnPourRef = stopBtnPour;

    container.querySelectorAll('.topper-btn').forEach((btn) => {
      btn.addEventListener('click', () => this._toggleTopper(btn.dataset.top, btn));
    });
  }

  _topperName(key) {
    if (key === 'berries') return 'Wild Berries 🫐';
    if (key === 'herbs') return 'Soothing Herbs 🌿';
    if (key === 'homemadeBiscuits') return 'Homemade Biscuit 🍪';
    return 'Any Foraged Topper';
  }

  _toggleTopper(key, btnEl) {
    const avail =
      key === 'homemadeBiscuits' && this.gameState.inventory.kibble <= 0
        ? Math.max(0, this.gameState.inventory.homemadeBiscuits - 1)
        : this.gameState.inventory[key] || 0;
    if (avail <= 0) return;

    if (this.selectedToppers.has(key)) {
      this.selectedToppers.delete(key);
      btnEl?.classList.remove('selected');
    } else if (this.selectedToppers.size < 2) {
      this.selectedToppers.add(key);
      btnEl?.classList.add('selected');
      this.spatialAudio?.playPop(720);
    }
  }

  _lockPour() {
    if (this.currentGrams < 14) return;
    this.pourLocked = true;
    this.lockCooldown = 0.28;
    const low = this.targetGrams * 0.88;
    const high = this.targetGrams * 1.12;
    this.balancedPour = this.currentGrams >= low && this.currentGrams <= high;

    const w = LANDMARKS.mealBench;
    if (this.balancedPour) {
      this.statusEl.textContent = '✨ Balanced Pour! Saves 30% Kibble!';
      this.spatialAudio?.playChime([523.25, 659.25, 783.99], 0.06);
      this.feedbackFX?.spawnBurst(new THREE.Vector3(w.x, 1.8, w.z), 0x77E07B, 10, 1.8);
      this.feedbackFX?.spawnPopup(new THREE.Vector3(w.x, 1.6, w.z), '✨ Balanced!', '#26562B');
    } else if (this.currentGrams < low) {
      this.statusEl.textContent = '🥣 Light Portion — Add a topper or Serve!';
      this.spatialAudio?.playPop(460);
    } else {
      this.statusEl.textContent = '🥣 Generous Over-Pour — Ready to Serve!';
      this.spatialAudio?.playPop(400);
    }

    this.pourBtn.classList.add('hidden');
    this.serveBtn.classList.remove('hidden');
  }

  _serveMeal() {
    if (!this.pourLocked) return;
    this.spatialAudio?.playChime([523.25, 659.25, 783.99, 1046.5], 0.065);
    this._onComplete?.({
      completed: true,
      balancedPour: this.balancedPour,
      toppers: Array.from(this.selectedToppers)
    });
  }

  _updateGaugeUI() {
    const pct = Math.min(100, (this.currentGrams / this.maxGrams) * 100);
    if (this.gramsEl) this.gramsEl.textContent = `${Math.round(this.currentGrams)}g`;
    if (this.needleEl) this.needleEl.style.left = `${pct}%`;
  }

  handleAction(actionName, payload) {
    if (actionName === 'digit') {
      const map = { 1: 'berries', 2: 'herbs', 3: 'homemadeBiscuits' };
      const key = map[payload];
      const btn = document.querySelector(`.topper-btn[data-top="${key}"]`);
      if (key && btn && !btn.disabled) this._toggleTopper(key, btn);
      return true;
    }
    if (actionName === 'space' && this.pourLocked && this.lockCooldown <= 0) {
      this._serveMeal();
      return true;
    }
    return false;
  }

  update(dt, input) {
    if (this.lockCooldown > 0) this.lockCooldown -= dt;

    const spaceHeld = input.keys.has('Space');
    if (!this.pourLocked) {
      if (spaceHeld && !this.spacePouring) {
        this.spacePouring = true;
      } else if (!spaceHeld && this.spacePouring) {
        this.spacePouring = false;
        if (!this.buttonPouring) this._lockPour();
      }
    }

    const isPouring = (this.buttonPouring || this.spacePouring) && !this.pourLocked;
    if (isPouring && this.gestureEl) {
      this.gestureEl.remove();
      this.gestureEl = null;
    }
    if (isPouring) {
      this.currentGrams = Math.min(this.maxGrams, this.currentGrams + 82 * dt);
      this._tickSound -= dt;
      if (this._tickSound <= 0) {
        this.spatialAudio?.playPop(380 + (this.currentGrams / this.maxGrams) * 280);
        this._tickSound = 0.085;
      }
      if (this.currentGrams >= this.maxGrams) {
        this.buttonPouring = false;
        this.spacePouring = false;
        this._lockPour();
      }
      this._updateGaugeUI();
    }

    // Physical 3D tipping brass balance beam (spring-damper!)
    const targetAngle = Math.max(
      -0.36,
      Math.min(0.36, ((this.currentGrams - this.targetGrams) / this.targetGrams) * 0.42)
    );
    const acc = (targetAngle - this.scaleAngle) * 42 - this.scaleVel * 7.5;
    this.scaleVel += acc * dt;
    this.scaleAngle += this.scaleVel * dt;
    this.buildingFactory.setScaleTilt(this.scaleAngle);
  }

  onCancel() {
    this._onComplete?.({ completed: false });
  }

  unmount() {
    window.removeEventListener('pointerup', this._stopBtnPourRef);
    window.removeEventListener('pointercancel', this._stopBtnPourRef);
    this.buildingFactory.setScaleTilt(0);
  }
}
