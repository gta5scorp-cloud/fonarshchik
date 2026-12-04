// Screenshots of the tutorial flow: node tools/tut.mjs
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const port = 8000 + Math.floor(Math.random() * 900);
const srv = spawn('python3', ['-m', 'http.server', String(port)], { cwd: new URL('..', import.meta.url).pathname, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 600));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => console.log('ERR', e.message));
  await page.goto(`http://localhost:${port}/index.html?seed=5&nosw`);
  await page.waitForTimeout(1200); await page.screenshot({ path: 'shots/t0-title.png' });
  await page.mouse.click(195, 600); await page.waitForTimeout(700);
  await page.screenshot({ path: 'shots/t1-touch.png' });
  const k = await page.evaluate(() => { const s = document.getElementById('screen'); return s.getBoundingClientRect().width / (s.width / Math.max(1, Math.round(s.width / 270))); });
  const pos = await page.evaluate(() => { const g = __fonar.game, c = __fonar.cam; return [g.player.x - c.x, g.player.y - c.y - 30]; });
  await page.mouse.move(pos[0] * k, pos[1] * k); await page.mouse.down();
  await page.waitForTimeout(1800); await page.screenshot({ path: 'shots/t2-lantern.png' });
  for (let i = 0; i < 60; i++) {
    const tg = await page.evaluate(() => { const g = __fonar.game, c = __fonar.cam, p = g.player; let b = null, bd = 1e9;
      for (const l of g.world.lanterns) { if (l.lit) continue; const lx = l.x * 8 + 4, ly = -(l.y + 1) * 8 + 4, d = Math.hypot(lx - p.x, ly - p.y); if (ly < p.y + 20 && d < bd) { bd = d; b = [lx, ly]; } }
      return b ? [b[0] - c.x, b[1] - c.y, g.lanternScore] : null; });
    if (!tg || tg[2] > 0) break;
    await page.mouse.move(tg[0] * k, tg[1] * k); await page.waitForTimeout(100);
  }
  await page.waitForTimeout(600); await page.screenshot({ path: 'shots/t3-power.png' });
  await page.evaluate(() => { __fonar.game.energy = 0.2; });
  await page.waitForTimeout(500); await page.screenshot({ path: 'shots/t4-low.png' });
  console.log(await page.evaluate(() => JSON.stringify({ e: __fonar.game.energy.toFixed(2), dark: __fonar.game.darkTile.toFixed(1), h: __fonar.game.height, mode: __fonar.mode })));
} finally { await browser.close(); srv.kill(); }
