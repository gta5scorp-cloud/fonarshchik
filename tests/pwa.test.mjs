import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../', import.meta.url);

test('service worker caches every game file', () => {
  const sw = fs.readFileSync(new URL('sw.js', root), 'utf8');
  const files = fs.readdirSync(new URL('src/', root), { recursive: true }).filter(f => f.endsWith('.js')).map(f => `./src/${f.split(String.fromCharCode(92)).join('/')}`);
  assert.ok(files.includes('./src/zones/hub.js'));
  for (const m of sw.matchAll(/'\.\/src\/([^']+)'/g)) assert.ok(fs.existsSync(new URL('src/' + m[1], root)), `${m[1]} listed but missing`);
  for (const f of [...files, './index.html', './manifest.webmanifest', './icons/icon-180.png', './icons/icon-512.png']) assert.ok(sw.includes(`'${f}'`), `${f} not cached`);
});

test('manifest and iOS meta are present', () => {
  const m = JSON.parse(fs.readFileSync(new URL('manifest.webmanifest', root), 'utf8'));
  assert.equal(m.name, 'Фонарщик');
  assert.ok(m.icons.some(i => i.sizes === '512x512'));
  const html = fs.readFileSync(new URL('index.html', root), 'utf8');
  for (const s of ['apple-mobile-web-app-capable', 'apple-touch-icon', 'viewport-fit=cover', 'manifest.webmanifest']) assert.ok(html.includes(s), s);
  for (const f of ['icons/icon-180.png', 'icons/icon-512.png']) assert.ok(fs.statSync(new URL(f, root)).size > 500);
});
