import { LANDMARKS, getRegionName } from '../world/WorldCoords.js';
import { getKennelCapacity } from '../systems/GameState.js';

export class HUD {
  constructor() {
    this.elDay = document.getElementById('hud-day-label');
    this.elClock = document.getElementById('hud-clock-label');
    this.elWeather = document.getElementById('hud-weather-icon');
    this.elCoins = document.getElementById('hud-coins');
    this.elRep = document.getElementById('hud-rep');
    this.elRegion = document.getElementById('hud-region');
    this.elDogCount = document.getElementById('hud-dog-count');
    this.elCompassWrap = document.getElementById('hud-compass-wrap');
    this.elCompassTrack = document.getElementById('compass-track');
    this.elObjective = document.getElementById('hud-objective');
    this.elToastStack = document.getElementById('toast-stack');

    this.elPromptWrap = document.getElementById('interact-prompt-wrap');
    this.elPromptKey = document.getElementById('interact-key');
    this.elPromptText = document.getElementById('interact-text');
    this.elTouchInteract = document.getElementById('touch-interact');
    this.elTouchInteractLabel = document.getElementById('touch-interact-label');

    this.elNudge = document.getElementById('cozy-nudge');
    this.elNudgeImg = document.getElementById('cozy-nudge-img');
    this.elNudgeText = document.getElementById('cozy-nudge-text');
    this._nudgeTimer = null;
    document.getElementById('cozy-nudge-close')?.addEventListener('click', () => this.dismissNudge());

    // Progressive control buttons (revealed only when relevant!)
    this.btnSneakDesk = document.getElementById('btn-sneak-desktop');
    this.btnFetchDesk = document.getElementById('btn-fetch-desktop');
    this.btnBuildDesk = document.getElementById('btn-build-desktop');
    this.btnSneakTouch = document.getElementById('touch-sneak');
    this.btnFetchTouch = document.getElementById('touch-fetch');
    this.btnBuildTouch = document.getElementById('touch-build');

    this.compassEnabled = false; // Hidden by default on Day 1 for an uncluttered cozy screen!
    this._lastObjHtml = '';
  }

  formatClock(minutes) {
    const h = Math.floor(minutes / 60);
    const m = Math.floor(minutes % 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  toggleCompass() {
    this.compassEnabled = !this.compassEnabled;
    if (this.elCompassWrap) {
      this.elCompassWrap.classList.toggle('hidden', !this.compassEnabled);
    }
    return this.compassEnabled;
  }

  showNudge({ portrait = 'golden_mentor', text = '', duration = 11000 }) {
    if (!this.elNudge || !text) return;
    clearTimeout(this._nudgeTimer);
    if (this.elNudgeImg) this.elNudgeImg.src = `./portraits/${portrait}.png`;
    if (this.elNudgeText) this.elNudgeText.innerHTML = text;
    this.elNudge.classList.remove('hidden');
    if (duration > 0) {
      this._nudgeTimer = setTimeout(() => this.dismissNudge(), duration);
    }
  }

  dismissNudge() {
    clearTimeout(this._nudgeTimer);
    this.elNudge?.classList.add('hidden');
  }

  toast(message, kind = 'ok') {
    if (!this.elToastStack) return;
    const div = document.createElement('div');
    div.className = `toast ${kind === 'warn' ? 'warn' : kind === 'alert' ? 'alert' : ''}`;
    div.textContent = message;
    this.elToastStack.appendChild(div);
    setTimeout(() => {
      div.style.opacity = '0';
      div.style.transition = 'opacity 0.25s ease';
      setTimeout(() => div.remove(), 260);
    }, 3200);
    while (this.elToastStack.children.length > 2) {
      this.elToastStack.firstChild.remove();
    }
  }

  setPrompt(promptObj, touchMode = false) {
    if (!promptObj) {
      this.elPromptWrap.classList.add('hidden');
      if (this.elTouchInteractLabel) this.elTouchInteractLabel.textContent = 'Act';
      this.elTouchInteract?.classList.add('dimmed');
      return;
    }
    this.elPromptWrap.classList.remove('hidden');
    this.elPromptKey.textContent = touchMode ? 'TAP' : promptObj.key || 'E';
    this.elPromptText.textContent = promptObj.label;
    if (this.elTouchInteractLabel) {
      this.elTouchInteractLabel.textContent = promptObj.shortLabel || 'Act';
    }
    this.elTouchInteract?.classList.remove('dimmed');
  }

  syncProgressiveControls(state, builderActive = false) {
    const showSneak = state.day >= 2 || !!state.sneakUnlocked;
    const showFetch = state.day >= 2 || (state.day === 1 && state.day1Beat >= 2);
    const showBuild = !!state.pendingBuildItem || builderActive;

    this.btnSneakDesk?.classList.toggle('hidden', !showSneak);
    this.btnSneakTouch?.classList.toggle('hidden', !showSneak);
    this.btnFetchDesk?.classList.toggle('hidden', !showFetch);
    this.btnFetchTouch?.classList.toggle('hidden', !showFetch);
    this.btnBuildDesk?.classList.toggle('hidden', !showBuild);
    this.btnBuildTouch?.classList.toggle('hidden', !showBuild);

    if (this.elCompassWrap) {
      this.elCompassWrap.classList.toggle('hidden', !this.compassEnabled);
    }
  }

  update(state, playerPos, playerYaw, strayManager, villagerManager, leashedRescue, builderActive = false) {
    this.elDay.textContent = `Day ${state.day}`;
    this.elClock.textContent = this.formatClock(state.timeOfDay);
    this.elWeather.textContent = state.weather === 'sunshower' ? '🌦️' : '☀️';
    this.elCoins.textContent = String(state.coins);
    this.elRep.textContent = String(state.reputation);
    if (this.elRegion) this.elRegion.textContent = getRegionName(playerPos.x, playerPos.z);

    const cap = getKennelCapacity(state);
    if (this.elDogCount) this.elDogCount.textContent = `${state.sanctuaryDogs.length}/${cap}`;

    this.syncProgressiveControls(state, builderActive);
    if (this.compassEnabled) {
      this._updateCompass(state, playerPos, strayManager, villagerManager);
    }
    this._updateObjective(state, leashedRescue, villagerManager);
  }

  _updateCompass(state, playerPos, strayManager, villagerManager) {
    // Fixed screen-oriented compass: N = top (-Z), E = right (+X), S = bottom (+Z), W = left (-X)
    // Display relative bearing markers mapped across [-180..+180] centered on North (0 deg)
    const pois = [
      { label: 'N', angle: 0, cls: '' },
      { label: 'E', angle: 90, cls: '' },
      { label: 'W', angle: -90, cls: '' },
      { label: '🏠', target: LANDMARKS.sanctuaryCenter, cls: 'poi' },
      { label: '🏘️', target: LANDMARKS.villageSquare, cls: 'poi' }
    ];

    for (const s of strayManager.activeStrays) {
      if (s.markedDen) {
        pois.push({ label: '🐾', target: s.worldPos, cls: 'poi den' });
      }
    }

    if (
      villagerManager.adoptionVisitors.length > 0 ||
      villagerManager.daycareVisitor ||
      villagerManager.rescueDropoffVisitor
    ) {
      pois.push({ label: '💌', target: LANDMARKS.adoptionGate, cls: 'poi visitor' });
    }

    let html = '';
    for (const p of pois) {
      let deg = p.angle;
      let suffix = '';
      if (p.target) {
        const dx = p.target.x - playerPos.x;
        const dz = p.target.z - playerPos.z;
        if (Math.hypot(dx, dz) < 6) continue;
        // Bearing: 0 = North (-Z), +90 = East (+X), -90 = West (-X), ±180 = South (+Z)
        deg = (Math.atan2(dx, -dz) * 180) / Math.PI;
        if (Math.abs(deg) > 135) {
          // Directly south behind player — place cleanly at center-bottom badge instead of flipping left/right!
          html += `<span class="compass-marker ${p.cls}" style="left:50%;opacity:0.88;">↓${p.label}</span>`;
          continue;
        }
        if (deg > 110) suffix = '▸';
        else if (deg < -110) suffix = '◂';
      }
      const clamped = Math.max(-110, Math.min(110, deg));
      const leftPct = 50 + (clamped / 110) * 44;
      html += `<span class="compass-marker ${p.cls}" style="left:${leftPct.toFixed(1)}%">${suffix === '◂' ? suffix : ''}${p.label}${suffix === '▸' ? suffix : ''}</span>`;
    }
    this.elCompassTrack.innerHTML = html;
  }

  _setObjectiveHtml(html) {
    if (this._lastObjHtml === html) return;
    this._lastObjHtml = html;
    if (html) {
      this.elObjective.innerHTML = html;
      this.elObjective.classList.remove('hidden');
    } else {
      this.elObjective.innerHTML = '';
      this.elObjective.classList.add('hidden');
    }
  }

  _updateObjective(state, leashedRescue, villagerManager) {
    const mName = state.mentorDog.name;

    if (leashedRescue) {
      this._setObjectiveHtml(
        `<span class="goal-strip"><span class="goal-step active">🐾 Lead ${leashedRescue.dogData.name} → 🏡 Gate</span></span>`
      );
      return;
    }

    if (state.pendingBuildItem) {
      this._setObjectiveHtml(
        `<span class="goal-strip"><span class="goal-step active">🔨 Place ${state.pendingBuildItem.name} in Yard</span></span>`
      );
      return;
    }

    if (state.day === 1) {
      const beat = state.day1Beat || 0;
      const dog = state.sanctuaryDogs?.[0];
      const dogName = dog?.name || 'Biscuit';
      let label = '';
      if (beat === 0) {
        label = `☀️ Explore your yard & pet ${mName}`;
      } else if (beat === 1) {
        label = `🐾 Follow ${mName} outside the Gate`;
      } else if (beat === 2) {
        const needsBath = dog && !dog.bathedSinceArrival;
        label = needsBath
          ? `🏡 Care for ${dogName}: Wash, Feed & Play`
          : `❤️ Bond with ${dogName} (Feed or Play), or Rest at Cabin`;
      } else {
        label = `🌙 Rest at Cabin Porch when ready for Day 2`;
      }
      this._setObjectiveHtml(
        `<span class="goal-strip"><span class="goal-step active">${label}</span></span>`
      );
      return;
    }

    if (state.day === 2) {
      const beat = Math.max(1, state.day2Beat || 1);
      const timber = state.inventory?.timber || 0;
      const dogName = state.sanctuaryDogs?.[0]?.name || 'your Rescue';
      const hasPendingRamp = state.pendingBuildItem?.id === 'agility_ramp';
      const stepLabels = {
        1: `Day 2 (1/4) · 🪵 Explore & Forage Timber (${timber}/4 🪵)`,
        2: hasPendingRamp
          ? `Day 2 (2/4) · 🔨 Press Build [B] in Yard to Place Ramp!`
          : `Day 2 (2/4) · 🔨 Buy Agility Ramp at Oak & Hammer (East)`,
        3: `Day 2 (3/4) · 🏃 Walk to Agility Ramp & Play Sprint!`,
        4: `Day 2 (4/4) · 🔔 Train ${dogName} at Training Lawn!`,
        5:
          state.daycare?.droppedOff && !state.daycare.pickedUp && villagerManager.daycareVisitor?.isPickup
            ? `Day 2 Done! · 🪙 Pickup ${state.daycare.dog?.name || 'Daycare Pup'} at Gate, then Rest`
            : `Day 2 Done! · 🌙 Rest at Cabin Porch for Adoption Day!`
      };
      this._setObjectiveHtml(
        `<span class="goal-strip"><span class="goal-step active">${stepLabels[beat] || stepLabels[5]}</span></span>`
      );
      return;
    }

    if (state.day === 3 && (state.day3Beat || 1) < 2) {
      this._setObjectiveHtml(
        `<span class="goal-strip"><span class="goal-step active">Day 3 · 💌 Meet Adopter at Gate to Rehome Your Trained Pup!</span></span>`
      );
      return;
    }

    let badge = '';
    if (villagerManager.rescueDropoffVisitor) {
      badge = `🐕 Found Stray at Gate!`;
    } else if (state.daycare?.droppedOff && !state.daycare.pickedUp && villagerManager.daycareVisitor?.isPickup) {
      const doneW = (state.daycare.objectives || []).filter((w) => w.done).length;
      const totW = (state.daycare.objectives || []).length;
      badge = `🪙 Daycare Pickup at Gate! (${doneW}/${totW} Wishes)`;
    } else if (state.daycare?.droppedOff && !state.daycare.pickedUp && state.daycare.objectives?.length) {
      const nextWish = state.daycare.objectives.find((w) => !w.done);
      if (nextWish) {
        badge = `🥐 ${state.daycare.dog.name}'s Wish: ${nextWish.label}`;
      }
    } else if (villagerManager.adoptionVisitors.length > 0) {
      badge = `💌 Adopters at Gate!`;
    } else if (state.timeOfDay >= 19 * 60) {
      badge = `🌙 Lantern Dusk · Rest at Cabin`;
    }

    this._setObjectiveHtml(
      badge ? `<span class="goal-strip"><span class="goal-step active">${badge}</span></span>` : ''
    );
  }
}
