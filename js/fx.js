// pixelfx (MIT, patch-gg) sarmalayıcı: efekt yöneticisi + tek kare compositing
import { createFrame, clearFrame, createFx, composite } from './vendor/pixelfx/core/index.js';
import * as swordSlash from './vendor/pixelfx/fx/melee/sword-slash.js';
import * as spinSlash from './vendor/pixelfx/fx/melee/spin-slash.js';
import * as hitSpark from './vendor/pixelfx/fx/impacts/hit-spark.js';
import * as hitFlash from './vendor/pixelfx/fx/impacts/hit-flash.js';
import * as critHit from './vendor/pixelfx/fx/impacts/crit-hit.js';
import * as fireball from './vendor/pixelfx/fx/fire/fireball.js';
import * as plasmaExplosion from './vendor/pixelfx/fx/explosions/plasma-explosion.js';
import * as lightningStrike from './vendor/pixelfx/fx/lightning/lightning-strike.js';
import * as heal from './vendor/pixelfx/fx/holy/heal.js';
import * as healAoe from './vendor/pixelfx/fx/holy/heal-aoe.js';
import * as poof from './vendor/pixelfx/fx/spawn/poof.js';
import * as shatterDeath from './vendor/pixelfx/fx/spawn/shatter-death.js';
import * as soulRise from './vendor/pixelfx/fx/spawn/soul-rise.js';
import * as collect from './vendor/pixelfx/fx/pickups/collect-burst.js';
import * as arrow from './vendor/pixelfx/fx/projectiles/arrow.js';
import * as burning from './vendor/pixelfx/fx/status/burning.js';
import * as frozen from './vendor/pixelfx/fx/status/frozen.js';
import * as haste from './vendor/pixelfx/fx/status/haste.js';
import * as confetti from './vendor/pixelfx/fx/ui/confetti.js';
import * as blink from './vendor/pixelfx/fx/arcane/blink-in.js';
import * as holyPillar from './vendor/pixelfx/fx/holy/holy-pillar.js';
import * as starFall from './vendor/pixelfx/fx/arcane/star-fall.js';
import * as thunderclap from './vendor/pixelfx/fx/lightning/thunderclap.js';
import * as divineShield from './vendor/pixelfx/fx/holy/divine-shield.js';
import * as dissolveBurn from './vendor/pixelfx/fx/spawn/dissolve-burn.js';
import * as iceShatter from './vendor/pixelfx/fx/ice/ice-shatter.js';
import * as disintegrate from './vendor/pixelfx/fx/spawn/disintegrate.js';
import * as zapHit from './vendor/pixelfx/fx/lightning/zap-hit.js';
import * as bluntHit from './vendor/pixelfx/fx/impacts/blunt-hit.js';
import * as groundSlam from './vendor/pixelfx/fx/impacts/ground-slam.js';
// combat combos
import * as spellCharge from './vendor/pixelfx/fx/arcane/spell-charge.js';
import * as fireRing from './vendor/pixelfx/fx/fire/fire-ring.js';
import * as flamePillar from './vendor/pixelfx/fx/fire/flame-pillar.js';
import * as fireBreath from './vendor/pixelfx/fx/fire/fire-breath.js';
import * as electrified from './vendor/pixelfx/fx/lightning/electrified.js';
import * as sparkArc from './vendor/pixelfx/fx/lightning/spark-arc.js';
import * as acidSplash from './vendor/pixelfx/fx/nature/acid-splash.js';
import * as poisonCloud from './vendor/pixelfx/fx/nature/poison-cloud.js';
import * as frostNova from './vendor/pixelfx/fx/ice/frost-nova.js';
import * as iceSpikes from './vendor/pixelfx/fx/ice/ice-spikes.js';
import * as blessing from './vendor/pixelfx/fx/holy/blessing.js';
import * as healingBloom from './vendor/pixelfx/fx/nature/healing-bloom.js';
import * as shadowFlames from './vendor/pixelfx/fx/shadow/shadow-flames.js';
import * as shieldBlock from './vendor/pixelfx/fx/impacts/shield-block.js';
import * as impactFrame from './vendor/pixelfx/fx/impacts/impact-frame.js';
import * as cartoonPow from './vendor/pixelfx/fx/explosions/cartoon-pow.js';
import * as soulDrain from './vendor/pixelfx/fx/shadow/soul-drain.js';
import * as quake from './vendor/pixelfx/fx/nature/quake.js';
import * as darkExplosion from './vendor/pixelfx/fx/shadow/dark-explosion.js';
import * as heavyLanding from './vendor/pixelfx/fx/impacts/heavy-landing.js';
import * as smite from './vendor/pixelfx/fx/holy/smite.js';
// hava
import * as rain from './vendor/pixelfx/fx/weather/rain.js';
import * as storm from './vendor/pixelfx/fx/weather/storm.js';
import * as snow from './vendor/pixelfx/fx/weather/snow.js';
import * as blizzard from './vendor/pixelfx/fx/weather/blizzard.js';
import * as fog from './vendor/pixelfx/fx/weather/fog.js';
import * as clouds from './vendor/pixelfx/fx/weather/clouds.js';
import * as fireflies from './vendor/pixelfx/fx/weather/fireflies.js';
import * as godRays from './vendor/pixelfx/fx/weather/god-rays.js';
import * as aurora from './vendor/pixelfx/fx/weather/aurora.js';
import * as shootingStars from './vendor/pixelfx/fx/weather/shooting-stars.js';
import * as leaves from './vendor/pixelfx/fx/weather/falling-leaves.js';
import * as blossoms from './vendor/pixelfx/fx/weather/cherry-blossoms.js';

export const FX = {
  swordSlash, spinSlash, hitSpark, hitFlash, critHit, fireball, plasmaExplosion, lightningStrike, heal, healAoe, poof, shatterDeath,
  soulRise, dissolveBurn, iceShatter, disintegrate, zapHit, bluntHit, groundSlam, collect, arrow, burning, frozen, haste, confetti, blink, holyPillar, starFall, thunderclap, divineShield,
  spellCharge, fireRing, flamePillar, fireBreath, electrified, sparkArc, acidSplash, poisonCloud, frostNova, iceSpikes, blessing, healingBloom, shadowFlames, shieldBlock, impactFrame, cartoonPow, soulDrain, quake, darkExplosion, heavyLanding, smite,
};

export const AMB = { rain, storm, snow, blizzard, fog, clouds, fireflies, godRays, aurora, shootingStars, leaves, blossoms };

const W = 540, H = 180;

export class FxManager {
  constructor() {
    this.frame = createFrame(W, H);
    this.img = new ImageData(W, H);
    this.canvas = document.createElement('canvas');
    this.canvas.width = W; this.canvas.height = H;
    this.ctx = this.canvas.getContext('2d');
    this.list = [];
    this.ambient = [];
    this.acc = 0;
    this.seed = 1;
  }
  spawn(mod, o = {}) {
    if (this.list.length > 24) {
      const old = this.list.shift();
      old?.stop?.();
    }
    const { scale, skip = 0, ...rest } = o, seed = (this.seed = (this.seed * 16807 + 11) % 2147483647);
    // An effect with a scale fits a character of that size: it is drawn on a sheet of its own and enlarged
    // around its anchor, the point on the floor between the character's feet.
    const own = scale ? this.sheet(mod.meta, o) : null;
    const fx = createFx(mod, { seed, ...rest, ...(own && { x: own.ax, y: own.ay }) });
    if (skip) fx.update(skip); // straight to the moment that matters
    fx._own = own;
    fx._age = 0;
    fx._maxAge = o.maxAge ?? (mod?.meta?.loop ? 1.0 : Math.min(2.4, (mod?.meta?.duration || 1.2) + 0.25));
    this.list.push(fx);
    return fx;
  }
  sheet(meta, o) {
    const [w, h] = meta.size, canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    return { frame: createFrame(w, h), img: new ImageData(w, h), canvas, ctx: canvas.getContext('2d'), ax: o.flip ? w - meta.origin[0] : meta.origin[0], ay: meta.origin[1], x: o.x, y: o.y, scale: o.scale };
  }
  clearAll() {
    for (const f of this.list) f?.stop?.();
    this.list = [];
  }
  /** Hava efektleri: [{mod, opts}] */
  setAmbient(items) {
    for (const a of this.ambient) a.stop();
    this.fading = (this.fading || []).concat(this.ambient);
    this.ambient = items.map((it) => createFx(it.mod, { x: 160, y: it.y ?? 170, seed: 3, ...(it.opts || {}) }));
  }
  update(dt) {
    for (const f of this.ambient) f.update(dt);
    if (this.fading) { for (const f of this.fading) f.update(dt); this.fading = this.fading.filter((f) => !f.done()); }
    for (const f of this.list) {
      f._age = (f._age || 0) + dt;
      if (f._age >= f._maxAge - 0.25) f.stop?.();
      f.update(dt);
    }
    this.list = this.list.filter((f) => !f.done() && (f._age || 0) < (f._maxAge || 2.0));
  }
  /** fxHz hızında render eder; canvas döner */
  render(dt) {
    this.acc += dt;
    if (this.acc < 1 / 30) return this.canvas;
    this.acc = 0;
    clearFrame(this.frame);
    for (const f of this.fading || []) f.draw(this.frame);
    for (const f of this.ambient) f.draw(this.frame);
    for (const f of this.list) {
      if (!f._own) { f.draw(this.frame); continue; }
      const q = f._own;
      clearFrame(q.frame);
      f.draw(q.frame);
      composite(q.frame, q.img.data, null);
      q.ctx.putImageData(q.img, 0, 0);
    }
    composite(this.frame, this.img.data, null);
    this.ctx.putImageData(this.img, 0, 0);
    return this.canvas;
  }
  /** The effects that fit a character, in the coordinates of the stage `g` is set up for. */
  drawFitted(g) {
    for (const { _own: q } of this.list) if (q) g.drawImage(q.canvas, q.x - q.ax * q.scale, q.y - q.ay * q.scale, q.canvas.width * q.scale, q.canvas.height * q.scale);
  }
}
