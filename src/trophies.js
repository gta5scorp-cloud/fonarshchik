// Трофеи: feats of the whole journey. Kept apart from the save (they survive a new game and NG+).
import { RESIDENTS } from './story.js';
import { SHOP } from './dialogue.js';

const KEY = 'fonar.trophies';
const st = (g, k) => (g.stats && g.stats[k]) || 0;
export const TROPHIES = [
  { id: 'first', name: 'ПЕРВАЯ ТЕНЬ', desc: 'ПОГАСИ ПЕРВУЮ ТЕНЬ', test: g => st(g, 'kills') >= 1 },
  { id: 'hunter', name: 'ОХОТНИК НА ТЕНИ', desc: 'ПОГАСИ 300 ТЕНЕЙ', test: g => st(g, 'kills') >= 300 },
  { id: 'combo', name: 'ОГНЕННАЯ ПЛЯСКА', desc: 'КОМБО ИЗ 25 УДАРОВ', test: g => st(g, 'maxCombo') >= 25 },
  { id: 'combo2', name: 'НЕУГАСИМЫЙ', desc: 'КОМБО ИЗ 60 УДАРОВ', test: g => st(g, 'maxCombo') >= 60 },
  { id: 'nova', name: 'СВЕРХНОВАЯ', desc: 'ВЗОРВИ СВЕРХНОВУЮ', test: g => st(g, 'novas') >= 1 },
  { id: 'stun', name: 'ОГЛУШИТЕЛЬНО', desc: 'ОГЛУШИ БОССА', test: g => st(g, 'stuns') >= 1 },
  { id: 'dodge', name: 'ТАНЕЦ С ТЕНЯМИ', desc: '25 УКЛОНОВ РЫВКОМ', test: g => st(g, 'dodges') >= 25 },
  { id: 'reflect', name: 'ОТВЕТНЫЙ СВЕТ', desc: 'ОТРАЗИ 30 СНАРЯДОВ', test: g => st(g, 'reflects') >= 30 },
  { id: 'elite', name: 'УКРОТИТЕЛЬ ЯРОСТИ', desc: 'ПОГАСИ 10 ЯРОСТНЫХ', test: g => st(g, 'elites') >= 10 },
  { id: 'wisp', name: 'ЛОВЕЦ ОГОНЬКОВ', desc: 'ПОЙМАЙ ОГОНЁК-БЕГЛЕЦ', test: g => st(g, 'wisps') >= 1 },
  { id: 'wisp5', name: 'ДРУГ ОГОНЬКОВ', desc: 'ПОЙМАЙ 5 ОГОНЬКОВ', test: g => st(g, 'wisps') >= 5 },
  { id: 'urns', name: 'ГРОЗА ГОРШКОВ', desc: 'РАЗБЕЙ 40 ГОРШКОВ', test: g => st(g, 'urns') >= 40 },
  { id: 'flawless', name: 'БЕЗ ЦАРАПИНЫ', desc: 'ОДОЛЕЙ БОССА БЕЗ РАН', test: g => st(g, 'flawless') >= 1 },
  { id: 'rich', name: 'ИСКРОСБОРЕЦ', desc: 'НАКОПИ 500 ИСКР', test: g => g.player.sparks >= 500 },
  { id: 'shop', name: 'ЛУЧШИЙ ПОКУПАТЕЛЬ', desc: 'КУПИ ВСЁ В ЛАВКЕ', test: g => SHOP.filter(s => !s.use).every(s => g.bought.has(s.id)) },
  { id: 'people', name: 'ВСЕ ДОМА', desc: 'РАЗБУДИ ВСЕХ ЖИТЕЛЕЙ', test: g => g.woke.size >= RESIDENTS.length },
  { id: 'lights', name: 'ГОРОД В ОГНЯХ', desc: 'ЗАЖГИ ВСЕ ФОНАРИ', test: g => g.world.lanterns.every(l => l.lit || l.locked) },
  { id: 'end', name: 'МАЯК ГОРИТ', desc: 'ЗАЖГИ МАЯК СНОВА', test: g => g.ended },
  { id: 'brave', name: 'ПОЧТИ БЕССМЕРТНЫЙ', desc: 'ФИНАЛ, ПОГАСНУВ 5 РАЗ', test: g => g.ended && st(g, 'deaths') <= 5 },
  { id: 'ng', name: 'СНОВА В ПУТЬ', desc: 'НАЧНИ НОВУЮ ИГРУ+', test: g => g.ng >= 1 },
  { id: 'ng-end', name: 'ВЕЧНОЕ ПЛАМЯ', desc: 'ПРОЙДИ НОВУЮ ИГРУ+', test: g => g.ng >= 1 && g.ended },
];

export class Trophies {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage; this.got = new Set();
    try { for (const id of JSON.parse(storage.getItem(KEY) || '[]')) if (TROPHIES.some(t => t.id === id)) this.got.add(id); } catch { }
  }
  // the trophies the game state has just earned (each only once)
  check(g) {
    const fresh = [];
    for (const T of TROPHIES) if (!this.got.has(T.id)) { let ok = false; try { ok = T.test(g); } catch { } if (ok) { this.got.add(T.id); fresh.push(T); } }
    if (fresh.length) try { this.storage.setItem(KEY, JSON.stringify([...this.got])); } catch { }
    return fresh;
  }
}
