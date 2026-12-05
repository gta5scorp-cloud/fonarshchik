// Full frame renderer: background -> walls -> tiles -> decor/water/entities -> light -> glow -> emissive.
import { ChunkCache, drawTiles, Lighting } from './render.js';
import { Background } from './background.js';
import { drawDecor, drawFirefly, garlandLights, drawWater } from './sprites.js';
import { Particles, ambientSpawn } from './particles.js';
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
    this.scene = mk(); this.sc = this.scene.getContext('2d');
    this.mask = mk(); this.mc = this.mask.getContext('2d');
    this.first = true;
  }

  resize(w, h) {
    this.scene.width = this.mask.width = w; this.scene.height = this.mask.height = h;
  }

  // The sky panorama is drawn separately (drawBackground) straight onto the device canvas, so ctx
  // here is a transparent buffer holding only the world, its light and effects.
  drawBackground(ctx, camF, view, t, scale, dt, altitude, progress) {
    this.bg.resize(view.w, view.h);
    if (progress) this.bg.setProgress(progress);
    this.bg.draw(ctx, camF, t, altitude, scale, dt);
  }

  // state: { player:{x,y,hp?} | null, wind, lights:[{x,y,rgb,r,noMap?}],
  //          drawBase(ctx,cam,t) (lit by the light map), drawEmit(ctx,cam,t) (unlit, glowing) }
  render(ctx, camIn, view, t, dt, state) {
    const { world, sc, mc, ps } = this;
    const cam = { x: Math.round(camIn.x), y: Math.round(camIn.y) };
    const wind = state.wind || 0;
    if (this.scene.width !== view.w || this.scene.height !== view.h) this.resize(view.w, view.h);
    this.cache.budget(this.first ? 99 : 2); this.first = false;
    ambientSpawn(ps, world, cam, view, dt, this.rng, state.zone, state.storm);
    const prgb = state.player && state.player.rgb, hot = state.player && state.player.hot;
    if (state.player && this.rng() < dt * (hot ? 90 : 40)) ps.emit('trail', state.player.x + (this.rng() - 0.5) * 3, state.player.y + 1, 1, { c: hot ? [255, 240, 190] : prgb ? [255, 150, 200] : [255, 200, 110] });
    ps.update(dt, wind);

    const outdoors = -(cam.y + view.h * 0.5) / 8 > 2;
    sc.clearRect(0, 0, view.w, view.h);
    drawTiles(sc, this.cache, cam, view, 'wall');
    drawDecor(sc, world, cam, view, t, 'wall', wind);
    drawTiles(sc, this.cache, cam, view, 'front');
    drawDecor(sc, world, cam, view, t, 'base', wind);
    if (state.drawBase) state.drawBase(sc, cam, t);
    ps.draw(sc, cam, 'base');
    drawWater(sc, world, cam, view, t);
    mc.clearRect(0, 0, view.w, view.h); mc.drawImage(this.scene, 0, 0);
    const extra = [...garlandLights(world, cam, view, t), ...ps.lights(), ...(state.lights || [])];
    const smooth = [];
    if (state.player) {
      extra.push({ x: state.player.x, y: state.player.y, rgb: hot ? [1, 0.95, 0.75] : prgb ? [1, 0.62, 0.82] : [1, 0.86, 0.55], r: hot ? 30 : 22, noMap: true });
      smooth.push({ x: state.player.x, y: state.player.y, rgb: prgb ? [0.95, 0.55, 0.75] : [0.95, 0.8, 0.5], r: 64 });
    }
    this.lighting.update(world, cam, view.w, view.h, t, extra);
    this.lighting.apply(sc, cam, this.mask, smooth);
    ctx.drawImage(this.scene, 0, 0);
    drawDecor(ctx, world, cam, view, t, 'emit', wind);
    this.lighting.drawGlows(ctx, cam);
    ps.draw(ctx, cam, 'emit');
    if (state.drawEmit) state.drawEmit(ctx, cam, t);
    if (state.player) drawFirefly(ctx, state.player.x - cam.x, state.player.y - cam.y, t, prgb || undefined);
    if (outdoors && this.bg.fg) this.bg.drawForeground(ctx, cam);
  }
}
