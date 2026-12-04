// World grid: vertical canyon city. Tile y grows upward, y=0 is the street, y<0 is ground.
import { makeRng, fbm } from './rng.js';

export const WORLD_W = 36;
export const CHUNK_H = 48;

export const TILE = {
  AIR: 0, STONE: 1, DIRT: 2, BRICK: 3, WOOD: 4, ROOF_A: 5, ROOF_B: 6, ROOF_C: 7, COBBLE: 8,
};
export const WALL = {
  NONE: 0, STONE: 1, DIRT: 2, PLANK: 3, BRICK: 4, PLASTER_A: 5, PLASTER_B: 6, PLASTER_C: 7, TIMBER: 8,
};
export const LANTERN_COLORS = ['amber', 'cyan', 'pink', 'lime'];

export const isSolid = (t) => t >= 1 && t <= 8;

export class World {
  constructor(seed) {
    this.seed = seed;
    this.chunks = new Map();
    this.lanterns = [];
    this.decor = [];
    this.version = 0; // bumps when chunks change
  }

  edgeL(y) { return 2 + Math.floor(fbm(this.seed * 7 + 1, 0.5, y / 15, 3) * 11); }
  edgeR(y) {
    let l = this.edgeL(y);
    let r = WORLD_W - 2 - Math.floor(fbm(this.seed * 7 + 2, 0.5, y / 15, 3) * 11);
    if (r - l < 15) r = l + 15;
    return Math.min(r, WORLD_W - 1);
  }

  chunkOf(y) { return Math.floor(y / CHUNK_H); }

  get(x, y) {
    if (x < 0 || x >= WORLD_W) return TILE.STONE;
    const ch = this.chunks.get(this.chunkOf(y));
    if (!ch) return y < 0 ? TILE.STONE : TILE.AIR;
    return ch.fg[(y - ch.base) * WORLD_W + x];
  }

  getWall(x, y) {
    if (x < 0 || x >= WORLD_W) return WALL.STONE;
    const ch = this.chunks.get(this.chunkOf(y));
    if (!ch) return WALL.STONE;
    return ch.wall[(y - ch.base) * WORLD_W + x];
  }

  ensure(yTop) {
    const top = this.chunkOf(yTop);
    for (let c = -1; c <= top; c++) if (!this.chunks.has(c)) this._generate(c);
  }

  unloadBelow(y) {
    for (const c of [...this.chunks.keys()]) {
      if ((c + 2) * CHUNK_H <= y) { this.chunks.delete(c); this.version++; }
    }
    this.lanterns = this.lanterns.filter(l => this.chunks.has(this.chunkOf(l.y)));
    this.decor = this.decor.filter(d => this.chunks.has(this.chunkOf(d.y)));
  }

  _generate(c) {
    const base = c * CHUNK_H;
    const ch = { c, base, fg: new Uint8Array(WORLD_W * CHUNK_H), wall: new Uint8Array(WORLD_W * CHUNK_H) };
    this.chunks.set(c, ch);
    this.version++;
    const rng = makeRng(this.seed * 1009 + c * 7919 + 17);
    const inChunk = (y) => y >= base && y < base + CHUNK_H;
    const set = (x, y, t) => { if (x >= 0 && x < WORLD_W && inChunk(y)) ch.fg[(y - base) * WORLD_W + x] = t; };
    const setW = (x, y, t) => { if (x >= 0 && x < WORLD_W && inChunk(y)) ch.wall[(y - base) * WORLD_W + x] = t; };
    const get = (x, y) => (x < 0 || x >= WORLD_W) ? TILE.STONE : inChunk(y) ? ch.fg[(y - base) * WORLD_W + x] : this.get(x, y);
    const S = this.seed;

    // --- terrain: cliffs, alcoves, ground ---
    for (let y = base; y < base + CHUNK_H; y++) {
      const L = this.edgeL(y), R = this.edgeR(y);
      for (let x = 0; x < WORLD_W; x++) {
        const depth = x < L ? L - x : x >= R ? x - R + 1 : 0;
        const ground = y < 0;
        const n = fbm(S + 31, x / 5, y / 5, 3);
        if (depth > 0 || ground) {
          let t = n > 0.57 ? TILE.DIRT : TILE.STONE;
          if (ground && y >= -4 && depth === 0) t = y === -1 ? TILE.COBBLE : TILE.DIRT;
          const cave = fbm(S + 77, x / 4, y / 3.5, 3);
          if (!ground && depth >= 2 && depth <= 7 && cave > 0.66) t = TILE.AIR;
          set(x, y, t);
          setW(x, y, n > 0.57 ? WALL.DIRT : WALL.STONE);
        } else {
        }
      }
    }

    const lantern = (x, y, mount = 'tile') => {
      if (!inChunk(y) || isSolid(get(x, y))) return false;
      if (this.lanterns.some(l => l.x === x && l.y === y)) return false;
      this.lanterns.push({ x, y, color: LANTERN_COLORS[Math.floor(rng() * 4)], lit: true, mount, t: rng() * 10 });
      return true;
    };
    const decor = (kind, x, y, extra = {}) => { if (inChunk(y)) this.decor.push({ kind, x, y, v: rng(), ...extra }); };

    // --- houses ---
    const house = (side, fy, onGround, limitX = 0) => {
      const hh = 5 + Math.floor(rng() * 3);
      let hw = 7 + Math.floor(rng() * 4);
      let minL = 99, maxR = 0;
      for (let y = fy; y <= fy + hh + 5; y++) { minL = Math.min(minL, this.edgeL(y)); maxR = Math.max(maxR, this.edgeR(y)); }
      let minR = 99, maxL = 0;
      for (let y = fy; y <= fy + hh + 5; y++) { minR = Math.min(minR, this.edgeR(y)); maxL = Math.max(maxL, this.edgeL(y)); }
      let x0, x1;
      if (side === 0) { x0 = Math.max(0, minL - 2); x1 = x0 + hw; if (minR - x1 < 9) x1 = minR - 9; }
      else { x1 = Math.min(WORLD_W - 1, maxR + 1); x0 = x1 - hw; if (x0 - maxL < 9) x0 = maxL + 9; if (x0 < limitX) x0 = limitX; }
      if (x1 - x0 < 5) return null;
      const roof = TILE.ROOF_A + Math.floor(rng() * 3);
      const plaster = WALL.PLASTER_A + Math.floor(rng() * 3);
      const brickHouse = rng() < 0.3;
      // carve body
      for (let y = fy + 1; y <= fy + hh; y++) for (let x = x0; x <= x1; x++) {
        set(x, y, TILE.AIR);
        setW(x, y, brickHouse ? WALL.BRICK : plaster);
      }
      // floor slab (+ balcony)
      if (!onGround) {
        const bx0 = side === 0 ? x0 : x0 - 2, bx1 = side === 0 ? x1 + 2 : x1;
        for (let x = bx0; x <= bx1; x++) set(x, fy, TILE.WOOD);
        decor('rail', side === 0 ? x1 + 1 : x0 - 2, fy + 1, { w: 2 });
        decor('supports', x0, fy - 1, { w: x1 - x0 + 1, side });
      }
      // roof: stepped gable with eaves
      let r0 = x0 - 1, r1 = x1 + 1, ry = fy + hh + 1;
      while (r1 - r0 >= 1 && ry <= fy + hh + 5) {
        for (let x = r0; x <= r1; x++) set(x, ry, roof);
        r0++; r1--; ry++;
      }
      // chimney
      const cx = x0 + 1 + Math.floor(rng() * Math.max(1, hw - 2));
      let cy = fy + hh + 1; while (isSolid(get(cx, cy)) && cy < fy + hh + 7) cy++;
      set(cx, cy, TILE.BRICK); set(cx, cy + 1, TILE.BRICK); decor('chimney', cx, cy + 2);
      // windows & door
      const winY = fy + Math.max(2, hh - 3);
      const wins = [];
      for (let x = x0 + 1 + Math.floor(rng() * 2); x + 1 < x1; x += 3 + Math.floor(rng() * 2)) {
        wins.push(x); decor('window', x, winY, { lit: rng() < 0.8, hue: Math.floor(rng() * 4) });
      }
      decor('frame', x0, fy + 1, { x1, y1: fy + hh, brick: brickHouse, wins, winY });
      if (onGround) decor('door', side === 0 ? x1 - 3 : x0 + 2, fy + 1);
      else if (rng() < 0.7) decor('flowerbox', x0 + 2, winY - 1);
      if (rng() < 0.6) decor('sign', side === 0 ? x1 : x0, fy + hh - 1, { side });
      // lantern hanging from the eave on the open side
      const lx = side === 0 ? x1 + 1 : x0 - 1;
      lantern(lx, fy + hh) || lantern(lx, fy + hh - 1);
      return { top: Math.max(ry, cy + 2), x0, x1 };
    };

    const bridge = (by) => {
      const L = this.edgeL(by), R = this.edgeR(by);
      const gw = 4 + Math.floor(rng() * 2);
      const gx = L + 3 + Math.floor(rng() * Math.max(1, R - L - gw - 6));
      for (let x = L; x < R; x++) if (x < gx || x >= gx + gw) set(x, by, TILE.WOOD);
      decor('rope', L, by + 1, { x1: gx - 1 });
      decor('rope', gx + gw, by + 1, { x1: R - 1 });
      // posts with lanterns at both ends
      let a = L; while (isSolid(get(a, by + 1)) && a < gx - 1) a++;
      let b = R - 1; while (isSolid(get(b, by + 1)) && b > gx + gw) b--;
      lantern(a, by + 1); lantern(b, by + 1);
      // dangling lantern at a broken end
      lantern(rng() < 0.5 ? gx - 1 : gx + gw, by - 1);
      decor('broken', gx - 1, by); decor('broken', gx + gw, by, { flip: true });
    };

    // --- street (chunk 0) ---
    let y = base + 3;
    if (c === 0) {
      const a = house(0, -1, true);
      house(1, -1, true, a ? a.x1 + 9 : 0);
      const mid = Math.floor((this.edgeL(0) + this.edgeR(0)) / 2);
      decor('lamppost', mid - 4, 0); lantern(mid - 4, 3, 'post');
      decor('lamppost', mid + 4, 0); lantern(mid + 4, 3, 'post');
      y = base + 14;
    } else if (c < 0) {
      y = base + CHUNK_H; // ground only
    }
    let side = rng() < 0.5 ? 0 : 1;
    let k = 0;
    while (y < base + CHUNK_H - 15) {
      if (k % 3 === 2) { bridge(y); y += 4 + Math.floor(rng() * 2); }
      else {
        if (rng() < 0.55) decor('garland', 0, y - 1, { sag: 1 + rng() * 2.5 });
        const h = house(side, y, false); side = 1 - side; y = (h ? h.top : y + 6) + 2 + Math.floor(rng() * 2); }
      k++;
    }

    // --- cliff lanterns on brackets until the chunk has enough ---
    let guard = 0;
    const count = () => this.lanterns.filter(l => this.chunkOf(l.y) === c).length;
    while (c >= 0 && count() < 7 && guard++ < 80) {
      const ly = base + 2 + Math.floor(rng() * (CHUNK_H - 4));
      const left = rng() < 0.5;
      let x = left ? this.edgeL(ly) : this.edgeR(ly) - 1;
      if (left) { while (x < WORLD_W - 1 && isSolid(get(x, ly))) x++; if (isSolid(get(x - 1, ly))) lantern(x, ly) && decor('bracket', x, ly, { side: 0 }); }
      else { while (x > 0 && isSolid(get(x, ly))) x--; if (isSolid(get(x + 1, ly))) lantern(x, ly) && decor('bracket', x, ly, { side: 1 }); }
    }

    // --- surface decoration: grass tufts, flowers, vines, mushrooms ---
    if (c >= 0) for (let yy = base; yy < base + CHUNK_H; yy++) for (let x = 0; x < WORLD_W; x++) {
      if (get(x, yy) !== TILE.AIR) continue;
      const below = get(x, yy - 1), above = get(x, yy + 1);
      const inAlcove = ch.wall[(yy - base) * WORLD_W + x] === WALL.STONE && isSolid(get(x - 1, yy)) !== isSolid(get(x + 1, yy)) || (isSolid(get(x - 1, yy)) && isSolid(get(x + 1, yy)));
      if ((below === TILE.STONE || below === TILE.DIRT) && !this.lanterns.some(l => l.x === x && l.y === yy)) {
        const r = rng();
        if (inAlcove && r < 0.45) decor('mushroom', x, yy, { hue: Math.floor(rng() * 3) });
        else if (r < 0.35) decor('flower', x, yy, { hue: Math.floor(rng() * 5) });
        else if (r < 0.6) decor('tuft', x, yy);
      }
      const sideRock = get(x - 1, yy) === TILE.STONE ? 0 : get(x + 1, yy) === TILE.STONE ? 1 : -1;
      if (sideRock >= 0 && !isSolid(below) && rng() < 0.05) decor('crystal', x, yy, { side: sideRock, hue: Math.floor(rng() * 3) });
      if (isSolid(above) && above !== TILE.ROOF_A && above !== TILE.ROOF_B && above !== TILE.ROOF_C && rng() < 0.18) {
        decor('vine', x, yy, { len: 2 + Math.floor(rng() * 4) });
      }
    }
  }
}
