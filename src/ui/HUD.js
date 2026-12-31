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
    this.elCompassTrack = document.getElementById('compass-track');
    this.elObjective = document.getElementById('hud-objective');
    this.elToastStack = document.getElementById('toast-stack');

    this.elPromptWrap = document.getElementById('interact-prompt-wrap');
    this.elPromptKey = document.getElementById('interact-key');
    this.elPromptText = document.getElementById('interact-text');
    this.elTouchInteractLabel = document.getElementById('touch-interact-label');

    this.invEls = {
      kibble: document.getElementById('inv-kibble'),
      jerkyTreats: document.getElementById('inv-treats'),
      shampoo: document.getElementById('inv-shampoo'),
      berries: document.getElementById('inv-berries'),
      herbs: document.getElementById('inv-herbs'),
      chamomile: document.getElementById('inv-chamomile'),
      pinecones: document.getElementById('inv-pinecones'),
      timber: document.getElementById('inv-timber'),
      homemadeBiscuits: document.getElementById('inv-biscuits')
    };
  }

  formatClock(minutes) {
    const h = Math.floor(minutes / 60);
    const m = Math.floor(minutes % 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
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
    }, 3600);
    while (this.elToastStack.children.length > 4) {
      this.elToastStack.firstChild.remove();
    }
  }

  setPrompt(promptObj, touchMode = false) {
    if (!promptObj) {
      this.elPromptWrap.classList.add('hidden');
      if (this.elTouchInteractLabel) this.elTouchInteractLabel.textContent = 'Act';
      return;
    }
    this.elPromptWrap.classList.remove('hidden');
    this.elPromptKey.textContent = touchMode ? 'TAP' : promptObj.key || 'E';
    this.elPromptText.textContent = promptObj.label;
    if (this.elTouchInteractLabel) {
      this.elTouchInteractLabel.textContent = promptObj.shortLabel || 'Act';
    }
  }

  update(state, playerPos, playerYaw, strayManager, villagerManager, leashedRescue) {
    this.elDay.textContent = `Day ${state.day}`;
    this.elClock.textContent = this.formatClock(state.timeOfDay);
    this.elWeather.textContent = state.weather === 'sunshower' ? '🌦️' : '☀️';
    this.elCoins.textContent = String(state.coins);
    this.elRep.textContent = String(state.reputation);
    this.elRegion.textContent = getRegionName(playerPos.x, playerPos.z);

    const cap = getKennelCapacity(state);
    this.elDogCount.textContent = `${state.sanctuaryDogs.length}/${cap}`;

    // Inventory strip
    const inv = state.inventory;
    this.invEls.kibble.textContent = inv.kibble;
    this.invEls.jerkyTreats.textContent = inv.jerkyTreats;
    this.invEls.shampoo.textContent = (inv.shampoo || 0) + (inv.oatWash || 0);
    this.invEls.berries.textContent = inv.berries || 0;
    this.invEls.herbs.textContent = inv.herbs || 0;
    if (this.invEls.chamomile) this.invEls.chamomile.textContent = inv.chamomile || 0;
    if (this.invEls.pinecones) this.invEls.pinecones.textContent = inv.pinecones || 0;
    this.invEls.timber.textContent = inv.timber || 0;
    this.invEls.homemadeBiscuits.textContent =
      (inv.homemadeBiscuits || 0) + (inv.chamomileChews || 0);

    this._updateCompass(state, playerPos, strayManager, villagerManager);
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
      const beat = Math.max(1, state.day1Beat || 1);
      const dogName = state.sanctuaryDogs?.[0]?.name || 'Rescue Pup';
      const stepLabels = {
        1: `Day 1 (1/6) · 🥐 Greet Barnaby & Pip at Gate`,
        2: `Day 1 (2/6) · 🍲 Prep Pip's Meal at Meal Bench`,
        3: `Day 1 (3/6) · 🐾 Follow ${mName} & Rescue Stray`,
        4: `Day 1 (4/6) · 🫧 Wash ${dogName} at Wash Tub`,
        5: `Day 1 (5/6) · ❤️ Feed or Play with ${dogName}!`,
        6: state.daycare?.pickedUp
          ? `Day 1 (6/6) · 🌙 Rest at Cabin Porch for Day 2!`
          : `Day 1 (6/6) · 🪙 Collect Pip's Pickup Pay at Gate`
      };
      this._setObjectiveHtml(
        `<span class="goal-strip"><span class="goal-step active">${stepLabels[beat] || stepLabels[6]}</span></span>`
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
