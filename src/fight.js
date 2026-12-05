// The fight between the flame and the shadows, past the auto-fire of combat.js:
//   ram     - a dash through a shadow hits it hard and throws it back;
//   dodge   - a dash through an attack (a shot, a beam, a claw) slows time, refreshes the dash,
//             and shots it touched fly back as gold sparks;
//   heat    - hits build heat; at full heat the sparks burn twice as hard, and the next Вспышка
//             becomes a Сверхновая (wide, heavy, it stuns bosses);
//   poise   - bosses can be broken: rams, reflected shots and a Сверхновая wear their poise down,
//             then they are stunned for a while and take double damage;
//   blaze   - (ability) the dash leaves a trail of fire that sets shadows alight;
//   shield  - (ability, in player.js) a ring of light takes one blow, and grows back.
export const HEAT_HIT = 0.045, HEAT_KILL = 0.1, HEAT_DODGE = 0.2;
export const RAM_DMG = 2, NOVA_R = 100, NOVA_DMG = 8, STUN_T = 2.6, POISE = 14;
export const SLOW_T = 0.5, SLOW_K = 0.35;

export function addHeat(g, n) {
  const was = g.heat >= 1;
  g.heat = Math.min(1, g.heat + n); g.heatIdle = 0;
  if (!was && g.heat >= 1) {
    g.events.push({ type: 'heatFull' });
    if (!g.seen.has('heatHint')) { g.seen.add('heatHint'); g.say(g.player.abilities.has('flash') ? 'heatNova' : 'heatHint'); }
  }
}

export function addPoise(g, b, n) {
  if (!b || !b.alive || !b.active || b.stun > 0) return;
  b.poise = (b.poise || 0) + n; b.poiseT = 0;
  if (b.poise < (b.poiseMax || POISE)) return;
  b.poise = 0; b.stun = STUN_T;
  // a broken boss drops what it was doing
  if ('beam' in b) b.beam = null;
  if (Array.isArray(b.hands)) b.hands = [];
  if (Array.isArray(b.marks)) b.marks = [];
  if (b.state && b.state !== 'wait') { b.state = 'wait'; b.timer = 1; }
  g.events.push({ type: 'stun', x: b.x, y: b.y });
}

// a stunned boss takes double damage
export function armBoss(b) {
  const hit = b.onHit.bind(b);
  b.onHit = (dmg, s) => { if (b.trans > 0) return; hit(b.stun > 0 ? dmg * 2 : dmg, s); };
  b.stun = 0; b.poise = 0; b.poiseT = 0;
}

// after the combat step: heat, dodges, rams, the fire trail, poise recovery
export function fightUpdate(g, dt, live) {
  const p = g.player, c = g.combat;
  g.dodgeCd = Math.max(0, (g.dodgeCd || 0) - dt);
  // heat: what the sparks did this frame
  for (const h of c.frame) {
    const boss = g.bosses.includes(h.e);
    addHeat(g, h.kill ? HEAT_KILL : HEAT_HIT * (boss ? 0.7 : 1));
    if (boss && h.s && h.s.reflect) addPoise(g, h.e, 3);
  }
  c.frame.length = 0;
  g.heatIdle = (g.heatIdle || 0) + dt;
  if (g.heatIdle > 3.5 && g.heat > 0) g.heat = Math.max(0, g.heat - dt * 0.12);
  c.hot = g.heat >= 1;
  // a dash through an attack
  if (p.dodged) {
    p.dodged = false;
    if (g.dodgeCd <= 0) {
      g.slowT = SLOW_T; g.dodgeCd = 0.9; p.dashCd = 0; addHeat(g, HEAT_DODGE);
      g.events.push({ type: 'dodge', x: p.x, y: p.y });
      if (!g.seen.has('dodgeHint')) { g.seen.add('dodgeHint'); g.say('dodgeHint'); }
    }
  }
  if (c.reflected) { g.events.push({ type: 'reflect', x: p.x, y: p.y, n: c.reflected }); c.reflected = 0; }
  // ram
  if (p.dashing) {
    const dmg = RAM_DMG + (p.abilities.has('blaze') ? 1 : 0);
    for (const e of live) {
      if (!e.alive || e.hidden || g.rammed.has(e)) continue;
      if (Math.hypot(e.x - p.x, e.y - p.y) > (e.r || 4) + 5) continue;
      g.rammed.add(e);
      const boss = g.bosses.includes(e);
      if (boss) { e.onHit(dmg); addPoise(g, e, 4); }
      else {
        if (e.guard) { e.guard = false; e.stagger = 1.4; } // a shield-bearer's shield shatters
        else e.hp -= dmg;
        e.flash = 0.15; e.kx = p.dx * 140; e.ky = p.dy * 140; e.stagger = Math.max(e.stagger || 0, 0.5);
        c._killCheck(e);
      }
      addHeat(g, HEAT_HIT * 2);
      g.events.push({ type: 'ram', x: e.x, y: e.y, boss });
      if (!g.seen.has('ramHint') && !boss) { g.seen.add('ramHint'); g.say('ramHint'); }
    }
    if (p.abilities.has('blaze')) {
      const last = g.trail[g.trail.length - 1];
      if (!last || Math.hypot(last.x - p.x, last.y - p.y) > 5) g.trail.push({ x: p.x, y: p.y, t: 1.3 });
    }
  } else if (g.rammed.size) g.rammed.clear();
  // the fire trail burns what crosses it
  for (const f of g.trail) f.t -= dt;
  g.trail = g.trail.filter(f => f.t > 0);
  if (g.trail.length) for (const e of live) {
    if (!e.alive) continue;
    e.trailCd = Math.max(0, (e.trailCd || 0) - dt);
    if (e.trailCd > 0) continue;
    if (!g.trail.some(f => Math.hypot(f.x - e.x, f.y - e.y) < (e.r || 4) + 5)) continue;
    e.trailCd = 0.45;
    if (g.bosses.includes(e)) e.onHit(1); else { e.burn = Math.max(e.burn || 0, 1.3); e.hp -= 1; e.flash = 0.08; c._killCheck(e); }
  }
  // poise grows back if the boss is left alone
  for (const b of g.bosses) { b.poiseT = (b.poiseT || 0) + dt; if (b.poiseT > 5) b.poise = Math.max(0, (b.poise || 0) - dt * 4); }
}
