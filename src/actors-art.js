// Pixel art for the old lamplighter, flame shards, the spark bundle and the HUD flame pips.
import { art } from './sprites.js';

// The old lamplighter: tall hat, grey beard, long teal coat, a pole with a tiny lamp. 12x18
const LAMPLIGHTER = [
  ['..........L.', '...kkkk..lFl', '..kHHHHk..i.', '..kHhhHk..i.', '.kkkkkkkk.i.', '...sesse..i.', '...sssss..i.', '...bbbbb..i.', '..kbbbbbk.i.', '.kCCbbbCCki.', '.kCcCbCcCHh.', '.kCcCCCcCk..', '.kCcCCCcCk..', '.kCcCCCcCk..', '..kCCCCCk...', '..kCc.cCk...', '..kdd.ddk...', '..kkk.kkk...'],
  ['..........L.', '...kkkk..lFl', '..kHHHHk..i.', '..kHhhHk..i.', '.kkkkkkkk.i.', '...sesse..i.', '...sssss..i.', '...bbbbb..i.', '..kbbbbbk.i.', '.kCCbbbCCki.', '.kCcCbCcCHh.', '.kCcCCCcCk..', '.kCcCCCcCk..', '.kCcCCCcCk..', '..kCCCCCk...', '..kCc.cCk...', '..kdd.ddk...', '..kkk.kkk...'].map((r, y) => y === 5 ? '...ssssss.i.' : r),
];
const LKEY = {
  k: [26, 16, 40], H: [74, 46, 98], h: [190, 120, 60], s: [236, 186, 150], e: [40, 24, 40], b: [222, 222, 236],
  C: [40, 120, 130], c: [24, 82, 96], d: [70, 44, 40], i: [120, 90, 70],
};
export function drawLamplighter(ctx, n, cam, t, base) {
  const x = Math.round(n.x * 8 + 4 - cam.x) - 6, y = Math.round(-(n.y + 1) * 8 + 8 - cam.y) - 18;
  const blink = (t % 4) < 0.15 ? 1 : 0;
  if (base) { ctx.drawImage(art('lamp' + blink, LAMPLIGHTER[blink], LKEY), x, y); return; }
  const f = 0.75 + Math.sin(t * 9) * 0.1;
  ctx.drawImage(art('lampf' + Math.round(f * 10), ['..L..', '.lFl.'], { L: [[255, 230, 160], 0.7], l: [255, 170, 60], F: [255, 250, 220] }), x + 8, y);
}

// A flame shard: a spinning crystal tear of fire. 7x9
const SHARD = ['...w...', '..wYw..', '.wYOYw.', '.YOROY.', 'wYORrOY', '.YORrY.', '.YORY..', '..YY...', '...Y...'];
const SKEY = { w: [255, 250, 230], Y: [255, 214, 90], O: [255, 140, 40], R: [230, 60, 70], r: [150, 30, 80] };
// An ember of power: a glowing coal with a pulsing core and a lick of flame. 7x7
const EMBER = ['...f...', '..fFf..', '.kOYOk.', 'kOYWYOk', 'kROYORk', '.kRORk.', '..kkk..'];
const EKEY = (p) => ({ k: [50, 16, 24], R: [150, 30, 40], O: [240, 90 + p * 30, 30], Y: [255, 190 + p * 20, 80], W: [255, 250, 220], f: [255, 120, 60], F: [255, 220, 120] });
export function drawItem(ctx, it, cam, t) {
  const bob = Math.round(Math.sin(t * 3 + it.x) * 2);
  const x = Math.round(it.x * 8 + 4 - cam.x), y = Math.round(-(it.y + 1) * 8 + 4 - cam.y) + bob;
  if (it.kind === 'ember') {
    const p = Math.floor((Math.sin(t * 5 + it.x) + 1) * 1.5);
    ctx.drawImage(art('ember' + p, EMBER, EKEY(p)), x - 3, y - 4);
    if ((t * 3 + it.x) % 1 < 0.3) { ctx.fillStyle = 'rgb(255,200,120)'; ctx.fillRect(x + ((t * 7) % 3 | 0) - 1, y - 6 - ((t * 9) % 3 | 0), 1, 1); }
    return;
  }
  const flip = Math.floor(t * 4) % 4 === 2;
  const rows = flip ? SHARD.map(r => [...r].reverse().join('')) : SHARD;
  ctx.drawImage(art('shard' + flip, rows, SKEY), x - 3, y - 5);
  if ((t * 2 + it.x) % 1.6 < 0.2) { ctx.fillStyle = 'rgb(255,255,230)'; ctx.fillRect(x + 3, y - 6, 1, 1); ctx.fillRect(x - 4, y + 1, 1, 1); }
}
export const itemLight = (it) => ({ x: it.x * 8 + 4, y: -(it.y + 1) * 8 + 4, rgb: it.kind === 'ember' ? [1, 0.35, 0.15] : [0.9, 0.45, 0.25], r: 18 });

// The spark bundle dropped on death: a swirl of orbiting sparks.
export function drawBundle(ctx, b, cam, t) {
  const x = b.x - cam.x, y = b.y - cam.y;
  for (let i = 0; i < 7; i++) {
    const a = t * 2.5 + i * 0.9, r = 3 + (i % 3) * 2;
    const px = Math.round(x + Math.cos(a) * r), py = Math.round(y + Math.sin(a) * r * 0.7);
    ctx.fillStyle = i % 2 ? 'rgb(255,220,120)' : 'rgb(255,150,60)'; ctx.fillRect(px, py, 1, 1);
  }
  ctx.fillStyle = 'rgb(255,250,220)'; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
}

// HUD flame pip, full or empty. 7x9
const PIP = ['...y...', '..yY...', '..yYy..', '.yYWYy.', '.yWWWy.', 'oyWWWyo', 'oyyWyyo', '.ooyoo.', '..ooo..'];
export function pipSprite(full, flick) {
  const key = full
    ? { y: [255, 200, 80], Y: [255, 240, 170], W: [255, 255, 235], o: [230, 90, 40] }
    : { y: [70, 40, 70], Y: [90, 50, 80], W: [60, 36, 64], o: [44, 24, 50] };
  const rows = full && flick ? PIP.map((r, i) => i === 0 ? '....y..' : i === 1 ? '...Yy..' : r) : PIP;
  return art('pip' + full + flick, rows, key);
}
