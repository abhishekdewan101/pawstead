import * as THREE from 'three';
import { LANDMARKS, getTerrainHeight } from '../world/WorldCoords.js';

/**
 * Rich Interactive Day-1 Visual Onboarding Sequence (Show, Don't Tell!):
 * - Stage 1: Cozy sunlit close-up on Milo bouncing happily -> invites an interactive Belly Rub!
 * - Stage 2: Launches the live 3D Close-Up Belly Rub with Milo!
 * - Stage 3: Smooth camera glide to Adoption Gate showing Barnaby & Pip + Homestead landmarks
 *            with illustrated portrait card & instant "Let's Play!" button.
 * Always skippable anytime with a clean Skip button!
 */
export class OnboardingTour {
  constructor(ctx) {
    this.cameraRig = ctx.cameraRig;
    this.dogAI = ctx.dogAI;
    this.player = ctx.player;
    this.spatialAudio = ctx.spatialAudio;
    this.feedbackFX = ctx.feedbackFX;
    this.overlayEl = document.getElementById('minigame-overlay');
    this.active = false;
  }

  startDay1Welcome(state, villagerManager, onStartBellyRub, onComplete) {
    this.active = true;
    const mName = state.mentorDog.name;
    const mp = this.dogAI.mentorPos.clone();
    const gy = getTerrainHeight(mp.x, mp.z);

    // Frame Milo & Caretaker warmly in front of the Caretaker Cabin!
    this.dogAI.mentorTargetPos = mp;
    this.dogAI.mentorOverridePose = 'happy_hop';
    this.player.facePoint(mp.x, mp.z);
    this.cameraRig.setMiniGameOverride(
      new THREE.Vector3(mp.x + 1.8, gy + 3.1, mp.z + 5.6),
      new THREE.Vector3(mp.x - 0.6, gy + 0.9, mp.z)
    );
    this.spatialAudio?.playBark(true);
    this.feedbackFX?.spawnBurst(mp, 0xFFCF70, 10, 2.0);

    document.getElementById('hud')?.classList.add('hidden');
    this.overlayEl.classList.remove('hidden');
    this.overlayEl.innerHTML = `
      <div class="mg-top-bar" style="justify-content:flex-end;">
        <button class="action-btn" id="ob-skip" type="button">Skip Intro ▸</button>
      </div>
      <div style="flex:1;pointer-events:none;"></div>
      <div class="onboarding-card">
        <img class="breed-portrait lg" src="./portraits/golden_mentor.png" alt="${mName}" />
        <div class="onboarding-body">
          <h3>☀️ Good Morning! Meet ${mName}</h3>
          <p>Your loyal Mentor Dog is ready to run the sanctuary with you. Give ${mName} a warm belly rub to start Day 1!</p>
        </div>
        <button class="action-btn primary large" id="ob-belly" type="button">❤️ Rub ${mName}'s Belly!</button>
      </div>
    `;

    this.overlayEl.querySelector('#ob-skip').addEventListener('click', () => {
      this._finish(onComplete);
    });

    this.overlayEl.querySelector('#ob-belly').addEventListener('click', () => {
      this.dogAI.mentorOverridePose = null;
      this.dogAI.mentorTargetPos = null;
      this.overlayEl.innerHTML = '';
      this.overlayEl.classList.add('hidden');
      this.active = false;

      // Stage 2: Launch real Close-Up Belly Rub with Milo -> then Stage 3 Homestead Glide!
      onStartBellyRub(() => {
        this._showGateAndHomesteadGlide(state, villagerManager, onComplete);
      });
    });
  }

  _showGateAndHomesteadGlide(state, villagerManager, onComplete) {
    this.active = true;
    const gate = LANDMARKS.adoptionGate;
    const gy = getTerrainHeight(gate.x, gate.z);

    // Smooth cinematic glide right over Barnaby & Pip at the Adoption Gate!
    this.cameraRig.setMiniGameOverride(
      new THREE.Vector3(gate.x + 2.5, gy + 8.5, gate.z + 10.5),
      new THREE.Vector3(gate.x - 1.0, gy + 1.0, gate.z - 2.2)
    );
    this.spatialAudio?.playChime([523.25, 659.25, 783.99], 0.065);
    if (villagerManager.daycareVisitor) {
      this.feedbackFX?.spawnBurst(villagerManager.daycareVisitor.pos, 0xFFCF70, 10, 2.0);
    }

    document.getElementById('hud')?.classList.add('hidden');
    this.overlayEl.classList.remove('hidden');
    this.overlayEl.innerHTML = `
      <div class="mg-top-bar" style="justify-content:flex-end;">
        <button class="action-btn" id="ob-skip2" type="button">Skip ▸</button>
      </div>
      <div style="flex:1;pointer-events:none;"></div>
      <div class="onboarding-card">
        <img class="breed-portrait lg" src="./portraits/corgi.png" alt="Pip" />
        <div class="onboarding-body">
          <h3>🥐 Barnaby & Pip Are at Your Gate!</h3>
          <p>Follow the golden arrow at your feet: greet <strong>Barnaby</strong>, prep Pip's bowl, then follow <strong>${state.mentorDog.name}'s glowing scent trail</strong> north into the Woods!</p>
        </div>
        <button class="action-btn primary large" id="ob-play" type="button">🌿 Start Exploring!</button>
      </div>
    `;

    const done = () => this._finish(onComplete);
    this.overlayEl.querySelector('#ob-skip2').addEventListener('click', done);
    this.overlayEl.querySelector('#ob-play').addEventListener('click', done);
  }

  _finish(onComplete) {
    this.active = false;
    this.dogAI.mentorOverridePose = null;
    this.dogAI.mentorTargetPos = null;
    this.cameraRig.clearOverride();
    this.overlayEl.innerHTML = '';
    this.overlayEl.classList.add('hidden');
    document.getElementById('hud')?.classList.remove('hidden');
    onComplete?.();
  }
}
