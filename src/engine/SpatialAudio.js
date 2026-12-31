/**
 * Procedural Web Audio Synthesizer & Screen-Space Spatializer.
 * Zero external audio assets — all sounds generated live via Web Audio API.
 * Listener orientation is locked to camera screen-space axes (Critique C1 fix)
 * so left-on-screen whimpers always play in the left ear.
 */
export class SpatialAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.muted = false;
    this._noiseBuffer = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.78;
    this.masterGain.connect(this.ctx.destination);

    // Pre-generate 1.2s white noise buffer for rustles, scrub, water, footsteps
    const len = Math.floor(this.ctx.sampleRate * 1.2);
    this._noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this._noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  }

  setMuted(muted) {
    this.muted = !!muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.78, this.ctx.currentTime, 0.03);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  /**
   * Syncs AudioListener position to player while locking forward/up axes to screen space.
   */
  updateListener(playerPos) {
    if (!this.ctx || !playerPos) return;
    const l = this.ctx.listener;
    if (l.positionX) {
      l.positionX.value = playerPos.x;
      l.positionY.value = playerPos.y + 2.0;
      l.positionZ.value = playerPos.z;
      l.forwardX.value = 0;
      l.forwardY.value = -0.5;
      l.forwardZ.value = -0.866;
      l.upX.value = 0;
      l.upY.value = 0.866;
      l.upZ.value = -0.5;
    } else if (l.setPosition) {
      l.setPosition(playerPos.x, playerPos.y + 2.0, playerPos.z);
      l.setOrientation(0, -0.5, -0.866, 0, 0.866, -0.5);
    }
  }

  _ready() {
    return this.ctx && this.masterGain && !this.muted && this.ctx.state === 'running';
  }

  /**
   * Warm, gentle spatialized stray whimper + subtle foliage rustle.
   */
  playSpatialWhimper(worldPos, pitchOffset = 1.0) {
    if (!this._ready()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const panner = ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 5;
    panner.maxDistance = 34;
    panner.rolloffFactor = 1.35;
    if (panner.positionX) {
      panner.positionX.value = worldPos.x;
      panner.positionY.value = worldPos.y + 0.8;
      panner.positionZ.value = worldPos.z;
    } else {
      panner.setPosition(worldPos.x, worldPos.y + 0.8, worldPos.z);
    }

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1150, now);
    filter.Q.value = 1.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.08);
    gain.gain.setValueAtTime(0.21, now + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);

    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(550 * pitchOffset, now);
    osc1.frequency.linearRampToValueAtTime(645 * pitchOffset, now + 0.16);
    osc1.frequency.exponentialRampToValueAtTime(425 * pitchOffset, now + 0.45);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(556 * pitchOffset, now);
    osc2.frequency.linearRampToValueAtTime(651 * pitchOffset, now + 0.16);
    osc2.frequency.exponentialRampToValueAtTime(430 * pitchOffset, now + 0.45);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(panner);
    panner.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.5);
    osc2.stop(now + 0.5);

    // Subtle bush rustle alongside whimper
    if (this._noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this._noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(900, now);
      bp.frequency.linearRampToValueAtTime(1600, now + 0.24);
      bp.Q.value = 1.6;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.08, now + 0.05);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      noise.connect(bp);
      bp.connect(ng);
      ng.connect(panner);
      noise.start(now);
      noise.stop(now + 0.3);
    }
  }

  playBark(happy = true) {
    if (!this._ready()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    const base = happy ? 320 : 220;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.45, now + 0.045);
    osc.frequency.exponentialRampToValueAtTime(base * 0.72, now + 0.14);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(950, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playClicker() {
    if (!this._ready()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    for (const [freq, delay] of [
      [1850, 0],
      [3250, 0.018]
    ]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + delay);
      g.gain.setValueAtTime(0.001, now + delay);
      g.gain.linearRampToValueAtTime(0.26, now + delay + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.036);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + delay);
      osc.stop(now + delay + 0.04);
    }
  }

  playChime(notes = [523.25, 659.25, 783.99, 1046.5], step = 0.075) {
    if (!this._ready()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    notes.forEach((freq, i) => {
      const t = now + i * step;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  playSoftError() {
    if (!this._ready()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(290, now);
    osc.frequency.exponentialRampToValueAtTime(195, now + 0.18);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.23);
  }

  playScrub(intensity = 0.5) {
    if (!this._ready() || !this._noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1100 + intensity * 800, now);
    bp.Q.value = 2.0;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.09, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random() * 0.4, 0.12);
  }

  playSplash() {
    if (!this._ready() || !this._noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1800, now);
    lp.frequency.exponentialRampToValueAtTime(420, now + 0.35);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    src.start(now, 0, 0.4);
  }

  playPop(pitch = 620) {
    if (!this._ready()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch * 0.7, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.4, now + 0.07);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playFootstep(crouching = false) {
    if (!this._ready() || !this._noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(crouching ? 420 : 650, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0005, now);
    g.gain.linearRampToValueAtTime(crouching ? 0.025 : 0.048, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random() * 0.5, 0.07);
  }

  playBounce() {
    if (!this._ready()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.09);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.17, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  /**
   * Expressive Dog Voice: Soft pleading hungry whine (gentle ascending-descending puppy cry).
   */
  playHungryWhine() {
    if (!this._ready()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.linearRampToValueAtTime(720, now + 0.18);
    osc.frequency.exponentialRampToValueAtTime(410, now + 0.44);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1250, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.48);
  }

  /**
   * Expressive Dog Voice: Bright playful double-yip inviting fetch or tug!
   */
  playPlayfulYip() {
    if (!this._ready()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    for (const delay of [0, 0.15]) {
      const t = now + delay;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(420, t);
      osc.frequency.exponentialRampToValueAtTime(690, t + 0.05);
      osc.frequency.exponentialRampToValueAtTime(360, t + 0.11);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1400, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.13);
    }
  }

  /**
   * Expressive Dog Voice: Gentle low ruff/sigh when muddy or sleepy!
   */
  playMuddySigh() {
    if (!this._ready() || !this._noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(480, now);
    bp.frequency.exponentialRampToValueAtTime(240, now + 0.34);
    bp.Q.value = 1.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.13, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now, 0, 0.38);
  }

  /**
   * Cozy brass dinner bell ring for the Gravity Feeder!
   */
  playDinnerBell() {
    this.playChime([880, 1174.66, 880, 1174.66], 0.11);
  }
}
