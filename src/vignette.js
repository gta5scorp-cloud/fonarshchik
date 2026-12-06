// Little animated pixel scenes for the Lighthouse's memories: the keeper Elias and his daughter Lira.
// kinds: stars (counting stars on the gallery), beam (the light sweeping), star (a falling star,
// Lira walking into the fog with her lantern), fog (Elias alone searching), dark (the Lighthouse
// goes out), spark (a spark left in the lens), prologue scenes reuse them.
import { hash2 } from './rng.js';

export const VW = 132, VH = 76;
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
let C = null, G = null;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => v / 16);

export function drawVignette(kind, t) {
  if (!C) { C = mk(VW, VH); G = C.getContext('2d'); }
  const g = G, px = (x, y, c, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
  const dark = kind === 'dark' || kind === 'fog' || kind === 'spark';
  // sky in dithered bands
  const top = dark ? [10, 6, 24] : [16, 10, 46], bot = dark ? [40, 18, 60] : [110, 40, 110];
  for (let y = 0; y < VH; y++) for (let x = 0; x < VW; x += 1) {
    const k = Math.min(1, Math.max(0, y / VH + (BAYER[(y & 3) * 4 + (x & 3)] - 0.5) * 0.12));
    const q = Math.floor(k * 6) / 6;
    if (x % 4 === 0 || true) { g.fillStyle = `rgb(${top[0] + (bot[0] - top[0]) * q | 0},${top[1] + (bot[1] - top[1]) * q | 0},${top[2] + (bot[2] - top[2]) * q | 0})`; g.fillRect(x, y, 1, 1); }
  }
  // stars
  for (let i = 0; i < 40; i++) {
    const x = hash2(7, i, 1) * VW, y = hash2(7, i, 2) * VH * 0.6, tw = 0.5 + 0.5 * Math.sin(t * (1 + hash2(7, i, 3) * 3) + i);
    if (kind === 'fog' && y > 20) continue;
    px(x, y, `rgba(255,250,230,${(kind === 'stars' ? 0.5 : 0.25) + tw * 0.5})`);
  }
  // mountain
  g.fillStyle = 'rgb(26,14,48)';
  for (let x = 0; x < VW; x++) { const h = 20 + Math.sin(x / 13) * 3 + Math.max(0, 14 - Math.abs(x - 98) * 0.35); g.fillRect(x, VH - h, 1, h); }
  g.fillStyle = 'rgb(54,34,90)';
  for (let x = 0; x < VW; x++) { const h = 20 + Math.sin(x / 13) * 3 + Math.max(0, 14 - Math.abs(x - 98) * 0.35); if (x < 98) g.fillRect(x, VH - h, 1, 1); }
  // the Lighthouse
  const lx = 98, base = VH - 34, lit = kind === 'stars' || kind === 'beam' || kind === 'star' || kind === 'clock';
  for (let j = 0; j < 20; j++) { const hw = 4 - j * 0.05; for (let x = Math.floor(lx - hw); x <= Math.ceil(lx + hw); x++) px(x, base - j, x < lx - 1 ? 'rgb(220,212,240)' : x > lx + 1 ? 'rgb(110,96,160)' : 'rgb(170,160,210)'); }
  px(lx - 6, base - 20, 'rgb(60,48,90)', 13, 1); for (let x = lx - 6; x <= lx + 6; x += 2) px(x, base - 23, 'rgb(70,56,100)', 1, 3); px(lx - 6, base - 23, 'rgb(100,90,140)', 13, 1);
  px(lx - 3, base - 30, 'rgb(52,40,82)', 7, 7);
  const lens = lit ? 'rgb(255,230,150)' : kind === 'spark' ? 'rgb(255,200,120)' : 'rgb(40,28,70)';
  px(lx - 2, base - 29, lens, 5, 5);
  if (kind === 'spark' || kind === 'dark') { const f = 0.5 + 0.5 * Math.sin(t * 2); px(lx, base - 27, `rgba(255,180,220,${0.4 + f * 0.6})`, 1, 1); }
  px(lx - 3, base - 33, 'rgb(80,66,120)', 7, 3); px(lx, base - 37, 'rgb(120,110,160)', 1, 4);
  // the beam
  if (kind === 'beam' || kind === 'stars') {
    const a = kind === 'beam' ? Math.sin(t * 0.6) * 0.9 : -0.6, len = 110;
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < len; i++) {
      const w = 1 + i * 0.18, x = lx - Math.cos(a) * i * (a > 0 ? 1 : 1) - i * 0.1, y = base - 27 + Math.sin(a) * i * 0.35;
      g.fillStyle = `rgba(255,220,140,${(1 - i / len) * (kind === 'beam' ? 0.35 : 0.15)})`;
      g.fillRect(Math.round(x), Math.round(y - w / 2), 1, Math.round(w));
    }
    g.restore();
  }
  if (lit) { g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,210,130,0.25)'; g.fillRect(lx - 6, base - 32, 13, 10); g.restore(); }
  // figures on the gallery: tall Elias, little Lira
  const ignat = (x, y) => { px(x, y - 7, 'rgb(20,10,34)', 2, 7); px(x - 1, y - 5, 'rgb(20,10,34)', 4, 3); px(x, y - 9, 'rgb(20,10,34)', 2, 2); };
  const vera = (x, y, lamp) => { px(x, y - 4, 'rgb(20,10,34)', 2, 4); px(x, y - 6, 'rgb(20,10,34)', 2, 2); px(x - 1, y - 6, 'rgb(20,10,34)', 1, 3); if (lamp) { const f = 0.7 + 0.3 * Math.sin(t * 8); px(x + 2, y - 3, `rgba(255,200,110,${f})`, 1, 2); g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,190,100,${0.18 * f})`; g.fillRect(x - 2, y - 7, 8, 8); g.restore(); } };
  if (kind === 'stars' || kind === 'beam') { ignat(lx - 4, base - 21); vera(lx + 3, base - 21); }
  if (kind === 'dark') ignat(lx - 1, base - 21);
  // a falling star and Lira walking down into the fog with her lantern
  if (kind === 'star') {
    const p = (t * 0.25) % 1, sx = 20 + p * 60, sy = 6 + p * 22;
    for (let i = 0; i < 12; i++) px(sx - i * 2, sy - i * 0.7, `rgba(255,240,200,${(1 - i / 12) * 0.9})`, 1, 1);
    const w = (t * 3) % 40; vera(70 - w * 0.6, VH - 22 + w * 0.1, true);
  }
  if (kind === 'fog') {
    const w = Math.sin(t * 0.5) * 10; ignat(50 + w, VH - 18);
    const f = 0.7 + 0.3 * Math.sin(t * 6); px(53 + w, VH - 23, `rgba(255,200,110,${f})`, 1, 2);
  }
  // fog drifting over everything for the sad memories, the vortex rising for the dark one
  if (kind === 'fog' || kind === 'star') for (let y = VH - 30; y < VH; y += 3) {
    g.fillStyle = `rgba(150,110,180,${0.08 + (y - VH + 30) / 30 * 0.18})`;
    const o = (t * 6 + y * 7) % 30;
    for (let x = -30 + o; x < VW; x += 30) g.fillRect(Math.round(x), y, 18, 2);
  }
  // the town's clock tower in the foreground, its hands stopped at a quarter to midnight
  if (kind === 'clock') {
    const cx = 34, ty = VH - 52;
    g.fillStyle = 'rgb(30,16,40)'; g.fillRect(cx - 9, ty, 19, VH - ty); g.fillRect(cx - 11, ty + 4, 23, 2);
    g.fillStyle = 'rgb(60,34,60)'; g.fillRect(cx - 9, ty, 2, VH - ty);
    for (let k = 0; k < 6; k++) { g.fillStyle = 'rgb(40,90,80)'; g.fillRect(cx - 7 + k, ty - 1 - k * 2, 15 - k * 2, 2); }
    for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) { const r = Math.hypot(i, j); if (r > 6.3) continue; px(cx + i, ty + 14 + j, r > 5.3 ? 'rgb(200,150,70)' : 'rgb(236,226,200)'); }
    for (let k = 0; k < 5; k++) px(cx, ty + 14 - k, 'rgb(40,30,40)');
    for (let k = 0; k < 4; k++) px(cx - k, ty + 14, 'rgb(40,30,40)');
    ignat(cx + 20, VH - 4); // Elias at the tower's foot, the old clockmaker beside him
    px(cx + 13, VH - 10, 'rgb(20,10,34)', 2, 6); px(cx + 12, VH - 12, 'rgb(20,10,34)', 4, 2); px(cx + 13, VH - 13, 'rgb(200,200,190)', 2, 1);
  }
  // the dead lens with one spark still alive in it, now and then a spark falling toward the town
  if (kind === 'spark') {
    const f = 0.5 + 0.5 * Math.sin(t * 3);
    g.save(); g.globalCompositeOperation = 'lighter';
    g.fillStyle = `rgba(255,200,120,${0.25 + f * 0.3})`; g.fillRect(lx - 4, base - 31, 9, 9);
    g.restore();
    px(lx - 1, base - 28, 'rgb(255,250,220)', 3, 3);
    const p = (t * 0.35) % 1;
    if (p < 0.7) { const q = p / 0.7, sx = lx - q * 70, sy = base - 27 - Math.sin(q * Math.PI) * 18 + q * 40; for (let i = 0; i < 8; i++) px(sx + i * 2, sy - i * (0.4 - q), `rgba(255,220,150,${(1 - i / 8) * 0.9})`); }
  }
  // the trail: a tiny warm lantern light climbing past the Lighthouse and over the ridge
  if (kind === 'trail') {
    const path = (u) => [lx - 60 + u * 100, VH - 8 - u * 46 + Math.sin(u * 9) * 3];
    for (let u = 0; u < 1; u += 0.04) { const [x, y] = path(u); px(x, y, `rgba(160,210,255,${0.25 + 0.2 * Math.sin(t * 2 + u * 20)})`); }
    const u = 0.15 + ((t * 0.06) % 0.85), [vx, vy] = path(u), f = 0.7 + 0.3 * Math.sin(t * 8);
    g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,200,110,${0.3 * f})`; g.fillRect(Math.round(vx) - 3, Math.round(vy) - 3, 7, 7); g.restore();
    px(vx, vy, `rgba(255,230,160,${f})`, 2, 2);
  }
  if (kind === 'dark') {
    g.fillStyle = 'rgba(10,4,22,0.7)';
    for (let k = 0; k < 60; k++) { const a = k / 60 * 6.28 + t * 0.5, r = 10 + (k % 5) * 3; g.fillRect(Math.round(lx + Math.cos(a) * r * 1.6), Math.round(base - 27 + Math.sin(a) * r * 0.6), 2, 1); }
  }
  // inside the mountain: dark violet rock, crystals that glow and hum
  if (kind === 'mountain' || kind === 'serpent' || kind === 'crystal') {
    g.fillStyle = 'rgb(14,8,30)'; g.fillRect(0, 0, VW, VH);
    for (let y = 0; y < VH; y++) for (let x = 0; x < VW; x++) {
      const edge = Math.min(y, VH - y, x * 0.6, (VW - x) * 0.6) + Math.sin(x * 0.3 + y * 0.2) * 3 + hash2(3, x >> 2, y >> 2) * 4;
      if (edge < 9) px(x, y, edge < 5 ? 'rgb(30,18,54)' : 'rgb(22,12,42)');
    }
    const cryst = (x, y, h, up, hue) => { // a crystal spire
      for (let j = 0; j < h; j++) { const w = Math.max(0, Math.round((h - j) / h * 3)); for (let i = -w; i <= w; i++) px(x + i, up ? y - j : y + j, i < 0 ? (hue ? 'rgb(240,170,255)' : 'rgb(170,240,255)') : i === 0 ? (hue ? 'rgb(190,110,230)' : 'rgb(90,180,240)') : (hue ? 'rgb(110,50,160)' : 'rgb(40,90,180)')); }
    };
    [[10, VH - 6, 14, 1, 0], [20, VH - 6, 8, 1, 1], [116, VH - 6, 16, 1, 0], [124, VH - 6, 9, 1, 0], [30, 4, 10, 0, 0], [96, 4, 12, 0, 1], [70, 4, 6, 0, 0]].forEach(c => cryst(...c));
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const [x, y] of [[10, VH - 12], [116, VH - 14], [30, 8], [96, 9]]) { const f = 0.6 + 0.4 * Math.sin(t * 2 + x); g.fillStyle = `rgba(80,160,255,${0.12 * f})`; g.fillRect(x - 8, y - 8, 17, 17); }
    g.restore();
    if (kind === 'mountain') { // Elias grinding the lens, Lira bringing him his supper
      ignat(54, VH - 8);
      for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) if (i * i + j * j < 38) px(66 + i, VH - 18 + j, (i + j < -3) ? 'rgb(220,250,255)' : 'rgb(120,200,240)');
      const s = Math.floor(t * 6) % 2; if (s) px(60, VH - 12, 'rgb(255,240,200)');
      const w = (t * 4) % 30; vera(100 - w, VH - 8, false); px(103 - w, VH - 11, 'rgb(160,110,60)', 3, 2);
    }
    if (kind === 'serpent') { // the lake: a star sinking, Lira diving after it inside a bubble of light
      for (let y = 30; y < VH - 6; y++) for (let x = 6; x < VW - 6; x++) if ((x + y) % 2 === 0) px(x, y, `rgba(30,70,140,${0.35 + (y - 30) / 80})`);
      for (let x = 6; x < VW - 6; x++) px(x, 30 + Math.round(Math.sin(x * 0.3 + t * 2)), 'rgb(120,190,240)');
      const p = (t * 0.2) % 1, sx = 66, sy = 34 + p * 30;
      px(sx - 1, sy - 1, 'rgb(255,250,220)', 3, 3);
      const vy = 26 + Math.min(1, p * 1.4) * 30;
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let a = 0; a < 6.28; a += 0.25) px(50 + Math.cos(a) * 7, vy - 3 + Math.sin(a) * 7, 'rgba(255,210,130,0.5)');
      g.fillStyle = 'rgba(255,200,110,0.15)'; g.fillRect(43, vy - 10, 15, 15); g.restore();
      vera(50, vy, true);
    }
    if (kind === 'crystal') { // Lira asleep inside a tall crystal, the star shard in her hands
      const cx = 66, by = VH - 8;
      for (let j = 0; j < 40; j++) { const w = j < 30 ? 10 : Math.round((40 - j) * 1); for (let i = -w; i <= w; i++) px(cx + i, by - j, i < -w + 2 ? 'rgba(200,250,255,0.7)' : i > w - 2 ? 'rgba(40,90,180,0.7)' : `rgba(90,170,240,${0.28 + (i + j) % 3 * 0.04})`); }
      px(cx - 1, by - 18, 'rgb(30,20,60)', 3, 10); px(cx - 1, by - 21, 'rgb(30,20,60)', 3, 3); px(cx - 2, by - 20, 'rgb(30,20,60)', 1, 4);
      const f = 0.6 + 0.4 * Math.sin(t * 2.5);
      g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,230,160,${0.3 * f})`; g.fillRect(cx - 5, by - 18, 11, 9); g.restore();
      px(cx, by - 14, `rgba(255,250,220,${f})`, 1, 1);
    }
  }
  return C;
}
