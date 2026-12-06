// The world: a finite 2D tile grid built once from the authored room graph (map.js).
// Tile y grows upward; y=0..4 is the hub's ground, the street surface is y=4, the catacombs are y<0.
import { makeRng, fbm } from './rng.js';
import { ROOMS, START, skyCell } from './map.js';
import { fillHub } from './zones/hub.js';
import { fillCatacombs } from './zones/catacombs.js';
import { fillRoofs } from './zones/roofs.js';
import { fillClock } from './zones/clock.js';
import { fillCrystal } from './zones/crystal.js';
import { fillLighthouse } from './zones/lighthouse.js';
import { RESIDENTS, ECHOES } from './story.js';

export const CELL_W = 36;
export const CELL_H = 40;
export const INSET = 2;          // rock between a room's cell edge and its interior
export const GROUND_TOP = 4;     // street surface row

export const TILE = {
  AIR: 0, STONE: 1, DIRT: 2, BRICK: 3, WOOD: 4, ROOF_A: 5, ROOF_B: 6, ROOF_C: 7, COBBLE: 8,
  WATER: 9, PLANK: 10, BONE: 11, SLATE: 12, COPPER: 13, THORN: 14, WEB: 15, VOID: 16, BRASS: 17, GHOST: 18, CRYSTAL: 19, MARBLE: 20,
};
export const WALL = {
  NONE: 0, STONE: 1, DIRT: 2, PLANK: 3, BRICK: 4, PLASTER_A: 5, PLASTER_B: 6, PLASTER_C: 7, TIMBER: 8, CRYPT: 9, ATTIC: 10, GEAR: 11, GEODE: 12, MARBLE: 13,
};
export const LANTERN_COLORS = ['amber', 'cyan', 'pink', 'lime'];

export const isSolid = (t) => (t >= 1 && t <= 8) || (t >= 10 && t <= 20);
// tiles the pink flame burns away
export const isBurnable = (t) => t === 14 || t === 15;
// gate tiles that carving must not remove: planks, thorns/webs, ghost walls, the sealed door
const isGate = (t) => t === 10 || t === 14 || t === 15 || t === 16 || t === 18;


export class World {
  constructor(seed = 1) {
    this.seed = seed;
    this.version = 0; this.dirty = [];
    this.lanterns = []; this.sleepers = []; this.echoes = []; this.homes = []; this.decor = []; this.spawns = []; this.items = []; this.npcs = []; this.gates = [];
    this.portals = []; this.trials = []; this.merchants = []; // Star Gates, trial altars, merchants' stalls
    this.winds = []; this.pendulums = []; // {x0,y0,x1,y1 tiles, fx,fy px/s^2, wall}: streams carry the flame, walls only a dash crosses
    const cxs = ROOMS.flatMap(r => [r.cx, r.cx + r.w - 1]), cys = ROOMS.flatMap(r => [r.cy, r.cy + r.h - 1]);
    this.cxMin = Math.min(...cxs); this.cyMin = Math.min(...cys);
    this.cols = Math.max(...cxs) - this.cxMin + 1; this.rowsN = Math.max(...cys) - this.cyMin + 1;
    this.W = this.cols * CELL_W; this.H = this.rowsN * CELL_H;
    this.xMin = this.cxMin * CELL_W; this.yMin = this.cyMin * CELL_H;
    this.fg = new Uint8Array(this.W * this.H); this.wall = new Uint8Array(this.W * this.H);
    this.rng = makeRng(seed * 7919 + 13);
    this.rooms = ROOMS.map(r => ({
      ...r,
      X0: r.cx * CELL_W, X1: (r.cx + r.w) * CELL_W - 1, Y0: r.cy * CELL_H, Y1: (r.cy + r.h) * CELL_H - 1,
      x0: r.cx * CELL_W + INSET, x1: (r.cx + r.w) * CELL_W - 1 - INSET,
      y0: r.cy * CELL_H + INSET, y1: (r.cy + r.h) * CELL_H - 1 - INSET,
      exitPts: [], gatedIn: false,
    }));
    this.byId = Object.fromEntries(this.rooms.map(r => [r.id, r]));
    this._build();
  }

  // ---- access ----
  inside(x, y) { return x >= 0 && x < this.W && y >= this.yMin && y < this.yMin + this.H; }
  idx(x, y) { return (y - this.yMin) * this.W + x; }
  get(x, y) { return this.inside(x, y) ? this.fg[this.idx(x, y)] : TILE.STONE; }
  getWall(x, y) { return this.inside(x, y) ? this.wall[this.idx(x, y)] : WALL.STONE; }
  set(x, y, t) { if (this.inside(x, y)) { this.fg[this.idx(x, y)] = t; this.version++; this.dirty.push(x, y); } }
  setWall(x, y, w) { if (this.inside(x, y)) this.wall[this.idx(x, y)] = w; }
  roomAt(x, y) { return this.rooms.find(r => x >= r.X0 && x <= r.X1 && y >= r.Y0 && y <= r.Y1) || null; }
  windAt(x, y) { // tile coords -> winds containing that tile
    let out = null;
    for (const w of this.winds) if (x >= w.x0 && x <= w.x1 && y >= w.y0 && y <= w.y1) (out || (out = [])).push(w);
    return out;
  }
  chunkKey(cx, cy) { return cx + ',' + cy; }
  chunkOf(x, y) { return [Math.floor(x / CELL_W), Math.floor(y / CELL_H)]; }

  // ---- generation ----
  _build() {
    const S = this.seed;
    // base: sky above the ground, rock below, ragged cliffs at both world edges;
    // cells without a room are rock (edges jittered so cliffs look natural), or empty sky above the hub
    const cells = new Set(this.rooms.flatMap(r => { const o = []; for (let i = 0; i < r.w; i++) for (let j = 0; j < r.h; j++) o.push((r.cx + i) + ',' + (r.cy + j)); return o; }));
    const rockCell = (cx, cy) => !cells.has(cx + ',' + cy) && !skyCell(cx, cy);
    for (let y = this.yMin; y < this.yMin + this.H; y++) for (let x = 0; x < this.W; x++) {
      const n = fbm(S + 31, x / 6, y / 6, 3);
      const cliffL = 1 + Math.floor(fbm(S + 1, 0.5, y / 9, 3) * 5), cliffR = this.W - 2 - Math.floor(fbm(S + 2, 0.5, y / 9, 3) * 5);
      const jx = Math.round((fbm(S + 71, x / 7, y / 7, 2) - 0.5) * 12), jy = Math.round((fbm(S + 72, x / 7, y / 7, 2) - 0.5) * 12);
      const ccx = Math.floor((x + jx) / CELL_W), ccy = Math.floor((y + jy) / CELL_H);
      const rock = y <= GROUND_TOP || x < cliffL || x > cliffR || (y > GROUND_TOP + 6 && rockCell(ccx, ccy)) || rockCell(Math.floor(x / CELL_W), Math.floor(y / CELL_H));
      const i = this.idx(x, y);
      if (rock) { this.fg[i] = n > 0.58 ? TILE.DIRT : TILE.STONE; this.wall[i] = n > 0.58 ? WALL.DIRT : WALL.STONE; }
      else if (skyCell(Math.floor(x / CELL_W), Math.floor(y / CELL_H))) this.fg[i] = TILE.VOID;
    }
    // open exits merge neighbouring rooms into one space: extend the lower/left room's interior
    for (const r of this.rooms) for (const e of r.exits || []) if (e.open) {
      const o = this.byId[e.to];
      if (o.cx >= r.cx + r.w) { r.x1 = o.x0 - 1; } else if (o.cy >= r.cy + r.h) { r.y1 = o.y0 - 1; }
    }
    for (const r of this.rooms) for (const e of r.exits || []) if (e.gate) this.byId[e.to].gatedIn = true;
    // zone fill
    for (const r of this.rooms) {
      const rng = makeRng(S * 131 + hashStr(r.id));
      ({ hub: fillHub, catacombs: fillCatacombs, roofs: fillRoofs, clock: fillClock, crystal: fillCrystal, lighthouse: fillLighthouse })[r.zone](this, r, rng);
    }
    // exits
    for (const r of this.rooms) for (const e of r.exits || []) if (!e.open) this._carveExit(r, this.byId[e.to], e.gate);
    // guaranteed routes inside catacomb rooms: every exit joined to the room's anchor
    for (const r of this.rooms) if (r.zone !== 'hub') {
      const rng = makeRng(S * 17 + hashStr(r.id));
      for (const p of r.exitPts) this._worm(r, p, r.anchor, rng);
    }
    // flooded rooms fill with water up to their flood line after all the carving
    for (const r of this.rooms) if (r.flood) for (let y = r.y0; y <= r.floodLine; y++) for (let x = r.x0; x <= r.x1; x++) if (this.get(x, y) === TILE.AIR) this.fg[this.idx(x, y)] = TILE.WATER;
    for (const r of this.rooms) this._content(r);
    this._residents();
    this._settle();
    this.start = { x: this.npcs[0].x + 4, y: GROUND_TOP + 3 };
    for (const r of this.rooms) {
      const rng = makeRng(S * 53 + hashStr(r.id));
      decorate(this, r, rng);
    }
    this.version = 0; this.dirty = [];
  }

  // tunnel 5 tiles wide through the rock between two neighbouring rooms
  _carveExit(a, b, gate) {
    const rng = this.rng, tiles = [];
    const horiz = b.cx >= a.cx + a.w || a.cx >= b.cx + b.w;
    const zoneWall = (r) => r.zone === 'hub' ? WALL.STONE : r.zone === 'roofs' ? WALL.ATTIC : r.zone === 'clock' ? WALL.GEAR : r.zone === 'crystal' ? WALL.GEODE : r.zone === 'lighthouse' ? WALL.MARBLE : WALL.CRYPT;
    const wallOf = (x, y) => y < 0 ? WALL.CRYPT : (a.zone === 'crystal' || b.zone === 'crystal') ? WALL.GEODE : (a.zone === 'lighthouse' || b.zone === 'lighthouse') ? WALL.MARBLE : (a.zone === 'clock' || b.zone === 'clock') ? WALL.GEAR : (a.zone === 'roofs' || b.zone === 'roofs') ? WALL.ATTIC : zoneWall(a);
    if (horiz) {
      const [L, R] = b.cx >= a.cx + a.w ? [a, b] : [b, a];
      const lo = Math.max(L.y0, R.y0) + 4, hi = Math.min(L.y1, R.y1) - 9;
      const wl = Math.max(lo, (L.water || R.water) ? Math.max(L.y0, R.y0) + 10 : lo);
      const yc = L.doorY ?? R.doorY ?? wl + Math.floor(rng() * Math.max(1, hi - wl));
      for (let x = L.x1 - 1; x <= R.x0 + 1; x++) for (let y = yc; y < yc + 5; y++) tiles.push([x, y]);
      L.exitPts.push({ x: L.x1 - 2, y: yc + 2 }); R.exitPts.push({ x: R.x0 + 2, y: yc + 2 });
    } else {
      const [D, U] = b.cy >= a.cy + a.h ? [a, b] : [b, a];
      const lo = Math.max(D.x0, U.x0) + 4, hi = Math.min(D.x1, U.x1) - 9;
      const xc = lo + Math.floor(rng() * Math.max(1, hi - lo));
      let top = U.y0 + 1;
      if (U.zone === 'hub') { top = GROUND_TOP; while (isSolid(this.get(xc + 2, top + 1)) && top < U.y1) top++; }
      for (let y = D.y1 - 1; y <= top; y++) for (let x = xc; x < xc + 5; x++) tiles.push([x, y]);
      D.exitPts.push({ x: xc + 2, y: D.y1 - 2 }); U.exitPts.push({ x: xc + 2, y: Math.min(top, U.y0 + 2) });
      if (U.zone === 'hub') this.decor.push({ kind: 'well', x: xc - 1, y: top + 1, w: 7, v: 0 });
    }
    // solid tiles of the tunnel become air, or planks nearest the declaring room for a gate
    const solidTiles = tiles.filter(([x, y]) => isSolid(this.get(x, y)));
    const gateSet = new Set();
    const dist = ([x, y]) => horiz ? Math.min(Math.abs(x - a.x1), Math.abs(x - a.x0))
      : a.zone === 'hub' ? GROUND_TOP - y : Math.min(Math.abs(y - a.y1), Math.abs(y - a.y0));
    if (gate === 'dash' || gate === 'flame' || gate === 'ghost' || gate === 'seal' || gate === 'trial') {
      const keys = [...new Set(solidTiles.map(dist))].sort((p, q) => p - q).slice(0, 3);
      for (const t of solidTiles) if (keys.includes(dist(t))) gateSet.add(t);
      this.gates.push({ from: a.id, to: b.id, kind: gate, tiles: [...gateSet], zone: b.zone });
    } else if (gate === 'wind') {
      // a curtain of wind three tiles thick across the tunnel, blowing back toward a
      const keys = [...new Set(tiles.map(dist))].sort((p, q) => p - q).slice(1, 4);
      const band = tiles.filter(t => keys.includes(dist(t)));
      const xs = band.map(t => t[0]), ys = band.map(t => t[1]);
      const away = horiz ? Math.sign((b.x0 + b.x1) - (a.x0 + a.x1)) : Math.sign((b.y0 + b.y1) - (a.y0 + a.y1));
      const w = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), fx: horiz ? -away * 1500 : 0, fy: horiz ? 0 : away * 1500, wall: true };
      this.winds.push(w);
      this.gates.push({ from: a.id, to: b.id, kind: 'wind', tiles: band, wind: w });
    }
    const gateTile = gate === 'flame' ? (a.zone === 'catacombs' || b.zone === 'catacombs' ? TILE.WEB : TILE.THORN) : gate === 'ghost' ? TILE.GHOST : gate === 'seal' || gate === 'trial' ? TILE.VOID : TILE.PLANK;
    for (const t of tiles) {
      const [x, y] = t;
      if (gateSet.has(t)) { this.fg[this.idx(x, y)] = gateTile; this.wall[this.idx(x, y)] = gate === 'dash' ? WALL.PLANK : wallOf(x, y); }
      else if (isSolid(this.get(x, y)) || this.get(x, y) === TILE.WATER) {
        this.fg[this.idx(x, y)] = TILE.AIR;
        if (this.getWall(x, y) === WALL.NONE || y <= GROUND_TOP) this.wall[this.idx(x, y)] = wallOf(x, y);
      }
    }
  }

  // meandering 4-wide carve from p to q inside room r (kept above the water line)
  _worm(r, p, q, rng) {
    let x = p.x, y = p.y, guard = 0;
    // above the water line, unless the exit itself lies below it (then the way down stays flooded)
    const minY = r.water ? Math.min(r.waterLine + 2, p.y) : r.y0 + 2;
    while ((Math.abs(x - q.x) > 1 || Math.abs(y - q.y) > 1) && guard++ < 600) {
      const dx = q.x - x, dy = q.y - y;
      if (rng() < 0.25) { x += rng() < 0.5 ? 1 : -1; } else if (Math.abs(dx) > Math.abs(dy) ? rng() < 0.8 : rng() < 0.2) x += Math.sign(dx); else y += Math.sign(dy);
      x = Math.max(r.x0 + 2, Math.min(r.x1 - 2, x)); y = Math.max(minY, Math.min(r.y1 - 2, y));
      for (let j = -2; j <= 1; j++) for (let i = -2; i <= 1; i++) {
        const t = this.get(x + i, y + j);
        if (isSolid(t) && !isGate(t) || t === TILE.WATER) this.fg[this.idx(x + i, y + j)] = r.water && y + j <= r.waterLine ? TILE.WATER : TILE.AIR;
      }
    }
  }

  clear(x0, y0, x1, y1) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const t = this.get(x, y); if (!isGate(t)) this.fg[this.idx(x, y)] = TILE.AIR; }
  }

  floorBelow(x, y, minY) { while (y > minY && !isSolid(this.get(x, y - 1))) y--; return y; }

  _content(r) {
    const c = r.content || {}, rng = makeRng(this.seed * 977 + hashStr(r.id));
    const ax = r.anchor ? r.anchor.x : Math.floor((r.x0 + r.x1) / 2);
    if (c.great && r.zone !== 'hub') {
      const minY = r.water ? r.waterLine + 1 : r.y0 + 1;
      const fy = Math.max(minY, this.floorBelow(ax, r.anchor.y, minY));
      this.clear(ax - 2, fy, ax + 2, fy + 5);
      const base = r.zone === 'roofs' ? TILE.COPPER : r.zone === 'clock' ? TILE.BRASS : r.zone === 'lighthouse' ? TILE.MARBLE : r.zone === 'crystal' ? TILE.CRYSTAL : TILE.STONE;
      for (let x = ax - 2; x <= ax + 2; x++) if (!isSolid(this.get(x, fy - 1))) { this.fg[this.idx(x, fy - 1)] = base; }
      this.lanterns.push({ x: ax, y: fy + 2, color: 'amber', lit: false, mount: 'great', t: rng() * 10, great: true, id: c.great, locked: !!c.boss });
    }
    // a spot on a floor near the anchor, cleared to a w x h box above it
    const spot = (dx, w, h, base) => {
      const minY = r.water ? r.waterLine + 1 : r.y0 + 1, x = Math.max(r.x0 + 3, Math.min(r.x1 - 3, ax + dx));
      const y = Math.max(minY, this.floorBelow(x, r.anchor.y + 2, minY));
      this.clear(x - (w >> 1), y, x + (w >> 1), y + h - 1);
      for (let i = x - (w >> 1); i <= x + (w >> 1); i++) if (!isSolid(this.get(i, y - 1))) this.fg[this.idx(i, y - 1)] = base;
      return { x, y };
    };
    const base = r.zone === 'roofs' ? TILE.SLATE : r.zone === 'clock' ? TILE.BRASS : r.zone === 'lighthouse' ? TILE.MARBLE : r.zone === 'crystal' ? TILE.CRYSTAL : TILE.STONE;
    if (c.portal && r.zone !== 'hub') {
      const s = spot(c.great ? -10 : -3, 7, 9, base);
      this.portals.push({ zone: r.zone, x: s.x, y: s.y, room: r.id });
      if (c.shop) { const m = spot(c.great ? 9 : 7, 5, 5, base); this.merchants.push({ id: c.shop, x: m.x, y: m.y, room: r.id }); }
    }
    if (c.trial) { const s = spot(c.trial === 'race' ? 0 : 6, 5, 6, base); this.trials.push({ id: r.zone, kind: c.trial, x: s.x, y: s.y, room: r.id }); }
    let qn = 0;
    for (const [kind, id] of c.items || []) {
      const quest = kind !== 'shard' && kind !== 'ember';
      const p = quest ? { x: Math.max(r.x0 + 3, Math.min(r.x1 - 3, ax + (qn++ % 2 ? 10 : -10))), y: r.anchor.y + 1 } : { x: ax + (rng() < 0.5 ? -4 : 4), y: r.anchor.y + 1 };
      this.clear(p.x - 1, p.y - 1, p.x + 1, p.y + 1);
      this.items.push({ kind, id, x: p.x, y: p.y, gated: r.gatedIn });
    }
    if (c.boss) this.spawns.push({ kind: 'boss', x: Math.floor((r.x0 + r.x1) / 2), y: Math.floor((r.y0 + r.y1) / 2), room: r.id });
    for (const [kind, n] of c.enemies || []) {
      let placed = 0, guard = 0;
      while (placed < n && guard++ < 400) {
        const x = r.x0 + 2 + Math.floor(rng() * (r.x1 - r.x0 - 4)), y = r.y0 + 2 + Math.floor(rng() * (r.y1 - r.y0 - 4));
        const grounded = ['crawler', 'spitter', 'guard', 'brute', 'mortar'].includes(kind);
        if (grounded ? !(isSolid(this.get(x, y - 1)) && this.open(x, y + 1, 1)) : !this.open(x, y, ['moth', 'cog', 'prism', 'bloat', 'geode', 'wraith', 'swooper', 'sentry', 'warden', 'mine'].includes(kind) ? 2 : 1)) continue;
        if (!grounded && this.windAt(x, y)) continue;
        if (r.water && y <= r.waterLine + 1) continue;
        if (Math.hypot(x - r.anchor.x, y - r.anchor.y) < 6 && c.great) continue;
        if (kind === 'moth') { // a moth swarm: five around one spot
          for (let k = 0; k < 5; k++) this.spawns.push({ kind, x: x + (k % 3) - 1, y: y + Math.floor(k / 3) - 1 + (k > 2 ? 1 : 0), room: r.id });
        } else this.spawns.push({ kind, x, y, room: r.id });
        if (kind === 'cog' && this.pendulums.some(p => p.room === r.id && Math.abs(p.x / 8 - x) < 6)) { this.spawns.pop(); continue; }
        placed++;
      }
    }
  }

  // carving (exits, worms, hollows) runs after the zones placed their props: anything that lost
  // what held it moves to the nearest spot with support, or goes
  _settle() {
    const sol = (x, y) => isSolid(this.get(x, y));
    const free = (x, y) => this.get(x, y) === TILE.AIR;
    const held = (x, y) => free(x, y) && (sol(x, y + 1) || sol(x - 1, y) || sol(x + 1, y));
    const gate = new Set(this.gates.flatMap(g => g.tiles.map(([x, y]) => x + ',' + y)));
    const keep = [];
    for (const l of this.lanterns) {
      if (l.great || l.mount !== 'tile') { keep.push(l); continue; }
      const br = this.decor.find(d => d.kind === 'bracket' && d.x === l.x && d.y === l.y);
      let spot = held(l.x, l.y) ? [l.x, l.y] : null;
      if (!spot) {
        const room = this.roomAt(l.x, l.y);
        for (let rad = 1; rad <= 8 && !spot; rad++) for (let dy = -rad; dy <= rad && !spot; dy++) for (let dx = -rad; dx <= rad; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
          const x = l.x + dx, y = l.y + dy;
          if (!held(x, y) || gate.has(x + ',' + y) || this.roomAt(x, y) !== room) continue;
          if (this.lanterns.some(o => o !== l && Math.abs(o.x - x) + Math.abs(o.y - y) < 4)) continue;
          spot = [x, y]; break;
        }
      }
      if (!spot) { if (br) this.decor.splice(this.decor.indexOf(br), 1); continue; }
      [l.x, l.y] = spot; keep.push(l);
      const side = sol(l.x - 1, l.y) ? 0 : sol(l.x + 1, l.y) ? 1 : -1;
      if (side < 0) { if (br) this.decor.splice(this.decor.indexOf(br), 1); } // hangs from above
      else if (br) { br.x = l.x; br.y = l.y; br.side = side; }
      else this.decor.push({ kind: 'bracket', x: l.x, y: l.y, v: 0.5, side });
    }
    this.lanterns = keep;
    // the upper town's terraces stand on tall timber stilts down to whatever is below
    for (const d of this.decor) if (d.kind === 'supports' && this.roomAt(d.x, d.y)?.zone === 'hub') {
      let n = 0; while (n < 70 && !sol(d.x + 1, d.y - n) && !sol(d.x + d.w - 2, d.y - n)) n++;
      d.len = n; d.span = n + 2;
    }
    this.decor = this.decor.filter(d => {
      if (d.kind === 'spire') return sol(d.x, d.up ? d.y - 1 : d.y + 1) && sol(d.x + 1, d.up ? d.y - 1 : d.y + 1);
      if (d.kind === 'pigeon') return sol(d.x, d.y - 1);
      return true;
    });
  }

  // residents asleep in the dark: on a floor beside the room's anchor (in the hub's upper rooms, on a
  // terrace); and the doors of the Lower Town they return to once woken
  _residents() {
    for (const R of RESIDENTS) {
      const r = this.byId[R.room];
      let x = r.anchor.x + R.at, y;
      if (r.zone === 'hub' && r.cy > 0) { // a terrace plank with room to stand
        const spots = [];
        for (let yy = r.y0; yy <= r.y1; yy++) for (let xx = r.x0 + 2; xx <= r.x1 - 2; xx++)
          if (this.get(xx, yy) === TILE.WOOD && this.open(xx, yy + 2, 1)) spots.push([xx, yy + 1]);
        [x, y] = spots[Math.floor(spots.length / 2)] || [x, r.anchor.y];
      } else {
        const minY = r.water ? r.waterLine + 1 : r.y0 + 1;
        y = this.floorBelow(x, r.anchor.y, minY);
        this.clear(x - 1, y, x + 1, y + 2);
        if (!isSolid(this.get(x, y - 1))) this.fg[this.idx(x, y - 1)] = r.zone === 'roofs' ? TILE.SLATE : r.zone === 'clock' ? TILE.BRASS : TILE.STONE;
      }
      this.sleepers.push({ id: R.id, x, y, room: r.id });
    }
    // Lira's echoes stand on a floor too (only the ghost light shows them)
    for (const E of ECHOES) {
      const r = this.byId[E.room], x = r.anchor.x + E.at;
      const minY = r.water ? r.waterLine + 1 : r.y0 + 1;
      const y = r.zone === 'hub' ? this.floorBelow(x, r.anchor.y + 6, minY) : this.floorBelow(x, r.anchor.y, minY);
      this.clear(x - 1, y, x + 1, y + 2);
      this.echoes.push({ id: E.id, x, y, room: r.id });
    }
    const doors = this.decor.filter(d => d.kind === 'door' && this.roomAt(d.x, d.y)?.zone === 'hub').sort((a, b) => a.x - b.x);
    // homes nearest the square first, so the first woken stand where the player is
    const sq = this.npcs[0] ? this.npcs[0].x : 0;
    doors.sort((a, b) => Math.abs(a.x - sq) - Math.abs(b.x - sq));
    RESIDENTS.forEach((R, i) => { const d = doors[i % doors.length]; this.homes.push({ id: R.id, x: d.x + 3 + (i >= doors.length ? 2 : 0), y: d.y }); });
  }

  // AIR (not water) in a (2k+1)^2 box
  open(x, y, k) {
    for (let j = -k; j <= k; j++) for (let i = -k; i <= k; i++) if (this.get(x + i, y + j) !== TILE.AIR) return false;
    return true;
  }
}

export function hashStr(s) { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0) % 100000; }

// surface decoration shared by the zones: grass, flowers, mushrooms, crystals, vines
function decorate(w, r, rng) {
  const cat = r.zone === 'catacombs' || r.zone === 'crystal', cry = r.zone === 'crystal';
  if (r.zone === 'roofs') return decorateRoofs(w, r, rng);
  if (r.zone === 'clock' || r.zone === 'lighthouse') return;
  for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
    if (w.get(x, y) !== TILE.AIR) continue;
    const below = w.get(x, y - 1), above = w.get(x, y + 1);
    const used = w.lanterns.some(l => l.x === x && Math.abs(l.y - y) < 2) || w.items.some(i => i.x === x && Math.abs(i.y - y) < 2);
    if ((below === TILE.STONE || below === TILE.DIRT || below === TILE.BONE) && !used) {
      const q = rng();
      if (cat && q < (r.mushrooms ? 0.4 : 0.12)) w.decor.push({ kind: 'mushroom', x, y, v: rng(), hue: Math.floor(rng() * 3) });
      else if (!cat && q < 0.3) w.decor.push({ kind: 'flower', x, y, v: rng(), hue: Math.floor(rng() * 5) });
      else if (q < 0.55) w.decor.push({ kind: 'tuft', x, y, v: rng() });
    }
    const side = w.get(x - 1, y) === TILE.STONE ? 0 : w.get(x + 1, y) === TILE.STONE ? 1 : -1;
    if (side >= 0 && !isSolid(below) && rng() < (cry ? 0.2 : cat ? 0.06 : 0.03)) w.decor.push({ kind: 'crystal', x, y, v: rng(), side, hue: cry ? (rng() < 0.7 ? 0 : 1) : Math.floor(rng() * 3) });
    if ((above === TILE.STONE || above === TILE.DIRT || above === TILE.BONE) && rng() < 0.16) w.decor.push({ kind: 'vine', x, y, v: rng(), len: 2 + Math.floor(rng() * 5) });
  }
}

// rooftops: moss tufts and flowers on ledges, ivy hanging under eaves, no cave crystals
function decorateRoofs(w, r, rng) {
  for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
    if (w.get(x, y) !== TILE.AIR || w.windAt(x, y)) continue;
    const below = w.get(x, y - 1), above = w.get(x, y + 1);
    const used = w.lanterns.some(l => l.x === x && Math.abs(l.y - y) < 2) || w.items.some(i => i.x === x && Math.abs(i.y - y) < 2);
    if ((below === TILE.BRICK || below === TILE.SLATE || below === TILE.COPPER) && !used) {
      const q = rng();
      if (q < 0.1) w.decor.push({ kind: 'flower', x, y, v: rng(), hue: Math.floor(rng() * 5) });
      else if (q < 0.3) w.decor.push({ kind: 'tuft', x, y, v: rng() });
    }
    if ((above === TILE.BRICK || above === TILE.WOOD) && rng() < 0.08) w.decor.push({ kind: 'vine', x, y, v: rng(), len: 2 + Math.floor(rng() * 4) });
  }
}
