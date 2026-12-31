import * as THREE from 'three';
import { getTerrainHeight } from '../world/WorldCoords.js';

const POSES = [
  { id: 'sit', label: '🐕 Sit' },
  { id: 'play_bow', label: '🐾 Play-Bow' },
  { id: 'belly_rub', label: '🙃 Belly Up!' },
  { id: 'happy_hop', label: '🎉 Happy Hop' },
  { id: 'spin', label: '🌀 Spin!' }
];

/**
 * CLOSE-UP POLAROID PORTRAIT & TRICK POSE MOMENT
 * - Frame your dog in a sunlit close-up viewfinder, cue adorable 3D trick poses live,
 *   and snap a cozy Polaroid photo! (+10% Trust & +1 Sanctuary Charm on first photo!)
 */
export class PhotoPoseMoment {
  constructor(ctx) {
    this.cameraRig = ctx.cameraRig;
    this.spatialAudio = ctx.spatialAudio;
    this.feedbackFX = ctx.feedbackFX;
    this.dogAI = ctx.dogAI;
    this.dogName = ctx.dogName;
    this.breedId = ctx.breedId;
    this.isMentor = !!ctx.isMentor;
    this.dogEnt = ctx.dogEnt || null;

    this.currentPose = 'curious';
    this.snapped = false;
    this._onComplete = null;
  }

  _getDogPos() {
    return this.isMentor ? this.dogAI.mentorPos : this.dogEnt.rig.rootGroup.position;
  }

  mount(container, onComplete) {
    this._onComplete = onComplete;
    const dp = this._getDogPos().clone();
    const gy = getTerrainHeight(dp.x, dp.z);
    const spot = new THREE.Vector3(dp.x, gy, dp.z);

    if (this.isMentor) {
      this.dogAI.mentorTargetPos = spot;
      this.dogAI.mentorYaw = 0.22;
      this.dogAI.mentorOverridePose = 'curious';
    } else if (this.dogEnt) {
      this.dogEnt.overridePos = spot;
      this.dogEnt.yaw = 0.22;
      this.dogEnt.overridePose = 'curious';
    }

    this.cameraRig.setMiniGameOverride(
      new THREE.Vector3(dp.x + 0.55, gy + 1.55, dp.z + 3.0),
      new THREE.Vector3(dp.x, gy + 0.72, dp.z)
    );

    this._buildUI(container);
  }

  _buildUI(container) {
    const poseBtns = POSES.map(
      (p) => `<button class="action-btn" data-pose="${p.id}" type="button">${p.label}</button>`
    ).join('');

    container.innerHTML = `
      <div class="mg-top-bar">
        <div class="mg-panel">
          <h3 class="mg-title">📸 Cozy Photo Pose — ${this.dogName}</h3>
          <p class="mg-sub">Cue a trick pose & snap a Polaroid for your Sanctuary!</p>
        </div>
        <button class="action-btn" id="pp-close" type="button">✓ Done</button>
      </div>

      <div class="photo-viewfinder" id="pp-vf">
        <div class="photo-flash hidden" id="pp-flash"></div>
        <div class="polaroid-toast hidden" id="pp-polaroid">
          <img src="./portraits/${this.breedId || 'golden_mentor'}.png" alt="${this.dogName}" />
          <span>💛 ${this.dogName}</span>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:6px;align-items:center;pointer-events:auto;">
        <div class="mg-bottom-controls">${poseBtns}</div>
        <div class="mg-bottom-controls">
          <button class="action-btn primary large" id="pp-snap" type="button">📸 Snap Polaroid!</button>
        </div>
      </div>
    `;

    this.flashEl = container.querySelector('#pp-flash');
    this.polaroidEl = container.querySelector('#pp-polaroid');

    container.querySelector('#pp-close').addEventListener('click', () => {
      this._onComplete?.({ snapped: this.snapped });
    });

    container.querySelectorAll('[data-pose]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pose = btn.dataset.pose;
        this.currentPose = pose;
        if (this.isMentor) this.dogAI.mentorOverridePose = pose;
        else if (this.dogEnt) this.dogEnt.overridePose = pose;
        this.spatialAudio?.playBark(true);
        this.feedbackFX?.spawnBurst(this._getDogPos(), 0xFFCF70, 6, 1.4);
      });
    });

    container.querySelector('#pp-snap').addEventListener('click', () => {
      this.snapped = true;
      this.spatialAudio?.playClicker();
      this.spatialAudio?.playChime([659.25, 880, 1046.5], 0.06);
      this.flashEl.classList.remove('hidden');
      setTimeout(() => this.flashEl.classList.add('hidden'), 180);
      this.polaroidEl.classList.remove('hidden');
      this.feedbackFX?.spawnBurst(this._getDogPos(), 0xFF8B8B, 10, 2.0);
    });
  }

  onCancel() {
    this._onComplete?.({ snapped: this.snapped });
  }

  unmount() {
    if (this.isMentor) {
      this.dogAI.mentorOverridePose = null;
      this.dogAI.mentorTargetPos = null;
    } else if (this.dogEnt) {
      this.dogEnt.overridePos = null;
      this.dogEnt.overridePose = null;
    }
  }
}
