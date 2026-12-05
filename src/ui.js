// Screens and HUD drawn in pixel style on the low-res buffer: title, HUD, map, dialogue, shop, pause.
import { drawText, textWidth } from './font.js';
import { ROOMS, ZONE_NAMES } from './map.js';
import { SHOP } from './dialogue.js';
import { pipSprite } from './actors-art.js';

const GOLD = [[255, 244, 190], [255, 160, 60]];
const WHITE = [240, 236, 255];
const DIM = [190, 170, 230];
const OUT = [20, 8, 34];
const RED = [[255, 170, 170], [230, 70, 90]];
const BTN = 15;
const SPEAKER = { intro: 'СТАРЫЙ ФОНАРЩИК', lamplighterRoofs: 'СТАРЫЙ ФОНАРЩИК', lamplighterPink: 'СТАРЫЙ ФОНАРЩИК', dashGot: 'ГОЛОС ФОНАРЯ', pinkGot: 'ГОЛОС ФОНАРЯ' };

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

  dashButton(view) {
    const bot = view.h - (view.safeBot || 0);
    return { x: view.w - 34, y: bot - 40, r: 17 };
  }
  flashButton(view) { const d = this.dashButton(view); return { x: d.x - 4, y: d.y - 44, r: 14 }; }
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
      put(ctx, disc(24, 'rgba(30,14,54,0.2)', 'rgba(200,150,255,0.3)', true), 44, bot - 52);
      put(ctx, disc(9, 'rgba(255,190,100,0.3)', 'rgba(255,240,200,0.4)'), 44, bot - 52);
    }
    if (g.player.abilities.has('flash')) { // the sun button
      const b = this.flashButton(view), ready = !(g.flashCd > 0);
      put(ctx, disc(b.r, ready ? 'rgba(90,60,20,0.6)' : 'rgba(30,14,44,0.5)', ready ? 'rgba(255,240,150,0.95)' : 'rgba(120,90,140,0.7)'), b.x, b.y);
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
      return null;
    }
    if (mode === 'title') {
      if (inside(b.sound)) return 'sound';
      if (s.confirm) return inside(R.yes) ? 'new-confirmed' : inside(R.no) ? 'confirm-cancel' : null;
      if (inside(R.cont)) return 'continue';
      if (inside(R.newg)) return 'new';
      return null;
    }
    if (mode === 'paused') {
      if (inside(b.sound)) return 'sound';
      if (inside(R.menu)) return 'menu';
      return 'resume';
    }
    if (mode === 'map') return 'close';
    if (mode === 'dialogue') return 'advance';
    if (mode === 'shop') {
      for (const it of SHOP) if (inside(R['buy-' + it.id])) return 'buy-' + it.id;
      return inside(R.leave) ? 'close' : null;
    }
    return null;
  }

  draw(ctx, mode, view, t, s) {
    const cx = Math.floor(view.w / 2), top = view.safeTop || 0, bot = view.h - (view.safeBot || 0);
    this.rects = {};
    if (mode === 'title') return this.title(ctx, view, t, s, cx, top, bot);
    const g = s.game;
    this.hud(ctx, view, t, s, g, top, bot, cx);
    if (mode === 'play') this.controls(ctx, view, t, s, g);
    if (mode === 'paused') {
      ctx.fillStyle = 'rgba(8,3,20,0.6)'; ctx.fillRect(0, 0, view.w, view.h);
      const y = Math.floor(view.h * 0.32);
      drawText(ctx, 'ПАУЗА', cx, y, { scale: 3, color: GOLD, outline: OUT, align: 'center' });
      drawText(ctx, 'КОСНИСЬ, ЧТОБЫ ПРОДОЛЖИТЬ', cx, y + 32, { color: WHITE, outline: OUT, align: 'center' });
      this.rects.menu = button(ctx, 'В МЕНЮ', cx, y + 56);
      this.soundButton(ctx, view, s.muted);
    }
    if (mode === 'map') this.map(ctx, view, t, g, top, bot, cx);
    if (mode === 'dialogue') this.dialogue(ctx, view, t, g.dialogue, bot, cx);
    if (mode === 'shop') this.shop(ctx, view, t, s, g, cx);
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
      drawText(ctx, 'ТОЧНО? ПРОГРЕСС ПРОПАДЁТ', cx, y - 2, { color: RED, align: 'center' });
      this.rects.yes = button(ctx, 'ДА', cx - 40, y + 18);
      this.rects.no = button(ctx, 'НЕТ', cx + 40, y + 18, 1, true);
      return;
    }
    if (s.canContinue) { this.rects.cont = button(ctx, 'ПРОДОЛЖИТЬ', cx, y, 2, true); y += 34; }
    this.rects.newg = button(ctx, 'НОВАЯ ИГРА', cx, y, s.canContinue ? 1 : 2, !s.canContinue);
    if (Math.sin(t * 3) > -0.5) drawText(ctx, 'ДЖОЙСТИК - ГДЕ УДОБНО ПАЛЬЦУ', cx, bot - 22, { color: DIM, outline: OUT, align: 'center' });
  }

  hud(ctx, view, t, s, g, top, bot, cx) {
    const p = g.player, hy = 6 + top;
    for (let i = 0; i < p.maxHp; i++) {
      const full = i < p.hp, hurt = p.inv > 0 && i === p.hp && Math.sin(t * 30) > 0;
      ctx.drawImage(pipSprite(full || hurt, full && Math.floor(t * 6 + i) % 3 === 0), 6 + i * 9, hy);
    }
    if (g.shards % 4) { // partial shard progress, as small gems
      for (let i = 0; i < 4; i++) { ctx.fillStyle = i < g.shards % 4 ? 'rgb(255,140,60)' : 'rgb(60,34,70)'; ctx.fillRect(7 + i * 4, hy + 11, 3, 2); }
    }
    sparkIcon(ctx, 7, hy + 16, t);
    drawText(ctx, String(p.sparks), 15, hy + 15, { color: GOLD, outline: OUT, align: 'left' });
    const b = this.buttons(view);
    for (const k of ['map', 'pause']) { const [x, y] = b[k]; panel(ctx, x, y, BTN, BTN); wrapIcon(ctx, x, y, k); }
    // zone / room banner
    if (s.banner && s.banner.t < 3.2) {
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
      const f = Math.round(w * boss.hp / boss.maxHp);
      ctx.fillStyle = 'rgb(220,60,170)'; ctx.fillRect(x, y, f, 4);
      ctx.fillStyle = 'rgb(255,170,230)'; ctx.fillRect(x, y, f, 1);
    }
  }

  dialogue(ctx, view, t, d, bot, cx) {
    if (!d) return;
    const w = Math.min(view.w - 12, 250), h = 46, x = cx - w / 2, y = bot - h - 8;
    panel(ctx, x, y, w, h, true);
    const who = SPEAKER[d.key];
    if (who) { const ww = textWidth(who) + 10; panel(ctx, x + 6, y - 8, ww, 13); drawText(ctx, who, x + 11, y - 5, { color: GOLD, align: 'left' }); }
    const lines = d.lines[d.i].split('\n');
    lines.forEach((l, i) => drawText(ctx, l, cx, y + 12 + i * 11, { color: WHITE, align: 'center' }));
    if (Math.sin(t * 6) > 0) { // "tap to continue" chevron
      ctx.fillStyle = 'rgb(255,210,120)';
      const ax = x + w - 10, ay = y + h - 8;
      ctx.fillRect(ax - 2, ay, 5, 1); ctx.fillRect(ax - 1, ay + 1, 3, 1); ctx.fillRect(ax, ay + 2, 1, 1);
    }
  }

  shop(ctx, view, t, s, g, cx) {
    ctx.fillStyle = 'rgba(8,3,20,0.5)'; ctx.fillRect(0, 0, view.w, view.h);
    const w = Math.min(view.w - 16, 230), h = 80 + SHOP.length * 30, x = cx - w / 2, y = Math.floor(view.h * 0.5 - h / 2);
    panel(ctx, x, y, w, h, true);
    drawText(ctx, 'ЛАВКА ФОНАРЩИКА', cx, y + 8, { color: GOLD, align: 'center' });
    sparkIcon(ctx, cx - 14, y + 22, t);
    drawText(ctx, String(g.player.sparks), cx - 6, y + 21, { color: GOLD, align: 'left' });
    SHOP.forEach((it, i) => {
      const iy = y + 38 + i * 30, sold = g.bought.has(it.id), can = !sold && g.player.sparks >= it.price;
      drawText(ctx, it.name, x + 10, iy + 4, { color: sold ? [120, 110, 150] : WHITE, align: 'left' });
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
    if (s.shopMsg && s.shopMsg.t < 1.5) drawText(ctx, s.shopMsg.text, cx, y + 38 + SHOP.length * 30 - 4, { color: s.shopMsg.ok ? GOLD : RED, align: 'center' });
    this.rects.leave = button(ctx, 'УЙТИ', cx, y + h - 24);
  }

  map(ctx, view, t, g, top, bot, cx) {
    ctx.fillStyle = 'rgba(10,6,24,0.94)'; ctx.fillRect(0, 0, view.w, view.h);
    drawText(ctx, 'КАРТА', cx, top + 8, { scale: 2, color: GOLD, outline: OUT, align: 'center' });
    const cols = 8, rows = 10, cyTop = 4; // cells cx 0..7, cy 4..-5
    const cw = Math.floor(Math.min((view.w - 24) / cols, (bot - top - 70) / rows * 1.1)), ch = Math.floor(cw / 1.1);
    const ox = Math.floor(cx - cw * cols / 2), oy = top + 30;
    const rect = (r) => [ox + r.cx * cw, oy + (cyTop - (r.cy + r.h - 1)) * ch, r.w * cw, r.h * ch];
    const SECRET = new Set(['cat-secret1', 'cat-secret2', 'cat-cocoon', 'roof-dovecote', 'roof-attic', 'roof-cliff', 'roof-clock']);
    const known = (r) => g.visited.has(r.id) || (!SECRET.has(r.id) && ((g.knownMap && r.zone === 'catacombs') || (g.knownRoofs && r.zone === 'roofs')));
    const COL = { hub: [[110, 70, 40], [240, 170, 80]], catacombs: [[60, 40, 100], [170, 120, 240]], roofs: [[30, 84, 80], [110, 230, 200]] };
    const cur = g.room && g.room.id;
    // connections first (doors on shared borders)
    for (const r of ROOMS) for (const e of r.exits || []) {
      const o = ROOMS.find(q => q.id === e.to);
      if (!(g.visited.has(r.id) || g.visited.has(o.id)) || !(known(r) && known(o))) continue;
      const [ax, ay, aw, ah] = rect(r), [bx, by, bw, bh] = rect(o);
      let dx, dy, horiz;
      if (ax + aw === bx || bx + bw === ax) { horiz = true; dx = ax + aw === bx ? bx : ax; dy = Math.round((Math.max(ay, by) + Math.min(ay + ah, by + bh)) / 2); }
      else { horiz = false; dy = ay + ah === by ? by : ay; dx = Math.round((Math.max(ax, bx) + Math.min(ax + aw, bx + bw)) / 2); }
      const need = { dash: 'dash', wind: 'dash', flame: 'pink' }[e.gate];
      const gate = need && !g.player.abilities.has(need);
      ctx.fillStyle = !gate ? 'rgb(230,220,250)' : e.gate === 'flame' ? 'rgb(240,90,170)' : e.gate === 'wind' ? 'rgb(170,200,255)' : 'rgb(190,120,60)';
      if (horiz) ctx.fillRect(dx - 3, dy - 1, 6, 3); else ctx.fillRect(dx - 1, dy - 3, 3, 6);
    }
    for (const r of ROOMS) {
      if (!known(r)) continue;
      const [x, y, w, h] = rect(r), vis = g.visited.has(r.id), c = COL[r.zone];
      ctx.fillStyle = `rgb(${c[1].join()})`;
      if (vis) {
        ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
        ctx.fillStyle = `rgb(${c[0].join()})`; ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
      } else { // known from the bought map: outline only
        ctx.fillRect(x + 2, y + 2, w - 4, 1); ctx.fillRect(x + 2, y + h - 3, w - 4, 1); ctx.fillRect(x + 2, y + 2, 1, h - 4); ctx.fillRect(x + w - 3, y + 2, 1, h - 4);
      }
      if (r.id === cur && Math.sin(t * 8) > -0.2) { ctx.fillStyle = 'rgb(255,250,220)'; ctx.fillRect(x + 2, y + 2, w - 4, 1); ctx.fillRect(x + 2, y + h - 3, w - 4, 1); ctx.fillRect(x + 2, y + 2, 1, h - 4); ctx.fillRect(x + w - 3, y + 2, 1, h - 4); }
      const c0 = r.content || {};
      if (vis && c0.great) { const lit = g.world.lanterns.find(l => l.id === c0.great); ctx.fillStyle = lit && lit.lit ? 'rgb(255,220,100)' : 'rgb(120,100,80)'; ctx.fillRect(x + w / 2 - 1, y + h / 2 - 3, 3, 5); ctx.fillStyle = 'rgb(255,255,230)'; if (lit && lit.lit) ctx.fillRect(x + w / 2, y + h / 2 - 2, 1, 2); }
      if (vis && c0.npc) { ctx.fillStyle = 'rgb(80,200,200)'; ctx.fillRect(x + w / 2 + 6, y + h / 2 - 2, 3, 4); ctx.fillStyle = 'rgb(240,200,160)'; ctx.fillRect(x + w / 2 + 6, y + h / 2 - 4, 3, 2); }
      if (vis && c0.boss && g[c0.boss]) { ctx.fillStyle = 'rgb(255,80,170)'; ctx.fillRect(x + w / 2 - 2, y + h / 2 + 6, 5, 3); ctx.fillRect(x + w / 2 - 3, y + h / 2 + 5, 1, 1); ctx.fillRect(x + w / 2 + 3, y + h / 2 + 5, 1, 1); }
      if (vis && (c0.items || []).some(([, id]) => !g.collected.has(id))) { ctx.fillStyle = Math.sin(t * 5) > 0 ? 'rgb(255,140,60)' : 'rgb(255,230,150)'; ctx.fillRect(x + w / 2 - 1, y + h / 2 - 1, 3, 3); }
    }
    if (g.bundle) { // where the sparks were lost
      const r = g.world.roomAt(Math.floor(g.bundle.x / 8), -Math.floor(g.bundle.y / 8) - 1);
      if (r) { const [x, y, w, h] = rect(ROOMS.find(q => q.id === r.id)); if (Math.sin(t * 6) > 0) { ctx.fillStyle = 'rgb(255,200,90)'; ctx.fillRect(x + 4, y + 4, 2, 2); } }
    }
    const z = g.room ? ZONE_NAMES[g.room.zone] + ': ' + g.room.name : '';
    drawText(ctx, z, cx, bot - 26, { color: WHITE, outline: OUT, align: 'center' });
    drawText(ctx, 'КОСНИСЬ, ЧТОБЫ ЗАКРЫТЬ', cx, bot - 14, { color: DIM, outline: OUT, align: 'center' });
  }
}
