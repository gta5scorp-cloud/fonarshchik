// Verifies the game opens with no network after the first visit.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const port = 8000 + Math.floor(Math.random() * 900);
const srv = spawn('python3', ['-m', 'http.server', String(port)], { cwd: new URL('..', import.meta.url).pathname, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 600));
const b = await chromium.launch(); const errors = [];
try {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(`http://localhost:${port}/index.html`);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForTimeout(800);
  srv.kill();
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForTimeout(2000);
  const ok = await page.evaluate(() => !!window.__fonar && window.__fonar.mode === 'title');
  const px = await page.evaluate(() => { const c = document.getElementById('screen'); const d = c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data; return d[0] + d[1] + d[2]; });
  console.log(ok && px > 0 ? 'OFFLINE OK' : 'OFFLINE FAIL', 'pixel', px);
  if (!(ok && px > 0)) process.exitCode = 1;
} finally { console.log(errors.length ? 'ERRORS\n' + errors.join('\n') : 'no errors'); await b.close(); srv.kill(); }
