// Screens and HUD drawn in pixel style on the low-res buffer: title, HUD, map, dialogue, shop, pause.
import { drawText, textWidth } from './font.js';
import { ZONE_NAMES } from './map.js';
import { TIPS, shopOf } from './dialogue.js';
import { MERCHANTS, gateList, TRIALS, hintShown, questLog, HINT_AFTER, HINT_SHOW } from './quest.js';
import { pipSprite, drawLamplighter, drawResident, drawLiraEcho } from './actors-art.js';
import { drawFirefly } from './sprites.js';
import { TROPHIES } from './trophies.js';
import { comboMult, COMBO_T } from './fight.js';
import { MiniMap } from './minimap.js';
import { MEMORIES, RESIDENTS, ECHOES, goal } from './story.js';
import { drawVignette, VW, VH } from './vignette.js';
import { ROWS } from './settings.js';
const RES_BY_NAME = Object.fromEntries(RESIDENTS.map(r => [r.name, r]));
// the speaker's little portrait in the corner of the dialogue box
function portrait(ctx, who, x, y, t) {
  panel(ctx, x, y, 24, 26, true);
  ctx.save(); ctx.beginPath(); ctx.rect(x + 1, y + 1, 22, 24); ctx.clip();
  ctx.fillStyle = 'rgb(30,14,44)'; ctx.fillRect(x + 1, y + 1, 22, 24);
  const R = RES_BY_NAME[who];
  const M = Object.values(MERCHANTS).find(m => m.who === who);
  if (who === 'ФОНАРЩИК ОРИН' || who === 'СМОТРИТЕЛЬ ЭЛИАС') drawLamplighter(ctx, { x: 0, y: 0 }, { x: -2 - (x + 6), y: -18 - (y + 5) }, t, true);
  else if (who === 'ЭХО ЛИРЫ') drawLiraEcho(ctx, x + 12, y + 24, t);
  else if (R || M) { const P = R || M; ctx.save(); ctx.translate(x + 12, y + 24); ctx.scale(2, 2); drawResident(ctx, P, 0, 0, t, false); ctx.restore(); }
  else { ctx.save(); ctx.translate(x + 12, y + 13); ctx.scale(2, 2); drawFirefly(ctx, 0, 0, t); ctx.restore(); }
  ctx.restore();
}

const GOLD = [[255, 244, 190], [255, 160, 60]];
const WHITE = [240, 236, 255];
const DIM = [190, 170, 230];
const OUT = [20, 8, 34];
const RED = [[255, 170, 170], [230, 70, 90]];
const BTN = 15;
const SPEAKER = { intro: 'ФОНАРЩИК ОРИН', lamplighterRoofs: 'ФОНАРЩИК ОРИН', lamplighterPink: 'ФОНАРЩИК ОРИН', dashGot: 'ГОЛОС ФОНАРЯ', pinkGot: 'ГОЛОС ФОНАРЯ', ghostGot: 'ГОЛОС ФОНАРЯ', lamplighterGhost: 'ФОНАРЩИК ОРИН', clockIntro: 'ГОЛОС ФОНАРЯ', bubbleGot: 'ГОЛОС ФОНАРЯ', crystalIntro: 'ГОЛОС ФОНАРЯ', lighthouseIntro: 'ГОЛОС ФОНАРЯ', lakeHint: 'ГОЛОС ФОНАРЯ', veraFound: 'ГОЛОС ФОНАРЯ', lamplighterBubble: 'ФОНАРЩИК ОРИН', lamplighterEnd: 'ФОНАРЩИК ОРИН', lamplighterTrial: 'ФОНАРЩИК ОРИН', letterTwist: 'ФОНАРЩИК ОРИН', altarHint: 'ГОЛОС ФОНАРЯ', trialPass: 'ГОЛОС ФОНАРЯ' };

function panel(ctx, x, y, w, h, hot = false) {
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  ctx.fillStyle = 'rgba(14,6,30,0.86)'; ctx.fillRect(x + 1, y, w - 2, h); ctx.fillRect(x, y + 1, w, h - 2);
  ctx.fillStyle = hot ? 'rgb(220,150,70)' : 'rgb(120,70,180)';
  ctx.fillRect(x + 2, y, w - 4, 1); ctx.fillRect(x + 2, y + h - 1, w - 4, 1); ctx.fillRect(x, y + 2, 1, h - 4); ctx.fillRect(x + w - 1, y + 2, 1, h - 4);
  ctx.fillRect(x + 1, y + 1, 1, 1); ctx.fillRect(x + w - 2, y + 1, 1, 1); ctx.fillRect(x + 1, y + h - 2, 1, 1); ctx.fillRect(x + w - 2, y + h - 2, 1, 1);
  ctx.fillStyle = hot ? 'rgb(255,220,140)' : 'rgb(200,140,255)'; ctx.fillRect(x + 3, y + 1, w - 6, 1);
}

function sparkIcon(ctx, x, y, t) {
  const f = Math.floor(t * 6) % 2;
  ctx.fillStyle = 'rgb(255,150,60)'; ctx.fillRect(x + 1, y, 3, 5); ctx.fillRect(x, y + 1, 5, 3);
  ctx.fillStyle = 'rgb(255,230,140)'; ctx.fillRect(x + 1, y + 1, 3, 3);
  ctx.fillStyle = 'rgb(255,255,235)'; ctx.fillRect(x + 2, y + 2, 1, 1);
  if (f) { ctx.fillStyle = 'rgb(255,250,200)'; ctx.fillRect(x + 2, y, 1, 1); }
}

// a text button: returns its rect
function button(ctx, label, cx, y, scale = 1, hot = false) {
  const w = textWidth(label, scale) + 16, h = 7 * scale + 10;
  panel(ctx, cx - w / 2, y, w, h, hot);
  drawText(ctx, label, cx, y + 5, { scale, color: hot ? GOLD : WHITE, align: 'center' });
  return [Math.round(cx - w / 2), y, w, h];
}

function wrapIcon(ctx, x, y, kind) {
  ctx.fillStyle = 'rgb(240,230,255)';
  if (kind === 'pause') { ctx.fillRect(x + 5, y + 4, 2, 7); ctx.fillRect(x + 9, y + 4, 2, 7); }
  if (kind === 'map') { // folded parchment
    ctx.fillStyle = 'rgb(230,200,140)'; ctx.fillRect(x + 3, y + 4, 9, 7);
    ctx.fillStyle = 'rgb(170,130,80)'; ctx.fillRect(x + 6, y + 4, 1, 7); ctx.fillRect(x + 9, y + 4, 1, 7);
    ctx.fillStyle = 'rgb(230,70,90)'; ctx.fillRect(x + 7, y + 6, 2, 2);
  }
}

// pixel-art discs and rings, cached per size/colour
const discCache = new Map();
function disc(r, fill, edge, ring = false) {
  const k = [r, fill, edge, ring].join();
  let c = discCache.get(k);
  if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = r * 2 + 1;
  const g = c.getContext('2d');
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    const d = Math.hypot(x, y);
    if (d > r + 0.3) continue;
    const isEdge = d > r - 1.2;
    if (ring && !isEdge && d < r - 2.4) continue;
    g.fillStyle = isEdge ? edge : (ring ? fill : (y < -r * 0.3 && d < r * 0.6 ? edge : fill));
    g.fillRect(x + r, y + r, 1, 1);
  }
  discCache.set(k, c);
  return c;
}
const put = (ctx, img, x, y) => ctx.drawImage(img, Math.round(x - (img.width - 1) / 2), Math.round(y - (img.height - 1) / 2));

export class UI {
  constructor() { this.rects = {}; }

  // the action buttons sit in the lower right (or lower left for the left hand), normal or large
  dashButton(view) {
    const bot = view.h - (view.safeBot || 0), S = this.settings || {}, big = S.big ? 1.25 : 1;
    const m = Math.round(34 * big);
    return { x: S.left ? m : view.w - m, y: bot - Math.round(40 * big), r: Math.round(17 * big) };
  }
  flashButton(view) { const d = this.dashButton(view), S = this.settings || {}, big = S.big ? 1.25 : 1; return { x: d.x + (S.left ? 4 : -4), y: d.y - Math.round(44 * big), r: Math.round(14 * big) }; }
  onFlash(x, y, view) { const b = this.flashButton(view); return Math.hypot(x - b.x, y - b.y) < b.r + 10; }
  // generous hit area: the whole lower-right corner around the button
  onDash(x, y, view) {
    const b = this.dashButton(view);
    return Math.hypot(x - b.x, y - b.y) < b.r + 16;
  }

  controls(ctx, view, t, s, g) {
    const j = s.joy, bot = view.h - (view.safeBot || 0);
    if (j && j.active) {
      put(ctx, disc(24, 'rgba(30,14,54,0.35)', 'rgba(200,150,255,0.55)', true), j.base.x, j.base.y);
      put(ctx, disc(9, 'rgba(255,190,100,0.75)', 'rgba(255,240,200,0.9)'), j.knob.x, j.knob.y);
    } else if (!g.visited.has('cat-shaft')) {
      // a faint resting stick shows new players where the thumb goes
      const hx = this.settings && this.settings.left ? view.w - 44 : 44;
      put(ctx, disc(24, 'rgba(30,14,54,0.2)', 'rgba(200,150,255,0.3)', true), hx, bot - 52);
      put(ctx, disc(9, 'rgba(255,190,100,0.3)', 'rgba(255,240,200,0.4)'), hx, bot - 52);
    }
    if (g.player.abilities.has('flash')) { // the sun button
      const b = this.flashButton(view), ready = !(g.flashCd > 0), nova = ready && g.heat >= 1;
      if (nova) { // a Сверхновая waits: a burning halo round the sun
        const rr = b.r + 3 + Math.round(Math.sin(t * 8) * 1.5);
        for (let a = 0; a < 32; a++) { ctx.fillStyle = a % 2 ? 'rgba(255,250,220,0.9)' : 'rgba(255,170,60,0.8)'; ctx.fillRect(Math.round(b.x + Math.cos(a / 32 * 6.283 + t * 2) * rr), Math.round(b.y + Math.sin(a / 32 * 6.283 + t * 2) * rr), 1, 1); }
      }
      put(ctx, disc(b.r, nova ? 'rgba(140,70,20,0.7)' : ready ? 'rgba(90,60,20,0.6)' : 'rgba(30,14,44,0.5)', ready ? 'rgba(255,240,150,0.95)' : 'rgba(120,90,140,0.7)'), b.x, b.y);
      ctx.fillStyle = ready ? 'rgb(255,230,120)' : 'rgb(140,120,160)';
      ctx.fillRect(b.x - 2, b.y - 2, 5, 5);
      for (let a = 0; a < 8; a++) { const r = 5 + (ready && Math.floor(t * 4) % 2 ? 1 : 0); ctx.fillRect(Math.round(b.x + Math.cos(a * 0.785) * r), Math.round(b.y + Math.sin(a * 0.785) * r), 1, 1); }
      if (!ready) { const k = g.flashCd / 4; ctx.fillStyle = 'rgba(10,4,20,0.55)'; ctx.fillRect(b.x - 10, Math.round(b.y - 10 + 20 * (1 - k)), 20, Math.round(20 * k)); }
    }
    if (g.player.abilities.has('dash')) {
      const b = this.dashButton(view), p = g.player;
      const ready = p.dashCd <= 0, pressed = t - s.dashPressT < 0.12;
      put(ctx, disc(b.r, ready ? 'rgba(60,24,90,0.6)' : 'rgba(30,14,44,0.5)', ready ? 'rgba(255,200,110,0.9)' : 'rgba(120,90,140,0.7)'), b.x, b.y + (pressed ? 1 : 0));
      if (!ready) { // cooldown sweep
        const k = p.dashCd / 0.45; ctx.fillStyle = 'rgba(10,4,20,0.55)';
        ctx.fillRect(b.x - 12, Math.round(b.y - 12 + 24 * (1 - k)), 24, Math.round(24 * k));
      }
      // a double chevron: the dash icon
      ctx.fillStyle = ready ? 'rgb(255,240,200)' : 'rgb(150,130,170)';
      const cx = b.x - 5, cy = b.y + (pressed ? 1 : 0);
      for (const o of [0, 6]) for (let i = 0; i < 4; i++) { ctx.fillRect(cx + o + i, cy - 4 + i, 2, 1); ctx.fillRect(cx + o + i, cy + 4 - i, 2, 1); }
    }
  }

  buttons(view) {
    const top = 5 + (view.safeTop || 0), r = view.w - 5;
    return { pause: [r - BTN, top, BTN, BTN], map: [r - BTN * 2 - 4, top, BTN, BTN], sound: [r - BTN, top, BTN, BTN] };
  }

  // returns an action name for a tap at buffer coords, or null
  hit(x, y, mode, view, s = {}) {
    const inside = (r) => r && x >= r[0] - 3 && x < r[0] + r[2] + 3 && y >= r[1] - 3 && y < r[1] + r[3] + 3;
    const b = this.buttons(view), R = this.rects;
    if (mode === 'play') {
      if (inside(b.pause)) return 'pause';
      if (inside(b.map)) return 'map';
      if (inside(R.travel)) return 'travel';
      if (inside(R.ctx)) return this.ctxAct;
      return null;
    }
    if (mode === 'gates') {
      for (const k of Object.keys(R)) if (k.startsWith('gt-') && inside(R[k])) return k;
      return inside(R.leave) ? 'close' : null;
    }
    if (mode === 'travel') {
      for (const k of Object.keys(R)) if (k.startsWith('go-') && inside(R[k])) return k;
      return inside(R.leave) ? 'close' : null;
    }
    if (mode === 'title') {
      if (inside(b.sound)) return 'sound';
      if (s.confirm) return inside(R.yes) ? (s.confirm === 'plus' ? 'plus-confirmed' : 'new-confirmed') : inside(R.no) ? 'confirm-cancel' : null;
      if (inside(R.settings)) return 'settings';
      if (inside(R.ngp)) return 'new-plus';
      if (inside(R.cont)) return 'continue';
      if (inside(R.newg)) return 'new';
      return null;
    }
    if (mode === 'paused') {
      if (inside(b.sound)) return 'sound';
      if (inside(R.menu)) return 'menu';
      if (inside(R.journal)) return 'journal';
      if (inside(R.trophies)) return 'trophies';
      if (inside(R.settings)) return 'settings';
      return 'resume';
    }
    if (mode === 'memory') return 'mem-next';
    if (mode === 'trophies') return inside(R.back) ? 'paused' : null;
    if (mode === 'settings') {
      for (const k of Object.keys(R)) if (k.startsWith('set-') && inside(R[k])) return k;
      return inside(R.back) ? 'settings-back' : null;
    }
    if (mode === 'journal') {
      for (let i = 0; i < MEMORIES.length; i++) if (inside(R['mem-' + i])) return 'mem-' + i;
      return inside(R.back) ? 'resume' : null;
    }
    if (mode === 'map') {
      for (const k of ['zoom-in', 'zoom-out', 'legend', 'close']) if (inside(R[k])) return k;
      return null;
    }
    if (mode === 'dialogue') return 'advance';
    if (mode === 'shop') {
      for (const k of Object.keys(R)) if (k.startsWith('buy-') && inside(R[k])) return k;
      return inside(R.leave) ? 'close' : null;
    }
    return null;
  }

  draw(ctx, mode, view, t, s) {
    const cx = Math.floor(view.w / 2), top = view.safeTop || 0, bot = view.h - (view.safeBot || 0);
    this.rects = {};
    if (mode === 'settings') return this.settingsScreen(ctx, view, t, s, cx, top, bot);
    if (mode === 'title') return this.title(ctx, view, t, s, cx, top, bot);
    if (mode === 'prologue' || mode === 'ending') return;
    const g = s.game; s.mode = mode;
    this.hud(ctx, view, t, s, g, top, bot, cx);
    if (mode === 'play') this.controls(ctx, view, t, s, g);
    if (mode === 'play') {
      // one button for what stands beside the flame: a trial stone, a Star Gate, a stall, the lantern path
      const c = g.atAltar ? ['ИСПЫТАНИЕ', 'trial'] : g.atPortal ? ['ВРАТА', 'gates'] : g.atMerchant ? ['ЛАВКА', 'stall'] : null;
      if (c) { this.ctxAct = c[1]; this.rects.ctx = button(ctx, c[0], cx, bot - 46, 1, true); }
      else if (g.canTravel()) this.rects.travel = button(ctx, 'ПУТЬ', cx, bot - 46, 1, true);
      this.trialHud(ctx, view, t, g, top, cx);
      if (s.settings && s.settings.hints && hintShown(g) && !g.trial) this.hintLine(ctx, view, t, g, top, cx, Math.min((g.idle - HINT_AFTER) / 0.6, (HINT_AFTER + HINT_SHOW - g.idle) / 0.6));
    }
    if (mode === 'gates') this.gates(ctx, view, t, g, cx);
    if (mode === 'travel') this.travel(ctx, view, t, g, cx);
    if (mode === 'paused') {
      ctx.fillStyle = 'rgba(8,3,20,0.6)'; ctx.fillRect(0, 0, view.w, view.h);
      const y = Math.floor(view.h * 0.32);
      drawText(ctx, 'ПАУЗА', cx, y, { scale: 3, color: GOLD, outline: OUT, align: 'center' });
      drawText(ctx, 'КОСНИСЬ, ЧТОБЫ ПРОДОЛЖИТЬ', cx, y + 32, { color: WHITE, outline: OUT, align: 'center' });
      const gl = goal(g);
      drawText(ctx, 'ЦЕЛЬ', cx, y + 54, { color: GOLD, outline: OUT, align: 'center' });
      gl.forEach((l, i) => drawText(ctx, l, cx, y + 66 + i * 10, { color: DIM, outline: OUT, align: 'center' }));
      this.rects.journal = button(ctx, 'ДНЕВНИК', cx - 44, y + 96, 1, true);
      this.rects.trophies = button(ctx, 'ТРОФЕИ ' + (s.trophies ? s.trophies.got.size : 0) + '/' + TROPHIES.length, cx + 40, y + 96, 1, true);
      this.rects.settings = button(ctx, 'НАСТРОЙКИ', cx, y + 124);
      this.rects.menu = button(ctx, 'В МЕНЮ', cx, y + 152);
      this.progressTable(ctx, view, g, cx, y + 176, bot);
      this.soundButton(ctx, view, s.muted);
    }
    if (mode === 'map') this.map(ctx, view, t, g, top, bot, cx);
    if (mode === 'dialogue') this.dialogue(ctx, view, t, g.dialogue, bot, cx);
    if (mode === 'shop') this.shop(ctx, view, t, s, g, cx);
    if (mode === 'memory') this.memory(ctx, view, t, s.memory, top, bot, cx);
    if (mode === 'journal') this.journal(ctx, view, t, g, top, bot, cx);
    if (mode === 'trophies') this.trophyScreen(ctx, view, t, s, top, bot, cx);
    // a trophy just earned slides in at the top
    const tq = s.trophyToast;
    if (tq && tq.t < 3.2) {
      const k = Math.min(1, tq.t / 0.25, (3.2 - tq.t) / 0.3), w = Math.max(textWidth(tq.T.name), textWidth(tq.T.desc)) + 34, y = top + 26 - Math.round((1 - k) * 30);
      panel(ctx, cx - w / 2, y, w, 26, true);
      this.cup(ctx, Math.round(cx - w / 2) + 6, y + 6, true, t);
      drawText(ctx, tq.T.name, Math.round(cx - w / 2) + 24, y + 5, { color: GOLD, align: 'left' });
      drawText(ctx, tq.T.desc, Math.round(cx - w / 2) + 24, y + 15, { color: DIM, align: 'left' });
    }
  }

  // a little golden cup
  cup(ctx, x, y, got, t) {
    const a = got ? ['rgb(255,220,110)', 'rgb(200,130,40)', 'rgb(255,250,210)'] : ['rgb(70,56,90)', 'rgb(50,40,66)', 'rgb(90,76,110)'];
    ctx.fillStyle = a[0]; ctx.fillRect(x + 2, y, 9, 5); ctx.fillRect(x + 3, y + 5, 7, 2); ctx.fillRect(x + 5, y + 7, 3, 3); ctx.fillRect(x + 3, y + 10, 7, 2);
    ctx.fillStyle = a[1]; ctx.fillRect(x, y + 1, 2, 3); ctx.fillRect(x + 11, y + 1, 2, 3); ctx.fillRect(x + 8, y + 1, 2, 5);
    ctx.fillStyle = a[2]; ctx.fillRect(x + 3, y + 1, 1, 3); if (got && Math.floor(t * 3) % 4 === 0) ctx.fillRect(x + 6, y + 1, 1, 1);
  }

  trophyScreen(ctx, view, t, s, top, bot, cx) {
    ctx.fillStyle = 'rgba(8,4,20,0.95)'; ctx.fillRect(0, 0, view.w, view.h);
    const got = s.trophies ? s.trophies.got : new Set();
    let y = top + 12;
    drawText(ctx, 'ТРОФЕИ', cx, y, { scale: 2, color: GOLD, outline: OUT, align: 'center' }); y += 18;
    drawText(ctx, got.size + ' ИЗ ' + TROPHIES.length, cx, y, { color: DIM, align: 'center' }); y += 14;
    const rowH = Math.max(15, Math.min(19, Math.floor((bot - 40 - y) / TROPHIES.length))), w = Math.min(view.w - 12, 250), x = cx - w / 2;
    for (const T of TROPHIES) {
      const ok = got.has(T.id);
      this.cup(ctx, x + 2, y + 1, ok, t);
      drawText(ctx, ok ? T.name : '? ? ?', x + 20, y, { color: ok ? [255, 230, 150] : [110, 95, 140], align: 'left' });
      drawText(ctx, T.desc, x + 20, y + 7 + (rowH > 16 ? 1 : 0), { color: ok ? DIM : [80, 70, 104], align: 'left', scale: 1 });
      y += rowH;
    }
    this.rects.back = button(ctx, 'НАЗАД', cx, bot - 28);
  }

  // how far the journey has gone: a total, then a line per district the flame has reached
  progressTable(ctx, view, g, cx, y, bot) {
    const c = g.completion(), order = ['hub', 'catacombs', 'roofs', 'clock', 'crystal', 'lighthouse'];
    const rows = order.filter(z => c.zones[z] && c.zones[z].seen > 0);
    if (y + 22 + rows.length * 10 > bot - 4) return;
    drawText(ctx, 'ПРОЙДЕНО ' + c.pct + '%', cx, y, { color: GOLD, outline: OUT, align: 'center' });
    const w = Math.min(view.w - 16, 240), x0 = cx - w / 2;
    ctx.fillStyle = 'rgba(8,3,20,0.55)'; ctx.fillRect(x0 - 6, y + 8, w + 12, 18 + rows.length * 10);
    drawText(ctx, 'КОМНАТЫ', x0 + w - 52, y + 12, { color: [110, 95, 140], align: 'right' });
    drawText(ctx, 'ФОНАРИ', x0 + w, y + 12, { color: [110, 95, 140], align: 'right' });
    rows.forEach((z, i) => {
      const Z = c.zones[z], yy = y + 23 + i * 10, full = Z.seen === Z.rooms && Z.lit === Z.lanterns && Z.got === Z.items;
      const col = full ? [255, 220, 140] : DIM;
      drawText(ctx, ZONE_NAMES[z], x0, yy, { color: col, outline: OUT, align: 'left' });
      drawText(ctx, Z.seen + '/' + Z.rooms, x0 + w - 52, yy, { color: col, outline: OUT, align: 'right' });
      if (Z.lanterns) drawText(ctx, Z.lit + '/' + Z.lanterns, x0 + w, yy, { color: col, outline: OUT, align: 'right' });
    });
  }

  // settings: one row per option; ranges get - and + and a bar of pips, toggles flip on a tap
  settingsScreen(ctx, view, t, s, cx, top, bot) {
    const S = s.settings;
    ctx.fillStyle = 'rgba(8,3,20,0.82)'; ctx.fillRect(0, 0, view.w, view.h);
    const rowH = 24, h = ROWS.length * rowH, y0 = Math.max(top + 44, Math.floor((view.h - h) / 2) - 6);
    drawText(ctx, 'НАСТРОЙКИ', cx, y0 - 30, { scale: 2, color: GOLD, outline: OUT, align: 'center' });
    const W = Math.min(view.w - 16, 260), x0 = cx - W / 2;
    ROWS.forEach((r, i) => {
      const y = y0 + i * rowH;
      panel(ctx, x0, y, W, rowH - 4);
      drawText(ctx, r.label, x0 + 8, y + 6, { color: WHITE, align: 'left' });
      const rx = x0 + W - 8;
      if (r.max != null) {
        const v = S[r.key], pw = r.max > 5 ? 4 : 8, bw = r.max * (pw + 1);
        this.rects['set-' + r.key + '-inc'] = button(ctx, '+', rx - 8, y + 1, 1, v < r.max);
        const bx = rx - 22 - bw;
        for (let k = 0; k < r.max; k++) { ctx.fillStyle = k < v ? 'rgb(255,200,100)' : 'rgb(60,34,80)'; ctx.fillRect(bx + k * (pw + 1), y + 7, pw, 6); }
        this.rects['set-' + r.key + '-dec'] = button(ctx, '-', bx - 14, y + 1, 1, v > 0);
      } else {
        const label = S[r.key] ? r.on : r.off;
        this.rects['set-' + r.key] = button(ctx, label, rx - textWidth(label) / 2 - 8, y + 1, 1, !!S[r.key]);
      }
    });
    this.rects.back = button(ctx, 'НАЗАД', cx, y0 + h + 10, 1, true);
    drawText(ctx, 'НАСТРОЙКИ НЕ СБРАСЫВАЮТСЯ НОВОЙ ИГРОЙ', cx, Math.min(bot - 14, y0 + h + 42), { color: DIM, outline: OUT, align: 'center' });
  }

  soundButton(ctx, view, muted) {
    const [x, y] = this.buttons(view).sound; panel(ctx, x, y, BTN, BTN);
    ctx.fillStyle = 'rgb(240,230,255)';
    ctx.fillRect(x + 3, y + 6, 2, 3); ctx.fillRect(x + 5, y + 5, 1, 5); ctx.fillRect(x + 6, y + 4, 1, 7);
    if (muted) { ctx.fillStyle = 'rgb(255,110,150)'; for (let i = 0; i < 5; i++) { ctx.fillRect(x + 8 + i, y + 5 + i, 1, 1); ctx.fillRect(x + 12 - i, y + 5 + i, 1, 1); } }
    else { ctx.fillRect(x + 9, y + 6, 1, 3); ctx.fillRect(x + 11, y + 5, 1, 5); }
  }

  title(ctx, view, t, s, cx, top, bot) {
    const ty = Math.floor(view.h * 0.16) + top;
    drawText(ctx, 'ФОНАРЩИК', cx, ty, { scale: 3, color: GOLD, outline: OUT, align: 'center' });
    drawText(ctx, 'УГАСШИЙ ГОРОД', cx, ty + 28, { scale: 2, color: [[230, 190, 255], [150, 100, 230]], outline: OUT, align: 'center' });
    this.soundButton(ctx, view, s.muted);
    let y = Math.floor(bot - view.h * 0.3);
    if (s.confirm) {
      const w = 200; panel(ctx, cx - w / 2, y - 12, w, 64);
      drawText(ctx, s.confirm === 'plus' ? 'МИР НАЧНЁТСЯ ЗАНОВО' : 'ТОЧНО? ПРОГРЕСС ПРОПАДЁТ', cx, y - 2, { color: s.confirm === 'plus' ? GOLD : RED, align: 'center' });
      this.rects.yes = button(ctx, 'ДА', cx - 40, y + 18);
      this.rects.no = button(ctx, 'НЕТ', cx + 40, y + 18, 1, true);
      return;
    }
    if (s.canContinue) { this.rects.cont = button(ctx, 'ПРОДОЛЖИТЬ', cx, y, 2, true); y += 34; }
    this.rects.newg = button(ctx, 'НОВАЯ ИГРА', cx, y, s.canContinue ? 1 : 2, !s.canContinue);
    this.rects.settings = button(ctx, 'НАСТРОЙКИ', cx, y + (s.canContinue ? 26 : 34));
    if (s.canPlus) this.rects.ngp = button(ctx, 'НОВАЯ ИГРА+', cx, y + 52, 1, true);
    if (Math.sin(t * 3) > -0.5) drawText(ctx, 'ДЖОЙСТИК - ГДЕ УДОБНО ПАЛЬЦУ', cx, bot - 22, { color: DIM, outline: OUT, align: 'center' });
  }

  hud(ctx, view, t, s, g, top, bot, cx) {
    const p = g.player, hy = 6 + top;
    for (let i = 0; i < p.maxHp; i++) {
      const full = i < p.hp, hurt = p.inv > 0 && i === p.hp && Math.sin(t * 30) > 0;
      ctx.drawImage(pipSprite(full || hurt, full && Math.floor(t * 6 + i) % 3 === 0), 6 + i * 9, hy);
    }
    // heat: a thin bar of fire under the flames; full, it flickers white-hot
    const HW = Math.max(34, p.maxHp * 9 - 2), hk = Math.min(1, g.heat || 0), full = hk >= 1;
    ctx.fillStyle = 'rgb(30,12,36)'; ctx.fillRect(6, hy + 11, HW + 2, 4);
    if (hk > 0) {
      const f = Math.round(HW * hk), hotT = full && Math.floor(t * 10) % 2;
      ctx.fillStyle = full ? (hotT ? 'rgb(255,250,220)' : 'rgb(255,210,120)') : 'rgb(230,110,40)'; ctx.fillRect(7, hy + 12, f, 2);
      ctx.fillStyle = full ? 'rgb(255,255,255)' : 'rgb(255,190,90)'; ctx.fillRect(7, hy + 12, f, 1);
    }
    if (g.shards % 4) { // partial shard progress, as small gems
      for (let i = 0; i < 4; i++) { ctx.fillStyle = i < g.shards % 4 ? 'rgb(255,140,60)' : 'rgb(60,34,70)'; ctx.fillRect(HW + 12 + i * 4, hy + 12, 3, 2); }
    }
    // the spark counter counts up (or down) to the real number, and swells as it changes
    const dt = Math.min(0.1, Math.max(0, t - (this._lt ?? t))); this._lt = t;
    if (this._sp == null || Math.abs(this._sp - p.sparks) > 400) this._sp = p.sparks;
    const diff = p.sparks - this._sp;
    if (diff) { this._sp += Math.sign(diff) * Math.max(1, Math.min(Math.abs(diff), Math.round(Math.abs(diff) * dt * 6))); this._bump = 0.15; }
    this._bump = Math.max(0, (this._bump || 0) - dt);
    sparkIcon(ctx, 7, hy + 16, t);
    drawText(ctx, String(Math.round(this._sp)), 15, hy + 15 - (this._bump > 0.08 ? 1 : 0), { color: this._bump > 0 ? [255, 255, 230] : GOLD, outline: OUT, align: 'left' });
    if (g.ng) drawText(ctx, 'НИ+' + g.ng, view.w - 54 - BTN, hy + 4, { color: [255, 120, 120], outline: OUT, align: 'right' });
    // the combo: hits in a row without a wound, and what it multiplies
    if (g.combo >= 3) {
      const m = comboMult(g.combo), fade = Math.max(0, 1 - g.comboT / COMBO_T);
      const col = m >= 3 ? [255, 120, 200] : m >= 2 ? [255, 210, 110] : [220, 200, 255];
      const pulse = g.comboT < 0.1 ? 1 : 0;
      drawText(ctx, 'КОМБО ' + g.combo + (m > 1 ? '  ИСКРЫ Х' + m : ''), 7, hy + 26 - pulse, { color: col, outline: OUT, align: 'left' });
      ctx.fillStyle = 'rgba(30,12,36,0.8)'; ctx.fillRect(7, hy + 34, 40, 2);
      ctx.fillStyle = `rgb(${col.join(',')})`; ctx.fillRect(7, hy + 34, Math.round(40 * fade), 2);
    }
    const b = this.buttons(view);
    for (const k of ['map', 'pause']) { const [x, y] = b[k]; panel(ctx, x, y, BTN, BTN); wrapIcon(ctx, x, y, k); }
    // zone / room banner
    if (s.banner && s.banner.t < 3.2 && (s.mode === 'play' || s.mode === 'dialogue')) {
      const a = Math.min(1, s.banner.t / 0.4, (3.2 - s.banner.t) / 0.6);
      if (a > 0.15) {
        const y = Math.floor(view.h * 0.22) + top;
        drawText(ctx, s.banner.text, cx, y, { scale: 2, color: a > 0.5 ? GOLD : [[160, 120, 90], [120, 70, 40]], outline: OUT, align: 'center' });
        if (s.banner.sub) drawText(ctx, s.banner.sub, cx, y + 18, { color: a > 0.5 ? DIM : [100, 90, 130], outline: OUT, align: 'center' });
      }
    }
    if (s.toast && s.toast.t < 2) drawText(ctx, s.toast.text, cx, bot - 30 - Math.round(s.toast.t * 4), { color: GOLD, outline: OUT, align: 'center' });
    // boss health
    const boss = g.boss;
    if (boss && boss.active && boss.alive) {
      const w = Math.min(180, view.w - 40), x = cx - w / 2, y = bot - 16;
      drawText(ctx, boss.title || 'ПАУЧИХА-ТЕНЬ', cx, y - 10, { color: [[255, 170, 230], [200, 80, 200]], outline: OUT, align: 'center' });
      ctx.fillStyle = 'rgb(20,8,30)'; ctx.fillRect(x - 1, y - 1, w + 2, 6);
      ctx.fillStyle = 'rgb(60,20,60)'; ctx.fillRect(x, y, w, 4);
      const f = Math.round(w * boss.hp / boss.maxHp), stun = boss.stun > 0;
      // a pale strip lags behind the health, so each big blow shows how much it took
      if (boss._chip == null || boss._chip < boss.hp) { boss._chip = boss.hp; boss._chipT = 0; }
      if (boss._chip > boss.hp) { boss._chipT = (boss._chipT || 0) + dt; if (boss._chipT > 0.5) boss._chip = Math.max(boss.hp, boss._chip - boss.maxHp * 0.4 * dt); } else boss._chipT = 0;
      ctx.fillStyle = 'rgb(255,235,240)'; ctx.fillRect(x, y, Math.round(w * boss._chip / boss.maxHp), 4);
      ctx.fillStyle = stun ? 'rgb(255,220,110)' : 'rgb(220,60,170)'; ctx.fillRect(x, y, f, 4);
      ctx.fillStyle = stun ? 'rgb(255,250,210)' : 'rgb(255,170,230)'; ctx.fillRect(x, y, f, 1);
      // where the next phases begin
      for (const m of boss.id === 'serpent' ? [0.6, 0.3, 0.15] : [2 / 3, 1 / 3, 0.2]) { const mx = Math.round(x + w * m); ctx.fillStyle = boss.hp > boss.maxHp * m ? 'rgb(255,250,255)' : 'rgb(110,60,110)'; ctx.fillRect(mx, y - 2, 1, 8); }
      // poise: how close the boss is to breaking
      const pz = stun ? boss.stun / 2.6 : Math.min(1, (boss.poise || 0) / (boss.poiseMax || 14));
      if (pz > 0) { ctx.fillStyle = stun ? 'rgb(255,240,150)' : 'rgb(255,200,90)'; ctx.fillRect(x, y + 5, Math.round(w * pz), 1); }
      if (stun && Math.sin(t * 8) > -0.3) drawText(ctx, 'ОГЛУШЁН - БЕЙ!', cx, y - 20, { color: [255, 230, 120], outline: OUT, align: 'center' });
      else if (boss.phase >= 4 && Math.sin(t * 5) > 0) drawText(ctx, 'ЯРОСТЬ', cx, y - 20, { color: [255, 90, 90], outline: OUT, align: 'center' });
      if (boss.phase >= 4) { ctx.fillStyle = `rgba(255,60,60,${0.4 + 0.3 * Math.sin(t * 8)})`; ctx.fillRect(x - 2, y - 2, w + 4, 1); ctx.fillRect(x - 2, y + 5, w + 4, 1); }
    }
  }

  dialogue(ctx, view, t, d, bot, cx) {
    if (!d) return;
    const w = Math.min(view.w - 12, 250), h = 46, x = cx - w / 2, y = bot - h - 8;
    panel(ctx, x, y, w, h, true);
    let who = d.who || SPEAKER[d.key] || 'ГОЛОС ФОНАРЯ';
    if (who === 'ФОНАРЩИК ОРИН' && d.elias) who = 'СМОТРИТЕЛЬ ЭЛИАС'; // the truth is out
    portrait(ctx, who, x + 4, y - 18, t);
    { const ww = textWidth(who) + 10; panel(ctx, x + 30, y - 8, ww, 13); drawText(ctx, who, x + 35, y - 5, { color: GOLD, align: 'left' }); }
    // the page types itself out, letter by letter
    const lines = d.lines[d.i].split('\n'), n = d.shown == null ? 1e9 : Math.floor(d.shown);
    let left = n;
    lines.forEach((l, i) => {
      const part = l.slice(0, Math.max(0, left)); left -= l.length;
      const lx = Math.round(cx - textWidth(l) / 2 + 12);
      if (part) drawText(ctx, part, lx, y + 12 + i * 11, { color: WHITE, align: 'left' });
    });
    if (left >= 0 && Math.sin(t * 6) > 0) { // "tap to continue" chevron
      ctx.fillStyle = 'rgb(255,210,120)';
      const ax = x + w - 10, ay = y + h - 8;
      ctx.fillRect(ax - 2, ay, 5, 1); ctx.fillRect(ax - 1, ay + 1, 3, 1); ctx.fillRect(ax, ay + 2, 1, 1);
    }
  }

  shop(ctx, view, t, s, g, cx) {
    ctx.fillStyle = 'rgba(8,3,20,0.5)'; ctx.fillRect(0, 0, view.w, view.h);
    const LIST = shopOf(g.shopAt || 'hub'), RH = view.h < 460 ? 22 : 26, w = Math.min(view.w - 16, 236), h = 104 + LIST.length * RH, x = cx - w / 2, y = Math.max(4, Math.floor(view.h * 0.5 - h / 2));
    panel(ctx, x, y, w, h, true);
    drawText(ctx, (MERCHANTS[g.shopAt] || MERCHANTS.hub).name, cx, y + 8, { color: GOLD, align: 'center' });
    sparkIcon(ctx, cx - 14, y + 22, t);
    drawText(ctx, String(g.player.sparks), cx - 6, y + 21, { color: GOLD, align: 'left' });
    LIST.forEach((it, i) => {
      const iy = y + 38 + i * RH, sold = !it.use && g.bought.has(it.id), locked = it.need && !g.player.abilities.has(it.need), can = !sold && !locked && g.player.sparks >= it.price;
      drawText(ctx, it.name, x + 10, iy + (it.desc ? 1 : 4), { color: sold ? [120, 110, 150] : WHITE, align: 'left' });
      if (it.desc && !sold) drawText(ctx, locked ? 'НУЖЕН РЫВОК' : it.desc, x + 10, iy + 10, { color: locked ? [150, 90, 110] : [130, 115, 160], align: 'left' });
      if (sold) drawText(ctx, 'КУПЛЕНО', x + w - 10, iy + 4, { color: [140, 220, 140], align: 'right' });
      else {
        const label = String(it.price);
        const bw = textWidth(label) + 22, bx = x + w - 10 - bw;
        panel(ctx, bx, iy, bw, 16, can);
        sparkIcon(ctx, bx + 5, iy + 6, t);
        drawText(ctx, label, bx + 13, iy + 5, { color: can ? GOLD : [130, 110, 150], align: 'left' });
        this.rects['buy-' + it.id] = [bx, iy, bw, 16];
      }
    });
    if (s.shopMsg && s.shopMsg.t < 1.5) drawText(ctx, s.shopMsg.text, cx, y + 38 + LIST.length * RH - 4, { color: s.shopMsg.ok ? GOLD : RED, align: 'center' });
    else if (g.shopAt === 'hub') { // the lamplighter's advice of the day
      const tip = TIPS[(s.tipIdx || 0) % TIPS.length].split('\n');
      drawText(ctx, 'СОВЕТ ОРИНА:', cx, y + 38 + LIST.length * RH, { color: [200, 150, 90], align: 'center' });
      tip.forEach((l, i) => drawText(ctx, l, cx, y + 48 + LIST.length * RH + i * 9, { color: DIM, align: 'center' }));
    }
    this.rects.leave = button(ctx, 'УЙТИ', cx, y + h - 24);
  }

  // the Star Gate: every district it can carry the flame to; dark ones say what opens them
  gates(ctx, view, t, g, cx) {
    ctx.fillStyle = 'rgba(8,3,20,0.6)'; ctx.fillRect(0, 0, view.w, view.h);
    const list = gateList(g), RH = 22, w = Math.min(view.w - 16, 230), h = 66 + list.length * RH, x = cx - w / 2, y = Math.floor(view.h * 0.5 - h / 2);
    panel(ctx, x, y, w, h, true);
    drawText(ctx, 'ЗВЁЗДНЫЕ ВРАТА', cx, y + 8, { color: GOLD, align: 'center' });
    drawText(ctx, 'КУДА ОТПРАВИТЬСЯ?', cx, y + 19, { color: DIM, align: 'center' });
    const here = g.room ? g.room.zone : 'hub';
    list.forEach((o, i) => {
      const iy = y + 32 + i * RH;
      if (o.zone === here) drawText(ctx, o.name + ' - ТЫ ЗДЕСЬ', cx, iy + 4, { color: [130, 120, 160], align: 'center' });
      else if (o.open) this.rects['gt-' + o.zone] = button(ctx, o.name, cx, iy, 1, true);
      else { drawText(ctx, o.name, cx, iy, { color: [110, 96, 140], align: 'center' }); drawText(ctx, o.why, cx, iy + 9, { color: [150, 90, 120], align: 'center' }); }
    });
    this.rects.leave = button(ctx, 'ОТМЕНА', cx, y + h - 22);
  }

  // a trial under way: its name and progress at the top of the screen
  trialHud(ctx, view, t, g, top, cx) {
    const tr = g.trial; if (!tr) return;
    const T = TRIALS[tr.id], y = top + 40;
    let line;
    if (tr.kind === 'waves') { const left = tr.foes.filter(e => e.alive).length; line = 'ВОЛНА ' + Math.min(T.waves.length, tr.wave + 1) + ' ИЗ ' + T.waves.length + (tr.delay > 0 ? ' - ГОТОВЬСЯ!' : '   ТЕНЕЙ: ' + left); }
    else { const n = tr.motes.filter(m => m.got).length, sec = Math.max(0, Math.ceil(tr.left)); line = 'ОГНИ ' + n + ' ИЗ ' + tr.motes.length + '   ' + Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
    const w = Math.max(textWidth(T.name), textWidth(line)) + 20;
    panel(ctx, cx - w / 2, y, w, 26, true);
    drawText(ctx, T.name, cx, y + 5, { color: [230, 180, 255], align: 'center' });
    const hot = tr.kind === 'race' && tr.left < 10 && Math.sin(t * 10) > 0;
    drawText(ctx, line, cx, y + 15, { color: hot ? RED : WHITE, align: 'center' });
  }

  // a gentle hint: after a while without progress, the goal fades in under the HUD for a few seconds
  hintLine(ctx, view, t, g, top, cx, k) {
    const gl = goal(g); if (!gl || !gl.length) return;
    const a = Math.max(0, Math.min(1, k));
    if (a <= 0) return;
    const w = Math.max(...gl.map(l => textWidth(l))) + 22, y = view.h - (view.safeBot || 0) - 96;
    ctx.globalAlpha = a * 0.92;
    panel(ctx, cx - w / 2, y, w, 8 + gl.length * 10);
    ctx.fillStyle = 'rgb(255,210,120)'; ctx.fillRect(Math.round(cx - w / 2) + 5, y + 5, 2, 5); ctx.fillRect(Math.round(cx - w / 2) + 5, y + 11, 2, 2); // a little "!"
    gl.forEach((l, i) => drawText(ctx, l, cx + 3, y + 5 + i * 10, { color: i ? DIM : [255, 230, 170], align: 'center' }));
    ctx.globalAlpha = 1;
  }

  // the path of the lanterns: every burning Great lantern, a tap carries the flame there
  travel(ctx, view, t, g, cx) {
    ctx.fillStyle = 'rgba(8,3,20,0.55)'; ctx.fillRect(0, 0, view.w, view.h);
    const spots = g.travelSpots(), w = Math.min(view.w - 16, 220), h = 62 + spots.length * 20, x = cx - w / 2, y = Math.floor(view.h * 0.5 - h / 2);
    panel(ctx, x, y, w, h, true);
    drawText(ctx, 'ПУТЬ ФОНАРЕЙ', cx, y + 8, { color: GOLD, align: 'center' });
    spots.forEach((sp, i) => {
      const here = sp.id === g.atGreat, iy = y + 24 + i * 20;
      if (here) drawText(ctx, sp.name + ' - ТЫ ЗДЕСЬ', cx, iy + 4, { color: [130, 120, 160], align: 'center' });
      else this.rects['go-' + sp.id] = button(ctx, sp.name, cx, iy, 1, false);
    });
    this.rects.leave = button(ctx, 'ОТМЕНА', cx, y + h - 22);
  }

  // a memory of the Lighthouse: a framed little scene and its lines, page by page
  memory(ctx, view, t, m, top, bot, cx) {
    if (!m) return;
    const M = MEMORIES[m.idx];
    ctx.fillStyle = 'rgba(6,3,16,0.93)'; ctx.fillRect(0, 0, view.w, view.h);
    const y0 = Math.floor(view.h * 0.2);
    drawText(ctx, 'ВОСПОМИНАНИЕ МАЯКА', cx, y0, { color: [[255, 244, 190], [255, 160, 60]], outline: OUT, align: 'center' });
    drawText(ctx, (m.idx + 1) + ' ИЗ ' + MEMORIES.length, cx, y0 + 12, { color: [150, 120, 200], align: 'center' });
    const vx = Math.round(cx - VW / 2), vy = y0 + 28;
    ctx.fillStyle = 'rgb(220,150,70)'; ctx.fillRect(vx - 3, vy - 3, VW + 6, VH + 6);
    ctx.fillStyle = 'rgb(40,20,30)'; ctx.fillRect(vx - 2, vy - 2, VW + 4, VH + 4);
    ctx.drawImage(drawVignette(M.art, t), vx, vy);
    const a = Math.min(1, m.t * 2);
    const lines = M.lines[m.page].split('\n');
    lines.forEach((l, i) => drawText(ctx, l, cx, vy + VH + 18 + i * 12, { color: a > 0.6 ? [245, 236, 220] : [120, 110, 130], outline: OUT, align: 'center' }));
    if (Math.sin(t * 5) > 0) drawText(ctx, m.page + 1 < M.lines.length ? 'ДАЛЬШЕ' : 'ЗАКРЫТЬ', cx, vy + VH + 52, { color: [190, 150, 90], align: 'center' });
  }

  journal(ctx, view, t, g, top, bot, cx) {
    ctx.fillStyle = 'rgba(8,4,20,0.95)'; ctx.fillRect(0, 0, view.w, view.h);
    let y = top + 12;
    drawText(ctx, 'ДНЕВНИК', cx, y, { scale: 2, color: GOLD, outline: OUT, align: 'center' }); y += 24;
    drawText(ctx, 'ЦЕЛЬ', cx, y, { color: GOLD, align: 'center' }); y += 11;
    for (const l of goal(g)) { drawText(ctx, l, cx, y, { color: WHITE, align: 'center' }); y += 10; }
    y += 8;
    const ql = questLog(g);
    if (ql.length) {
      drawText(ctx, 'ПОРУЧЕНИЯ', cx, y, { color: GOLD, align: 'center' }); y += 12;
      for (const [name, prog, done] of ql) { drawText(ctx, name + ': ' + prog, cx, y, { color: done ? [140, 220, 140] : WHITE, align: 'center' }); y += 10; }
      y += 8;
    }
    drawText(ctx, 'ВОСПОМИНАНИЯ МАЯКА', cx, y, { color: GOLD, align: 'center' }); y += 13;
    const w = Math.min(view.w - 16, 250), x = cx - w / 2;
    MEMORIES.forEach((M, i) => {
      const have = g.memories.has(M.id);
      if (have) {
        panel(ctx, x, y - 3, w, 13);
        const first = M.lines[0].split('\n')[0];
        drawText(ctx, (i + 1) + '. ' + first, x + 6, y, { color: WHITE, align: 'left' });
        this.rects['mem-' + i] = [x, y - 3, w, 13];
      } else drawText(ctx, (i + 1) + '. ? ? ?', x + 6, y, { color: [90, 80, 120], align: 'left' });
      y += 15;
    });
    y += 6;
    drawText(ctx, 'ЖИТЕЛИ  ' + g.woke.size + '/' + RESIDENTS.length, cx, y, { color: GOLD, align: 'center' }); y += 13;
    RESIDENTS.forEach((R, i) => {
      const col = i % 2, xx = col ? cx + 4 : x + 4;
      const woke = g.woke.has(R.id);
      drawText(ctx, woke ? R.name : '? ? ?', xx, y, { color: woke ? [180, 230, 255] : [90, 80, 120], align: 'left' });
      if (col) y += 11;
    });
    if (g.player.abilities.has('ghost')) { // Lira's echoes, once the ghost light shows them
      y += 22;
      drawText(ctx, 'ЭХО ЛИРЫ  ' + g.echoes.size + '/' + ECHOES.length, cx, y, { color: [120, 230, 220], align: 'center' }); y += 13;
      for (const E of ECHOES) {
        if (!g.echoes.has(E.id)) continue;
        drawText(ctx, E.lines[0].split('\n')[0], cx, y, { color: [170, 220, 240], align: 'center' }); y += 11;
      }
    }
    this.rects.back = button(ctx, 'НАЗАД', cx, bot - 30);
  }

  map(ctx, view, t, g, top, bot, cx) {
    if (!this.minimap || this.minimap.world !== g.world) this.minimap = new MiniMap(g.world);
    const SECRET = new Set(['cat-secret1', 'cat-secret2', 'cat-cocoon', 'roof-dovecote', 'roof-attic', 'roof-cliff', 'roof-clock', 'clock-echo', 'clock-vault', 'cat-chapel', 'cr-geode']);
    const known = (r) => g.visited.has(r.id) ? 'visited' : (!SECRET.has(r.id) && ((g.knownMap && r.zone === 'catacombs') || (g.knownRoofs && r.zone === 'roofs') || (g.knownClock && r.zone === 'clock'))) ? 'known' : null;
    Object.assign(this.rects, this.minimap.draw(ctx, view, t, g, top, bot, known));
  }
}
