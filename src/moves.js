// The flame's moves beyond the auto-fire, the ram and the flash (fight.js):
//   meteor  - a dash straight down into the floor strikes like a falling star: a blast round the
//             landing and two shock waves running along the floor;
//   whirl   - three rams close together end in a whirl of fire round the flame;
//   charge  - let go of the stick and the flame gathers itself; the next spark is a star lance
//             that pierces up to three shadows, hits hard and wears a boss's poise down;
//   execute - a ram on a dazed shadow (stagger) hits twice as hard;
//   orbit   - (ability) two embers circle the flame, burning shadows and snuffing shots;
//   chain   - (ability) a critical spark jumps on as lightning to three more shadows;
//   mirage  - (ability) each dash leaves a mirror flame that bursts a moment later.
import { addHeat, addCombo, addPoise } from './fight.js';

export const METEOR_R = 32, METEOR_DMG = 3, WHIRL_R = 40, WHIRL_DMG = 3, WHIRL_CHAIN = 1.6;
export const CHARGE_T = 0.9; // lance damage and pierce live in combat.js
export const ORBIT_R = 15, ORBIT_DMG = 1, CHAIN_DMG = 2, CHAIN_R = 64, MIRAGE_T = 0.35, MIRAGE_R = 24, MIRAGE_DMG = 2;

// a blow that lands on every shadow (and boss) within r of (x, y)
export function blast(g, x, y, r, dmg, push = 160, opts = {}) {
  let n = 0;
  for (const e of g.enemies) {
    if (!e.alive || e.hidden) continue;
    const dx = e.x - x, dy = e.y - y, d = Math.hypot(dx, dy);
    if (d > r + (e.r || 4)) continue;
    if (e.prop) { e.hp = 0; g.combat._killCheck(e); continue; }
    hitFoe(g, e, dmg);
    e.kx = dx / (d || 1) * push; e.ky = dy / (d || 1) * push; e.stagger = Math.max(e.stagger || 0, opts.stagger || 0.6);
    if (opts.breakGuard) e.guard = false;
    g.combat._killCheck(e); n++;
  }
  for (const b of g.bosses) if (b.alive && b.active && !b.hidden && Math.hypot(b.x - x, b.y - y) < r + b.r) { b.onHit(dmg); g.combat.frame.push({ e: b, dmg, crit: false, move: true }); if (opts.poise) addPoise(g, b, opts.poise); n++; }
  if (opts.shots) g.combat.shots = g.combat.shots.filter(s => !(s.hostile && Math.hypot(s.x - x, s.y - y) < opts.shots));
  return n;
}
// damage on a shadow, through its ward if it has one
export function hitFoe(g, e, dmg) {
  if (e.ward > 0) { e.ward--; e.flash = 0.1; g.events.push({ type: 'wardHit', x: e.x, y: e.y }); return false; }
  e.hp -= e.daze > 0 ? dmg * 2 : dmg; e.flash = 0.15;
  g.combat.frame.push({ e, dmg, crit: false, move: true });
  return true;
}

export function movesInit(g) {
  g.charge = 0; g.ramChain = []; g.orbitA = 0; g.mirages = []; g.bolts = [];
}

export function movesUpdate(g, dt, live, steering) {
  const p = g.player, c = g.combat;
  // ---- the star charge: it gathers while the flame is left alone (not steered, not dashing)
  if (p.dead || steering || p.dashing) { if (g.charge < 1) g.charge = Math.max(0, g.charge - dt * 4); }
  else if (g.charge < 1) {
    g.charge = Math.min(1, g.charge + dt / CHARGE_T);
    if (g.charge >= 1) { g.events.push({ type: 'charged', x: p.x, y: p.y }); if (!g.seen.has('chargeHint') && live.some(e => !e.prop)) { g.seen.add('chargeHint'); g.say('chargeHint'); } }
  }
  c.charged = g.charge >= 1;
  if (c.lanced) { c.lanced = false; g.charge = 0; g.events.push({ type: 'lance', x: p.x, y: p.y }); }

  // ---- the meteor: a dash down into the floor
  if (p.impact) {
    p.impact = false;
    const fy = p.y + 4;
    const n = blast(g, p.x, p.y, METEOR_R, METEOR_DMG, 200, { stagger: 0.9, poise: 4, breakGuard: true });
    for (const dir of [-1, 1]) g.hazards.push({ kind: 'shock', friendly: true, t: 0, x: p.x + dir * 6, y: fy, dir, life: 0.55, dmg: 2 });
    p.vy = -90; p.dashT = 0; p.inv = Math.max(p.inv, 0.3);
    addHeat(g, 0.1 + n * 0.05); if (n) addCombo(g, n);
    g.stats.meteors = (g.stats.meteors || 0) + 1;
    g.events.push({ type: 'meteor', x: p.x, y: fy, n });
    if (!g.seen.has('meteorHint')) g.seen.add('meteorHint');
  }

  // ---- mirage: mirror flames left by dashes burst after a moment
  for (const m of g.mirages) {
    m.t -= dt;
    if (m.t <= 0 && !m.done) {
      m.done = true;
      const n = blast(g, m.x, m.y, MIRAGE_R, MIRAGE_DMG, 120, { stagger: 0.4, poise: 1 });
      if (n) addHeat(g, 0.05);
      g.events.push({ type: 'mirage', x: m.x, y: m.y });
    }
  }
  g.mirages = g.mirages.filter(m => m.t > -0.3);

  // ---- orbit: two embers circling the flame
  if (p.abilities.has('orbit') && !p.dead) {
    g.orbitA += dt * 5.2;
    for (let k = 0; k < 2; k++) {
      const a = g.orbitA + k * Math.PI, ox = p.x + Math.cos(a) * ORBIT_R, oy = p.y + Math.sin(a) * ORBIT_R;
      for (const e of live) {
        if (!e.alive || e.hidden) continue;
        e.orbCd = Math.max(0, (e.orbCd || 0) - dt / 2); // two embers tick it down
        if (e.orbCd > 0 || Math.hypot(e.x - ox, e.y - oy) > (e.r || 4) + 3) continue;
        e.orbCd = 0.5;
        if (g.bosses.includes(e)) { e.onHit(ORBIT_DMG); c.frame.push({ e, dmg: ORBIT_DMG, crit: false, move: true }); }
        else if (e.prop) { e.hp = 0; c._killCheck(e); }
        else { hitFoe(g, e, ORBIT_DMG); c._killCheck(e); }
        g.events.push({ type: 'orbitHit', x: ox, y: oy });
      }
      const before = c.shots.length;
      c.shots = c.shots.filter(s => !(s.hostile && !s.frozen && Math.hypot(s.x - ox, s.y - oy) < 5));
      if (c.shots.length < before) g.events.push({ type: 'orbitBlock', x: ox, y: oy });
    }
  }

  // ---- chain lightning from critical sparks (read from this frame's hits before fight.js clears them)
  if (p.abilities.has('chain')) {
    for (const h of c.frame) {
      if (!h.crit || h.chain || h.move || !h.e || h.e.prop) continue;
      let from = h.e; const hit = new Set([h.e]), pts = [{ x: from.x, y: from.y }];
      for (let k = 0; k < 3; k++) {
        let best = null, bd = CHAIN_R;
        for (const e of live) { if (!e.alive || e.hidden || e.prop || hit.has(e)) continue; const d = Math.hypot(e.x - from.x, e.y - from.y); if (d < bd) { bd = d; best = e; } }
        if (!best) break;
        hit.add(best); pts.push({ x: best.x, y: best.y });
        if (g.bosses.includes(best)) best.onHit(CHAIN_DMG); else { hitFoe(g, best, CHAIN_DMG); c._killCheck(best); }
        from = best;
      }
      if (pts.length > 1) { g.bolts.push({ pts, t: 0.25 }); g.events.push({ type: 'chain', x: pts[0].x, y: pts[0].y }); }
    }
    for (const h of c.frame) if (h.move) h.chain = true;
  }
  for (const b of g.bolts) b.t -= dt;
  g.bolts = g.bolts.filter(b => b.t > 0);
}

// called by fight.js for every ram: execute on dazed shadows, the whirl after three
export function onRam(g, e, boss) {
  const t = g.time;
  g.ramChain = g.ramChain.filter(r => t - r < WHIRL_CHAIN);
  g.ramChain.push(t);
  if (g.ramChain.length >= 3) {
    g.ramChain = [];
    const p = g.player;
    const n = blast(g, p.x, p.y, WHIRL_R, WHIRL_DMG, 230, { stagger: 0.8, poise: 3, shots: 34 });
    p.dashCd = 0; p.inv = Math.max(p.inv, 0.35);
    addHeat(g, 0.15); addCombo(g, 2 + n);
    g.stats.whirls = (g.stats.whirls || 0) + 1;
    g.events.push({ type: 'whirl', x: p.x, y: p.y, n });
    if (!g.seen.has('whirlHint')) { g.seen.add('whirlHint'); g.say('whirlHint'); }
  }
}

export function onDash(g) {
  if (g.player.abilities.has('mirage')) g.mirages.push({ x: g.player.x, y: g.player.y, t: MIRAGE_T, t0: MIRAGE_T });
}

// ---- drawing (world canvas, camera-relative)
export function drawMoves(c, g, cm, tt) {
  const p = g.player;
  // the gathering star charge: a ring closing in on the flame, a white star when full
  if (g.charge > 0.05 && !p.dead) {
    const x = Math.round(p.x - cm.x), y = Math.round(p.y - cm.y);
    if (g.charge < 1) {
      const n = 12, r = Math.round(14 - g.charge * 6), lit = Math.floor(g.charge * n);
      for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + i / n * Math.PI * 2; c.fillStyle = i < lit ? 'rgba(255,240,190,0.9)' : 'rgba(255,200,120,0.25)'; c.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), 1, 1); }
    } else {
      const k = 3 + Math.round(Math.sin(tt * 10) * 1.2);
      c.fillStyle = 'rgba(255,250,230,0.95)'; c.fillRect(x - k - 2, y, 2 * k + 5, 1); c.fillRect(x, y - k - 2, 1, 2 * k + 5);
      c.fillStyle = 'rgba(255,220,140,0.6)'; c.fillRect(x - 2, y - 2, 1, 1); c.fillRect(x + 2, y - 2, 1, 1); c.fillRect(x - 2, y + 2, 1, 1); c.fillRect(x + 2, y + 2, 1, 1);
    }
  }
  // orbit embers with short tails
  if (p.abilities.has('orbit') && !p.dead) for (let k = 0; k < 2; k++) for (let j = 3; j >= 0; j--) {
    const a = g.orbitA + k * Math.PI - j * 0.18, x = Math.round(p.x + Math.cos(a) * ORBIT_R - cm.x), y = Math.round(p.y + Math.sin(a) * ORBIT_R - cm.y);
    c.fillStyle = j === 0 ? 'rgb(255,250,220)' : `rgba(255,${170 - j * 25},70,${0.8 - j * 0.18})`; c.fillRect(x - (j ? 0 : 1), y - (j ? 0 : 1), j ? 1 : 3, j ? 1 : 3);
  }
  // mirror flames: a pale copy that swells, then bursts
  for (const m of g.mirages) {
    const x = Math.round(m.x - cm.x), y = Math.round(m.y - cm.y);
    if (!m.done) {
      const k = 1 - m.t / m.t0, r = 2 + Math.round(k * 2);
      c.fillStyle = `rgba(170,230,255,${0.4 + 0.4 * k})`; c.fillRect(x - r, y - r, r * 2 + 1, r * 2 + 1);
      c.fillStyle = 'rgba(240,250,255,0.9)'; c.fillRect(x - 1, y - 2, 3, 4);
    } else {
      const k = -m.t / 0.3, r = Math.round(MIRAGE_R * Math.min(1, k * 1.6));
      for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; c.fillStyle = `rgba(190,240,255,${0.8 * (1 - k)})`; c.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), 2, 2); }
    }
  }
  // chain lightning: jagged white-blue strokes between the shadows it jumped across
  for (const b of g.bolts) for (let i = 1; i < b.pts.length; i++) {
    const A = b.pts[i - 1], B = b.pts[i], n = Math.max(3, Math.round(Math.hypot(B.x - A.x, B.y - A.y) / 5));
    let lx = A.x, ly = A.y;
    for (let k = 1; k <= n; k++) {
      const q = k / n, jx = k < n ? (Math.random() - 0.5) * 6 : 0, jy = k < n ? (Math.random() - 0.5) * 6 : 0;
      const nx = A.x + (B.x - A.x) * q + jx, ny = A.y + (B.y - A.y) * q + jy;
      line(c, lx - cm.x, ly - cm.y, nx - cm.x, ny - cm.y, 'rgba(140,200,255,0.6)', 3);
      line(c, lx - cm.x, ly - cm.y, nx - cm.x, ny - cm.y, 'rgb(250,252,255)', 1);
      lx = nx; ly = ny;
    }
  }
}
function line(c, x0, y0, x1, y1, col, w) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  c.fillStyle = col;
  for (let i = 0; i <= n; i++) c.fillRect(Math.round(x0 + (x1 - x0) * i / n) - (w >> 1), Math.round(y0 + (y1 - y0) * i / n) - (w >> 1), w, w);
}
