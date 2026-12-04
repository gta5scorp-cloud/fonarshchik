// The world: a finite 2D tile grid built once from the authored room graph (map.js).
// Tile y grows upward; y=0..4 is the hub's ground, the street surface is y=4, the catacombs are y<0.
import { makeRng, fbm } from './rng.js';
import { ROOMS, START } from './map.js';
import { fillHub } from './zones/hub.js';
import { fillCatacombs } from './zones/catacombs.js';

export const CELL_W = 36;
export const CELL_H = 40;
export const INSET = 2;          // rock between a room's cell edge and its interior
export const GROUND_TOP = 4;     // street surface row

export const TILE = {
  AIR: 0, STONE: 1, DIRT: 2, BRICK: 3, WOOD: 4, ROOF_A: 5, ROOF_B: 6, ROOF_C: 7, COBBLE: 8,
  WATER: 9, PLANK: 10, BONE: 11,
};
export const WALL = {
  NONE: 0, STONE: 1, DIRT: 2, PLANK: 3, BRICK: 4, PLASTER_A: 5, PLASTER_B: 6, PLASTER_C: 7, TIMBER: 8, CRYPT: 9,
};
export const LANTERN_COLORS = ['amber', 'cyan', 'pink', 'lime'];

export const isSolid = (t) => (t >= 1 && t <= 8) || t === 10 || t === 11;

export class World {
  constructor(seed = 1) {
    this.seed = seed;
    this.version = 0; this.dirty = [];
    this.lanterns = []; this.decor = []; this.spawns = []; this.items = []; this.npcs = []; this.gates = [];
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
  chunkKey(cx, cy) { return cx + ',' + cy; }
  chunkOf(x, y) { return [Math.floor(x / CELL_W), Math.floor(y / CELL_H)]; }

  // ---- generation ----
  _build() {
    const S = this.seed;
    // base: sky above the ground, rock below, ragged cliffs at both world edges
    for (let y = this.yMin; y < this.yMin + this.H; y++) for (let x = 0; x < this.W; x++) {
      const n = fbm(S + 31, x / 6, y / 6, 3);
      const cliffL = 1 + Math.floor(fbm(S + 1, 0.5, y / 9, 3) * 5), cliffR = this.W - 2 - Math.floor(fbm(S + 2, 0.5, y / 9, 3) * 5);
      const rock = y <= GROUND_TOP || x < cliffL || x > cliffR;
      const i = this.idx(x, y);
      if (rock) { this.fg[i] = n > 0.58 ? TILE.DIRT : TILE.STONE; this.wall[i] = n > 0.58 ? WALL.DIRT : WALL.STONE; }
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
      (r.zone === 'hub' ? fillHub : fillCatacombs)(this, r, rng);
    }
    // exits
    for (const r of this.rooms) for (const e of r.exits || []) if (!e.open) this._carveExit(r, this.byId[e.to], e.gate);
    // guaranteed routes inside catacomb rooms: every exit joined to the room's anchor
    for (const r of this.rooms) if (r.zone === 'catacombs') {
      const rng = makeRng(S * 17 + hashStr(r.id));
      for (const p of r.exitPts) this._worm(r, p, r.anchor, rng);
    }
    for (const r of this.rooms) this._content(r);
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
    const zoneWall = (r) => r.zone === 'hub' ? WALL.STONE : WALL.CRYPT;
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
    if (gate) {
      const dist = ([x, y]) => horiz ? Math.min(Math.abs(x - a.x1), Math.abs(x - a.x0))
        : a.zone === 'hub' ? GROUND_TOP - y : Math.min(Math.abs(y - a.y1), Math.abs(y - a.y0));
      const keys = [...new Set(solidTiles.map(dist))].sort((p, q) => p - q).slice(0, 3);
      for (const t of solidTiles) if (keys.includes(dist(t))) gateSet.add(t);
      this.gates.push({ from: a.id, to: b.id, tiles: [...gateSet] });
    }
    for (const t of tiles) {
      const [x, y] = t;
      if (gateSet.has(t)) { this.fg[this.idx(x, y)] = TILE.PLANK; this.wall[this.idx(x, y)] = WALL.PLANK; }
      else if (isSolid(this.get(x, y)) || this.get(x, y) === TILE.WATER) {
        this.fg[this.idx(x, y)] = TILE.AIR;
        if (this.getWall(x, y) === WALL.NONE || y <= GROUND_TOP) this.wall[this.idx(x, y)] = zoneWall(y < 0 ? { zone: 'catacombs' } : a);
      }
    }
  }

  // meandering 4-wide carve from p to q inside room r (kept above the water line)
  _worm(r, p, q, rng) {
    let x = p.x, y = p.y, guard = 0;
    const minY = r.water ? r.waterLine + 2 : r.y0 + 2;
    while ((Math.abs(x - q.x) > 1 || Math.abs(y - q.y) > 1) && guard++ < 600) {
      const dx = q.x - x, dy = q.y - y;
      if (rng() < 0.25) { x += rng() < 0.5 ? 1 : -1; } else if (Math.abs(dx) > Math.abs(dy) ? rng() < 0.8 : rng() < 0.2) x += Math.sign(dx); else y += Math.sign(dy);
      x = Math.max(r.x0 + 2, Math.min(r.x1 - 2, x)); y = Math.max(minY, Math.min(r.y1 - 2, y));
      for (let j = -2; j <= 1; j++) for (let i = -2; i <= 1; i++) {
        const t = this.get(x + i, y + j);
        if (isSolid(t) && t !== TILE.PLANK || t === TILE.WATER) this.fg[this.idx(x + i, y + j)] = TILE.AIR;
      }
    }
  }

  clear(x0, y0, x1, y1) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (this.get(x, y) !== TILE.PLANK) this.fg[this.idx(x, y)] = TILE.AIR;
  }

  floorBelow(x, y, minY) { while (y > minY && !isSolid(this.get(x, y - 1))) y--; return y; }

  _content(r) {
    const c = r.content || {}, rng = makeRng(this.seed * 977 + hashStr(r.id));
    const ax = r.anchor ? r.anchor.x : Math.floor((r.x0 + r.x1) / 2);
    if (c.great && r.zone !== 'hub') {
      const minY = r.water ? r.waterLine + 1 : r.y0 + 1;
      const fy = Math.max(minY, this.floorBelow(ax, r.anchor.y, minY));
      this.clear(ax - 2, fy, ax + 2, fy + 5);
      for (let x = ax - 2; x <= ax + 2; x++) if (!isSolid(this.get(x, fy - 1))) { this.fg[this.idx(x, fy - 1)] = TILE.STONE; }
      this.lanterns.push({ x: ax, y: fy + 2, color: 'amber', lit: false, mount: 'great', t: rng() * 10, great: true, id: c.great, locked: !!c.boss });
    }
    for (const [kind, id] of c.items || []) {
      const p = { x: ax + (rng() < 0.5 ? -4 : 4), y: r.anchor.y + 1 };
      this.clear(p.x - 1, p.y - 1, p.x + 1, p.y + 1);
      this.items.push({ kind, id, x: p.x, y: p.y, gated: r.gatedIn });
    }
    if (c.boss) this.spawns.push({ kind: 'boss', x: Math.floor((r.x0 + r.x1) / 2), y: Math.floor((r.y0 + r.y1) / 2), room: r.id });
    for (const [kind, n] of c.enemies || []) {
      let placed = 0, guard = 0;
      while (placed < n && guard++ < 400) {
        const x = r.x0 + 2 + Math.floor(rng() * (r.x1 - r.x0 - 4)), y = r.y0 + 2 + Math.floor(rng() * (r.y1 - r.y0 - 4));
        const grounded = kind === 'crawler' || kind === 'spitter';
        if (grounded ? !(isSolid(this.get(x, y - 1)) && this.open(x, y + 1, 1)) : !this.open(x, y, 1)) continue;
        if (r.water && y <= r.waterLine + 1) continue;
        if (Math.hypot(x - r.anchor.x, y - r.anchor.y) < 6 && c.great) continue;
        this.spawns.push({ kind, x, y, room: r.id }); placed++;
      }
    }
  }

  // AIR (not water) in a (2k+1)^2 box
  open(x, y, k) {
    for (let j = -k; j <= k; j++) for (let i = -k; i <= k; i++) if (this.get(x + i, y + j) !== TILE.AIR) return false;
    return true;
  }
}

export function hashStr(s) { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0) % 100000; }

// surface decoration shared by both zones: grass, flowers, mushrooms, crystals, vines
function decorate(w, r, rng) {
  const cat = r.zone === 'catacombs';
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
    if (side >= 0 && !isSolid(below) && rng() < (cat ? 0.06 : 0.03)) w.decor.push({ kind: 'crystal', x, y, v: rng(), side, hue: Math.floor(rng() * 3) });
    if ((above === TILE.STONE || above === TILE.DIRT || above === TILE.BONE) && rng() < 0.16) w.decor.push({ kind: 'vine', x, y, v: rng(), len: 2 + Math.floor(rng() * 5) });
  }
}
