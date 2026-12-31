import * as THREE from 'three';
import { LANDMARKS, getTerrainHeight } from '../world/WorldCoords.js';

/**
 * 3. COZY DOG KITCHEN (Upgraded Interactive Meal Prep!)
 * Replaces the dry balance bar with a joyful, tactile 3-step cooking experience:
 *   Step 1 — Scoop Kibble & Toss in Foraged Ingredients (Berries, Herbs, Chamomile, Biscuits)
 *            while watching the dog's live craving stars & excited bounce!
 *   Step 2 — Swirl your finger/mouse around the bowl to stir up a steaming gourmet meal!
 *   Step 3 — Watch your dog happily gobble it up with hearts & happy hops!
 */
export class BowlBalanceMiniGame {
  constructor(ctx) {
    this.cameraRig = ctx.cameraRig;
    this.buildingFactory = ctx.buildingFactory;
    this.spatialAudio = ctx.spatialAudio;
    this.feedbackFX = ctx.feedbackFX;
    this.gameState = ctx.gameState;
    this.dog = ctx.dog;
    this.dogEnt = ctx.dogEnt || null;
    this.breed = ctx.breed;
    this.personality = ctx.personality;
    this.isBatchMode = ctx.isBatchMode;
    this.touchMode = ctx.touchMode;

    this.phase = 'build'; // 'build' | 'stir' | 'eat'
    this.scoops = 0;
    this.neededScoops = this.isBatchMode ? 3 : 2;
    this.selectedToppers = [];
    this.stirProgress = 0;
    this.stirring = false;
    this._lastStirPos = null;
    this._stirSoundCd = 0;
    this._finishTimer = null;
    this._onComplete = null;
  }

  mount(container, onComplete) {
    this._onComplete = onComplete;
    const w = LANDMARKS.mealBench;
    const y = getTerrainHeight(w.x, w.z);

    // Bring the hungry dog right beside the Meal Prep Bench wagging eagerly!
    if (this.dogEnt) {
      this.dogEnt.overridePos = new THREE.Vector3(w.x - 1.9, y, w.z + 1.2);
      this.dogEnt.yaw = 0.65;
      this.dogEnt.overridePose = 'curious';
    }

    this.cameraRig.setMiniGameOverride(
      new THREE.Vector3(w.x - 0.3, y + 3.1, w.z + 4.8),
      new THREE.Vector3(w.x - 0.5, y + 1.25, w.z + 0.4)
    );

    this._buildUI(container);
    this._refreshBowlVisual();
  }

  _prefLabel(key) {
    if (key === 'berries') return 'Wild Berries 🫐';
    if (key === 'herbs') return 'Soothing Herbs 🌿';
    if (key === 'homemadeBiscuits') return 'Homemade Biscuit 🍪';
    return 'Foraged Topper';
  }

  _buildUI(container) {
    const inv = this.gameState.inventory;
    const pref = this.personality?.preferredTopper;
    const availBisc = inv.kibble <= 0 ? Math.max(0, inv.homemadeBiscuits - 1) : inv.homemadeBiscuits;

    const subtitle = this.isBatchMode
      ? 'Pack Gourmet Batch! Scoop kibble, toss in wild forage & swirl to serve everyone!'
      : `${this.dog.name} is craving <strong>${this._prefLabel(pref)}</strong>! Scoop kibble, add forage & swirl!`;

    container.innerHTML = `
      <div class="mg-top-bar">
        <div class="mg-panel" style="display:flex;align-items:center;gap:10px;">
          <img class="breed-portrait" src="./portraits/${this.dog.breedId || 'corgi'}.png" alt="${this.dog.name}" />
          <div>
            <h3 class="mg-title">🍲 Cozy Dog Kitchen — ${this.isBatchMode ? 'Pack Feast' : this.dog.name}</h3>
            <p class="mg-sub" id="ck-sub">${subtitle}</p>
          </div>
        </div>
        <button class="action-btn danger" id="ck-cancel" type="button">✕ Exit</button>
      </div>

      <div class="kitchen-stage" id="ck-stage">
        <div class="mixing-bowl" id="ck-bowl">
          <div class="bowl-contents" id="ck-contents"></div>
          <div class="bowl-label" id="ck-bowl-label">Tap Scoop!</div>
        </div>
      </div>

      <div class="mg-panel kitchen-tray" id="ck-tray">
        <div class="kitchen-ing-row">
          <button class="ing-btn primary" id="ck-scoop" type="button">
            <span>🥣 Scoop Kibble</span>
            <small id="ck-scoop-count">0 / ${this.neededScoops}</small>
          </button>
          <button class="ing-btn ${pref === 'berries' ? 'craved' : ''}" data-ing="berries" type="button" ${(inv.berries || 0) <= 0 ? 'disabled' : ''}>
            <span>🫐 Berries (${inv.berries || 0})</span>
            <small>${pref === 'berries' ? '★ Craved! +Focus' : '+1 Focus'}</small>
          </button>
          <button class="ing-btn ${pref === 'herbs' ? 'craved' : ''}" data-ing="herbs" type="button" ${(inv.herbs || 0) <= 0 ? 'disabled' : ''}>
            <span>🌿 Herbs (${inv.herbs || 0})</span>
            <small>${pref === 'herbs' ? '★ Craved! +Belly' : '+20% Wellness'}</small>
          </button>
          <button class="ing-btn" data-ing="chamomile" type="button" ${(inv.chamomile || 0) <= 0 ? 'disabled' : ''}>
            <span>🌼 Chamomile (${inv.chamomile || 0})</span>
            <small>Calms +12% Trust</small>
          </button>
          <button class="ing-btn ${pref === 'homemadeBiscuits' ? 'craved' : ''}" data-ing="homemadeBiscuits" type="button" ${availBisc <= 0 ? 'disabled' : ''}>
            <span>🍪 Biscuit (${availBisc})</span>
            <small>${pref === 'homemadeBiscuits' ? '★ Craved! +22%' : '+15% Trust'}</small>
          </button>
        </div>
        <div class="mg-bottom-controls" style="margin-top:8px;">
          <button class="action-btn amber large hidden" id="ck-go-stir" type="button">🥄 Swirl & Mix Meal!</button>
        </div>
      </div>
    `;

    this.subEl = container.querySelector('#ck-sub');
    this.bowlEl = container.querySelector('#ck-bowl');
    this.contentsEl = container.querySelector('#ck-contents');
    this.bowlLabel = container.querySelector('#ck-bowl-label');
    this.scoopBtn = container.querySelector('#ck-scoop');
    this.scoopCount = container.querySelector('#ck-scoop-count');
    this.goStirBtn = container.querySelector('#ck-go-stir');
    this.trayEl = container.querySelector('#ck-tray');

    container.querySelector('#ck-cancel').addEventListener('click', () => this.onCancel());

    this.scoopBtn.addEventListener('click', () => this._addScoop());
    container.querySelectorAll('[data-ing]').forEach((btn) => {
      btn.addEventListener('click', () => this._toggleIngredient(btn.dataset.ing, btn));
    });
    this.goStirBtn.addEventListener('click', () => this._enterStirPhase());

    // Swirl-to-stir gesture directly on the mixing bowl!
    const handleStir = (clientX, clientY, forced = null) => {
      if (this.phase !== 'stir') return;
      let dist = forced;
      if (dist === null) {
        if (this._lastStirPos) dist = Math.hypot(clientX - this._lastStirPos.x, clientY - this._lastStirPos.y);
        else dist = 6;
        this._lastStirPos = { x: clientX, y: clientY };
      }
      if (dist < 2) return;

      const r = this.bowlEl.getBoundingClientRect();
      const cx = r.left + r.width * 0.5;
      const cy = r.top + r.height * 0.5;
      if (Math.hypot(clientX - cx, clientY - cy) < r.width * 0.85) {
        this.stirProgress = Math.min(100, this.stirProgress + Math.min(14, dist * 0.28));
        this.contentsEl.style.transform = `rotate(${this.stirProgress * 7.2}deg)`;
        this.bowlLabel.textContent = `🥄 Mixing ${Math.round(this.stirProgress)}%`;
        this.buildingFactory.setScaleTilt(Math.sin(this.stirProgress * 0.22) * 0.22);

        if (this._stirSoundCd <= 0) {
          this._stirSoundCd = 0.12;
          this.spatialAudio?.playPop(460 + this.stirProgress * 3.5);
        }
        if (this.stirProgress >= 100) {
          this._serveAndChowDown();
        }
      }
    };

    this._onMove = (e) => {
      if (this.phase !== 'stir') return;
      if (!this.stirring && e.pointerType === 'mouse') return;
      handleStir(e.clientX, e.clientY);
    };
    this._onUp = () => {
      this.stirring = false;
      this._lastStirPos = null;
    };

    this.bowlEl.addEventListener('pointerdown', (e) => {
      if (this.phase === 'build') {
        this._addScoop();
        return;
      }
      if (this.phase === 'stir') {
        e.preventDefault();
        this.stirring = true;
        this._lastStirPos = { x: e.clientX, y: e.clientY };
        handleStir(e.clientX, e.clientY, 12);
      }
    });
    window.addEventListener('pointermove', this._onMove, { passive: true });
    window.addEventListener('pointerup', this._onUp);
    window.addEventListener('pointercancel', this._onUp);
  }

  _addScoop() {
    if (this.phase !== 'build' || this.scoops >= this.neededScoops) return;
    this.scoops++;
    this.spatialAudio?.playPop(520 + this.scoops * 80);
    this.buildingFactory.setScaleTilt((this.scoops / this.neededScoops - 0.5) * 0.3);
    if (this.dogEnt) this.dogEnt.overridePose = 'happy_hop';
    this._refreshBowlVisual();
  }

  _toggleIngredient(key, btn) {
    if (this.phase !== 'build') return;
    const idx = this.selectedToppers.indexOf(key);
    if (idx >= 0) {
      this.selectedToppers.splice(idx, 1);
      btn.classList.remove('selected');
    } else if (this.selectedToppers.length < 2) {
      this.selectedToppers.push(key);
      btn.classList.add('selected');
      this.spatialAudio?.playChime([659.25, 880], 0.05);
      if (this.dogEnt) {
        this.dogEnt.overridePose = 'play_bow';
        this.feedbackFX?.spawnBurst(this.dogEnt.rig.rootGroup.position, 0xFFCF70, 6, 1.4);
      }
    }
    this._refreshBowlVisual();
  }

  _refreshBowlVisual() {
    const iconMap = {
      berries: '🫐',
      herbs: '🌿',
      chamomile: '🌼',
      homemadeBiscuits: '🍪'
    };
    const chips = [];
    for (let i = 0; i < this.scoops; i++) chips.push('🥣');
    for (const t of this.selectedToppers) chips.push(iconMap[t] || '✨');
    this.contentsEl.innerHTML = chips.map((ic) => `<span class="bowl-chip">${ic}</span>`).join('');

    this.scoopCount.textContent = `${this.scoops} / ${this.neededScoops}`;
    const ready = this.scoops >= this.neededScoops;
    this.scoopBtn.disabled = ready;
    this.goStirBtn.classList.toggle('hidden', !ready);
    this.bowlLabel.textContent = ready
      ? '✨ Ready to Stir!'
      : `Scoop Kibble (${this.scoops}/${this.neededScoops})`;
  }

  _enterStirPhase() {
    this.phase = 'stir';
    this.trayEl.classList.add('hidden');
    this.bowlEl.classList.add('stir-active');
    this.bowlLabel.textContent = '🥄 Swirl Finger / Mouse Here!';
    this.subEl.textContent = `Swirl around the bowl to blend ${this.dog.name}'s gourmet meal!`;
    this.spatialAudio?.playPop(660);
  }

  _serveAndChowDown() {
    if (this.phase === 'eat') return;
    this.phase = 'eat';
    this.bowlEl.classList.add('hidden');
    this.subEl.textContent = `💛 Yum!! ${this.dog.name} is happily gobbling up the fresh meal!`;
    this.spatialAudio?.playBark(true);
    this.spatialAudio?.playChime([523.25, 659.25, 783.99, 1046.5], 0.065);

    if (this.dogEnt) {
      this.dogEnt.overridePose = 'chew_toy';
      const dp = this.dogEnt.rig.rootGroup.position;
      this.feedbackFX?.spawnBurst(dp, 0xFF8B8B, 12, 2.0);
      this.feedbackFX?.spawnPopup(dp, '🍲 Yum! ❤️', '#26562B');
      this.cameraRig.setMiniGameOverride(
        new THREE.Vector3(dp.x + 1.0, dp.y + 1.9, dp.z + 3.2),
        new THREE.Vector3(dp.x, dp.y + 0.65, dp.z)
      );
    }

    const matchedPref = this.selectedToppers.includes(this.personality?.preferredTopper);
    this._finishTimer = setTimeout(() => {
      this._onComplete?.({
        completed: true,
        balancedPour: true, // stirring cleanly always grants precision bonus!
        matchedPref,
        toppers: [...this.selectedToppers]
      });
    }, 1100);
  }

  handleAction(actionName) {
    if (actionName === 'space') {
      if (this.phase === 'build') {
        if (this.scoops < this.neededScoops) this._addScoop();
        else this._enterStirPhase();
        return true;
      }
      if (this.phase === 'stir') {
        this.stirProgress = Math.min(100, this.stirProgress + 28);
        this.contentsEl.style.transform = `rotate(${this.stirProgress * 7.2}deg)`;
        this.bowlLabel.textContent = `🥄 Mixing ${Math.round(this.stirProgress)}%`;
        this.spatialAudio?.playPop(520 + this.stirProgress * 3);
        if (this.stirProgress >= 100) this._serveAndChowDown();
        return true;
      }
    }
    return false;
  }

  update(dt) {
    if (this._stirSoundCd > 0) this._stirSoundCd -= dt;
  }

  onCancel() {
    this._onComplete?.({ completed: false });
  }

  unmount() {
    clearTimeout(this._finishTimer);
    window.removeEventListener('pointermove', this._onMove);
    window.removeEventListener('pointerup', this._onUp);
    window.removeEventListener('pointercancel', this._onUp);
    this.buildingFactory.setScaleTilt(0);
    if (this.dogEnt) {
      this.dogEnt.overridePos = null;
      this.dogEnt.overridePose = null;
    }
  }
}
