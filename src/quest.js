// The journey between districts: the Star Gates (the only way from one district to another), the
// trials that break the rune seals on the lairs, side quests, the merchants' stalls and gentle hints.
// Pure game logic and text, no DOM. Works on a Game (game.js) passed in as g.
import { TILE, isSolid } from './world.js';
import { GROUNDED, makeEnemy } from './enemies.js';
import { ECHOES, RESIDENTS } from './story.js';
import { ZONE_NAMES } from './map.js';

const TS = 8;
const center = (o) => ({ x: o.x * TS + 4, y: -(o.y + 1) * TS + 4 });
export const ZONE_ORDER = ['hub', 'catacombs', 'roofs', 'clock', 'crystal', 'lighthouse'];

// ---- the Star Gates ----
// a gate is attuned to a district once the story has opened the way there
export function gateOpen(g, z) {
  switch (z) {
    case 'hub': return true;
    case 'catacombs': return g.met;
    case 'roofs': return !g.spider;
    case 'clock': return !g.raven;
    case 'crystal': return !g.keeper && ECHOES.every(e => g.echoes.has(e.id));
    case 'lighthouse': return !g.serpent && g.seen.has('veraFound');
    default: return false;
  }
}
export const GATE_WHY = {
  catacombs: 'ПОГОВОРИ С ОРИНОМ', roofs: 'ОДОЛЕЙ ПАУЧИХУ', clock: 'ОДОЛЕЙ ВОРОНА',
  crystal: 'ХРАНИТЕЛЬ И 4 ЭХА ЛИРЫ', lighthouse: 'НАЙДИ ЛИРУ В ГОРЕ',
};
// where a gate stands (world px of the middle of its ring)
export const portalCenter = (p) => ({ x: p.x * TS + 4, y: -(p.y + 4) * TS });
export function portalOf(g, z) { return g.world.portals.find(p => p.zone === z); }
export function gateList(g) {
  return ZONE_ORDER.filter(z => portalOf(g, z)).map(z => ({ zone: z, name: ZONE_NAMES[z], open: gateOpen(g, z), why: GATE_WHY[z] || '' }));
}

// ---- trials ----
// waves: the hall is sealed with runes and shadows rise in it in waves; beat every one of them.
// race: motes of light scattered through the hall; touch them all before the time runs out
export const TRIALS = {
  catacombs: { name: 'ИСПЫТАНИЕ КОСТЕЙ', waves: [[['crawler', 3], ['leech', 1]], [['flyer', 2], ['spitter', 2]], [['brute', 1], ['guard', 1], ['crawler', 2], ['bloat', 1]]] },
  roofs: { name: 'ИСПЫТАНИЕ ВЕТРА', motes: 8, time: 55 },
  clock: { name: 'ИСПЫТАНИЕ МАЯТНИКА', waves: [[['cog', 3]], [['sentry', 2], ['cog', 2], ['warden', 1]], [['brute', 1], ['guard', 1], ['sentry', 1], ['cog', 2]]] },
  crystal: { name: 'ИСПЫТАНИЕ ЭХА', motes: 9, time: 60 },
  lighthouse: { name: 'ПОСЛЕДНЕЕ ИСПЫТАНИЕ', waves: [[['wraith', 2], ['moth', 2], ['mine', 2]], [['wraith', 2], ['prism', 2], ['warden', 1]], [['wraith', 2], ['brute', 1], ['mortar', 1], ['prism', 1]], [['wraith', 3], ['warden', 1], ['geode', 1]]] },
};
export const TRIAL_R = 210; // px: how far from a waves altar the flame may go
export const trialDone = (g, id) => g.seen.has('trial-' + id);
export const altarCenter = (a) => ({ x: a.x * TS + 4, y: -(a.y + 2) * TS });

// the rune barriers before the lairs of districts whose trial is passed fall away
export function openTrialGates(g, id, quiet = true) {
  for (const gt of g.world.gates) if (gt.kind === 'trial' && gt.zone === id)
    for (const [x, y] of gt.tiles) if (g.world.get(x, y) === TILE.VOID) g.world.set(x, y, TILE.AIR);
  if (!quiet) g.events.push({ type: 'runeFall', zone: id });
}
export function trialGate(g, id) { return g.world.gates.find(gt => gt.kind === 'trial' && gt.zone === id); }

// tiles of a room the flame can reach from (sx, sy), as [x, y] pairs
function reachable(g, room, sx, sy) {
  const w = g.world, seen = new Set([sx + ',' + sy]), q = [[sx, sy]], out = [];
  const swim = g.player.abilities.has('bubble');
  while (q.length) {
    const [x, y] = q.shift(); out.push([x, y]);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
      if (seen.has(k) || nx < room.x0 || nx > room.x1 || ny < room.y0 || ny > room.y1) continue;
      const t = w.get(nx, ny);
      if (isSolid(t) || (t === TILE.WATER && !swim) || (w.windAt(nx, ny) || []).some(o => o.wall)) continue;
      seen.add(k); q.push([nx, ny]);
    }
  }
  return out;
}

export function startTrial(g, a) {
  const T = TRIALS[a.id];
  if (!T || g.trial || trialDone(g, a.id)) return false;
  const room = g.world.byId[a.room];
  g.trial = { id: a.id, kind: a.kind, altar: a, room, wave: 0, foes: [], t: 0, delay: 1.2, motes: [], doors: [] };
  const spots = reachable(g, room, a.x, a.y + 1);
  if (a.kind === 'race') {
    const open = spots.filter(([x, y]) => g.world.open(x, y, 1)), c = altarCenter(a), picked = [];
    // spread them out: each new mote as far from the others as the hall allows (a few candidates each)
    for (let k = 0; k < T.motes && open.length; k++) {
      let best = null, bd = -1;
      for (let j = 0; j < 24; j++) {
        const s = open[Math.floor(g.rng() * open.length)], px = s[0] * TS + 4, py = -(s[1] + 1) * TS + 4;
        const d = Math.min(Math.hypot(px - c.x, py - c.y), ...picked.map(m => Math.hypot(m.x - px, m.y - py)));
        if (d > bd) { bd = d; best = { x: px, y: py, got: false }; }
      }
      picked.push(best);
    }
    g.trial.motes = picked; g.trial.left = T.time;
  } else {
    // the hall becomes an arena: runes seal its ways out, the shadows already there melt away,
    // and the waves rise only where the flame can reach them, near the stone
    g.trial.spots = spots.filter(([x, y]) => Math.abs(x - a.x) <= 22 && Math.abs(y - a.y) <= 18 && Math.abs(x - a.x) + Math.abs(y - a.y) >= 5);
    if (g.trial.spots.length < 8) g.trial.spots = spots;
    sealRoom(g, room, true);
    for (const e of g.enemies) if (e.alive && !e.prop && inRoom(room, e)) { e.alive = false; e.done = true; g.events.push({ type: 'trialSpawn', x: e.x, y: e.y }); }
  }
  g.events.push({ type: 'trialStart', id: a.id, x: altarCenter(a).x, y: altarCenter(a).y });
  return true;
}

// is a body (world px) inside a room's tiles
export const inRoom = (r, o) => { const tx = Math.floor(o.x / TS), ty = -Math.floor(o.y / TS) - 1; return tx >= r.x0 && tx <= r.x1 && ty >= r.y0 && ty <= r.y1; };

// rune walls across every way out of the hall (the ring of tiles just outside it)
function sealRoom(g, r, close) {
  const w = g.world, tr = g.trial;
  if (close) {
    const ring = [];
    for (let x = r.x0 - 1; x <= r.x1 + 1; x++) ring.push([x, r.y1 + 1], [x, r.y0 - 1]);
    for (let y = r.y0; y <= r.y1; y++) ring.push([r.x0 - 1, y], [r.x1 + 1, y]);
    tr.doors = ring.filter(([x, y]) => { const t = w.get(x, y); return t === TILE.AIR || t === TILE.WATER; }).map(([x, y]) => [x, y, w.get(x, y)]);
    for (const [x, y] of tr.doors) w.set(x, y, TILE.VOID);
  } else {
    for (const [x, y, t] of tr.doors) if (w.get(x, y) === TILE.VOID) w.set(x, y, t);
    tr.doors = [];
  }
}

function spawnWave(g) {
  const tr = g.trial, w = g.world, list = TRIALS[tr.id].waves[tr.wave], p = g.player;
  for (const [kind, n] of list) for (let k = 0; k < n; k++) {
    const grounded = GROUNDED.has(kind);
    for (let tries = 0; tries < 80; tries++) {
      const [x, y] = tr.spots[Math.floor(g.rng() * tr.spots.length)];
      if (grounded ? !(isSolid(w.get(x, y - 1)) && w.open(x, y + 1, 1)) : !w.open(x, y, tries < 50 ? 2 : 1)) continue;
      const ex = x * TS + 4, ey = -(y + 1) * TS + 4;
      if (Math.hypot(ex - p.x, ey - p.y) < 36 && tries < 70) continue; // never right on top of the flame
      const e = makeEnemy(kind, ex, ey);
      e.trial = true; e.summoned = true; e.flash = 0.4; e.sparks = Math.ceil(e.sparks / 2);
      if (g.ng) e.hp = e.maxHp = Math.round(e.hp * (1 + 0.5 * g.ng));
      g.enemies.push(e); tr.foes.push(e);
      g.events.push({ type: 'trialSpawn', x: e.x, y: e.y });
      break;
    }
  }
}

export function endTrial(g, won) {
  const tr = g.trial; if (!tr) return;
  for (const e of tr.foes) if (e.alive) { e.alive = false; e.done = true; }
  if (tr.doors && tr.doors.length) sealRoom(g, tr.room, false);
  g.trial = null;
  const c = altarCenter(tr.altar);
  if (!won) { g.events.push({ type: 'trialFail', id: tr.id, x: c.x, y: c.y }); return; }
  g.seen.add('trial-' + tr.id);
  g.player.sparks += 25;
  g.player.hp = g.player.maxHp;
  openTrialGates(g, tr.id, false);
  g.events.push({ type: 'trialPass', id: tr.id, x: c.x, y: c.y });
  g.say('trialPass', [TRIALS[tr.id].name + '\nПРОЙДЕНО!', 'РУНА НА ВХОДЕ В ЛОГОВО\nРАССЫПАЛАСЬ.', '+25 ИСКР.']);
  g.save();
}

const w0open = (g, x, y) => g.world.open(x, y, 1);
export function trialUpdate(g, dt) {
  const tr = g.trial; if (!tr) return;
  const p = g.player, c = altarCenter(tr.altar);
  tr.t += dt;
  if (tr.kind === 'waves') {
    if (!inRoom(tr.room, p) && Math.hypot(p.x - c.x, p.y - c.y) > TRIAL_R) return endTrial(g, false);
    if (tr.delay > 0) { tr.delay -= dt; if (tr.delay <= 0) spawnWave(g); return; }
    // a shadow that strays out of the hall (thrown, flying wide) is pulled back in by the runes
    for (const e of tr.foes) if (e.alive && !inRoom(tr.room, e) && tr.spots.length) {
      const [x, y] = tr.spots[Math.floor(g.rng() * tr.spots.length)];
      if (!w0open(g, x, y)) continue;
      e.x = e.hx = x * TS + 4; e.y = e.hy = -(y + 1) * TS + 4; e.vx = e.vy = 0; e.flash = 0.3;
      if (e.tile) { e.tile = [x, y]; e.prev = [x, y]; }
      g.events.push({ type: 'trialSpawn', x: e.x, y: e.y });
    }
    if (tr.foes.some(e => e.alive)) return;
    tr.wave++;
    if (tr.wave >= TRIALS[tr.id].waves.length) return endTrial(g, true);
    tr.foes = []; tr.delay = 1.4;
    g.events.push({ type: 'trialWave', wave: tr.wave, x: c.x, y: c.y });
  } else {
    tr.left -= dt;
    for (const m of tr.motes) if (!m.got && Math.hypot(m.x - p.x, m.y - p.y) < 11) { m.got = true; g.events.push({ type: 'mote', x: m.x, y: m.y, n: tr.motes.filter(o => o.got).length }); }
    if (tr.motes.every(m => m.got)) return endTrial(g, true);
    if (tr.left <= 0) endTrial(g, false);
  }
}

// ---- side quests: three finds for a woken resident, and a letter that waited years ----
export const QUESTS = [
  { id: 'herbs', giver: 'akim', kind: 'herb', zone: 'catacombs', name: 'СВЕТОГРИБЫ ОСВАЛЬДА',
    ask: ['ПОСТОЙ, ОГОНЁК.', 'В КАТАКОМБАХ РАСТУТ\nСВЕТОГРИБЫ. ТРИ ШТУКИ.', 'ИЗ НИХ Я СВАРЮ ОТВАР,\nЧТОБЫ БУДИТЬ СПЯЩИХ.', 'ГРОТ, ТОННЕЛИ, КОКОННАЯ.\nИЩИ ГОЛУБОЕ СВЕЧЕНИЕ.'],
    done: ['ТРИ СВЕТОГРИБА!', 'ОТВАР ГОТОВ. А ЭТО -\nТЕБЕ. ОСКОЛОК ПЛАМЕНИ.'] },
  { id: 'sheets', giver: 'agata', kind: 'sheet', zone: 'roofs', name: 'БЕЛЬЁ ГРЕТЫ',
    ask: ['ВЕТЕР УНЁС МОИ ПРОСТЫНИ!', 'ОДНА ЗАСТРЯЛА У ТРУБ,\nОДНА НА ОБРЫВЕ,', 'ОДНА У ПОДНОЖИЯ БАШНИ.\nПРИНЕСЁШЬ?'],
    done: ['МОИ ПРОСТЫНИ!', 'ВОТ, ДЕРЖИ. ЛИРА ЛЮБИЛА\nЭТОТ ОСКОЛОК - ПУСТЬ ТВОЙ.'] },
  { id: 'gears', giver: 'tikhon', kind: 'gear', zone: 'clock', name: 'ШЕСТЕРНИ КАСПАРА',
    ask: ['ТЬМА РАСТАЩИЛА\nШЕСТЕРНИ МОИХ ЧАСОВ.', 'ТРИ ЗОЛОТЫХ. МАЯТНИКИ,\nЛЕСТНИЦА, КУКУШКА.', 'ВЕРНИ ИХ - И ЧАСЫ\nПОЙДУТ ПО-НАСТОЯЩЕМУ.'],
    done: ['ВСЕ ТРИ! ТИК-ТАК!', 'ДЕРЖИ НАГРАДУ.\nЧАСЫ ТЕБЯ НЕ ЗАБУДУТ.'] },
];
export const LETTER = {
  give: ['ПОСТОЙ! ПИСЬМО ЛИРЫ...', 'ОТНЕСИ ЕГО ОРИНУ\nНА ПЛОЩАДЬ.', 'ОН ПОЙМЁТ, ЧТО С НИМ\nДЕЛАТЬ. ПОВЕРЬ.'],
  twist: ['ПИСЬМО? С ВОСКОВОЙ\nПЕЧАТЬЮ МАЯКА?', '"ПАПА, Я УШЛА ЗА ЗВЕЗДОЙ.\nНЕ ГАСИ МАЯК."', '"ПО ЕГО СВЕТУ\nЯ НАЙДУ ДОРОГУ ДОМОЙ."', '...', 'ОГОНЁК. Я ДОЛЖЕН\nСКАЗАТЬ ТЕБЕ ПРАВДУ.', 'НЕТ НИКАКОГО ФОНАРЩИКА\nОРИНА. ЕСТЬ ЭЛИАС.', 'Я - СМОТРИТЕЛЬ.\nЭТО Я ПОГАСИЛ МАЯК.', 'ГОРЕ БЫЛО ТАКИМ ТЯЖЁЛЫМ,\nЧТО Я ОТДАЛ ЕГО ТЬМЕ.', 'А ВМЕСТЕ С НИМ -\nИМЯ И ПАМЯТЬ.', 'ТЕНЬ НА МАЯКЕ - ЭТО Я.\nМОЁ ГОРЕ.', 'А ОНА... НЕ БРОСАЛА МЕНЯ.\nОНА ЖДАЛА СВЕТА.', 'ВОЗЬМИ ОСКОЛОК. И ИДИ.\nВЕРНИ ЕЙ ДОРОГУ.'],
};
export const questCount = (g, q) => g.world.items.filter(i => i.kind === q.kind && g.collected.has(i.id)).length;
export const questDone = (g, q) => g.seen.has('quest-' + q.id);
export const questTotal = (g, q) => g.world.items.filter(i => i.kind === q.kind).length;
const nameOf = (id) => (RESIDENTS.find(r => r.id === id) || {}).name || '';

// after a pickup or a wake: a quest whose giver is awake and whose finds are all in hand is done
export function questCheck(g) {
  for (const q of QUESTS) {
    if (questDone(g, q) || !g.woke.has(q.giver) || questCount(g, q) < questTotal(g, q)) continue;
    g.seen.add('quest-' + q.id);
    g.events.push({ type: 'questDone', id: q.id, x: g.player.x, y: g.player.y });
    if (g.dialogue) g.dialogue.lines = [...g.dialogue.lines, ...q.done]; // after what is being said now
    else g.say('quest:' + q.id, q.done, nameOf(q.giver));
    g._gainShard();
    g.save();
    return true;
  }
  return false;
}
// a woken giver asks for help (the ask comes after their own story)
export function questAsk(g, id) {
  const q = QUESTS.find(q => q.giver === id);
  if (id === 'lev') { g.seen.add('letter'); return LETTER.give; }
  if (!q) return [];
  return questCount(g, q) >= questTotal(g, q) ? [] : q.ask;
}
// the journal's list: [name, progress text, done]
export function questLog(g) {
  const out = [];
  for (const q of QUESTS) if (g.woke.has(q.giver) || questCount(g, q)) out.push([q.name, questDone(g, q) ? 'ВЫПОЛНЕНО' : questCount(g, q) + ' ИЗ ' + questTotal(g, q), questDone(g, q)]);
  if (g.seen.has('letter')) out.push(['ПИСЬМО ЛИРЫ', g.seen.has('letterGiven') ? 'ВЫПОЛНЕНО' : 'ОТНЕСИ ОРИНУ', g.seen.has('letterGiven')]);
  return out;
}
// the lamplighter's name, once the letter told the truth
export const keeperName = (g) => g.seen.has('letterGiven') ? 'СМОТРИТЕЛЬ ЭЛИАС' : 'ФОНАРЩИК ОРИН';

// ---- merchants: a stall by each district's gate ----
export const MERCHANTS = {
  hub: { name: 'ЛАВКА ОРИНА' },
  catacombs: { name: 'ЛАВКА МОРТИМЕРА', who: 'МОРТИМЕР', pal: [[60, 50, 70], [40, 36, 56], [190, 170, 120], [210, 190, 170]],
    hello: ['А, ЖИВОЙ ОГОНЁК!\nРЕДКИЙ ГОСТЬ.', 'Я МОРТИМЕР. ТОРГУЮ\nТЕМ, ЧТО ТЬМА ОБРОНИЛА.', 'ВРАТА ПРИВОДЯТ КО МНЕ\nВСЕХ, КТО ЕЩЁ ГОРИТ.', 'ЗАГЛЯДЫВАЙ. ИСКРЫ\nЗДЕСЬ В ЦЕНЕ.'] },
  roofs: { name: 'ЛОТОК ПЕННИ', who: 'ПЕННИ', pal: [[230, 120, 70], [80, 150, 120], [250, 220, 150], [240, 200, 170]],
    hello: ['ПРИВЕТ-ПРИВЕТ!\nЯ ПЕННИ.', 'МОЙ ЛОТОК ВЕТЕР НЕ СДУЕТ:\nОН ПРИВЯЗАН К ТРУБЕ.', 'ВОРОН ВОРУЕТ СНЫ,\nА Я - НИЧЕГО. ЧЕСТНО!'] },
  clock: { name: 'МАСТЕРСКАЯ ВИНКЕЛЯ', who: 'ВИНКЕЛЬ', pal: [[200, 200, 200], [70, 60, 50], [220, 180, 90], [226, 190, 160]],
    hello: ['ТОЧНОСТЬ - ВЕЖЛИВОСТЬ\nМАСТЕРОВ. Я ВИНКЕЛЬ.', 'КАСПАР БЫЛ МОИМ\nУЧИТЕЛЕМ.', 'ЧЕМ МОГУ - ПОМОГУ.\nЗА ИСКРЫ, РАЗУМЕЕТСЯ.'] },
  crystal: { name: 'ЛАВКА ОПАЛ', who: 'ОПАЛ', pal: [[150, 220, 240], [70, 60, 120], [200, 240, 250], [230, 210, 220]],
    hello: ['ТИШЕ... КРИСТАЛЛЫ\nСЛУШАЮТ.', 'Я ОПАЛ. ЖИВУ В ГОРЕ\nДОЛЬШЕ, ЧЕМ ПОМНЮ.', 'ДЕВОЧКА С ФОНАРИКОМ?\nДА. ОНА БЫЛА ТУТ.', 'ОНА КУПИЛА У МЕНЯ\nВЕРЁВКУ. И ПОШЛА К ОЗЕРУ.'] },
};

// ---- hints: after a while without progress, a quiet line and an arrow toward the next step ----
const PROGRESS = new Set(['room', 'light', 'item', 'wake', 'ability', 'trialPass', 'portal', 'echo', 'questDone', 'shard', 'buy']);
export const HINT_AFTER = 45, HINT_SHOW = 14;
export function hintTick(g, dt) {
  if (g.events.some(e => PROGRESS.has(e.type))) { g.idle = 0; return; }
  if (g.dialogue || g.bosses.some(b => b.active) || g.trial) return;
  g.idle = (g.idle || 0) + dt;
  if (g.idle > HINT_AFTER + HINT_SHOW) g.idle = HINT_AFTER - 30; // rest a little, then remind again
}
export const hintShown = (g) => (g.idle || 0) > HINT_AFTER;

// the step the story waits for: { zone, x, y } in world px (null: nothing to point at)
export function hintTarget(g) {
  const a = g.player.abilities, w = g.world;
  const at = (o, dy = 0) => o && { zone: (w.roomAt(o.x, o.y) || {}).zone, ...center(o), y: center(o).y + dy };
  const lair = (zone, boss) => {
    if (!trialDone(g, zone)) { const al = w.trials.find(t => t.id === zone); return al && { zone, ...altarCenter(al) }; }
    const r = w.byId[boss]; return { zone, x: ((r.x0 + r.x1) / 2) * TS, y: -((r.y0 + r.y1) / 2) * TS };
  };
  let t = null;
  if (!g.met) t = at(w.npcs[0]);
  else if (g.seen.has('letter') && !g.seen.has('letterGiven')) t = at(w.npcs[0]);
  else if (!a.has('dash')) t = lair('catacombs', 'cat-boss');
  else if (!a.has('pink')) t = lair('roofs', 'roof-arena');
  else if (!a.has('ghost')) t = lair('clock', 'clock-dial');
  else if (!ECHOES.every(e => g.echoes.has(e.id))) { const e = w.echoes.find(e => !g.echoes.has(e.id)); t = at(e); }
  else if (!a.has('bubble')) t = lair('crystal', 'cr-boss');
  else if (!g.seen.has('veraFound')) t = g.vera && at(g.vera);
  else if (!g.ended) t = lair('lighthouse', 'lh-lens');
  if (!t) return null;
  const here = g.room ? g.room.zone : 'hub';
  if (t.zone !== here) { const p = portalOf(g, here); if (!p) return null; return { zone: here, ...portalCenter(p), gate: true }; }
  return t;
}
