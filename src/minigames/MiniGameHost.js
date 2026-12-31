/**
 * MiniGameHost — Pauses world clock, hides free-roam HUD controls cleanly,
 * dollies camera smoothly, and routes input into the active tactile mini-game.
 */
export class MiniGameHost {
  constructor(overlayEl, cameraRig, spatialAudio) {
    this.overlayEl = overlayEl;
    this.cameraRig = cameraRig;
    this.spatialAudio = spatialAudio;
    this.activeGame = null;
    this._onFinishCallback = null;
  }

  get isActive() {
    return this.activeGame !== null;
  }

  start(miniGameInstance, onFinish) {
    if (this.activeGame) {
      this.stop(true);
    }
    this.activeGame = miniGameInstance;
    this._onFinishCallback = onFinish;

    this.overlayEl.innerHTML = '';
    this.overlayEl.classList.remove('hidden');
    document.getElementById('hud')?.classList.add('hidden');

    try {
      this.activeGame.mount(this.overlayEl, (result) => {
        this._finish(result);
      });
    } catch (err) {
      console.error('MiniGame mount error:', err);
      this.stop(true);
    }
  }

  _finish(result) {
    const cb = this._onFinishCallback;
    this.stop(false);
    if (cb) cb(result);
  }

  stop(cancelled = true) {
    if (!this.activeGame) return;
    try {
      this.activeGame.unmount();
    } catch (err) {
      console.error('MiniGame unmount error:', err);
    }
    this.activeGame = null;
    this._onFinishCallback = null;
    this.overlayEl.innerHTML = '';
    this.overlayEl.classList.add('hidden');
    this.cameraRig.clearOverride();
    document.getElementById('hud')?.classList.remove('hidden');
    if (cancelled) {
      this.spatialAudio?.playSoftError();
    }
  }

  update(dt, input) {
    if (this.activeGame && this.activeGame.update) {
      this.activeGame.update(dt, input);
    }
  }

  handleAction(actionName, payload) {
    if (!this.activeGame) return false;
    if (actionName === 'escape') {
      if (this.activeGame.onCancel) {
        this.activeGame.onCancel();
      } else {
        this.stop(true);
      }
      return true;
    }
    if (this.activeGame.handleAction) {
      return !!this.activeGame.handleAction(actionName, payload);
    }
    return false;
  }
}
