// Screens and HUD drawn in pixel style on the low-res buffer.
import { drawText, textWidth } from './font.js';

const GOLD = [[255, 244, 190], [255, 160, 60]];
const WHITE = [240, 236, 255];
const DIM = [190, 170, 230];
const OUT = [20, 8, 34];
const BTN = 15;

function panel(ctx, x, y, w, h) {
  x = Math.round(x); y = Math.round(y);
  ctx.fillStyle = 'rgba(14,6,30,0.82)'; ctx.fillRect(x + 1, y, w - 2, h); ctx.fillRect(x, y + 1, w, h - 2);
  ctx.fillStyle = 'rgb(120,70,180)'; ctx.fillRect(x + 2, y, w - 4, 1); ctx.fillRect(x + 2, y + h - 1, w - 4, 1); ctx.fillRect(x, y + 2, 1, h - 4); ctx.fillRect(x + w - 1, y + 2, 1, h - 4);
  ctx.fillRect(x + 1, y + 1, 1, 1); ctx.fillRect(x + w - 2, y + 1, 1, 1); ctx.fillRect(x + 1, y + h - 2, 1, 1); ctx.fillRect(x + w - 2, y + h - 2, 1, 1);
  ctx.fillStyle = 'rgb(200,140,255)'; ctx.fillRect(x + 3, y + 1, w - 6, 1);
}

function lanternIcon(ctx, x, y) {
  const P = (c, dx, dy, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(x + dx, y + dy, w, h); };
  P('rgb(70,60,100)', 1, 0, 3); P('rgb(70,60,100)', 0, 1, 5); P('rgb(255,190,90)', 1, 2, 3, 3); P('rgb(255,250,220)', 2, 3, 1, 1); P('rgb(70,60,100)', 0, 5, 5);
}

export class UI {
  buttons(view) {
    const top = 5 + (view.safeTop || 0), r = view.w - 5;
    return { pause: [r - BTN, top, BTN, BTN], sound: [r - BTN * 2 - 4, top, BTN, BTN] };
  }

  hit(x, y, mode, view) {
    const b = this.buttons(view);
    const inside = (r) => x >= r[0] - 3 && x < r[0] + r[2] + 3 && y >= r[1] - 3 && y < r[1] + r[3] + 3;
    if ((mode === 'play') && inside(b.pause)) return 'pause';
    if ((mode === 'play' || mode === 'title' || mode === 'paused') && inside(b.sound)) return 'sound';
    return null;
  }

  drawButtons(ctx, view, mode, muted) {
    const b = this.buttons(view);
    if (mode === 'play') {
      const [x, y] = b.pause; panel(ctx, x, y, BTN, BTN);
      ctx.fillStyle = 'rgb(240,230,255)'; ctx.fillRect(x + 5, y + 4, 2, 7); ctx.fillRect(x + 9, y + 4, 2, 7);
    }
    const [x, y] = b.sound; panel(ctx, x, y, BTN, BTN);
    ctx.fillStyle = 'rgb(240,230,255)';
    ctx.fillRect(x + 3, y + 6, 2, 3); ctx.fillRect(x + 5, y + 5, 1, 5); ctx.fillRect(x + 6, y + 4, 1, 7);
    if (muted) { ctx.fillStyle = 'rgb(255,110,150)'; for (let i = 0; i < 5; i++) { ctx.fillRect(x + 8 + i, y + 5 + i, 1, 1); ctx.fillRect(x + 12 - i, y + 5 + i, 1, 1); } }
    else { ctx.fillRect(x + 9, y + 6, 1, 3); ctx.fillRect(x + 11, y + 5, 1, 5); }
  }

  draw(ctx, mode, view, t, s) {
    const cx = Math.floor(view.w / 2), top = view.safeTop || 0, bot = view.h - (view.safeBot || 0);
    if (mode === 'title') {
      const ty = Math.floor(view.h * 0.2) + top;
      drawText(ctx, 'ФОНАРЩИК', cx, ty, { scale: 3, color: GOLD, outline: OUT, align: 'center' });
      drawText(ctx, 'ЗАЖИГАЙ ФОНАРИ И УБЕГАЙ ОТ ТЬМЫ', cx, ty + 30, { color: DIM, outline: OUT, align: 'center' });
      if (Math.sin(t * 4) > -0.3) drawText(ctx, 'КОСНИСЬ, ЧТОБЫ НАЧАТЬ', cx, Math.floor(bot - view.h * 0.2), { color: WHITE, outline: OUT, align: 'center' });
      if (s.best > 0) drawText(ctx, 'РЕКОРД: ' + s.best, cx, Math.floor(bot - view.h * 0.2) + 14, { color: [[255, 230, 160], [255, 170, 80]], outline: OUT, align: 'center' });
      this.drawButtons(ctx, view, mode, s.muted);
      return;
    }
    const g = s.game;
    // HUD
    const hy = 6 + top;
    panel(ctx, 5, hy - 1, 60, 27);
    lanternIcon(ctx, 10, hy + 3);
    drawText(ctx, String(g.score), 18, hy + 3, { color: GOLD, align: 'left' });
    drawText(ctx, '↑ ' + g.height + ' М', 10, hy + 14, { color: DIM, align: 'left' });
    this.drawButtons(ctx, view, mode, s.muted);
    // danger arrow when the darkness is close
    const gap = (g.darkY - g.player.y) / 8;
    if (mode === 'play' && gap < 8 && Math.sin(t * 10) > 0) drawText(ctx, 'ТЬМА БЛИЗКО!', cx, bot - 26, { color: [[255, 140, 220], [200, 80, 255]], outline: OUT, align: 'center' });

    if (mode === 'paused') {
      ctx.fillStyle = 'rgba(8,3,20,0.55)'; ctx.fillRect(0, 0, view.w, view.h);
      drawText(ctx, 'ПАУЗА', cx, Math.floor(view.h * 0.4), { scale: 3, color: GOLD, outline: OUT, align: 'center' });
      drawText(ctx, 'КОСНИСЬ, ЧТОБЫ ПРОДОЛЖИТЬ', cx, Math.floor(view.h * 0.4) + 32, { color: WHITE, outline: OUT, align: 'center' });
    }
    if (mode === 'over') {
      const a = Math.min(1, s.overTime / 0.6);
      ctx.fillStyle = `rgba(8,3,20,${0.5 * a})`; ctx.fillRect(0, 0, view.w, view.h);
      if (s.overTime < 0.3) return;
      const pw = 190, ph = 118, px = cx - pw / 2, py = Math.floor(view.h * 0.3);
      panel(ctx, px, py, pw, ph);
      drawText(ctx, 'ТЬМА ПОГЛОТИЛА', cx, py + 10, { color: [[230, 170, 255], [160, 90, 230]], align: 'center' });
      drawText(ctx, 'ОГОНЁК', cx, py + 20, { color: [[230, 170, 255], [160, 90, 230]], align: 'center' });
      drawText(ctx, String(g.score), cx, py + 36, { scale: 3, color: GOLD, outline: OUT, align: 'center' });
      const isNew = g.score >= g.best && g.score > 0;
      if (isNew && Math.sin(t * 8) > -0.2) drawText(ctx, 'НОВЫЙ РЕКОРД!', cx, py + 64, { color: [[180, 255, 140], [80, 220, 120]], align: 'center' });
      else if (!isNew) drawText(ctx, 'РЕКОРД: ' + g.best, cx, py + 64, { color: DIM, align: 'center' });
      drawText(ctx, 'ВЫСОТА ' + g.maxHeight + ' М', cx, py + 76, { color: DIM, align: 'center' });
      if (s.overTime > 0.8) {
        const bw = textWidth('ЕЩЁ РАЗ', 2) + 16;
        panel(ctx, cx - bw / 2, py + 90, bw, 22);
        drawText(ctx, 'ЕЩЁ РАЗ', cx, py + 94, { scale: 2, color: WHITE, align: 'center' });
      }
    }
  }
}
