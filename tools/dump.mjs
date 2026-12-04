import { World, WORLD_W, isSolid } from '../src/world.js';
const [seed = 1, y0 = -3, y1 = 100] = process.argv.slice(2).map(Number);
const w = new World(seed); w.ensure(y1);
const ch = ['.', '#', '%', 'B', '=', '^', '^', '^', 'o'];
for (let y = y1; y >= y0; y--) {
  let s = String(y).padStart(4) + ' ';
  for (let x = 0; x < WORLD_W; x++) {
    const l = w.lanterns.find(l => l.x === x && l.y === y);
    s += l ? 'L' : ch[w.get(x, y)];
  }
  console.log(s);
}
