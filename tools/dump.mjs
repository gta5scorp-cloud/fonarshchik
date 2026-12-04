// ASCII map of the whole world, one char per 2x2 tiles: node tools/dump.mjs [seed] [out.txt]
import fs from 'node:fs';
import { World, TILE, isSolid } from '../src/world.js';
const [seed = '1', out] = process.argv.slice(2);
const w = new World(+seed);
const lines = [];
for (let y = w.yMin + w.H - 1; y >= w.yMin; y -= 2) {
  let s = String(y).padStart(5) + ' ';
  for (let x = 0; x < w.W; x += 2) {
    const at = (o) => o.x >> 1 === x >> 1 && o.y >> 1 === y >> 1;
    let c;
    const ts = [w.get(x, y), w.get(x + 1, y), w.get(x, y - 1), w.get(x + 1, y - 1)];
    if (w.lanterns.some(l => at(l) && l.great)) c = 'G';
    else if (w.items.some(at)) c = '*';
    else if (w.npcs.some(at)) c = 'N';
    else if (w.spawns.some(s => at(s) && s.kind === 'boss')) c = 'B';
    else if (w.spawns.some(at)) c = 'e';
    else if (w.lanterns.some(at)) c = 'l';
    else if (ts.includes(TILE.PLANK)) c = '=';
    else if (ts.includes(TILE.WATER)) c = '~';
    else { const n = ts.filter(isSolid).length; c = n === 0 ? ' ' : n < 3 ? '+' : '#'; }
    s += c;
  }
  lines.push(s);
}
if (out) fs.writeFileSync(out, lines.join('\n')); else console.log(lines.join('\n'));
