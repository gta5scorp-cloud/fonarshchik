// Little animated pixel scenes for the Lighthouse's memories: the keeper Ignat and his daughter Vera.
// kinds: stars (counting stars on the gallery), beam (the light sweeping), star (a falling star,
// Vera walking into the fog with her lantern), fog (Ignat alone searching), dark (the Lighthouse
// goes out), spark (a spark left in the lens), prologue scenes reuse them.
import { hash2 } from './rng.js';

export const VW = 132, VH = 76;
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
let C = null, G = null;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => v / 16);

export function drawVignette(kind, t) {
  if (!C) { C = mk(VW, VH); G = C.getContext('2d'); }
  const g = G, px = (x, y, c, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
  const dark = kind === 'dark' || kind === 'fog';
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
  const lx = 98, base = VH - 34, lit = kind === 'stars' || kind === 'beam' || kind === 'star' || kind === 'spark';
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
  // figures on the gallery: tall Ignat, little Vera
  const ignat = (x, y) => { px(x, y - 7, 'rgb(20,10,34)', 2, 7); px(x - 1, y - 5, 'rgb(20,10,34)', 4, 3); px(x, y - 9, 'rgb(20,10,34)', 2, 2); };
  const vera = (x, y, lamp) => { px(x, y - 4, 'rgb(20,10,34)', 2, 4); px(x, y - 6, 'rgb(20,10,34)', 2, 2); px(x - 1, y - 6, 'rgb(20,10,34)', 1, 3); if (lamp) { const f = 0.7 + 0.3 * Math.sin(t * 8); px(x + 2, y - 3, `rgba(255,200,110,${f})`, 1, 2); g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,190,100,${0.18 * f})`; g.fillRect(x - 2, y - 7, 8, 8); g.restore(); } };
  if (kind === 'stars' || kind === 'beam') { ignat(lx - 4, base - 21); vera(lx + 3, base - 21); }
  if (kind === 'dark') ignat(lx - 1, base - 21);
  // a falling star and Vera walking down into the fog with her lantern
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
  if (kind === 'dark') {
    g.fillStyle = 'rgba(10,4,22,0.7)';
    for (let k = 0; k < 60; k++) { const a = k / 60 * 6.28 + t * 0.5, r = 10 + (k % 5) * 3; g.fillRect(Math.round(lx + Math.cos(a) * r * 1.6), Math.round(base - 27 + Math.sin(a) * r * 0.6), 2, 1); }
  }
  return C;
}
