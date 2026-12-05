// Screenshots of every screen for review. Usage: node tools/screens.mjs outDir
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2] || 'shots';
const port = 8000 + Math.floor(Math.random() * 900);
const srv = spawn('python3', ['-m', 'http.server', String(port)], { cwd: root, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 600));
const browser = await chromium.launch();
const errors = [];
const shot = async (name, query, setup, wait = 1800) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => errors.push(name + ': ' + String(e.stack || e)));
  await page.goto(`http://localhost:${port}/index.html?nosw&nosave&${query}`);
  await page.waitForTimeout(600);
  if (setup) await page.evaluate(setup);
  await page.waitForTimeout(wait);
  await page.screenshot({ path: path.join(out, name + '.png') });
  await page.close();
};
try {
  await shot('1-title', '');
  await shot('2-hub', 'play', () => { const F = window.__fonar; F.game.player.x += 40; });
  await shot('3-dialogue', 'play', () => { const F = window.__fonar; F.game.say('intro'); F.game.dialogue.i = 3; F.mode = 'dialogue'; });
  await shot('4-fight', 'room=cat-spitters&dash', () => { const F = window.__fonar; F.game.player.sparks = 37; F.joy.down(60, 480, 9); F.joy.move(76, 470, 9); }, 2500);
  await shot('5-map', 'play', () => { const F = window.__fonar, g = F.game; for (const id of ['hub-street', 'hub-alley-w', 'hub-alley-e', 'hub-roofs', 'cat-shaft', 'cat-flooded', 'cat-crypt', 'cat-bones', 'cat-spitters']) g.visited.add(id); g.knownMap = true; g.room = g.world.byId['cat-bones']; F.mode = 'map'; });
  await shot('6-shop', 'play', () => { const F = window.__fonar; F.game.player.sparks = 45; F.mode = 'shop'; });
  await shot('7-boss', 'room=cat-boss&dash', () => { const F = window.__fonar; F.game.player.y += 60; }, 4500);
  await shot('9-roofs', 'room=roof-laundry&dash&met', () => { const g = window.__fonar.game; while (g.dialogue) g.advanceDialogue(); window.__fonar.mode = 'play'; });
  await shot('10-raven', 'room=roof-arena&dash&met', () => { const F = window.__fonar, g = F.game; while (g.dialogue) g.advanceDialogue(); F.mode = 'play'; g.player.y -= 60; g.player.hp = 99; }, 1700);
  await shot('8-paused', 'play', () => { window.__fonar.mode = 'paused'; });
  console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'ok');
} finally { await browser.close(); srv.kill(); }
