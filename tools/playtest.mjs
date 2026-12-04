// Simulated play session: node tools/playtest.mjs [seconds] [cpuThrottle] [seed]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const [secs = '30', thr = '4', seed = '5'] = process.argv.slice(2);
const port = 8000 + Math.floor(Math.random() * 900);
const srv = spawn('python3', ['-m', 'http.server', String(port)], { cwd: new URL('..', import.meta.url).pathname, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 600));
const browser = await chromium.launch();
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });
  page.on('pageerror', e => errors.push(String(e.stack || e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: +thr });
  await page.goto(`http://localhost:${port}/index.html?seed=${seed}`);
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'shots/p0-title.png' });
  await page.mouse.click(195, 500); // start
  await page.evaluate(() => { window.__frames = 0; const f = () => { window.__frames++; requestAnimationFrame(f); }; requestAnimationFrame(f); });
  const t0 = Date.now();
  let shot = 1;
  await page.mouse.move(195, 300); await page.mouse.down();
  while (Date.now() - t0 < +secs * 1000) {
    // steer toward nearest unlit lantern above, else upward with zig-zag
    const tgt = await page.evaluate(() => {
      const g = window.__fonar.game, c = window.__fonar.cam; if (!g || g.state !== 'play') return null;
      const p = g.player; let best = null, bd = 1e9;
      for (const l of g.world.lanterns) { if (l.lit) continue; const lx = l.x * 8 + 4, ly = -(l.y + 1) * 8 + 4; const d = Math.hypot(lx - p.x, ly - p.y); if (ly < p.y + 20 && d < bd && d < 160) { bd = d; best = [lx, ly]; } }
      const [wx, wy] = best || [p.x + Math.sin(Date.now() / 700) * 50, p.y - 80];
      const cv = document.getElementById('screen').getBoundingClientRect(), vw = cv.width, scale = vw / (document.getElementById('screen').width / (window.devicePixelRatio || 1)) ;
      return [(wx - c.x) / (document.getElementById('screen').width / 3 / 1) , (wy - c.y)];
    });
    const st = await page.evaluate(() => { const g = window.__fonar.game; const c = window.__fonar.cam; if (!g) return null; return { mode: window.__fonar.mode, px: g.player.x - c.x, py: g.player.y - c.y, score: g.score, h: g.height, lit: g.world.lanterns.filter(l => l.lit).length }; });
    if (!st || st.mode !== 'play') break;
    // convert buffer px to css px: buffer width = canvas.width/scale
    const conv = await page.evaluate(() => { const s = document.getElementById('screen'); const r = s.getBoundingClientRect(); const bw = s.width / (s.width / r.width) ; return r.width; });
    const tg = await page.evaluate(() => {
      const g = window.__fonar.game, c = window.__fonar.cam, s = document.getElementById('screen'), r = s.getBoundingClientRect();
      const bufW = r.width / (r.width) ; // placeholder
      const p = g.player; let best = null, bd = 1e9;
      for (const l of g.world.lanterns) { if (l.lit) continue; const lx = l.x * 8 + 4, ly = -(l.y + 1) * 8 + 4; const d = Math.hypot(lx - p.x, ly - p.y); if (ly < p.y + 20 && d < bd && d < 160) { bd = d; best = [lx, ly]; } }
      const [wx, wy] = best || [p.x + Math.sin(Date.now() / 700) * 50, p.y - 80];
      const viewW = s.width / Math.round(s.width / 270 / 1) ;
      return [wx - c.x, wy - c.y];
    });
    const k = await page.evaluate(() => { const s = document.getElementById('screen'); return s.getBoundingClientRect().width / (s.width / Math.max(1, Math.round(s.width / 270))); });
    await page.mouse.move(tg[0] * k, tg[1] * k);
    await page.waitForTimeout(120);
    if (Date.now() - t0 > shot * 8000) { await page.screenshot({ path: `shots/p${shot}.png` }); console.log('state', JSON.stringify(st)); shot++; }
  }
  const frames = await page.evaluate(() => window.__frames);
  const el = (Date.now() - t0) / 1000;
  const final = await page.evaluate(() => { const g = window.__fonar.game; return { mode: window.__fonar.mode, score: g.score, h: g.maxHeight, dark: g.darkTile.toFixed(1), chunks: g.world.chunks.size, lanterns: g.world.lanterns.length, decor: g.world.decor.length }; });
  await page.mouse.up();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'shots/p-end.png' });
  console.log('fps', (frames / el).toFixed(1), 'final', JSON.stringify(final));
} finally {
  console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no errors');
  await browser.close(); srv.kill();
}
