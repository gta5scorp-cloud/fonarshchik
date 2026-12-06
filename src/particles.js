// Lightweight pixel particle system. Coordinates are world pixels.
import { TS } from './tiles.js';
import { LANTERN_RGB } from './palette.js';
import { isSolid } from './world.js';

const EMISSIVE = new Set(['spark', 'firefly', 'trail', 'darkspark', 'burst', 'ember', 'wind', 'ring', 'glint', 'gild']);
const css = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

export class Particles {
  constructor(rng = Math.random) { this.list = []; this.rng = rng; this.max = 700; this.counts = {}; this.lite = false; }

  emit(kind, x, y, n = 1, o = {}) {
    const R = this.rng;
    for (let i = 0; i < n && this.list.length < this.max; i++) {
      const p = { kind, x, y, vx: 0, vy: 0, life: 1, age: 0, size: 1, c: o.c || [255, 255, 255], ph: R() * 6.28 };
      switch (kind) {
        case 'spark': p.vx = (R() - 0.5) * 8; p.vy = -8 - R() * 14; p.life = 0.6 + R() * 0.9; break;
        case 'ember': p.vx = (R() - 0.5) * 6; p.vy = -4 - R() * 6; p.life = 1.5 + R() * 1.5; break;
        case 'burst': { const a = R() * 6.28, s = 20 + R() * 50; p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s - 10; p.life = 0.5 + R() * 0.6; p.size = R() < 0.3 ? 2 : 1; break; }
        case 'firefly': p.vx = (R() - 0.5) * 6; p.vy = (R() - 0.5) * 6; p.life = 6 + R() * 8; p.c = R() < 0.6 ? [210, 255, 120] : [255, 230, 120]; break;
        case 'trail': p.vx = (R() - 0.5) * 4; p.vy = 2 + R() * 4; p.life = 0.4 + R() * 0.4; p.size = R() < 0.4 ? 2 : 1; break;
        case 'leaf': p.vx = 4 + R() * 8; p.vy = 6 + R() * 6; p.life = 5 + R() * 4; p.c = [[70, 190, 90], [150, 220, 80], [230, 120, 160]][Math.floor(R() * 3)]; break;
        case 'dust': p.vx = (R() - 0.5) * 3; p.vy = (R() - 0.5) * 3; p.life = 4 + R() * 5; p.c = [200, 190, 255]; break;
        case 'smoke': p.vx = (R() - 0.3) * 3; p.vy = -6 - R() * 4; p.life = 2.5 + R() * 1.5; p.size = 2; p.c = [120, 100, 150]; break;
        case 'darkspark': p.vx = (R() - 0.5) * 10; p.vy = -10 - R() * 20; p.life = 0.8 + R() * 1; p.c = R() < 0.5 ? [200, 80, 255] : [255, 80, 180]; break;
        case 'wind': p.vx = 120 + R() * 60; p.vy = (R() - 0.5) * 6; p.life = 0.5 + R() * 0.4; p.c = [210, 220, 255]; break;
        case 'ring': p.life = o.life || 0.35; p.size = o.r || 10; break; // an expanding ring of light (size = final radius)
        case 'drip': p.vy = 0; p.life = 2; p.c = [120, 170, 230]; p.hang = 0.4 + R() * 0.8; break;
        case 'glint': p.life = 0.5 + R() * 0.5; p.c = R() < 0.5 ? [180, 240, 255] : [230, 200, 255]; break;
        case 'gild': p.vx = (R() - 0.5) * 4; p.vy = -2 - R() * 3; p.life = 3 + R() * 3; p.c = [255, 210, 120]; break;
        case 'rain': p.vx = -40; p.vy = 240 + R() * 60; p.life = 0.9; p.c = [170, 180, 230]; break;
      }
      Object.assign(p, o.override || {});
      this.list.push(p); this.counts[kind] = (this.counts[kind] || 0) + 1;
    }
  }

  update(dt, wind = 0) {
    const L = this.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i];
      p.age += dt;
      if (p.age >= p.life) { this.counts[p.kind]--; L[i] = L[L.length - 1]; L.pop(); continue; }
      switch (p.kind) {
        case 'firefly': p.vx += Math.sin(p.age * 1.7 + p.ph) * 8 * dt; p.vy += Math.cos(p.age * 1.3 + p.ph) * 8 * dt; p.vx *= 0.98; p.vy *= 0.98; break;
        case 'leaf': p.vx = 6 + Math.sin(p.age * 2 + p.ph) * 10 + wind * 40; break;
        case 'smoke': p.vx += wind * 30 * dt; p.size = 2 + Math.floor(p.age / p.life * 3); break;
        case 'burst': p.vx *= 0.92; p.vy = p.vy * 0.92 + 30 * dt; break;
        case 'dust': p.vx += wind * 20 * dt; break;
        case 'drip': if (p.age > p.hang) p.vy += 260 * dt; break;
        case 'gild': p.vx += Math.sin(p.age * 1.3 + p.ph) * 4 * dt; break;
      }
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
  }

  draw(ctx, cam, pass) {
    for (const p of this.list) {
      if (EMISSIVE.has(p.kind) !== (pass === 'emit')) continue;
      const k = p.age / p.life;
      let a = 1 - k;
      if (p.kind === 'firefly') a = Math.max(0, Math.sin(p.age * 3 + p.ph)) * Math.min(1, (p.life - p.age), p.age);
      else if (p.kind === 'dust') a = 0.5 * Math.sin(k * Math.PI);
      else if (p.kind === 'smoke') a = 0.45 * (1 - k);
      else if (p.kind === 'wind') a = (p.ph >= 2 ? 0.55 : 0.32) * Math.sin(k * Math.PI);
      if (a <= 0.02) continue;
      const x = Math.round(p.x - cam.x), y = Math.round(p.y - cam.y);
      ctx.fillStyle = css(p.c, Math.min(1, a));
      if (p.kind === 'ring') { // an outline circle growing outward
        const r = 2 + (p.size - 2) * Math.sqrt(k), n = Math.max(12, Math.round(r * 3));
        for (let j = 0; j < n; j++) { const an = j / n * 6.283; ctx.fillRect(Math.round(p.x - cam.x + Math.cos(an) * r), Math.round(p.y - cam.y + Math.sin(an) * r), 1, 1); }
        continue;
      }
      if (p.kind === 'glint') { const s = Math.sin(k * Math.PI); ctx.fillStyle = css(p.c, s); ctx.fillRect(x, y, 1, 1); if (s > 0.6) { ctx.fillStyle = css(p.c, s * 0.5); ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y - 1, 1, 3); } continue; }
      if (p.kind === 'drip') { if (p.age <= p.hang) ctx.fillStyle = css(p.c, 0.8 * p.age / p.hang); ctx.fillRect(x, y, 1, p.vy > 120 ? 2 : 1); continue; }
      if (p.kind === 'rain') { ctx.fillStyle = css(p.c, 0.35); ctx.fillRect(x, y, 1, 4); continue; }
      if (p.kind === 'wind') {
        const L = 5 + (p.ph * 2 | 0);
        if (Math.abs(p.vy) > Math.abs(p.vx)) ctx.fillRect(x, y, 1, L); else ctx.fillRect(x, y, L, 1);
        continue;
      }
      if (p.kind === 'smoke') { const s = p.size; ctx.fillRect(x - (s >> 1), y - (s >> 1) + 1, s, s - 1); ctx.fillRect(x - (s >> 1) + 1, y - (s >> 1), s - 1 || 1, s + 1); continue; }
      ctx.fillRect(x, y, p.size, p.size);
      if ((p.kind === 'firefly' || p.kind === 'burst') && a > 0.5) { ctx.fillStyle = css(p.c, a * 0.35); ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y - 1, 1, 3); }
    }
  }

  // glows for emissive bugs/sparks (not added to the tile light map)
  lights() {
    const out = [];
    for (const p of this.list) {
      if (p.kind === 'firefly') { const a = Math.max(0, Math.sin(p.age * 3 + p.ph)); if (a > 0.3) out.push({ x: p.x, y: p.y, rgb: p.c.map(v => v / 255 * 0.35 * a), r: 5, noMap: true }); }
      else if (p.kind === 'burst' && p.size === 2) out.push({ x: p.x, y: p.y, rgb: p.c.map(v => v / 255 * 0.3), r: 4, noMap: true });
    }
    return out;
  }
}

// Ambient life around the visible area: fireflies, lantern sparks, chimney smoke, dust, leaves.
export function ambientSpawn(ps, world, cam, view, dt, rng, zone = 'hub', storm = false) {
  const top = Math.floor(-cam.y / TS), bot = Math.floor(-(cam.y + view.h) / TS);
  const count = (k) => ps.counts[k] || 0;
  if (ps.lite) dt *= 0.5;
  // each district's own air: drips in the catacombs, gold dust in the clockwork, glints in the crystal
  // caves, the storm's rain round the Lighthouse while the shade still holds it
  const rt = () => [Math.floor((cam.x + rng() * view.w) / TS), bot + Math.floor(rng() * (top - bot + 1))];
  if (zone === 'catacombs' && count('drip') < 10 && rng() < dt * 5) { const [x, y] = rt(); if (world.get(x, y) === 0 && isSolid(world.get(x, y + 1))) ps.emit('drip', x * TS + 2 + rng() * 4, -(y + 1) * TS + 1); }
  if (zone === 'crystal' && count('glint') < 16 && rng() < dt * 14) { const [x, y] = rt(); if (world.get(x, y) === 0 && (isSolid(world.get(x + 1, y)) || isSolid(world.get(x - 1, y)) || isSolid(world.get(x, y - 1)))) ps.emit('glint', x * TS + rng() * 8, -(y + 1) * TS + rng() * 8); }
  if (zone === 'clock' && count('gild') < 24 && rng() < dt * 6) ps.emit('gild', cam.x + rng() * view.w, cam.y + rng() * view.h);
  if (zone === 'lighthouse' && storm && count('rain') < 60) for (let i = 0; i < 2; i++) if (rng() < dt * 40) ps.emit('rain', cam.x + rng() * (view.w + 60), cam.y - 8);
  if (count('firefly') < 18 && rng() < dt * 6) ps.emit('firefly', cam.x + rng() * view.w, cam.y + rng() * view.h);
  if (count('dust') < 30 && rng() < dt * 8) ps.emit('dust', cam.x + rng() * view.w, cam.y + rng() * view.h);
  if (top > 6 && rng() < dt * 0.8) ps.emit('leaf', cam.x - 4, cam.y + rng() * view.h * 0.8);
  for (const l of world.lanterns) {
    if (!l.lit || l.y > top + 1 || l.y < bot - 1) continue;
    if (rng() < dt * 1.2) ps.emit('spark', l.x * TS + 3 + rng() * 2, -(l.y + 1) * TS + 2, 1, { c: LANTERN_RGB[l.color] });
  }
  for (const d of world.decor) {
    if (d.kind !== 'chimney' || d.y > top + 4 || d.y < bot - 1) continue;
    if (rng() < dt * 3) ps.emit('smoke', d.x * TS + 4 + rng() * 2, -(d.y + 1) * TS + 6);
  }
}
