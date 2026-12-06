// Art for the journey: the Star Gates, trial rune stones and their motes of light, the rune barriers
// on the lairs, merchants' stalls and the finds of the side quests. Drawn per pixel with fillRect.
import { drawResident } from './actors-art.js';

const px = (c, x, y, rgb, a = 1) => { c.fillStyle = a >= 1 ? `rgb(${rgb[0]},${rgb[1]},${rgb[2]})` : `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`; c.fillRect(Math.round(x), Math.round(y), 1, 1); };
const rect = (c, x, y, w, h, rgb, a = 1) => { c.fillStyle = a >= 1 ? `rgb(${rgb[0]},${rgb[1]},${rgb[2]})` : `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`; c.fillRect(Math.round(x), Math.round(y), w, h); };

// the gate's look per district: stone, trim, light
const GATE_PAL = {
  hub: { s: [[70, 62, 88], [104, 94, 124], [150, 138, 168], [196, 186, 210]], glow: [255, 214, 140] },
  catacombs: { s: [[54, 48, 58], [84, 76, 86], [124, 114, 120], [170, 160, 158]], glow: [150, 220, 255] },
  roofs: { s: [[80, 54, 46], [120, 80, 62], [168, 116, 84], [214, 168, 120]], glow: [255, 190, 120] },
  clock: { s: [[82, 60, 30], [130, 96, 44], [190, 146, 70], [240, 206, 120]], glow: [255, 230, 150] },
  crystal: { s: [[40, 52, 90], [64, 90, 140], [110, 150, 200], [180, 220, 250]], glow: [170, 240, 255] },
  lighthouse: { s: [[120, 116, 130], [168, 164, 176], [210, 206, 214], [244, 242, 246]], glow: [255, 240, 200] },
};

// a Star Gate: x, y = screen px of its ring centre. base: the stone (lit by the scene light),
// otherwise the light inside (an attuned gate swirls; a dark one shows only faint runes)
export function drawPortal(c, x, y, zone, open, t, base, here) {
  const P = GATE_PAL[zone] || GATE_PAL.hub, [s0, s1, s2, s3] = P.s;
  x = Math.round(x); y = Math.round(y);
  const R = 13;
  if (base) {
    // plinth with steps
    rect(c, x - 18, y + 17, 37, 3, s0); rect(c, x - 16, y + 15, 33, 2, s1); rect(c, x - 16, y + 15, 33, 1, s2);
    rect(c, x - 18, y + 17, 37, 1, s1);
    // the ring of stones: shaded by angle, light from above-left, dark seams between blocks
    for (let a = 0; a < 360; a += 3) {
      const r0 = a * Math.PI / 180, cs = Math.cos(r0), sn = Math.sin(r0);
      const lightK = (-cs * 0.5 - sn * 0.8 + 1) / 2, seam = a % 30 < 3;
      for (let k = 0; k < 4; k++) {
        const rr = R + k, col = seam ? s0 : k === 0 ? s1 : k === 3 ? s0 : lightK > 0.66 ? s3 : lightK > 0.33 ? s2 : s1;
        px(c, x + cs * rr, y + sn * rr, col);
      }
    }
    // pillars standing the ring on the plinth
    for (const sx of [-17, 13]) {
      rect(c, x + sx, y + 2, 5, 13, s1); rect(c, x + sx, y + 2, 1, 13, s2); rect(c, x + sx + 4, y + 2, 1, 13, s0);
      rect(c, x + sx - 1, y + 1, 7, 2, s2); rect(c, x + sx - 1, y + 1, 7, 1, s3);
      for (let k = 4; k < 14; k += 4) rect(c, x + sx + 1, y + k, 3, 1, s0);
    }
    // keystone with the Lighthouse star
    rect(c, x - 3, y - R - 5, 7, 5, s2); rect(c, x - 3, y - R - 5, 7, 1, s3); rect(c, x - 3, y - R - 1, 7, 1, s0);
    px(c, x, y - R - 3, open ? P.glow : s0);
    // the dark inside of a sleeping gate
    if (!open) for (let j = -R + 1; j < R; j++) { const h = Math.floor(Math.sqrt(R * R - j * j)) - 1; rect(c, x - h, y + j, h * 2 + 1, 1, [16, 12, 28], 0.85); }
    return;
  }
  const g = P.glow;
  if (open) {
    // a swirl of light: rings of dots turning, brighter toward the rim
    for (let j = -R + 1; j < R; j++) { const h = Math.floor(Math.sqrt(R * R - j * j)) - 1; rect(c, x - h, y + j, h * 2 + 1, 1, g, 0.16 + 0.05 * Math.sin(t * 2)); }
    for (let ring = 2; ring < R; ring += 2) {
      const n = ring * 2, sp = (ring % 4 ? 1 : -1) * (1.6 - ring * 0.06);
      for (let k = 0; k < n; k++) {
        const a = k / n * 6.283 + t * sp, wob = Math.sin(t * 3 + k + ring) * 0.6;
        const a2 = 0.35 + 0.65 * ((Math.sin(a * 3 + t * 4) + 1) / 2) * (ring / R);
        px(c, x + Math.cos(a) * (ring + wob), y + Math.sin(a) * (ring + wob), k % 5 === 0 ? [255, 255, 240] : g, a2);
      }
    }
    px(c, x, y, [255, 255, 255]);
    // sparks drifting up out of the ring
    for (let k = 0; k < 4; k++) { const q = (t * 0.6 + k * 0.25) % 1; px(c, x + Math.sin(k * 2.1 + t) * 8, y + 8 - q * 26, g, 1 - q); }
    if (here) { // the ring brightens when the flame stands at it
      for (let a = 0; a < 6.283; a += 0.1) px(c, x + Math.cos(a) * (R - 1), y + Math.sin(a) * (R - 1), [255, 255, 230], 0.5 + 0.4 * Math.sin(t * 6 + a * 3));
    }
  } else {
    // faint runes round the rim of a gate not yet attuned
    for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283 + 0.2; px(c, x + Math.cos(a) * (R - 2), y + Math.sin(a) * (R - 2), [120, 100, 170], 0.4 + 0.3 * Math.sin(t * 2 + k)); }
  }
}

// a trial's rune stone: x, y = screen px of its foot centre
export function drawAltar(c, x, y, zone, t, done, active, base) {
  const P = GATE_PAL[zone] || GATE_PAL.hub, [s0, s1, s2, s3] = P.s;
  x = Math.round(x); y = Math.round(y);
  if (base) {
    rect(c, x - 6, y - 2, 13, 2, s0); rect(c, x - 6, y - 2, 13, 1, s1);
    // a tall rough stone, tapering, light on its left side
    for (let j = 0; j < 14; j++) {
      const hw = j < 2 ? 4 : j > 11 ? 2 : 3 + (j % 5 === 0 ? 1 : 0);
      rect(c, x - hw, y - 3 - j, hw * 2 + 1, 1, s1);
      px(c, x - hw, y - 3 - j, s2); px(c, x - hw + 1, y - 3 - j, j > 3 ? s2 : s1); px(c, x + hw, y - 3 - j, s0);
    }
    px(c, x - 1, y - 17, s3); px(c, x, y - 17, s2);
    return;
  }
  const g = done ? [120, 110, 140] : active ? [255, 120, 90] : [200, 140, 255];
  const k = done ? 0.35 : 0.65 + 0.35 * Math.sin(t * (active ? 9 : 3));
  // the carved rune: an eye of three strokes
  for (let j = 0; j < 7; j++) px(c, x, y - 6 - j, g, k);
  for (let i = -2; i <= 2; i++) { px(c, x + i, y - 9 - Math.abs(i) * 0, g, k * (i ? 0.8 : 1)); }
  px(c, x - 1, y - 11, g, k); px(c, x + 1, y - 11, g, k); px(c, x - 1, y - 7, g, k); px(c, x + 1, y - 7, g, k);
  if (!done) for (let n = 0; n < 3; n++) { const q = (t * 0.5 + n / 3) % 1; px(c, x + Math.sin(n * 2 + t * 2) * 3, y - 14 - q * 10, g, (1 - q) * 0.8); }
}

// a mote of light in a race trial
export function drawMote(c, x, y, t, k) {
  x = Math.round(x); y = Math.round(y + Math.sin(t * 3 + k) * 2);
  const g = [255, 230, 150];
  for (let a = 0; a < 6.283; a += 0.5) px(c, x + Math.cos(a + t * 2) * 4, y + Math.sin(a + t * 2) * 4, g, 0.5);
  rect(c, x - 1, y - 1, 3, 3, g); px(c, x, y, [255, 255, 255]);
  px(c, x, y - 3, g, 0.7); px(c, x, y + 3, g, 0.7); px(c, x - 3, y, g, 0.7); px(c, x + 3, y, g, 0.7);
}

// the rune barrier across a lair's mouth (tiles of the gate), shimmering violet
export function drawRuneBarrier(c, tiles, cm, t) {
  for (const [tx, ty] of tiles) {
    const sx = tx * 8 - cm.x, sy = -(ty + 1) * 8 - cm.y;
    if (sx < -8 || sy < -8 || sx > c.canvas.width + 8 || sy > c.canvas.height + 8) continue;
    rect(c, sx, sy, 8, 8, [70, 30, 120], 0.35);
    for (let i = 0; i < 8; i++) {
      const w = Math.sin(t * 3 + tx * 0.9 + ty * 1.3 + i * 0.8);
      if (w > 0.55) px(c, sx + i, sy + ((i * 3 + tx + ty) & 7), [210, 160, 255], w);
    }
    if (((tx * 7 + ty * 3) & 7) === 0) { // a rune glyph here and there
      const a = 0.5 + 0.4 * Math.sin(t * 2 + tx);
      for (let j = 1; j < 7; j++) px(c, sx + 3, sy + j, [240, 200, 255], a);
      px(c, sx + 2, sy + 2, [240, 200, 255], a); px(c, sx + 4, sy + 2, [240, 200, 255], a); px(c, sx + 2, sy + 5, [240, 200, 255], a); px(c, sx + 4, sy + 5, [240, 200, 255], a);
    }
  }
}

// a merchant's stall: an awning on two poles, a counter with wares, the merchant behind it.
// x, y: screen px of the stall's foot centre
const AWN = { catacombs: [[110, 60, 140], [200, 190, 160]], roofs: [[200, 70, 60], [250, 230, 200]], clock: [[60, 90, 140], [230, 200, 120]], crystal: [[60, 140, 170], [210, 240, 250]] };
export function drawStall(c, m, x, y, t, M) {
  x = Math.round(x); y = Math.round(y);
  const [a0, a1] = AWN[m.id] || AWN.roofs, wood = [[60, 40, 30], [96, 66, 44], [140, 100, 66]];
  // merchant behind the counter
  drawResident(c, M, x + 2, y - 4, t, false);
  // poles
  rect(c, x - 11, y - 20, 2, 20, wood[1]); rect(c, x + 10, y - 20, 2, 20, wood[1]);
  rect(c, x - 11, y - 20, 1, 20, wood[2]);
  // striped awning with a scalloped edge
  for (let i = -13; i <= 13; i++) {
    const col = Math.floor((i + 13) / 3) % 2 ? a1 : a0, sag = Math.round(Math.abs(i) / 6);
    rect(c, x + i, y - 24 + sag, 1, 4, col);
    px(c, x + i, y - 24 + sag, col.map(v => Math.min(255, v + 30)));
    if ((i + 13) % 3 === 1) px(c, x + i, y - 20 + sag, col);
  }
  // counter with goods
  rect(c, x - 10, y - 6, 21, 6, wood[1]); rect(c, x - 10, y - 6, 21, 1, wood[2]); rect(c, x - 10, y - 1, 21, 1, wood[0]);
  for (let k = 0; k < 4; k++) { const gx = x - 8 + k * 5, hue = [[255, 200, 90], [140, 220, 255], [255, 120, 160], [180, 255, 160]][k]; rect(c, gx, y - 9, 3, 3, hue.map(v => v * 0.7)); px(c, gx + 1, y - 9, hue); }
  // a little hanging lamp
  const f = 0.7 + 0.3 * Math.sin(t * 7 + x);
  px(c, x + 11, y - 19, [80, 60, 40]); rect(c, x + 10, y - 18, 3, 3, [255, 200, 110].map(v => v * f));
}

// the finds of the side quests
export function drawQuestItem(c, it, cm, t) {
  const bob = Math.round(Math.sin(t * 3 + it.x) * 2);
  const x = Math.round(it.x * 8 + 4 - cm.x), y = Math.round(-(it.y + 1) * 8 + 4 - cm.y) + bob;
  const glow = it.kind === 'herb' ? [120, 210, 255] : it.kind === 'gear' ? [255, 210, 110] : [240, 240, 255];
  for (let a = 0; a < 6.283; a += 0.7) px(c, x + Math.cos(a + t) * 6, y + Math.sin(a + t) * 6, glow, 0.25 + 0.2 * Math.sin(t * 4 + a));
  if (it.kind === 'herb') { // a glowing mushroom
    rect(c, x - 3, y - 3, 7, 2, [90, 170, 230]); rect(c, x - 2, y - 4, 5, 1, [150, 220, 255]); px(c, x - 1, y - 3, [230, 250, 255]);
    rect(c, x - 1, y - 1, 2, 4, [210, 220, 230]); px(c, x - 1, y - 1, [240, 245, 255]);
  } else if (it.kind === 'gear') { // a little golden cog
    for (let a = 0; a < 8; a++) { const r0 = a / 8 * 6.283 + t; rect(c, x + Math.round(Math.cos(r0) * 3.5), y + Math.round(Math.sin(r0) * 3.5), 1, 1, [255, 220, 120]); }
    rect(c, x - 2, y - 2, 5, 5, [210, 160, 60]); rect(c, x - 2, y - 2, 5, 1, [250, 210, 110]); px(c, x, y, [90, 60, 30]);
  } else { // a folded sheet fluttering
    const f = Math.round(Math.sin(t * 6) * 1);
    rect(c, x - 3, y - 3, 7, 5, [226, 226, 236]); rect(c, x - 3, y - 3, 7, 1, [255, 255, 255]); rect(c, x - 3, y + 1, 7, 1, [170, 170, 196]);
    px(c, x + 4, y - 2 + f, [226, 226, 236]); px(c, x - 1, y - 1, [200, 150, 160]);
  }
}
