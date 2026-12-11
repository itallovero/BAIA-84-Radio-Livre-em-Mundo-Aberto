// ============================================================
// BAÍA 84 — input.js
// Teclado + mouse (pointer lock) com mapeamento de ações
// ============================================================

export class Input {
  constructor(domElement, settings) {
    this.dom = domElement;
    this.settings = settings;
    this.keys = new Set();
    this.pressed = new Set();      // teclas pressionadas NESTE frame
    this.released = new Set();
    this.mouse = { dx: 0, dy: 0, wheel: 0, locked: false };
    this.enabled = true;

    window.addEventListener('keydown', e => {
      if (e.repeat) return;
      const c = e.code;
      this.keys.add(c);
      this.pressed.add(c);
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(c)) e.preventDefault();
    });
    window.addEventListener('keyup', e => {
      this.keys.delete(e.code);
      this.released.add(e.code);
    });

    document.addEventListener('mousemove', e => {
      if (this.mouse.locked) { this.mouse.dx += e.movementX; this.mouse.dy += e.movementY; }
    });
    document.addEventListener('wheel', e => { this.mouse.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      this.mouse.locked = document.pointerLockElement === this.dom;
      if (!this.mouse.locked && this.onUnlock) this.onUnlock();
    });
    document.addEventListener('pointerlockerror', () => { /* fallback silencioso */ });
  }

  requestLock() { if (!this.mouse.locked) this.dom.requestPointerLock?.(); }
  releaseLock() { if (this.mouse.locked) document.exitPointerLock?.(); }

  down(action) {
    switch (action) {
      case 'fwd': return this.keys.has('KeyW') || this.keys.has('ArrowUp');
      case 'back': return this.keys.has('KeyS') || this.keys.has('ArrowDown');
      case 'left': return this.keys.has('KeyA');
      case 'right': return this.keys.has('KeyD');
      case 'sprint': return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      case 'jump': return this.keys.has('Space');
      case 'handbrake': return this.keys.has('Space');
      default: return this.keys.has(action);
    }
  }

  // Ações de toque único (edge-triggered)
  hit(action) {
    switch (action) {
      case 'enter': return this.pressed.has('KeyE');
      case 'punch': return this.pressed.has('KeyF');
      case 'horn': return this.pressed.has('KeyH');
      case 'radio': return this.pressed.has('KeyM');
      case 'flip': return this.pressed.has('KeyR');
      case 'map': return this.pressed.has('Tab');
      case 'pause': return this.pressed.has('Escape') || this.pressed.has('KeyP');
      case 'perf': return this.pressed.has('F3');
      default: return this.pressed.has(action);
    }
  }

  endFrame() {
    this.pressed.clear();
    this.released.clear();
    this.mouse.dx = 0; this.mouse.dy = 0; this.mouse.wheel = 0;
  }
}
