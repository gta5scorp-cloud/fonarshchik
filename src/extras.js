// Small things that make the world feel alive and the fight readable: clay urns, the fleeing wisp,
// the fury aura of elite shadows, critters that scatter from the flame, arrows at the screen edge.
import { TILE, isSolid } from './world.js';

const TS = 8;
const URN = { // dark, body, light, band
  catacombs: ['rgb(70,40,40)', 'rgb(140,82,62)', 'rgb(196,130,96)', 'rgb(220,180,110)'],
  roofs: ['rgb(60,50,80)', 'rgb(110,96,150)', 'rgb(170,156,210)', 'rgb(240,200,120)'],
  clock: ['rgb(70,52,30)', 'rgb(150,112,60)', 'rgb(210,170,100)', 'rgb(250,220,140)'],
  crystal: ['rgb(30,50,80)', 'rgb(60,110,150)', 'rgb(120,190,220)', 'rgb(220,240,255)'],
  lighthouse: ['rgb(50,50,70)', 'rgb(110,110,130)', 'rgb(180,180,196)', 'rgb(240,210,130)'],
};
const SHAPES = [[2, 3, 3, 3, 2, 1, 2], [2, 2, 3, 3, 2, 1, 1, 2], [3, 3, 3, 3, 3, 2]];

export function drawUrn(c, u, cm, t) {
  const P = URN[u.zone] || URN.catacombs, rows = SHAPES[u.v % 3];
  const jig = u.flash > 0 ? (Math.floor(t * 60) % 2 ? 1 : -1) : 0;
  const x = Math.round(u.x - cm.x) + jig, b = Math.round(u.y - cm.y) + 3;
  rows.forEach((hw, i) => {
    const y = b - 1 - i;
    c.fillStyle = i === 2 ? P[3] : P[1]; c.fillRect(x - hw, y, hw * 2 + 1, 1);
    c.fillStyle = P[0]; c.fillRect(x - hw, y, 1, 1); c.fillRect(x + hw, y, 1, 1);
    if (i > 0 && i < rows.length - 2) { c.fillStyle = P[2]; c.fillRect(x - hw + 1, y, 1, 1); }
  });
  c.fillStyle = P[0]; c.fillRect(x - 1, b - rows.length, 3, 1); // the mouth
  c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(x - rows[0] - 1, b, rows[0] * 2 + 3, 1); // its shadow
}

// Блуждающий огонёк: a cool white-blue flame with fluttering tongues
export function drawWisp(c, w, cm, t) {
  const x = Math.round(w.x - cm.x), y = Math.round(w.y - cm.y), fade = Math.min(1, w.t * 3, (16 - w.t) / 2);
  const fl = Math.floor(t * 14) % 3;
  c.fillStyle = `rgba(110,200,255,${0.45 * fade})`; c.fillRect(x - 3, y - 2, 7, 5); c.fillRect(x - 2, y - 4 - fl, 5, 3);
  c.fillStyle = `rgba(190,240,255,${0.9 * fade})`; c.fillRect(x - 2, y - 1, 5, 3); c.fillRect(x - 1, y - 3 - (fl === 1 ? 1 : 0), 3, 2);
  c.fillStyle = `rgba(255,255,255,${fade})`; c.fillRect(x - 1, y - 1, 3, 2); c.fillRect(x, y - 3, 1, 1);
  // two little eyes, wide with fright
  c.fillStyle = `rgba(30,60,120,${fade})`; c.fillRect(x - 1, y, 1, 1); c.fillRect(x + 1, y, 1, 1);
}

// a fury aura round an elite shadow: red motes circling and a flicker of flame above it
export function drawElite(c, e, cm, t) {
  const x = e.x - cm.x, y = e.y - cm.y, R = (e.r || 4) + 3;
  for (let k = 0; k < 10; k++) {
    const a = t * 2.4 + k * 0.628 + e.hx * 0.1, rr = R + Math.sin(t * 6 + k) * 0.8;
    c.fillStyle = k % 3 === 0 ? 'rgba(255,220,160,0.9)' : 'rgba(255,60,70,0.7)';
    c.fillRect(Math.round(x + Math.cos(a) * rr), Math.round(y + Math.sin(a) * rr), 1, 1);
  }
  const f = Math.floor(t * 10) % 2, cx = Math.round(x), cy = Math.round(y - R - 3 - f);
  // a little sign over its head tells what kind of fury it carries
  const px = (dx, dy, col) => { c.fillStyle = col; c.fillRect(cx + dx, cy + dy, 1, 1); };
  if (e.affix === 'swift') { for (const [dx, dy] of [[-2, -1], [-1, 0], [0, 1], [1, 0], [2, -1]]) px(dx, dy, 'rgba(255,240,120,0.95)'); px(0, -1, 'rgba(255,240,120,0.95)'); } // a chevron
  else if (e.affix === 'warded') { for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [0, 1]]) px(dx, dy, 'rgba(140,220,255,0.95)'); } // a shield
  else if (e.affix === 'volatile') { px(0, -1, 'rgba(255,250,200,1)'); for (const [dx, dy] of [[-1, 0], [0, 0], [1, 0], [0, 1]]) px(dx, dy, f ? 'rgba(255,90,40,1)' : 'rgba(255,170,60,1)'); } // a fuse
  else if (e.affix === 'brood') { for (const [dx, dy] of [[-2, 0], [0, -1], [2, 0]]) px(dx, dy, 'rgba(200,150,255,0.95)'); } // three seeds
  else { c.fillStyle = 'rgba(255,90,80,0.85)'; c.fillRect(cx - 1, cy + 1, 3, 2); c.fillStyle = 'rgba(255,230,180,0.9)'; c.fillRect(cx, cy + 1, 1, 1); }
}

// critters: bats under the catacomb ceilings, birds on the roofs, mice in the clockwork. They flee.
export class Critters {
  constructor(rng = Math.random) { this.list = []; this.rng = rng; }
  clear() { this.list.length = 0; }
  update(dt, world, cam, view, p, zone) {
    const R = this.rng, L = this.list;
    const kind = { catacombs: 'bat', crystal: 'bat', roofs: 'bird', hub: 'bird', lighthouse: 'bird', clock: 'mouse' }[zone];
    if (kind && L.length < 5 && R() < dt * 2) {
      const tx = Math.floor((cam.x + R() * view.w) / TS), ty = -Math.floor((cam.y + R() * view.h) / TS) - 1;
      const air = (x, y) => world.get(x, y) === TILE.AIR, ok = air(tx, ty) && (kind === 'bat' ? isSolid(world.get(tx, ty + 1)) : isSolid(world.get(tx, ty - 1)));
      const x = tx * TS + 4, y = kind === 'bat' ? -(ty + 1) * TS + 1 : -ty * TS - 1;
      if (ok && Math.hypot(x - p.x, y - p.y) > 60 && !L.some(o => Math.abs(o.x - x) < 10 && Math.abs(o.y - y) < 10)) L.push({ kind, x, y, vx: 0, vy: 0, t: 0, ph: R() * 6, flee: 0 });
    }
    for (let i = L.length - 1; i >= 0; i--) {
      const o = L[i]; o.t += dt;
      const d = Math.hypot(o.x - p.x, o.y - p.y);
      if (!o.flee && (d < 34 || (p.dashing && d < 70))) { o.flee = 1; o.vx = (o.x > p.x ? 1 : -1) * (o.kind === 'mouse' ? 60 : 50 + R() * 30); o.vy = o.kind === 'mouse' ? 0 : -40 - R() * 30; }
      if (o.flee) {
        o.flee += dt;
        if (o.kind !== 'mouse') { o.vy += Math.sin(o.t * 12 + o.ph) * 90 * dt - 10 * dt; o.vx *= 1 + dt * 0.4; }
        o.x += o.vx * dt; o.y += o.vy * dt;
      }
      const off = o.x < cam.x - 40 || o.x > cam.x + view.w + 40 || o.y < cam.y - 40 || o.y > cam.y + view.h + 40;
      if ((o.flee > 3) || (off && (o.flee || o.t > 3))) L.splice(i, 1);
    }
  }
  draw(c, cm, t) {
    for (const o of this.list) {
      const x = Math.round(o.x - cm.x), y = Math.round(o.y - cm.y), flap = Math.floor(t * 18 + o.ph) % 2;
      if (o.kind === 'bat') {
        c.fillStyle = 'rgb(40,24,56)';
        if (!o.flee) { c.fillRect(x - 1, y, 3, 3); c.fillRect(x, y + 3, 1, 1); c.fillStyle = 'rgb(255,120,120)'; c.fillRect(x - 1, y + 1, 1, 1); c.fillRect(x + 1, y + 1, 1, 1); }
        else { c.fillRect(x - 1, y, 3, 2); c.fillRect(x - 3, y - (flap ? 1 : -1), 2, 1); c.fillRect(x + 2, y - (flap ? 1 : -1), 2, 1); }
      } else if (o.kind === 'bird') {
        c.fillStyle = 'rgb(70,64,90)';
        if (!o.flee) { const hop = Math.sin(o.t * 2 + o.ph) > 0.95 ? 1 : 0; c.fillRect(x - 1, y - 2 - hop, 3, 2); c.fillRect(x + (o.ph > 3 ? 2 : -2), y - 3 - hop, 1, 1); c.fillStyle = 'rgb(230,170,80)'; c.fillRect(x + (o.ph > 3 ? 3 : -3), y - 3 - hop, 1, 1); }
        else { c.fillRect(x - 1, y, 3, 1); c.fillRect(x - 3, y - (flap ? 1 : 0), 2, 1); c.fillRect(x + 2, y - (flap ? 1 : 0), 2, 1); }
      } else {
        c.fillStyle = 'rgb(120,110,120)'; c.fillRect(x - 1, y - 2, 3, 2);
        c.fillStyle = 'rgb(200,150,160)'; c.fillRect(x + (o.vx < 0 ? -2 : 2), y - 2, 1, 1);
        c.fillStyle = 'rgb(90,80,90)'; c.fillRect(x + (o.vx < 0 ? 2 : -3), y - 1, 2, 1);
      }
    }
  }
}

// an arrow at the edge of the screen pointing at something off it (px is screen space)
export function edgeArrow(c, view, px, py, rgb, t, top = 0, bot = 0) {
  const cx = view.w / 2, cy = view.h / 2, dx = px - cx, dy = py - cy;
  const m = 7, sx = (cx - m) / Math.abs(dx || 1e-6), sy = (cy - m - Math.max(top, bot)) / Math.abs(dy || 1e-6), k = Math.min(sx, sy);
  const x = Math.round(cx + dx * k), y = Math.round(cy + dy * k), a = Math.atan2(dy, dx);
  const pulse = 0.6 + 0.4 * Math.sin(t * 8);
  for (let i = 0; i < 5; i++) for (let j = -i; j <= i; j++) {
    const ux = 2 - i, vx = Math.round(x + Math.cos(a) * ux - Math.sin(a) * j * 0.8), vy = Math.round(y + Math.sin(a) * ux + Math.cos(a) * j * 0.8);
    c.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${(i === 4 || Math.abs(j) === i) ? pulse : pulse * 0.6})`; c.fillRect(vx, vy, 1, 1);
  }
}

// a golden twinkle above an urn's mouth: there are sparks inside
export function drawUrnGlint(c, u, cm, t) {
  const ph = (t * 0.8 + u.x * 0.13) % 1, x = Math.round(u.x - cm.x), y = Math.round(u.y - cm.y) - 6 - Math.round(ph * 4);
  const a = Math.sin(ph * Math.PI);
  c.fillStyle = `rgba(255,220,120,${0.85 * a})`; c.fillRect(x, y, 1, 1);
  if (a > 0.7) { c.fillStyle = `rgba(255,200,90,${0.35 * a})`; c.fillRect(x - 1, y, 3, 1); c.fillRect(x, y - 1, 1, 3); }
}
