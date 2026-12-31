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

    const questTarget = villagerManager.getActiveQuestTarget(state);
    if (questTarget) {
      pois.push({ label: '🔎', target: questTarget, cls: 'poi den' });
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

  _updateObjective(state, leashedRescue, villagerManager) {
    let text = '';
    const mName = state.mentorDog.name;

    if (leashedRescue) {
      text = `🐾 Lead ${leashedRescue.dogData.name} south back through the Sanctuary Adoption Gate!`;
    } else if (state.pendingBuildItem) {
      text = `🔨 Return to your Sanctuary Yard & press [B] / Build to place ${state.pendingBuildItem.name}!`;
    } else if (state.day === 1) {
      if (state.day1Beat === 0) {
        text = `💛 Welcome to Pawstead! Walk up to ${mName} and press [E] / Tap to pet your Mentor Dog.`;
      } else if (state.day1Beat === 1) {
        text = `🥐 Barnaby is at the North Gate with Pip for Daycare! Greet him, then try Bowl Balance at the Meal Bench.`;
      } else if (state.day1Beat === 2) {
        text = `👂 Walk north out the Gate — listen for gentle whimpers, watch amber ripples & ${mName}'s pointing paw! Sneak [Shift] to rescue!`;
      } else if (state.day1Beat === 3) {
        text = `🫧 Your rescued stray is muddy! Head to the Wash Tub (SW corner of yard) for Scrub, Pluck & Dodge.`;
      } else if (state.day1Beat === 4) {
        text = `🔔 Head to the Training Lawn ring to run Lead & Mirror with ${mName} and cure a street habit!`;
      } else if (state.daycare?.droppedOff && !state.daycare.pickedUp && villagerManager.daycareVisitor) {
        text = `🪙 Barnaby is back at the Gate to pick up Pip (+${state.daycare.payout}c)! Then visit Willowbrook Village East or Sleep at Cabin.`;
      } else {
        text = `🏘️ Explore Willowbrook Village (East), forage in Whispering Woods, or Sleep at your Cabin porch!`;
      }
    } else if (state.daycare?.droppedOff && !state.daycare.pickedUp && villagerManager.daycareVisitor?.isPickup) {
      text = `🪙 ${state.daycare.villagerName} is at the Adoption Gate to pick up ${state.daycare.dog.name} (+${state.daycare.payout}c)!`;
    } else if (villagerManager.rescueDropoffVisitor) {
      const rv = villagerManager.rescueDropoffVisitor;
      text = `🐕 ${rv.villager.name} brought a found stray (${rv.dogData.name}) to your Adoption Gate!`;
    } else if (villagerManager.adoptionVisitors.length > 0) {
      text = `💌 Villager adopters are waiting at your Adoption Gate!`;
    } else if (state.timeOfDay >= 19 * 60) {
      text = `🌙 Evening lanterns are glowing! Head to your Cabin porch to sleep and view the Daily Ledger.`;
    }

    if (text) {
      this.elObjective.textContent = text;
      this.elObjective.classList.remove('hidden');
    } else {
      this.elObjective.classList.add('hidden');
    }
  }
}
