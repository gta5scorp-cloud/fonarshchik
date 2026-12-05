// The ending: the flame touches the dead lens and the Lighthouse burns again; the view falls back to
// the square under the lit tower while the story closes, then «КОНЕЦ» and what the journey took.
// A tap after the captions goes back to the town (the game goes on: lanterns, residents, secrets).
import { drawText } from './font.js';

export const HOME = 5.2, CARD = 30;
const CAPTIONS = [
  [0.6, 4.6, 'ТЕНЬ РАССЕЯЛАСЬ.', 'ОСТАЛАСЬ ТОЛЬКО ГРУСТЬ...'],
  [6.4, 11.4, 'МАЯК ЗАГОРЕЛСЯ СНОВА.', 'ЕГО СВЕТ ДОСТАЛ ДО СЕРДЦА ГОРЫ.'],
  [12.0, 17.0, 'КРИСТАЛЛ РАСТАЯЛ.', 'ВЕРА ПРОСНУЛАСЬ И ПОШЛА ДОМОЙ.'],
  [17.6, 22.6, 'ИГНАТ ЖДАЛ ЕЁ У ПОРОГА.', 'ГОРЕ НЕ ПРОШЛО. НО ЕГО ГРЕЕТ СВЕТ.'],
  [23.2, 28.6, 'ПОКА НАС ПОМНЯТ -', 'СВЕТ ЖИВ.'],
];
const ease = (x) => x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x);
const clock = (s) => { const m = Math.floor(s / 60), h = Math.floor(m / 60); return (h ? h + ':' + String(m % 60).padStart(2, '0') : m) + ':' + String(Math.floor(s % 60)).padStart(2, '0'); };

export class Ending {
  constructor(stats) { this.t = 0; this.stats = stats; this.home = false; }
  get canLeave() { return this.t > CARD + 1.5; }
  skip() { if (this.t < CARD) this.t = Math.max(this.t, HOME + 0.1, Math.min(CARD, this.t + 6)); }

  progress() {
    const t = this.t, on = ease((t - 1.2) / 2.5);
    return { rings: 4, lens: t < HOME ? on : 1, storm: 0, instant: t < 0.1,
      awake: { hub: t < HOME ? 0.6 : 1, catacombs: true, roofs: true, clock: true, crystal: true } };
  }
  // the camera looks up at the tower from the square, then comes slowly down to the people
  lift() { return this.t < HOME ? 0 : 40 * (1 - ease((this.t - 20) / 8)); }
  update(dt) { this.t += dt; }

  draw(ctx, view, t) {
    const T = this.t, cx = Math.floor(view.w / 2);
    // white-out as the lens catches; a fade through warm light to the square
    const wo = T < HOME ? ease((T - 3.6) / 1.6) : 1 - ease((T - HOME) / 1.4);
    if (wo > 0) { ctx.fillStyle = `rgba(255,244,214,${wo})`; ctx.fillRect(0, 0, view.w, view.h); }
    for (const [a, b, l1, l2] of CAPTIONS) {
      if (T < a || T > b) continue;
      const al = Math.min(1, (T - a) / 0.6, (b - T) / 0.6);
      const y = Math.floor(view.h * 0.72);
      const col = al > 0.6 ? [255, 244, 220] : al > 0.3 ? [170, 140, 150] : [90, 70, 100];
      drawText(ctx, l1, cx, y, { color: col, outline: [10, 4, 22], align: 'center' });
      drawText(ctx, l2, cx, y + 12, { color: col, outline: [10, 4, 22], align: 'center' });
    }
    if (T > CARD - 1) {
      const k = ease((T - CARD + 1) / 1.5);
      ctx.fillStyle = `rgba(8,3,20,${0.72 * k})`; ctx.fillRect(0, 0, view.w, view.h);
      if (k > 0.5) {
        const S = this.stats, y0 = Math.floor(view.h * 0.26);
        drawText(ctx, 'КОНЕЦ', cx, y0, { color: [255, 220, 140], outline: [40, 16, 10], align: 'center', scale: 2 });
        const rows = [
          ['ВРЕМЯ В ПУТИ', clock(S.time)],
          ['ФОНАРЕЙ ЗАЖЖЕНО', S.lit + ' ИЗ ' + S.lanterns],
          ['ЖИТЕЛЕЙ РАЗБУЖЕНО', S.woke + ' ИЗ ' + S.residents],
          ['ОСКОЛКОВ ПЛАМЕНИ', String(S.shards)],
          ['ПОГАСАЛ', S.deaths + ' РАЗ'],
        ];
        rows.forEach(([a, b], i) => {
          const y = y0 + 30 + i * 13;
          drawText(ctx, a, cx - 4, y, { color: [180, 160, 200], align: 'right' });
          drawText(ctx, b, cx + 4, y, { color: [255, 240, 210], align: 'left' });
        });
        if (this.canLeave && Math.sin(t * 3) > 0) drawText(ctx, 'КОСНИСЬ: ГОРОД ЖДЁТ', cx, view.h - 18 - (view.safeBot || 0), { color: [170, 150, 200], align: 'center' });
      }
    } else if (T > HOME && Math.sin(t * 3) > 0) drawText(ctx, 'КОСНИСЬ, ЧТОБЫ УСКОРИТЬ', cx, view.h - 18 - (view.safeBot || 0), { color: [110, 90, 140], align: 'center' });
  }
}
