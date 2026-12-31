import { hasUpgrade, unlockMentorTraitsForReputation } from './GameState.js';
import { mapToWorld } from '../world/WorldCoords.js';

/**
 * 5-Stream Balanced Economy System:
 * 1. Doggy Daycare (Early cash anchor, guaranteed Day 1)
 * 2. Adoption Stipends (Primary payday with Wellness × Trait × MatchBonus formula)
 * 3. Village Bark Board Odd Jobs (2 rotating exploration/delivery errands daily)
 * 4. Crafted Goods Market Stall (Homemade Biscuits & Soothing Oat Wash)
 * 5. Gate Donation Box & Mayor Grants + Anti-Softlock Bakery Care Basket
 */
export class EconomySystem {
  constructor(gameData) {
    this.gameData = gameData;
  }

  isDogAdoptable(dog) {
    const e = this.gameData.economy;
    return (
      !dog.isDaycare &&
      dog.trust >= e.adoptionMinTrust &&
      dog.hygiene >= e.adoptionMinHygiene &&
      dog.hunger >= e.adoptionMinHunger
    );
  }

  evaluateAdoptionOffer(dog, villager) {
    const e = this.gameData.economy;
    const base = e.adoptionBaseStipend; // 70c

    // Wellness factor [0.8 .. 1.25] (includes Hydration so Stone Rainwater Fountain boosts payout!)
    const avgCare =
      (dog.trust + dog.hygiene + dog.hunger + (dog.enrichment || 60) + (dog.hydration ?? 80)) / 5;
    const wellnessFactor = 0.8 + Math.max(0, Math.min(1, (avgCare - 50) / 50)) * 0.45;

    // Trait multiplier [1.0 .. 2.4]
    let traitSum = 1.0;
    for (const negId of dog.negativeHabits || []) {
      const h = this.gameData.traits.negativeHabits.find((x) => x.id === negId);
      if (h) traitSum += h.adoptionPenalty;
    }
    for (const posId of dog.positiveTraits || []) {
      const t = this.gameData.traits.mentorTraits.find((x) => x.id === posId);
      if (t) traitSum += t.adoptionBonus;
    }
    const traitMult = Math.max(0.75, Math.min(2.4, traitSum));

    // Match bonus (1.35x if matches at least 1 wanted trait OR wanted personality + clean record!)
    const traitMatch = (villager.wantsTraits || []).some((tid) =>
      (dog.positiveTraits || []).includes(tid)
    );
    const personalityMatch = (villager.wantsPersonalities || []).includes(dog.personality);
    const perfectMatch =
      traitMatch || (personalityMatch && (dog.negativeHabits || []).length === 0);
    const matchBonus = perfectMatch ? e.perfectMatchMultiplier : 1.0;

    const payout = Math.round(base * wellnessFactor * traitMult * matchBonus);

    return {
      payout,
      perfectMatch,
      traitMatch,
      personalityMatch,
      wellnessFactor: Number(wellnessFactor.toFixed(2)),
      traitMult: Number(traitMult.toFixed(2)),
      matchBonus
    };
  }

  generateDailyBarkBoardJobs(day) {
    const sniffSpots = [
      { title: "Find Hal's Lost Hammer", desc: "Use your Mentor Dog to sniff out Hal's hammer on the dry bank near the Creek bridge!", mx: -36, mz: 14, reward: 40 },
      { title: "Find Maya's Garden Shears", desc: "Sniff out Maya's missing shears along the north Whispering Woods trail.", mx: 10, mz: 48, reward: 45 },
      { title: "Find Barnaby's Rolling Pin", desc: "Track Barnaby's wooden rolling pin down by the Creekside hay bales.", mx: -66, mz: -24, reward: 45 },
      { title: "Find Tessa's Mail Satchel", desc: "Sniff out Tessa's dropped parcel near the east meadow berry thicket.", mx: 38, mz: 36, reward: 50 }
    ];
    const deliveryTemplates = [
      { title: 'Wild Berries for Barnaby', desc: 'Deliver 2 Wild Berries to the Bark Board Stall for morning pies.', reqItem: 'berries', reqQty: 2, reward: 30 },
      { title: 'Soothing Herbs for Maya', desc: 'Bring 2 Soothing Herbs from Creekside to the Bark Board Stall.', reqItem: 'herbs', reqQty: 2, reward: 35 },
      { title: 'Timber Bundle for Hal', desc: 'Drop off 2 Fallen Timber logs for village bench repairs.', reqItem: 'timber', reqQty: 2, reward: 35 },
      { title: 'Fresh Biscuits Tasting', desc: 'Deliver 1 Homemade Biscuit crafted at your Cabin bench.', reqItem: 'homemadeBiscuits', reqQty: 1, reward: 32 }
    ];

    const sniff = sniffSpots[(day - 1) % sniffSpots.length];
    const deliv = deliveryTemplates[(day - 1) % deliveryTemplates.length];
    const sniffWorld = mapToWorld(sniff.mx, sniff.mz);

    return [
      {
        id: `job_sniff_${day}`,
        type: 'sniff',
        title: sniff.title,
        desc: sniff.desc,
        worldX: sniffWorld.x,
        worldZ: sniffWorld.z,
        reward: sniff.reward,
        foundItem: false,
        completed: false
      },
      {
        id: `job_deliv_${day}`,
        type: 'delivery',
        title: deliv.title,
        desc: deliv.desc,
        reqItem: deliv.reqItem,
        reqQty: deliv.reqQty,
        reward: deliv.reward,
        completed: false
      }
    ];
  }

  prepareNewDay(state) {
    const events = [];

    // 1. Collect Gate Donation Box passive income
    const e = this.gameData.economy;
    const donation = e.donationBoxBaseCoins + e.donationBoxPerCharm * (state.charm || 2);
    if (state.day > 1) {
      state.coins += donation;
      events.push(`💌 Gate Donation Box collected +${donation} Coins (Charm ${state.charm})`);
    }

    // Reset daily adoption pacing flags & daily ledger
    state.inviteAdoptersToday = false;
    state.pauseAdoptersToday = false;
    state.todayLedger = {
      daycareCoins: 0,
      adoptionCoins: 0,
      questCoins: 0,
      stallCoins: 0,
      donationCoins: state.day > 1 ? donation : 0,
      grantCoins: 0,
      spentCoins: 0,
      dogsRescued: 0,
      dogsAdopted: 0,
      traitsTaught: 0
    };

    // 2. Weather (Day 3+ occasional cozy Sunshower morning!)
    state.weather = state.day >= 3 && Math.random() < 0.28 ? 'sunshower' : 'sunny';
    if (state.weather === 'sunshower') {
      events.push('🌦️ Gentle Sunshower morning! Extra Soothing Herbs sprouted by the creek.');
    }

    // 3. Anti-Softlock Safeguard: Barnaby's Bakery Care Basket
    if (state.coins < e.softlockCoinThreshold && state.inventory.kibble <= 0) {
      state.inventory.kibble += e.softlockBakeryGift.kibble;
      state.inventory.jerkyTreats += e.softlockBakeryGift.jerkyTreats;
      events.push(
        `🥐 Barnaby left a free Bakery Care Basket at your gate (+${e.softlockBakeryGift.kibble} Kibble, +${e.softlockBakeryGift.jerkyTreats} Treats)!`
      );
    }

    // 4. Refresh Sanctuary Dogs' morning stats & automation upgrades
    const autoWater = hasUpgrade(state, 'rainwater_fountain');
    const autoFeed = hasUpgrade(state, 'gravity_feeder');
    const hasDeluxeKennel = hasUpgrade(state, 'deluxe_kennel');

    for (const dog of state.sanctuaryDogs) {
      dog.dailyFocus = 1;
      dog.trainedToday = 0;
      dog.fedToday = autoFeed;
      dog.hunger = autoFeed ? Math.max(dog.hunger, 82) : Math.max(35, dog.hunger - 22);
      dog.hydration = autoWater ? 100 : Math.max(50, (dog.hydration || 80) - 20);
      dog.enrichment = Math.max(35, (dog.enrichment || 60) - 18);

      // Deluxe cozy kennel boosts Shy Bean / all dogs overnight trust
      if (hasDeluxeKennel) {
        dog.trust = Math.min(100, dog.trust + (dog.personality === 'shy_bean' ? 12 : 6));
      }
      // Sunshower makes goofballs slightly muddy
      if (state.weather === 'sunshower' && dog.personality === 'goofball') {
        dog.hygiene = Math.min(dog.hygiene, 45);
      }
    }

    // 5. Schedule Daily Doggy Daycare starting Day 2+ (Day 1 stays calm & uncluttered: just You + Milo + 1 Stray!)
    if (state.day === 1) {
      state.daycare = {
        active: false,
        villagerId: null,
        villagerName: null,
        dog: null,
        objectives: [],
        droppedOff: false,
        pickedUp: false,
        payout: 0
      };
    } else {
      const daycareClients = this.gameData.villagerAdopters.filter((v) => v.daycareDog);
      const client = daycareClients[(state.day - 2) % daycareClients.length];

      const wishPool = [
        { id: 'meal', icon: '🍲', label: 'Fresh Kitchen Meal', done: false },
        { id: 'belly', icon: '❤️', label: 'Belly Rub & Snuggle', done: false },
        { id: 'play', icon: '🪢', label: 'Play Tug, Fetch, or Agility', done: false }
      ];

      state.daycare = {
        active: true,
        villagerId: client.id,
        villagerName: client.name,
        dog: {
          id: `daycare_${state.day}_${client.daycareDog.name}`,
          name: client.daycareDog.name,
          breedId: client.daycareDog.breedId,
          personality: 'foodie',
          isDaycare: true,
          trust: 90,
          hygiene: 92,
          hunger: 48,
          enrichment: 55,
          negativeHabits: [],
          positiveTraits: []
        },
        objectives: wishPool,
        droppedOff: false,
        pickedUp: false,
        payout: client.daycareDog.payout
      };
    }

    // 6. Generate 2 Daily Bark Board Odd Jobs
    state.barkBoardJobs = this.generateDailyBarkBoardJobs(state.day);

    // 7. Check Mayor Grants
    this.checkMayorGrants(state, events);

    // 8. Check Mentor Trait Reputation Unlocks
    const unlocked = unlockMentorTraitsForReputation(state, this.gameData);
    for (const tr of unlocked) {
      events.push(`🌟 ${state.mentorDog.name} unlocked Mentor Trait: ${tr.label}!`);
    }

    return events;
  }

  checkMayorGrants(state, eventsOut = null) {
    const total = state.adoptedHistory.length;
    const grants = [];
    for (const grant of this.gameData.economy.mayorGrants) {
      if (total >= grant.totalAdoptions && !state.claimedGrants.includes(grant.title)) {
        state.claimedGrants.push(grant.title);
        state.coins += grant.coins;
        state.todayLedger.grantCoins += grant.coins;
        const msg = `🏛️ Mayor Grant Awarded: ${grant.title} (+${grant.coins} Coins!)`;
        grants.push(msg);
        if (eventsOut) eventsOut.push(msg);
      }
    }
    return grants;
  }
}
