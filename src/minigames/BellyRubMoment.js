import * as THREE from 'three';
import { getTerrainHeight } from '../world/WorldCoords.js';

/**
 * CLOSE-UP BELLY RUB & EAR SCRATCH MOMENT
 * - Works on ANY Sanctuary dog OR your Personal Mentor Dog (Milo)!
 * - Camera dollies right down to grass-level close-up: Caretaker kneels (`kneel_pet`)
 *   right beside the dog rolled playfully onto its back (`belly_rub`) kicking its hind leg!
 * - Rub finger or mouse back-and-forth across their warm belly & behind ears ->
 *   floating 3D hearts, faster happy hind-leg thumps, joyful roll-up hop celebration!
 */
export class BellyRubMoment {
  constructor(ctx) {
    this.cameraRig = ctx.cameraRig;
    this.spatialAudio = ctx.spatialAudio;
    this.feedbackFX = ctx.feedbackFX;
    this.player = ctx.player;
    this.dogAI = ctx.dogAI;
    this.dogName = ctx.dogName;
    this.breedId = ctx.breedId;
    this.isMentor = !!ctx.isMentor;
    this.dogEnt = ctx.dogEnt || null;

    this.bliss = 0;
    this.dragging = false;
    this._lastPos = null;
    this._heartCd = 0;
    this._soundCd = 0;
    this._done = false;
    this._finishTimer = null;
    this._onComplete = null;
  }

  _getDogPos() {
    return this.isMentor
      ? this.dogAI.mentorPos
      : this.dogEnt.rig.rootGroup.position;
  }

  mount(container, onComplete) {
    this._onComplete = onComplete;
    const dp = this._getDogPos().clone();
    const gy = getTerrainHeight(dp.x, dp.z);

    // Arrange dog & kneeling Caretaker side-by-side in an intimate sunlit close-up!
    const dogSpot = new THREE.Vector3(dp.x, gy, dp.z);
    if (this.isMentor) {
      this.dogAI.mentorTargetPos = dogSpot;
      this.dogAI.mentorYaw = 0.25;
      this.dogAI.mentorOverridePose = 'belly_rub';
    } else if (this.dogEnt) {
      this.dogEnt.overridePos = dogSpot;
      this.dogEnt.yaw = 0.25;
      this.dogEnt.overridePose = 'belly_rub';
    }

    // Kneel caretaker right next to dog facing them!
    this._savedPlayerPos = this.player.position.clone();
    this.player.group.position.set(dp.x - 1.35, getTerrainHeight(dp.x - 1.35, dp.z - 0.35), dp.z - 0.35);
    this.player.facePoint(dp.x, dp.z);
    this.player.playAction('kneel_pet', 999);

    // Grass-level intimate 3D close-up camera!
    this.cameraRig.setMiniGameOverride(
      new THREE.Vector3(dp.x + 0.3, gy + 1.85, dp.z + 3.45),
      new THREE.Vector3(dp.x - 0.25, gy + 0.62, dp.z)
    );

    this.spatialAudio?.playBark(true);
    this._buildUI(container);
  }

  _buildUI(container) {
    container.innerHTML = `
      <div class="mg-top-bar">
        <div class="mg-panel" style="display:flex;align-items:center;gap:12px;">
          <img class="breed-portrait" src="./portraits/${this.breedId || 'golden_mentor'}.png" alt="${this.dogName}" />
          <div>
            <h3 class="mg-title">❤️ Belly Rub — ${this.dogName}</h3>
            <div class="meter-row" style="min-width:140px;">
              <div class="meter-label"><span>💛 Happiness</span><span id="br-val">0%</span></div>
              <div class="meter-bar"><div class="meter-fill amber" id="br-bar"></div></div>
            </div>
          </div>
        </div>
        <button class="action-btn" id="br-done" type="button">✓ Done</button>
      </div>

      <div class="bath-stage" id="br-stage">
        <div class="belly-zone" id="br-belly-zone">🐾 Rub Belly!</div>
      </div>
      <div class="gesture-hint" id="br-gesture"><span class="gesture-hand swipe">🖐️</span> Rub ${this.dogName}'s Belly!</div>
    `;

    this.stageEl = container.querySelector('#br-stage');
    this.bellyZone = container.querySelector('#br-belly-zone');
    this.gestureEl = container.querySelector('#br-gesture');
    this.valEl = container.querySelector('#br-val');
    this.barEl = container.querySelector('#br-bar');

    container.querySelector('#br-done').addEventListener('click', () => {
      this._finishEarly();
    });

    const handleRub = (clientX, clientY, boost = null) => {
      if (this._done) return;
      let dist = boost;
      if (dist === null) {
        if (this._lastPos) dist = Math.hypot(clientX - this._lastPos.x, clientY - this._lastPos.y);
        else dist = 6;
        this._lastPos = { x: clientX, y: clientY };
      }
      if (dist < 2) return;

      const r = this.bellyZone.getBoundingClientRect();
      const cx = r.left + r.width * 0.5;
      const cy = r.top + r.height * 0.5;
      if (Math.hypot(clientX - cx, clientY - cy) < Math.max(85, r.width * 0.72)) {
        if (this.gestureEl) {
          this.gestureEl.remove();
          this.gestureEl = null;
        }
        this.bliss = Math.min(100, this.bliss + Math.min(14, dist * 0.24));
        this.valEl.textContent = `${Math.round(this.bliss)}%`;
        this.barEl.style.width = `${Math.round(this.bliss)}%`;
        this.bellyZone.style.transform = `translate(-50%, -50%) scale(${1 + Math.sin(this.bliss * 0.35) * 0.08})`;

        if (this._heartCd <= 0) {
          this._heartCd = 0.24;
          const pos = this._getDogPos();
          this.feedbackFX?.spawnBurst(pos, 0xFF8B8B, 4, 1.4);
          this.feedbackFX?.spawnPopup(pos, '❤️', '#D9574A');
        }
        if (this._soundCd <= 0) {
          this._soundCd = 0.16;
          this.spatialAudio?.playPop(540 + this.bliss * 3);
        }

        if (this.bliss >= 100) {
          this._celebrateComplete();
        }
      }
    };

    this._onMove = (e) => {
      if (!this.dragging && e.pointerType === 'mouse') return;
      handleRub(e.clientX, e.clientY);
    };
    this._onUp = () => {
      this.dragging = false;
      this._lastPos = null;
    };

    this.stageEl.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this._lastPos = { x: e.clientX, y: e.clientY };
      handleRub(e.clientX, e.clientY, 16);
    });
    window.addEventListener('pointermove', this._onMove, { passive: true });
    window.addEventListener('pointerup', this._onUp);
    window.addEventListener('pointercancel', this._onUp);
  }

  _celebrateComplete() {
    if (this._done) return;
    this._done = true;
    this.bellyZone.textContent = '💖 Happy Pup!';
    if (this.isMentor) {
      this.dogAI.mentorOverridePose = 'happy_hop';
    } else if (this.dogEnt) {
      this.dogEnt.overridePose = 'happy_hop';
    }
    this.player.playAction('cheer', 1.2);
    this.spatialAudio?.playBark(true);
    this.spatialAudio?.playChime([523.25, 659.25, 783.99, 1046.5], 0.065);
    this.feedbackFX?.spawnBurst(this._getDogPos(), 0xFFCF70, 14, 2.2);

    this._finishTimer = setTimeout(() => {
      this._onComplete?.({ completed: true, bliss: 100 });
    }, 1050);
  }

  _finishEarly() {
    if (this._done) return;
    this._done = true;
    this._onComplete?.({ completed: this.bliss >= 25, bliss: Math.round(this.bliss) });
  }

  update(dt) {
    if (this._heartCd > 0) this._heartCd -= dt;
    if (this._soundCd > 0) this._soundCd -= dt;
  }

  onCancel() {
    this._finishEarly();
  }

  unmount() {
    clearTimeout(this._finishTimer);
    window.removeEventListener('pointermove', this._onMove);
    window.removeEventListener('pointerup', this._onUp);
    window.removeEventListener('pointercancel', this._onUp);
    this.player.stopAction();
    if (this._savedPlayerPos) {
      this.player.setPosition(this._savedPlayerPos.x, this._savedPlayerPos.z);
    }
    if (this.isMentor) {
      this.dogAI.mentorOverridePose = null;
      this.dogAI.mentorTargetPos = null;
    } else if (this.dogEnt) {
      this.dogEnt.overridePos = null;
      this.dogEnt.overridePose = null;
    }
  }
}
