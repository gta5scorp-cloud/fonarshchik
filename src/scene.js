// Full frame renderer shared by the title screen and the game.
import { ChunkCache, drawTiles, Lighting } from './render.js';
import { Background } from './background.js';
import { drawDecor, drawFirefly, garlandLights } from './sprites.js';
import { Particles, ambientSpawn } from './particles.js';
import { Darkness } from './darkness.js';
import { makeRng } from './rng.js';

const mk = () => document.createElement('canvas');

export class SceneRenderer {
  constructor(world) {
    this.world = world;
    this.cache = new ChunkCache(world);
    this.lighting = new Lighting();
    this.bg = new Background(world.seed);
    this.ps = new Particles(makeRng(world.seed + 5));
    this.rng = makeRng(world.seed + 6);
    this.dark = new Darkness();
    this.scene = mk(); this.sc = this.scene.getContext('2d');
    this.mask = mk(); this.mc = this.mask.getContext('2d');
  }

  resize(w, h) {
    this.scene.width = this.mask.width = w; this.scene.height = this.mask.height = h;
    this.bg.resize(w, h);
  }

  // state: { player:{x,y} | null (world px), darkY: world px of darkness surface | null, wind: -1..1 }
  render(ctx, camIn, view, t, dt, state) {
    const { world, sc, mc, ps } = this;
    // one integer camera for every layer, so nothing drifts a pixel against anything else
    const cam = { x: Math.round(camIn.x), y: Math.round(camIn.y) };

    const wind = state.wind || 0;
    if (this.scene.width !== view.w || this.scene.height !== view.h) this.resize(view.w, view.h);
    ambientSpawn(ps, world, cam, view, dt, this.rng);
    if (state.player) {
      if (this.rng() < dt * 40) ps.emit('trail', state.player.x + (this.rng() - 0.5) * 3, state.player.y + 1, 1, { c: [255, 200, 110] });
    }
    const darkScreen = state.darkY == null ? null : state.darkY - cam.y;
    if (darkScreen != null) this.dark.spawnSparks(ps, cam, darkScreen, t, dt, this.rng, view.w);
    ps.update(dt, wind);

    this.bg.draw(ctx, cam, t);
    sc.clearRect(0, 0, view.w, view.h);
    drawTiles(sc, this.cache, cam, view.h, 'wall');
    drawTiles(sc, this.cache, cam, view.h, 'front');
    drawDecor(sc, world, cam, view, t, 'base', wind);
    ps.draw(sc, cam, 'base');
    mc.clearRect(0, 0, view.w, view.h); mc.drawImage(this.scene, 0, 0);
    const extra = [...garlandLights(world, cam, view, t), ...ps.lights()];
    const smooth = [];
    if (state.player) {
      const e = state.energy == null ? 1 : 0.35 + 0.65 * state.energy;
      extra.push({ x: state.player.x, y: state.player.y, rgb: [1 * e, 0.86 * e, 0.55 * e], r: Math.round(16 + 10 * e), noMap: true });
      smooth.push({ x: state.player.x, y: state.player.y, rgb: [0.95 * e, 0.8 * e, 0.5 * e], r: 30 + 26 * e });
    }
    this.lighting.update(world, cam, view.w, view.h, t, extra);
    this.lighting.apply(sc, cam, this.mask, smooth);
    ctx.drawImage(this.scene, 0, 0);
    drawDecor(ctx, world, cam, view, t, 'emit', wind);
    this.lighting.drawGlows(ctx, cam);
    ps.draw(ctx, cam, 'emit');
    if (state.player) drawFirefly(ctx, state.player.x - cam.x, state.player.y - cam.y, t);
    this.bg.drawForeground(ctx, cam);
    if (darkScreen != null) this.dark.draw(ctx, darkScreen, t, view);
  }
}
