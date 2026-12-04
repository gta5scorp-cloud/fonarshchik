// Floating virtual joystick: the stick appears where the thumb lands. Coordinates are buffer pixels.
export const STICK_R = 24;   // px the knob can travel from the base
const DEAD = 0.12;           // fraction of STICK_R ignored around the centre

export class Joystick {
  constructor() { this.id = null; this.base = null; this.knob = null; this.vec = { x: 0, y: 0 }; this.last = { x: 1, y: 0 }; }
  get active() { return this.id !== null; }
  down(x, y, id) { this.id = id; this.base = { x, y }; this.knob = { x, y }; this.vec = { x: 0, y: 0 }; }
  move(x, y, id) {
    if (id !== this.id) return;
    let dx = x - this.base.x, dy = y - this.base.y;
    const d = Math.hypot(dx, dy);
    if (d > STICK_R) { dx *= STICK_R / d; dy *= STICK_R / d; }
    this.knob = { x: this.base.x + dx, y: this.base.y + dy };
    const m = Math.min(1, d / STICK_R);
    if (m < DEAD) { this.vec = { x: 0, y: 0 }; return; }
    this.vec = { x: dx / STICK_R, y: dy / STICK_R };
    this.last = { x: dx / Math.hypot(dx, dy), y: dy / Math.hypot(dx, dy) };
  }
  up(id) {
    if (id !== this.id) return;
    this.id = null; this.base = null; this.knob = null; this.vec = { x: 0, y: 0 };
  }
}
