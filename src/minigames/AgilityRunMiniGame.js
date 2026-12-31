import * as THREE from 'three';
import { getTerrainHeight } from '../world/WorldCoords.js';

/**
 * INTERACTABLE YARD PROP MINI-GAME: AGILITY RAMP SPRINT!
 * - Built when you purchase & place the Wooden Agility Ramp in your Homestead!
 * - Your dog physically dashes up the ramp, leaps the crest, and zooms down as you
 *   hit 3 crisp jump-boost rhythm beats (`Space` / Tap Boost!) -> huge Enrichment, Trust &
 *   can fulfill Daycare Owner Wishes!
 */
export class AgilityRunMiniGame {
  constructor(ctx) {
    this.cameraRig = ctx.cameraRig;
    this.spatialAudio = ctx.spatialAudio;
    this.feedbackFX = ctx.feedbackFX;
    this.dogAI = ctx.dogAI;
    this.dogName = ctx.dogName;
    this.breedId = ctx.breedId;
    this.isMentor = !!ctx.isMentor;
    this.dogEnt = ctx.dogEnt || null;
    this.rampPos = ctx.rampPos;

    this.laps = 0;
    this.misses = 0;
    this.totalLaps = 3;
    this.runT = 0; // 0..1 across ramp (-2.9 -> +2.9)
    this.boostWindowHit = false;
    this._done = false;
    this._finishTimer = null;
    this._onComplete = null;
    this._savedPos = null;
    this._savedYaw = 0;
  }

  mount(container, onComplete) {
    this._onComplete = onComplete;
    const rx = this.rampPos.x;
    const rz = this.rampPos.z;
    const rotY = this.rampPos.rotY || 0;
    const ry = getTerrainHeight(rx, rz);

    if (this.isMentor) {
      this._savedPos = this.dogAI.mentorPos.clone();
      this._savedYaw = this.dogAI.mentorYaw;
    } else if (this.dogEnt) {
      this._savedPos = this.dogEnt.rig.rootGroup.position.clone();
      this._savedYaw = this.dogEnt.yaw;
    }

    // Position camera cleanly perpendicular to the ramp's orientation!
    const camX = rx + Math.sin(rotY) * 7.2;
    const camZ = rz + Math.cos(rotY) * 7.2;
    this.cameraRig.setMiniGameOverride(
      new THREE.Vector3(camX, ry + 3.6, camZ),
      new THREE.Vector3(rx, ry + 1.2, rz)
    );

    this._buildUI(container);
    this._resetLap();
  }

  _buildUI(container) {
    container.innerHTML = `
      <div class="mg-top-bar">
        <div class="mg-panel" style="display:flex;align-items:center;gap:12px;">
          <img class="breed-portrait" src="./portraits/${this.breedId || 'golden_mentor'}.png" alt="${this.dogName}" />
          <div>
            <h3 class="mg-title">🏃 Agility Ramp Run — ${this.dogName}</h3>
            <p class="mg-sub" id="ag-sub">Tap <strong>Jump Boost!</strong> right as ${this.dogName} reaches the top of the ramp!</p>
          </div>
          <div class="streak-dots" id="ag-dots">
            <div class="streak-dot"></div>
            <div class="streak-dot"></div>
            <div class="streak-dot"></div>
          </div>
        </div>
        <button class="action-btn danger" id="ag-cancel" type="button">✕ Exit</button>
      </div>

      <div style="flex:1;pointer-events:none;"></div>

      <div class="mg-panel scale-gauge-card">
        <div class="scale-track">
          <div class="scale-green-zone" style="left:38%;width:24%;"></div>
          <div class="scale-needle" id="ag-needle" style="left:0%;"></div>
        </div>
        <div class="mg-bottom-controls" style="margin-top:8px;">
          <button class="action-btn primary large" id="ag-boost" type="button">⚡ JUMP BOOST! [Space / Tap]</button>
        </div>
      </div>
    `;

    this.subEl = container.querySelector('#ag-sub');
    this.needleEl = container.querySelector('#ag-needle');
    this.dots = container.querySelectorAll('#ag-dots .streak-dot');

    container.querySelector('#ag-cancel').addEventListener('click', () => this.onCancel());
    container.querySelector('#ag-boost').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.triggerBoost();
    });
  }

  _resetLap() {
    this.runT = 0;
    this.boostWindowHit = false;
  }

  triggerBoost() {
    if (this._done || this.boostWindowHit) return;
    if (this.runT >= 0.36 && this.runT <= 0.66) {
      this.boostWindowHit = true;
      this.laps++;
      this.dots.forEach((d, i) => d.classList.toggle('hit', i < this.laps));
      this.spatialAudio?.playBark(true);
      this.spatialAudio?.playChime([659.25, 880, 1046.5], 0.055);
      const pos = this.isMentor ? this.dogAI.mentorPos : this.dogEnt.rig.rootGroup.position;
      this.feedbackFX?.spawnBurst(pos, 0xFFCF70, 10, 2.0);
      this.feedbackFX?.spawnPopup(pos, `⚡ Leap! (${this.laps}/3)`, '#26562B');
      this.subEl.textContent = `🌟 Clean Crest Leap! (${this.laps}/${this.totalLaps})`;

      if (this.laps >= this.totalLaps) {
        this._done = true;
        this._finishTimer = setTimeout(() => {
          this._onComplete?.({
            completed: true,
            hits: this.laps,
            perfect: this.misses === 0
          });
        }, 900);
      }
    } else {
      this.misses++;
      this.spatialAudio?.playSoftError();
      this.subEl.textContent = '⏳ Time it right at the Green Crest of the ramp!';
    }
  }

  handleAction(actionName) {
    if (actionName === 'space') {
      this.triggerBoost();
      return true;
    }
    return false;
  }

  update(dt) {
    if (this._done) {
      // Smoothly finish running down the far side of the ramp during victory chime!
      this.runT = Math.min(1.0, this.runT + dt * 0.72);
    } else {
      this.runT += dt * 0.62;
      if (this.runT >= 1.0) {
        this._resetLap();
      }
    }

    const rx = this.rampPos.x;
    const rz = this.rampPos.z;
    const rotY = this.rampPos.rotY || 0;
    const ry = getTerrainHeight(rx, rz);
    const localX = -3.1 + this.runT * 6.2;
    const wx = rx + localX * Math.cos(rotY);
    const wz = rz - localX * Math.sin(rotY);
    // Ramp arch profile: climbs to y + 1.25 at center, adds jump arc when boosted!
    const rampH = Math.max(0, 1.25 * (1 - Math.abs(localX) / 3.1));
    const leap = this.boostWindowHit ? Math.sin(Math.min(1, (this.runT - 0.35) * 2.2) * Math.PI) * 0.85 : 0;
    const pos = new THREE.Vector3(wx, ry + rampH + Math.max(0, leap), wz);
    const runYaw = Math.PI / 2 + rotY;

    if (this.isMentor) {
      this.dogAI.mentorTargetPos = pos;
      this.dogAI.mentorPos.copy(pos);
      this.dogAI.mentorYaw = runYaw;
      this.dogAI.mentorOverridePose = this.boostWindowHit ? 'happy_hop' : 'trot';
    } else if (this.dogEnt) {
      this.dogEnt.overridePos = pos;
      this.dogEnt.rig.rootGroup.position.copy(pos);
      this.dogEnt.yaw = runYaw;
      this.dogEnt.overridePose = this.boostWindowHit ? 'happy_hop' : 'trot';
    }

    this.needleEl.style.left = `${Math.round(this.runT * 100)}%`;
  }

  onCancel() {
    this._onComplete?.({ completed: false });
  }

  unmount() {
    clearTimeout(this._finishTimer);
    if (this.isMentor) {
      this.dogAI.mentorOverridePose = null;
      this.dogAI.mentorTargetPos = null;
      if (this._savedPos) {
        this.dogAI.mentorPos.copy(this._savedPos);
        this.dogAI.mentorYaw = this._savedYaw;
      }
    } else if (this.dogEnt) {
      this.dogEnt.overridePos = null;
      this.dogEnt.overridePose = null;
      if (this._savedPos) {
        this.dogEnt.rig.rootGroup.position.copy(this._savedPos);
        this.dogEnt.yaw = this._savedYaw;
      }
    }
  }
}
