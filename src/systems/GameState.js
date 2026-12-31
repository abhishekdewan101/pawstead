export function createInitialGameState(gameData, mentorName = 'Milo') {
  const s = gameData.startingState;
  return {
    version: 1,
    day: 1,
    timeOfDay: 420, // 07:00 in minutes
    coins: s.coins,
    reputation: s.reputation,
    charm: 2,
    weather: 'sunny',
    mentorDog: {
      name: mentorName.trim() || s.mentorDog.defaultName,
      breed: s.mentorDog.breedId,
      unlockedTraits: [...s.mentorDog.startingTraits],
      gear: {
        scentBandana: false,
        trainingWhistle: false
      }
    },
    inventory: {
      kibble: s.inventory.kibble,
      jerkyTreats: s.inventory.jerkyTreats,
      shampoo: s.inventory.shampoo,
      berries: s.inventory.berries,
      herbs: s.inventory.herbs,
      chamomile: s.inventory.chamomile || 0,
      pinecones: s.inventory.pinecones || 0,
      timber: s.inventory.timber,
      homemadeBiscuits: s.inventory.homemadeBiscuits || 0,
      oatWash: s.inventory.oatWash || 0,
      chamomileChews: s.inventory.chamomileChews || 0,
      chewToys: s.inventory.chewToys || 0,
      bouquets: s.inventory.bouquets || 0,
      shinyTrinkets: s.inventory.shinyTrinkets || 0
    },
    lastRescueDay: 0,
    inviteAdoptersToday: false,
    pauseAdoptersToday: false,
    npcCommissionsDone: [],
    sanctuaryDogs: [],
    markedDens: [],
    adoptedHistory: [],
    placedUpgrades: [
      { id: 'kennel_starter_1', type: 'wooden_kennel', x: 8, z: -62, rotY: 0 },
      { id: 'kennel_starter_2', type: 'wooden_kennel', x: 14, z: -62, rotY: 0 }
    ],
    yardExpanded: false,
    claimedGrants: [],
    pendingBuildItem: null,

    // Active daily session data
    daycare: {
      active: false,
      villagerId: null,
      dog: null,
      droppedOff: false,
      pickedUp: false,
      payout: 0
    },
    barkBoardJobs: [],
    todayLedger: {
      daycareCoins: 0,
      adoptionCoins: 0,
      questCoins: 0,
      stallCoins: 0,
      donationCoins: 0,
      grantCoins: 0,
      spentCoins: 0,
      dogsRescued: 0,
      dogsAdopted: 0,
      traitsTaught: 0
    },

    // 3-Day Guided Vertical Slice Beat Trackers
    day1Beat: 0, // 0: Milo Belly Rub -> 1: Greet Pip -> 2: Feed Pip -> 3: Follow Milo & Rescue -> 4: Bath -> 5: Feed/Play Rescue -> 6: Pickup & Rest
    day2Beat: 0, // 1: Forage 4 Timber -> 2: Buy & Place Agility Ramp -> 3: Run Ramp -> 4: Train Rescue -> 5: Complete
    day3Beat: 0, // 1: Meet Adopter at Gate -> 2: Demo Complete & Free Roam!
    readAndTossTaught: false,
    bathTaught: false
  };
}

export function getKennelCapacity(state) {
  let cap = 0;
  for (const up of state.placedUpgrades) {
    if (up.type === 'wooden_kennel' || up.type === 'deluxe_kennel') {
      cap += 1;
    }
  }
  const maxCap = state.yardExpanded ? 10 : 6;
  return Math.min(maxCap, Math.max(2, cap));
}

export function hasUpgrade(state, type) {
  return state.placedUpgrades.some((u) => u.type === type);
}

export function countUpgrade(state, type) {
  return state.placedUpgrades.filter((u) => u.type === type).length;
}

export function unlockMentorTraitsForReputation(state, gameData) {
  const newlyUnlocked = [];
  for (const tr of gameData.traits.mentorTraits) {
    if (
      state.reputation >= tr.unlockRepLevel &&
      !state.mentorDog.unlockedTraits.includes(tr.id)
    ) {
      state.mentorDog.unlockedTraits.push(tr.id);
      newlyUnlocked.push(tr);
    }
  }
  return newlyUnlocked;
}
