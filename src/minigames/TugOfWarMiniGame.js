import * as THREE from 'three';
import { getTerrainHeight } from '../world/WorldCoords.js';
import { makePart, buildMergedMesh } from '../engine/GeoBatcher.js';

/**
 * CLOSE-UP 3D ROPE TUG-OF-WAR MINI-GAME
 * - Works with ANY Sanctuary dog OR Milo right inside the Homestead!
 * - Spawns a real 3D braided crimson-and-cream rope toy stretched between your Caretaker
 *   (`tug_rope` lean-back animation) and the dog (`tug_pull` braced crouch)!
 * - Hold/tap PULL to balance tension inside the Sweet-Spot Play Zone until 3 joyful tugs complete!
 */
export class TugOfWarMiniGame {
  constructor(ctx) {
    this.scene = ctx.scene;
    this.cameraRig = ctx.cameraRig;
    this.spatialAudio = ctx.spatialAudio;
    this.feedbackFX = ctx.feedbackFX;
    this.player = ctx.player;
    this.dogAI = ctx.dogAI;
    this.dogName = ctx.dogName;
    this.breedId = ctx.breedId;
    this.isMentor = !!ctx.isMentor;
    this.dogEnt = ctx.dogEnt || null;
    this.touchMode = ctx.touchMode;

    this.tension = 48; // 0..100, sweet spot is [34..68]
    this.sweetHold = 0; // need 3.6s total balanced tug
    this.dogPullForce = 24;
    this.dogPullPhase = 0;
    this.pullHeld = false;
    this.pullPointerId = null;
    this._done = false;
    this._finishTimer = null;
    this._onComplete = null;
    this.ropeMesh = null;
  }

  _getDogPos() {
    return this.isMentor ? this.dogAI.mentorPos : this.dogEnt.rig.rootGroup.position;
  }

  mount(container, onComplete) {
    this._onComplete = onComplete;
    const dp = this._getDogPos().clone();
    const gy = getTerrainHeight(dp.x, dp.z);

    this._savedPlayerPos = this.player.position.clone();
    const playerSpot = new THREE.Vector3(dp.x - 2.0, getTerrainHeight(dp.x - 2.0, dp.z), dp.z);
    const dogSpot = new THREE.Vector3(dp.x + 0.3, gy, dp.z);

    this.player.group.position.copy(playerSpot);
    this.player.facePoint(dogSpot.x, dogSpot.z);
    this.player.playAction('tug_rope', 999);

    if (this.isMentor) {
      this.dogAI.mentorTargetPos = dogSpot;
      this.dogAI.mentorYaw = -Math.PI / 2;
      this.dogAI.mentorOverridePose = 'tug_pull';
    } else if (this.dogEnt) {
      this.dogEnt.overridePos = dogSpot;
      this.dogEnt.yaw = -Math.PI / 2;
      this.dogEnt.overridePose = 'tug_pull';
    }

    // Spawn 3D braided rope toy between Caretaker hands & Dog snout!
    const parts = [];
    for (let i = 0; i < 6; i++) {
      parts.push(
        makePart(
          new THREE.CylinderGeometry(0.08, 0.08, 0.28, 6),
          i % 2 === 0 ? 0xD9574A : 0xFAF6EC,
          [-0.7 + i * 0.28, 0, 0],
          [0, 0, Math.PI / 2]
        )
      );
    }
    parts.push(makePart(new THREE.IcosahedronGeometry(0.14, 0), 0xE6A83A, [-0.88, 0, 0]));
    parts.push(makePart(new THREE.IcosahedronGeometry(0.14, 0), 0xE6A83A, [0.88, 0, 0]));
    this.ropeMesh = buildMergedMesh(parts, true, false);
    this.ropeMesh.position.set(dp.x - 0.85, gy + 0.82, dp.z);
    this.scene.add(this.ropeMesh);

    this.cameraRig.setMiniGameOverride(
      new THREE.Vector3(dp.x - 0.65, gy + 2.2, dp.z + 4.6),
      new THREE.Vector3(dp.x - 0.75, gy + 0.85, dp.z)
    );

    this.spatialAudio?.playBark(true);
    this._buildUI(container);
  }

  _buildUI(container) {
    const pullLabel = this.touchMode ? '🪢 HOLD to Pull Rope!' : '🪢 HOLD to Pull Rope! [Space]';

    container.innerHTML = `
      <div class="mg-top-bar">
        <div class="mg-panel" style="display:flex;align-items:center;gap:12px;">
          <img class="breed-portrait" src="./portraits/${this.breedId || 'golden_mentor'}.png" alt="${this.dogName}" />
          <div>
            <h3 class="mg-title">🪢 Rope Tug-of-War — ${this.dogName}</h3>
            <div class="meter-row" style="min-width:150px;">
              <div class="meter-label"><span>🎉 Play Fun</span><span id="tw-fun">0%</span></div>
              <div class="meter-bar"><div class="meter-fill green" id="tw-fun-bar"></div></div>
            </div>
          </div>
        </div>
        <button class="action-btn danger" id="tw-cancel" type="button">✕ Exit</button>
      </div>

      <div style="flex:1;pointer-events:none;position:relative;">
        <div class="gesture-hint" id="tw-gesture"><span class="gesture-hand pulse">👇</span> Hold & Release to Stay in Green!</div>
      </div>

      <div class="mg-panel scale-gauge-card">
        <div class="meter-label">
          <span>Slack</span>
          <span id="tw-status">Keep rope tension in the Green Play Zone!</span>
          <span>Too Hard</span>
        </div>
        <div class="scale-track">
          <div class="scale-green-zone" style="left:34%;width:34%;"></div>
          <div class="scale-needle" id="tw-needle" style="left:48%;"></div>
        </div>
        <div class="mg-bottom-controls" style="margin-top:8px;">
          <button class="action-btn amber large" id="tw-pull" type="button">${pullLabel}</button>
        </div>
      </div>
    `;

    this.funEl = container.querySelector('#tw-fun');
    this.funBar = container.querySelector('#tw-fun-bar');
    this.needleEl = container.querySelector('#tw-needle');
    this.statusEl = container.querySelector('#tw-status');
    this.gestureEl = container.querySelector('#tw-gesture');
    this.pullBtn = container.querySelector('#tw-pull');

    container.querySelector('#tw-cancel').addEventListener('click', () => this.onCancel());

    this.pullBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        this.pullBtn.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      this.pullPointerId = e.pointerId;
      this.pullHeld = true;
      if (this.gestureEl) {
        this.gestureEl.remove();
        this.gestureEl = null;
      }
    });

    this._stopPull = (e) => {
      if (!this.pullHeld) return;
      if (this.pullPointerId !== null && e && e.pointerId !== this.pullPointerId) return;
      this.pullHeld = false;
      this.pullPointerId = null;
    };
    this.pullBtn.addEventListener('pointerup', this._stopPull);
    this.pullBtn.addEventListener('pointercancel', this._stopPull);
    window.addEventListener('pointerup', this._stopPull);
    window.addEventListener('pointercancel', this._stopPull);
  }

  update(dt, input) {
    if (this._done) return;

    const pulling = this.pullHeld || input.keys.has('Space');
    if (pulling && this.gestureEl) {
      this.gestureEl.remove();
      this.gestureEl = null;
    }

    // Dog varies tug intensity rhythmically so player gently pulses Hold/Release!
    this.dogPullPhase += dt * 2.4;
    const dogWave = 26 + Math.sin(this.dogPullPhase) * 14;
    const playerForce = pulling ? 54 : 0;

    this.tension += (playerForce - dogWave) * dt;
    this.tension = Math.max(4, Math.min(96, this.tension));

    const inGreen = this.tension >= 34 && this.tension <= 68;
    if (inGreen) {
      this.sweetHold += dt;
      this.statusEl.textContent = '✨ Awesome Tug Rhythm!';
    } else if (this.tension < 34) {
      this.statusEl.textContent = '🪢 Hold Pull — rope is going slack!';
    } else {
      this.statusEl.textContent = '🐾 Ease up a touch so they keep grip!';
    }

    // Visually wiggle the 3D rope toy!
    if (this.ropeMesh) {
      const pullShift = ((this.tension - 50) / 50) * 0.25;
      this.ropeMesh.position.x = this._getDogPos().x - 1.15 - pullShift;
      this.ropeMesh.rotation.z = Math.sin(this.dogPullPhase * 6) * 0.08;
    }

    const pct = Math.min(100, Math.round((this.sweetHold / 3.4) * 100));
    this.needleEl.style.left = `${this.tension}%`;
    this.funEl.textContent = `${pct}%`;
    this.funBar.style.width = `${pct}%`;

    if (this.sweetHold >= 3.4) {
      this._done = true;
      if (this.ropeMesh) this.ropeMesh.visible = false;
      if (this.isMentor) this.dogAI.mentorOverridePose = 'happy_hop';
      else if (this.dogEnt) this.dogEnt.overridePose = 'happy_hop';
      this.player.playAction('cheer', 1.2);
      this.spatialAudio?.playBark(true);
      this.spatialAudio?.playChime([523.25, 659.25, 783.99, 1046.5], 0.065);
      this.feedbackFX?.spawnBurst(this._getDogPos(), 0xFFCF70, 12, 2.2);
      this.statusEl.textContent = `🎉 ${this.dogName} won the joyful tug!`;
      this._finishTimer = setTimeout(() => {
        this._onComplete?.({ completed: true });
      }, 950);
    }
  }

  onCancel() {
    this._onComplete?.({ completed: false });
  }

  unmount() {
    clearTimeout(this._finishTimer);
    window.removeEventListener('pointerup', this._stopPull);
    window.removeEventListener('pointercancel', this._stopPull);
    if (this.ropeMesh) {
      this.scene.remove(this.ropeMesh);
      this.ropeMesh.geometry?.dispose();
    }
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
