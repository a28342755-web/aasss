// Keyboard, mouse and gamepad state in one place.
export class Input {
  constructor(el) {
    this.keys = new Set();
    this.pressed = new Set(); // keys that went down this frame
    this.mouse = { dx: 0, dy: 0, wheel: 0, down: false, locked: false };
    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
      if (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'Tab') e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    el.addEventListener('mousedown', (e) => { if (e.button === 0) this.mouse.down = true; });
    addEventListener('mouseup', () => { this.mouse.down = false; });
    addEventListener('mousemove', (e) => {
      if (this.mouse.down || this.mouse.locked) { this.mouse.dx += e.movementX; this.mouse.dy += e.movementY; }
    });
    el.addEventListener('wheel', (e) => { this.mouse.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
    document.addEventListener('pointerlockchange', () => { this.mouse.locked = document.pointerLockElement === el; });
    this.el = el;
  }

  key(...codes) { return codes.some((c) => this.keys.has(c)); }
  hit(code) { return this.pressed.has(code); }

  // -1..1 axes from keys or the first gamepad
  axis(neg, pos, padAxis) {
    let v = (this.key(...pos) ? 1 : 0) - (this.key(...neg) ? 1 : 0);
    const gp = navigator.getGamepads?.()[0];
    if (gp && padAxis !== undefined) { const a = gp.axes[padAxis] || 0; if (Math.abs(a) > 0.15) v = a; }
    return v;
  }

  gamepadTrigger(i) { const gp = navigator.getGamepads?.()[0]; return gp ? gp.buttons[i]?.value || 0 : 0; }

  endFrame() { this.pressed.clear(); this.mouse.dx = this.mouse.dy = this.mouse.wheel = 0; }
}
