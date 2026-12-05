// Area attacks the bosses leave in the world. Each shows itself before it can hurt:
//   web   - a sticky patch on the floor: the flame crawls through it (a dash still tears free);
//   bolt  - a ghost column flickers, then lightning strikes straight down it;
//   shock - a wave runs along the floor away from a slam;
//   echo  - (the shade) a dark copy of the flame that follows its path a moment behind.
export function updateHazards(g, dt) {
  const p = g.player;
  for (const h of g.hazards) {
    h.t += dt;
    if (h.kind === 'web') {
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
      for (let i = 0; i < 6; i++) { c.fillStyle = `rgba(220,140,255,${a * (1 - i / 6)})`; c.fillRect(x - h.dir * i * 2, y - 6 + i, 2, 6 - i); }
      c.fillStyle = `rgba(255,230,255,${a})`; c.fillRect(x, y - 7, 1, 7);
    } else if (h.kind === 'echo' && h.on) { // a flame of darkness with a violet rim
      const a = Math.min(1, h.t / 0.4, (h.life - h.t) / 0.5), x = Math.round(h.x - cm.x), y = Math.round(h.y - cm.y);
      c.fillStyle = `rgba(150,90,230,${0.7 * a})`; c.fillRect(x - 3, y - 3, 7, 7);
      c.fillStyle = `rgba(10,2,24,${0.95 * a})`; c.fillRect(x - 2, y - 2, 5, 5); c.fillRect(x - 1, y - 5 + Math.round(Math.sin(tt * 12 + h.delay) * 1), 3, 3);
      c.fillStyle = `rgba(255,120,200,${a})`; c.fillRect(x - 1, y - 1, 1, 1); c.fillRect(x + 1, y - 1, 1, 1);
    }
  }
}
