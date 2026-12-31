import * as THREE from 'three';
import { LANDMARKS, getTerrainHeight } from '../world/WorldCoords.js';

const TRICK_CUES = [
  { key: 1, id: 'sit', label: 'Sit', pose: 'sit' },
  { key: 2, id: 'play_bow', label: 'Play-Bow', pose: 'play_bow' },
  { key: 3, id: 'spin', label: 'Spin / Heel', pose: 'spin' }
];

/**
 * 4. LEAD & MIRROR (Personal Mentor Dog Trait Transfer)
 * - Pixel-exact SVG Attention Ring matching [greenMin, greenMax] across all screen sizes!
 * - Fluttering Butterfly Distraction briefly wobbles ring speed
 * - Safe completion timer cleanup on unmount
 */
export class LeadAndMirrorMiniGame {
  constructor(ctx) {
    this.cameraRig = ctx.cameraRig;
    this.spatialAudio = ctx.spatialAudio;
    this.feedbackFX = ctx.feedbackFX;
    this.dogAI = ctx.dogAI;
    this.dogEnt = ctx.dogEnt;
    this.gameState = ctx.gameState;
    this.traitInfo = ctx.traitInfo;
    this.curesHabit = ctx.curesHabit;
    this.hasWhistle = ctx.hasWhistle;
    this.touchMode = ctx.touchMode;

    this.state = 'cue_wait';
    this.hits = 0;
    this.requiredHits = 3;
    this.activeTrick = TRICK_CUES[0];
    this.timer = 0;

    this.ringRadius = 1.0;
    this.greenMin = this.hasWhistle ? 0.16 : 0.2;
    this.greenMax = this.hasWhistle ? 0.46 : 0.4;
    this.hasButterfly = false;
    this.butterflyProgress = 0;
    this._finishTimer = null;
    this._onComplete = null;
  }

  mount(container, onComplete) {
    this._onComplete = onComplete;
    const w = LANDMARKS.trainingLawn;
    const y = getTerrainHeight(w.x, w.z);

    this.dogAI.mentorTargetPos = new THREE.Vector3(w.x - 1.9, y, w.z);
    this.dogAI.mentorYaw = 0.65;
    this.dogAI.mentorOverridePose = 'idle';

    this.dogEnt.overridePos = new THREE.Vector3(w.x + 1.9, y, w.z);
    this.dogEnt.yaw = -0.65;
    this.dogEnt.overridePose = 'idle';

    this.cameraRig.setMiniGameOverride(
      new THREE.Vector3(w.x, y + 4.3, w.z + 7.5),
      new THREE.Vector3(w.x, y + 0.9, w.z)
    );

    this._buildUI(container);
    this._enterCueWait();
  }

  _buildUI(container) {
    const cureText = this.curesHabit
      ? `Cures <strong>${this.curesHabit.label}</strong> → teaches <strong>${this.traitInfo.label}</strong>!`
      : `Teaching Mentor Trait: <strong>${this.traitInfo.label}</strong>`;

    // Exact SVG ring geometry (radius range 0..92 inside 200x200 viewBox)
    const maxR = 92;
    const rMin = this.greenMin * maxR;
    const rMax = this.greenMax * maxR;
    const bandMid = (rMin + rMax) * 0.5;
    const bandWidth = rMax - rMin;

    const clickerLabel = this.touchMode
      ? '🔔 CLICKER + TREAT! (Tap)'
      : '🔔 CLICKER + TREAT! [Space / Click]';

    container.innerHTML = `
      <div class="mg-top-bar">
        <div class="mg-panel" style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
          <div>
            <h3 class="mg-title">🔔 Lead & Mirror — ${this.gameState.mentorDog.name} → ${this.dogEnt.dog.name}</h3>
            <p class="mg-sub">${cureText}</p>
          </div>
          <div class="streak-dots" id="lm-dots">
            <div class="streak-dot"></div>
            <div class="streak-dot"></div>
            <div class="streak-dot"></div>
          </div>
        </div>
        <button class="action-btn danger" id="lm-cancel" type="button">✕ Exit</button>
      </div>

      <div class="mirror-stage" id="lm-stage">
        <div class="gesture-hint" id="lm-gesture"><span class="gesture-hand pulse">👇</span> Pick a Trick Below!</div>
        <div class="mirror-ring-wrap hidden" id="lm-ring-wrap">
          <svg viewBox="0 0 200 200" width="100%" height="100%" style="overflow:visible;">
            <circle cx="100" cy="100" r="${bandMid.toFixed(1)}" fill="none" stroke="rgba(79,154,87,0.34)" stroke-width="${bandWidth.toFixed(1)}"></circle>
            <circle cx="100" cy="100" r="${rMax.toFixed(1)}" fill="none" stroke="#4F9A57" stroke-width="2.5" stroke-dasharray="6 4"></circle>
            <circle cx="100" cy="100" r="${rMin.toFixed(1)}" fill="none" stroke="#4F9A57" stroke-width="2.5" stroke-dasharray="6 4"></circle>
            <circle id="lm-svg-ring" cx="100" cy="100" r="92" fill="none" stroke="#FFCF70" stroke-width="6"></circle>
          </svg>
          <div class="mirror-butterfly hidden" id="lm-butterfly">🦋</div>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:6px;align-items:center;">
        <div class="mg-panel" style="text-align:center;">
          <p class="mg-sub" id="lm-status">Cue ${this.gameState.mentorDog.name} to demonstrate a behavior!</p>
        </div>
        <div class="mg-bottom-controls" id="lm-cue-buttons">
          <button class="action-btn amber" data-cue="1" type="button">${this.touchMode ? '' : '[1] '}🐕 Sit</button>
          <button class="action-btn amber" data-cue="2" type="button">${this.touchMode ? '' : '[2] '}🐾 Play-Bow</button>
          <button class="action-btn amber" data-cue="3" type="button">${this.touchMode ? '' : '[3] '}🌀 Spin / Heel</button>
        </div>
        <div class="mg-bottom-controls hidden" id="lm-clicker-wrap">
          <button class="action-btn primary large" id="lm-clicker" type="button">${clickerLabel}</button>
        </div>
      </div>
    `;

    this.dots = container.querySelectorAll('#lm-dots .streak-dot');
    this.gestureEl = container.querySelector('#lm-gesture');
    this.ringWrap = container.querySelector('#lm-ring-wrap');
    this.svgRing = container.querySelector('#lm-svg-ring');
    this.butterflyEl = container.querySelector('#lm-butterfly');
    this.statusEl = container.querySelector('#lm-status');
    this.cueRow = container.querySelector('#lm-cue-buttons');
    this.clickerWrap = container.querySelector('#lm-clicker-wrap');
    this.clickerBtn = container.querySelector('#lm-clicker');

    container.querySelector('#lm-cancel').addEventListener('click', () => this.onCancel());
    container.querySelectorAll('[data-cue]').forEach((btn) => {
      btn.addEventListener('click', () => this.cueMentor(Number(btn.dataset.cue)));
    });
    this.clickerBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.fireClicker();
    });
    container.querySelector('#lm-stage').addEventListener('pointerdown', (e) => {
      if (this.state === 'mirror_ring') {
        e.preventDefault();
        this.fireClicker();
      }
    });
  }

  _enterCueWait() {
    this.state = 'cue_wait';
    this.dogAI.mentorOverridePose = 'idle';
    this.dogEnt.overridePose = 'curious';
    this.ringWrap.classList.add('hidden');
    this.cueRow.classList.remove('hidden');
    this.clickerWrap.classList.add('hidden');
    this.statusEl.textContent = `Beat ${this.hits + 1}/${this.requiredHits}: Cue ${this.gameState.mentorDog.name} to demonstrate a trick!`;
  }

  cueMentor(digit) {
    if (this.state !== 'cue_wait') return;
    if (this.gestureEl) {
      this.gestureEl.remove();
      this.gestureEl = null;
    }
    this.activeTrick = TRICK_CUES.find((c) => c.key === digit) || TRICK_CUES[0];
    this.state = 'mentor_demo';
    this.timer = 0.8;
    this.dogAI.mentorOverridePose = this.activeTrick.pose;
    this.spatialAudio?.playBark(true);
    this.cueRow.classList.add('hidden');
    this.statusEl.textContent = `🐾 ${this.gameState.mentorDog.name} demonstrates ${this.activeTrick.label}! Watch ${this.dogEnt.dog.name}...`;
  }

  _startMirrorRing() {
    this.state = 'mirror_ring';
    this.ringRadius = 1.0;
    this.dogEnt.overridePose = this.activeTrick.pose;
    this.hasButterfly = Math.random() < 0.36;
    this.butterflyProgress = 0;

    this.ringWrap.classList.remove('hidden');
    this.clickerWrap.classList.remove('hidden');
    this.butterflyEl.classList.toggle('hidden', !this.hasButterfly);
    this.statusEl.textContent = this.hasButterfly
      ? '🦋 Butterfly distraction! Read the shrinking ring & fire Clicker inside the Green Band!'
      : '🔔 Fire CLICKER right as the golden ring enters the Green Band!';
  }

  fireClicker() {
    if (this.state !== 'mirror_ring') return;
    this.spatialAudio?.playClicker();

    if (this.ringRadius >= this.greenMin && this.ringRadius <= this.greenMax) {
      this.hits++;
      this.dots.forEach((d, i) => d.classList.toggle('hit', i < this.hits));
      this.spatialAudio?.playChime([659.25, 880], 0.055);
      this.dogEnt.overridePose = 'play_bow';
      const pos = this.dogEnt.rig.rootGroup.position;
      this.feedbackFX?.spawnBurst(pos, 0x77E07B, 9, 1.8);
      this.feedbackFX?.spawnPopup(pos, `🔔 Great! (${this.hits}/${this.requiredHits})`, '#26562B');
      this.statusEl.textContent = `✨ Crisp Clicker! ${this.dogEnt.dog.name} mirrored ${this.activeTrick.label}! (${this.hits}/${this.requiredHits})`;

      if (this.hits >= this.requiredHits) {
        this.state = 'done';
        this.ringWrap.classList.add('hidden');
        this.clickerWrap.classList.add('hidden');
        this.spatialAudio?.playChime([523.25, 659.25, 783.99, 1046.5], 0.07);
        this._finishTimer = setTimeout(() => {
          this._onComplete?.({
            completed: true,
            masteryGain: this.hasWhistle ? 100 : 50
          });
        }, 850);
      } else {
        this.state = 'feedback';
        this.timer = 0.8;
      }
    } else {
      this.spatialAudio?.playSoftError();
      this.statusEl.textContent =
        this.ringRadius > this.greenMax
          ? '⏳ Too early! Wait until the ring enters the green band.'
          : '⏳ Slightly late! Cue another trick!';
      this.state = 'feedback';
      this.timer = 0.82;
    }
  }

  handleAction(actionName, payload) {
    if (actionName === 'digit' && this.state === 'cue_wait') {
      this.cueMentor(payload);
      return true;
    }
    if (actionName === 'space' && this.state === 'mirror_ring') {
      this.fireClicker();
      return true;
    }
    return false;
  }

  update(dt) {
    if (this.state === 'mentor_demo') {
      this.timer -= dt;
      if (this.timer <= 0) this._startMirrorRing();
    } else if (this.state === 'mirror_ring') {
      let speed = 0.52;
      if (this.hasButterfly) {
        this.butterflyProgress += dt * 0.72;
        const bx = -72 + this.butterflyProgress * 144;
        const by = Math.sin(this.butterflyProgress * 9) * 24;
        this.butterflyEl.style.transform = `translate(${bx}px, ${by}px)`;
        if (this.butterflyProgress > 0.25 && this.butterflyProgress < 0.65) {
          speed = 0.28 + Math.sin(this.butterflyProgress * 18) * 0.15;
        }
      }

      this.ringRadius -= speed * dt;
      const rPx = Math.max(6, this.ringRadius * 92);
      const inWindow = this.ringRadius >= this.greenMin && this.ringRadius <= this.greenMax;
      this.svgRing.setAttribute('r', rPx.toFixed(1));
      this.svgRing.setAttribute('stroke', inWindow ? '#77E07B' : '#FFCF70');

      if (this.ringRadius <= 0.08) {
        this.spatialAudio?.playSoftError();
        this.statusEl.textContent = '🐕 Attention wandered — cue another behavior!';
        this.state = 'feedback';
        this.timer = 0.8;
      }
    } else if (this.state === 'feedback') {
      this.timer -= dt;
      if (this.timer <= 0) this._enterCueWait();
    }
  }

  onCancel() {
    this._onComplete?.({ completed: false });
  }

  unmount() {
    clearTimeout(this._finishTimer);
    this.dogAI.mentorOverridePose = null;
    this.dogAI.mentorTargetPos = null;
    this.dogEnt.overridePos = null;
    this.dogEnt.overridePose = null;
  }
}
