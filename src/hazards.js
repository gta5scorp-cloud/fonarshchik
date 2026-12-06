import { isSolid } from './world.js';
// Area attacks the bosses leave in the world. Each shows itself before it can hurt:
//   web   - a sticky patch on the floor: the flame crawls through it (a dash still tears free);
//   bolt  - a ghost column flickers, then lightning strikes straight down it;
//   shock - a wave runs along the floor away from a slam;
//   echo  - (the shade) a dark copy of the flame that follows its path a moment behind;
//   ring  - a ring that grows from a point with a gap in it: slip through the gap or dash across;
//   sweep - a ghost line shows, then a beam sweeps from one angle to another;
//   fire  - flames on the floor for a while;
//   drop  - a mark on the floor and a glow above, then something heavy falls there;
//   pillar- the floor cracks and glows, then a column erupts upward.
// A friendly hazard (the flame's own: a meteor's shock waves) hurts shadows instead.
// the top of the floor under (x, y), world px (or y + 200 if there is none near)
export function floorBelow(world, x, y) {
  const tx = Math.floor(x / 8); let ty = -Math.floor(y / 8) - 1;
  for (let i = 0; i < 40; i++, ty--) {
    if (isSolid(world.get(tx, ty))) return -(ty + 1) * 8;
  }
  return y + 200;
}
const ang = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function hurtFoes(g, h, test, dmg) {
  h.hit = h.hit || new Set();
  for (const e of g.enemies) {
    if (!e.alive || e.prop || e.hidden || h.hit.has(e) || !test(e)) continue;
    h.hit.add(e); e.hp -= dmg; e.flash = 0.15; e.stagger = Math.max(e.stagger || 0, 0.4); g.combat._killCheck(e);
    g.combat.frame.push({ e, dmg, crit: false });
  }
  for (const b of g.bosses) if (b.alive && b.active && !b.hidden && !h.hit.has(b) && test(b)) { h.hit.add(b); b.onHit(dmg); g.combat.frame.push({ e: b, dmg, crit: false }); }
}
export function updateHazards(g, dt) {
  const p = g.player;
  for (const h of g.hazards) {
    h.t += dt;
    if (h.kind === 'ring') {
      if (h.t < 0) continue; // a ring that waits its turn
      h.r = (h.r0 || 8) + h.sp * h.t;
      if (h.t > h.life) { h.dead = true; continue; }
      const dx = p.x - h.x, dy = p.y - h.y, d = Math.hypot(dx, dy);
      if (Math.abs(d - h.r) < 3.5 && Math.abs(ang(Math.atan2(dy, dx) - h.gap)) > h.gw / 2) p.hurt(1);
    } else if (h.kind === 'sweep') {
      if (h.t < h.tell) continue;
      const k = Math.min(1, (h.t - h.tell) / h.dur); h.a = h.a0 + (h.a1 - h.a0) * k;
      if (h.t > h.tell + h.dur + 0.1) { h.dead = true; continue; }
      const ux = Math.cos(h.a), uy = Math.sin(h.a), dx = p.x - h.x, dy = p.y - h.y, s = dx * ux + dy * uy;
      if (s > 6 && s < h.len && Math.abs(dx * uy - dy * ux) < (h.w || 5) / 2 + 2.5) p.hurt(1);
    } else if (h.kind === 'fire') {
      if (h.t > h.life) h.dead = true;
      else if (h.t > 0.3 && Math.abs(p.x - h.x) < h.w / 2 && p.y > h.y - 10 && p.y < h.y + 3) p.hurt(1);
    } else if (h.kind === 'drop') {
      if (h.t >= h.tell && !h.fell) {
        h.fell = true;
        g.combat.spawnHostile(h.x, h.top + 4, 0, 240, true);
        const s = g.combat.shots[g.combat.shots.length - 1]; s[h.look || 'tear'] = true;
        if (h.land === 'fire' || h.fire) s.onLand = (q) => g.hazards.push({ kind: 'fire', t: 0, x: q.x, y: h.floor, w: 18, life: 2.2 });
        else if (h.land === 'web') s.onLand = (q) => g.hazards.push({ kind: 'web', t: 0, x: q.x, y: h.floor, w: 22, life: 5 });
      }
      if (h.t > h.tell + 0.2) h.dead = true;
    } else if (h.kind === 'pillar') {
      if (h.t >= h.tell && !h.up) { h.up = true; g.events.push({ type: 'pillar', x: h.x, y: h.y }); }
      if (h.up && h.t < h.tell + 0.55 && Math.abs(p.x - h.x) < h.w / 2 + 2 && p.y < h.y && p.y > h.y - h.h) p.hurt(1);
      if (h.t > h.tell + 0.7) h.dead = true;
    } else if (h.kind === 'shock' && h.friendly) {
      h.front = h.x + h.dir * h.t * 170;
      if (h.t < h.life) hurtFoes(g, h, (e) => Math.abs(e.x - h.front) < 7 && e.y > h.y - 16 && e.y < h.y + 4, h.dmg || 2);
      if (h.t > h.life) h.dead = true;
    } else if (h.kind === 'web') {
      if (h.t > h.life) h.dead = true;
      else if (h.t > 0.2 && Math.abs(p.x - h.x) < h.w / 2 && p.y > h.y - 12 && p.y < h.y + 4 && !p.dashing) {
        const k = Math.pow(0.0001, dt); p.vx *= k; p.vy *= k;
      }
    } else if (h.kind === 'bolt') {
      if (h.t >= h.tell && !h.struck) { h.struck = true; g.events.push({ type: 'thunder', x: h.x, y: h.y1 }); }
      if (h.struck && h.t < h.tell + 0.2 && Math.abs(p.x - h.x) < h.w / 2 + 2 && p.y > h.y0 && p.y < h.y1) p.hurt(1);
      if (h.t > h.tell + 0.45) h.dead = true;
    } else if (h.kind === 'shock') {
      h.front = h.x + h.dir * h.t * 160;
      if (h.t < h.life && Math.abs(p.x - h.front) < 5 && p.y > h.y - 12 && p.y < h.y + 4) p.hurt(1);
      if (h.t > h.life) h.dead = true;
    } else if (h.kind === 'echo') {
      // replays where the flame was `delay` seconds ago
      const hist = g.history, at = g.time - h.delay;
      let q = null; for (let i = hist.length - 1; i >= 0; i--) if (hist[i].t <= at) { q = hist[i]; break; }
      if (q) { h.x = q.x; h.y = q.y; h.on = true; }
      if (h.on && h.t > 0.4 && h.t < h.life && Math.hypot(p.x - h.x, p.y - h.y) < 6) p.hurt(1);
      if (h.t > h.life) h.dead = true;
    }
  }
  g.hazards = g.hazards.filter(h => !h.dead);
  // a short memory of the flame's path, for the echoes
  g.history.push({ t: g.time, x: p.x, y: p.y });
  while (g.history.length && g.history[0].t < g.time - 3) g.history.shift();
}

export function drawHazards(c, g, cm, tt) {
  for (const h of g.hazards) {
    if (h.kind === 'web') { // grey strands in a loose net, fading at the end
      const a = Math.min(1, h.t / 0.2, (h.life - h.t) / 0.8), x0 = Math.round(h.x - h.w / 2 - cm.x), y = Math.round(h.y - cm.y);
      for (let i = 0; i < h.w; i++) {
        const hh = 3 + ((i * 7) % 5);
        c.fillStyle = `rgba(220,212,240,${0.8 * a})`; if (i % 3 === 0) c.fillRect(x0 + i, y - hh, 1, hh);
        c.fillStyle = `rgba(190,180,220,${0.6 * a})`; c.fillRect(x0 + i, y - 1 - Math.round(Math.abs(Math.sin(i * 0.7)) * 3), 1, 1);
      }
      c.fillStyle = `rgba(240,235,255,${0.6 * a})`; c.fillRect(x0, y - 1, h.w, 1);
    } else if (h.kind === 'bolt') {
      const x = Math.round(h.x - cm.x), y0 = Math.round(h.y0 - cm.y), y1 = Math.round(h.y1 - cm.y);
      if (!h.struck) { // the tell: a thin flickering column, thicker as it nears
        const k = h.t / h.tell; if (Math.floor(tt * (10 + k * 20)) % 2) continue;
        for (let y = y0; y < y1; y += 3) { c.fillStyle = `rgba(190,170,255,${0.2 + 0.5 * k})`; c.fillRect(x, y, 1, 2); }
        c.fillStyle = `rgba(230,220,255,${0.4 + 0.5 * k})`; c.fillRect(x - 3, y1 - 2, 7, 1);
      } else if (h.t < h.tell + 0.3) { // the strike: a jagged white bolt with a violet halo
        let xx = x;
        for (let y = y0; y < y1; y += 4) {
          const nx = x + Math.round(Math.sin(y * 0.9 + h.x) * 2 + (Math.random() - 0.5) * 2);
          c.fillStyle = 'rgba(170,140,255,0.6)'; c.fillRect(Math.min(xx, nx) - 2, y, Math.abs(nx - xx) + 5, 4);
          c.fillStyle = 'rgb(250,248,255)'; c.fillRect(Math.min(xx, nx), y, Math.abs(nx - xx) + 1, 4);
          xx = nx;
        }
      }
    } else if (h.kind === 'shock' && h.t < h.life) {
      const x = Math.round(h.front - cm.x), y = Math.round(h.y - cm.y), a = 1 - h.t / h.life;
      const C = h.friendly ? [255, 200, 110] : [220, 140, 255], E = h.friendly ? '255,250,220' : '255,230,255';
      for (let i = 0; i < 6; i++) { c.fillStyle = `rgba(${C[0]},${C[1]},${C[2]},${a * (1 - i / 6)})`; c.fillRect(x - h.dir * i * 2, y - 6 + i, 2, 6 - i); }
      c.fillStyle = `rgba(${E},${a})`; c.fillRect(x, y - 7, 1, 7);
    } else if (h.kind === 'ring' && h.t >= 0 && h.r != null) {
      const C = h.col || [200, 120, 255], a = Math.min(1, h.t / 0.15, (h.life - h.t) / 0.4), n = Math.max(24, Math.round(h.r * 1.2));
      for (let i = 0; i < n; i++) {
        const q = i / n * Math.PI * 2; if (Math.abs(ang(q - h.gap)) < h.gw / 2) continue;
        const x = Math.round(h.x + Math.cos(q) * h.r - cm.x), y = Math.round(h.y + Math.sin(q) * h.r - cm.y);
        c.fillStyle = `rgba(${C[0]},${C[1]},${C[2]},${0.55 * a})`; c.fillRect(x - 1, y - 1, 3, 3);
        c.fillStyle = `rgba(255,245,255,${0.9 * a})`; c.fillRect(x, y, 1, 1);
      }
      // the gap's edges glow brighter: the way through
      for (const sd of [-1, 1]) { const q = h.gap + sd * h.gw / 2; c.fillStyle = `rgba(255,255,200,${a})`; c.fillRect(Math.round(h.x + Math.cos(q) * h.r - cm.x) - 1, Math.round(h.y + Math.sin(q) * h.r - cm.y) - 1, 2, 2); }
    } else if (h.kind === 'sweep') {
      const C = h.col || [190, 110, 255], x0 = h.x - cm.x, y0 = h.y - cm.y;
      if (h.t < h.tell) { // the ghost line where it starts, and a faint arc of where it will go
        const k = h.t / h.tell; if (Math.floor(tt * (8 + k * 16)) % 2) continue;
        for (let d = 8; d < h.len; d += 4) { c.fillStyle = `rgba(${C[0]},${C[1]},${C[2]},${0.25 + 0.5 * k})`; c.fillRect(Math.round(x0 + Math.cos(h.a0) * d), Math.round(y0 + Math.sin(h.a0) * d), 1, 1); }
        for (let q = 0; q <= 1; q += 0.08) { const a = h.a0 + (h.a1 - h.a0) * q; c.fillStyle = `rgba(${C[0]},${C[1]},${C[2]},0.35)`; c.fillRect(Math.round(x0 + Math.cos(a) * 26), Math.round(y0 + Math.sin(a) * 26), 1, 1); }
      } else if (h.a != null) {
        const ux = Math.cos(h.a), uy = Math.sin(h.a), w = h.w || 5;
        for (let d = 6; d < h.len; d += 2) {
          const bx = Math.round(x0 + ux * d), by = Math.round(y0 + uy * d);
          c.fillStyle = `rgba(${C[0]},${C[1]},${C[2]},0.5)`; c.fillRect(bx - (w >> 1), by - (w >> 1), w, w);
          c.fillStyle = 'rgb(255,245,255)'; c.fillRect(bx, by, 1, 1);
        }
      }
    } else if (h.kind === 'fire') {
      const a = Math.min(1, h.t / 0.3, (h.life - h.t) / 0.5), x0 = Math.round(h.x - h.w / 2 - cm.x), y = Math.round(h.y - cm.y);
      for (let i = 0; i < h.w; i += 2) {
        const f = Math.sin(tt * 14 + i * 1.7 + h.x) * 0.5 + 0.5, hh = 2 + Math.round(f * 5);
        c.fillStyle = `rgba(255,${120 + Math.round(f * 80)},60,${0.8 * a})`; c.fillRect(x0 + i, y - hh, 2, hh);
        c.fillStyle = `rgba(255,240,170,${a})`; c.fillRect(x0 + i, y - 1, 2, 1);
      }
    } else if (h.kind === 'drop' && !h.fell) {
      const k = h.t / h.tell, x = Math.round(h.x - cm.x), fy = Math.round(h.floor - cm.y), ty = Math.round(h.top - cm.y);
      if (Math.floor(tt * (6 + k * 18)) % 2) continue;
      const C = h.col || [255, 150, 210], w = 2 + Math.round(k * 4);
      c.fillStyle = `rgba(${C[0]},${C[1]},${C[2]},${0.4 + 0.5 * k})`; c.fillRect(x - w, fy - 1, w * 2 + 1, 1); c.fillRect(x - 1, ty, 3, 2 + Math.round(k * 3));
    } else if (h.kind === 'pillar') {
      const C = h.col || [190, 110, 255], x = Math.round(h.x - cm.x), y = Math.round(h.y - cm.y);
      if (!h.up) { // cracks of light on the floor
        const k = h.t / h.tell;
        for (let i = -h.w / 2; i <= h.w / 2; i++) if ((i * 7 + Math.floor(tt * 20)) % 3 === 0 || k > 0.7) { c.fillStyle = `rgba(${C[0]},${C[1]},${C[2]},${0.3 + 0.6 * k})`; c.fillRect(x + i, y - 1 - Math.round(Math.abs(Math.sin(i)) * k * 2), 1, 1); }
      } else if (h.t < h.tell + 0.7) {
        const k = Math.min(1, (h.t - h.tell) / 0.08), fade = Math.min(1, (h.tell + 0.7 - h.t) / 0.25), H = Math.round(h.h * k);
        c.fillStyle = `rgba(${C[0]},${C[1]},${C[2]},${0.55 * fade})`; c.fillRect(x - h.w / 2 - 1, y - H, h.w + 2, H);
        c.fillStyle = `rgba(255,245,255,${0.9 * fade})`; c.fillRect(x - 1, y - H, 2, H);
        for (let j = 0; j < H; j += 5) { c.fillStyle = `rgba(255,255,255,${0.6 * fade})`; c.fillRect(x - h.w / 2 + ((j * 3 + Math.floor(tt * 30)) % h.w), y - j, 1, 2); }
      }
    } else if (h.kind === 'echo' && h.on) { // a flame of darkness with a violet rim
      const a = Math.min(1, h.t / 0.4, (h.life - h.t) / 0.5), x = Math.round(h.x - cm.x), y = Math.round(h.y - cm.y);
      c.fillStyle = `rgba(150,90,230,${0.7 * a})`; c.fillRect(x - 3, y - 3, 7, 7);
      c.fillStyle = `rgba(10,2,24,${0.95 * a})`; c.fillRect(x - 2, y - 2, 5, 5); c.fillRect(x - 1, y - 5 + Math.round(Math.sin(tt * 12 + h.delay) * 1), 3, 3);
      c.fillStyle = `rgba(255,120,200,${a})`; c.fillRect(x - 1, y - 1, 1, 1); c.fillRect(x + 1, y - 1, 1, 1);
    }
  }
}
