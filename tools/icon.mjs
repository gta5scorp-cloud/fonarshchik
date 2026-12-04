import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('..', import.meta.url).pathname;
const port = 8000 + Math.floor(Math.random() * 900);
const srv = spawn('python3', ['-m', 'http.server', String(port)], { cwd: root, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 600));
const b = await chromium.launch();
try {
  const p = await b.newPage();
  await p.goto(`http://localhost:${port}/tools/icon.html`);
  await p.waitForFunction(() => window.icons);
  const ic = await p.evaluate(() => window.icons);
  for (const [k, v] of Object.entries({ 180: ic.i180, 512: ic.i512 })) fs.writeFileSync(`${root}icons/icon-${k}.png`, Buffer.from(v.split(',')[1], 'base64'));
  console.log('icons written');
} finally { await b.close(); srv.kill(); }
