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
          <h3>☀️ Day 1 · Welcome to Pawstead!</h3>
          <p>Meet <strong>${mName}</strong>, your loyal Mentor Dog. Over this 3-day demo you’ll rescue & bond with a stray, build an Agility Ramp, train them, and find them a forever home!</p>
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
          <h3>Day 1 (Step 1/6) · Welcome Pip for Daycare!</h3>
          <p>Follow the <strong>golden arrow at your feet</strong> straight to Barnaby at the Gate. No rush — the clock waits for you during the demo steps!</p>
        </div>
        <button class="action-btn primary large" id="ob-play" type="button">🐾 Let's Go!</button>
      </div>
    `;

    const done = () => this._finish(onComplete);
    this.overlayEl.querySelector('#ob-skip2').addEventListener('click', done);
    this.overlayEl.querySelector('#ob-play').addEventListener('click', done);
  }

  /**
   * Visual, Interactive Sneak Coaching Beat on Day 1 as you near your first hiding stray (S1)!
   * Frames Biscuit peeking from the hollow log, shows exact Touch/Desktop Sneak cue,
   * and activates Sneak immediately so the player feels soft footsteps right away.
   */
  startSneakLesson(state, stray, touchMode, onStartSneaking) {
    this.active = true;
    const sp = stray.worldPos;
    const gy = getTerrainHeight(sp.x, sp.z);
    const dogName = stray.dogData.name;
    const breedId = stray.dogData.breedId || 'scruffy_terrier';

    // Frame Biscuit peeking behind the hollow log + Milo crouched calmly nearby!
    this.player.facePoint(sp.x, sp.z);
    this.cameraRig.setMiniGameOverride(
      new THREE.Vector3(sp.x + 2.4, gy + 4.0, sp.z + 8.6),
      new THREE.Vector3(sp.x, gy + 0.85, sp.z)
    );
    this.spatialAudio?.playSpatialWhimper(sp, 1.12);
    this.feedbackFX?.spawnBurst(sp, 0xFFCF70, 8, 1.8);

    const howText = touchMode
      ? `Strays startle if you run! Tap <strong>🤫 Sneak</strong> (or tilt your joystick gently) to creep close quietly, then tap <strong>Rescue</strong>!`
      : `Strays startle if you run! Hold <strong>Shift</strong> (or click <strong>🤫 Sneak</strong> / press <strong>C</strong>) to creep close quietly, then press <strong>E</strong>!`;

    document.getElementById('hud')?.classList.add('hidden');
    this.overlayEl.classList.remove('hidden');
    this.overlayEl.innerHTML = `
      <div class="onboarding-backdrop" id="ob-sneak-backdrop"></div>
      <div class="mg-top-bar" style="justify-content:flex-end;">
        <button class="action-btn" id="ob-sneak-skip" type="button">✕ Skip</button>
      </div>
      <div style="flex:1;pointer-events:none;"></div>
      <div class="onboarding-card">
        <button class="card-close-x" id="ob-sneak-x" type="button" aria-label="Close">✕</button>
        <img class="breed-portrait lg" src="./portraits/${breedId}.png" alt="${dogName}" />
        <div class="onboarding-body">
          <h3>🤫 Shh! Sneak Up Gently to ${dogName}</h3>
          <p>${howText}</p>
        </div>
        <button class="action-btn primary large" id="ob-sneak-go" type="button">🤫 Turn On Sneak & Creep Close!</button>
      </div>
    `;

    const finishWithSneak = (enableSneak) => {
      this._finish(() => onStartSneaking?.(enableSneak));
    };
    this._activeDismiss = () => finishWithSneak(true);
    this.overlayEl.querySelector('#ob-sneak-backdrop')?.addEventListener('click', () => finishWithSneak(true));
    this.overlayEl.querySelector('#ob-sneak-x')?.addEventListener('click', () => finishWithSneak(false));
    this.overlayEl.querySelector('#ob-sneak-skip')?.addEventListener('click', () => finishWithSneak(false));
    this.overlayEl.querySelector('#ob-sneak-go')?.addEventListener('click', () => finishWithSneak(true));
  }

  /**
   * Unified Prominent Storybook Card — tap ANYWHERE outside, press ✕, or press Space/Esc to dismiss!
   */
  showStepCard({ portrait, title, body, buttonLabel, focusWorldPos, onContinue }) {
    this.active = true;
    if (focusWorldPos) {
      const fy = getTerrainHeight(focusWorldPos.x, focusWorldPos.z);
      this.cameraRig.setMiniGameOverride(
        new THREE.Vector3(focusWorldPos.x + 2.6, fy + 8.0, focusWorldPos.z + 10.5),
        new THREE.Vector3(focusWorldPos.x, fy + 1.0, focusWorldPos.z)
      );
      this.feedbackFX?.spawnBurst(
        new THREE.Vector3(focusWorldPos.x, fy + 0.8, focusWorldPos.z),
        0xFFCF70,
        10,
        2.0
      );
    }
    this.spatialAudio?.playChime([523.25, 659.25, 783.99], 0.06);

    document.getElementById('hud')?.classList.add('hidden');
    this.overlayEl.classList.remove('hidden');
    this.overlayEl.innerHTML = `
      <div class="onboarding-backdrop" id="ob-step-backdrop"></div>
      <div class="mg-top-bar" style="justify-content:flex-end;">
        <button class="action-btn" id="ob-step-skip" type="button">✕ Close</button>
      </div>
      <div style="flex:1;pointer-events:none;"></div>
      <div class="onboarding-card">
        <button class="card-close-x" id="ob-step-x" type="button" aria-label="Close">✕</button>
        <img class="breed-portrait lg" src="./portraits/${portrait || 'golden_mentor'}.png" alt="Guide" />
        <div class="onboarding-body">
          <h3>${title}</h3>
          <p>${body}</p>
        </div>
        <button class="action-btn primary large" id="ob-step-go" type="button">${buttonLabel || '🐾 Got It!'}</button>
      </div>
    `;

    const done = () => this._finish(onContinue);
    this._activeDismiss = done;
    this.overlayEl.querySelector('#ob-step-backdrop')?.addEventListener('click', done);
    this.overlayEl.querySelector('#ob-step-x')?.addEventListener('click', done);
    this.overlayEl.querySelector('#ob-step-skip')?.addEventListener('click', done);
    this.overlayEl.querySelector('#ob-step-go')?.addEventListener('click', done);
  }

  dismissActive() {
    if (!this.active) return false;
    if (this._activeDismiss) {
      const fn = this._activeDismiss;
      this._activeDismiss = null;
      fn();
    } else {
      this._finish();
    }
    return true;
  }

  _finish(onComplete) {
    this.active = false;
    this._activeDismiss = null;
    this.dogAI.mentorOverridePose = null;
    this.dogAI.mentorTargetPos = null;
    this.cameraRig.clearOverride();
    this.overlayEl.innerHTML = '';
    this.overlayEl.classList.add('hidden');
    document.getElementById('hud')?.classList.remove('hidden');
    onComplete?.();
  }
}
