import * as THREE from 'three';
import { GameRenderer } from './engine/Renderer.js';
import { CameraRig } from './engine/CameraRig.js';
import { CollisionGrid } from './engine/CollisionGrid.js';
import { InputManager } from './engine/InputManager.js';
import { SpatialAudio } from './engine/SpatialAudio.js';
import { FeedbackFX } from './engine/FeedbackFX.js';
import { WorldSignifiers } from './engine/WorldSignifiers.js';

import { LANDMARKS, dist2D, getTerrainHeight, mapToWorld } from './world/WorldCoords.js';
import { DayNightCycle } from './world/DayNightCycle.js';
import { WorldBuilder } from './world/WorldBuilder.js';
import { FoliageInstancer } from './world/FoliageInstancer.js';
import { BuildingFactory } from './world/BuildingFactory.js';
import { ForageSystem } from './world/ForageSystem.js';

import { PlayerController } from './entities/PlayerController.js';
import { DogAIManager } from './entities/DogAI.js';
import { StrayManager } from './entities/StrayManager.js';
import { VillagerManager } from './entities/VillagerManager.js';

import { MiniGameHost } from './minigames/MiniGameHost.js';
import { ReadAndTossMiniGame } from './minigames/ReadAndToss.js';
import { ScrubPluckDodgeMiniGame } from './minigames/ScrubPluckDodge.js';
import { BowlBalanceMiniGame } from './minigames/BowlBalance.js';
import { LeadAndMirrorMiniGame } from './minigames/LeadAndMirror.js';
import { BankShotFetch } from './minigames/BankShotFetch.js';
import { BrushAndSnuggleMiniGame } from './minigames/BrushAndSnuggle.js';
import { SnuffleMatMiniGame } from './minigames/SnuffleMat.js';
import { BellyRubMoment } from './minigames/BellyRubMoment.js';
import { TugOfWarMiniGame } from './minigames/TugOfWarMiniGame.js';
import { PhotoPoseMoment } from './minigames/PhotoPoseMoment.js';
import { AgilityRunMiniGame } from './minigames/AgilityRunMiniGame.js';
import { AdoptionShowcaseMiniGame } from './minigames/AdoptionShowcase.js';

import {
  createInitialGameState,
  getKennelCapacity,
  hasUpgrade,
  unlockMentorTraitsForReputation
} from './systems/GameState.js';
import { SaveSystem } from './systems/SaveSystem.js';
import { EconomySystem } from './systems/EconomySystem.js';
import { SanctuaryBuilder } from './systems/SanctuaryBuilder.js';

import { HUD } from './ui/HUD.js';
import { ShopModal } from './ui/ShopModal.js';
import { showDailyLedger } from './ui/DailyLedger.js';
import { OnboardingTour } from './ui/OnboardingTour.js';

class PawsteadGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.gameData = null;
    this.state = null;
    this.started = false;
    this.currentPrompt = null;
    this._curfewTriggered = false;
    this._propUsedToday = new Set();
  }

  async init() {
    const res = await fetch('./data/game_data.json');
    this.gameData = await res.json();

    // Engine Layer
    this.gameRenderer = new GameRenderer(this.canvas);
    this.scene = this.gameRenderer.scene;
    this.cameraRig = new CameraRig(window.innerWidth / Math.max(1, window.innerHeight));
    this.collisionGrid = new CollisionGrid(4);
    this.input = new InputManager(this.canvas);
    this.spatialAudio = new SpatialAudio();
    this.dayNight = new DayNightCycle(this.gameRenderer, this.gameData.meta);

    // World Layer
    this.worldBuilder = new WorldBuilder(this.scene, this.collisionGrid);
    this.worldBuilder.build();

    this.foliage = new FoliageInstancer(this.scene, this.collisionGrid, this.gameData);
    this.foliage.build();

    this.buildingFactory = new BuildingFactory(
      this.scene,
      this.collisionGrid,
      this.dayNight,
      this.gameData
    );
    this.buildingFactory.buildAll();

    this.forageSystem = new ForageSystem(this.scene, this.gameData);

    // Entity Layer
    this.player = new PlayerController(this.scene, this.collisionGrid);
    this.dogAI = new DogAIManager(
      this.scene,
      this.collisionGrid,
      this.gameData,
      this.spatialAudio
    );
    this.strayManager = new StrayManager(this.scene, this.gameData, this.spatialAudio);
    this.villagerManager = new VillagerManager(this.scene, this.gameData, this.spatialAudio);

    // Gameplay Systems
    this.feedbackFX = new FeedbackFX(this.scene);
    this.worldSignifiers = new WorldSignifiers(this.scene);
    this.economy = new EconomySystem(this.gameData);
    this.builder = new SanctuaryBuilder(this.scene, this.buildingFactory, this.spatialAudio);
    this.fetchBall = new BankShotFetch(this.scene, this.spatialAudio, this.buildingFactory, this.feedbackFX);

    // UI & Mini-Games
    this.hud = new HUD();
    this.shopModal = new ShopModal(
      document.getElementById('modal-overlay'),
      document.getElementById('modal-card'),
      this.spatialAudio
    );
    this.miniGameHost = new MiniGameHost(
      document.getElementById('minigame-overlay'),
      this.cameraRig,
      this.spatialAudio
    );
    this.onboardingTour = new OnboardingTour({
      cameraRig: this.cameraRig,
      dogAI: this.dogAI,
      player: this.player,
      spatialAudio: this.spatialAudio,
      feedbackFX: this.feedbackFX
    });

    // Snap initial title diorama camera over Sanctuary Homestead!
    const home = LANDMARKS.sanctuaryCenter;
    this.cameraRig.snapToTarget(
      new THREE.Vector3(home.x + 14, 21, home.z + 24),
      new THREE.Vector3(home.x - 1, 1.0, home.z)
    );

    this._bindGlobalUI();
    this._setupTitleScreen();

    // Resize listener
    window.addEventListener('resize', () => {
      this.gameRenderer.resize(window.innerWidth, window.innerHeight, this.cameraRig.camera);
      this.cameraRig.updateAspect(window.innerWidth / Math.max(1, window.innerHeight));
    });

    // Expose debug handle for playtesting & diagnostics
    window.__PAWSTEAD__ = this;

    // Register PWA Service Worker & check for fresh deploys immediately
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => reg.update())
        .catch(() => {});
    }

    // Start fixed-timestep loop
    this._lastTime = performance.now();
    this._accum = 0;
    requestAnimationFrame((t) => this._loop(t));
  }

  _setupTitleScreen() {
    const btnContinue = document.getElementById('btn-continue');
    const btnNew = document.getElementById('btn-start-new');
    const btnTitleFS = document.getElementById('btn-title-fullscreen');
    const nameInput = document.getElementById('mentor-name-input');

    if (SaveSystem.hasSave()) {
      btnContinue.classList.remove('hidden');
      btnNew.classList.remove('primary');
      btnNew.textContent = '🌱 New Sanctuary';
    }

    btnTitleFS?.addEventListener('click', () => {
      this._toggleFullscreen();
    });

    btnContinue.addEventListener('click', () => {
      this.spatialAudio.unlock();
      if (this.input.touchMode) this._enterFullscreenSilent();
      const loaded = SaveSystem.load();
      if (loaded) {
        this._startGame(loaded, true);
      }
    });

    btnNew.addEventListener('click', () => {
      this.spatialAudio.unlock();
      if (this.input.touchMode) this._enterFullscreenSilent();
      const mentorName = nameInput.value.trim() || 'Milo';
      const fresh = createInitialGameState(this.gameData, mentorName);
      this._startGame(fresh, false);
    });
  }

  _startGame(stateObj, fromSave) {
    this.state = stateObj;
    // Safely hydrate newly added inventory/pacing fields for older saves
    this.state.inventory.chamomile = this.state.inventory.chamomile || 0;
    this.state.inventory.pinecones = this.state.inventory.pinecones || 0;
    this.state.inventory.chamomileChews = this.state.inventory.chamomileChews || 0;
    this.state.inventory.chewToys = this.state.inventory.chewToys || 0;
    this.state.inventory.bouquets = this.state.inventory.bouquets || 0;
    this.state.inventory.shinyTrinkets = this.state.inventory.shinyTrinkets || 0;
    if (this.state.lastRescueDay === undefined) this.state.lastRescueDay = 0;
    // Migrate pre-overhaul Day 1 saves (0-6 scale) cleanly onto the calm 0-3 scale
    if (this.state.day === 1 && this.state.day1Beat >= 2 && this.state.sanctuaryDogs.length === 0) {
      this.state.day1Beat = 1;
    }
    if (this.state.day2Beat === undefined) {
      if (this.state.day === 2) {
        const hasRamp = (this.state.placedUpgrades || []).some((u) => u.type === 'agility_ramp');
        const hasPending = this.state.pendingBuildItem?.id === 'agility_ramp';
        this.state.day2Beat = hasRamp ? 3 : hasPending || (this.state.inventory.timber || 0) >= 4 ? 2 : 1;
      } else {
        this.state.day2Beat = this.state.day > 2 ? 5 : 0;
      }
    }
    if (this.state.day3Beat === undefined) {
      this.state.day3Beat =
        this.state.day >= 3 ? (this.state.sanctuaryDogs.length > 0 ? 1 : 3) : 0;
    }
    if (!this.state.npcCommissionsDone) this.state.npcCommissionsDone = [];
    if (!this.state.propUsedToday) this.state.propUsedToday = [];
    this._propUsedToday = new Set(this.state.propUsedToday);
    this.started = true;
    document.getElementById('title-overlay').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');

    // Hydrate placed upgrades & East Expansion
    for (const up of this.state.placedUpgrades) {
      this.buildingFactory.spawnPlacedUpgrade(up);
    }
    if (this.state.yardExpanded) {
      this.foliage.unlockEastExpansion();
    }

    // Spawn player & Personal Mentor Dog in Sanctuary Yard
    const startPos = mapToWorld(0, -34);
    this.player.setPosition(startPos.x, startPos.z);
    this.dogAI.spawnMentor(this.state.mentorDog, this.player.position);

    if (!fromSave) {
      const events = this.economy.prepareNewDay(this.state);
      events.forEach((e) => this.hud.toast(e));
    }

    this._populateWorldForDay(!fromSave);
    if (this.state.day === 1 && this.state.day1Beat === 1 && this.state.sanctuaryDogs.length === 0) {
      this.strayManager.spawnDay1GuidedStray();
    }
    if (this.state.day === 3 && this.state.day3Beat === 2 && this.state.sanctuaryDogs.length > 0) {
      this.state.inviteAdoptersToday = true;
      this.villagerManager.spawnAdoptionVisitorsIfDue(this.state, this.economy, () => {}, true);
    }
    this.dogAI.gatherSanctuaryDogsForMorning(this.state.yardExpanded);
    this.spatialAudio.playChime([523.25, 659.25, 783.99], 0.07);
    SaveSystem.save(this.state);

    // Calm Day 1 Opening: Drop straight into the sunlit yard with ZERO forced modal slam!
    if (this.state.day === 1 && this.state.day1Beat === 0) {
      const mName = this.state.mentorDog.name;
      this.dogAI.mentorRig?.setStatusLabel('❤️ Pet me!', 'rgba(255, 240, 210, 0.95)');
      this.hud.showNudge({
        portrait: 'golden_mentor',
        text: `☀️ Welcome to Pawstead! Take a stroll around your yard — tap <strong>${mName}</strong> (or press <strong>E</strong>) to rub their belly whenever you're ready.`,
        duration: 0,
        stepKey: 'd1_b0'
      });
    }
  }

  _populateWorldForDay(isFreshMorning = true) {
    this._curfewTriggered = false;
    if (isFreshMorning) {
      this._propUsedToday.clear();
      this.state.propUsedToday = [];
      this.state.npcCommissionsDone = [];
    }
    this.dayNight.setWeather(this.state.weather, this.scene);
    this.forageSystem.respawnDaily(this.state.weather === 'sunshower');
    this.strayManager.populateForDay(
      this.state.day,
      this.state.markedDens,
      this.state.lastRescueDay || 0
    );
    this.villagerManager.setupDay(this.state);
    this._syncSanctuaryEntities();
  }

  _markPropUsedToday(key) {
    this._propUsedToday.add(key);
    this.state.propUsedToday = [...this._propUsedToday];
  }

  _payoutDaycare(fromAutoSleep = false) {
    const dc = this.state.daycare;
    if (!dc?.droppedOff || dc.pickedUp) return 0;
    dc.pickedUp = true;
    const wishCount = (dc.objectives || []).filter((w) => w.done).length;
    const wishBonus = wishCount * 15;
    const fedBonus = dc.dog.hunger >= 75 && wishCount === 0 ? 10 : 0;
    const total = dc.payout + wishBonus + fedBonus;
    this.state.coins += total;
    this.state.todayLedger.daycareCoins += total;
    if (wishCount > 0) {
      this.state.reputation += wishCount;
      const unlocked = unlockMentorTraitsForReputation(this.state, this.gameData);
      if (!fromAutoSleep) {
        unlocked.forEach((tr) =>
          this.hud.toast(`🌟 ${this.state.mentorDog.name} unlocked Mentor Trait: ${tr.label}!`)
        );
      }
      const grants = this.economy.checkMayorGrants(this.state);
      if (!fromAutoSleep) grants.forEach((g) => this.hud.toast(g));
    }
    return { total, wishCount };
  }

  _completeDaycareWish(wishId) {
    const dc = this.state.daycare;
    if (!dc?.droppedOff || dc.pickedUp || !dc.objectives) return;
    const w = dc.objectives.find((o) => o.id === wishId && !o.done);
    if (!w) return;
    w.done = true;
    this.spatialAudio.playChime([659.25, 783.99, 1046.5], 0.055);
    this.hud.toast(`✅ Daycare Wish Complete: ${w.label}! (+15c & +1 ⭐ Rep at Pickup!)`);
  }

  _syncSanctuaryEntities() {
    const activeDaycareDog =
      this.state.daycare?.droppedOff && !this.state.daycare.pickedUp
        ? this.state.daycare.dog
        : null;
    this.dogAI.syncSanctuaryDogs(
      this.state.sanctuaryDogs,
      activeDaycareDog,
      this.state.yardExpanded
    );
  }

  _bindGlobalUI() {
    const menuEl = document.getElementById('cozy-menu-dropdown');
    const closeMenu = () => menuEl?.classList.add('hidden');

    document.getElementById('btn-satchel')?.addEventListener('click', (e) => {
      e.stopPropagation();
      closeMenu();
      if (this.started && !this.miniGameHost.isActive) {
        this.shopModal.openSatchel(this.state, this.gameData, () => {
          this.shopModal.openRoster(this.state, this.gameData);
        });
      }
    });

    document.getElementById('btn-menu')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.started && !this.miniGameHost.isActive) {
        menuEl?.classList.toggle('hidden');
      }
    });

    window.addEventListener('click', () => closeMenu());

    document.getElementById('btn-dogs')?.addEventListener('click', () => {
      closeMenu();
      if (this.started && !this.miniGameHost.isActive) {
        this.shopModal.openRoster(this.state, this.gameData);
      }
    });
    document.getElementById('btn-map')?.addEventListener('click', () => {
      closeMenu();
      if (this.started && !this.miniGameHost.isActive) {
        this.shopModal.openMiniMap(
          this.state,
          this.player.position,
          this.strayManager,
          this.villagerManager
        );
      }
    });
    document.getElementById('btn-compass-toggle')?.addEventListener('click', () => {
      closeMenu();
      const on = this.hud.toggleCompass();
      this.hud.toast(on ? '🧭 Compass Shown' : '🧭 Compass Hidden');
    });
    document.getElementById('btn-mute')?.addEventListener('click', () => {
      closeMenu();
      this._toggleMute();
    });
    document.getElementById('btn-fullscreen')?.addEventListener('click', () => {
      closeMenu();
      this._toggleFullscreen();
    });
    document.getElementById('btn-help')?.addEventListener('click', () => {
      closeMenu();
      if (this.started && !this.miniGameHost.isActive) {
        this.shopModal.openHelp(this.input, () => {
          SaveSystem.clear();
          window.location.reload();
        });
      }
    });

    // Build mode bar buttons
    document.getElementById('btn-build-confirm')?.addEventListener('click', () => {
      this._confirmBuild();
    });
    document.getElementById('btn-build-rotate')?.addEventListener('click', () => {
      this.builder.rotate();
    });
    document.getElementById('btn-build-cancel')?.addEventListener('click', () => {
      this.builder.exit();
    });

    // Unified Input Actions
    this.input.onAction('interact', () => this._handleInteract());
    this.input.onAction('mentorCue', () => {
      if (this.miniGameHost.handleAction('mentorCue')) return;
      if (this.started && !this.shopModal.isOpen) {
        this.dogAI.petMentor(this.state.mentorDog.name);
        this.feedbackFX.spawnBurst(this.dogAI.mentorPos, 0xFF8B8B, 6, 1.4);
        this.spatialAudio.playBark(true);
        if (this.state.day === 1 && this.state.day1Beat === 0) {
          this._scheduleDay1StrayReveal();
        }
      }
    });
    this.input.onAction('space', () => {
      if (this.onboardingTour.dismissActive()) return;
      if (this.miniGameHost.handleAction('space')) return;
      if (this.builder.active) this._confirmBuild();
    });
    this.input.onAction('digit', (n) => {
      this.miniGameHost.handleAction('digit', n);
    });
    this.input.onAction('fetchStart', () => this._handleFetchStart());
    this.input.onAction('fetchRelease', () => this._handleFetchRelease());
    this.input.onAction('build', () => this._handleBuildToggle());
    this.input.onAction('mute', () => this._toggleMute());
    this.input.onAction('roster', () => {
      if (this.started && !this.miniGameHost.isActive) {
        if (this.shopModal.isOpen) this.shopModal.close();
        else this.shopModal.openRoster(this.state, this.gameData);
      }
    });
    this.input.onAction('map', () => {
      if (this.started && !this.miniGameHost.isActive) {
        if (this.shopModal.isOpen) this.shopModal.close();
        else
          this.shopModal.openMiniMap(
            this.state,
            this.player.position,
            this.strayManager,
            this.villagerManager
          );
      }
    });
    this.input.onAction('help', () => {
      if (this.started && !this.miniGameHost.isActive) {
        if (this.shopModal.isOpen) this.shopModal.close();
        else
          this.shopModal.openHelp(this.input, () => {
            SaveSystem.clear();
            window.location.reload();
          });
      }
    });
    this.input.onAction('escape', () => {
      if (this.onboardingTour.dismissActive()) return;
      if (this.miniGameHost.handleAction('escape')) return;
      if (this.shopModal.isOpen) this.shopModal.close();
      else if (this.builder.active) this.builder.exit();
    });
    this.input.onAction('canvasPointerDown', (e) => {
      this.spatialAudio.unlock();
      if (this.miniGameHost.handleAction('canvasPointerDown', e)) return;
      if (this.builder.active) {
        const hit = this.input.raycastPlaneY(this.cameraRig.camera, 0);
        if (hit) this.builder.moveToWorldPoint(hit, this.state);
        return;
      }
      if (this.started && !this.miniGameHost.isActive && !this.shopModal.isOpen && !this.onboardingTour.active) {
        this._handleDirectWorldTap();
      }
    });
    this.input.onAction('canvasPointerMove', (e) => {
      this.miniGameHost.handleAction('canvasPointerMove', e);
    });
    this.input.onAction('canvasPointerUp', (e) => {
      this.miniGameHost.handleAction('canvasPointerUp', e);
    });
  }

  _enterFullscreenSilent() {
    const docEl = document.documentElement;
    if (document.fullscreenElement || document.webkitFullscreenElement) return;
    const req = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
    if (req) {
      Promise.resolve(req.call(docEl))
        .then(() => screen.orientation?.lock?.('landscape')?.catch?.(() => {}))
        .catch(() => {});
    }
  }

  _toggleFullscreen() {
    const docEl = document.documentElement;
    const isFS = document.fullscreenElement || document.webkitFullscreenElement;
    if (isFS) {
      (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {});
      return;
    }
    const req = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
    if (req) {
      Promise.resolve(req.call(docEl))
        .then(() => {
          screen.orientation?.lock?.('landscape')?.catch?.(() => {});
          this.hud.toast('⛶ Fullscreen Landscape Mode! Enjoy the extra room!');
        })
        .catch(() => {
          this.hud.toast('📱 Tip: On iPhone Safari, tap Share → Add to Home Screen for true Fullscreen PWA mode!', 'info');
        });
    } else {
      this.hud.toast('📱 On iPhone Safari, tap Share → Add to Home Screen to launch Pawstead in Fullscreen PWA mode!', 'info');
    }
  }

  _toggleMute() {
    this.spatialAudio.unlock();
    const muted = this.spatialAudio.toggleMute();
    const btn = document.getElementById('btn-mute');
    if (btn) btn.textContent = muted ? '🔇 Sound Off' : '🔊 Sound On';
    this.hud.toast(muted ? '🔇 Audio Muted (Visual Ripples Active!)' : '🔊 Spatial Audio On');
  }

  /**
   * Direct Tap/Click on 3D NPCs, Dogs, Strays, or Placed Yard Props!
   * Prevents players from ever getting stuck wondering which button interacts with Barnaby, Milo, or built props.
   */
  _handleDirectWorldTap() {
    if (this.input.joyActive || this.miniGameHost.isActive) return;
    const hit = this.input.raycastPlaneY(this.cameraRig.camera, 0.4);
    if (!hit) return;
    const p = this.player.position;
    const tapDist = (tx, tz) => dist2D(hit.x, hit.z, tx, tz);
    const pDist = (tx, tz) => dist2D(p.x, p.z, tx, tz);

    // 1. Tap Barnaby / Daycare Visitor at Gate
    const dv = this.villagerManager.daycareVisitor;
    if (dv && tapDist(dv.pos.x, dv.pos.z) < 2.8) {
      if (pDist(dv.pos.x, dv.pos.z) < 9.0) {
        this._interactDaycareVisitor();
      } else {
        this.hud.toast(`Walk a little closer to ${dv.villager.name.split(' ')[0]} at the Gate!`);
      }
      return;
    }

    // 2. Tap Adoption Visitor at Gate
    for (const av of this.villagerManager.adoptionVisitors) {
      if (tapDist(av.pos.x, av.pos.z) < 2.8) {
        if (pDist(av.pos.x, av.pos.z) < 9.0) {
          this.shopModal.openAdoptionMatch(
            this.state,
            this.gameData,
            this.economy,
            av.villager,
            (dog, villager, offer) => this._startAdoptionShowcase(dog, villager, offer)
          );
        } else {
          this.hud.toast(`Walk a little closer to ${av.villager.name.split(' ')[0]} at the Gate!`);
        }
        return;
      }
    }

    // 3. Tap Milo (Mentor Dog)
    if (tapDist(this.dogAI.mentorPos.x, this.dogAI.mentorPos.z) < 2.4) {
      if (pDist(this.dogAI.mentorPos.x, this.dogAI.mentorPos.z) < 8.0) {
        if (this.state.day === 1 && this.state.day1Beat === 0) {
          this._startBellyRub(true);
        } else {
          this._openMentorCareSubmenu();
        }
      } else {
        this.hud.toast(`Walk a little closer to ${this.state.mentorDog.name}!`);
      }
      return;
    }

    // 4. Tap Sanctuary / Daycare Dog
    for (const ent of this.dogAI.sanctuaryEntities.values()) {
      const dp = ent.rig.rootGroup.position;
      if (tapDist(dp.x, dp.z) < 2.4) {
        if (pDist(dp.x, dp.z) < 8.0) {
          this._openDogCareSubmenu(ent);
        } else {
          this.hud.toast(`Walk a little closer to ${ent.dog.name}!`);
        }
        return;
      }
    }

    // 5. Tap Town Resident NPC
    const npc = this.villagerManager.getClosestTownNPC(hit, 2.6);
    if (npc) {
      if (pDist(npc.mesh.group.position.x, npc.mesh.group.position.z) < 8.5) {
        this._openTownNPCDialogue(npc);
      } else {
        this.hud.toast(`Walk a little closer to chat with ${npc.spec.name.split(' ')[0]}!`);
      }
      return;
    }

    // 6. Tap Revealed Wild Stray
    const nearStray = this.strayManager.getNearestStray(hit);
    if (nearStray && nearStray.dist < 2.8 && nearStray.stray.revealed && !this.dogAI.leashedRescue) {
      if (pDist(nearStray.worldPos.x, nearStray.worldPos.z) < 10.5) {
        const isFull = this.state.sanctuaryDogs.length >= getKennelCapacity(this.state);
        this._launchReadAndToss(nearStray.stray, isFull);
      } else {
        this.hud.toast(`Creep a little closer to ${nearStray.stray.dogData.name}!`);
      }
      return;
    }

    // 7. Tap Placed Interactive Yard Prop (Agility Ramp, Sandbox, Fountain, Feeder, Lights, Kennels!)
    const tappedProp = this.buildingFactory.getClosestInteractableProp(hit);
    if (tappedProp && tappedProp.dist < 3.4) {
      if (pDist(tappedProp.x, tappedProp.z) < 8.5) {
        if (tappedProp.type === 'agility_ramp') this._startAgilityRampFlow(tappedProp);
        else if (tappedProp.type === 'rainwater_fountain') this._useSplashFountain(tappedProp);
        else if (tappedProp.type === 'gravity_feeder') this._useDinnerBell(tappedProp);
        else if (tappedProp.type === 'string_lights') this._useStringLights(tappedProp);
        else if (tappedProp.type === 'sandbox_pit') this._useSandboxDig(tappedProp);
        else if (tappedProp.type === 'wooden_kennel' || tappedProp.type === 'deluxe_kennel') {
          this._useKennelTuckIn(tappedProp);
        }
      } else {
        this.hud.toast('Walk a little closer to use that yard item!');
      }
    }
  }

  _scheduleDay1StrayReveal() {
    if (this.state.day !== 1 || this.state.day1Beat !== 0) return;
    this.state.day1Beat = 1;
    // Immediately hide "Pet Milo" prompt & give 2.4 peaceful seconds before Biscuit spawns!
    this.hud.completeStepAndHide(2500);
    SaveSystem.save(this.state);
    setTimeout(() => {
      if (!this.started || this.state.day !== 1 || this.state.day1Beat !== 1) return;
      const stray = this.strayManager.spawnDay1GuidedStray();
      if (stray) {
        this.spatialAudio.playBark(true);
      }
    }, 2400);
  }

  _interactDaycareVisitor() {
    const dc = this.state.daycare;
    const p = this.player.position;
    if (!dc?.active) return;
    if (!dc.droppedOff) {
      dc.droppedOff = true;
      this.hud.completeStepAndHide(1400);
      this.villagerManager.dismissDaycareVisitor();
      this._syncSanctuaryEntities();
      this.spatialAudio.playChime([523.25, 659.25, 783.99], 0.06);
      const wishList = (dc.objectives || []).map((w) => w.label).join(' · ');
      this.hud.toast(
        `🥐 ${dc.dog.name} joined for Daycare! Wishes: ${wishList} (+15c & +1 ⭐ each at Pickup!).`
      );
      SaveSystem.save(this.state);
    } else if (!dc.pickedUp) {
      const { total, wishCount } = this._payoutDaycare(false);
      this.hud.completeStepAndHide(1200);
      this.villagerManager.dismissDaycareVisitor();
      this._syncSanctuaryEntities();
      this.spatialAudio.playChime([523.25, 659.25, 783.99, 1046.5], 0.065);
      this.feedbackFX.spawnBurst(p, 0xFFCF70, 14, 2.2);
      this.hud.toast(
        `🪙 ${dc.villagerName} picked up ${dc.dog.name}! Earned +${total}c${wishCount ? ` & +${wishCount} ⭐ Rep (${wishCount} Wishes!)` : ''}!`
      );
      SaveSystem.save(this.state);
    }
  }

  _openTownNPCDialogue(townNpc) {
    this.spatialAudio.playPop(540);
    this.shopModal.openNPCDialogue(townNpc, this.state, (npc) => {
      const comm = npc.spec.commission;
      if ((this.state.inventory[comm.reqItem] || 0) < comm.reqQty) return;
      this.state.inventory[comm.reqItem] -= comm.reqQty;
      this.state.coins += comm.reward;
      this.state.reputation += 1;
      this.state.todayLedger.questCoins += comm.reward;
      this.state.npcCommissionsDone = this.state.npcCommissionsDone || [];
      this.state.npcCommissionsDone.push(npc.spec.id);
      this.spatialAudio.playChime([523.25, 659.25, 783.99, 1046.5], 0.06);
      this.feedbackFX.spawnBurst(npc.mesh.group.position, 0xFFCF70, 12, 2.0);
      this.feedbackFX.spawnPopup(
        npc.mesh.group.position,
        `+${comm.reward} 🪙 +1 ⭐`,
        '#26562B'
      );
      this.hud.toast(
        `${npc.spec.icon} ${npc.spec.name}: "Thank you so much!" (+${comm.reward} Coins, +1 ⭐ Rep)`
      );
      const unlocked = unlockMentorTraitsForReputation(this.state, this.gameData);
      unlocked.forEach((tr) =>
        this.hud.toast(`🌟 ${this.state.mentorDog.name} unlocked Mentor Trait: ${tr.label}!`)
      );
      const grants = this.economy.checkMayorGrants(this.state);
      grants.forEach((g) => this.hud.toast(g));
      SaveSystem.save(this.state);
    });
  }

  _handleBuildToggle() {
    if (!this.started || this.miniGameHost.isActive || this.shopModal.isOpen) return;
    if (this.builder.active) {
      this.builder.exit();
      return;
    }
    if (!this.state.pendingBuildItem) {
      this.hud.toast('Visit Oak & Hammer in Willowbrook Village (East) to buy yard upgrades!', 'warn');
      return;
    }
    if (!this.fetchBall.isInsideSanctuary(this.player.position, this.state.yardExpanded)) {
      this.hud.toast('Head back inside your Sanctuary Yard to place your upgrade!', 'warn');
      return;
    }
    this.hud.dismissNudge();
    this.builder.enter(this.state.pendingBuildItem, this.player.position, this.state, (rec) => {
      this.state.pendingBuildItem = null;
      this.hud.toast(`🔨 Placed ${rec.type.replace(/_/g, ' ')} in your Sanctuary!`);
      if (rec.type === 'agility_ramp' && this.state.day === 2 && (this.state.day2Beat || 0) <= 2) {
        this.state.day2Beat = 3;
        this.hud.completeStepAndHide(1600);
      } else {
        this.hud.completeStepAndHide(800);
      }
      SaveSystem.save(this.state);
    });
  }

  _confirmBuild() {
    if (!this.builder.confirm(this.state)) {
      this.hud.toast('Pick an open spot on the grass clear of buildings & kennels!', 'warn');
    }
  }

  _handleFetchStart() {
    if (!this.started || this.miniGameHost.isActive || this.shopModal.isOpen || this.builder.active) {
      return;
    }
    if (!this.fetchBall.isInsideSanctuary(this.player.position, this.state.yardExpanded)) {
      this.hud.toast('Step inside your fenced Sanctuary Yard to play Bank-Shot Fetch!', 'warn');
      return;
    }
    if (this.fetchBall.active) return;
    this.fetchBall.startAim(this.state.yardExpanded);
  }

  _handleFetchRelease() {
    if (!this.fetchBall.aiming) return;
    this.player.playAction('toss_treat', 0.45);
    this.fetchBall.releaseThrow(this.player.position, this.player.yaw, this.state.yardExpanded);
  }

  /**
   * Computes the single highest-priority contextual interaction near the player.
   */
  _findContextualInteraction() {
    const p = this.player.position;

    // 1. Active Lost Bark Board Item Pickup
    const qt = this.villagerManager.getActiveQuestTarget(this.state);
    if (qt && dist2D(p.x, p.z, qt.x, qt.z) < 3.4) {
      return {
        label: `Pick Up Lost Item (${qt.job.title})`,
        shortLabel: 'Pick Up',
        action: () => {
          const job = this.villagerManager.collectQuestItem(this.state);
          if (job) {
            this.spatialAudio.playChime([523.25, 783.99, 1046.5], 0.06);
            this.feedbackFX.spawnBurst(this.player.position, 0xFFCF70, 10, 2.0);
            this.hud.toast(`🔎 Found it! Return to the Bark Board in Willowbrook Village for +${job.reward}c!`);
            SaveSystem.save(this.state);
          }
        }
      };
    }

    // 2. Revealed Wild Stray -> Read & Toss (or Befriend & Mark Den!)
    const nearStray = this.strayManager.getNearestStray(p);
    if (nearStray && nearStray.dist < 9.2 && nearStray.stray.revealed && !this.dogAI.leashedRescue) {
      const cap = getKennelCapacity(this.state);
      const isFull = this.state.sanctuaryDogs.length >= cap;
      return {
        label: isFull
          ? `Befriend & Mark Den (${nearStray.stray.dogData.name})`
          : `Coax Stray — Read & Toss (${nearStray.stray.dogData.name})`,
        shortLabel: isFull ? 'Mark Den' : 'Rescue',
        action: () => this._launchReadAndToss(nearStray.stray, isFull)
      };
    }

    // 3. Daycare Visitor at Adoption Gate (Generous 5.5u radius so it's effortless from inside OR outside gate!)
    if (
      this.villagerManager.daycareVisitor &&
      dist2D(p.x, p.z, this.villagerManager.daycareVisitor.pos.x, this.villagerManager.daycareVisitor.pos.z) < 5.5
    ) {
      const dc = this.state.daycare;
      if (!dc.droppedOff) {
        return {
          label: `Welcome ${dc.villagerName} & Daycare Dog ${dc.dog.name}`,
          shortLabel: 'Daycare',
          action: () => this._interactDaycareVisitor()
        };
      } else if (!dc.pickedUp) {
        const doneWishes = (dc.objectives || []).filter((w) => w.done).length;
        const estBonus = doneWishes * 15;
        return {
          label: `Hand Over ${dc.dog.name} to ${dc.villagerName} (+${dc.payout + estBonus}c${doneWishes ? `, +${doneWishes} ⭐` : ''})`,
          shortLabel: 'Pickup',
          action: () => this._interactDaycareVisitor()
        };
      }
    }

    // 3b. Friendly Villager bringing a Found / Lost Stray Dog to your Gate!
    if (
      this.villagerManager.rescueDropoffVisitor &&
      dist2D(
        p.x,
        p.z,
        this.villagerManager.rescueDropoffVisitor.pos.x,
        this.villagerManager.rescueDropoffVisitor.pos.z
      ) < 4.5
    ) {
      const rv = this.villagerManager.rescueDropoffVisitor;
      const cap = getKennelCapacity(this.state);
      const hasRoom = this.state.sanctuaryDogs.length < cap;
      return {
        label: hasRoom
          ? `Accept Found Stray ${rv.dogData.name} from ${rv.villager.name.split(' ')[0]}`
          : `Kennels Full — Settle ${rv.dogData.name} in Safe Den`,
        shortLabel: 'Welcome',
        action: () => {
          this.state.villagerDropoffHandledDay = this.state.day;
          this.hud.completeStepAndHide(1200);
          if (hasRoom) {
            this.state.sanctuaryDogs.push(rv.dogData);
            this.state.todayLedger.dogsRescued += 1;
            this.state.lastRescueDay = this.state.day;
            this.villagerManager.dismissRescueDropoff();
            this._syncSanctuaryEntities();
            this.dogAI.gatherSanctuaryDogsForMorning(this.state.yardExpanded);
            this.spatialAudio.playChime([523.25, 659.25, 783.99, 1046.5], 0.065);
            this.feedbackFX.spawnBurst(p, 0xFFCF70, 12, 2.2);
            this.hud.toast(
              `🏡 ${rv.villager.name} thanked you! ${rv.dogData.name} joined your Sanctuary yard.`
            );
          } else {
            const usedIds = new Set([
              ...this.state.markedDens.map((d) => d.nodeId),
              ...this.strayManager.activeStrays.map((s) => s.nodeId)
            ]);
            const safeNode =
              this.gameData.worldNodes.straySpawnNodes.find((n) => !usedIds.has(n.id)) ||
              this.gameData.worldNodes.straySpawnNodes[0];
            this.state.markedDens.push({
              nodeId: safeNode.id,
              dogData: rv.dogData,
              preTrust: 60
            });
            this.villagerManager.dismissRescueDropoff();
            this.strayManager.populateForDay(
              this.state.day,
              this.state.markedDens,
              this.state.lastRescueDay || 0
            );
            this.hud.toast(
              `🐾 Kennels full — ${rv.villager.name.split(' ')[0]} tucked ${rv.dogData.name} into a cozy Marked Den nearby (60% Pre-Trust)!`
            );
          }
          SaveSystem.save(this.state);
        }
      };
    }

    // 4. Adoption Visitor at Adoption Gate
    for (const av of this.villagerManager.adoptionVisitors) {
      if (dist2D(p.x, p.z, av.pos.x, av.pos.z) < 4.2) {
        return {
          label: `Meet Adopter: ${av.villager.name}`,
          shortLabel: 'Adopt',
          action: () => {
            this.shopModal.openAdoptionMatch(
              this.state,
              this.gameData,
              this.economy,
              av.villager,
              (dog, villager, offer) => this._startAdoptionShowcase(dog, villager, offer)
            );
          }
        };
      }
    }

    // 5. Sanctuary Stations & ALL Placed Buildable Yard Props — pick the TRUE CLOSEST one so nothing ever shadows a built prop!
    const yardCandidates = [];
    const addCand = (dist, promptObj) => yardCandidates.push({ dist, promptObj });

    const dWash = dist2D(p.x, p.z, LANDMARKS.washTub.x, LANDMARKS.washTub.z);
    if (dWash < 4.2) {
      addCand(dWash, {
        label: 'Wash Tub — Scrub, Pluck & Dodge',
        shortLabel: 'Bath',
        action: () => this._startWashTubFlow()
      });
    }
    const dMeal = dist2D(p.x, p.z, LANDMARKS.mealBench.x, LANDMARKS.mealBench.z);
    if (dMeal < 4.2) {
      addCand(dMeal, {
        label: 'Cozy Dog Kitchen — Sneaky-Snout Meal',
        shortLabel: 'Kitchen',
        action: () => this._startBowlBalanceFlow()
      });
    }
    const dNap = dist2D(p.x, p.z, LANDMARKS.napBlanket.x, LANDMARKS.napBlanket.z);
    if (dNap < 3.4) {
      const used = this._propUsedToday.has('nap_blanket');
      addCand(dNap, {
        label: used
          ? 'Cozy Nap Blanket (Already Napped Today)'
          : 'Cozy Nap Blanket — Sunlit Pack Nap (+1 Focus & Wellness!)',
        shortLabel: 'Nap',
        action: () => this._useNapBlanket()
      });
    }
    const nearProp = this.buildingFactory.getClosestInteractableProp(p);
    if (nearProp) {
      // Slight -0.8u priority boost so newly built yard items ALWAYS win cleanly when you walk right up to them!
      const propScore = Math.max(0, nearProp.dist - 0.8);
      if (nearProp.type === 'agility_ramp') {
        addCand(propScore, {
          label: 'Wooden Agility Ramp — Play Agility Sprint!',
          shortLabel: 'Agility',
          action: () => this._startAgilityRampFlow(nearProp)
        });
      } else if (nearProp.type === 'rainwater_fountain') {
        addCand(propScore, {
          label: 'Stone Splash Fountain — Host Splash Play Party!',
          shortLabel: 'Splash!',
          action: () => this._useSplashFountain(nearProp)
        });
      } else if (nearProp.type === 'gravity_feeder') {
        addCand(propScore, {
          label: 'Gravity Feeder — Ring Dinner Bell for Pack!',
          shortLabel: 'Bell 🔔',
          action: () => this._useDinnerBell(nearProp)
        });
      } else if (nearProp.type === 'string_lights') {
        addCand(propScore, {
          label: 'Lantern String Lights — Firefly Dance Party!',
          shortLabel: 'Dance ✨',
          action: () => this._useStringLights(nearProp)
        });
      } else if (nearProp.type === 'sandbox_pit') {
        addCand(propScore, {
          label: 'Treasure Digging Sandbox — Dig for Buried Trinkets!',
          shortLabel: 'Dig 💎',
          action: () => this._useSandboxDig(nearProp)
        });
      } else if (nearProp.type === 'wooden_kennel' || nearProp.type === 'deluxe_kennel') {
        const isDeluxe = nearProp.type === 'deluxe_kennel';
        const used = this._propUsedToday.has(nearProp.id);
        addCand(propScore, {
          label: used
            ? `${isDeluxe ? 'Deluxe Cabin Kennel' : 'Cozy Wooden Kennel'} (Freshly Tucked In!)`
            : isDeluxe
              ? 'Deluxe Cabin Kennel — Plush Cuddle (+20% Trust & +1 Focus!)'
              : 'Cozy Wooden Kennel — Tuck-In & Refresh Bowl (+12% Trust!)',
          shortLabel: isDeluxe ? 'Cuddle' : 'Tuck-In',
          action: () => this._useKennelTuckIn(nearProp)
        });
      }
    }
    const dTrain = dist2D(p.x, p.z, LANDMARKS.trainingLawn.x, LANDMARKS.trainingLawn.z);
    if (dTrain < 4.2) {
      addCand(dTrain, {
        label: `Training Lawn — Lead & Mirror with ${this.state.mentorDog.name}`,
        shortLabel: 'Train',
        action: () => this._startLeadAndMirrorFlow()
      });
    }
    const dCraft = dist2D(p.x, p.z, LANDMARKS.craftBench.x, LANDMARKS.craftBench.z);
    if (dCraft < 3.6) {
      addCand(dCraft, {
        label: 'Cabin Craft Bench (Biscuits / Oat Wash / Bouquets)',
        shortLabel: 'Craft',
        action: () => {
          this.shopModal.openCraftBench(
            this.state,
            this.gameData,
            (r) => {
              const names = {
                homemadeBiscuits: 'Homemade Biscuits',
                oatWash: 'Soothing Oat Wash',
                chamomileChews: 'Calming Chamomile Chews',
                chewToys: 'Carved Chew Toy',
                bouquets: 'Wildflower Bouquet'
              };
              this.hud.toast(`✨ Crafted ${r.qty} ${names[r.output] || r.output}!`);
            },
            () => this._endDayAndShowLedger()
          );
        }
      });
    }
    const dCabin = dist2D(p.x, p.z, LANDMARKS.cabinDoor.x, LANDMARKS.cabinDoor.z);
    if (dCabin < 4.0) {
      addCand(dCabin, {
        label: `Cabin Porch — Sleep & End Day ${this.state.day}`,
        shortLabel: 'Sleep',
        action: () => this._endDayAndShowLedger()
      });
    }
    if (yardCandidates.length > 0) {
      yardCandidates.sort((a, b) => a.dist - b.dist);
      return yardCandidates[0].promptObj;
    }

    // 5b. Adoption Gate Signboard (Hidden on Day 1 so it never distracts or steals focus at the Gate!)
    if (this.state.day >= 2 && dist2D(p.x, p.z, LANDMARKS.donationBox.x, LANDMARKS.donationBox.z) < 3.4) {
      return {
        label: 'Adoption Gate Signboard (Adopter Pacing)',
        shortLabel: 'Gate',
        action: () => {
          this.shopModal.openAdoptionGateBoard(
            this.state,
            this.economy,
            () => {
              if (this.state.day === 3 && (this.state.day3Beat || 1) < 2 && this.state.sanctuaryDogs.length > 0) {
                this.hud.toast('🔔 Finish your quick morning training at the Training Lawn first — adopters will arrive right after!', 'warn');
                return;
              }
              this.state.inviteAdoptersToday = true;
              this.state.pauseAdoptersToday = false;
              this.villagerManager.spawnAdoptionVisitorsIfDue(
                this.state,
                this.economy,
                (msg, kind) => this.hud.toast(msg, kind),
                true
              );
            },
            () => {
              this.state.pauseAdoptersToday = !this.state.pauseAdoptersToday;
              this.hud.toast(
                this.state.pauseAdoptersToday
                  ? '🔕 Adopter visits paused for today — enjoy a relaxed care & foraging day!'
                  : '🔔 Adopter visits resumed!'
              );
            }
          );
        }
      };
    }

    // 6. Willowbrook Village Shops & Bark Board
    if (dist2D(p.x, p.z, LANDMARKS.pawsShop.x, LANDMARKS.pawsShop.z + 4.4) < 4.8) {
      return {
        label: 'Paws & Provisions (Supplies & Mentor Gear)',
        shortLabel: 'Shop',
        action: () => {
          this.shopModal.openPawsAndProvisions(this.state, this.gameData, (item) => {
            this.hud.toast(`🛍️ Bought ${item.name}!`);
            SaveSystem.save(this.state);
          });
        }
      };
    }
    if (dist2D(p.x, p.z, LANDMARKS.oakShop.x, LANDMARKS.oakShop.z + 4.4) < 4.8) {
      return {
        label: 'Oak & Hammer (Sanctuary Kennels & Upgrades)',
        shortLabel: 'Builds',
        action: () => {
          this.shopModal.openOakAndHammer(this.state, this.gameData, (up) =>
            this._handleUpgradePurchased(up)
          );
        }
      };
    }
    if (dist2D(p.x, p.z, LANDMARKS.barkBoard.x + 1.0, LANDMARKS.barkBoard.z - 2.2) < 5.0) {
      return {
        label: 'Bark Board & Craft Market Stall',
        shortLabel: 'Board',
        action: () => {
          this.shopModal.openBarkBoardAndStall(this.state, this.gameData, (kind, payload) => {
            if (kind === 'job') {
              this.hud.toast(`📋 Completed "${payload.title}"! (+${payload.reward}c, +1 Rep)`);
              const unlocked = unlockMentorTraitsForReputation(this.state, this.gameData);
              unlocked.forEach((tr) =>
                this.hud.toast(`🌟 ${this.state.mentorDog.name} unlocked Mentor Trait: ${tr.label}!`)
              );
            } else {
              this.hud.toast('🪙 Sold crafted goods at the Village Stall!');
            }
            SaveSystem.save(this.state);
          });
        }
      };
    }
    if (dist2D(p.x, p.z, LANDMARKS.bakery.x, LANDMARKS.bakery.z - 4.4) < 4.8) {
      return {
        label: "Barnaby's Bakery — Say Hello",
        shortLabel: 'Bakery',
        action: () => {
          this.spatialAudio.playChime([523.25, 659.25], 0.06);
          this.hud.toast(
            "🥐 Barnaby: 'Keep up the wonderful sanctuary work! If you ever run low on kibble & coins, I'll leave a free Care Basket at your gate!'"
          );
        }
      };
    }

    // 7. Lively Resident Town & Valley NPCs with Cartoon Speech Bubbles & Favors!
    const townNpc = this.villagerManager.getClosestTownNPC(p, 4.2);
    if (townNpc) {
      return {
        label: `Chat with ${townNpc.spec.name}`,
        shortLabel: 'Chat 💬',
        action: () => this._openTownNPCDialogue(townNpc)
      };
    }

    // 7b. Persistent Adopted Dog & Villager strolling Willowbrook Village!
    const walker = this.villagerManager.getClosestTownWalker(p, 4.0);
    if (walker) {
      return {
        label: `Greet ${walker.villager.name.split(' ')[0]} & ${walker.record.dogName}!`,
        shortLabel: 'Greet',
        action: () => {
          this.spatialAudio.playBark(true);
          if (this.hud._lastStepKey === 'd3_finale') {
            this.hud._dismissedStepKey = 'd3_finale';
            this.hud.dismissNudge();
          }
          if (!walker.tippedToday) {
            walker.tippedToday = true;
            this.state.coins += 8;
            this.state.todayLedger.donationCoins += 8;
            this.spatialAudio.playChime([659.25, 880], 0.06);
            this.feedbackFX.spawnPopup(walker.villagerMesh.group.position, '+8 🪙', '#5E3B1E');
            this.hud.toast(
              `❤️ ${walker.record.dogName} wagged happily! ${walker.villager.name.split(' ')[0]} slipped you +8 Coins for the sanctuary!`
            );
            SaveSystem.save(this.state);
          } else {
            this.hud.toast(`❤️ ${walker.record.dogName} loves living in Willowbrook Village!`);
          }
        }
      };
    }

    // 8. Forageable Pickup (Berries / Herbs / Chamomile / Pinecones / Timber + Wild Scared-Dog Surprise!)
    const forage = this.forageSystem.getClosestPickup(p, 3.2);
    if (forage) {
      return {
        label: `Forage ${forage.meta.icon} ${forage.meta.label}`,
        shortLabel: 'Forage',
        action: () => {
          if (this.forageSystem.collect(forage)) {
            this.state.inventory[forage.meta.key] =
              (this.state.inventory[forage.meta.key] || 0) + 1;
            this.spatialAudio.playPop(720);
            this.feedbackFX.spawnBurst(forage.worldPos, 0xFFDF78, 7, 1.5);
            this.feedbackFX.spawnPopup(forage.worldPos, `${forage.meta.icon} +1`);
            this.hud.toast(`Collected ${forage.meta.icon} +1 ${forage.meta.label}!`);

            // Day 2 Step 1 -> Step 2: Immediately clear forage prompt & transition to Oak & Hammer!
            if (
              forage.meta.key === 'timber' &&
              this.state.day === 2 &&
              this.state.day2Beat === 1 &&
              (this.state.inventory.timber || 0) >= 4
            ) {
              this.state.day2Beat = 2;
              this.hud.completeStepAndHide(900);
            }

            // Sparing small-town foraging surprise: ONLY Day 2+, zero active wild strays, & 2-day breathing room since last rescue!
            const outsideSanctuary = !this.fetchBall.isInsideSanctuary(p, this.state.yardExpanded);
            const daysSinceRescue = this.state.day - (this.state.lastRescueDay || 0);
            if (
              outsideSanctuary &&
              this.state.day >= 2 &&
              daysSinceRescue >= 2 &&
              this.strayManager.activeStrays.length === 0 &&
              Math.random() < 0.22
            ) {
              const found = this.strayManager.spawnForageSurpriseStray(
                forage.worldPos,
                this.collisionGrid
              );
              if (found) {
                this.hud.toast(
                  `🌿 Bush Rustle! A shy stray (${found.dogData.name}) was hiding near the ${forage.meta.label}! Sneak closer to rescue!`,
                  'warn'
                );
              }
            }
            SaveSystem.save(this.state);
          }
        }
      };
    }

    // 9. Interactive Sanctuary Dog Care & Play Menu!
    const nearDog = this.dogAI.getClosestSanctuaryDog(p, 3.6);
    if (nearDog) {
      return {
        label: `Care & Play with ${nearDog.dog.name}`,
        shortLabel: nearDog.dog.name,
        action: () => this._openDogCareSubmenu(nearDog)
      };
    }

    // 10. Interactive Personal Mentor Dog (Milo) — on Day 1 Beat 0, go straight into cozy Belly Rub!
    if (dist2D(p.x, p.z, this.dogAI.mentorPos.x, this.dogAI.mentorPos.z) < 3.8) {
      const mName = this.state.mentorDog.name;
      if (this.state.day === 1 && this.state.day1Beat === 0) {
        return {
          label: `Rub ${mName}'s Belly ❤️`,
          shortLabel: `Pet ${mName}`,
          action: () => this._startBellyRub(true)
        };
      }
      return {
        label: `Bond & Play with ${mName}`,
        shortLabel: mName,
        action: () => this._openMentorCareSubmenu()
      };
    }

    return null;
  }

  _handleInteract() {
    this.spatialAudio.unlock();
    if (!this.started || this.shopModal.isOpen) return;
    if (this.miniGameHost.isActive) {
      this.miniGameHost.handleAction('interact');
      return;
    }
    if (this.builder.active) {
      this._confirmBuild();
      return;
    }
    if (this.currentPrompt && this.currentPrompt.action) {
      this.currentPrompt.action();
    }
  }

  _advanceDay1BondAndFinish(markBonded = true) {
    if (this.state.day !== 1 || this.state.day1Beat !== 2) return;
    const pup = this.state.sanctuaryDogs?.[0];
    if (!pup) return;
    if (markBonded) pup.bondedDay1 = true;
    if (!pup.bathedSinceArrival || !(pup.fedToday || pup.bondedDay1)) return;
    this.state.day1Beat = 3;
    this.state.timeOfDay = Math.max(this.state.timeOfDay, 17.5 * 60);
    this.hud.completeStepAndHide(1800);
  }

  _startBellyRub(isMentor, dogEnt = null, onDone = null) {
    this.hud.completeStepAndHide(1200);
    const dogName = isMentor ? this.state.mentorDog.name : dogEnt.dog.name;
    const breedId = isMentor ? this.state.mentorDog.breed : dogEnt.dog.breedId;
    const mg = new BellyRubMoment({
      cameraRig: this.cameraRig,
      spatialAudio: this.spatialAudio,
      feedbackFX: this.feedbackFX,
      player: this.player,
      dogAI: this.dogAI,
      dogName,
      breedId,
      isMentor,
      dogEnt
    });
    this.miniGameHost.start(mg, (res) => {
      if (res?.completed) {
        if (isMentor) {
          this.dogAI.petMentor(dogName);
          if (this.state.day === 1 && this.state.day1Beat === 0) {
            this._scheduleDay1StrayReveal();
          }
        } else if (dogEnt) {
          const dog = dogEnt.dog;
          dog.trust = Math.min(100, (dog.trust || 50) + 12);
          dog.enrichment = Math.min(100, (dog.enrichment || 50) + 10);
          this.dogAI.petDog(dog.id);
          if (dog.isDaycare) this._completeDaycareWish('belly');
          else this._advanceDay1BondAndFinish();
          this._syncSanctuaryEntities();
        }
        SaveSystem.save(this.state);
      }
      if (onDone) onDone(res);
    });
  }

  _startTugOfWar(isMentor, dogEnt = null) {
    this.hud.completeStepAndHide(1200);
    const dogName = isMentor ? this.state.mentorDog.name : dogEnt.dog.name;
    const breedId = isMentor ? this.state.mentorDog.breed : dogEnt.dog.breedId;
    const mg = new TugOfWarMiniGame({
      scene: this.scene,
      cameraRig: this.cameraRig,
      spatialAudio: this.spatialAudio,
      feedbackFX: this.feedbackFX,
      player: this.player,
      dogAI: this.dogAI,
      dogName,
      breedId,
      isMentor,
      dogEnt,
      touchMode: this.input.touchMode
    });
    this.miniGameHost.start(mg, (res) => {
      if (!res?.completed) return;
      if (!isMentor && dogEnt) {
        const dog = dogEnt.dog;
        dog.enrichment = Math.min(100, (dog.enrichment || 50) + 22);
        dog.trust = Math.min(100, (dog.trust || 50) + 14);
        if (dog.isDaycare) this._completeDaycareWish('play');
        else this._advanceDay1BondAndFinish();
        this._syncSanctuaryEntities();
      }
      SaveSystem.save(this.state);
    });
  }

  _startPhotoPose(isMentor, dogEnt = null) {
    this.hud.completeStepAndHide(1200);
    const dogName = isMentor ? this.state.mentorDog.name : dogEnt.dog.name;
    const breedId = isMentor ? this.state.mentorDog.breed : dogEnt.dog.breedId;
    const mg = new PhotoPoseMoment({
      cameraRig: this.cameraRig,
      spatialAudio: this.spatialAudio,
      feedbackFX: this.feedbackFX,
      dogAI: this.dogAI,
      dogName,
      breedId,
      isMentor,
      dogEnt
    });
    this.miniGameHost.start(mg, (res) => {
      if (!res?.snapped) return;
      if (!isMentor && dogEnt) {
        const dog = dogEnt.dog;
        dog.trust = Math.min(100, (dog.trust || 50) + 10);
        if (!dog.photographed) {
          dog.photographed = true;
          this.state.charm += 1;
          this.hud.toast(`📸 Polaroid saved! +10% Trust & +1 Sanctuary Charm!`);
        }
        if (!dog.isDaycare) this._advanceDay1BondAndFinish();
        this._syncSanctuaryEntities();
      } else {
        this.hud.toast(`📸 Adorable Polaroid of ${dogName}!`);
      }
      SaveSystem.save(this.state);
    });
  }

  _useNapBlanket() {
    if (this._propUsedToday.has('nap_blanket')) {
      this.hud.toast('💤 Everyone already enjoyed a sunny nap on the blanket today!');
      return;
    }
    this._markPropUsedToday('nap_blanket');
    const nb = LANDMARKS.napBlanket;
    const targets = [...this.state.sanctuaryDogs];
    if (this.state.daycare?.droppedOff && !this.state.daycare.pickedUp && this.state.daycare.dog) {
      targets.push(this.state.daycare.dog);
    }
    for (const d of targets) {
      d.trust = Math.min(100, (d.trust || 50) + 10);
      d.enrichment = Math.min(100, (d.enrichment || 50) + 15);
      if (!d.isDaycare) d.dailyFocus = (d.dailyFocus || 1) + 1;
    }
    this.spatialAudio.playChime([392.0, 493.88, 587.33], 0.08);
    this.feedbackFX.spawnBurst(new THREE.Vector3(nb.x, getTerrainHeight(nb.x, nb.z) + 0.4, nb.z), 0xFFE394, 10, 1.8);
    this.feedbackFX.spawnPopup(new THREE.Vector3(nb.x, getTerrainHeight(nb.x, nb.z) + 1.0, nb.z), '💤 Cozy Nap! +1 Focus', '#5E3B1E');
    this.hud.toast('☀️ Cozy sunlit pack nap on the blanket! (+15% Fun, +10% Trust & +1 Daily Focus!)');
    this._advanceDay1BondAndFinish();
    this._syncSanctuaryEntities();
    SaveSystem.save(this.state);
  }

  _startAgilityRampFlow(prop) {
    const allDogs = [...this.state.sanctuaryDogs];
    if (this.state.daycare?.droppedOff && !this.state.daycare.pickedUp && this.state.daycare.dog) {
      allDogs.push(this.state.daycare.dog);
    }
    const runWith = (dog) => {
      this.hud.completeStepAndHide(1200);
      const dogEnt = dog ? this.dogAI.sanctuaryEntities.get(dog.id) : null;
      const isMentor = !dogEnt;
      const mg = new AgilityRunMiniGame({
        cameraRig: this.cameraRig,
        spatialAudio: this.spatialAudio,
        feedbackFX: this.feedbackFX,
        dogAI: this.dogAI,
        dogEnt,
        isMentor,
        dogName: isMentor ? this.state.mentorDog.name : dog.name,
        breedId: isMentor ? this.state.mentorDog.breed : dog.breedId,
        rampPos: { x: prop.x, z: prop.z, rotY: prop.rotY || 0 }
      });
      this.miniGameHost.start(mg, (res) => {
        if (!res?.completed) return;
        if (dog) {
          dog.enrichment = Math.min(100, (dog.enrichment || 50) + (res.perfect ? 28 : 20));
          dog.trust = Math.min(100, (dog.trust || 50) + (res.perfect ? 16 : 10));
          if (dog.isDaycare) this._completeDaycareWish('play');
          this._syncSanctuaryEntities();
        }
        this.hud.toast(
          `🏃 ${isMentor ? this.state.mentorDog.name : dog.name} crushed the Agility Ramp (${res.hits}/3 jumps)!`
        );
        const awardedBonus = !this.state.day2RampDone;
        if (awardedBonus) {
          this.state.day2RampDone = true;
          this.state.coins += 40;
          this.state.reputation += 1;
          this.state.todayLedger.questCoins += 40;
          const unlocked = unlockMentorTraitsForReputation(this.state, this.gameData);
          unlocked.forEach((tr) =>
            this.hud.toast(`🌟 ${this.state.mentorDog.name} unlocked Mentor Trait: ${tr.label}!`)
          );
        }
        if (this.state.day === 2 && (this.state.day2Beat || 0) <= 3) {
          this.state.day2Beat = 4;
          const rescue = this.state.sanctuaryDogs?.[0];
          if (rescue) {
            rescue.dailyFocus = Math.max(rescue.dailyFocus || 1, (rescue.trainedToday || 0) + 1);
          }
          this.hud.completeStepAndHide(1800);
        }
        SaveSystem.save(this.state);
      });
    };
    if (allDogs.length === 0) runWith(null);
    else if (allDogs.length === 1) runWith(allDogs[0]);
    else {
      this.shopModal.openDogPicker(
        '🏃 Agility Ramp Sprint!',
        'Choose which pup runs the Wooden Agility Ramp!',
        allDogs,
        this.gameData,
        runWith
      );
    }
  }

  _useSplashFountain(prop) {
    const pos = new THREE.Vector3(prop.x, getTerrainHeight(prop.x, prop.z) + 0.8, prop.z);
    const targets = [...this.state.sanctuaryDogs];
    if (this.state.daycare?.droppedOff && !this.state.daycare.pickedUp && this.state.daycare.dog) {
      targets.push(this.state.daycare.dog);
    }
    this.spatialAudio.playPlayfulYip();
    this.spatialAudio.playSplash();
    this.feedbackFX.spawnBurst(pos, 0x89D4F5, 16, 2.6);
    this.feedbackFX.spawnPopup(pos, '💦 Splash Party!', '#1D6B94');
    for (const d of targets) {
      d.enrichment = Math.min(100, (d.enrichment || 50) + 20);
      d.hygiene = Math.min(100, (d.hygiene || 50) + 25);
      d.trust = Math.min(100, (d.trust || 50) + 10);
      if (d.isDaycare) this._completeDaycareWish('play');
    }
    this.hud.toast('💦 Splash Play Party! Your pups cooled off (+20% Fun, +25% Hygiene, +10% Trust)!');
    this._syncSanctuaryEntities();
    SaveSystem.save(this.state);
  }

  _useDinnerBell(prop) {
    const pos = new THREE.Vector3(prop.x, getTerrainHeight(prop.x, prop.z) + 1.0, prop.z);
    const targets = [...this.state.sanctuaryDogs];
    if (this.state.daycare?.droppedOff && !this.state.daycare.pickedUp && this.state.daycare.dog) {
      targets.push(this.state.daycare.dog);
    }
    this.spatialAudio.playDinnerBell();
    this.feedbackFX.spawnBurst(pos, 0xFFCF70, 14, 2.2);
    this.feedbackFX.spawnPopup(pos, '🔔 Dinner Time!', '#5E3B1E');
    for (const d of targets) {
      d.hunger = 100;
      d.fedToday = true;
      d.trust = Math.min(100, (d.trust || 50) + 8);
      if (d.isDaycare) this._completeDaycareWish('meal');
    }
    if (this.state.day === 2 && targets.some((t) => t.isDaycare)) {
      this.hud.completeStepAndHide(1600);
    }
    this.hud.toast(
      `🔔 Ding-ding! The whole pack trotted over for Dinner Bell kibble (+100% Hunger, +8% Trust)!`
    );
    this._syncSanctuaryEntities();
    SaveSystem.save(this.state);
  }

  _useStringLights(prop) {
    const pos = new THREE.Vector3(prop.x, getTerrainHeight(prop.x, prop.z) + 2.4, prop.z);
    this.spatialAudio.playChime([523.25, 659.25, 783.99, 1046.5], 0.06);
    this.feedbackFX.spawnBurst(pos, 0xFFE382, 18, 2.8);
    const firstToday = !this._propUsedToday.has(prop.id);
    this._markPropUsedToday(prop.id);
    const targets = [...this.state.sanctuaryDogs];
    if (this.state.daycare?.droppedOff && !this.state.daycare.pickedUp && this.state.daycare.dog) {
      targets.push(this.state.daycare.dog);
    }
    for (const d of targets) {
      d.trust = Math.min(100, (d.trust || 50) + (firstToday ? 12 : 4));
      d.enrichment = Math.min(100, (d.enrichment || 50) + 12);
    }
    if (firstToday) {
      this.state.coins += 10;
      this.state.todayLedger.donationCoins += 10;
      this.feedbackFX.spawnPopup(pos, '✨ Firefly Dance! +10 🪙', '#5E3B1E');
      this.hud.toast('✨ Lantern Firefly Dance! Neighbors loved the glow (+12% Trust & +10 Coins)!');
    } else {
      this.hud.toast('✨ The glowing lanterns twinkled over the yard!');
    }
    this._syncSanctuaryEntities();
    SaveSystem.save(this.state);
  }

  _useSandboxDig(prop) {
    const pos = new THREE.Vector3(prop.x, getTerrainHeight(prop.x, prop.z) + 0.5, prop.z);
    if (this._propUsedToday.has(prop.id)) {
      this.spatialAudio.playPlayfulYip();
      this.feedbackFX.spawnBurst(pos, 0xE2C482, 10, 1.8);
      this.hud.toast('🏖️ Your pups kicked up warm sand — fresh buried treasure appears tomorrow!');
      return;
    }
    this._markPropUsedToday(prop.id);
    this.spatialAudio.playPlayfulYip();
    this.spatialAudio.playChime([587.33, 783.99, 1046.5], 0.06);
    this.feedbackFX.spawnBurst(pos, 0xFFDF78, 16, 2.4);

    if (Math.random() < 0.72) {
      this.state.inventory.shinyTrinkets = (this.state.inventory.shinyTrinkets || 0) + 1;
      this.feedbackFX.spawnPopup(pos, '💎 Found Shiny Trinket!', '#235370');
      this.hud.toast('🏖️ Treasure Dig! Your pups unearthed a 💎 Shiny Trinket (sell at Village Stall for 25c!)');
    } else {
      this.state.coins += 18;
      this.state.todayLedger.donationCoins += 18;
      this.feedbackFX.spawnPopup(pos, '🪙 Buried Stash +18c!', '#5E3B1E');
      this.hud.toast('🏖️ Treasure Dig! Your pups dug up a buried coin pouch (+18 Coins)!');
    }
    for (const d of this.state.sanctuaryDogs) {
      d.enrichment = Math.min(100, (d.enrichment || 50) + 18);
    }
    if (this.state.daycare?.droppedOff && !this.state.daycare.pickedUp && this.state.daycare.dog) {
      this.state.daycare.dog.enrichment = Math.min(100, (this.state.daycare.dog.enrichment || 50) + 18);
      this._completeDaycareWish('play');
    }
    this._syncSanctuaryEntities();
    SaveSystem.save(this.state);
  }

  _useKennelTuckIn(prop) {
    const isDeluxe = prop.type === 'deluxe_kennel';
    const pos = new THREE.Vector3(prop.x, getTerrainHeight(prop.x, prop.z) + 1.1, prop.z);
    if (this._propUsedToday.has(prop.id)) {
      this.spatialAudio.playPop(540);
      this.feedbackFX.spawnBurst(pos, 0xFFE394, 6, 1.4);
      this.hud.toast('🏡 Fresh straw & cozy blankets are already fluffed up in this kennel today!');
      return;
    }
    this._markPropUsedToday(prop.id);
    const targets = [...this.state.sanctuaryDogs];
    if (this.state.daycare?.droppedOff && !this.state.daycare.pickedUp && this.state.daycare.dog) {
      targets.push(this.state.daycare.dog);
    }
    const trustGain = isDeluxe ? 20 : 12;
    const funGain = isDeluxe ? 20 : 14;
    for (const d of targets) {
      d.trust = Math.min(100, (d.trust || 50) + trustGain);
      d.enrichment = Math.min(100, (d.enrichment || 50) + funGain);
      if (isDeluxe && !d.isDaycare) d.dailyFocus = (d.dailyFocus || 1) + 1;
    }
    this.spatialAudio.playChime(isDeluxe ? [523.25, 659.25, 783.99, 1046.5] : [493.88, 659.25, 783.99], 0.06);
    this.feedbackFX.spawnBurst(pos, 0xFF9FB0, 12, 2.0);
    this.feedbackFX.spawnPopup(
      pos,
      isDeluxe ? '🌟 Plush Cuddle! +20% Trust' : '🏡 Cozy Tuck-In! +12% Trust',
      '#5E3B1E'
    );
    this.hud.toast(
      isDeluxe
        ? '🌟 Deluxe Cabin Cuddle! Plush pillows fluffed (+20% Trust, +20% Fun & +1 Daily Focus)!'
        : '🏡 Cozy Kennel Tuck-In! Fluffed the bedding & topped up the water bowl (+12% Trust, +14% Fun)!'
    );
    this._syncSanctuaryEntities();
    SaveSystem.save(this.state);
  }

  _openMentorCareSubmenu() {
    this.shopModal.openMentorCareMenu(this.state, this.gameData, {
      onBelly: () => this._startBellyRub(true),
      onTug: () => this._startTugOfWar(true),
      onPhoto: () => this._startPhotoPose(true),
      onSniff: () => {
        const near = this.strayManager.getNearestStray(this.player.position);
        const qt = this.villagerManager.getActiveQuestTarget(this.state);
        const target = near?.worldPos || (qt ? new THREE.Vector3(qt.x, 0, qt.z) : null);
        this.spatialAudio.playBark(true);
        if (target) {
          this.cameraRig.playCameraBeat(target, 1.8);
          this.feedbackFX.spawnBurst(this.dogAI.mentorPos, 0xFFCF70, 8, 1.8);
        } else {
          this.hud.toast(`🐾 ${this.state.mentorDog.name} sniffed the breeze — head north to Whispering Woods!`);
        }
      }
    });
  }

  _openDogCareSubmenu(dogEnt) {
    const dog = dogEnt.dog;
    this.shopModal.openDogCareMenu(dog, this.state, this.gameData, {
      onPet: () => this._startBellyRub(false, dogEnt),
      onTug: () => this._startTugOfWar(false, dogEnt),
      onPhoto: () => this._startPhotoPose(false, dogEnt),
      onBrush: () => {
        this.hud.completeStepAndHide(1200);
        const mg = new BrushAndSnuggleMiniGame({
          cameraRig: this.cameraRig,
          spatialAudio: this.spatialAudio,
          feedbackFX: this.feedbackFX,
          dogEnt
        });
        this.miniGameHost.start(mg, (res) => {
          if (!res || !res.completed) return;
          dog.trust = Math.min(100, dog.trust + (res.spotless ? 20 : 14));
          dog.hygiene = Math.min(100, dog.hygiene + 20);
          dog.enrichment = Math.min(100, (dog.enrichment || 50) + 15);
          if (!dog.isDaycare) this._advanceDay1BondAndFinish();
          this._syncSanctuaryEntities();
          this.hud.toast(`🪥 ${dog.name}'s coat is gleaming! (+${res.spotless ? 20 : 14}% Trust, +20% Hygiene, +15% Fun)`);
          SaveSystem.save(this.state);
        });
      },
      onSnuffle: () => {
        // Pick 1 foraged snack to tuck into the Snuffle Mat
        const inv = this.state.inventory;
        let snackKey = null;
        let snackLabel = '';
        if ((inv.chamomile || 0) > 0) { snackKey = 'chamomile'; snackLabel = 'Wild Chamomile 🌼'; }
        else if ((inv.berries || 0) > 0) { snackKey = 'berries'; snackLabel = 'Wild Berries 🫐'; }
        else if ((inv.herbs || 0) > 0) { snackKey = 'herbs'; snackLabel = 'Soothing Herbs 🌿'; }
        else if ((inv.homemadeBiscuits || 0) > 0) { snackKey = 'homemadeBiscuits'; snackLabel = 'Homemade Biscuit 🍪'; }
        if (!snackKey) return;

        this.hud.completeStepAndHide(1200);
        const mg = new SnuffleMatMiniGame({
          cameraRig: this.cameraRig,
          spatialAudio: this.spatialAudio,
          feedbackFX: this.feedbackFX,
          dogEnt,
          snackLabel
        });
        this.miniGameHost.start(mg, (res) => {
          if (!res || !res.completed) return;
          this.state.inventory[snackKey] = Math.max(0, (this.state.inventory[snackKey] || 0) - 1);
          const funGain = res.perfect ? 30 : 18;
          const trustGain = res.perfect ? 15 : 9;
          dog.enrichment = Math.min(100, (dog.enrichment || 50) + funGain);
          dog.trust = Math.min(100, dog.trust + trustGain);
          if (res.perfect && !dog.isDaycare) {
            dog.dailyFocus = (dog.dailyFocus || 1) + 1;
          }
          if (dog.isDaycare) this._completeDaycareWish('play');
          else this._advanceDay1BondAndFinish();
          this._syncSanctuaryEntities();
          this.hud.toast(
            `🧩 ${dog.name} loved the Snuffle Mat! (+${funGain}% Fun, +${trustGain}% Trust${res.perfect && !dog.isDaycare ? ', +1 Mentor Focus!' : ''})`
          );
          SaveSystem.save(this.state);
        });
      },
      onGiveToy: () => {
        if ((this.state.inventory.chewToys || 0) <= 0) return;
        this.state.inventory.chewToys--;
        dog.enrichment = Math.min(100, (dog.enrichment || 50) + 32);
        dog.trust = Math.min(100, dog.trust + 12);
        if (dog.isDaycare) this._completeDaycareWish('play');
        else this._advanceDay1BondAndFinish();
        this.dogAI.petDog(dog.id);
        this.spatialAudio.playChime([523.25, 659.25, 783.99], 0.06);
        this.feedbackFX.spawnBurst(dogEnt.rig.rootGroup.position, 0xFFCF70, 10, 2.0);
        this._syncSanctuaryEntities();
        this.hud.toast(`🦴 ${dog.name} zoomed around with the Carved Chew Toy! (+32% Fun, +12% Trust)`);
        SaveSystem.save(this.state);
      },
      onBath: () => this._startWashTubFlow(dog),
      onMeal: () => this._startBowlBalanceFlow(dog),
      onTrain: () => this._startLeadAndMirrorFlow(dog)
    });
  }

  _launchReadAndToss(stray, isKennelFull) {
    this.hud.completeStepAndHide(800);
    // Release toggled sneak cleanly once rescue interaction begins!
    if (this.input.sneakToggled) this.input.setSneak(false);
    const personality = this.gameData.personalities.find(
      (p) => p.id === stray.dogData.personality
    );
    const mg = new ReadAndTossMiniGame({
      scene: this.scene,
      cameraRig: this.cameraRig,
      spatialAudio: this.spatialAudio,
      feedbackFX: this.feedbackFX,
      player: this.player,
      dogAI: this.dogAI,
      stray,
      gameState: this.state,
      personality,
      isKennelFull,
      touchMode: this.input.touchMode
    });

    this.miniGameHost.start(mg, (res) => {
      SaveSystem.save(this.state);
      if (!res || res.outcome === 'cancelled') return;

      if (res.outcome === 'marked_den') {
        this.strayManager.markStrayDen(stray, res.preTrust);
        const existing = this.state.markedDens.find((d) => d.dogData?.id === stray.dogData.id);
        if (!existing) {
          this.state.markedDens.push({
            nodeId: stray.nodeId,
            wx: stray.worldPos.x,
            wz: stray.worldPos.z,
            dogData: stray.dogData,
            preTrust: res.preTrust
          });
        }
        this.hud.toast(
          `🐾 Marked Den for ${stray.dogData.name} (50% Pre-Trust locked)! Build a kennel or adopt out a dog to bring them home.`
        );
        SaveSystem.save(this.state);
      } else if (res.outcome === 'rescued') {
        const startPos = stray.worldPos.clone();
        const dogData = stray.dogData;
        dogData.trust = Math.max(dogData.trust, 50);
        this.strayManager.removeStray(stray.id);
        this.state.markedDens = this.state.markedDens.filter((d) => d.dogData?.id !== dogData.id);
        this.dogAI.startLeashedRescue(dogData, startPos);
        this.hud.toast(
          `🎉 Rescued ${dogData.name}! Walk south through your Sanctuary Adoption Gate to welcome them home.`
        );
      } else if (res.outcome === 'spooked') {
        this.strayManager._flushStray(stray, (msg, kind) => this.hud.toast(msg, kind));
      }
    });
  }

  _startWashTubFlow(preselectedDog = null) {
    const dogs = this.state.sanctuaryDogs;
    if (dogs.length === 0) {
      this.hud.toast('Rescue a muddy stray first before using the Wash Tub!', 'warn');
      return;
    }
    const startForDog = (dog) => {
      const ent = this.dogAI.sanctuaryEntities.get(dog.id);
      if (!ent) return;
      this.hud.completeStepAndHide(1200);

      const mg = new ScrubPluckDodgeMiniGame({
        cameraRig: this.cameraRig,
        spatialAudio: this.spatialAudio,
        feedbackFX: this.feedbackFX,
        dogAI: this.dogAI,
        dogEnt: ent,
        gameState: this.state,
        hasDeluxeTub: hasUpgrade(this.state, 'deluxe_wash_tub'),
        touchMode: this.input.touchMode
      });
      this.miniGameHost.start(mg, (res) => {
        if (!res || !res.completed) return;
        // Only deduct wash supply on completed bath!
        if ((this.state.inventory.oatWash || 0) > 0) this.state.inventory.oatWash--;
        else if ((this.state.inventory.shampoo || 0) > 0) this.state.inventory.shampoo--;
        dog.hygiene = 100;
        dog.bathedSinceArrival = true;
        dog.trust = Math.min(100, dog.trust + (res.sparklingBonus ? 18 : 10));
        if (res.sparklingBonus) dog.enrichment = Math.min(100, (dog.enrichment || 50) + 15);
        this._syncSanctuaryEntities();
        this.hud.toast(
          res.sparklingBonus
            ? `✨ ${dog.name} is Sparkling Clean! (+18% Trust, +15% Wellness)`
            : `🫧 ${dog.name} is clean and fluffy! (+10% Trust)`
        );
        if (this.state.day === 1 && this.state.day1Beat === 2) {
          if (dog.fedToday || dog.bondedDay1) {
            this._advanceDay1BondAndFinish(false);
          } else {
            this.hud.completeStepAndHide(1800);
          }
        }
        SaveSystem.save(this.state);
      });
    };

    if (preselectedDog) {
      startForDog(preselectedDog);
    } else if (dogs.length === 1) {
      startForDog(dogs[0]);
    } else {
      const sorted = [...dogs].sort((a, b) => a.hygiene - b.hygiene);
      this.shopModal.openDogPicker(
        '🫧 Choose Dog to Bathe',
        'Muddy rescues benefit most from Scrub, Pluck & Dodge!',
        sorted,
        this.gameData,
        startForDog
      );
    }
  }

  _startBowlBalanceFlow(preselectedDog = null) {
    const allDogs = [...this.state.sanctuaryDogs];
    if (this.state.daycare?.droppedOff && !this.state.daycare.pickedUp && this.state.daycare.dog) {
      allDogs.push(this.state.daycare.dog);
    }
    if (allDogs.length === 0) {
      this.hud.toast('Welcome Pip for Daycare or rescue a stray before prepping meals!', 'warn');
      return;
    }
    if (this.state.inventory.kibble <= 0 && this.state.inventory.homemadeBiscuits <= 0) {
      this.hud.toast('Out of Kibble! Forage berries & herbs to craft Biscuits or visit Paws & Provisions.', 'warn');
      return;
    }

    const isBatchMode = hasUpgrade(this.state, 'gravity_feeder') && allDogs.length > 1;

    const launch = (dog) => {
      this.hud.completeStepAndHide(1200);
      const breed = this.gameData.dogBreeds.find((b) => b.id === dog.breedId);
      const personality = this.gameData.personalities.find((p) => p.id === dog.personality);
      const mg = new BowlBalanceMiniGame({
        cameraRig: this.cameraRig,
        buildingFactory: this.buildingFactory,
        spatialAudio: this.spatialAudio,
        feedbackFX: this.feedbackFX,
        gameState: this.state,
        dog,
        dogEnt: this.dogAI.sanctuaryEntities.get(dog.id) || null,
        breed,
        personality,
        isBatchMode,
        touchMode: this.input.touchMode
      });
      this.miniGameHost.start(mg, (res) => {
        if (!res || !res.completed) return;

        // Precision pour saves 30% kibble; if kibble === 0, consume 1 Homemade Biscuit as meal base!
        if (this.state.inventory.kibble > 0) {
          if (!res.balancedPour || Math.random() > 0.35) {
            this.state.inventory.kibble = Math.max(0, this.state.inventory.kibble - 1);
          }
        } else if (this.state.inventory.homemadeBiscuits > 0) {
          this.state.inventory.homemadeBiscuits = Math.max(
            0,
            this.state.inventory.homemadeBiscuits - 1
          );
        }
        for (const t of res.toppers) {
          this.state.inventory[t] = Math.max(0, (this.state.inventory[t] || 0) - 1);
        }

        const targets = isBatchMode ? allDogs : [dog];
        for (const d of targets) {
          const pers = this.gameData.personalities.find((p) => p.id === d.personality);
          d.hunger = 100;
          d.fedToday = true;
          let trustBoost = res.balancedPour ? 8 : 5;
          if (res.toppers.includes('berries')) {
            d.dailyFocus = (d.dailyFocus || 1) + 1;
            if (pers?.preferredTopper === 'berries') {
              d.enrichment = Math.min(100, (d.enrichment || 50) + 18);
              trustBoost += 6;
            }
          }
          if (res.toppers.includes('herbs')) {
            d.enrichment = Math.min(100, (d.enrichment || 50) + 20);
            trustBoost += pers?.preferredTopper === 'herbs' ? 12 : 6;
          }
          if (res.toppers.includes('chamomile')) {
            trustBoost += 12;
          }
          if (res.toppers.includes('homemadeBiscuits')) {
            trustBoost += pers?.preferredTopper === 'homemadeBiscuits' ? 22 : 15;
          }
          const patienceBonus = Math.min(12, (res.goodWaits || 0) * 4);
          d.trust = Math.min(100, d.trust + trustBoost + patienceBonus);
          if (d.isDaycare) this._completeDaycareWish('meal');
          else this._advanceDay1BondAndFinish();
        }

        this._syncSanctuaryEntities();
        if (this.state.day === 2 && this.state.daycare?.droppedOff && !this.state.daycare.pickedUp) {
          if (targets.some((t) => t.isDaycare)) {
            this.hud.completeStepAndHide(1600);
          } else if (!this.state.daycare.dog?.fedToday) {
            // Player fed Biscuit first — gently keep reminding them to feed Pip!
            this.hud._lastStepKey = '';
          }
        }
        const extraMsg = res.toppers.includes('berries') ? ' (+1 Mentor Focus!)' : '';
        const waitMsg = res.goodWaits ? ` (+${Math.min(12, res.goodWaits * 4)}% Patience Trust!)` : '';
        this.hud.toast(
          isBatchMode
            ? `🍲 Pack Batch Meal served to all ${targets.length} dogs!${waitMsg}${extraMsg}`
            : `🍲 Served ${dog.name}!${waitMsg}${extraMsg}`
        );
        SaveSystem.save(this.state);
      });
    };

    if (preselectedDog && !isBatchMode) {
      launch(preselectedDog);
    } else if (isBatchMode || allDogs.length === 1) {
      launch(allDogs[0]);
    } else {
      const prioritizeDaycare =
        this.state.day === 2 &&
        this.state.daycare?.droppedOff &&
        !this.state.daycare.pickedUp &&
        !this.state.daycare.dog?.fedToday;
      const sorted = [...allDogs].sort((a, b) => {
        if (prioritizeDaycare) {
          if (a.isDaycare && !b.isDaycare) return -1;
          if (!a.isDaycare && b.isDaycare) return 1;
        }
        return a.hunger - b.hunger;
      });
      this.shopModal.openDogPicker(
        '🍲 Choose Dog to Feed',
        prioritizeDaycare
          ? `Daycare guests eat first! Feed ${this.state.daycare.dog.name} before heading out for chores.`
          : 'Prep a balanced kibble bowl with optional foraged toppers.',
        sorted,
        this.gameData,
        launch,
        prioritizeDaycare
          ? (d) => (d.isDaycare ? '<span class="tag good">🥐 Daycare Guest — Feed First!</span>' : '')
          : null
      );
    }
  }

  _startLeadAndMirrorFlow(preselectedDog = null) {
    const eligible = this.state.sanctuaryDogs.filter(
      (d) => (d.trainedToday || 0) < (d.dailyFocus || 1)
    );
    if (this.state.sanctuaryDogs.length === 0) {
      this.hud.toast('Rescue a stray first so your Mentor Dog has a pupil!', 'warn');
      return;
    }
    if (eligible.length === 0) {
      this.hud.toast(
        'All dogs used their Daily Focus! Feed Wild Berries in Bowl Balance for +1 Focus, or train tomorrow.',
        'warn'
      );
      return;
    }

    const pickTraitAndRun = (dog) => {
      this.shopModal.openTraitPicker(dog, this.state, this.gameData, (traitInfo) => {
        const ent = this.dogAI.sanctuaryEntities.get(dog.id);
        if (!ent) return;
        this.hud.completeStepAndHide(1200);
        const curesHabit = this.gameData.traits.negativeHabits.find(
          (h) => h.curedBy === traitInfo.id && (dog.negativeHabits || []).includes(h.id)
        );
        const mg = new LeadAndMirrorMiniGame({
          cameraRig: this.cameraRig,
          spatialAudio: this.spatialAudio,
          feedbackFX: this.feedbackFX,
          dogAI: this.dogAI,
          dogEnt: ent,
          gameState: this.state,
          traitInfo,
          curesHabit,
          hasWhistle: this.state.mentorDog.gear.trainingWhistle,
          touchMode: this.input.touchMode
        });

        this.miniGameHost.start(mg, (res) => {
          if (!res || !res.completed) return;
          dog.trainedToday = (dog.trainedToday || 0) + 1;
          dog.traitProgress = dog.traitProgress || {};
          const nextProg = Math.min(100, (dog.traitProgress[traitInfo.id] || 0) + res.masteryGain);
          dog.traitProgress[traitInfo.id] = nextProg;
          dog.trust = Math.min(100, dog.trust + 12);

          if (nextProg >= 100) {
            if (!dog.positiveTraits.includes(traitInfo.id)) {
              dog.positiveTraits.push(traitInfo.id);
            }
            if (curesHabit) {
              dog.negativeHabits = dog.negativeHabits.filter((id) => id !== curesHabit.id);
            }
            this.state.todayLedger.traitsTaught += 1;
            this.hud.toast(
              curesHabit
                ? `🌟 ${dog.name} cured ${curesHabit.label} & learned ${traitInfo.label}!`
                : `🌟 ${dog.name} mastered ${traitInfo.label}!`
            );
          } else {
            this.hud.toast(
              `🔔 Great session! ${dog.name} reached ${nextProg}% mastery in ${traitInfo.label} (+12% Trust).`
            );
          }

          if (this.state.day === 2 && (this.state.day2Beat || 0) <= 4) {
            this.state.day2Beat = 5;
            this.state.timeOfDay = Math.max(this.state.timeOfDay, 16.75 * 60);
            this.hud.completeStepAndHide(1800);
          } else if (this.state.day === 3 && (this.state.day3Beat || 1) < 2) {
            // Day 3 Morning Training Complete -> Now summon the loving Adopter to the Gate!
            this.state.day3Beat = 2;
            this.state.inviteAdoptersToday = true;
            for (const d of this.state.sanctuaryDogs) {
              d.bathedSinceArrival = true;
              d.trust = Math.max(d.trust || 70, 75);
              d.hygiene = Math.max(d.hygiene || 70, 75);
              d.hunger = Math.max(d.hunger || 60, 75);
            }
            this.villagerManager.spawnAdoptionVisitorsIfDue(
              this.state,
              this.economy,
              () => {},
              true
            );
            this.spatialAudio.playChime([523.25, 659.25, 783.99, 1046.5], 0.065);
            this.cameraRig.playCameraBeat(LANDMARKS.adoptionGate, 2.0);
            this.hud.toast(
              `💌 Great training! An adopter just arrived at your Gate to meet ${dog.name}!`
            );
            this.hud.completeStepAndHide(2100);
          }
          this._syncSanctuaryEntities();
          SaveSystem.save(this.state);
        });
      });
    };

    if (preselectedDog && eligible.some((d) => d.id === preselectedDog.id)) {
      pickTraitAndRun(preselectedDog);
    } else if (eligible.length === 1) {
      pickTraitAndRun(eligible[0]);
    } else {
      this.shopModal.openDogPicker(
        `🔔 Lead & Mirror with ${this.state.mentorDog.name}`,
        'Choose a rescue dog to mentor today.',
        eligible,
        this.gameData,
        pickTraitAndRun
      );
    }
  }

  _handleUpgradePurchased(up) {
    if (up.unlocksEastWing) {
      this.state.yardExpanded = true;
      this.state.charm += up.charmAdd || 6;
      this.foliage.unlockEastExpansion();
      this.hud.toast('🏡 East Courtyard Expansion unlocked! Max sanctuary capacity raised to 10 dogs!');
      SaveSystem.save(this.state);
      return;
    }
    if (up.id === 'deluxe_wash_tub') {
      const rec = { id: `deluxe_wash_tub_${Date.now()}`, type: 'deluxe_wash_tub', x: -14, z: -60 };
      this.state.placedUpgrades.push(rec);
      this.state.charm += up.charmAdd || 2;
      this.buildingFactory.spawnPlacedUpgrade(rec);
      this.hud.toast('🫧 Warm-Water Wash Tub installed! +40% scrub speed & wider Towel Shield window!');
      SaveSystem.save(this.state);
      return;
    }

    // Placeable upgrade -> store pending & immediately update bottom-left instruction!
    this.state.pendingBuildItem = up;
    this.hud.completeStepAndHide(700);
    this.hud.toast(
      `🔨 Bought ${up.name}! Walk back to your Sanctuary Yard & press [B] / Build to place it.`
    );
    SaveSystem.save(this.state);
  }

  _startAdoptionShowcase(dog, villager, offer) {
    this.hud.completeStepAndHide(1200);
    const dogEnt = this.dogAI.sanctuaryEntities.get(dog.id) || null;
    const adopterVisitor =
      this.villagerManager.adoptionVisitors.find((a) => a.villager.id === villager.id) || null;

    const mg = new AdoptionShowcaseMiniGame({
      cameraRig: this.cameraRig,
      spatialAudio: this.spatialAudio,
      feedbackFX: this.feedbackFX,
      player: this.player,
      dogAI: this.dogAI,
      dog,
      dogEnt,
      villager,
      adopterVisitor,
      offer,
      gameData: this.gameData,
      touchMode: this.input.touchMode
    });

    this.miniGameHost.start(mg, (res) => {
      if (!res?.adopted) return;
      const finalOffer = {
        ...offer,
        payout: offer.payout + (res.tipCoins || 0)
      };
      this._completeAdoption(dog, villager, finalOffer);
    });
  }

  _completeAdoption(dog, villager, offer) {
    this.state.sanctuaryDogs = this.state.sanctuaryDogs.filter((d) => d.id !== dog.id);
    this.state.coins += offer.payout;
    this.state.reputation += offer.perfectMatch ? 2 : 1;
    this.state.todayLedger.adoptionCoins += offer.payout;
    this.state.todayLedger.dogsAdopted += 1;

    this.state.adoptedHistory.push({
      dogName: dog.name,
      breedId: dog.breedId,
      villagerId: villager.id,
      villagerName: villager.name,
      dayAdopted: this.state.day,
      payout: offer.payout
    });

    this.villagerManager.removeAdoptionVisitor(villager.id);
    this.villagerManager._rebuildTownWalkers(this.state);
    this._syncSanctuaryEntities();
    this.spatialAudio.playChime([523.25, 659.25, 783.99, 1046.5], 0.075);

    this.hud.toast(
      `💌 ${dog.name} was adopted by ${villager.name} for +${offer.payout} Coins! Spot them strolling Willowbrook Village!`
    );

    const grants = this.economy.checkMayorGrants(this.state);
    grants.forEach((g) => this.hud.toast(g));

    const unlocked = unlockMentorTraitsForReputation(this.state, this.gameData);
    unlocked.forEach((tr) =>
      this.hud.toast(`🌟 ${this.state.mentorDog.name} unlocked Mentor Trait: ${tr.label}!`)
    );

    if (this.state.day === 3 && (this.state.day3Beat || 1) < 3) {
      this.state.day3Beat = 3;
      this.hud.showNudge({
        portrait: dog.breedId || 'scruffy_terrier',
        text: `🎉 <strong>Forever Home Found! (+${offer.payout} 🪙)</strong> Head <strong>East to Willowbrook Village</strong> to spot <strong>${dog.name}</strong> strolling with <strong>${villager.name.split(' ')[0]}</strong>, or keep playing freely!`,
        duration: 14000,
        stepKey: 'd3_finale'
      });
    } else {
      this.hud.completeStepAndHide(1200);
    }

    SaveSystem.save(this.state);
  }

  _endDayAndShowLedger() {
    if (this.shopModal.isOpen || this.miniGameHost.isActive) return;
    this.hud.completeStepAndHide(800);

    // Auto-welcome any leashed rescued dog if curfew/sleep happens while walking them home!
    if (this.dogAI.leashedRescue) {
      const cap = getKennelCapacity(this.state);
      const rescued = this.dogAI.clearLeashedRescue();
      if (rescued && this.state.sanctuaryDogs.length < cap) {
        this.state.sanctuaryDogs.push(rescued);
        this.state.todayLedger.dogsRescued += 1;
        this.state.lastRescueDay = this.state.day;
      }
    }

    // Auto-complete daycare pickup payout (including completed Wish tips & Reputation!) if player sleeps before pickup
    if (this.state.daycare?.droppedOff && !this.state.daycare.pickedUp) {
      this._payoutDaycare(true);
    }

    SaveSystem.save(this.state);
    showDailyLedger(this.shopModal, this.state, () => {
      this.state.day += 1;
      this.state.timeOfDay = 420; // 07:00
      const startPos = mapToWorld(0, -34);
      this.player.setPosition(startPos.x, startPos.z);
      this.dogAI.mentorPos.set(startPos.x + 2, getTerrainHeight(startPos.x + 2, startPos.z + 1), startPos.z + 1);

      const events = this.economy.prepareNewDay(this.state);
      this._populateWorldForDay(true);
      // Always place all sanctuary dogs cleanly on the sunlit central yard every morning!
      this.dogAI.gatherSanctuaryDogsForMorning(this.state.yardExpanded);
      events.forEach((e) => this.hud.toast(e));
      if (this.state.day === 2) {
        // Ensure player always has enough Kibble to feed Pip on Day 2 morning!
        this.state.inventory.kibble = Math.max(this.state.inventory.kibble || 0, 2);
        const hasRamp = (this.state.placedUpgrades || []).some((u) => u.type === 'agility_ramp');
        const hasPendingRamp = this.state.pendingBuildItem?.id === 'agility_ramp';
        const timber = this.state.inventory.timber || 0;
        this.state.day2Beat = hasRamp ? 3 : hasPendingRamp || timber >= 4 ? 2 : 1;

        if (this.state.daycare?.active && !this.state.daycare.droppedOff) {
          const dcName = this.state.daycare.dog?.name || 'Pip';
          const dcOwner = this.state.daycare.villagerName?.split(' ')[0] || 'Barnaby';
          this.hud.showNudge({
            portrait: this.state.daycare.dog?.breedId || 'corgi',
            text: `🥐 <strong>Day 2 · Doggy Daycare!</strong> ${dcOwner} is at your <strong>Adoption Gate</strong> with <strong>${dcName}</strong> — follow the arrow to welcome your Daycare guest before starting chores!`,
            duration: 0,
            stepKey: 'd2_dc_greet'
          });
        } else if (hasRamp) {
          this.hud.showNudge({
            portrait: this.state.sanctuaryDogs?.[0]?.breedId || 'scruffy_terrier',
            text: `☀️ <strong>Day 2:</strong> Follow the arrow to run your <strong>Agility Ramp</strong>, then train at the Training Lawn!`,
            duration: 0,
            stepKey: 'd2_b3_run'
          });
        } else if (hasPendingRamp || timber >= 4) {
          this.hud.showNudge({
            portrait: 'golden_mentor',
            text: `☀️ <strong>Day 2:</strong> ${hasPendingRamp ? 'Press <strong>Build [B]</strong> in your yard to place your <strong>Agility Ramp</strong>!' : 'Follow the arrow <strong>East to Oak & Hammer</strong> to buy a <strong>Wooden Agility Ramp</strong> (60c + 4 🪵)!'}`,
            duration: 0,
            stepKey: hasPendingRamp ? 'build_agility_ramp' : 'd2_b2_buy'
          });
        } else {
          this.hud.showNudge({
            portrait: 'golden_mentor',
            text: `🪵 <strong>Day 2 Chores:</strong> Explore the valley & forage Fallen Timber (<strong>${timber}/4 🪵</strong>) to build an Agility Ramp!`,
            duration: 0,
            stepKey: 'd2_b1'
          });
        }
      } else if (this.state.day === 3) {
        this.state.day3Beat = 1;
        this.state.inviteAdoptersToday = false;
        // Day 3 starts with a cozy Morning Training session — NO adopter at the door yet!
        for (const d of this.state.sanctuaryDogs) {
          d.dailyFocus = Math.max(2, (d.trainedToday || 0) + 1);
          d.bathedSinceArrival = true;
          d.trust = Math.max(d.trust || 70, 75);
          d.hygiene = Math.max(d.hygiene || 70, 75);
          d.hunger = Math.max(d.hunger || 60, 75);
        }
        this._syncSanctuaryEntities();
        if (this.state.sanctuaryDogs.length > 0) {
          const pupName = this.state.sanctuaryDogs[0].name;
          this.hud.showNudge({
            portrait: this.state.sanctuaryDogs[0].breedId || 'scruffy_terrier',
            text: `🔔 <strong>Day 3 Morning!</strong> Follow the arrow to the <strong>Training Lawn</strong> to practice one more skill with <strong>${pupName}</strong> before adopters visit!`,
            duration: 0,
            stepKey: 'd3_b1_train'
          });
        } else {
          this.state.day3Beat = 3;
        }
      }
      this.spatialAudio.playChime([523.25, 659.25, 783.99], 0.07);
      SaveSystem.save(this.state);
    });
  }

  _step(dt) {
    this.worldBuilder.update(dt);
    this.buildingFactory.update(dt);

    if (!this.started) {
      // Gentle living diorama idle orbit on title screen
      const t = performance.now() * 0.00018;
      const home = LANDMARKS.sanctuaryCenter;
      this.cameraRig.setMiniGameOverride(
        new THREE.Vector3(home.x + Math.sin(t) * 18, 19, home.z + Math.cos(t) * 20),
        new THREE.Vector3(home.x - 1, 1.2, home.z)
      );
      this.cameraRig.update(dt, this.player.position, this.player.velocity);
      this.gameRenderer.updateShadowFocus(home, this.dayNight.sunDir);
      return;
    }

    const pausedClock =
      this.miniGameHost.isActive ||
      this.shopModal.isOpen ||
      this.builder.active ||
      this.onboardingTour.active;
    const frozenPlayer = pausedClock;

    // 1. Time & Dynamic Day/Night Lighting (Streamlined Day 1 gently holds at 15:30 until walkthrough finishes!)
    const timeRes = this.dayNight.update(
      dt,
      this.state.timeOfDay,
      pausedClock,
      this.player.position
    );
    const holdDemoClock =
      (this.state.day === 1 && this.state.day1Beat < 3) ||
      (this.state.day === 2 && (this.state.day2Beat || 1) < 5) ||
      (this.state.day === 3 && (this.state.day3Beat || 1) < 3 && this.state.sanctuaryDogs.length > 0);
    if (holdDemoClock) {
      // Hold Day 2 at 16:45 so Daycare Pickup (16:30) still arrives; hold Day 3 gently at 15:00 until showcase finishes!
      const capMins = this.state.day === 1 ? 15.5 * 60 : this.state.day === 2 ? 16.75 * 60 : 15.0 * 60;
      this.state.timeOfDay = Math.min(timeRes.timeOfDay, capMins);
    } else {
      this.state.timeOfDay = timeRes.timeOfDay;
    }
    if (timeRes.reachedCurfew && !this._curfewTriggered && !pausedClock && !holdDemoClock) {
      this._curfewTriggered = true;
      this.hud.toast('🌙 21:00 — Cozy evening curfew! Wrapping up the day...');
      this._endDayAndShowLedger();
    }

    // 2. Player & Camera
    this.player.update(dt, this.input, frozenPlayer, this.spatialAudio);
    if (!this.miniGameHost.isActive && !this.onboardingTour.active) {
      this.cameraRig.clearOverride();
    }
    this.cameraRig.update(dt, this.player.position, this.player.velocity);
    this.gameRenderer.updateShadowFocus(this.player.position, this.dayNight.sunDir);
    this.spatialAudio.updateListener(this.player.position);

    // 3. Check if leashed newly rescued dog crossed into Sanctuary Homestead!
    if (
      this.dogAI.leashedRescue &&
      this.fetchBall.isInsideSanctuary(this.player.position, this.state.yardExpanded)
    ) {
      const dogData = this.dogAI.clearLeashedRescue();
      if (dogData) {
        this.state.sanctuaryDogs.push(dogData);
        this.state.todayLedger.dogsRescued += 1;
        this.state.lastRescueDay = this.state.day;
        this._syncSanctuaryEntities();
        this.spatialAudio.playChime([523.25, 659.25, 783.99, 1046.5], 0.065);
        this.hud.toast(
          `🏡 Welcome home, ${dogData.name}! Give them a warm bath at the Wash Tub.`
        );
        if (this.state.day === 1 && this.state.day1Beat < 2) {
          this.state.day1Beat = 2;
          // Immediately hide "Lead Biscuit" prompt & give 2.4 peaceful seconds to watch Biscuit explore the yard!
          this.hud.completeStepAndHide(2400);
        } else {
          this.hud.completeStepAndHide(1200);
        }
        SaveSystem.save(this.state);
      }
    }

    // 4. Entities, Strays, Forage, Villagers, Fetch Ball
    this.forageSystem.update(dt);
    this.strayManager.update(
      dt,
      this.player.position,
      this.player.speed,
      this.player.crouching,
      this.miniGameHost.isActive,
      (msg, kind) => this.hud.toast(msg, kind)
    );

    const nearestStray = this.strayManager.getNearestStray(this.player.position);

    // Day 1 Visual Sneak Lesson -> Unified Bottom-Left Portrait Popup (NO blocking modal!)
    if (
      !pausedClock &&
      this.state.day === 1 &&
      this.state.day1Beat === 1 &&
      !this.state.day1SneakTaught &&
      nearestStray &&
      nearestStray.stray.nodeId === 'S1' &&
      nearestStray.dist < 15.5
    ) {
      this.state.day1SneakTaught = true;
      this.state.sneakUnlocked = true;
      this.input.setSneak(true);
      const sneakBtn = document.getElementById(
        this.input.touchMode ? 'touch-sneak' : 'btn-sneak-desktop'
      );
      if (sneakBtn) {
        sneakBtn.classList.add('coach-pulse');
        setTimeout(() => sneakBtn.classList.remove('coach-pulse'), 4500);
      }
      const dogName = nearestStray.stray.dogData.name;
      const howKey = this.input.touchMode ? '🤫 Sneak (or gentle stick tilt)' : 'Shift / C / 🤫 Sneak';
      this.hud.showNudge({
        portrait: nearestStray.stray.dogData.breedId || 'scruffy_terrier',
        text: `🤫 <strong>Shh!</strong> Strays startle if you run — <strong>Sneak is ON</strong> (${howKey}). Creep gently toward <strong>${dogName}</strong> & interact!`,
        duration: 0,
        stepKey: 'd1_b1_sneak'
      });
      SaveSystem.save(this.state);
    }

    const activeQuestTarget = this.villagerManager.getActiveQuestTarget(this.state);
    const nearestTreasureForage = this.forageSystem.getNearestTreasure(this.player.position, 18);

    this.dogAI.update(dt, {
      playerPos: this.player.position,
      gameState: this.state,
      nearestStray,
      activeQuestTarget,
      nearestTreasureForage,
      fetchBall: this.fetchBall,
      inMiniGame: this.miniGameHost.isActive || this.onboardingTour.active
    });

    const hadDropoff = !!this.villagerManager.rescueDropoffVisitor;
    const hadAdopters = this.villagerManager.adoptionVisitors.length > 0;
    this.villagerManager.update(
      dt,
      this.state,
      this.economy,
      this.strayManager,
      (msg, kind) => this.hud.toast(msg, kind),
      this.player.position
    );
    if (!hadDropoff && this.villagerManager.rescueDropoffVisitor) {
      this.cameraRig.playCameraBeat(this.villagerManager.rescueDropoffVisitor.pos, 2.0);
    } else if (!hadAdopters && this.villagerManager.adoptionVisitors.length > 0) {
      this.cameraRig.playCameraBeat(LANDMARKS.adoptionGate, 2.0);
    }

    this.worldSignifiers.update(
      dt,
      this.state,
      this.player.position,
      this.dogAI,
      this.strayManager,
      this.villagerManager,
      this.miniGameHost.isActive
    );

    // Bank-Shot Fetch aim preview & physics update
    this.feedbackFX.update(dt);
    if (this.fetchBall.aiming) {
      this.fetchBall.updateAimPreview(dt, this.player.position, this.player.yaw, this.state.yardExpanded);
    }
    this.fetchBall.update(dt, this.dogAI, (res) => {
      if (res.timedOut) {
        this.hud.toast('🎾 Ball rolled to a stop — toss again!', 'warn');
        return;
      }
      if (res.retriever && !res.retriever.isMentor) {
        const dog = res.retriever.dog;
        const mult = dog.personality === 'goofball' ? 1.5 : 1.0;
        const gain = Math.round(res.enrichment * mult);
        dog.enrichment = Math.min(100, (dog.enrichment || 50) + gain);
        if (res.packBond) {
          dog.trust = Math.min(100, dog.trust + 10);
        }
        if (dog.isDaycare) this._completeDaycareWish('play');
        else this._advanceDay1BondAndFinish();
        const trickTag =
          res.hitFence && res.hitRamp
            ? '3× Fence + Ramp Bank-Shot!'
            : res.hitRamp
              ? '2× Agility Ramp Bank-Shot!'
              : res.hitFence
                ? '2× Fence Bank-Shot!'
                : 'Nice Catch!';
        this.feedbackFX.spawnBurst(res.retriever.rig.rootGroup.position, 0xFFCF70, 10, 2.0);
        this.feedbackFX.spawnPopup(
          res.retriever.rig.rootGroup.position,
          `🎾 +${gain}% Fun${res.packBond ? ' +10% Trust' : ''}`,
          '#26562B'
        );
        this.hud.toast(
          `🎾 ${trickTag} ${dog.name} +${gain}% Fun${res.packBond ? ' & +10% Pack Trust with ' + this.state.mentorDog.name : ''}!`
        );
        SaveSystem.save(this.state);
      } else {
        this.feedbackFX.spawnBurst(this.dogAI.mentorPos, 0xC8F03E, 8, 1.6);
        this.hud.toast(`🎾 ${this.state.mentorDog.name} happily fetched the ball!`);
      }
    });

    // 5. Sanctuary Builder or Active Mini-Game
    if (this.builder.active) {
      this.builder.update(dt, this.input, this.cameraRig.camera, this.state);
    }
    if (this.miniGameHost.isActive) {
      this.miniGameHost.update(dt, this.input);
    }

    // 6. Contextual Prompt & HUD Refresh
    if (!pausedClock) {
      this.currentPrompt = this._findContextualInteraction();
      this.hud.setPrompt(this.currentPrompt, this.input.touchMode);
    } else {
      this.currentPrompt = null;
      this.hud.setPrompt(null, this.input.touchMode);
    }

    this.hud.update(
      this.state,
      this.player.position,
      this.player.yaw,
      this.strayManager,
      this.villagerManager,
      this.dogAI.leashedRescue,
      this.builder.active,
      this.shopModal.isOpen
    );

    this.input.clearFrame();
  }

  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));
    const frameDt = Math.min(0.1, (now - this._lastTime) / 1000);
    this._lastTime = now;
    this._accum += frameDt;

    const fixedStep = 1 / 60;
    while (this._accum >= fixedStep) {
      try {
        this._step(fixedStep);
      } catch (err) {
        console.error('Pawstead frame error:', err);
      }
      this._accum -= fixedStep;
    }

    this.gameRenderer.render(this.cameraRig.camera);
  }
}

const game = new PawsteadGame();
game.init().catch((err) => {
  console.error('Pawstead initialization failed:', err);
});
