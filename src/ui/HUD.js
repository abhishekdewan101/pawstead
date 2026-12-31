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
    this.elNudgeAction = document.getElementById('cozy-nudge-action');
    this._nudgeActionFn = null;
    this._nudgeTimer = null;
    this._suppressAutoUntil = 0;
    this._hiddenByOverlay = false;
    this._lastStepKey = '';
    this._dismissedStepKey = '';
    this.elNudgeAction?.addEventListener('click', (e) => {
      e.stopPropagation();
      const fn = this._nudgeActionFn;
      if (fn) fn();
    });
    document.getElementById('cozy-nudge-close')?.addEventListener('click', () => {
      this._dismissedStepKey = this._lastStepKey;
      this.dismissNudge();
    });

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

  showNudge({ portrait = 'golden_mentor', text = '', duration = 0, stepKey = null, actionLabel = null, onAction = null }) {
    if (!this.elNudge || !text) return;
    clearTimeout(this._nudgeTimer);
    if (stepKey) {
      this._lastStepKey = stepKey;
      this._dismissedStepKey = '';
    }
    if (this.elNudgeImg) this.elNudgeImg.src = `./portraits/${portrait}.png`;
    if (this.elNudgeText) this.elNudgeText.innerHTML = text;
    if (this.elNudgeAction) {
      if (actionLabel && onAction) {
        this._nudgeActionFn = onAction;
        this.elNudgeAction.textContent = actionLabel;
        this.elNudgeAction.classList.remove('hidden');
      } else {
        this._nudgeActionFn = null;
        this.elNudgeAction.classList.add('hidden');
      }
    }
    this.elNudge.classList.remove('hidden');
    if (duration > 0) {
      this._nudgeTimer = setTimeout(() => this.dismissNudge(), duration);
    }
  }

  dismissNudge() {
    clearTimeout(this._nudgeTimer);
    this.elNudge?.classList.add('hidden');
  }

  /**
   * Immediately hides the current instruction popup the instant the player performs the action,
   * and gives a brief calm pause before the next step (if any) appears.
   */
  completeStepAndHide(pauseMs = 2000) {
    this.dismissNudge();
    this._suppressAutoUntil = performance.now() + pauseMs;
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

  update(state, playerPos, playerYaw, strayManager, villagerManager, leashedRescue, builderActive = false, modalOpen = false) {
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
    this._updateObjective(state, leashedRescue, villagerManager, strayManager, playerPos, builderActive, modalOpen);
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

  _setObjectiveHtml() {
    // Floating top objective bar permanently removed — ALL instructions route through
    // the prominent bottom-left portrait popup (#cozy-nudge) & the 3D golden arrow!
    this.elObjective?.classList.add('hidden');
  }

  _updateObjective(state, leashedRescue, villagerManager, strayManager = null, playerPos = null, builderActive = false, modalOpen = false) {
    this.elObjective?.classList.add('hidden');
    // Immediately hide instruction popup while the player is actively placing a build or inside a shop/menu modal!
    if (builderActive || modalOpen) {
      this._hiddenByOverlay = true;
      this.dismissNudge();
      return;
    }
    // Auto-clear Day 3 Finale once the player walks into Willowbrook Village to see their adopted pup!
    if (this._lastStepKey === 'd3_finale' && playerPos && playerPos.x > 42) {
      this._dismissedStepKey = 'd3_finale';
      this.dismissNudge();
      return;
    }
    if (performance.now() < this._suppressAutoUntil) return;
    const returningFromOverlay = this._hiddenByOverlay;
    this._hiddenByOverlay = false;

    const mName = state.mentorDog.name;
    const pup = state.sanctuaryDogs?.[0];
    const pupName = pup?.name || 'Biscuit';
    const pupPortrait = pup?.breedId || 'scruffy_terrier';

    let next = null;

    if (leashedRescue) {
      next = {
        key: `leash_${leashedRescue.dogData.id}`,
        portrait: leashedRescue.dogData.breedId || 'scruffy_terrier',
        text: `🐾 Follow the golden arrow to lead <strong>${leashedRescue.dogData.name}</strong> through your Sanctuary Gate!`
      };
    } else if (state.pendingBuildItem) {
      next = {
        key: `build_${state.pendingBuildItem.id}`,
        portrait: 'golden_mentor',
        text: `🔨 Walk inside your yard and press <strong>Build [B]</strong> to place your <strong>${state.pendingBuildItem.name}</strong>!`
      };
    } else if (state.day === 1) {
      const beat = state.day1Beat || 0;
      if (beat === 0) {
        next = {
          key: 'd1_b0',
          portrait: 'golden_mentor',
          text: `☀️ Welcome to Pawstead! Explore your yard and tap <strong>${mName}</strong> (or press <strong>E</strong>) to rub their belly.`
        };
      } else if (beat === 1 && strayManager && strayManager.activeStrays.length > 0) {
        if (!state.day1SneakTaught) {
          next = {
            key: 'd1_b1',
            portrait: 'golden_mentor',
            text: `🐾 <strong>${mName}</strong> caught a scent outside the Gate! Follow ${mName} and the golden arrow to find the shy stray.`
          };
        } else {
          next = {
            key: 'd1_b1_sneak',
            portrait: 'scruffy_terrier',
            text: `🤫 <strong>Sneak is ON!</strong> Creep gently toward <strong>Biscuit</strong> & tap Rescue!`
          };
        }
      } else if (beat === 2) {
        const needsBath = pup && !pup.bathedSinceArrival;
        next = needsBath
          ? {
              key: 'd1_b2_bath',
              portrait: pupPortrait,
              text: `🫧 <strong>${pupName}</strong> is home! Follow the arrow to the <strong>Wash Tub</strong> for a warm bath, then feed & play together.`
            }
          : {
              key: 'd1_b2_bond',
              portrait: pupPortrait,
              text: `❤️ <strong>${pupName}</strong> is clean! Cook a meal at the <strong>Kitchen Bench</strong> or play with them, then rest at your Cabin.`
            };
      } else if (beat >= 3) {
        next = {
          key: 'd1_b3',
          portrait: pupPortrait,
          text: `🌙 <strong>${pupName}</strong> is clean & settled! Follow the arrow to your <strong>Cabin Porch</strong> to rest for Day 2.`
        };
      }
    } else if (state.day === 2) {
      const dc = state.daycare;
      const dcName = dc?.dog?.name || 'Pip';
      const dcPortrait = dc?.dog?.breedId || 'corgi';
      const dcOwner = dc?.villagerName?.split(' ')[0] || 'Barnaby';

      if (dc?.active && !dc.droppedOff) {
        next = {
          key: 'd2_dc_greet',
          portrait: dcPortrait,
          text: `🥐 <strong>Day 2 · Doggy Daycare!</strong> ${dcOwner} is at your <strong>Adoption Gate</strong> with <strong>${dcName}</strong> — follow the arrow to welcome your Daycare guest before starting chores!`
        };
      } else if (dc?.active && dc.droppedOff && !dc.pickedUp && !dc.dog?.fedToday) {
        next = {
          key: 'd2_dc_feed',
          portrait: dcPortrait,
          text: `🍲 <strong>Care for ${dcName} First!</strong> Daycare dogs need meals before chores — follow the arrow to your <strong>Kitchen Bench</strong> to feed <strong>${dcName}</strong> (happy Daycare pups earn bonus coins & ⭐ Rep!).`
        };
      } else {
        const beat = Math.max(1, state.day2Beat || 1);
        const timber = state.inventory?.timber || 0;
        if (beat === 1 || (beat === 2 && !state.pendingBuildItem && timber < 4)) {
          next = {
            key: 'd2_b1',
            portrait: 'golden_mentor',
            text: `🪵 <strong>Day 2 Chores:</strong> ${dc?.droppedOff ? `${dcName} is happily fed! ` : ''}Explore the valley & forage Fallen Timber (<strong>${timber}/4 🪵</strong>) to build an Agility Ramp!`
          };
        } else if (beat === 2) {
          next = {
            key: 'd2_b2_buy',
            portrait: 'golden_mentor',
            text: `🔨 You have enough Timber! Follow the arrow <strong>East to Oak & Hammer</strong> to buy a <strong>Wooden Agility Ramp</strong>.`
          };
        } else if (beat === 3) {
          next = {
            key: 'd2_b3_run',
            portrait: pupPortrait,
            text: `🏃 Follow the arrow to your new <strong>Agility Ramp</strong> and tap it (or press <strong>E</strong>) to run the jumps!`
          };
        } else if (beat === 4) {
          next = {
            key: 'd2_b4_train',
            portrait: pupPortrait,
            text: `🔔 Follow the arrow to the <strong>Training Lawn</strong> to teach <strong>${pupName}</strong> a trait for Adoption Day tomorrow!`
          };
        } else {
          const dcPickup =
            dc?.droppedOff && !dc.pickedUp && villagerManager.daycareVisitor?.isPickup;
          next = dcPickup
            ? {
                key: 'd2_b5_pickup',
                portrait: dcPortrait,
                text: `🪙 <strong>${dc.villagerName}</strong> is at the Gate to pick up <strong>${dcName}</strong> — then rest at your Cabin Porch!`
              }
            : {
                key: 'd2_b5_sleep',
                portrait: pupPortrait,
                text: `🌟 <strong>${pupName}</strong> is trained & adoption-ready! Follow the arrow to your <strong>Cabin Porch</strong> for Adoption Day tomorrow.`
              };
        }
      }
    } else if (state.day === 3 && (state.day3Beat || 1) < 3) {
      const d3 = state.day3Beat || 1;
      if (d3 === 1 && state.sanctuaryDogs.length > 0) {
        next = {
          key: 'd3_b1_train',
          portrait: pupPortrait,
          text: `🔔 <strong>Day 3 Morning!</strong> Follow the arrow to the <strong>Training Lawn</strong> to practice one more skill with <strong>${pupName}</strong> before adopters visit!`
        };
      } else if (d3 === 2) {
        next = {
          key: 'd3_b2_adopt',
          portrait: pupPortrait,
          text: `💌 <strong>Adopter at the Gate!</strong> Follow the arrow to meet them and let <strong>${pupName}</strong> show off their tricks in an Adoption Showcase!`
        };
      }
    } else if (villagerManager.rescueDropoffVisitor) {
      next = {
        key: `dropoff_${state.day}`,
        portrait: 'golden_mentor',
        text: `🐕 A neighbor brought a found stray to your <strong>Adoption Gate</strong>! Follow the arrow to meet them.`
      };
    } else if (state.daycare?.droppedOff && !state.daycare.pickedUp && villagerManager.daycareVisitor?.isPickup) {
      const doneW = (state.daycare.objectives || []).filter((w) => w.done).length;
      const totW = (state.daycare.objectives || []).length;
      next = {
        key: `dcpickup_${state.day}`,
        portrait: state.daycare.dog?.breedId || 'corgi',
        text: `🪙 Daycare pickup at the Gate! (${doneW}/${totW} Wishes completed)`
      };
    } else if (villagerManager.adoptionVisitors.length > 0) {
      next = {
        key: `adopters_${state.day}`,
        portrait: 'golden_mentor',
        text: `💌 Loving adopters arrived at your <strong>Adoption Gate</strong>!`
      };
    } else if (state.timeOfDay >= 19 * 60) {
      next = {
        key: `dusk_${state.day}`,
        portrait: 'golden_mentor',
        text: `🌙 Cozy lantern dusk — head to your <strong>Cabin Porch</strong> whenever you're ready to rest.`
      };
    }

    if (!next) {
      if (this._lastStepKey && this._lastStepKey !== 'd3_finale') {
        this._lastStepKey = '';
        this.elNudge?.classList.add('hidden');
      }
      return;
    }

    if (next.key !== this._lastStepKey || (returningFromOverlay && this._dismissedStepKey !== next.key)) {
      this._lastStepKey = next.key;
      if (this._dismissedStepKey !== next.key) {
        this.showNudge({ portrait: next.portrait, text: next.text, duration: 0, stepKey: next.key });
      }
    } else if (
      next.key === 'd2_b1' &&
      this.elNudge &&
      !this.elNudge.classList.contains('hidden') &&
      this.elNudgeText &&
      this.elNudgeText.innerHTML !== next.text
    ) {
      // Live-update timber counter (e.g., 2/4 -> 3/4) cleanly without re-opening if dismissed!
      this.elNudgeText.innerHTML = next.text;
    }
  }
}
