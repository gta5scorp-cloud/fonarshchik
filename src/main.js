// Entry point: screens, input, camera, events -> sound/particles, and the frame loop.
import { computeView } from './view.js';
import { clampCamera } from './render.js';
import { TS } from './tiles.js';
import { CELL_W, CELL_H } from './world.js';
import { SceneRenderer } from './scene.js';
import { Game } from './game.js';
import { parseSave, localStore } from './save.js';
import { LANTERN_RGB } from './palette.js';
import { ZONE_NAMES, BOSSES } from './map.js';
import { Joystick } from './input.js';
import { UI } from './ui.js';
import { Sound } from './audio.js';
import { drawEnemyBase, drawEnemyEmit, drawShots, drawPickups, combatLights, drawBossBase, drawBossEmit, bossLights } from './enemy-art.js';
import { drawLamplighter, drawItem, itemLight, drawBundle, drawResident, drawSleeperGlow, drawPendulum, drawLiraEcho } from './actors-art.js';
import { sealDoorSprite } from './tiles.js';
import { TILE } from './world.js';
import { RESIDENTS, MEMORIES, memoryOf } from './story.js';
import { drawText } from './font.js';
import { drawHazards } from './hazards.js';
import { Prologue, LAND } from './prologue.js';
import { Ending, HOME } from './ending.js';
import { loadSettings, saveSettings, changeSetting } from './settings.js';
import { drawLiraCrystal, drawLens } from './actors-art.js';
import { Trophies } from './trophies.js';
import { drawUrn, drawUrnGlint, drawWisp, drawElite, Critters, edgeArrow } from './extras.js';
import { KEEP } from './game.js';
import { TIPS, SHOP } from './dialogue.js';
import { drawMoves } from './moves.js';
import { drawPortal, drawAltar, drawMote, drawRuneBarrier, drawStall, drawQuestItem } from './gates-art.js';
import { portalCenter, altarCenter, gateOpen, trialDone, trialGate, MERCHANTS, hintShown, hintTarget, TRIALS } from './quest.js';
const QUEST_KINDS = new Set(['herb', 'sheet', 'gear']);
const RES = Object.fromEntries(RESIDENTS.map(r => [r.id, r]));
const FAMILY = {
  vera: { id: 'vera', pal: [[250, 190, 90], [200, 80, 90], [255, 240, 210], [244, 200, 170]], home: ['ТЫ ГОРИШЬ, КАК МОЙ\nФОНАРИК! ПРИВЕТ!', 'ПАПА ГОВОРИТ, ТЫ -\nПОСЛЕДНИЙ ЛУЧ МАЯКА.', 'ЗНАЧИТ, ТЫ ВСЁ ВРЕМЯ\nМЕНЯ ПОМНИЛ.'] },
};

const SEED = 1;
const screen = document.getElementById('screen');
const sctx = screen.getContext('2d');
// the world is drawn into buf (one pixel larger than the view, shifted by the camera's fraction of a
// pixel when blitted: smooth scrolling); the sky panorama straight onto the screen; the HUD into ubuf
const buf = document.createElement('canvas');
const ctx = buf.getContext('2d');
const ubuf = document.createElement('canvas');
const uctx = ubuf.getContext('2d');
const params = new URLSearchParams(location.search);
const store = params.has('nosave') ? { load: () => null, save() { }, clear() { } } : localStore;

const safeProbe = document.createElement('div');
safeProbe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)';
document.body.appendChild(safeProbe);
let view;
function resize() {
  view = computeView(innerWidth, innerHeight, devicePixelRatio || 1);
  buf.width = view.w + 1; buf.height = view.h + 1;
  ubuf.width = view.w; ubuf.height = view.h;
  screen.width = view.w * view.scale; screen.height = view.h * view.scale;
  screen.style.width = (screen.width / view.dpr) + 'px';
  screen.style.height = (screen.height / view.dpr) + 'px';
  const cs = getComputedStyle(safeProbe);
  view.safeTop = Math.ceil((parseFloat(cs.paddingTop) || 0) * view.dpr / view.scale);
  view.safeBot = Math.ceil((parseFloat(cs.paddingBottom) || 0) * view.dpr / view.scale);
}
addEventListener('resize', resize);
resize();

const sound = new Sound();
const joy = new Joystick();
const ui = new UI();
const settings = loadSettings();
let settingsFrom = 'title';
function applySettings() {
  ui.settings = settings;
  sound.setVolumes(settings);
  joy.r = 16 + settings.stick * 4;
  screen.style.filter = settings.bright ? `brightness(${1 + settings.bright * 0.12}) saturate(${1 + settings.bright * 0.03})` : '';
}
applySettings();
const trophies = new Trophies();
const critters = new Critters();
let trophyQ = [], trophyToast = null, trophyCheck = 0, tipIdx = Math.floor(Math.random() * TIPS.length), plaque = null;
const nums = []; // damage numbers
// sound placed where it happened: left or right of the screen centre
const panAt = (x) => ((x - cam.x) / view.w - 0.5) * 1.6;
// how hard the frame works: below ~40 fps for a while, the particles thin out
const perf = { acc: 0, n: 0, low: 0, lite: false };
let flashQueued = false, dashQueued = null, dashPid = null, dashPressT = -9, swipe = null;
const cam = { x: 0, y: 0 };
let mode = 'title', game = null, renderer = null, t = 0;
let confirm = false, banner = null, toast = null, shopMsg = null, flash = 0, shake = 0, deathFade = 0, freeze = 0, beat = 0;
const popups = []; // floating words over the fight: УКЛОН, ОГЛУШЁН...
const pop = (text, x, y, color) => { popups.push({ text, x, y, t: 0, color }); if (popups.length > 6) popups.shift(); };
let canContinue = false, canPlus = false, lastBurnSound = 0, pickN = 0, pickT = 0, memory = null, prologue = null, ending = null;
const PINK = [255, 120, 190];
const OUT_C = [20, 8, 34];

function load(fresh, opts = {}) {
  const data = fresh ? null : parseSave(store.load());
  canContinue = !!data; canPlus = !!(data && data.ended);
  game = new Game(SEED, store, data, opts);
  critters.clear(); nums.length = 0;
  renderer = new SceneRenderer(game.world);
  wire();
  centerCam(true);
}

function wire() {
  const c = game.combat, ps = () => renderer.ps;
  let lastShot = 0;
  c.onFire = () => { if (t - lastShot > 0.12) { lastShot = t; sound.play('shot'); } };
  c.onHit = (e, s, dmg, crit) => {
    if (e.prop) return;
    sound.play(crit ? 'crit' : 'hit', 0, panAt(e.x)); ps().emit('spark', e.x, e.y, crit ? 7 : 3, { c: crit ? [255, 250, 200] : [255, 200, 120] });
    if (settings.nums && dmg) { nums.push({ v: dmg, crit, x: e.x + (Math.random() - 0.5) * 6, y: e.y - (e.r || 4) - 2, t: 0 }); if (nums.length > 14) nums.shift(); }
  };
  c.onKill = (e) => {
    if (e.prop) { // an urn: clay shards and a clink, no hit-stop
      sound.play('clay', 0, panAt(e.x)); ps().emit('burst', e.x, e.y, 14, { c: [190, 120, 80] }); ps().emit('burst', e.x, e.y, 4, { c: [255, 220, 120] });
      return;
    }
    freeze = Math.max(freeze, e.elite ? 0.09 : 0.05); sound.play('kill', 0, panAt(e.x));
    ps().emit('darkspark', e.x, e.y, e.elite ? 34 : 18); ps().emit('burst', e.x, e.y, e.elite ? 24 : 10, { c: e.elite ? [255, 90, 90] : [190, 120, 255] });
    ps().emit('ring', e.x, e.y, 1, { c: e.elite ? [255, 120, 110] : [210, 160, 255], override: { size: (e.r || 4) + (e.elite ? 10 : 5) } });
  };
  c.onBurn = (e) => ps().emit('spark', e.x, e.y, 4, { c: [255, 120, 190] });
  c.onBlock = (e) => { sound.play('reflect'); ps().emit('spark', e.x + (e.face || 1) * 5, e.y, 4, { c: [200, 220, 255] }); };
  c.onPickup = (k) => { if (t - pickT > 0.6) pickN = 0; pickT = t; sound.play('pickup', pickN++); ps().emit('spark', game.player.x, game.player.y, 2, { c: k === 'heal' ? [255, 120, 140] : [255, 220, 120] }); };
}

function startPrologue() {
  prologue = new Prologue(); mode = 'prologue'; confirm = false;
  sound.zone('hub');
}
function endPrologue() {
  prologue = null; game.prologue = true; game.met = true;
  startPlay();
  game.say('intro'); mode = 'dialogue'; sound.play('talk');
  game.save();
}

// the Lighthouse burns again
function startEnding() {
  const g = game, ls = g.world.lanterns.filter(l => !l.great);
  ending = new Ending({ time: g.stats.time, deaths: g.stats.deaths, lit: ls.filter(l => l.lit).length, lanterns: ls.length, woke: g.woke.size, residents: RESIDENTS.length, shards: g.shards });
  mode = 'ending'; sound.ending(true); sound.play('great'); flash = 1;
}
function endEnding() {
  ending = null; startPlay(); game.save();
}

function startPlay() {
  mode = 'play'; confirm = false;
  sound.zone(game.world.roomAt(...tileAt(game.player)).zone);
  const r = game.room || game.world.roomAt(...tileAt(game.player));
  banner = { text: ZONE_NAMES[r.zone], sub: r.name, t: 0 };
}

const tileAt = (p) => [Math.floor(p.x / TS), -Math.floor(p.y / TS) - 1];

// the camera eases toward the flame by time, not by frames (the same on 60 and 120 Hz screens),
// leading a little in the direction of flight
function centerCam(snap, dt = 1 / 60) {
  const p = game.player;
  const lead = Math.min(1, dt * 3);
  cam.lx = (cam.lx || 0) + ((p.vx || 0) * 0.18 - (cam.lx || 0)) * lead;
  cam.ly = (cam.ly || 0) + ((p.vy || 0) * 0.12 - (cam.ly || 0)) * lead;
  const tx = p.x - view.w / 2 + cam.lx, ty = p.y - view.h * 0.55 + cam.ly;
  if (snap) { cam.x = tx; cam.y = ty; cam.lx = cam.ly = 0; } else { const k = 1 - Math.exp(-dt * 6.5); cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k; }
  clampCamera(cam, game.world, view);
}

// ---------- input ----------
const toBuf = (e) => {
  const r = screen.getBoundingClientRect();
  return [(e.clientX - r.left) / r.width * view.w, (e.clientY - r.top) / r.height * view.h];
};
function act(a) {
  if (!a) return false;
  sound.play('ui');
  switch (a) {
    case 'pause': mode = 'paused'; break;
    case 'map': mode = 'map'; ui.minimap = null; ui.draw(uctx, 'map', view, t, uiState()); ui.minimap.open(game, view); break;
    case 'zoom-in': ui.minimap.zoom(1, view); break;
    case 'zoom-out': ui.minimap.zoom(-1, view); break;
    case 'legend': ui.minimap.legend = !ui.minimap.legend; break;
    case 'sound': sound.toggle(); break;
    case 'settings': settingsFrom = mode; mode = 'settings'; break;
    case 'settings-back': mode = settingsFrom; break;
    case 'resume': mode = 'play'; break;
    case 'journal': mode = 'journal'; break;
    case 'trophies': mode = 'trophies'; break;
    case 'new-plus': confirm = 'plus'; break;
    case 'plus-confirmed': { // New Game+: a fresh world, stronger shadows, the lamplighter's wares kept
      const old = parseSave(store.load()), ng = ((old && old.ng) || 0) + 1, keep = old ? old.abilities.filter(a => KEEP.includes(a)) : [];
      store.clear(); load(true, { ng, keep }); startPrologue(); break;
    }
    case 'travel': mode = 'travel'; break;
    case 'gates': mode = 'gates'; sound.play('chime'); break;
    case 'trial': if (game.beginTrial()) sound.play('great'); break;
    case 'stall': if (game.atMerchant) { game.openShop(game.atMerchant); mode = 'shop'; shopMsg = null; } break;
    case 'mem-next': {
      const M = MEMORIES[memory.idx];
      if (memory.t < 0.3) break;
      if (++memory.page >= M.lines.length) { mode = memory.from || 'play'; memory = null; } else memory.t = 0;
      break;
    }
    case 'close': mode = 'play'; break;
    case 'menu': game.save(); load(false); mode = 'title'; sound.bossMusic(false); break;
    case 'continue': startPlay(); break;
    case 'new': if (canContinue) confirm = true; else { store.clear(); load(true); startPrologue(); } break;
    case 'confirm-cancel': confirm = false; break;
    case 'new-confirmed': store.clear(); load(true); startPrologue(); break;
    case 'advance': {
      const d = game.dialogue;
      if (d && d.shown != null && d.shown < d.lines[d.i].replace('\n', '').length) { d.shown = 999; break; } // a tap shows the whole page
      game.advanceDialogue(); if (!game.dialogue) mode = 'play'; else { game.dialogue.shown = 0; sound.play('talk', voiceOf(game.dialogue)); }
      break;
    }
    default:
      if (a === 'paused') { mode = 'paused'; break; }
      if (a.startsWith('set-')) {
        const [, key, dir] = a.split('-');
        changeSetting(settings, key, dir === 'dec' ? -1 : 1); saveSettings(settings); applySettings();
        if (key === 'shake' && settings.shake) shake = 0.4;
        break;
      }
      if (a.startsWith('gt-')) {
        const from = { x: game.player.x, y: game.player.y };
        if (game.portalTo(a.slice(3))) { centerCam(true); flash = 0.9; shake = 0.3; sound.play('portal'); renderer.ps.emit('burst', from.x, from.y, 30, { c: [200, 220, 255] }); renderer.ps.emit('burst', game.player.x, game.player.y, 60, { c: [255, 230, 170] }); renderer.ps.emit('ring', game.player.x, game.player.y, 1, { c: [255, 240, 200] }); }
        mode = game.dialogue ? 'dialogue' : 'play'; break;
      }
      if (a.startsWith('go-')) { if (game.travel(a.slice(3))) { centerCam(true); flash = 0.7; sound.play('chime'); renderer.ps.emit('burst', game.player.x, game.player.y, 40, { c: [255, 220, 140] }); } mode = 'play'; break; }
      if (a.startsWith('mem-')) { memory = { idx: +a.slice(4), page: 0, t: 0, from: 'journal' }; mode = 'memory'; break; }
      if (a.startsWith('buy-')) {
        const ok = game.buy(a.slice(4));
        const it = SHOP.find(x => x.id === a.slice(4)), full = it && it.use && game.player.hp >= game.player.maxHp;
        shopMsg = { text: ok ? 'СПАСИБО, ОГОНЁК!' : full ? 'ТЫ И ТАК ПОЛОН СИЛ' : 'НЕ ХВАТАЕТ ИСКР', ok, t: 0 };
        sound.play(ok ? 'buy' : 'deny');
        if (ok && game.dialogue) mode = 'dialogue';
      }
  }
  return true;
}
screen.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  sound.unlock();
  const [bx, by] = toBuf(e);
  if (mode === 'prologue') { prologue.skip(); return; }
  if (mode === 'ending') { if (ending.canLeave) endEnding(); else ending.skip(); return; }
  if (mode === 'map') { mapDrag = { x: bx, y: by, id: e.pointerId, moved: 0 }; return; }
  if (mode !== 'play') { act(ui.hit(bx, by, mode, view, { confirm })); return; }
  if (act(ui.hit(bx, by, mode, view))) return;
  if (game.player.abilities.has('flash') && ui.onFlash(bx, by, view)) { flashQueued = true; return; }
  if (game.player.abilities.has('dash') && ui.onDash(bx, by, view)) {
    dashPid = e.pointerId; dashPressT = t;
    const v = joy.active && (joy.vec.x || joy.vec.y) ? joy.vec : joy.last;
    dashQueued = { x: v.x, y: v.y };
    return;
  }
  if (!joy.active) joy.down(bx, by, e.pointerId);
  else if (game.player.abilities.has('dash')) swipe = { id: e.pointerId, x: bx, y: by, t }; // a second finger: swipe to dash
});
screen.addEventListener('pointermove', (e) => {
  const [bx, by] = toBuf(e);
  if (mapDrag && e.pointerId === mapDrag.id && mode === 'map') {
    const dx = Math.round(bx - mapDrag.x), dy = Math.round(by - mapDrag.y);
    if (dx || dy) { ui.minimap.pan(dx, dy); mapDrag.x += dx; mapDrag.y += dy; mapDrag.moved += Math.abs(dx) + Math.abs(dy); }
    return;
  }
  if (swipe && e.pointerId === swipe.id) {
    const dx = bx - swipe.x, dy = by - swipe.y;
    if (Math.hypot(dx, dy) > 14 && t - swipe.t < 0.35) { dashQueued = { x: dx, y: dy }; dashPressT = t; swipe = null; }
    return;
  }
  joy.move(bx, by, e.pointerId);
});
let mapDrag = null;
const release = (e) => {
  if (mapDrag && e.pointerId === mapDrag.id) {
    const d = mapDrag; mapDrag = null;
    if (mode === 'map' && d.moved < 5) { const [bx, by] = toBuf(e); act(ui.hit(bx, by, 'map', view)); }
    return;
  }
  if (e.pointerId === dashPid) dashPid = null;
  if (swipe && e.pointerId === swipe.id) swipe = null;
  joy.up(e.pointerId);
};
screen.addEventListener('pointerup', release);
screen.addEventListener('pointercancel', release);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (mode === 'play') mode = 'paused'; joy.up(joy.id); sound.suspend(); if (game && mode !== 'title' && mode !== 'prologue') game.save(); }
  else sound.resume();
});

// ---------- game events -> feedback ----------
const wpx = (o) => ({ x: o.x * TS + 4, y: -(o.y + 1) * TS + 4 });
function handleEvents() {
  const ps = renderer.ps;
  for (const e of game.events) {
    switch (e.type) {
      case 'light': {
        const p = wpx(e), c = e.great ? [255, 220, 130] : LANTERN_RGB[e.color];
        ps.emit('burst', p.x, p.y, e.great ? 50 : 26, { c });
        if (e.great) { sound.play('great'); flash = 0.5; } else sound.light();
        break;
      }
      case 'rest': toast = { text: 'ПЛАМЯ ВОССТАНОВЛЕНО', t: 0 }; ps.emit('ember', game.player.x, game.player.y, 16, { c: [255, 210, 120] }); break;
      case 'portal': toast = { text: ZONE_NAMES[e.zone], t: 0 }; break;
      case 'trialStart': sound.play('bell'); shake = 0.3; ps.emit('ring', e.x, e.y, 1, { c: [210, 150, 255] }); ps.emit('burst', e.x, e.y, 30, { c: [200, 140, 255] }); toast = { text: TRIALS[e.id].name, t: 0 }; plaque = { text: TRIALS[e.id].waves ? 'ЗАЛ ЗАПЕЧАТАН: ПОБЕДИ ВСЕ ВОЛНЫ' : 'СОБЕРИ ВСЕ ОГНИ ДО КОНЦА ВРЕМЕНИ', t: -1.2 }; break;
      case 'trialWave': sound.play('chime'); toast = { text: 'ВОЛНА ' + (e.wave + 1), t: 0 }; break;
      case 'trialSpawn': ps.emit('burst', e.x, e.y, 12, { c: [200, 120, 255] }); break;
      case 'mote': sound.play('pickup'); ps.emit('burst', e.x, e.y, 20, { c: [255, 230, 150] }); break;
      case 'trialPass': sound.play('great'); sound.play('trophy'); flash = 0.6; shake = 0.4; ps.emit('burst', e.x, e.y, 70, { c: [230, 190, 255] }); ps.emit('ring', e.x, e.y, 1, { c: [255, 240, 255] }); break;
      case 'trialFail': sound.play('deny'); toast = { text: 'ИСПЫТАНИЕ ПРЕРВАНО', t: 0 }; ps.emit('darkspark', e.x, e.y, 20); break;
      case 'runeFall': { const gt = trialGate(game, e.zone); if (gt) for (const [x, y] of gt.tiles) if (Math.random() < 0.5) ps.emit('ember', x * TS + 4, -(y + 1) * TS + 4, 2, { c: [210, 160, 255] }); break; }
      case 'questDone': sound.play('trophy'); ps.emit('burst', e.x, e.y, 40, { c: [255, 220, 140] }); break;
      case 'twist': sound.play('echo'); break;
      case 'death':
        sound.over(); sound.bossMusic(false); deathFade = 1; flash = 0;
        ps.emit('darkspark', e.x, e.y, 30);
        if (!game.seen.has('death') && game.bundle) { game.seen.add('death'); game.say('death'); }
        centerCam(true);
        break;
      case 'bundle': sound.play('shard'); toast = { text: '+' + e.amount + ' ИСКР ВОЗВРАЩЕНО', t: 0 }; ps.emit('burst', game.player.x, game.player.y, 30, { c: [255, 200, 90] }); break;
      case 'item': sound.play('shard'); ps.emit('burst', e.x, e.y, 40, { c: [255, 150, 60] }); flash = 0.3; break;
      case 'shard': if (e.n % 4 === 0) sound.play('ability'); break;
      case 'room': break;
      case 'zone': banner = { text: ZONE_NAMES[e.zone], sub: (game.room && game.room.zone === e.zone) ? game.room.name : '', t: 0 }; sound.zone(e.zone); break;
      case 'boss': {
        const raven = e.boss === 'raven', keeper = e.boss === 'keeper';
        const special = e.what === 'attack' && { snare: 'web', eggs: 'puff', swing: 'swoop', storm: 'charge', spiral: 'web', stop: 'freeze', unfreeze: 'unfreeze', burrow: 'burrow', emerge: 'crack', mirror: 'blink' }[e.name];
        if (special) { sound.play(special); if (e.name === 'emerge' || e.name === 'burrow') { sound.play('slam'); shake = Math.max(shake, 0.35); } if (e.name === 'stop') flash = Math.max(flash, 0.2); break; }
        if (keeper && e.what === 'tell') { sound.play(e.name === 'chime' ? 'chime' : 'tell'); break; }
        if (keeper && e.what === 'attack' && e.name === 'chime') { sound.play('web'); shake = Math.max(shake, 0.2); break; }
        if (keeper && e.what === 'attack' && e.name === 'reverse') { sound.play('dash'); break; }
        if (e.boss === 'serpent' && e.what === 'attack') { sound.play(e.name === 'lunge' ? 'dash' : 'web'); if (e.name !== 'lunge') shake = Math.max(shake, 0.2); break; }
        if (e.boss === 'shade' && e.what === 'attack') { if (e.name === 'beam' || e.name === 'eclipse') { sound.wind(); shake = Math.max(shake, 0.3); } else sound.play('web'); break; }
        if (e.boss === 'shade' && e.what === 'tell') { sound.play('echo'); break; }
        if (e.what === 'roar') { sound.play(raven ? 'caw' : keeper ? 'chime' : 'roar'); if (keeper) sound.play('roar'); sound.bossMusic(true, e.boss); shake = 0.6; banner = { text: BOSSES[e.boss].title, sub: BOSSES[e.boss].sub, t: 0 }; }
        else if (e.what === 'slam') { sound.play('slam'); shake = 0.35; }
        else if (e.what === 'tell') sound.play(raven ? 'caw' : 'tell');
        else if (e.what === 'attack' && (e.name === 'web' || e.name === 'feathers')) sound.play('web');
        else if (e.what === 'attack' && e.name === 'dive') sound.play('dash');
        else if (e.what === 'attack' && e.name === 'gust') { sound.wind(); shake = Math.max(shake, 0.3); }
        else if (e.what === 'defeat') { freeze = 0.35; sound.play('defeat'); sound.bossMusic(false); shake = 0.8; flash = 0.8; ps.emit('darkspark', game.player.x, game.player.y - 30, 60); }
        break;
      }
      case 'burn': {
        const p = wpx(e);
        ps.emit('burst', p.x, p.y, 5, { c: e.web ? [255, 200, 235] : [255, 110, 180] });
        ps.emit('ember', p.x, p.y, 2, { c: [255, 150, 200] });
        if (t - lastBurnSound > 0.09) { lastBurnSound = t; sound.play('burn'); }
        break;
      }
      case 'ability': sound.play('ability'); break;
      case 'unseal': {
        const p = wpx(e); sound.play('great'); sound.play('chime'); flash = 0.6; shake = 0.4;
        ps.emit('burst', p.x, p.y, 50, { c: [255, 120, 160] }); ps.emit('ember', p.x, p.y, 20, { c: [255, 200, 120] });
        break;
      }
      case 'echo': sound.play('echo'); flash = 0.2; ps.emit('burst', e.x, e.y - 6, 30, { c: [170, 220, 255] }); break;
      case 'wake':
        sound.play('great'); flash = 0.25;
        ps.emit('burst', e.x, e.y - 4, 30, { c: [180, 230, 255] });
        ps.emit('ember', e.x, e.y - 4, 12, { c: [255, 220, 150] });
        toast = { text: '+' + e.gift + ' ИСКР', t: 0 };
        break;
      case 'awake': {
        const name = { catacombs: 'КАТАКОМБЫ', roofs: 'КРЫШИ', clock: 'ЧАСОВАЯ БАШНЯ' }[e.zone] || '';
        banner = { text: name + ' ПРОСНУЛИСЬ!', sub: 'ВСЕ ФОНАРИ ЗАЖЖЕНЫ', t: 0 }; sound.play('ability'); flash = 0.4;
        break;
      }
      case 'break': sound.play('break'); { const p = wpx(e); ps.emit('burst', p.x, p.y, 8, { c: [170, 110, 60] }); } shake = Math.max(shake, 0.12); break;
      case 'dash': sound.play('dash'); break;
      case 'flash': sound.play('great'); flash = 0.45; shake = Math.max(shake, 0.2);
        for (let a = 0; a < 40; a++) ps.emit('burst', e.x + Math.cos(a / 40 * 6.283) * 8, e.y + Math.sin(a / 40 * 6.283) * 8, 1, { c: [255, 240, 170], override: { vx: Math.cos(a / 40 * 6.283) * 160, vy: Math.sin(a / 40 * 6.283) * 160 } });
        break;
      case 'ending': startEnding(); break;
      case 'dodge': sound.play('dodge'); pop('УКЛОН!', e.x, e.y - 12, [170, 230, 255]); ps.emit('burst', e.x, e.y, 24, { c: [170, 220, 255] }); break;
      case 'reflect': sound.play('reflect'); ps.emit('spark', e.x, e.y, 6, { c: [255, 230, 140] }); break;
      case 'meteor': sound.play('meteor'); shake = Math.max(shake, 0.45); freeze = Math.max(freeze, 0.07); flash = Math.max(flash, 0.15); ps.emit('burst', e.x, e.y, 34, { c: [255, 210, 120] }); ps.emit('ring', e.x, e.y, 1, { c: [255, 230, 160], r: 32 }); ps.emit('smoke', e.x, e.y, 6); if (e.n) pop('МЕТЕОР!', e.x, e.y - 18, [255, 220, 140]); break;
      case 'whirl': sound.play('whirl'); shake = Math.max(shake, 0.4); freeze = Math.max(freeze, 0.08); ps.emit('ring', e.x, e.y, 1, { c: [255, 160, 80], r: 40, life: 0.45 }); ps.emit('ring', e.x, e.y, 1, { c: [255, 240, 200], r: 26 }); ps.emit('burst', e.x, e.y, 40, { c: [255, 150, 70] }); pop('ВИХРЬ!', e.x, e.y - 16, [255, 180, 90]); break;
      case 'execute': sound.play('ram'); sound.play('crit'); shake = Math.max(shake, 0.3); freeze = Math.max(freeze, 0.09); ps.emit('burst', e.x, e.y, 22, { c: [255, 250, 200] }); pop('ДОБИВАНИЕ!', e.x, e.y - 12, [255, 245, 190]); break;
      case 'charged': sound.play('charged'); ps.emit('ring', e.x, e.y, 1, { c: [255, 245, 210], r: 12 }); break;
      case 'lance': sound.play('lance'); ps.emit('burst', e.x, e.y, 8, { c: [255, 250, 220] }); break;
      case 'chain': sound.play('chain'); break;
      case 'mirage': sound.play('mirage'); ps.emit('burst', e.x, e.y, 14, { c: [180, 235, 255] }); break;
      case 'orbitHit': ps.emit('burst', e.x, e.y, 3, { c: [255, 190, 90] }); break;
      case 'orbitBlock': sound.play('reflect'); ps.emit('burst', e.x, e.y, 6, { c: [255, 220, 150] }); break;
      case 'wardHit': sound.play('ward'); ps.emit('burst', e.x, e.y, 6, { c: [140, 220, 255] }); break;
      case 'pillar': sound.play('pillar'); shake = Math.max(shake, 0.2); ps.emit('burst', e.x, e.y, 10, { c: [220, 160, 255] }); break;
      case 'ram': sound.play('ram'); shake = Math.max(shake, e.boss ? 0.25 : 0.15); freeze = Math.max(freeze, 0.04); ps.emit('burst', e.x, e.y, 14, { c: [255, 210, 140] }); break;
      case 'stun': sound.play('stun'); shake = Math.max(shake, 0.35); flash = Math.max(flash, 0.25); freeze = Math.max(freeze, 0.15); pop('ОГЛУШЁН!', e.x, e.y - 24, [255, 230, 120]); break;
      case 'nova': sound.play('nova'); flash = 0.8; shake = Math.max(shake, 0.5); freeze = Math.max(freeze, 0.12); pop('СВЕРХНОВАЯ!', e.x, e.y - 14, [255, 240, 190]);
        for (let a = 0; a < 72; a++) ps.emit('burst', e.x, e.y, 1, { c: a % 3 ? [255, 220, 140] : [255, 255, 240], override: { vx: Math.cos(a / 72 * 6.283) * 260, vy: Math.sin(a / 72 * 6.283) * 260 } });
        break;
      case 'heatFull': sound.play('heat'); ps.emit('ember', game.player.x, game.player.y, 14, { c: [255, 230, 160] }); break;
      case 'shield': sound.play('shield'); break;
      case 'rage': sound.play('rage'); sound.play('roar'); shake = Math.max(shake, 1); flash = Math.max(flash, 0.6); freeze = Math.max(freeze, 0.3); banner = { text: 'ЯРОСТЬ!', sub: BOSSES[e.boss] ? BOSSES[e.boss].title : '', t: 0 }; ps.emit('ring', e.x, e.y, 1, { c: [255, 80, 80], r: 60, life: 0.6 }); ps.emit('darkspark', e.x, e.y, 50); break;
      case 'phase': sound.play('phase'); sound.play('roar'); shake = Math.max(shake, 0.7); flash = Math.max(flash, 0.45); freeze = Math.max(freeze, 0.2);
        pop('ЯРОСТЬ!', e.x, e.y - 30, [255, 110, 150]);
        for (let a = 0; a < 48; a++) ps.emit('darkspark', e.x, e.y, 1, { override: { vx: Math.cos(a / 48 * 6.283) * 200, vy: Math.sin(a / 48 * 6.283) * 200 } });
        break;
      case 'thunder': sound.play('thunder'); shake = Math.max(shake, 0.25); flash = Math.max(flash, 0.12); ps.emit('spark', e.x, e.y - 2, 8, { c: [220, 210, 255] }); break;
      case 'hatch': sound.play('puff'); ps.emit('burst', e.x, e.y, 12, { c: [220, 210, 240] }); break;
      case 'explode': sound.play('explode'); shake = Math.max(shake, 0.3); ps.emit('burst', e.x, e.y, 30, { c: [170, 230, 90] }); ps.emit('darkspark', e.x, e.y, 16); break;
      case 'split': sound.play('split'); ps.emit('burst', e.x, e.y, 20, { c: [200, 160, 255] }); break;
      case 'swoop': sound.play('swoop'); break;
      case 'bruteTell': sound.play('brute'); ps.emit('smoke', e.x, e.y + 4, 3); break;
      case 'bruteGo': sound.play('dash'); break;
      case 'bruteWall': sound.play('slam'); shake = Math.max(shake, 0.3); ps.emit('burst', e.x, e.y, 16, { c: [200, 180, 220] }); pop('ОГЛУШЁН!', e.x, e.y - 14, [255, 230, 140]); break;
      case 'mortar': sound.play('mortar'); ps.emit('smoke', e.x, e.y - 8, 4); break;
      case 'latch': sound.play('hurt'); pop('ПИЯВКА! РЫВОК!', e.x, e.y - 12, [255, 170, 200]); break;
      case 'unlatch': sound.play('puff'); ps.emit('burst', e.x, e.y, 8, { c: [240, 200, 220] }); break;
      case 'ward': sound.play('shield'); ps.emit('ring', e.x, e.y, 1, { c: [150, 220, 255], r: 18 }); break;
      case 'arm': sound.play('arm'); break;
      case 'charge': sound.play('charge'); break;
      case 'zap': sound.play('zap'); shake = Math.max(shake, 0.12); break;
      case 'blink': sound.play('blink'); ps.emit('spark', e.x, e.y, 6, { c: [200, 200, 255] }); break;
      case 'shieldBreak': sound.play('shieldBreak'); ps.emit('burst', e.x, e.y, 20, { c: [200, 230, 255] }); shake = Math.max(shake, 0.15); break;
      case 'hurt': sound.play('hurt'); shake = Math.max(shake, 0.25); freeze = Math.max(freeze, 0.08); break;
      case 'buy': break;
      case 'room': { const r = game.world.byId[e.id]; if (r && game.room && game.room.zone === r.zone && banner && banner.t > 3) plaque = { text: r.name, t: 0 }; else if (r && (!banner || banner.t > 3)) plaque = { text: r.name, t: 0 }; break; }
      case 'combo': sound.play('combo', e.mult - 2); pop('ИСКРЫ Х' + e.mult + '!', e.x, e.y - 16, e.mult >= 3 ? [255, 130, 210] : [255, 220, 120]); renderer.ps.emit('ring', e.x, e.y, 1, { c: [255, 220, 140], override: { size: 18 } }); break;
      case 'comboLost': pop('КОМБО ' + e.n, game.player.x, game.player.y - 18, [150, 130, 180]); break;
      case 'elite': pop('ЯРОСТНАЯ!', e.x, e.y - 12, [255, 120, 110]); break;
      case 'wispSeen': sound.play('wisp', 0, panAt(e.x)); ps.emit('burst', e.x, e.y, 10, { c: [180, 230, 255] }); break;
      case 'wispGone': ps.emit('burst', e.x, e.y, 12, { c: [160, 210, 255] }); break;
      case 'wisp': sound.play('wisp'); sound.play('great'); flash = Math.max(flash, 0.3); toast = { text: 'ОГОНЁК ПОЙМАН! +' + e.gift + ' ИСКР', t: 0 };
        ps.emit('burst', e.x, e.y, 40, { c: [190, 235, 255] }); ps.emit('ring', e.x, e.y, 1, { c: [200, 240, 255], override: { size: 26 } }); break;
      case 'phoenix': sound.play('phoenix'); flash = 0.8; shake = Math.max(shake, 0.5); freeze = Math.max(freeze, 0.2); pop('ПЕРО ФЕНИКСА!', e.x, e.y - 14, [255, 170, 80]);
        for (let a = 0; a < 48; a++) ps.emit('burst', e.x, e.y, 1, { c: a % 2 ? [255, 140, 60] : [255, 230, 140], override: { vx: Math.cos(a / 48 * 6.283) * 200, vy: Math.sin(a / 48 * 6.283) * 200 } });
        break;
      case 'flawless': pop('БЕЗ ЕДИНОЙ ЦАРАПИНЫ!', game.player.x, game.player.y - 24, [255, 240, 160]); break;
      case 'shop': tipIdx++; break;
    }
    if (e.type === 'dialogue' || (game.dialogue && mode === 'play')) mode = 'dialogue';
    if (e.type === 'shop' && mode === 'play') { mode = 'shop'; shopMsg = null; }
  }
  game.events.length = 0;
  // tiles changed (planks, boss doors): re-render their chunks
  const d = game.world.dirty;
  if (d.length) {
    const keys = new Set();
    for (let i = 0; i < d.length; i += 2) for (const ox of [-1, 1]) for (const oy of [-1, 1]) keys.add(Math.floor((d[i] + ox) / CELL_W) + ',' + Math.floor((d[i + 1] + oy) / CELL_H));
    for (const k of keys) { const [cx, cy] = k.split(',').map(Number); renderer.cache.invalidateAt(cx * CELL_W, cy * CELL_H); }
    d.length = 0;
  }
}

// ---------- drawing ----------
function sceneState(playing) {
  const g = game, near = g.enemies.filter(e => e.alive && Math.abs(e.x - cam.x - view.w / 2) < view.w && Math.abs(e.y - cam.y - view.h / 2) < view.h);
  const live = near.filter(e => !e.prop), urns = near.filter(e => e.prop);
  const n = g.world.npcs[0], items = g.items;
  const onScr = (x, y) => Math.abs(x - cam.x - view.w / 2) < view.w && Math.abs(y - cam.y - view.h / 2) < view.h;
  const here = g.room ? g.room.zone : 'hub';
  const portals = g.world.portals.map(pt => ({ pt, ...portalCenter(pt), open: gateOpen(g, pt.zone) })).filter(o => onScr(o.x, o.y));
  const altars = g.world.trials.map(a => ({ a, x: a.x * TS + 4, y: -a.y * TS, done: trialDone(g, a.id) })).filter(o => onScr(o.x, o.y));
  const stalls = g.world.merchants.map(m => ({ m, x: m.x * TS + 4, y: -m.y * TS })).filter(o => onScr(o.x, o.y));
  const motes = g.trial && g.trial.kind === 'race' ? g.trial.motes.filter(m => !m.got) : [];
  const barriers = g.world.gates.filter(gt => gt.kind === 'trial' && !trialDone(g, gt.zone) && gt.tiles.some(([x, y]) => onScr(x * TS, -y * TS)));
  const lights = [...combatLights(g.combat, live), ...items.map(itemLight)];
  const nl = wpx(n); lights.push({ x: nl.x + 4, y: nl.y - 12, rgb: [0.9, 0.6, 0.3], r: 16 });
  const ar = g.world.byId['cat-boss'];
  if (g.room === ar) { // the spider's lair: violet web-glow while she lives, warm once the lantern burns
    const c = g.spider ? [0.4, 0.17, 0.55] : [0.6, 0.42, 0.26];
    for (let y = ar.y0 + 6; y < ar.y1; y += 12) for (let x = ar.x0 + 6; x < ar.x1; x += 12)
      lights.push({ x: x * TS + 4, y: -(y + 1) * TS + 4, rgb: c, noGlow: true });
    if (g.spider && g.spider.alive) lights.push({ x: g.spider.x, y: g.spider.y, rgb: [0.7, 0.3, 0.6], r: 48 });
  }
  // residents: asleep where they fell, or home at their doors once woken
  const sleepers = g.sleepers.filter(s => !g.woke.has(s.id)).map(s => ({ R: RES[s.id], x: s.x * TS + 4, y: -s.y * TS })).filter(o => onScr(o.x, o.y));
  const homes = g.world.homes.filter(h => g.woke.has(h.id)).map(h => ({ R: RES[h.id], x: h.x * TS + 4, y: -h.y * TS })).filter(o => onScr(o.x, o.y));
  for (const o of sleepers) lights.push({ x: o.x, y: o.y - 12, rgb: [0.35, 0.5, 0.8], r: 12 });
  for (const o of portals) lights.push({ x: o.x, y: o.y, rgb: o.open ? [0.8, 0.75, 0.6] : [0.3, 0.25, 0.45], r: o.open ? 46 : 22 });
  for (const o of altars) lights.push({ x: o.x, y: o.y - 10, rgb: o.done ? [0.25, 0.22, 0.3] : [0.55, 0.3, 0.8], r: 20 });
  for (const o of stalls) lights.push({ x: o.x + 11, y: o.y - 17, rgb: [0.85, 0.6, 0.3], r: 26 });
  for (const m of motes) lights.push({ x: m.x, y: m.y, rgb: [0.9, 0.75, 0.4], r: 16, noMap: true });
  for (const gt of barriers) { const [x, y] = gt.tiles[Math.floor(gt.tiles.length / 2)]; lights.push({ x: x * TS + 4, y: -(y + 1) * TS + 4, rgb: [0.5, 0.25, 0.75], r: 30 }); }
  // a woken resident greets the flame flying by
  for (const o of homes) {
    const near = Math.hypot(o.x - g.player.x, o.y - 6 - g.player.y) < 26;
    if (near && !o.R._greet) { o.R._greet = { t, i: ((o.R._gi = (o.R._gi || 0) + 1) - 1) % o.R.home.length }; }
    if (!near && o.R._greet && t - o.R._greet.t > 3.5) o.R._greet = null;
  }
  // the clock tower: pendulums, the sealed door, Lira's echoes
  const pends = g.world.pendulums.filter(pd => Math.abs(pd.x - cam.x - view.w / 2) < view.w && Math.abs(pd.y + pd.len / 2 - cam.y - view.h / 2) < view.h).map(pd => ({ pd, b: g.pendulum(pd) }));
  for (const o of pends) lights.push({ x: o.b.x, y: o.b.y, rgb: [0.5, 0.36, 0.14], r: 14 });
  const sg = g.sealGate, door = sg && (() => { const xs = sg.tiles.map(q => q[0]), ys = sg.tiles.map(q => q[1]); return { x: Math.round((Math.min(...xs) + Math.max(...xs) + 1) / 2 * TS) - 28, y: -Math.min(...ys) * TS }; })();
  const echoes = g.echoesShown().map(e => ({ x: e.x * TS + 4, y: -e.y * TS })).filter(o => onScr(o.x, o.y));
  for (const o of echoes) lights.push({ x: o.x, y: o.y - 8, rgb: [0.4, 0.6, 0.9], r: 20 });
  const ghostOn = g.player.abilities.has('ghost');
  const vera = g.vera && !g.ended && onScr(g.vera.x * TS + 4, -g.vera.y * TS) ? { x: g.vera.x * TS + 4, y: -g.vera.y * TS } : null;
  if (vera) lights.push({ x: vera.x, y: vera.y - 16, rgb: [0.35, 0.6, 0.95], r: 34 }, { x: vera.x, y: vera.y - 12, rgb: [0.9, 0.7, 0.4], r: 10 });
  // the great lens at the Lighthouse's top
  const LZ = g.world.lens, lensOn = LZ && onScr(LZ.x, LZ.y) ? { x: LZ.x, y: LZ.y, lit: !g.shade } : null;
  if (lensOn) lights.push(lensOn.lit ? { x: LZ.x, y: LZ.y, rgb: [1, 0.8, 0.45], r: 90 } : { x: LZ.x, y: LZ.y, rgb: [0.35, 0.2, 0.5], r: 30 });
  if (g.shade && g.shade.dark > 0) lights.push({ x: g.player.x, y: g.player.y, rgb: [0.2, 0.1, 0.25], r: 20, noGlow: true });
  // after the ending: Lira and Elias at the lamplighter's side in the square
  const family = g.ended ? [{ R: FAMILY.vera, x: nl.x - 8, y: nl.y + 4 }].filter(o => onScr(o.x, o.y)) : []; // Lira home at her father's side
  for (const o of family) { const near = Math.hypot(o.x - g.player.x, o.y - 6 - g.player.y) < 26; if (near && !o.R._greet) o.R._greet = { t, i: ((o.R._gi = (o.R._gi || 0) + 1) - 1) % o.R.home.length }; if (!near && o.R._greet && t - o.R._greet.t > 3.5) o.R._greet = null; }
  const bosses = g.bosses.filter(b => b.alive && Math.abs(b.x - cam.x - view.w / 2) < view.w && Math.abs(b.y - cam.y - view.h / 2) < view.h);
  for (const b of bosses) lights.push(...bossLights(b));
  if (g.bundle) lights.push({ x: g.bundle.x, y: g.bundle.y, rgb: [0.8, 0.5, 0.2], r: 14 });
  for (const u of urns) lights.push({ x: u.x, y: u.y - 2, rgb: [0.35, 0.25, 0.12], r: 9, noMap: true });
  for (const e of live) if (e.elite) lights.push({ x: e.x, y: e.y, rgb: [0.7, 0.15, 0.15], r: 16, noMap: true });
  if (g.wisp) lights.push({ x: g.wisp.x, y: g.wisp.y, rgb: [0.45, 0.8, 1], r: 26 });
  const p = g.player;
  const hide = (prologue && prologue.t < LAND) || (p.inv > 0 && !p.dashing && Math.floor(t * 20) % 2 === 0);
  const pink = p.abilities.has('pink');
  const roofs = g.room && g.room.zone === 'roofs';
  return {
    player: hide ? null : { x: p.x, y: p.y, rgb: pink ? PINK : null, hot: g.heat >= 1 },
    zone: g.room ? g.room.zone : 'hub', storm: !!g.shade,
    wind: roofs ? 0.45 + Math.sin(t * 0.6) * 0.35 + Math.sin(t * 1.7) * 0.15 : 0,
    lights,
    drawBase: (c, cm, tt) => {
      drawLamplighter(c, n, cm, tt, true);
      for (const o of portals) drawPortal(c, o.x - cm.x, o.y - cm.y, o.pt.zone, o.open, tt, true);
      for (const o of altars) drawAltar(c, o.x - cm.x, o.y - cm.y, o.a.id, tt, o.done, g.trial && g.trial.id === o.a.id, true);
      for (const o of stalls) drawStall(c, o.m, o.x - cm.x, o.y - cm.y, tt, MERCHANTS[o.m.id]);
      for (const o of sleepers) drawResident(c, o.R, o.x - cm.x, o.y - cm.y, tt, true);
      for (const o of homes) drawResident(c, o.R, o.x - cm.x, o.y - cm.y, tt, false);
      for (const o of family) drawResident(c, o.R, o.x - cm.x, o.y - cm.y, tt, false);
      if (vera) drawLiraCrystal(c, vera.x - cm.x, vera.y - cm.y, tt, true);
      if (lensOn) drawLens(c, lensOn.x - cm.x, lensOn.y - cm.y, lensOn.lit, tt, true);
      for (const u of urns) drawUrn(c, u, cm, tt);
      critters.draw(c, cm, tt);
      for (const e of live) drawEnemyBase(c, e, cm, tt);
      for (const b of bosses) drawBossBase(c, b, cm, tt);
      for (const o of pends) drawPendulum(c, o.pd.x - cm.x, o.pd.y - cm.y, o.b.x - cm.x, o.b.y - cm.y, true, tt);
      if (door && onScr(door.x, door.y)) { const spr = sealDoorSprite(g.seen.has('unsealed')); c.drawImage(spr, door.x - cm.x, door.y - spr.height - cm.y); }
    },
    drawEmit: (c, cm, tt) => {
      drawLamplighter(c, n, cm, tt, false);
      for (const e of live) { if (e.elite) drawElite(c, e, cm, tt); drawEnemyEmit(c, e, cm, tt); }
      if (g.wisp) drawWisp(c, g.wisp, cm, tt);
      for (const u of urns) drawUrnGlint(c, u, cm, tt);
      for (const b of bosses) drawBossEmit(c, b, cm, tt);
      for (const it of items) (QUEST_KINDS.has(it.kind) ? drawQuestItem : drawItem)(c, it, cm, tt);
      for (const o of portals) drawPortal(c, o.x - cm.x, o.y - cm.y, o.pt.zone, o.open, tt, false, g.atPortal === o.pt.zone);
      for (const o of altars) drawAltar(c, o.x - cm.x, o.y - cm.y, o.a.id, tt, o.done, g.trial && g.trial.id === o.a.id, false);
      motes.forEach((m, k) => drawMote(c, m.x - cm.x, m.y - cm.y, tt, k));
      for (const gt of barriers) drawRuneBarrier(c, gt.tiles, cm, tt);
      if (g.trial && g.trial.doors.length) drawRuneBarrier(c, g.trial.doors, cm, tt);
      if (g.bundle) drawBundle(c, g.bundle, cm, tt);
      drawShots(c, g.combat, cm, tt);
      drawFightFx(c, g, cm, tt, hide);
      drawHazards(c, g, cm, tt);
      drawMoves(c, g, cm, tt);
      drawPickups(c, g.combat, cm, tt);
      for (const o of sleepers) drawSleeperGlow(c, o.x - cm.x, o.y - cm.y, tt);
      for (const o of pends) drawPendulum(c, o.pd.x - cm.x, o.pd.y - cm.y, o.b.x - cm.x, o.b.y - cm.y, false, tt);
      for (const o of echoes) drawLiraEcho(c, o.x - cm.x, o.y - cm.y, tt);
      if (vera) drawLiraCrystal(c, vera.x - cm.x, vera.y - cm.y, tt, false);
      if (lensOn) drawLens(c, lensOn.x - cm.x, lensOn.y - cm.y, lensOn.lit, tt, false);
      ghostShimmer(c, cm, tt, ghostOn);
      if (!hide && p.inWater && p.abilities.has('bubble')) { // the bubble of light round the flame under water
        for (let k = 0; k < 28; k++) { const an = k / 28 * 6.283, rr = 7 + Math.sin(tt * 4 + k * 1.3) * 0.6; c.fillStyle = k % 7 === 2 ? 'rgba(255,250,230,0.9)' : 'rgba(255,220,150,0.45)'; c.fillRect(Math.round(p.x - cm.x + Math.cos(an) * rr), Math.round(p.y - cm.y + Math.sin(an) * rr), 1, 1); }
        if (Math.random() < 0.15) renderer.ps.emit('ember', p.x, p.y - 6, 1, { c: [200, 230, 255] });
      }
      for (const o of [...homes, ...family]) {
        const gr = o.R._greet; if (!gr || tt - gr.t > 3.5) continue;
        const lines = o.R.home[gr.i].split('\n');
        lines.forEach((l, i) => drawText(c, l, Math.round(o.x - cm.x), Math.round(o.y - cm.y - 26 + i * 9 - (lines.length - 1) * 9), { color: [255, 240, 210], outline: [20, 8, 34], align: 'center' }));
      }
    },
  };
}

// the fight's own marks: the fire trail, the ring of the shield, stars round a stunned boss
function drawFightFx(c, g, cm, tt, hide) {
  for (const f of g.trail) {
    const k = f.t / 1.3, x = Math.round(f.x - cm.x), y = Math.round(f.y - cm.y), h = 1 + Math.round(k * 3 + Math.sin(tt * 20 + f.x) * 1.2);
    c.fillStyle = `rgba(255,${120 + Math.round(100 * k)},60,${0.35 + 0.5 * k})`; c.fillRect(x - 1, y - h + 1, 3, h);
    c.fillStyle = `rgba(255,240,190,${0.6 * k})`; c.fillRect(x, y - h + 1, 1, Math.max(1, h - 1));
  }
  const p = g.player;
  if (!hide && p.abilities.has('dash') && (p.dashCd > 0 || g.dashBuf)) { // the dash recharging: a ring that closes round the flame
    const k = 1 - p.dashCd / 0.45, n = Math.round(16 * k);
    for (let i = 0; i < n; i++) { const an = -Math.PI / 2 + i / 16 * 6.283; c.fillStyle = g.dashBuf ? 'rgba(255,240,180,0.9)' : 'rgba(255,210,140,0.45)'; c.fillRect(Math.round(p.x - cm.x + Math.cos(an) * 6), Math.round(p.y - cm.y + Math.sin(an) * 6), 1, 1); }
  }
  if (!hide && p.shield) {
    for (let k = 0; k < 24; k++) { const an = k / 24 * 6.283 + tt * 1.5, rr = 8 + Math.sin(tt * 3 + k) * 0.4; c.fillStyle = k % 6 === 0 ? 'rgba(240,250,255,0.95)' : 'rgba(160,210,255,0.55)'; c.fillRect(Math.round(p.x - cm.x + Math.cos(an) * rr), Math.round(p.y - cm.y + Math.sin(an) * rr), 1, 1); }
  }
  for (const b of g.bosses) {
    if (!(b.stun > 0) || !b.alive) continue;
    for (let k = 0; k < 5; k++) {
      const an = tt * 4 + k * 1.2566, x = Math.round(b.x - cm.x + Math.cos(an) * (b.r + 4)), y = Math.round(b.y - cm.y - b.r - 4 + Math.sin(an) * 3);
      c.fillStyle = 'rgb(255,240,150)'; c.fillRect(x, y - 1, 1, 3); c.fillRect(x - 1, y, 3, 1);
    }
  }
}

// ghost walls shimmer: slow drifting motes over the tiles (brighter once the flame has the ghost light)
function ghostShimmer(c, cm, tt, on) {
  const w = game.world, x0 = Math.floor(cm.x / TS), x1 = Math.ceil((cm.x + view.w) / TS), yT = Math.floor(-cm.y / TS), yB = Math.floor(-(cm.y + view.h) / TS);
  for (const gt of w.gates) {
    if (gt.kind !== 'ghost') continue;
    for (const [x, y] of gt.tiles) {
      if (x < x0 || x > x1 || y > yT || y < yB || w.get(x, y) !== TILE.GHOST) continue;
      const ph = (tt * 0.7 + ((x * 7 + y * 13) % 10) / 10) % 1;
      c.fillStyle = `rgba(170,220,255,${(on ? 0.7 : 0.35) * Math.sin(ph * Math.PI)})`;
      c.fillRect(Math.round(x * TS + 2 + ((x * 3 + y) % 5) - cm.x), Math.round(-(y + 1) * TS + 7 - ph * 8 - cm.y), 1, 1);
    }
  }
}

// streaks of air inside visible winds (denser and brighter in walls of wind), and the raven's gust
function windFx(dt) {
  const ps = renderer.ps, x0 = cam.x / TS - 2, x1 = (cam.x + view.w) / TS + 2, yT = -cam.y / TS + 2, yB = -(cam.y + view.h) / TS - 2;
  for (const w of game.world.winds) {
    if (w.x1 < x0 || w.x0 > x1 || w.y0 > yT || w.y1 < yB) continue;
    const area = (w.x1 - w.x0 + 1) * (w.y1 - w.y0 + 1), rate = area * (w.wall ? 0.6 : 0.1);
    const n = Math.floor(rate * dt + Math.random());
    const m = Math.hypot(w.fx, w.fy) || 1, sp = w.wall ? 230 : 150;
    for (let i = 0; i < n; i++) {
      const px = (w.x0 + Math.random() * (w.x1 - w.x0 + 1)) * TS, py = -(w.y0 + Math.random() * (w.y1 - w.y0 + 1)) * TS;
      ps.emit('wind', px, py, 1, { c: w.wall ? [230, 240, 255] : [190, 210, 255], override: { vx: w.fx / m * sp * (0.7 + Math.random() * 0.6), vy: w.fy / m * sp * (0.7 + Math.random() * 0.6) + (Math.random() - 0.5) * 8, life: w.wall ? 0.25 + Math.random() * 0.2 : 0.5 + Math.random() * 0.4, ph: w.wall ? 2 : Math.random() * 3 } });
    }
  }
  const r = game.raven;
  if (r && r.gust > 0) for (let i = 0; i < 6; i++) ps.emit('wind', cam.x + (r.gustDir > 0 ? 0 : view.w) + (Math.random() - 0.5) * 20, cam.y + Math.random() * view.h, 1, { c: [220, 230, 255], override: { vx: r.gustDir * (260 + Math.random() * 120), vy: (Math.random() - 0.5) * 10, life: 1.2, ph: 2.5 } });
}

const uiState = () => ({ settings, memory, joy, dashPressT, game, muted: sound.muted, canContinue, canPlus, confirm, banner, toast, shopMsg, trophies, trophyToast, tipIdx });
// each speaker has a voice: the pitch of the little blips as the text types out
function voiceOf(d) {
  const who = d.who || '';
  if (d.key && /^(intro|lamplighter)/.test(d.key)) return 0.42;
  if (who === 'ЭХО ЛИРЫ') return 1.25;
  if (who) { let h = 0; for (const ch of who) h = (h * 31 + ch.charCodeAt(0)) % 997; return 0.55 + (h % 40) / 100; }
  return 0.9; // the voice of the lantern
}
// colour grading per district, blended softly over the whole picture
const GRADE = { hub: [255, 190, 120, 0.12], catacombs: [90, 60, 200, 0.22], roofs: [255, 150, 120, 0.14], clock: [255, 190, 90, 0.18], crystal: [80, 200, 255, 0.2], lighthouse: [120, 110, 200, 0.18], ending: [255, 200, 120, 0.2] };
const grade = { c: [255, 190, 120], a: 0.12 };
const rv = { w: 0, h: 0 };
const rview = () => { rv.w = view.w + 1; rv.h = view.h + 1; rv.safeTop = view.safeTop; rv.safeBot = view.safeBot; return rv; };

// ---------- loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; t += dt;
  if (memory) memory.t += dt;
  if (plaque) plaque.t += dt; if (trophyToast) trophyToast.t += dt;
  // a page of dialogue types itself out with the speaker's voice
  const dl = game && game.dialogue;
  if (dl) {
    if (dl.shown == null) { dl.shown = 0; dl.blip = 0; }
    const len = dl.lines[dl.i].replace('\n', '').length;
    if (mode === 'dialogue' && dl.shown < len) { dl.shown += dt * 42; dl.blip -= dt; if (dl.blip <= 0) { dl.blip = 0.07; sound.play('talk', voiceOf(dl)); } }
  }
  sound.duck(mode === 'dialogue' ? 0.55 : ['paused', 'map', 'journal', 'shop', 'settings', 'trophies', 'travel'].includes(mode) ? 0.4 : 1);
  sound.underwater(mode === 'play' && game.player.inWater);
  // trophies: checked twice a second, shown one at a time
  if (mode === 'play' || mode === 'ending') { trophyCheck -= dt; if (trophyCheck <= 0) { trophyCheck = 0.5; trophyQ.push(...trophies.check(game)); } }
  if (trophyQ.length && (!trophyToast || trophyToast.t > 3.2) && (mode === 'play' || mode === 'ending')) { trophyToast = { T: trophyQ.shift(), t: 0 }; sound.play('trophy'); }
  // performance: thin the particles out on a struggling device
  perf.acc += dt; perf.n++;
  if (perf.acc > 2) { const fps = perf.n / perf.acc; perf.low = fps < 40 ? perf.low + 1 : 0; perf.acc = 0; perf.n = 0; if (perf.low >= 2 && !perf.lite) { perf.lite = true; renderer.ps.max = 320; renderer.ps.lite = true; } }
  if (banner) banner.t += dt; if (toast) toast.t += dt; if (shopMsg) shopMsg.t += dt;
  flash = Math.max(0, flash - dt); shake = Math.max(0, shake - dt); deathFade = Math.max(0, deathFade - dt * 0.8);

  if (mode === 'play') {
    const input = { stick: joy.vec, dash: dashQueued, flash: flashQueued };
    // a hit-stop: the world holds its breath for a few frames on a kill, a wound, a fallen boss
    if (freeze > 0) freeze -= dt; else { dashQueued = null; flashQueued = false; game.update(dt, input); }
    // one flame left: the heart beats and the edges of the dark turn red
    const p1 = game.player;
    if (p1.hp === 1 && p1.maxHp > 1 && !p1.dead) { beat -= dt; if (beat <= 0) { beat = 1.15; sound.play('heart'); } } else beat = 0;
    if (game.player.dashing) renderer.ps.emit('trail', game.player.x, game.player.y, 3, { c: game.player.abilities.has('pink') ? [255, 170, 215] : [255, 230, 160] });
    windFx(dt);
    critters.update(dt, game.world, cam, view, game.player, game.room ? game.room.zone : 'hub');
    if (game.wisp && Math.random() < dt * 30) renderer.ps.emit('trail', game.wisp.x, game.wisp.y, 1, { c: [170, 225, 255] });
    for (const n of nums) n.t += dt;
    while (nums.length && nums[0].t > 0.8) nums.shift();
    { const b = game.bosses.find(x => x.active && x.alive); if (b) sound.bossPhase(b.phase || 1); }
    handleEvents();
    // a memory of the Lighthouse waits until the talking is done
    if (mode === 'play' && game.pendingMemory && !game.dialogue) {
      memory = { idx: memoryOf(game.pendingMemory), page: 0, t: 0 }; game.pendingMemory = null; mode = 'memory'; sound.play('ability');
    }
    centerCam(false, dt);
  } else if (mode === 'prologue') {
    prologue.update(dt);
    const p = game.player;
    cam.x = (p.x - view.w / 2) * prologue.pan(); cam.y = p.y - view.h * 0.55 - prologue.lift(); cam.lx = cam.ly = 0;
    clampCamera(cam, game.world, view);
    if (prologue.t >= LAND && !prologue.landed) {
      prologue.landed = true; flash = 0.7; shake = 0.4; sound.play('great');
      renderer.ps.emit('burst', p.x, p.y, 60, { c: [255, 220, 140] }); renderer.ps.emit('ember', p.x, p.y, 20, { c: [255, 200, 110] });
    }
    if (prologue.done) endPrologue();
  } else if (mode === 'ending') {
    ending.update(dt);
    const p = game.player;
    if (ending.t >= HOME && !ending.home) { ending.home = true; game._placeAt('square'); game.lastGreat = 'square'; game.combat.shots.length = 0; centerCam(true); }
    if (!ending.home) centerCam(false, dt);
    else { cam.x = p.x - view.w / 2; cam.y = p.y - view.h * 0.55 - ending.lift(); cam.lx = cam.ly = 0; clampCamera(cam, game.world, view); }
    if (Math.random() < dt * 3) renderer.ps.emit('ember', p.x + (Math.random() - 0.5) * 120, p.y + 20, 2, { c: [255, 210, 130] });
  } else if (mode === 'title') {
    const p = game.player; // the flame idles in the square while the menu is open
    p.y += Math.sin(t * 1.6) * 0.15;
    centerCam(false, dt);
  }

  // a shake is a smooth wobble, not per-frame noise
  const sh = settings.shake ? shake : 0, sx = sh > 0 ? Math.sin(t * 61) * 3 * sh : 0, sy = sh > 0 ? Math.cos(t * 53) * 3 * sh : 0;
  const cf = { x: cam.x + sx, y: cam.y + sy }, ci = { x: Math.floor(cf.x), y: Math.floor(cf.y) };
  const S = view.scale;
  ctx.clearRect(0, 0, buf.width, buf.height);
  renderer.render(ctx, ci, rview(), t, dt, sceneState(mode === 'play'));
  sctx.imageSmoothingEnabled = false;
  sctx.setTransform(S, 0, 0, S, 0, 0);
  const alt = Math.max(0, -cam.y - 50 * TS) / (150 * TS);
  renderer.drawBackground(sctx, cf, view, t, S, dt, alt, prologue ? prologue.progress() : ending ? ending.progress() : game.progress());
  sctx.setTransform(1, 0, 0, 1, 0, 0);
  sctx.drawImage(buf, -Math.round((cf.x - ci.x) * S), -Math.round((cf.y - ci.y) * S), buf.width * S, buf.height * S);
  if (!perf.lite) { // the district's colour grade, eased from one to the next (skipped on a struggling device)
    const G = GRADE[mode === 'ending' ? 'ending' : (game.room && game.room.zone) || 'hub'] || GRADE.hub, k = Math.min(1, dt * 1.5);
    for (let i = 0; i < 3; i++) grade.c[i] += (G[i] - grade.c[i]) * k; grade.a += (G[3] - grade.a) * k;
    sctx.globalCompositeOperation = 'soft-light'; sctx.fillStyle = `rgba(${grade.c.map(Math.round).join(',')},${grade.a.toFixed(3)})`; sctx.fillRect(0, 0, screen.width, screen.height);
    sctx.globalCompositeOperation = 'source-over';
  }
  uctx.clearRect(0, 0, view.w, view.h);
  if (flash > 0) { uctx.fillStyle = `rgba(255,240,200,${flash * (settings.flashes ? 0.5 : 0.12)})`; uctx.fillRect(0, 0, view.w, view.h); }
  if (mode === 'play' && game.player.hp === 1 && game.player.maxHp > 1 && !game.player.dead) {
    const k = Math.max(0, 1 - Math.abs(beat - 1.1) * 5) + Math.max(0, 1 - Math.abs(beat - 0.9) * 6) * 0.6;
    const gr = uctx.createRadialGradient(view.w / 2, view.h / 2, Math.min(view.w, view.h) * 0.3, view.w / 2, view.h / 2, Math.max(view.w, view.h) * 0.6);
    gr.addColorStop(0, 'rgba(170,16,40,0)'); gr.addColorStop(1, `rgba(170,16,40,${0.4 + 0.3 * k})`);
    uctx.fillStyle = gr; uctx.fillRect(0, 0, view.w, view.h);
  }
  if (mode === 'play' && game.keeper && game.keeper.stopT > 0) { // the stopped clock: the world goes sepia and still
    uctx.fillStyle = `rgba(200,160,90,${0.16 * Math.min(1, game.keeper.stopT * 3)})`; uctx.fillRect(0, 0, view.w, view.h);
  }
  if (mode === 'play' && game.slowT > 0) { // a dodge: the world goes cold and still for a breath
    const k = Math.min(1, game.slowT / 0.15);
    const gr = uctx.createRadialGradient(view.w / 2, view.h / 2, Math.min(view.w, view.h) * 0.25, view.w / 2, view.h / 2, Math.max(view.w, view.h) * 0.7);
    gr.addColorStop(0, 'rgba(120,180,255,0)'); gr.addColorStop(1, `rgba(120,180,255,${0.28 * k})`);
    uctx.fillStyle = gr; uctx.fillRect(0, 0, view.w, view.h);
  }
  for (let i = popups.length - 1; i >= 0; i--) {
    const o = popups[i]; o.t += dt; if (o.t > 1.1) { popups.splice(i, 1); continue; }
    if (mode !== 'play') continue;
    const a = o.t < 0.8 ? 1 : 1 - (o.t - 0.8) / 0.3, col = a > 0.5 ? o.color : o.color.map(v => Math.round(v * 0.6));
    drawText(uctx, o.text, Math.round(o.x - cf.x), Math.round(o.y - cf.y - o.t * 14), { color: col, outline: [20, 8, 34], align: 'center' });
  }
  if (mode === 'play') {
    for (const n of nums) {
      const a = n.t < 0.55 ? 1 : 1 - (n.t - 0.55) / 0.25, y = Math.round(n.y - cf.y - n.t * 18 + n.t * n.t * 10);
      drawText(uctx, String(n.v) + (n.crit ? '!' : ''), Math.round(n.x - cf.x), y, { color: n.crit ? (a > 0.5 ? [255, 240, 120] : [180, 150, 70]) : (a > 0.5 ? [255, 255, 255] : [150, 140, 170]), outline: OUT_C, align: 'center' });
    }
    // arrows at the screen edge: shadows close by but out of sight, the wisp, the lost sparks
    const p = game.player, off = (x, y) => x < cf.x || x > cf.x + view.w || y < cf.y + (view.safeTop || 0) || y > cf.y + view.h - (view.safeBot || 0);
    let na = 0;
    if (game.trial) for (const e of game.trial.foes) if (e.alive && off(e.x, e.y)) edgeArrow(uctx, view, e.x - cf.x, e.y - cf.y, [210, 150, 255], t, view.safeTop || 0, view.safeBot || 0);
    for (const e of game.enemies) {
      if (!e.alive || e.prop || e.trial || na > 5 || Math.abs(e.x - p.x) > 200 || Math.abs(e.y - p.y) > 240 || !off(e.x, e.y)) continue;
      edgeArrow(uctx, view, e.x - cf.x, e.y - cf.y, e.elite ? [255, 90, 90] : [220, 120, 200], t, view.safeTop || 0, view.safeBot || 0); na++;
    }
    if (game.wisp && off(game.wisp.x, game.wisp.y)) edgeArrow(uctx, view, game.wisp.x - cf.x, game.wisp.y - cf.y, [170, 230, 255], t, view.safeTop || 0, view.safeBot || 0);
    if (settings.hints && hintShown(game) && !game.trial) { // the hint's arrow toward the next step
      const ht = hintTarget(game);
      if (ht && off(ht.x, ht.y)) edgeArrow(uctx, view, ht.x - cf.x, ht.y - cf.y, [255, 220, 130], t, view.safeTop || 0, view.safeBot || 0);
      else if (ht) { const bx = Math.round(ht.x - cf.x), by = Math.round(ht.y - cf.y - 26 + Math.sin(t * 4) * 2); uctx.fillStyle = 'rgb(255,220,130)'; for (let i = 0; i < 4; i++) uctx.fillRect(bx - 3 + i, by + i, 7 - i * 2, 1); }
    }
    if (game.bundle && off(game.bundle.x, game.bundle.y)) edgeArrow(uctx, view, game.bundle.x - cf.x, game.bundle.y - cf.y, [255, 200, 90], t, view.safeTop || 0, view.safeBot || 0);
    if (plaque && plaque.t < 2.4) { const a = Math.min(1, plaque.t / 0.3, (2.4 - plaque.t) / 0.5); if (a > 0.2) drawText(uctx, plaque.text, Math.floor(view.w / 2), (view.safeTop || 0) + 44, { color: a > 0.6 ? [220, 200, 255] : [110, 100, 140], outline: OUT_C, align: 'center' }); }
  }
  if (deathFade > 0) { uctx.fillStyle = `rgba(8,3,20,${Math.min(1, deathFade * 1.3)})`; uctx.fillRect(0, 0, view.w, view.h); }
  if (mode === 'title') { uctx.fillStyle = 'rgba(8,3,20,0.35)'; uctx.fillRect(0, 0, view.w, view.h); }
  // the shade's eclipse: everything sinks into the dark but a little ring round the flame
  const sd = game.shade && game.shade.active ? game.shade.dark : 0;
  if (sd > 0.01 && mode !== 'title') {
    const px = game.player.x - cf.x, py = game.player.y - cf.y, gr = uctx.createRadialGradient(px, py, 18, px, py, 90);
    gr.addColorStop(0, 'rgba(4,0,12,0)'); gr.addColorStop(1, `rgba(4,0,12,${sd})`);
    uctx.fillStyle = gr; uctx.fillRect(0, 0, view.w, view.h);
  }
  ui.draw(uctx, mode, view, t, uiState());
  if (prologue) prologue.draw(uctx, view, renderer.bg.lensScreen, { x: game.player.x - cf.x, y: game.player.y - cf.y }, t);
  if (ending) ending.draw(uctx, view, t);
  sctx.drawImage(ubuf, 0, 0, view.w * S, view.h * S);
  requestAnimationFrame(frame);
}

load(false);
// test hooks: ?play skips the title, ?room=<id> teleports, ?mode=map|shop|paused opens a screen
if (params.has('prologue')) startPrologue();
else if (params.has('play') || params.has('room')) {
  if (params.has('dash')) game.player.abilities.add('dash');
  if (params.has('pink')) { game.player.abilities.add('pink'); game.combat.pink = true; }
  if (params.has('ghost')) game.player.abilities.add('ghost');
  if (params.has('bubble')) game.player.abilities.add('bubble');
  if (params.has('room')) { const r = game.world.byId[params.get('room')]; game.player.x = r.anchor.x * TS + 4; game.player.y = -(r.anchor.y + 1) * TS + 4; centerCam(true); }
  if (params.has('met')) game.met = true;
  startPlay();
  if (params.get('mode') === 'map') act('map'); else if (params.get('mode')) mode = params.get('mode');
}
requestAnimationFrame(frame);
window.__fonar = { get game() { return game; }, cam, centerCam, get view() { return view; }, get mode() { return mode; }, set mode(m) { mode = m; }, act, joy, renderer: () => renderer };
if ('serviceWorker' in navigator && !params.has('nosw')) navigator.serviceWorker.register('./sw.js').catch(() => { });
