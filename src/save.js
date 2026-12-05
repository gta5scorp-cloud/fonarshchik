// Save format and validation. Stored as JSON in localStorage under KEY.
export const KEY = 'fonar.save.v1';
const FIELDS = { sparks: 'number', hp: 'number', maxHp: 'number', shards: 'number', items: 'array', abilities: 'array', lit: 'array',
  visited: 'array', lastGreat: 'string', boss: 'boolean', bought: 'array', met: 'boolean', broken: 'array', knownMap: 'boolean' };

export function parseSave(str) {
  if (typeof str !== 'string') return null;
  let d; try { d = JSON.parse(str); } catch { return null; }
  if (!d || typeof d !== 'object' || d.v !== 1) return null;
  for (const [k, t] of Object.entries(FIELDS)) {
    const ok = t === 'array' ? Array.isArray(d[k]) : typeof d[k] === t;
    if (!ok) return null;
  }
  // added with the rooftops: optional, older saves load without them
  for (const k of ['raven', 'keeper', 'serpent', 'shade', 'ended']) if (d[k] != null && typeof d[k] !== 'boolean') return null;
  for (const k of ['burnt', 'seen', 'woke', 'memories', 'echoes']) if (d[k] != null && !Array.isArray(d[k])) return null;
  if (d.stats != null && (typeof d.stats !== 'object' || typeof d.stats.deaths !== 'number' || typeof d.stats.time !== 'number')) return null;
  if (d.bundle != null && !(typeof d.bundle.x === 'number' && typeof d.bundle.y === 'number' && typeof d.bundle.amount === 'number')) return null;
  return d;
}

export const localStore = {
  load() { try { return localStorage.getItem(KEY); } catch { return null; } },
  save(s) { try { localStorage.setItem(KEY, s); } catch { } },
  clear() { try { localStorage.removeItem(KEY); } catch { } },
};
