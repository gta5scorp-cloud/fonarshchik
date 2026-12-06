// Bot playtest: flies the flame room to room along BFS paths (through the Star Gates between districts)
// for N seconds, reports errors and fps.
// Usage: node tools/playtest.mjs [seconds] [shotsDir]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [secs = '60', shots = '', from = ''] = process.argv.slice(2); // from: a room id to start at
const port = 8000 + Math.floor(Math.random() * 900);
const srv = spawn('python3', ['-m', 'http.server', String(port)], { cwd: root, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 600));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.stack || e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${port}/index.html?nosw&nosave&play&dash&pink&ghost&bubble${from ? '&room=' + from : ''}`);
  await page.waitForTimeout(800);
  await page.evaluate((from) => {
    const F = window.__fonar, TS = 8;
    const order = ['hub-street', 'hub-alley-w', 'cat-shaft', 'cat-flooded', 'cat-grotto', 'cat-crypt', 'cat-bones', 'cat-spitters', 'cat-secret1', 'cat-tunnels', 'cat-secret2', 'cat-deep', 'cat-preboss', 'cat-dead', 'cat-boss', 'cat-cocoon', 'roof-entry', 'roof-slope', 'roof-market', 'roof-clock', 'roof-laundry', 'roof-cliff', 'roof-dovecote', 'roof-bridge', 'roof-chimneys', 'roof-vanes', 'roof-belfry', 'roof-arena', 'roof-attic', 'clock-hall', 'clock-works', 'clock-vault', 'clock-stair', 'clock-pendulums', 'clock-archive', 'clock-cuckoo', 'clock-dial', 'clock-echo', 'cr-mouth', 'cr-hall', 'cr-geode', 'cr-garden', 'cr-boss', 'cr-lake', 'cr-heart', 'lh-stair', 'lh-lens'];
    const st = window.__bot = { i: from ? Math.max(0, order.indexOf(from)) : 0, visited: [], frames: 0, path: null, repath: 0 };
    const pass = (w, x, y) => { const t = w.get(x, y); return t === 0 || t === 9 || t === 10 || t === 14 || t === 15 || t === 18 || (t === 16 && x > 280 && y > 0); };
    const clear = (w, x, y) => pass(w, x, y) && pass(w, x + 1, y) && pass(w, x - 1, y) && pass(w, x, y + 1) && pass(w, x, y - 1);
    function bfs(w, sx, sy, room, ok = clear) {
      const key = (x, y) => (y - w.yMin) * w.W + x, prev = new Map([[key(sx, sy), -1]]), q = [[sx, sy]];
      while (q.length) {
        const [x, y] = q.shift();
        if (x >= room.x0 + 3 && x <= room.x1 - 3 && y >= room.y0 + 3 && y <= room.y1 - 3) {
          const out = []; let k = key(x, y);
          while (k !== -1) { out.push([k % w.W, Math.floor(k / w.W) + w.yMin]); k = prev.get(k); }
          return out.reverse();
        }
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy, k = key(nx, ny);
          if (prev.has(k) || !ok(w, nx, ny)) continue;
          prev.set(k, key(x, y)); q.push([nx, ny]);
        }
      }
      return null;
    }
    // the trials count as passed: their rune barriers fall
    for (const gt of F.game.world.gates) if (gt.kind === 'trial') for (const [x, y] of gt.tiles) F.game.world.set(x, y, 0);
    (function loop() { st.frames++; requestAnimationFrame(loop); })();
    setInterval(() => {
      const g = F.game; if (!g) return;
      if (F.mode !== 'play') { F.act(F.mode === 'map' || F.mode === 'shop' || F.mode === 'gates' || F.mode === 'travel' ? 'close' : F.mode === 'paused' || F.mode === 'journal' ? 'resume' : F.mode === 'memory' ? 'mem-next' : 'advance'); return; }
      g.player.hp = g.player.maxHp; // the bot tours; it does not fight for its life
      const p = g.player, tx = Math.floor(p.x / TS), ty = -Math.floor(p.y / TS) - 1;
      const room = g.world.byId[order[st.i % order.length]];
      // another district: only a Star Gate goes there (the bot steps through without the menu)
      if (g.room && g.room.zone !== room.zone) { g.lastGreat = 'p:' + room.zone; g._placeAt(g.lastGreat); g._spawnEnemies(); st.path = null; st.gates = (st.gates || 0) + 1; return; }
      if (g.room && g.room.id === room.id && tx > room.x0 + 2 && tx < room.x1 - 2) { st.visited.push(room.id); st.i++; st.path = null; return; }
      if (!st.path || --st.repath <= 0) { st.path = bfs(g.world, tx, ty, room) || bfs(g.world, tx, ty, room, pass); st.repath = 20; if (!st.path) { st.i++; return; } }
      let k = 0; for (let j = 0; j < st.path.length; j++) if (Math.abs(st.path[j][0] - tx) + Math.abs(st.path[j][1] - ty) < 2) k = j;
      const [wx, wy] = st.path[Math.min(st.path.length - 1, k + 3)];
      const dx = wx * TS + 4 - p.x, dy = -(wy + 1) * TS + 4 - p.y, d = Math.hypot(dx, dy) || 1;
      if (!F.joy.active) F.joy.down(60, 500, 'bot'); // push the stick toward the waypoint
      F.joy.move(60 + dx / d * 30, 500 + dy / d * 30, 'bot');
      const plank = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => g.world.get(tx + dx * 2, ty + dy * 2) === 10);
      if ((plank || (p.inWind && p.inWind.wall)) && Math.random() < 0.3) g.player.dash(wx * TS - p.x, -(wy + 1) * TS - p.y);
    }, 100);
  }, from);
  const t0 = Date.now(); let lastShot = 0, n = 0;
  while (Date.now() - t0 < +secs * 1000) {
    await page.waitForTimeout(1000);
    if (shots && Date.now() - lastShot > 8000) { lastShot = Date.now(); await page.screenshot({ path: path.join(shots, `bot-${n++}.png`) }); }
  }
  const r = await page.evaluate(() => ({ frames: window.__bot.frames, visited: window.__bot.visited, room: window.__fonar.game.room && window.__fonar.game.room.id, pos: [Math.floor(window.__fonar.game.player.x / 8), -Math.floor(window.__fonar.game.player.y / 8) - 1], target: window.__bot.i, sparks: window.__fonar.game.player.sparks }));
  console.log(`fps ${(r.frames / +secs).toFixed(1)}; rooms ${r.visited.length}: ${r.visited.join(' ')}; now in ${r.room} at ${r.pos} (target #${r.target}); sparks ${r.sparks}`);
  if (errors.length) { console.log('ERRORS:\n' + [...new Set(errors)].join('\n')); process.exitCode = 1; }
} finally { await browser.close(); srv.kill(); }
