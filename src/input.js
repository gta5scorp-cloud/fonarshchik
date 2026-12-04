// One-finger input: drag = steer, quick tap = dash. Coordinates are buffer pixels.
export const TAP_TIME = 0.2;   // s
export const TAP_MOVE = 6;     // px of total travel

export class TouchInput {
  constructor() { this.p = null; this.start = null; this.travel = 0; }
  get holding() { return this.p !== null; }
  get point() { return this.p ? { x: this.p.x, y: this.p.y } : null; }
  down(x, y, t) { this.p = { x, y }; this.start = { x, y, t }; this.travel = 0; }
  move(x, y, t) {
    if (!this.p) return;
    this.travel = Math.max(this.travel, Math.hypot(x - this.start.x, y - this.start.y));
    this.p = { x, y };
  }
  up(x, y, t) {
    if (!this.p) return null;
    this.move(x, y, t);
    const tap = t - this.start.t < TAP_TIME && this.travel < TAP_MOVE;
    this.p = null; this.start = null;
    return tap ? { tap: { x, y } } : null;
  }
}
