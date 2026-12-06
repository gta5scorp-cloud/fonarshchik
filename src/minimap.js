// The map screen: a real map of the terrain built from the world's tiles (open space in the
// district's colour, rock outlined, water, gates in the colour of the ability they need), hidden
// under fog until a room is visited (bought maps reveal a district faintly). Icons on top:
// lanterns, the lamplighter, residents, finds, bosses, the lost sparks, the flame itself.
// Drag to pan, buttons to zoom, a legend and a progress line.
import { TILE, CELL_W, CELL_H, isSolid } from './world.js';
import { drawText, textWidth } from './font.js';
import { ZONE_NAMES } from './map.js';

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export const ZONE_COL = {
  hub: { open: [74, 50, 40], edge: [240, 176, 96], name: [255, 200, 120] },
  catacombs: { open: [44, 32, 82], edge: [172, 130, 244], name: [200, 170, 255] },
  roofs: { open: [24, 64, 72], edge: [110, 230, 200], name: [140, 240, 210] },
  clock: { open: [72, 52, 24], edge: [240, 200, 100], name: [255, 220, 140] },
  crystal: { open: [28, 48, 86], edge: [140, 220, 255], name: [170, 230, 255] },
  lighthouse: { open: [64, 60, 84], edge: [240, 236, 250], name: [250, 246, 255] },
};
const GATE_COL = { [TILE.PLANK]: [196, 128, 64], [TILE.THORN]: [240, 90, 170], [TILE.WEB]: [230, 226, 246], [TILE.GHOST]: [100, 240, 220] };
export const ZOOMS = [0.5, 1, 2];

export class MiniMap {
  constructor(world) { this.world = world; this.version = -1; this.c = null; this.state = { zoom: 1, ox: null, oy: null }; }

  // 1 px per tile; rebuilt when tiles change (planks broken, thorns burnt)
  terrain() {
    const w = this.world;
    if (this.c && this.version === w.version) return this.c;
    this.version = w.version;
    const W = w.W, H = w.H, top = w.yMin + H - 1;
    if (!this.c) { this.c = mk(W, H); this.g = this.c.getContext('2d'); this.img = this.g.createImageData(W, H); }
    const d = this.img.data;
    const zoneOf = new Map();
    for (const r of w.rooms) for (let i = 0; i < r.w; i++) for (let j = 0; j < r.h; j++) zoneOf.set((r.cx + i) + ',' + (r.cy + j), r.zone);
    const zone = (x, y) => zoneOf.get(Math.floor(x / CELL_W) + ',' + Math.floor(y / CELL_H)) || 'hub';
    const open = (t) => t === TILE.AIR || t === TILE.WATER;
    for (let row = 0; row < H; row++) {
      const y = top - row;
      for (let x = 0; x < W; x++) {
        const t = w.get(x, y), k = (row * W + x) * 4, Z = ZONE_COL[zone(x, y)];
        let c;
        if (t === TILE.VOID) c = [22, 18, 52];
        else if (GATE_COL[t]) c = GATE_COL[t];
        else if (t === TILE.WATER) c = open(w.get(x, y + 1)) && w.get(x, y + 1) !== TILE.WATER ? [120, 210, 240] : [36, 92, 150];
        else if (t === TILE.AIR) c = (x + row) % 9 === 0 ? Z.open.map(v => v + 8) : Z.open;
        else {
          const nearOpen = open(w.get(x + 1, y)) || open(w.get(x - 1, y)) || open(w.get(x, y + 1)) || open(w.get(x, y - 1));
          c = nearOpen ? Z.edge : (isSolid(t) ? [14, 10, 26] : [14, 10, 26]);
        }
        d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255;
      }
    }
    this.g.putImageData(this.img, 0, 0);
    return this.c;
  }

  // centre the view on the flame when the map opens
  open(g, view) {
    const z = this.state.zoom, p = g.player, top = this.world.yMin + this.world.H - 1;
    const tx = p.x / 8, ty = top + p.y / 8 + 1;
    this.state.ox = Math.round(view.w / 2 - tx * z); this.state.oy = Math.round(view.h / 2 - ty * z);
  }
  pan(dx, dy) { this.state.ox += dx; this.state.oy += dy; }
  zoom(dir, view) {
    const s = this.state, i = Math.max(0, Math.min(ZOOMS.length - 1, ZOOMS.indexOf(s.zoom) + dir)), nz = ZOOMS[i];
    const cx = view.w / 2, cy = view.h / 2; // keep the screen centre fixed
    s.ox = Math.round(cx - (cx - s.ox) * nz / s.zoom); s.oy = Math.round(cy - (cy - s.oy) * nz / s.zoom); s.zoom = nz;
  }

  // draw the whole map screen; returns hit rects for the buttons
  draw(ctx, view, t, g, top, bot, known) {
    const w = this.world, S = this.state, z = S.zoom, T = w.yMin + w.H - 1;
    const terr = this.terrain();
    ctx.fillStyle = 'rgb(9,6,20)'; ctx.fillRect(0, 0, view.w, view.h);
    // faint parchment grid
    ctx.fillStyle = 'rgba(120,90,180,0.08)';
    for (let x = ((S.ox % 16) + 16) % 16; x < view.w; x += 16) ctx.fillRect(x, 0, 1, view.h);
    for (let y = ((S.oy % 16) + 16) % 16; y < view.h; y += 16) ctx.fillRect(0, y, view.w, 1);
    const toS = (x, y) => [S.ox + x * z, S.oy + (T - y) * z];
    ctx.imageSmoothingEnabled = false;
    // revealed rooms
    for (const r of w.rooms) {
      const k = known(r); if (!k) continue;
      const sx0 = r.X0, sy0 = T - r.Y1, sw = r.X1 - r.X0 + 1, sh = r.Y1 - r.Y0 + 1;
      ctx.globalAlpha = k === 'visited' ? 1 : 0.32;
      ctx.drawImage(terr, sx0, sy0, sw, sh, S.ox + sx0 * z, S.oy + sy0 * z, sw * z, sh * z);
    }
    ctx.globalAlpha = 1;
    // a soft frame around the current room
    const cur = g.room;
    if (cur) {
      const [x, y] = toS(cur.X0, cur.Y1), ww = (cur.X1 - cur.X0 + 1) * z, hh = (cur.Y1 - cur.Y0 + 1) * z;
      ctx.fillStyle = `rgba(255,240,200,${0.35 + 0.25 * Math.sin(t * 4)})`;
      ctx.fillRect(x, y, ww, 1); ctx.fillRect(x, y + hh - 1, ww, 1); ctx.fillRect(x, y, 1, hh); ctx.fillRect(x + ww - 1, y, 1, hh);
    }
    const visited = (x, y) => { const r = w.roomAt(x, y); return r && known(r) === 'visited'; };
    const iz = Math.max(1, z); // icon scale stays legible when zoomed out
    // lanterns
    for (const l of w.lanterns) {
      if (!visited(l.x, l.y)) continue;
      const [x, y] = toS(l.x, l.y);
      if (l.great) {
        const lit = l.lit;
        ctx.fillStyle = lit ? 'rgb(255,214,100)' : 'rgb(110,96,120)';
        ctx.fillRect(x - 1, y - 3, 3, 5); ctx.fillRect(x - 2, y - 2, 5, 3);
        ctx.fillStyle = lit ? 'rgb(255,255,230)' : 'rgb(150,140,160)'; ctx.fillRect(x, y - 2, 1, 2);
        if (lit && Math.sin(t * 3 + l.x) > 0) { ctx.fillStyle = 'rgba(255,214,100,0.35)'; ctx.fillRect(x - 3, y - 1, 7, 1); ctx.fillRect(x, y - 5, 1, 7); }
      } else {
        ctx.fillStyle = l.lit ? 'rgb(255,200,90)' : 'rgb(96,84,110)';
        ctx.fillRect(x, y - 1, iz > 1 ? 2 : 1, 2);
      }
    }
    // Star Gates (a ring), trial stones (violet until passed), merchants' stalls
    for (const pt of w.portals || []) {
      if (!visited(pt.x, pt.y)) continue;
      const [x, y] = toS(pt.x, pt.y + 3);
      ctx.fillStyle = 'rgb(200,220,255)';
      ctx.fillRect(x - 2, y - 3, 5, 1); ctx.fillRect(x - 2, y + 2, 5, 1); ctx.fillRect(x - 3, y - 2, 1, 4); ctx.fillRect(x + 3, y - 2, 1, 4);
      ctx.fillStyle = `rgba(255,240,200,${0.5 + 0.4 * Math.sin(t * 4)})`; ctx.fillRect(x - 1, y - 1, 3, 2);
    }
    for (const a of w.trials || []) {
      if (!visited(a.x, a.y)) continue;
      const [x, y] = toS(a.x, a.y + 1), done = g.seen && g.seen.has('trial-' + a.id);
      ctx.fillStyle = done ? 'rgb(120,110,140)' : `rgb(200,140,255)`; ctx.fillRect(x - 1, y - 3, 3, 5); ctx.fillRect(x, y - 4, 1, 1);
    }
    for (const m of w.merchants || []) {
      if (!visited(m.x, m.y)) continue;
      const [x, y] = toS(m.x, m.y + 1);
      ctx.fillStyle = 'rgb(255,170,90)'; ctx.fillRect(x - 2, y - 3, 5, 2); ctx.fillStyle = 'rgb(160,110,70)'; ctx.fillRect(x - 2, y - 1, 1, 3); ctx.fillRect(x + 2, y - 1, 1, 3);
    }
    // the lamplighter and residents
    for (const n of w.npcs) {
      const r = w.roomAt(n.x, n.y); if (!r || known(r) !== 'visited') continue;
      const [x, y] = toS(n.x, n.y + 1);
      ctx.fillStyle = 'rgb(80,200,200)'; ctx.fillRect(x - 1, y - 1, 3, 3); ctx.fillStyle = 'rgb(240,200,160)'; ctx.fillRect(x - 1, y - 3, 3, 2);
    }
    for (const s of g.sleepersShown ? g.sleepersShown() : []) {
      const [x, y] = toS(s.x, s.y);
      const a = s.woke ? 0.5 : 0.6 + 0.4 * Math.sin(t * 3 + s.x);
      ctx.fillStyle = s.woke ? 'rgba(140,130,160,0.6)' : `rgba(180,230,255,${a})`;
      ctx.fillRect(x - 1, y - 2, 3, 4); ctx.fillRect(x, y - 3, 1, 1);
    }
    // finds not yet taken (in visited rooms, or everywhere once the cartographer marks them)
    for (const it of g.items) {
      if (!visited(it.x, it.y) && !(g.marksFinds && g.marksFinds())) continue;
      const [x, y] = toS(it.x, it.y);
      ctx.fillStyle = Math.sin(t * 5) > 0 ? 'rgb(255,140,60)' : 'rgb(255,230,150)';
      ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y - 1, 1, 3);
    }
    // bosses still alive
    for (const b of g.bosses) {
      const tx = Math.floor(b.x / 8), ty = -Math.floor(b.y / 8) - 1; if (!visited(tx, ty)) continue;
      const [x, y] = toS(tx, ty);
      ctx.fillStyle = 'rgb(255,80,170)'; ctx.fillRect(x - 2, y - 2, 5, 4); ctx.fillStyle = 'rgb(20,6,24)'; ctx.fillRect(x - 1, y - 1, 1, 1); ctx.fillRect(x + 1, y - 1, 1, 1);
      ctx.fillStyle = 'rgb(255,80,170)'; ctx.fillRect(x - 1, y + 2, 1, 1); ctx.fillRect(x + 1, y + 2, 1, 1);
    }
    // gates still shut: a pulsing mark in the colour of the ability they need
    for (const gt of w.gates) {
      const open = gt.kind === 'wind' ? g.player.abilities.has('dash') : gt.kind === 'ghost' ? g.player.abilities.has('ghost') : gt.tiles.every(([x, y]) => !isSolid(w.get(x, y)));
      if (open || !gt.tiles.length) continue;
      const [tx, ty] = gt.tiles[Math.floor(gt.tiles.length / 2)];
      const r = w.roomAt(tx, ty), o = w.byId[gt.from], q = w.byId[gt.to];
      if (!(known(o) === 'visited' || known(q) === 'visited') && !(r && known(r) === 'visited')) continue;
      const [x, y] = toS(tx, ty);
      const c = { dash: [255, 170, 90], wind: [170, 210, 255], flame: [255, 100, 190], ghost: [100, 240, 220], trial: [200, 140, 255], seal: [255, 120, 160] }[gt.kind] || [200, 200, 200];
      ctx.fillStyle = `rgba(${c.join()},${0.6 + 0.4 * Math.sin(t * 5)})`;
      ctx.fillRect(x - 2, y - 2, 5, 5); ctx.fillStyle = 'rgb(20,8,30)'; ctx.fillRect(x - 1, y - 1, 3, 3);
      ctx.fillStyle = `rgb(${c.join()})`; ctx.fillRect(x, y - 1, 1, 2);
    }
    // the lost sparks
    if (g.bundle) {
      const [x, y] = toS(g.bundle.x / 8, -g.bundle.y / 8 - 1);
      if (Math.sin(t * 6) > -0.3) { ctx.fillStyle = 'rgb(255,200,90)'; ctx.fillRect(x - 1, y - 1, 3, 3); ctx.fillStyle = 'rgb(255,250,220)'; ctx.fillRect(x, y, 1, 1); }
    }
    // the flame
    {
      const [x, y] = toS(g.player.x / 8, -g.player.y / 8 - 1), r = 3 + Math.floor((t * 3) % 3);
      ctx.fillStyle = 'rgba(255,220,140,0.5)';
      ctx.fillRect(x - r, y, r * 2 + 1, 1); ctx.fillRect(x, y - r, 1, r * 2 + 1);
      ctx.fillStyle = g.player.abilities.has('pink') ? 'rgb(255,140,200)' : 'rgb(255,210,110)'; ctx.fillRect(x - 1, y - 1, 3, 3);
      ctx.fillStyle = 'rgb(255,255,240)'; ctx.fillRect(x, y, 1, 1);
    }
    return this._chrome(ctx, view, t, g, top, bot);
  }

  _chrome(ctx, view, t, g, top, bot) {
    const OUT = [20, 8, 34], cx = Math.floor(view.w / 2), rects = {};
    // header band
    ctx.fillStyle = 'rgba(9,6,20,0.88)'; ctx.fillRect(0, 0, view.w, top + 40);
    ctx.fillStyle = 'rgb(120,70,180)'; ctx.fillRect(0, top + 40, view.w, 1);
    const r = g.room;
    const zname = r ? ZONE_NAMES[r.zone] : 'КАРТА';
    drawText(ctx, zname, cx, top + 8, { scale: 2, color: [[255, 244, 190], [255, 160, 60]], outline: OUT, align: 'center' });
    if (r) drawText(ctx, r.name, cx, top + 26, { color: [190, 170, 230], outline: OUT, align: 'center' });
    // footer: progress and buttons
    const st = Object.fromEntries(Object.entries(g.lanternStats()).filter(([z]) => z !== 'hub')), lit = Object.values(st).reduce((a, s) => a + s.lit, 0), tot = Object.values(st).reduce((a, s) => a + s.total, 0);
    const fy = bot - 50;
    ctx.fillStyle = 'rgba(9,6,20,0.88)'; ctx.fillRect(0, fy - 6, view.w, view.h - fy + 6);
    ctx.fillStyle = 'rgb(120,70,180)'; ctx.fillRect(0, fy - 6, view.w, 1);
    const parts = [['ФОНАРИ', lit + '/' + tot, [255, 200, 90]]];
    if (g.sleepers) parts.push(['ЖИТЕЛИ', g.woke.size + '/' + g.sleepers.length, [180, 230, 255]]);
    parts.push(['ОСКОЛКИ', String(g.shards), [255, 140, 60]]);
    const line = parts.map(p => p[0] + ' ' + p[1]).join('  ');
    let x = cx - textWidth(line) / 2;
    parts.forEach(([a, b, c], i) => {
      drawText(ctx, a + ' ', x, fy, { color: [170, 150, 210], align: 'left' }); x += textWidth(a + ' ');
      drawText(ctx, b, x, fy, { color: c, align: 'left' }); x += textWidth(b + (i < parts.length - 1 ? '  ' : ''));
    });
    // zoom and legend buttons
    const by = fy + 12, bs = 17;
    const btn = (label, bx, id) => {
      ctx.fillStyle = 'rgba(30,14,54,0.9)'; ctx.fillRect(bx, by, bs, bs);
      ctx.fillStyle = 'rgb(200,140,255)'; ctx.fillRect(bx, by, bs, 1); ctx.fillRect(bx, by + bs - 1, bs, 1); ctx.fillRect(bx, by, 1, bs); ctx.fillRect(bx + bs - 1, by, 1, bs);
      drawText(ctx, label, bx + bs / 2 + 1, by + 5, { color: [240, 236, 255], align: 'center' });
      rects[id] = [bx, by, bs, bs];
    };
    btn('-', 8, 'zoom-out'); btn('+', 8 + bs + 4, 'zoom-in'); btn('?', 8 + (bs + 4) * 2, 'legend');
    const closeW = textWidth('ЗАКРЫТЬ') + 14;
    ctx.fillStyle = 'rgba(30,14,54,0.9)'; ctx.fillRect(view.w - 8 - closeW, by, closeW, bs);
    ctx.fillStyle = 'rgb(220,150,70)'; ctx.fillRect(view.w - 8 - closeW, by, closeW, 1); ctx.fillRect(view.w - 8 - closeW, by + bs - 1, closeW, 1);
    drawText(ctx, 'ЗАКРЫТЬ', view.w - 8 - closeW / 2, by + 5, { color: [255, 230, 160], align: 'center' });
    rects.close = [view.w - 8 - closeW, by, closeW, bs];
    if (this.legend) this._legend(ctx, view, top);
    else drawText(ctx, 'ВЕДИ ПАЛЬЦЕМ', cx, top + 48, { color: [120, 100, 160], outline: OUT, align: 'center' });
    return rects;
  }

  _legend(ctx, view, top) {
    const rows = [
      [[255, 214, 100], 'ВЕЛИКИЙ ФОНАРЬ'], [[255, 200, 90], 'ФОНАРЬ ГОРИТ'], [[96, 84, 110], 'ФОНАРЬ ПОГАС'],
      [[180, 230, 255], 'СПЯЩИЙ ЖИТЕЛЬ'], [[255, 140, 60], 'НАХОДКА'], [[255, 80, 170], 'БОСС'],
      [[200, 220, 255], 'ЗВЁЗДНЫЕ ВРАТА'], [[200, 140, 255], 'РУННЫЙ КАМЕНЬ'], [[255, 170, 90], 'ЛАВКА'],
      [[255, 170, 90], 'НУЖЕН РЫВОК'], [[255, 100, 190], 'НУЖНО РОЗОВОЕ ПЛАМЯ'], [[100, 240, 220], 'НУЖЕН ПРИЗРАЧНЫЙ СВЕТ'],
    ];
    const w = 170, h = rows.length * 11 + 10, x = Math.floor(view.w / 2 - w / 2), y = top + 48;
    ctx.fillStyle = 'rgba(14,6,30,0.94)'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgb(120,70,180)'; ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1); ctx.fillRect(x, y, 1, h); ctx.fillRect(x + w - 1, y, 1, h);
    rows.forEach(([c, label], i) => {
      ctx.fillStyle = `rgb(${c.join()})`; ctx.fillRect(x + 8, y + 7 + i * 11, 4, 4);
      drawText(ctx, label, x + 18, y + 6 + i * 11, { color: [230, 220, 250], align: 'left' });
    });
  }
}
