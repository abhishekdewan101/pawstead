import * as THREE from 'three';

/**
 * 6. BRUSH & SNUGGLE (Cozy Coat Brushing Mini-Game)
 * - Camera dollies close to your dog on the sunny lawn!
 * - Swipe/sweep smoothly across 5 glowing coat-grain targets while avoiding 2 ticklish spots (ears/paws).
 * - Builds coat shine, Trust (+18%), Hygiene (+20%), and Enrichment (+15%)!
 */
export class BrushAndSnuggleMiniGame {
  constructor(ctx) {
    this.cameraRig = ctx.cameraRig;
    this.spatialAudio = ctx.spatialAudio;
    this.feedbackFX = ctx.feedbackFX;
    this.dogEnt = ctx.dogEnt;

    this.strokes = [];
    this.sensitives = [];
    this.calmness = 100;
    this._dragging = false;
    this._lastPos = null;
    this._soundCd = 0;
    this._squirmTimer = null;
    this._finishTimer = null;
    this._done = false;
    this._onComplete = null;
  }

  mount(container, onComplete) {
    this._onComplete = onComplete;
    const p = this.dogEnt.rig.rootGroup.position.clone();
    this.dogEnt.overridePos = p;
    this.dogEnt.yaw = 0.45;
    this.dogEnt.overridePose = 'curious';

    this.cameraRig.setMiniGameOverride(
      new THREE.Vector3(p.x + 1.5, p.y + 2.35, p.z + 3.8),
      new THREE.Vector3(p.x, p.y + 0.8, p.z)
    );

    this._buildUI(container);
    this._spawnSpots();
  }

  _buildUI(container) {
    container.innerHTML = `
      <div class="mg-top-bar">
        <div class="mg-panel" style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;">
          <div>
            <h3 class="mg-title">🪥 Brush & Snuggle — ${this.dogEnt.dog.name}</h3>
            <p class="mg-sub" id="bs-sub">Swipe gently along the 5 golden coat patches! Dodge red ticklish spots!</p>
          </div>
          <div class="meter-row">
            <div class="meter-label"><span>✨ Coat Sheen</span><span id="bs-pct">0%</span></div>
            <div class="meter-bar"><div class="meter-fill amber" id="bs-bar"></div></div>
          </div>
        </div>
        <button class="action-btn danger" id="bs-cancel" type="button">✕ Exit</button>
      </div>

      <div class="bath-stage" id="bs-stage"></div>
      <div class="gesture-hint" id="bs-gesture"><span class="gesture-hand swipe">🪥</span> Brush Golden Spots!</div>
    `;

    this.stageEl = container.querySelector('#bs-stage');
    this.gestureEl = container.querySelector('#bs-gesture');
    this.subEl = container.querySelector('#bs-sub');
    this.pctEl = container.querySelector('#bs-pct');
    this.barEl = container.querySelector('#bs-bar');

    container.querySelector('#bs-cancel').addEventListener('click', () => this.onCancel());

    this._onMove = (e) => {
      if (this._done) return;
      if (!this._dragging && e.pointerType === 'mouse') return;
      this._handleBrushMove(e.clientX, e.clientY);
    };
    this._onUp = () => {
      this._dragging = false;
      this._lastPos = null;
    };

    this.stageEl.addEventListener('pointerdown', (e) => {
      this._dragging = true;
      this._lastPos = { x: e.clientX, y: e.clientY };
      this._handleBrushMove(e.clientX, e.clientY, 14);
    });
    window.addEventListener('pointermove', this._onMove, { passive: true });
    window.addEventListener('pointerup', this._onUp);
    window.addEventListener('pointercancel', this._onUp);
  }

  _spawnSpots() {
    this.stageEl.innerHTML = '';
    const strokeCoords = [
      { x: 38, y: 42, arrow: '→' },
      { x: 50, y: 34, arrow: '→' },
      { x: 61, y: 44, arrow: '↘' },
      { x: 45, y: 58, arrow: '→' },
      { x: 56, y: 60, arrow: '↗' }
    ];
    this.strokes = strokeCoords.map((c, i) => {
      const el = document.createElement('div');
      el.className = 'brush-stroke';
      el.style.left = `${c.x}%`;
      el.style.top = `${c.y}%`;
      el.textContent = c.arrow;
      this.stageEl.appendChild(el);
      return { id: i, el, progress: 0, done: false };
    });

    const sensCoords = [
      { x: 31, y: 62 },
      { x: 68, y: 32 }
    ];
    this.sensitives = sensCoords.map((c, i) => {
      const el = document.createElement('div');
      el.className = 'brush-sensitive';
      el.style.left = `${c.x}%`;
      el.style.top = `${c.y}%`;
      el.textContent = '⚡';
      el.title = 'Ticklish spot!';
      this.stageEl.appendChild(el);
      return { id: i, el, cooldown: 0 };
    });
  }

  _handleBrushMove(clientX, clientY, forcedDist = null) {
    let dist = forcedDist;
    if (dist === null) {
      if (this._lastPos) dist = Math.hypot(clientX - this._lastPos.x, clientY - this._lastPos.y);
      else dist = 6;
      this._lastPos = { x: clientX, y: clientY };
    }
    if (dist < 2) return;
    if (this.gestureEl && dist > 10) {
      this.gestureEl.remove();
      this.gestureEl = null;
    }

    // Check ticklish sensitive spots first
    for (const s of this.sensitives) {
      if (s.cooldown > 0) continue;
      const r = s.el.getBoundingClientRect();
      if (Math.hypot(clientX - (r.left + r.width * 0.5), clientY - (r.top + r.height * 0.5)) < 32) {
        s.cooldown = 1.0;
        this.calmness = Math.max(40, this.calmness - 15);
        this.dogEnt.overridePose = 'squirm';
        this.spatialAudio?.playSoftError();
        this.subEl.textContent = '🐾 Oops, ticklish paw/ear! Brush the warm golden coat spots instead!';
        clearTimeout(this._squirmTimer);
        this._squirmTimer = setTimeout(() => {
          if (!this._done) this.dogEnt.overridePose = 'curious';
        }, 350);
        return;
      }
    }

    let totalProg = 0;
    for (const st of this.strokes) {
      if (st.done) {
        totalProg += 100;
        continue;
      }
      const r = st.el.getBoundingClientRect();
      if (Math.hypot(clientX - (r.left + r.width * 0.5), clientY - (r.top + r.height * 0.5)) < 48) {
        st.progress = Math.min(100, st.progress + Math.min(28, dist * 0.9));
        if (this._soundCd <= 0) {
          this.spatialAudio?.playScrub(0.4);
          this._soundCd = 0.09;
        }
        if (st.progress >= 100) {
          st.done = true;
          st.el.classList.add('done');
          st.el.textContent = '✨';
          this.dogEnt.overridePose = 'play_bow';
          this.spatialAudio?.playPop(740);
          this.feedbackFX?.spawnBurst(this.dogEnt.rig.rootGroup.position, 0xFFCF70, 6, 1.4);
        }
      }
      totalProg += st.progress;
    }

    const avg = Math.round(totalProg / this.strokes.length);
    this.pctEl.textContent = `${avg}%`;
    this.barEl.style.width = `${avg}%`;

    if (this.strokes.every((s) => s.done)) {
      this._done = true;
      const spotless = this.calmness >= 85;
      this.subEl.textContent = spotless
        ? `💛 Silky Smooth & Snuggled! ${this.dogEnt.dog.name} is beaming!`
        : `✨ Freshly Brushed! ${this.dogEnt.dog.name} wags happily!`;
      this.spatialAudio?.playChime([523.25, 659.25, 783.99, 1046.5], 0.07);
      this.feedbackFX?.spawnBurst(this.dogEnt.rig.rootGroup.position, 0xFF8B8B, 12, 2.0);
      this._finishTimer = setTimeout(() => {
        this._onComplete?.({ completed: true, spotless });
      }, 900);
    }
  }

  update(dt) {
    if (this._soundCd > 0) this._soundCd -= dt;
    for (const s of this.sensitives) {
      if (s.cooldown > 0) s.cooldown -= dt;
    }
  }

  onCancel() {
    this._onComplete?.({ completed: false });
  }

  unmount() {
    clearTimeout(this._finishTimer);
    clearTimeout(this._squirmTimer);
    window.removeEventListener('pointermove', this._onMove);
    window.removeEventListener('pointerup', this._onUp);
    window.removeEventListener('pointercancel', this._onUp);
    this.dogEnt.overridePos = null;
    this.dogEnt.overridePose = null;
  }
}
