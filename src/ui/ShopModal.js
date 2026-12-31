import {
  countUpgrade,
  getKennelCapacity,
  hasUpgrade
} from '../systems/GameState.js';
import { LANDMARKS, creekXAtMapZ, worldToMap } from '../world/WorldCoords.js';

const ITEM_LABELS = {
  berries: '🫐 Wild Berries',
  herbs: '🌿 Soothing Herbs',
  chamomile: '🌼 Wild Chamomile',
  pinecones: '🍄 Forest Pinecone',
  timber: '🪵 Fallen Timber',
  homemadeBiscuits: '🍪 Homemade Biscuits',
  oatWash: '🫧 Soothing Oat Wash',
  chamomileChews: '🌼 Calming Chamomile Chews',
  chewToys: '🦴 Carved Chew Toy',
  bouquets: '💐 Wildflower Bouquet',
  shinyTrinkets: '💎 Shiny Trinket',
  kibble: '🥣 Kibble',
  jerkyTreats: '🦴 Jerky Treats'
};

function fmtItem(key) {
  return ITEM_LABELS[key] || key;
}

function portraitImg(breedId, cls = '') {
  const safe = breedId || 'golden_mentor';
  return `<img class="breed-portrait ${cls}" src="./portraits/${safe}.png" alt="${safe}" />`;
}

/**
 * Cozy Parchment Modals:
 * - Paws & Provisions (Supplies & Mentor Gear)
 * - Oak & Hammer (Sanctuary Builds & Upgrades)
 * - Cabin Craft Bench (Homemade Biscuits & Oat Wash + Sleep)
 * - Bark Board & Market Stall (Odd Jobs + Sell Crafted Goods)
 * - Adoption Matchmaking Card
 * - Dog Selection Picker (for Bath / Meal / Mentor Training)
 * - Sanctuary Pack Roster & Traits
 * - World Mini-Map Blueprint
 * - Help & Controls
 */
export class ShopModal {
  constructor(overlayEl, cardEl, spatialAudio) {
    this.overlayEl = overlayEl;
    this.cardEl = cardEl;
    this.spatialAudio = spatialAudio;
    this.isOpen = false;
    this._onClose = null;

    this.overlayEl.addEventListener('click', (e) => {
      if (e.target === this.overlayEl) this.close();
    });
  }

  open(html, onBind, onClose = null) {
    this.isOpen = true;
    this._onClose = onClose;
    this.cardEl.innerHTML = html;
    this.overlayEl.classList.remove('hidden');
    this.cardEl.querySelector('[data-close-modal]')?.addEventListener('click', () => this.close());
    if (onBind) onBind(this.cardEl);
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.overlayEl.classList.add('hidden');
    this.cardEl.innerHTML = '';
    const cb = this._onClose;
    this._onClose = null;
    if (cb) cb();
  }

  openPawsAndProvisions(state, gameData, onPurchase) {
    const items = gameData.economy.shopItems;
    const rows = items
      .map((item) => {
        const owned =
          item.oneTime &&
          ((item.id === 'scentBandana' && state.mentorDog.gear.scentBandana) ||
            (item.id === 'trainingWhistle' && state.mentorDog.gear.trainingWhistle));
        const cantAfford = state.coins < item.costCoins;
        const desc =
          item.id === 'scentBandana'
            ? `Extends ${state.mentorDog.name}'s whimper tracking radius 32u → 44u.`
            : item.id === 'trainingWhistle'
              ? 'Widens Lead & Mirror clicker window & unlocks 1-session trait mastery!'
              : item.id === 'jerkyTreats'
                ? 'High-value rescue treats (+34% Calm in Read & Toss).'
                : item.id === 'shampoo'
                  ? 'Fresh wash supplies for bubbly Scrub, Pluck & Dodge.'
                  : 'Wholesome kibble for Bowl Balance meal prep.';
        return `
          <div class="item-card">
            <div>
              <h3>${item.name}</h3>
              <p>${desc}</p>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong>🪙 ${item.costCoins}</strong>
              <button class="action-btn primary" data-buy="${item.id}" ${owned || cantAfford ? 'disabled' : ''}>
                ${owned ? '✓ Equipped' : 'Buy'}
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    this.open(
      `
      <div class="modal-header">
        <h2>🛍️ Paws & Provisions · 🪙 ${state.coins}</h2>
        <button class="action-btn" data-close-modal type="button">✕ Close</button>
      </div>
      <div class="card-grid">${rows}</div>
    `,
      (root) => {
        root.querySelectorAll('[data-buy]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const item = items.find((i) => i.id === btn.dataset.buy);
            if (!item || state.coins < item.costCoins) return;
            state.coins -= item.costCoins;
            state.todayLedger.spentCoins += item.costCoins;
            if (item.id === 'scentBandana') state.mentorDog.gear.scentBandana = true;
            else if (item.id === 'trainingWhistle') state.mentorDog.gear.trainingWhistle = true;
            else state.inventory[item.id] = (state.inventory[item.id] || 0) + (item.qty || 1);
            this.spatialAudio?.playChime([523.25, 659.25, 783.99], 0.055);
            onPurchase?.(item);
            this.openPawsAndProvisions(state, gameData, onPurchase);
          });
        });
      }
    );
  }

  openOakAndHammer(state, gameData, onBuyUpgrade) {
    const upgrades = gameData.economy.sanctuaryUpgrades;
    const highlightRamp =
      state.day === 2 &&
      countUpgrade(state, 'agility_ramp') === 0 &&
      state.pendingBuildItem?.id !== 'agility_ramp';
    const ordered = highlightRamp
      ? [...upgrades].sort((a, b) => (a.id === 'agility_ramp' ? -1 : b.id === 'agility_ramp' ? 1 : 0))
      : upgrades;
    const rows = ordered
      .map((up) => {
        const isHighlighted = highlightRamp && up.id === 'agility_ramp';
        const currentCount =
          up.id === 'yard_expansion'
            ? state.yardExpanded
              ? 1
              : 0
            : countUpgrade(state, up.id);
        const maxed = currentCount >= up.maxCount;
        const canAfford =
          state.coins >= up.costCoins && state.inventory.timber >= up.costTimber;
        const perk = up.unlocksEastWing
          ? 'Unlocks East Courtyard (max capacity → 10 dogs) +6 Charm!'
          : up.autoFeedBaseline
            ? '🔔 INTERACTIVE: Ring Dinner Bell to call the pack & auto-feed every dog + Batch Gourmet Prep!'
            : up.autoHydrate
              ? '💦 INTERACTIVE: Host Splash Play parties (+20% Fun, +25% Hygiene, +10% Trust) + auto-hydrates!'
              : up.scrubSpeedMult
                ? '🫧 INTERACTIVE: +40% Wash Tub scrub speed & wider Towel Shield window!'
                : up.capacityAdd
                  ? `🏡 INTERACTIVE: ${up.trustBonus ? 'Plush Cuddle (+20% Trust & +1 Focus)' : 'Cozy Tuck-In (+12% Trust)'} · +${up.capacityAdd} Kennel Slot & +${up.charmAdd} Charm!`
                  : up.id === 'agility_ramp'
                    ? '🏃 INTERACTIVE: Play the Agility Ramp Sprint mini-game (+Fun, +Trust, +Daycare Play Wish)!'
                    : up.id === 'sandbox_pit'
                      ? '🏖️ INTERACTIVE: Let dogs dig up buried 💎 Shiny Trinkets (sell for 25c!) & bonus coins!'
                      : '✨ INTERACTIVE: Toggle Lantern Firefly Dance party (+12% Trust & +10c charm tip)!';

        return `
          <div class="item-card${isHighlighted ? ' featured-goal-card' : ''}">
            <div>
              ${isHighlighted ? '<div class="tag good featured-goal-badge">⭐ Day 2 Goal — Build This!</div>' : ''}
              <h3>${up.name} (${currentCount}/${up.maxCount})</h3>
              <p>${perk}</p>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
              <strong>🪙 ${up.costCoins} · 🪵 ${up.costTimber}</strong>
              <button class="action-btn primary${isHighlighted && canAfford ? ' adopt-yes-btn' : ''}" data-up="${up.id}" ${maxed || !canAfford ? 'disabled' : ''}>
                ${maxed ? '✓ Maxed' : isHighlighted ? '🔨 Build Ramp!' : 'Build'}
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    this.open(
      `
      <div class="modal-header">
        <h2>🔨 Oak & Hammer Builds · 🪙 ${state.coins} · 🪵 ${state.inventory.timber}</h2>
        <button class="action-btn" data-close-modal type="button">✕ Close</button>
      </div>
      <div class="card-grid">${rows}</div>
    `,
      (root) => {
        root.querySelectorAll('[data-up]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const up = upgrades.find((u) => u.id === btn.dataset.up);
            if (!up) return;
            if (state.coins < up.costCoins || state.inventory.timber < up.costTimber) return;
            state.coins -= up.costCoins;
            state.inventory.timber -= up.costTimber;
            state.todayLedger.spentCoins += up.costCoins;
            this.spatialAudio?.playChime([523.25, 659.25, 783.99, 1046.5], 0.06);
            this.close();
            onBuyUpgrade?.(up);
          });
        });
      }
    );
  }

  openCraftBench(state, gameData, onCraft, onSleep) {
    const recipes = gameData.economy.craftingRecipes;
    const cards = recipes
      .map((r) => {
        const canCraft = Object.entries(r.ingredients).every(
          ([k, qty]) => (state.inventory[k] || 0) >= qty
        );
        const ingText = Object.entries(r.ingredients)
          .map(([k, q]) => `${q} ${fmtItem(k)}`)
          .join(' + ');
        const title =
          r.output === 'homemadeBiscuits'
            ? `🍪 Homemade Biscuits (x${r.qty})`
            : r.output === 'oatWash'
              ? `🫧 Soothing Oat Wash (x${r.qty})`
              : r.output === 'chamomileChews'
                ? `🌼 Calming Chamomile Chews (x${r.qty})`
                : r.output === 'bouquets'
                  ? `💐 Wildflower Bouquet (x${r.qty})`
                  : `🦴 Carved Chew Toy (x${r.qty})`;
        const note =
          r.output === 'homemadeBiscuits'
            ? `Rescue Treats, Kitchen Topper (+15% Trust), or sell for ${r.stallSellPrice}c!`
            : r.output === 'oatWash'
              ? `Herbal bath wash or sell at Village Stall for ${r.stallSellPrice}c!`
              : r.output === 'chamomileChews'
                ? `Super-calming Rescue Treat (+40% Calm, -12% Startle!) or sell for ${r.stallSellPrice}c!`
                : r.output === 'bouquets'
                  ? `Sell at Village Stall for ${r.stallSellPrice}c — or bring to Maya the Florist for 48c!`
                  : `Give to any dog in Care Menu (+32% Fun, +12% Trust) or sell for ${r.stallSellPrice}c!`;
        return `
          <div class="item-card">
            <div>
              <h3>${title}</h3>
              <p>${note}</p>
              <p><strong>Needs:</strong> ${ingText}</p>
            </div>
            <button class="action-btn primary" data-craft="${r.id}" ${canCraft ? '' : 'disabled'}>Craft</button>
          </div>
        `;
      })
      .join('');

    this.open(
      `
      <div class="modal-header">
        <h2>🪵 Cabin Craft Bench · 🫐 ${state.inventory.berries} · 🌿 ${state.inventory.herbs} · 🌼 ${state.inventory.chamomile || 0} · 🍄 ${state.inventory.pinecones || 0} · 🪵 ${state.inventory.timber}</h2>
        <button class="action-btn" data-close-modal type="button">✕ Close</button>
      </div>
      <div class="card-grid">${cards}</div>
      <div style="margin-top:14px;display:flex;justify-content:flex-end;">
        <button class="action-btn amber" id="btn-sleep-cabin" type="button">🌙 Rest & End Day ${state.day}</button>
      </div>
    `,
      (root) => {
        root.querySelectorAll('[data-craft]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const r = recipes.find((x) => x.id === btn.dataset.craft);
            if (!r) return;
            for (const [k, q] of Object.entries(r.ingredients)) {
              if ((state.inventory[k] || 0) < q) return;
            }
            for (const [k, q] of Object.entries(r.ingredients)) {
              state.inventory[k] -= q;
            }
            state.inventory[r.output] = (state.inventory[r.output] || 0) + r.qty;
            this.spatialAudio?.playChime([659.25, 880], 0.06);
            onCraft?.(r);
            this.openCraftBench(state, gameData, onCraft, onSleep);
          });
        });
        root.querySelector('#btn-sleep-cabin')?.addEventListener('click', () => {
          this.close();
          onSleep?.();
        });
      }
    );
  }

  openBarkBoardAndStall(state, gameData, onAction) {
    const jobsHtml = (state.barkBoardJobs || [])
      .map((j) => {
        const canTurnIn =
          !j.completed &&
          (j.type === 'sniff'
            ? j.foundItem
            : (state.inventory[j.reqItem] || 0) >= j.reqQty);
        const status = j.completed
          ? '✓ Completed'
          : j.type === 'sniff' && !j.foundItem
            ? `🐾 Explore nearby — ${state.mentorDog.name} will catch its scent!`
            : canTurnIn
              ? `Claim +${j.reward}c`
              : `Need ${j.reqQty} ${fmtItem(j.reqItem)}`;
        return `
          <div class="item-card">
            <div>
              <h3>📌 ${j.title}</h3>
              <p>${j.desc}</p>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong>🪙 +${j.reward} · ⭐ +1</strong>
              <button class="action-btn primary" data-job="${j.id}" ${canTurnIn ? '' : 'disabled'}>${status}</button>
            </div>
          </div>
        `;
      })
      .join('');

    const bisc = state.inventory.homemadeBiscuits || 0;
    const wash = state.inventory.oatWash || 0;
    const chews = state.inventory.chamomileChews || 0;
    const toys = state.inventory.chewToys || 0;
    const bouquets = state.inventory.bouquets || 0;
    const trinkets = state.inventory.shinyTrinkets || 0;

    this.open(
      `
      <div class="modal-header">
        <h2>📋 Bark Board & Craft Market Stall</h2>
        <button class="action-btn" data-close-modal type="button">✕ Close</button>
      </div>
      <h3 style="margin:0 0 8px 0;">Daily Village Odd Jobs</h3>
      <div class="card-grid">${jobsHtml}</div>
      <h3 style="margin:14px 0 8px 0;">Craft Market Stall (Forage & Sandbox → Coins!)</h3>
      <div class="card-grid">
        <div class="item-card">
          <div>
            <h3>💐 Wildflower Bouquet (${bouquets})</h3>
            <p>Crafted from Chamomile + Berry + Herb (sells big!).</p>
          </div>
          <button class="action-btn amber" id="sell-bouquet" ${bouquets <= 0 ? 'disabled' : ''}>Sell 1 for 🪙 38</button>
        </div>
        <div class="item-card">
          <div>
            <h3>💎 Shiny Trinket (${trinkets})</h3>
            <p>Buried treasures dug up by your pups in the Sandbox!</p>
          </div>
          <button class="action-btn amber" id="sell-trinket" ${trinkets <= 0 ? 'disabled' : ''}>Sell 1 for 🪙 25</button>
        </div>
        <div class="item-card">
          <div>
            <h3>🍪 Homemade Biscuits (${bisc})</h3>
            <p>Villagers adore fresh berry-herb dog biscuits.</p>
          </div>
          <button class="action-btn amber" id="sell-biscuit" ${bisc <= 0 ? 'disabled' : ''}>Sell 1 for 🪙 18</button>
        </div>
        <div class="item-card">
          <div>
            <h3>🫧 Soothing Oat Wash (${wash})</h3>
            <p>Handcrafted herbal grooming wash.</p>
          </div>
          <button class="action-btn amber" id="sell-wash" ${wash <= 0 ? 'disabled' : ''}>Sell 1 for 🪙 24</button>
        </div>
        <div class="item-card">
          <div>
            <h3>🌼 Calming Chews (${chews})</h3>
            <p>Fragrant wild chamomile calming treats.</p>
          </div>
          <button class="action-btn amber" id="sell-chew" ${chews <= 0 ? 'disabled' : ''}>Sell 1 for 🪙 26</button>
        </div>
        <div class="item-card">
          <div>
            <h3>🦴 Carved Chew Toy (${toys})</h3>
            <p>Handmade timber & pinecone dog toy.</p>
          </div>
          <button class="action-btn amber" id="sell-toy" ${toys <= 0 ? 'disabled' : ''}>Sell 1 for 🪙 32</button>
        </div>
      </div>
    `,
      (root) => {
        root.querySelectorAll('[data-job]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const job = state.barkBoardJobs.find((j) => j.id === btn.dataset.job);
            if (!job || job.completed) return;
            if (job.type === 'delivery') {
              if ((state.inventory[job.reqItem] || 0) < job.reqQty) return;
              state.inventory[job.reqItem] -= job.reqQty;
            } else if (!job.foundItem) {
              return;
            }
            job.completed = true;
            state.coins += job.reward;
            state.reputation += 1;
            state.todayLedger.questCoins += job.reward;
            this.spatialAudio?.playChime([523.25, 659.25, 783.99, 1046.5], 0.06);
            onAction?.('job', job);
            this.openBarkBoardAndStall(state, gameData, onAction);
          });
        });

        root.querySelector('#sell-bouquet')?.addEventListener('click', () => {
          if ((state.inventory.bouquets || 0) <= 0) return;
          state.inventory.bouquets--;
          state.coins += 38;
          state.todayLedger.stallCoins += 38;
          this.spatialAudio?.playChime([587.33, 880, 1046.5], 0.05);
          onAction?.('sell', 'bouquet');
          this.openBarkBoardAndStall(state, gameData, onAction);
        });

        root.querySelector('#sell-trinket')?.addEventListener('click', () => {
          if ((state.inventory.shinyTrinkets || 0) <= 0) return;
          state.inventory.shinyTrinkets--;
          state.coins += 25;
          state.todayLedger.stallCoins += 25;
          this.spatialAudio?.playChime([587.33, 880], 0.05);
          onAction?.('sell', 'trinket');
          this.openBarkBoardAndStall(state, gameData, onAction);
        });

        root.querySelector('#sell-biscuit')?.addEventListener('click', () => {
          if (state.inventory.homemadeBiscuits <= 0) return;
          state.inventory.homemadeBiscuits--;
          state.coins += 18;
          state.todayLedger.stallCoins += 18;
          this.spatialAudio?.playChime([587.33, 880], 0.05);
          onAction?.('sell', 'biscuit');
          this.openBarkBoardAndStall(state, gameData, onAction);
        });

        root.querySelector('#sell-wash')?.addEventListener('click', () => {
          if (state.inventory.oatWash <= 0) return;
          state.inventory.oatWash--;
          state.coins += 24;
          state.todayLedger.stallCoins += 24;
          this.spatialAudio?.playChime([587.33, 880], 0.05);
          onAction?.('sell', 'wash');
          this.openBarkBoardAndStall(state, gameData, onAction);
        });

        root.querySelector('#sell-chew')?.addEventListener('click', () => {
          if ((state.inventory.chamomileChews || 0) <= 0) return;
          state.inventory.chamomileChews--;
          state.coins += 26;
          state.todayLedger.stallCoins += 26;
          this.spatialAudio?.playChime([587.33, 880], 0.05);
          onAction?.('sell', 'chew');
          this.openBarkBoardAndStall(state, gameData, onAction);
        });

        root.querySelector('#sell-toy')?.addEventListener('click', () => {
          if ((state.inventory.chewToys || 0) <= 0) return;
          state.inventory.chewToys--;
          state.coins += 32;
          state.todayLedger.stallCoins += 32;
          this.spatialAudio?.playChime([587.33, 880], 0.05);
          onAction?.('sell', 'toy');
          this.openBarkBoardAndStall(state, gameData, onAction);
        });
      }
    );
  }

  openAdoptionMatch(state, gameData, economy, villager, onAdopt) {
    const traitLabel = (id) =>
      gameData.traits.mentorTraits.find((t) => t.id === id)?.label || id;
    const persLabel = (id) =>
      gameData.personalities.find((p) => p.id === id)?.label || id;

    const wantsHtml = [
      ...villager.wantsTraits.map((t) => `<span class="tag good">★ ${traitLabel(t)}</span>`),
      ...villager.wantsPersonalities.map((p) => `<span class="tag info">💛 ${persLabel(p)}</span>`)
    ].join('');

    const dogCards =
      state.sanctuaryDogs.length === 0
        ? '<p>No rescued dogs in the Sanctuary yet! Track a stray in Whispering Woods first.</p>'
        : state.sanctuaryDogs
            .map((dog) => {
              const eligible = economy.isDogAdoptable(dog);
              const offer = economy.evaluateAdoptionOffer(dog, villager);
              const breed = gameData.dogBreeds.find((b) => b.id === dog.breedId);
              const posTags = (dog.positiveTraits || [])
                .map((t) => `<span class="tag good">✓ ${traitLabel(t)}</span>`)
                .join('');
              const negTags = (dog.negativeHabits || [])
                .map((h) => `<span class="tag bad">⚠ ${h.replace('_', ' ')}</span>`)
                .join('');

              return `
                <div class="item-card">
                  <div class="card-head-row">
                    ${portraitImg(dog.breedId)}
                    <div>
                      <h3>${dog.name} (${breed?.name || dog.breedId})</h3>
                      <p>Trust ${Math.round(dog.trust)}% · Hygiene ${Math.round(dog.hygiene)}% · Hunger ${Math.round(dog.hunger)}%</p>
                    </div>
                  </div>
                  <div class="tag-row" style="margin-top:4px;">
                    <span class="tag info">${persLabel(dog.personality)}</span>
                    ${posTags}${negTags}
                  </div>
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;">
                    <div>
                      <strong>🪙 ${offer.payout} Coins</strong>
                      ${offer.perfectMatch ? '<span class="tag good">✨ Perfect Match 1.35×</span>' : ''}
                    </div>
                    <button class="action-btn primary" data-adopt="${dog.id}" ${eligible ? '' : 'disabled'}>
                      ${eligible ? '🌟 Show Tricks & Adopt!' : 'Needs 70% Trust/Hygiene & 50% Hunger'}
                    </button>
                  </div>
                </div>
              `;
            })
            .join('');

    this.open(
      `
      <div class="modal-header">
        <h2>💌 ${villager.name} — Adoption Visit</h2>
        <button class="action-btn" data-close-modal type="button">✕ Later</button>
      </div>
      <div style="margin-bottom:10px;">
        <p style="margin:0 0 6px 0;font-size:13.5px;"><strong>Looking for:</strong></p>
        <div class="tag-row">${wantsHtml}</div>
      </div>
      <div class="card-grid">${dogCards}</div>
    `,
      (root) => {
        root.querySelectorAll('[data-adopt]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const dog = state.sanctuaryDogs.find((d) => d.id === btn.dataset.adopt);
            if (!dog) return;
            const offer = economy.evaluateAdoptionOffer(dog, villager);
            this.close();
            onAdopt?.(dog, villager, offer);
          });
        });
      }
    );
  }

  openDogPicker(title, subtitle, dogs, gameData, onSelect, extraBuilder = null) {
    const cards = dogs
      .map((dog) => {
        const breed = gameData.dogBreeds.find((b) => b.id === dog.breedId);
        const extra = extraBuilder ? extraBuilder(dog) : '';
        return `
          <div class="item-card">
            <div class="card-head-row">
              ${portraitImg(dog.breedId)}
              <div>
                <h3>${dog.name} ${dog.isDaycare ? '(Daycare)' : ''}</h3>
                <p>${breed?.name || dog.breedId} · Trust ${Math.round(dog.trust)}% · Hygiene ${Math.round(dog.hygiene)}% · Hunger ${Math.round(dog.hunger)}%</p>
                ${extra}
              </div>
            </div>
            <button class="action-btn primary" data-pick="${dog.id}" type="button">Choose ${dog.name}</button>
          </div>
        `;
      })
      .join('');

    this.open(
      `
      <div class="modal-header">
        <h2>${title}</h2>
        <button class="action-btn" data-close-modal type="button">✕ Cancel</button>
      </div>
      <p style="margin:0 0 10px 0;font-size:13.5px;">${subtitle}</p>
      <div class="card-grid">${cards}</div>
    `,
      (root) => {
        root.querySelectorAll('[data-pick]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const dog = dogs.find((d) => d.id === btn.dataset.pick);
            this.close();
            if (dog) onSelect(dog);
          });
        });
      }
    );
  }

  openTraitPicker(dog, state, gameData, onPickTrait) {
    const unlocked = state.mentorDog.unlockedTraits
      .map((id) => gameData.traits.mentorTraits.find((t) => t.id === id))
      .filter(Boolean);

    const cards = unlocked
      .map((tr) => {
        const already = (dog.positiveTraits || []).includes(tr.id);
        const curesHabit = gameData.traits.negativeHabits.find(
          (h) => h.curedBy === tr.id && (dog.negativeHabits || []).includes(h.id)
        );
        const prog = dog.traitProgress?.[tr.id] || 0;
        return `
          <div class="item-card">
            <div>
              <h3>✨ ${tr.label} (+${Math.round(tr.adoptionBonus * 100)}% Value)</h3>
              <p>${curesHabit ? `🩺 Cures negative habit: <strong>${curesHabit.label}</strong>!` : `Adds positive Mentor Trait (${prog}% mastery).`}</p>
            </div>
            <button class="action-btn primary" data-tr="${tr.id}" ${already ? 'disabled' : ''}>
              ${already ? '✓ Mastered' : 'Teach with ' + state.mentorDog.name}
            </button>
          </div>
        `;
      })
      .join('');

    this.open(
      `
      <div class="modal-header">
        <h2>🔔 Choose Mentor Trait for ${dog.name}</h2>
        <button class="action-btn" data-close-modal type="button">✕ Back</button>
      </div>
      <p style="margin:0 0 10px 0;font-size:13px;">Daily Focus remaining: <strong>${dog.dailyFocus - (dog.trainedToday || 0)}</strong> (Feed Wild Berries in Bowl Balance for +1 Focus!)</p>
      <div class="card-grid">${cards}</div>
    `,
      (root) => {
        root.querySelectorAll('[data-tr]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const tr = unlocked.find((t) => t.id === btn.dataset.tr);
            this.close();
            if (tr) onPickTrait(tr);
          });
        });
      }
    );
  }

  openDogCareMenu(dog, state, gameData, handlers) {
    const breed = gameData.dogBreeds.find((b) => b.id === dog.breedId);
    const pers = gameData.personalities.find((p) => p.id === dog.personality);
    const traitLabel = (id) =>
      gameData.traits.mentorTraits.find((t) => t.id === id)?.label || id;
    const pos = (dog.positiveTraits || [])
      .map((t) => `<span class="tag good">✓ ${traitLabel(t)}</span>`)
      .join('');
    const neg = (dog.negativeHabits || [])
      .map((h) => `<span class="tag bad">⚠ ${h.replace('_', ' ')}</span>`)
      .join('');

    const inv = state.inventory;
    const hasForageSnack =
      (inv.berries || 0) + (inv.herbs || 0) + (inv.chamomile || 0) + (inv.homemadeBiscuits || 0) > 0;
    const toys = inv.chewToys || 0;
    const canTrain = !dog.isDaycare && (dog.trainedToday || 0) < (dog.dailyFocus || 1);

    // Daycare Owner Wishes progress strip!
    const wishesHtml =
      dog.isDaycare && state.daycare?.objectives?.length
        ? `<div class="wish-checklist">
            <strong>🥐 ${state.daycare.villagerName}'s Daycare Wishes (+15c & +1 ⭐ each at Pickup!):</strong>
            <div class="tag-row" style="margin-top:5px;">
              ${state.daycare.objectives
                .map(
                  (w) =>
                    `<span class="wish-pill ${w.done ? 'done' : ''}">${w.done ? '✅' : '⬜'} ${w.label}</span>`
                )
                .join('')}
            </div>
          </div>`
        : '';

    this.open(
      `
      <div class="modal-header">
        <div class="card-head-row">
          ${portraitImg(dog.breedId, 'lg')}
          <div>
            <h2>${dog.name} ${dog.isDaycare ? '(Daycare)' : ''}</h2>
            <p style="margin:2px 0 0;font-size:12.5px;color:#6C533D;">${breed?.name || dog.breedId} · ${pers?.label || dog.personality}</p>
          </div>
        </div>
        <button class="action-btn" data-close-modal type="button">✕ Close</button>
      </div>
      ${wishesHtml}
      <div class="tag-row" style="margin-bottom:10px;">
        <span class="tag info">${pers?.label || dog.personality}</span>
        <span class="tag">💚 Trust ${Math.round(dog.trust)}%</span>
        <span class="tag">🫧 Hygiene ${Math.round(dog.hygiene)}%</span>
        <span class="tag">🥣 Hunger ${Math.round(dog.hunger)}%</span>
        <span class="tag">🎾 Fun ${Math.round(dog.enrichment || 50)}%</span>
        ${pos}${neg}
      </div>
      <div class="card-grid">
        <div class="item-card">
          <div><h3>❤️ Close-Up Belly Rub</h3><p>Kneel down for an interactive tummy rub (+12% Trust, +10% Fun).</p></div>
          <button class="action-btn primary" id="dc-pet" type="button">Rub Belly!</button>
        </div>
        <div class="item-card">
          <div><h3>🪢 Rope Tug-of-War</h3><p>Playful 3D rope tug rhythm game (+22% Fun, +14% Trust).</p></div>
          <button class="action-btn amber" id="dc-tug" type="button">Play Tug!</button>
        </div>
        <div class="item-card">
          <div><h3>🪥 Brush & Snuggle</h3><p>Cozy coat-brushing mini-game (+18% Trust, +20% Hygiene, +15% Fun).</p></div>
          <button class="action-btn amber" id="dc-brush" type="button">Play Brush</button>
        </div>
        <div class="item-card">
          <div><h3>🧩 Snuffle Puzzle Mat</h3><p>Hide foraged snacks in felt pockets (+28% Fun, +14% Trust, +1 Focus!).</p></div>
          <button class="action-btn amber" id="dc-snuffle" type="button" ${hasForageSnack ? '' : 'disabled'}>
            ${hasForageSnack ? 'Play Snuffle Mat' : 'Need Forage / Biscuit'}
          </button>
        </div>
        <div class="item-card">
          <div><h3>📸 Cozy Photo Pose</h3><p>Cue close-up tricks & snap a Polaroid (+10% Trust & +1 Charm!).</p></div>
          <button class="action-btn primary" id="dc-photo" type="button">Photo Pose</button>
        </div>
        <div class="item-card">
          <div><h3>🦴 Carved Chew Toy (${toys})</h3><p>Handcrafted from Timber + Pinecone (+32% Fun, +12% Trust).</p></div>
          <button class="action-btn primary" id="dc-toy" type="button" ${toys > 0 ? '' : 'disabled'}>
            ${toys > 0 ? 'Give Chew Toy' : 'Craft at Bench'}
          </button>
        </div>
      </div>
      <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;">
        ${!dog.isDaycare ? `<button class="action-btn" id="dc-bath" type="button">🫧 Wash Tub</button>` : ''}
        <button class="action-btn" id="dc-meal" type="button">⚖️ Bowl Balance</button>
        ${!dog.isDaycare ? `<button class="action-btn" id="dc-train" type="button" ${canTrain ? '' : 'disabled'}>🔔 Lead & Mirror</button>` : ''}
      </div>
    `,
      (root) => {
        root.querySelector('#dc-pet')?.addEventListener('click', () => {
          this.close();
          handlers.onPet?.();
        });
        root.querySelector('#dc-tug')?.addEventListener('click', () => {
          this.close();
          handlers.onTug?.();
        });
        root.querySelector('#dc-photo')?.addEventListener('click', () => {
          this.close();
          handlers.onPhoto?.();
        });
        root.querySelector('#dc-brush')?.addEventListener('click', () => {
          this.close();
          handlers.onBrush?.();
        });
        root.querySelector('#dc-snuffle')?.addEventListener('click', () => {
          this.close();
          handlers.onSnuffle?.();
        });
        root.querySelector('#dc-toy')?.addEventListener('click', () => {
          this.close();
          handlers.onGiveToy?.();
        });
        root.querySelector('#dc-bath')?.addEventListener('click', () => {
          this.close();
          handlers.onBath?.();
        });
        root.querySelector('#dc-meal')?.addEventListener('click', () => {
          this.close();
          handlers.onMeal?.();
        });
        root.querySelector('#dc-train')?.addEventListener('click', () => {
          this.close();
          handlers.onTrain?.();
        });
      }
    );
  }

  openMentorCareMenu(state, gameData, handlers) {
    const mName = state.mentorDog.name;
    const traitLabel = (id) =>
      gameData.traits.mentorTraits.find((t) => t.id === id)?.label || id;
    const tags = state.mentorDog.unlockedTraits
      .map((id) => `<span class="tag good">★ ${traitLabel(id)}</span>`)
      .join('');

    this.open(
      `
      <div class="modal-header">
        <div class="card-head-row">
          ${portraitImg(state.mentorDog.breed || 'golden_mentor', 'lg')}
          <div>
            <h2>💛 ${mName} — Your Mentor Dog</h2>
            <div class="tag-row" style="margin-top:4px;">${tags}</div>
          </div>
        </div>
        <button class="action-btn" data-close-modal type="button">✕ Close</button>
      </div>
      <div class="card-grid">
        <div class="item-card">
          <div><h3>❤️ Close-Up Belly Rub</h3><p>Kneel beside ${mName} for a joyful tummy rub!</p></div>
          <button class="action-btn primary" id="mc-belly" type="button">Rub Belly!</button>
        </div>
        <div class="item-card">
          <div><h3>🪢 Rope Tug-of-War</h3><p>Playful 3D braided rope tug right in the yard!</p></div>
          <button class="action-btn amber" id="mc-tug" type="button">Play Tug!</button>
        </div>
        <div class="item-card">
          <div><h3>📸 Cozy Photo Pose</h3><p>Cue tricks and snap a Polaroid with ${mName}!</p></div>
          <button class="action-btn primary" id="mc-photo" type="button">Photo Pose</button>
        </div>
        <div class="item-card">
          <div><h3>🐾 Sniff Nearest Scent!</h3><p>Ask ${mName} to catch the nearest wild stray or treasure scent!</p></div>
          <button class="action-btn amber" id="mc-sniff" type="button">Sniff Trail</button>
        </div>
      </div>
    `,
      (root) => {
        root.querySelector('#mc-belly')?.addEventListener('click', () => {
          this.close();
          handlers.onBelly?.();
        });
        root.querySelector('#mc-tug')?.addEventListener('click', () => {
          this.close();
          handlers.onTug?.();
        });
        root.querySelector('#mc-photo')?.addEventListener('click', () => {
          this.close();
          handlers.onPhoto?.();
        });
        root.querySelector('#mc-sniff')?.addEventListener('click', () => {
          this.close();
          handlers.onSniff?.();
        });
      }
    );
  }

  openNPCDialogue(npc, state, onCompleteCommission) {
    const spec = npc.spec;
    const comm = spec.commission;
    const done = (state.npcCommissionsDone || []).includes(spec.id);
    const have = state.inventory[comm.reqItem] || 0;
    const canDeliver = !done && have >= comm.reqQty;

    this.open(
      `
      <div class="modal-header">
        <div class="card-head-row">
          <div class="npc-avatar-badge" style="background:${spec.coatColor};border-color:${spec.collarColor};">${spec.icon}</div>
          <div>
            <h2>${spec.name}</h2>
            <p style="margin:0;font-size:12px;color:#6C533D;">Willowbrook Resident</p>
          </div>
        </div>
        <button class="action-btn" data-close-modal type="button">✕ Bye!</button>
      </div>
      <div class="cartoon-dialogue-bubble">
        <p class="dialogue-text">“${done ? `Thanks again for helping me earlier! Your sanctuary is the heart of Willowbrook!` : spec.dialogue}”</p>
        <p class="dialogue-tip">💡 ${spec.tip}</p>
      </div>
      <div class="item-card" style="margin-top:12px;">
        <div>
          <h3>⭐ Neighbor Favor: ${comm.label}</h3>
          <p>You have: <strong>${have} / ${comm.reqQty}</strong> ${fmtItem(comm.reqItem)} · Reward: <strong>🪙 +${comm.reward} & ⭐ +1 Rep</strong></p>
        </div>
        <button class="action-btn primary" id="btn-npc-comm" type="button" ${canDeliver ? '' : 'disabled'}>
          ${done ? '✓ Favor Completed Today!' : canDeliver ? `Hand Over & Collect +${comm.reward}c!` : `Forage / Craft ${comm.reqQty - have} More`}
        </button>
      </div>
    `,
      (root) => {
        root.querySelector('#btn-npc-comm')?.addEventListener('click', () => {
          if (!canDeliver) return;
          this.close();
          onCompleteCommission?.(npc);
        });
      }
    );
  }

  openAdoptionGateBoard(state, economy, onInvite, onTogglePause) {
    const readyCount = state.sanctuaryDogs.filter((d) => economy.isDogAdoptable(d)).length;
    this.open(
      `
      <div class="modal-header">
        <h2>🏡 Sanctuary Adoption Gate Signboard</h2>
        <button class="action-btn" data-close-modal type="button">✕ Close</button>
      </div>
      <p style="font-size:13.5px;margin:0 0 10px;">
        By default, villagers visit to adopt starting <strong>Day 3 at 15:30</strong> (only when you have an adoption-ready dog). You can invite visitors sooner or pause visits for a peaceful care & foraging day!
      </p>
      <div class="tag-row" style="margin-bottom:12px;">
        <span class="tag good">💌 Adoption-Ready Dogs: ${readyCount}</span>
        <span class="tag info">🌸 Sanctuary Charm: ${state.charm}</span>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        <button class="action-btn primary" id="gate-invite" type="button" ${readyCount === 0 ? 'disabled' : ''}>
          📢 Invite Adopters Now
        </button>
        <button class="action-btn amber" id="gate-pause" type="button">
          ${state.pauseAdoptersToday ? '🔔 Resume Adopter Visits' : '🔕 Pause Adopters Today'}
        </button>
      </div>
    `,
      (root) => {
        root.querySelector('#gate-invite')?.addEventListener('click', () => {
          this.close();
          onInvite?.();
        });
        root.querySelector('#gate-pause')?.addEventListener('click', () => {
          this.close();
          onTogglePause?.();
        });
      }
    );
  }

  openSatchel(state, gameData, onOpenRoster) {
    const inv = state.inventory || {};
    const rows = Object.entries(ITEM_LABELS)
      .filter(([k]) => (inv[k] || 0) > 0 || ['kibble', 'jerkyTreats', 'shampoo', 'timber'].includes(k))
      .map(
        ([k, label]) => `
        <div class="item-card" style="padding:8px 10px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong>${label}</strong>
            <span class="tag info">×${inv[k] || 0}</span>
          </div>
        </div>`
      )
      .join('');

    this.open(
      `
      <div class="modal-header">
        <h2>🎒 Satchel · 🪙 ${state.coins} · ⭐ ${state.reputation}</h2>
        <button class="action-btn" data-close-modal type="button">✕ Close</button>
      </div>
      <div class="card-grid">${rows}</div>
      <div style="margin-top:12px;display:flex;justify-content:flex-end;gap:8px;">
        <button class="action-btn primary" id="satchel-pack" type="button">🐾 View Sanctuary Pack (${state.sanctuaryDogs.length})</button>
      </div>
    `,
      (root) => {
        root.querySelector('#satchel-pack')?.addEventListener('click', () => {
          this.close();
          onOpenRoster?.();
        });
      }
    );
  }

  openRoster(state, gameData) {
    const cap = getKennelCapacity(state);
    const traitLabel = (id) =>
      gameData.traits.mentorTraits.find((t) => t.id === id)?.label || id;
    const mentorTraits = state.mentorDog.unlockedTraits
      .map((id) => `<span class="tag good">★ ${traitLabel(id)}</span>`)
      .join('');

    const allDogs = [...state.sanctuaryDogs];
    if (state.daycare?.droppedOff && !state.daycare.pickedUp && state.daycare.dog) {
      allDogs.push(state.daycare.dog);
    }

    const dogHtml =
      allDogs.length === 0
        ? '<p>No rescued dogs in the yard yet — follow your Mentor Dog north to track your first stray!</p>'
        : allDogs
            .map((d) => {
              const breed = gameData.dogBreeds.find((b) => b.id === d.breedId);
              const pos = (d.positiveTraits || [])
                .map((t) => `<span class="tag good">✓ ${traitLabel(t)}</span>`)
                .join('');
              const neg = (d.negativeHabits || [])
                .map((h) => `<span class="tag bad">⚠ ${h.replace('_', ' ')}</span>`)
                .join('');
              const wishesTag =
                d.isDaycare && state.daycare?.objectives?.length
                  ? `<div class="tag-row" style="margin-top:4px;">${state.daycare.objectives
                      .map((w) => `<span class="tag ${w.done ? 'good' : ''}">${w.done ? '✅' : '⬜'} ${w.label}</span>`)
                      .join('')}</div>`
                  : '';
              return `
                <div class="item-card">
                  <div class="card-head-row">
                    ${portraitImg(d.breedId)}
                    <div>
                      <h3>${d.name} ${d.isDaycare ? '<span class="tag info">Daycare</span>' : ''}</h3>
                      <p>${breed?.name} · Trust ${Math.round(d.trust)}% · Hygiene ${Math.round(d.hygiene)}% · Hunger ${Math.round(d.hunger)}% · Fun ${Math.round(d.enrichment || 50)}%</p>
                    </div>
                  </div>
                  ${wishesTag}
                  <div class="tag-row" style="margin-top:4px;">${pos}${neg}</div>
                </div>
              `;
            })
            .join('');

    const adoptedHtml =
      state.adoptedHistory.length > 0
        ? `<h3 style="margin:12px 0 6px;">🏘️ Adopted Dogs Living in Willowbrook (${state.adoptedHistory.length})</h3>
           <div class="tag-row">${state.adoptedHistory
             .map((a) => `<span class="tag good">❤️ ${a.dogName} (${a.villagerName.split(' ')[0]})</span>`)
             .join('')}</div>`
        : '';

    this.open(`
      <div class="modal-header">
        <h2>🐾 Sanctuary Pack (${state.sanctuaryDogs.length}/${cap} Kennels · Charm ${state.charm})</h2>
        <button class="action-btn" data-close-modal type="button">✕ Close</button>
      </div>
      <div class="item-card" style="margin-bottom:10px;">
        <div class="card-head-row">
          ${portraitImg(state.mentorDog.breed || 'golden_mentor', 'lg')}
          <div>
            <h3>🌟 Mentor Dog: ${state.mentorDog.name}</h3>
            <p>Gear: ${state.mentorDog.gear.scentBandana ? '🧣 Scent Bandana (44u)' : 'Standard Bandana'} · ${state.mentorDog.gear.trainingWhistle ? '🎺 Brass Whistle' : 'Standard Clicker'}</p>
            <div class="tag-row" style="margin-top:4px;">${mentorTraits}</div>
          </div>
        </div>
      </div>
      <div class="card-grid">${dogHtml}</div>
      ${adoptedHtml}
    `);
  }

  openMiniMap(state, playerPos, strayManager, villagerManager) {
    this.open(
      `
      <div class="modal-header">
        <h2>🗺️ Pawstead Seamless Map (180 × 180)</h2>
        <button class="action-btn" data-close-modal type="button">✕ Close</button>
      </div>
      <div class="map-canvas-wrap">
        <canvas id="minimap-canvas" width="360" height="360"></canvas>
        <div class="tag-row">
          <span class="tag info">🔵 You</span>
          <span class="tag good">🏠 Sanctuary (South)</span>
          <span class="tag">🏘️ Village (East)</span>
          <span class="tag">🌲 Woods (North)</span>
          <span class="tag">🌊 Creek & Mill (West)</span>
          <span class="tag bad">🐾 Marked Den</span>
        </div>
      </div>
    `,
      (root) => {
        const canvas = root.querySelector('#minimap-canvas');
        const ctx = canvas.getContext('2d');
        const toPx = (mx, mz) => [((mx + 90) / 180) * 360, ((90 - mz) / 180) * 360];

        // Meadow + Woods background
        ctx.fillStyle = '#8DB360';
        ctx.fillRect(0, 0, 360, 360);
        ctx.fillStyle = '#618A4B';
        ctx.fillRect(0, 0, 360, 140);

        // Creek curve
        ctx.strokeStyle = '#5B9EC4';
        ctx.lineWidth = 14;
        ctx.beginPath();
        for (let mz = -90; mz <= 90; mz += 6) {
          const [px, py] = toPx(creekXAtMapZ(mz), mz);
          if (mz === -90) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        // Sanctuary box
        const [sx0, sy0] = toPx(-25, -19);
        const [sx1, sy1] = toPx(state.yardExpanded ? 39 : 21, -71);
        ctx.fillStyle = '#A3C874';
        ctx.strokeStyle = '#5E3B1E';
        ctx.lineWidth = 3;
        ctx.fillRect(sx0, sy0, sx1 - sx0, sy1 - sy0);
        ctx.strokeRect(sx0, sy0, sx1 - sx0, sy1 - sy0);

        // Village square
        const [vx0, vy0] = toPx(43, 22);
        const [vx1, vy1] = toPx(83, -29);
        ctx.fillStyle = '#C9BCA3';
        ctx.fillRect(vx0, vy0, vx1 - vx0, vy1 - vy0);
        ctx.strokeRect(vx0, vy0, vx1 - vx0, vy1 - vy0);

        // Labels + 3 New Scenic Explorable Areas!
        ctx.fillStyle = '#382414';
        ctx.font = 'bold 11.5px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🏕️ Pines Camp', 212, 46);
        ctx.fillText('🌊 Waterfall', 58, 56);
        ctx.fillText('Sanctuary', (sx0 + sx1) / 2, (sy0 + sy1) / 2);
        ctx.fillText('Willowbrook', (vx0 + vx1) / 2, (vy0 + vy1) / 2);
        ctx.fillText('🌸 Gazebo', 302, 298);
        ctx.fillText('Old Mill', 36, 146);

        // Marked Dens (only spots the player already discovered!)
        for (const s of strayManager.activeStrays) {
          if (!s.markedDen) continue;
          const m = worldToMap(s.worldPos.x, s.worldPos.z);
          const [dx, dy] = toPx(m.x, m.z);
          ctx.fillStyle = '#E6A83A';
          ctx.beginPath();
          ctx.arc(dx, dy, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // Player dot
        const pm = worldToMap(playerPos.x, playerPos.z);
        const [px, py] = toPx(pm.x, pm.z);
        ctx.fillStyle = '#2B7BBA';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(px, py, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    );
  }

  openHelp(input, onResetSave) {
    this.open(
      `
      <div class="modal-header">
        <h2>❓ Pawstead Field Guide & Controls</h2>
        <button class="action-btn" data-close-modal type="button">✕ Close</button>
      </div>
      <div class="card-grid">
        <div class="item-card">
          <h3>🖥️ Desktop Controls</h3>
          <p><strong>WASD / Arrows:</strong> Move</p>
          <p><strong>Shift / C:</strong> Sneak (approach strays gently!)</p>
          <p><strong>E / Click Prompt:</strong> Interact, Pet, Forage, Shops</p>
          <p><strong>F:</strong> Bank-Shot Fetch in Sanctuary Yard</p>
          <p><strong>B:</strong> Place Pending Yard Upgrade</p>
          <p><strong>P / Tab / M:</strong> Pack Roster · Map · Mute</p>
        </div>
        <div class="item-card">
          <h3>📱 Mobile Landscape & Touch</h3>
          <p><strong>Left Stick:</strong> Smooth 360° walk (slight tilt = gentle Sneak!)</p>
          <p><strong>Right Buttons:</strong> Primary Action, Sneak toggle, Fetch, Build</p>
          <p><strong>Mini-Games:</strong> Tap targets, swipe mud, slow-drag burrs, hold pour, tap Clicker!</p>
        </div>
      </div>
      <div style="margin-top:12px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;">
        <button class="action-btn" id="btn-toggle-touch" type="button">
          ${input.touchMode ? '📱 Hide Touch Controls' : '📱 Preview Touch Controls'}
        </button>
        <button class="action-btn danger" id="btn-reset-save" type="button">🗑️ Reset Save Data</button>
      </div>
    `,
      (root) => {
        root.querySelector('#btn-toggle-touch')?.addEventListener('click', () => {
          input.enableTouchMode(!input.touchMode);
          this.openHelp(input, onResetSave);
        });
        root.querySelector('#btn-reset-save')?.addEventListener('click', () => {
          if (confirm('Start a brand new Sanctuary from Day 1?')) {
            this.close();
            onResetSave?.();
          }
        });
      }
    );
  }
}
