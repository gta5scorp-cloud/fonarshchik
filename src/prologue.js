// The opening: the Lighthouse burning over a living city, the Darkness putting it out, the last
// spark falling into the square. ~20 s, a tap skips it. Drives the sky panorama's progress and the
// camera; draws the captions and the falling spark on the HUD buffer.
import { drawText } from './font.js';

export const LAND = 19.2, END = 20.4;
const CAPTIONS = [
  [0.8, 6.2, 'НАД ГОРОДОМ ГОРЕЛ МАЯК.', 'ЕГО СВЕТ ХРАНИЛ ПАМЯТЬ ГОРОДА.'],
  [7.0, 12.6, 'НО ОДНАЖДЫ СМОТРИТЕЛЬ', 'ПОГАСИЛ ЕГО. И ПРИШЛА ТЬМА.'],
  [13.4, 18.6, 'ПОСЛЕДНЯЯ ИСКРА МАЯКА', 'УПАЛА В ГОРОД...'],
];
const ease = (x) => x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x);

export class Prologue {
  constructor() { this.t = 0; this.trail = []; this.landed = false; }
  get done() { return this.t >= END; }
  skip() { if (this.t < LAND) this.t = LAND; }

  // panorama state for this moment
  progress() {
    const t = this.t;
    const dying = ease((t - 7.5) / 3.5);           // 7.5..11: the light fails
    const flick = t > 7.5 && t < 11 ? (Math.sin(t * 37) > 0.3 - dying ? 1 : 0.2) : 1;
    const lens = (1 - dying) * flick;
    return {
      rings: t < 10 ? 4 : 0, lens, storm: ease((t - 6.8) / 4), instant: t < 0.1,
      awake: { hub: t < 9 ? 1 : 0, catacombs: t < 9, roofs: t < 9, clock: t < 9 },
    };
  }

  // how far the camera looks up above the flame (world px)
  lift() { return 30 * (1 - ease((this.t - 13.6) / 5)); }

  // the camera stays over the square: the Lighthouse is in plain view from there
  pan() { return 1; }

  update(dt) { this.t += dt; }

  // the spark: from the lens (screen coords) down to the flame's screen position
  draw(ctx, view, lens, target, t) {
    const T = this.t, cx = Math.floor(view.w / 2);
    // darkness swallowing the town during the fall of the light
    const dim = ease((T - 9) / 2.5) * (1 - ease((T - 17.5) / 2)) * 0.55;
    if (dim > 0) { ctx.fillStyle = `rgba(6,2,16,${dim})`; ctx.fillRect(0, 0, view.w, view.h); }
    if (T > 11.2 && T < LAND && lens) {
      const k = ease((T - 11.2) / (LAND - 11.2));
      const x0 = lens.x, y0 = lens.y, x1 = target.x, y1 = target.y;
      const mx = x0 - 70, my = y0 - 60; // up and out, then down in an arc
      const bx = (1 - k) * (1 - k) * x0 + 2 * (1 - k) * k * mx + k * k * x1;
      const by = (1 - k) * (1 - k) * y0 + 2 * (1 - k) * k * my + k * k * y1;
      this.trail.push([bx, by]); if (this.trail.length > 26) this.trail.shift();
      this.trail.forEach(([x, y], i) => {
        const a = i / this.trail.length;
        ctx.fillStyle = `rgba(255,${180 + a * 60 | 0},${100 + a * 80 | 0},${a * 0.8})`;
        ctx.fillRect(Math.round(x), Math.round(y), a > 0.7 ? 2 : 1, a > 0.7 ? 2 : 1);
      });
      const f = Math.sin(t * 20) > 0 ? 1 : 0;
      ctx.fillStyle = 'rgba(255,220,140,0.35)'; ctx.fillRect(Math.round(bx) - 3, Math.round(by) - 3, 7, 7);
      ctx.fillStyle = 'rgb(255,250,220)'; ctx.fillRect(Math.round(bx) - 1, Math.round(by) - 1, 3 + f, 3);
    }
    for (const [a, b, l1, l2] of CAPTIONS) {
      if (T < a || T > b) continue;
      const al = Math.min(1, (T - a) / 0.6, (b - T) / 0.6);
      const y = Math.floor(view.h * 0.74);
      const col = al > 0.6 ? [245, 236, 220] : al > 0.3 ? [150, 130, 160] : [80, 70, 100];
      drawText(ctx, l1, cx, y, { color: col, outline: [10, 4, 22], align: 'center' });
      drawText(ctx, l2, cx, y + 12, { color: col, outline: [10, 4, 22], align: 'center' });
    }
    if (T < LAND && Math.sin(t * 3) > 0) drawText(ctx, 'КОСНИСЬ, ЧТОБЫ ПРОПУСТИТЬ', cx, view.h - 18 - (view.safeBot || 0), { color: [110, 90, 140], align: 'center' });
  }
}
