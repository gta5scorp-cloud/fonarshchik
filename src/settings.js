// Player settings, kept in localStorage apart from the save (they survive a new game).
const KEY = 'fonar.settings';
export const DEFAULTS = { music: 7, sfx: 8, bright: 0, shake: true, flashes: true, left: false, big: false, stick: 2, nums: true, hints: true };
// the rows of the settings screen: label, key, kind (range: 0..max, or toggle with two labels)
export const ROWS = [
  { key: 'music', label: 'МУЗЫКА', max: 10 },
  { key: 'sfx', label: 'ЗВУКИ', max: 10 },
  { key: 'bright', label: 'ЯРКОСТЬ', max: 4 },
  { key: 'shake', label: 'ТРЯСКА ЭКРАНА', on: 'ВКЛ', off: 'ВЫКЛ' },
  { key: 'flashes', label: 'ВСПЫШКИ', on: 'ВКЛ', off: 'ВЫКЛ' },
  { key: 'left', label: 'КНОПКИ', on: 'СЛЕВА', off: 'СПРАВА' },
  { key: 'big', label: 'РАЗМЕР КНОПОК', on: 'КРУПНЫЕ', off: 'ОБЫЧНЫЕ' },
  { key: 'stick', label: 'ХОД ДЖОЙСТИКА', max: 4 },
  { key: 'nums', label: 'ЦИФРЫ УРОНА', on: 'ВКЛ', off: 'ВЫКЛ' },
  { key: 'hints', label: 'ПОДСКАЗКИ', on: 'ВКЛ', off: 'ВЫКЛ' },
];

export function loadSettings(storage = globalThis.localStorage) {
  const s = { ...DEFAULTS };
  try {
    const d = JSON.parse(storage.getItem(KEY) || '{}');
    for (const r of ROWS) {
      const v = d[r.key];
      if (r.max != null && Number.isInteger(v) && v >= 0 && v <= r.max) s[r.key] = v;
      if (r.max == null && typeof v === 'boolean') s[r.key] = v;
    }
  } catch { }
  return s;
}
export function saveSettings(s, storage = globalThis.localStorage) { try { storage.setItem(KEY, JSON.stringify(s)); } catch { } }

// a tap on a row: ranges step by dir (wrapping is not wanted: they stop at the ends), toggles flip
export function changeSetting(s, key, dir = 1) {
  const r = ROWS.find(x => x.key === key); if (!r) return s;
  if (r.max != null) s[key] = Math.max(0, Math.min(r.max, s[key] + dir));
  else s[key] = !s[key];
  return s;
}
