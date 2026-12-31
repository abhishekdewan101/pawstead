import * as THREE from 'three';

/**
 * Unified input handler supporting:
 * - Desktop Keyboard (WASD/Arrows, Shift crouch, E interact, Q mentor cue, Space, 1-3, B, F, M, P, Tab, Esc)
 * - Mouse / Trackpad pointer position & raycasting (zero right-click required, canvas-only hover!)
 * - Mobile / Touch Virtual Analog Joystick & responsive touch buttons (multi-touch safe!)
 */
export class InputManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.justPressed = new Set();

    this.pointerNDC = new THREE.Vector2(0, 0);
    this.pointerClient = { x: window.innerWidth * 0.5, y: window.innerHeight * 0.5 };
    this.pointerOverCanvas = false;
    this.pointerDown = false;
    this.canvasPointerId = null;
    this.raycaster = new THREE.Raycaster();

    // Virtual joystick vector [-1..1]
    this.joyX = 0;
    this.joyZ = 0;
    this.joyActive = false;
    this.joyPointerId = null;
    this.joyCenter = { x: 0, y: 0 };

    // Fetch charge hold flag (for keyboard F OR touch Fetch button hold!)
    this.fetchHeld = false;

    // Toggleable sneak state (for touch or click convenience)
    this.sneakToggled = false;
    this.touchMode = false;

    this._actionCallbacks = new Map();

    this._bindKeyboard();
    this._bindPointer();
    this._bindTouchControls();
    this._detectTouchDevice();
  }

  onAction(actionName, fn) {
    this._actionCallbacks.set(actionName, fn);
  }

  _emit(actionName, payload) {
    const fn = this._actionCallbacks.get(actionName);
    if (fn) fn(payload);
  }

  _detectTouchDevice() {
    const isCoarse =
      window.matchMedia?.('(pointer: coarse)')?.matches ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0;
    if (isCoarse) {
      this.enableTouchMode(true);
    }
    this._checkOrientation();
    window.addEventListener('resize', () => this._checkOrientation());
    window.addEventListener('orientationchange', () => this._checkOrientation());
  }

  enableTouchMode(enabled) {
    this.touchMode = enabled;
    document.body.classList.toggle('touch-mode', enabled);
    const tc = document.getElementById('touch-controls');
    if (tc) tc.classList.toggle('hidden', !enabled);
  }

  _checkOrientation() {
    const banner = document.getElementById('rotate-banner');
    if (!banner || banner.dataset.dismissed === '1') return;
    const isPortraitMobile =
      this.touchMode && window.innerHeight > window.innerWidth * 1.05 && window.innerWidth < 760;
    banner.classList.toggle('hidden', !isPortraitMobile);
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
        return;
      }

      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)) {
        e.preventDefault();
      }
      if (!this.keys.has(code)) {
        this.justPressed.add(code);
        this._handleKeyTrigger(code);
      }
      this.keys.add(code);
      if (code === 'KeyF') this.fetchHeld = true;
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'KeyF') {
        this.fetchHeld = false;
        this._emit('fetchRelease');
      }
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.pointerDown = false;
      this.canvasPointerId = null;
      this.fetchHeld = false;
      this.joyX = 0;
      this.joyZ = 0;
    });
  }

  _handleKeyTrigger(code) {
    if (code === 'KeyE') this._emit('interact');
    else if (code === 'KeyQ') this._emit('mentorCue');
    else if (code === 'KeyF') this._emit('fetchStart');
    else if (code === 'KeyB') this._emit('build');
    else if (code === 'KeyM') this._emit('mute');
    else if (code === 'KeyP') this._emit('roster');
    else if (code === 'KeyH') this._emit('help');
    else if (code === 'Tab') this._emit('map');
    else if (code === 'Escape') this._emit('escape');
    else if (code === 'KeyC') this.toggleSneak();
    else if (code === 'Space') this._emit('space');
    else if (code === 'Digit1') this._emit('digit', 1);
    else if (code === 'Digit2') this._emit('digit', 2);
    else if (code === 'Digit3') this._emit('digit', 3);
  }

  _bindPointer() {
    const updateNDC = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.pointerClient.x = e.clientX;
      this.pointerClient.y = e.clientY;
      this.pointerNDC.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      this.pointerNDC.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    };

    // Only update canvas NDC when pointer is actually over the canvas (or actively dragging canvas)
    // and NOT from the virtual joystick finger!
    window.addEventListener(
      'pointermove',
      (e) => {
        if (this.joyActive && e.pointerId === this.joyPointerId) return;
        const onCanvas = e.target === this.canvas;
        this.pointerOverCanvas = onCanvas;
        if (onCanvas || (this.pointerDown && e.pointerId === this.canvasPointerId)) {
          updateNDC(e);
          if (this.pointerDown && e.pointerId === this.canvasPointerId) {
            this._emit('canvasPointerMove', e);
          }
        }
      },
      { passive: true }
    );

    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' && !this.touchMode) {
        this.enableTouchMode(true);
      }
      updateNDC(e);
      this.pointerOverCanvas = true;
      this.pointerDown = true;
      this.canvasPointerId = e.pointerId;
      this._emit('canvasPointerDown', e);
    });

    window.addEventListener('pointerup', (e) => {
      if (this.pointerDown && e.pointerId === this.canvasPointerId) {
        this.pointerDown = false;
        this.canvasPointerId = null;
        this._emit('canvasPointerUp', e);
      }
    });

    window.addEventListener('pointercancel', (e) => {
      if (this.pointerDown && e.pointerId === this.canvasPointerId) {
        this.pointerDown = false;
        this.canvasPointerId = null;
        this._emit('canvasPointerUp', e);
      }
    });
  }

  _bindTouchControls() {
    const dismiss = document.getElementById('dismiss-rotate');
    if (dismiss) {
      dismiss.addEventListener('click', () => {
        const banner = document.getElementById('rotate-banner');
        if (banner) {
          banner.dataset.dismissed = '1';
          banner.classList.add('hidden');
        }
      });
    }

    const zone = document.getElementById('joystick-zone');
    const base = document.getElementById('joystick-base');
    const knob = document.getElementById('joystick-knob');
    if (zone && knob) {
      const getMaxRadius = () => {
        if (base && base.offsetWidth > 0 && knob.offsetWidth > 0) {
          return Math.max(22, (base.offsetWidth - knob.offsetWidth) * 0.52);
        }
        return 32;
      };

      const updateStick = (clientX, clientY) => {
        const maxRadius = getMaxRadius();
        const dx = clientX - this.joyCenter.x;
        const dy = clientY - this.joyCenter.y;
        const dist = Math.hypot(dx, dy);
        const clamped = Math.min(dist, maxRadius);
        const angle = Math.atan2(dy, dx);
        const nx = dist > 5 ? (Math.cos(angle) * clamped) / maxRadius : 0;
        const ny = dist > 5 ? (Math.sin(angle) * clamped) / maxRadius : 0;
        this.joyX = nx;
        this.joyZ = ny;
        knob.style.transform = `translate(${nx * maxRadius}px, ${ny * maxRadius}px)`;
      };

      zone.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!this.touchMode && e.pointerType === 'touch') {
          this.enableTouchMode(true);
        }
        zone.setPointerCapture(e.pointerId);
        const rect = zone.getBoundingClientRect();
        this.joyCenter.x = rect.left + rect.width * 0.5;
        this.joyCenter.y = rect.top + rect.height * 0.5;
        this.joyPointerId = e.pointerId;
        this.joyActive = true;
        updateStick(e.clientX, e.clientY);
      });

      zone.addEventListener('pointermove', (e) => {
        if (!this.joyActive || e.pointerId !== this.joyPointerId) return;
        e.preventDefault();
        updateStick(e.clientX, e.clientY);
      });

      const resetStick = (e) => {
        if (e.pointerId !== this.joyPointerId) return;
        this.joyActive = false;
        this.joyPointerId = null;
        this.joyX = 0;
        this.joyZ = 0;
        knob.style.transform = 'translate(0px, 0px)';
      };
      zone.addEventListener('pointerup', resetStick);
      zone.addEventListener('pointercancel', resetStick);
    }

    const bindTap = (id, fn) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        fn();
      });
    };

    const bindFetchHold = (id) => {
      const el = document.getElementById(id);
      if (!el) return;
      let fetchPointerId = null;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        fetchPointerId = e.pointerId;
        this.fetchHeld = true;
        this._emit('fetchStart');
      });
      const release = (e) => {
        if (!this.fetchHeld || (fetchPointerId !== null && e.pointerId !== fetchPointerId)) return;
        e.stopPropagation();
        fetchPointerId = null;
        this.fetchHeld = false;
        this._emit('fetchRelease');
      };
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      window.addEventListener('pointerup', release);
      window.addEventListener('pointercancel', release);
    };

    bindTap('touch-interact', () => this._emit('interact'));
    bindTap('interact-prompt', () => this._emit('interact'));
    bindTap('touch-sneak', () => this.toggleSneak());
    bindTap('btn-sneak-desktop', () => this.toggleSneak());
    bindFetchHold('touch-fetch');
    bindFetchHold('btn-fetch-desktop');
    bindTap('touch-build', () => this._emit('build'));
    bindTap('btn-build-desktop', () => this._emit('build'));
  }

  toggleSneak() {
    this.sneakToggled = !this.sneakToggled;
    document.getElementById('touch-sneak')?.classList.toggle('active', this.sneakToggled);
    document.getElementById('btn-sneak-desktop')?.classList.toggle('active', this.sneakToggled);
  }

  setSneak(val) {
    this.sneakToggled = !!val;
    document.getElementById('touch-sneak')?.classList.toggle('active', this.sneakToggled);
    document.getElementById('btn-sneak-desktop')?.classList.toggle('active', this.sneakToggled);
  }

  isCrouching() {
    const shiftHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const joyMag = Math.hypot(this.joyX, this.joyZ);
    const gentleStick = this.joyActive && joyMag > 0.08 && joyMag < 0.55;
    return shiftHeld || this.sneakToggled || gentleStick;
  }

  getMovementVector() {
    let x = 0;
    let z = 0;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) z -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) z += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;

    if (Math.abs(this.joyX) > 0.06 || Math.abs(this.joyZ) > 0.06) {
      x += this.joyX;
      z += this.joyZ;
    }

    const len = Math.hypot(x, z);
    if (len > 1) {
      x /= len;
      z /= len;
    }
    return { x, z, mag: Math.min(1, len) };
  }

  raycastPlaneY(camera, y = 0) {
    this.raycaster.setFromCamera(this.pointerNDC, camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y);
    const hit = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(plane, hit) ? hit : null;
  }

  clearFrame() {
    this.justPressed.clear();
  }
}
