// Offline cache: everything the game needs. Bump VERSION on every release.
const VERSION = 'fonar-v18';
const FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-180.png',
  './icons/icon-512.png',
  './src/actors-art.js',
  './src/settings.js', './src/music.js', './src/fight.js', './src/hazards.js', './src/trophies.js', './src/extras.js', './src/quest.js', './src/gates-art.js', './src/moves.js',
  './src/zones/lighthouse.js',
  './src/zones/crystal.js',
  './src/ending.js',
  './src/shade.js',
  './src/serpent.js',
  './src/audio.js',
  './src/combat.js',
  './src/background.js',
  './src/boss.js',
  './src/keeper.js',
  './src/dialogue.js',
  './src/enemies.js',
  './src/enemy-art.js',
  './src/font.js',
  './src/game.js',
  './src/light.js',
  './src/input.js',
  './src/main.js',
  './src/minimap.js',
  './src/prologue.js',
  './src/story.js',
  './src/vignette.js',
  './src/map.js',
  './src/palette.js',
  './src/particles.js',
  './src/player.js',
  './src/raven.js',
  './src/render.js',
  './src/rng.js',
  './src/save.js',
  './src/scene.js',
  './src/sprites.js',
  './src/tiles.js',
  './src/ui.js',
  './src/view.js',
  './src/world.js',
  './src/zones/hub.js',
  './src/zones/roofs.js',
  './src/zones/clock.js',
  './src/zones/catacombs.js',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request)));
});
