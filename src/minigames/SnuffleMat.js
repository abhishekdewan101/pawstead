import * as THREE from 'three';

/**
 * 7. NOSEWORK SNUFFLE MAT (Foraged-Treat Puzzle Mini-Game)
 * - Phase 1 (Hide): Tap 3 soft felt pockets on the 4x3 Snuffle Mat to tuck away a fragrant foraged treat!
 * - Phase 2 (Sniff): Tap pockets to rustle felt flaps and follow Hot/Warm/Cool scent rings until your dog
 *   sniffs out all 3 hidden snacks!
 * - Connects Foraging directly to high-value Dog Enrichment (+28%), Trust (+14%), and +1 Bonus Focus!
 */
export class SnuffleMatMiniGame {
  constructor(ctx) {
    this.cameraRig = ctx.cameraRig;
    this.spatialAudio = ctx.spatialAudio;
    this.feedbackFX = ctx.feedbackFX;
    this.dogEnt = ctx.dogEnt;
    this.snackLabel = ctx.snackLabel || 'Wild Berries 🫐';

    this.phase = 'hide'; // 'hide' | 'sniff' | 'done'
    this.hiddenIndices = new Set();
    this.foundIndices = new Set();
    this.sniffedIndices = new Set();
    this.sniffsLeft = 8;
    this._finishTimer = null;
    this._onComplete = null;
  }

  mount(container, onComplete) {
    this._onComplete = onComplete;
    const p = this.dogEnt.rig.rootGroup.position.clone();
    this.dogEnt.overridePos = p;
    this.dogEnt.yaw = 0.25;
    this.dogEnt.overridePose = 'curious';

    this.cameraRig.setMiniGameOverride(
      new THREE.Vector3(p.x + 1.2, p.y + 3.0, p.z + 4.4),
      new THREE.Vector3(p.x, p.y + 0.6, p.z)
    );

    this._buildUI(container);
  }

  _buildUI(container) {
    container.innerHTML = `
      <div class="mg-top-bar">
        <div class="mg-panel">
          <h3 class="mg-title">🧩 Snuffle Puzzle Mat — ${this.dogEnt.dog.name}</h3>
          <p class="mg-sub" id="sm-sub">Phase 1: Tap 3 felt pockets to hide <strong>${this.snackLabel}</strong>!</p>
        </div>
        <button class="action-btn danger" id="sm-cancel" type="button">✕ Exit</button>
      </div>

      <div class="mg-panel snuffle-card">
        <div class="meter-label">
          <span id="sm-phase-label">Hidden: 0 / 3</span>
          <span id="sm-sniffs">👃 Ready to Sniff!</span>
        </div>
        <div class="snuffle-grid" id="sm-grid"></div>
      </div>

      <div class="mg-bottom-controls">
        <button class="action-btn primary large hidden" id="sm-start-sniff" type="button">🐾 Let ${this.dogEnt.dog.name} Sniff!</button>
      </div>
    `;

    this.subEl = container.querySelector('#sm-sub');
    this.phaseLabel = container.querySelector('#sm-phase-label');
    this.sniffsEl = container.querySelector('#sm-sniffs');
    this.gridEl = container.querySelector('#sm-grid');
    this.startSniffBtn = container.querySelector('#sm-start-sniff');

    container.querySelector('#sm-cancel').addEventListener('click', () => this.onCancel());
    this.startSniffBtn.addEventListener('click', () => this._enterSniffPhase());

    this.pocketEls = [];
    for (let i = 0; i < 12; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'snuffle-pocket';
      btn.innerHTML = '<span>🌿</span><small>Felt</small>';
      btn.addEventListener('click', () => this._onPocketTap(i));
      this.gridEl.appendChild(btn);
      this.pocketEls.push(btn);
    }
  }

  _onPocketTap(idx) {
    if (this.phase === 'hide') {
      if (this.hiddenIndices.has(idx)) {
        this.hiddenIndices.delete(idx);
        this.pocketEls[idx].classList.remove('hidden-treat');
        this.pocketEls[idx].innerHTML = '<span>🌿</span><small>Felt</small>';
      } else if (this.hiddenIndices.size < 3) {
        this.hiddenIndices.add(idx);
        this.pocketEls[idx].classList.add('hidden-treat');
        this.pocketEls[idx].innerHTML = '<span>🐾</span><small>Tucked!</small>';
        this.spatialAudio?.playPop(640);
      }
      this.phaseLabel.textContent = `Hidden: ${this.hiddenIndices.size} / 3`;
      this.startSniffBtn.classList.toggle('hidden', this.hiddenIndices.size < 3);
    } else if (this.phase === 'sniff') {
      if (this.foundIndices.has(idx) || this.sniffedIndices.has(idx)) return;
      this.sniffedIndices.add(idx);
      this.sniffsLeft--;

      // Check direct hit vs Manhattan scent distance!
      if (this.hiddenIndices.has(idx)) {
        this.foundIndices.add(idx);
        this.pocketEls[idx].className = 'snuffle-pocket found';
        this.pocketEls[idx].innerHTML = '<span>🎉</span><small>Found!</small>';
        this.dogEnt.overridePose = 'play_bow';
        this.spatialAudio?.playChime([523.25, 783.99], 0.06);
        this.feedbackFX?.spawnBurst(this.dogEnt.rig.rootGroup.position, 0xFFCF70, 8, 1.8);
      } else {
        const r0 = Math.floor(idx / 4);
        const c0 = idx % 4;
        let minDist = 99;
        for (const h of this.hiddenIndices) {
          if (this.foundIndices.has(h)) continue;
          const d = Math.abs(Math.floor(h / 4) - r0) + Math.abs((h % 4) - c0);
          if (d < minDist) minDist = d;
        }
        if (minDist === 1) {
          this.pocketEls[idx].className = 'snuffle-pocket hot';
          this.pocketEls[idx].innerHTML = '<span>🔥</span><small>Hot!</small>';
          this.spatialAudio?.playPop(780);
        } else if (minDist === 2) {
          this.pocketEls[idx].className = 'snuffle-pocket warm';
          this.pocketEls[idx].innerHTML = '<span>☀️</span><small>Warm</small>';
          this.spatialAudio?.playPop(540);
        } else {
          this.pocketEls[idx].innerHTML = '<span>🍃</span><small>Cool</small>';
          this.spatialAudio?.playPop(380);
        }
      }

      this.phaseLabel.textContent = `Found: ${this.foundIndices.size} / 3`;
      this.sniffsEl.textContent = `👃 Sniffs left: ${this.sniffsLeft}`;

      if (this.foundIndices.size >= 3 || this.sniffsLeft <= 0) {
        this.phase = 'done';
        const allFound = this.foundIndices.size >= 3;
        this.subEl.textContent = allFound
          ? `🌟 Nosework Master! ${this.dogEnt.dog.name} found all 3 hidden snacks (+1 Bonus Focus!)`
          : `🐾 Fun sniff session! Found ${this.foundIndices.size}/3 hidden treats.`;
        this.spatialAudio?.playChime([523.25, 659.25, 783.99, 1046.5], 0.07);
        this._finishTimer = setTimeout(() => {
          this._onComplete?.({
            completed: true,
            foundCount: this.foundIndices.size,
            perfect: allFound
          });
        }, 950);
      }
    }
  }

  _enterSniffPhase() {
    this.phase = 'sniff';
    this.startSniffBtn.classList.add('hidden');
    // Shuffle the 3 hidden pockets slightly so the player actually plays hot/warm/cool nosework!
    const shuffled = new Set();
    while (shuffled.size < 3) {
      shuffled.add(Math.floor(Math.random() * 12));
    }
    this.hiddenIndices = shuffled;
    this.sniffedIndices.clear();
    for (let i = 0; i < 12; i++) {
      this.pocketEls[i].className = 'snuffle-pocket';
      this.pocketEls[i].innerHTML = '<span>🌿</span><small>Sniff</small>';
    }
    this.subEl.textContent = `Phase 2: Tap felt flaps to guide ${this.dogEnt.dog.name}'s nose! Follow 🔥 Hot / ☀️ Warm scent rings!`;
    this.phaseLabel.textContent = 'Found: 0 / 3';
    this.sniffsEl.textContent = `👃 Sniffs left: ${this.sniffsLeft}`;
    this.dogEnt.overridePose = 'point_whimper';
    this.spatialAudio?.playBark(true);
  }

  onCancel() {
    this._onComplete?.({ completed: false });
  }

  unmount() {
    clearTimeout(this._finishTimer);
    this.dogEnt.overridePos = null;
    this.dogEnt.overridePose = null;
  }
}
