// Measures frame-to-frame brightness jumps while the player flies: node tools/flicker.mjs
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const port = 8000 + Math.floor(Math.random() * 900);
const srv = spawn('python3', ['-m', 'http.server', String(port)], { cwd: new URL('..', import.meta.url).pathname, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 600));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await page.goto(`http://localhost:${port}/index.html?scene=shot&room=cat-flooded&nosw`);
  await page.waitForTimeout(800);
  await page.mouse.move(195, 200); await page.mouse.down();
  const res = await page.evaluate(() => new Promise(done => {
    const s = document.getElementById('screen'), c = document.createElement('canvas'); c.width = 60; c.height = 120;
    const g = c.getContext('2d', { willReadFrequently: true }); const out = [];
    const f = () => {
      g.drawImage(s, 0, 0, 60, 120); const d = g.getImageData(0, 0, 60, 120).data; let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
      out.push(+(sum / (d.length / 4) / 3).toFixed(1));
      if (out.length < 180) requestAnimationFrame(f); else done(out);
    }; requestAnimationFrame(f);
  }));
  let jumps = 0, maxJ = 0;
  for (let i = 1; i < res.length; i++) { const j = Math.abs(res[i] - res[i - 1]); maxJ = Math.max(maxJ, j); if (j > 3) jumps++; }
  console.log('frames', res.length, 'jumps>3:', jumps, 'max jump', maxJ.toFixed(1));
  console.log(res.slice(0, 60).join(' '));
} finally { await browser.close(); srv.kill(); }
