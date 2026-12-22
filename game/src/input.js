// input.js — keyboard + mouse; exposes edge-detected actions for the game.
export class Input {
  constructor() {
    this.keys = new Set();
    this.itemPressed = false;   // edge flag, cleared by the game each frame
    this.pausePressed = false;
    this.mutePressed = false;
    this.restartPressed = false;
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(k);
      if (k === 'e' || k === 'enter') this.itemPressed = true;
      if (k === 'p' || k === 'escape') this.pausePressed = true;
      if (k === 'm') this.mutePressed = true;
      if (k === 'r') this.restartPressed = true;
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('mousedown', () => { this.itemPressed = true; });
    window.addEventListener('blur', () => this.keys.clear());
  }
  get throttle()   { return (this.keys.has('arrowup') || this.keys.has('w')) ? 1 : 0; }
  get brake()      { return (this.keys.has('arrowdown') || this.keys.has('s')) ? 1 : 0; }
  get steer() {
    let s = 0;
    if (this.keys.has('arrowleft') || this.keys.has('a')) s -= 1;
    if (this.keys.has('arrowright') || this.keys.has('d')) s += 1;
    return s;
  }
  get drifting()   { return this.keys.has(' ') || this.keys.has('shift'); }
  clearEdges() {
    this.itemPressed = false;
    this.pausePressed = false;
    this.mutePressed = false;
    this.restartPressed = false;
  }
}
