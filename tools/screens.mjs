// Screenshots of every screen: node tools/screens.mjs outDir
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] || 'shots';
const port = 8000 + Math.floor(Math.random() * 900);
const srv = spawn('python3', ['-m', 'http.server', String(port)], { cwd: new URL('..', import.meta.url).pathname, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 600));
const b = await chromium.launch(); const errors = [];
try {
  const page = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => errors.push(String(e.stack || e)));
  await page.goto(`http://localhost:${port}/index.html?seed=21`);
  await page.evaluate(() => localStorage.setItem('fonar.best', '240'));
  await page.reload(); await page.waitForTimeout(3500);
  await page.screenshot({ path: `${out}/s1-zastavka.png` });
  await page.mouse.click(195, 600); await page.waitForTimeout(400);
  await page.mouse.move(195, 420); await page.mouse.down(); await page.waitForTimeout(2500); await page.mouse.up();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/s2-igra.png` });
  await page.mouse.click(390 - 20, 26); await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/s3-pauza.png` });
  await page.mouse.click(195, 500); await page.waitForTimeout(300);
  await page.evaluate(() => { const g = window.__fonar.game; g.lanternScore = 250; g.darkTile = -Math.floor(g.player.y / 8); });
  await page.waitForTimeout(2200);
  await page.screenshot({ path: `${out}/s4-konec.png` });
} finally { console.log(errors.length ? 'ERRORS\n' + errors.join('\n') : 'no errors'); await b.close(); srv.kill(); }
