// Sound of the game: one mixer, a score that follows the region and the fight, ambience, and effects.
// Everything is synthesised at run time (see sound/), so there is nothing to download or license.
import { makeKit, renderBank, env, filter, osc, hiss, midi, VOICE, DRUM } from './sound/instruments.js';
import { Score } from './sound/music.js';

const SAVE = 'zindanpoly.sound';
const MUSIC = 0.46, SFX = 0.9, AMBIENT = 0.5;
const BODY = 2.4; // level of the raw impact layers against the played instruments

// steady bed of each region: [noise colour, centre Hz, width, level, swell seconds]
const BED = {
  lobby: ['bandpass', 420, 0.6, 0.05, 9], town: ['bandpass', 700, 0.5, 0.022, 8], swamp: ['bandpass', 260, 0.8, 0.045, 11], highland: ['bandpass', 620, 0.5, 0.04, 7],
  grave: ['bandpass', 340, 1.6, 0.06, 10], autumn: ['bandpass', 900, 0.5, 0.035, 6], cherry: ['bandpass', 800, 0.5, 0.025, 8], ice: ['bandpass', 1150, 2.2, 0.045, 5],
  volcano: ['lowpass', 150, 0.7, 0.2, 6], astral: ['bandpass', 1600, 3, 0.018, 12], boss: ['lowpass', 120, 0.7, 0.26, 4]
};

class GameAudio {
  constructor() {
    this.ctx = null;
    this.on = { music: true, sfx: true };
    try { Object.assign(this.on, JSON.parse(localStorage.getItem(SAVE)) || {}); } catch { /* private browser */ }
    this.region = 'lobby';
    this.fight = false;
    this.last = {};
    // browsers allow sound only after the player touches the page
    const wake = () => { this.init(); if (this.ctx?.state === 'running') for (const t of ['pointerdown', 'keydown']) removeEventListener(t, wake, true); };
    for (const t of ['pointerdown', 'keydown']) addEventListener(t, wake, true);
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend();
      else this.ctx.resume();
    });
  }
  get muted() { return !this.on.sfx; }
  get bgmPlaying() { return this.on.music; }
  save() { try { localStorage.setItem(SAVE, JSON.stringify(this.on)); } catch { /* private browser */ } }

  init() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.build(new Ctx({ latencyHint: 'interactive' }));
      renderBank(this.kit).catch(() => {}); // live voices keep playing without it
      this.timer = setInterval(() => this.tick(), 50);
    }
    if (this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume();
  }

  // Mixer graph. Also used with an OfflineAudioContext to measure levels.
  build(ctx) {
    this.ctx = ctx;
    this.kit = makeKit(ctx);
    const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.knee.value = 10;
    limiter.ratio.value = 6;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.22;
    limiter.connect(ctx.destination);
    this.master = gain(0.85, limiter);
    // a stone hall
    const sr = ctx.sampleRate, n = Math.floor(sr * 1.7), ir = ctx.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const y = ir.getChannelData(ch);
      let low = 0;
      for (let i = 0; i < n; i++) {
        const k = i / n;
        low += (Math.random() * 2 - 1 - low) * (0.75 - 0.6 * k);
        y[i] = low * (1 - k) ** 3.2 * (i < sr * 0.012 ? i / (sr * 0.012) : 1);
      }
    }
    const hall = ctx.createConvolver();
    hall.buffer = ir;
    hall.connect(gain(0.5, this.master));
    const bus = (level, send) => {
      const b = gain(level, this.master), dry = gain(1, b), wet = gain(1, b), s = gain(send, hall);
      b.disconnect();
      b.connect(this.master);
      wet.connect(s);
      // the reverb of a silenced bus must be silent too
      return { b, dry, wet, s, send, level };
    };
    this.music = bus(this.on.music ? MUSIC : 0, this.on.music ? 0.2 : 0);
    this.fx = bus(this.on.sfx ? SFX : 0, this.on.sfx ? 0.22 : 0);
    this.air = gain(this.on.sfx ? AMBIENT : 0, this.master);
    this.score = new Score(this.kit, this.music.dry, this.music.wet);
    if (this.on.music) this.score.start();
    this.setBed(this.region, 0.1);
  }

  fade(param, v, s = 0.5) {
    const t = this.ctx.currentTime;
    param.cancelScheduledValues(t);
    param.setValueAtTime(param.value, t);
    param.linearRampToValueAtTime(v, t + s);
  }

  toggleBGM() {
    this.on.music = !this.on.music;
    this.save();
    this.init();
    if (this.ctx) {
      this.fade(this.music.b.gain, this.on.music ? MUSIC : 0);
      this.fade(this.music.s.gain, this.on.music ? 0.2 : 0);
      if (this.on.music) this.score.start();
      else setTimeout(() => { if (!this.on.music) this.score.stop(); }, 600);
    }
    return this.on.music;
  }
  toggleMute() {
    this.on.sfx = !this.on.sfx;
    this.save();
    this.init();
    if (this.ctx) {
      this.fade(this.fx.b.gain, this.on.sfx ? SFX : 0, 0.1);
      this.fade(this.fx.s.gain, this.on.sfx ? 0.22 : 0, 0.1);
      this.fade(this.air.gain, this.on.sfx ? AMBIENT : 0, 0.4);
    }
    return !this.on.sfx;
  }

  // Where the player's hero is, and whether a fight is on screen
  setScene(region, fight = false) {
    if (this.region === region && this.fight === fight) return;
    const moved = this.region !== region;
    this.region = region;
    this.fight = fight;
    if (!this.ctx) return;
    this.score.scene(region, fight);
    if (moved) this.setBed(region, 2.5);
  }

  setBed(region, seconds) {
    const { ctx, kit } = this, [type, freq, q, level, swell] = BED[region] || BED.town, t = ctx.currentTime;
    if (this.bed) {
      this.fade(this.bed.g.gain, 0.0001, seconds);
      for (const n of this.bed.nodes) n.stop(t + seconds + 0.1);
    }
    const s = ctx.createBufferSource(), f = filter(ctx, type, freq, q), g = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain(), tone = ctx.createGain();
    s.buffer = kit.noise;
    s.loop = true;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + seconds);
    lfo.frequency.value = 1 / swell;
    depth.gain.value = level * 0.55;
    tone.gain.value = freq * 0.3;
    lfo.connect(depth).connect(g.gain);
    lfo.connect(tone).connect(f.frequency);
    s.connect(f).connect(g).connect(this.air);
    s.start(t);
    lfo.start(t);
    this.bed = { g, nodes: [s, lfo] };
    this.creature = t + 1.5;
  }

  tick() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    this.score.scene(this.region, this.fight);
    const now = this.ctx.currentTime;
    this.score.run(now + 0.22);
    if (this.on.sfx && now > this.creature && !this.fight) {
      this.creature = now + 1.4 + Math.random() * 4.2;
      this.critter(this.region, now + 0.05);
    }
  }

  // small living sounds of a region
  critter(region, t) {
    const { ctx, kit, air } = this, r = Math.random;
    const chirp = (f0, f1, len, v, type = 'sine', at = t) => {
      const o = osc(ctx, type, f0, at, at + len + 0.02), g = env(ctx, at, len * 0.25, v, 0, len * 0.75);
      o.frequency.exponentialRampToValueAtTime(f1, at + len);
      o.connect(g).connect(air);
    };
    if (region === 'town' || region === 'highland' || region === 'cherry') {
      const f = 2300 + r() * 1500, n = 2 + Math.floor(r() * 4);
      for (let i = 0; i < n; i++) chirp(f * (1 + r() * 0.12), f * (1.25 + r() * 0.3), 0.07 + r() * 0.05, 0.03, 'sine', t + i * 0.12);
    } else if (region === 'swamp') {
      const f = 150 + r() * 70;
      for (let i = 0; i < 2 + (r() * 2 | 0); i++) chirp(f, f * 1.5, 0.11, 0.09, 'sawtooth', t + i * 0.19);
    } else if (region === 'grave' || region === 'astral') {
      if (r() < 0.5) { chirp(420, 360, 0.32, 0.07); chirp(400, 330, 0.5, 0.07, 'sine', t + 0.48); } else VOICE.bell(kit, air, t, midi(84 + (r() * 5 | 0) * 2), 1, 0.25);
    } else if (region === 'autumn') {
      const g = env(ctx, t, 0.3, 0.035, 0.1, 0.6);
      hiss(kit, t, t + 1.1).connect(filter(ctx, 'highpass', 3500)).connect(g).connect(air);
    } else if (region === 'ice') VOICE.bell(kit, air, t, midi(91 + (r() * 6 | 0) * 2), 1, 0.16);
    else if (region === 'volcano' || region === 'boss') {
      for (let i = 0; i < 4; i++) {
        const at = t + r() * 0.8, g = env(ctx, at, 0.002, 0.05 + r() * 0.08, 0, 0.03 + r() * 0.05);
        hiss(kit, at, at + 0.12).connect(filter(ctx, 'bandpass', 700 + r() * 1800, 2)).connect(g).connect(air);
      }
    }
  }

  // ---------- effects ----------
  // Returns the start time, or null when silent or repeated too quickly.
  cue(name, gap = 0.04) {
    if (!this.on.sfx) return null;
    this.init();
    if (!this.ctx || this.ctx.state === 'suspended' && !this.last.any) { this.last.any = 1; }
    if (!this.ctx) return null;
    const t = this.ctx.currentTime + 0.005;
    if (t - (this.last[name] ?? -9) < gap) return null;
    this.last[name] = t;
    return t;
  }
  // filtered noise with a moving centre
  sweep(t, { from, to, len, v, q = 1, type = 'bandpass', attack = 0.01, wet = true }) {
    const f = filter(this.ctx, type, from, q);
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + len);
    hiss(this.kit, t, t + len + 0.05).connect(f).connect(env(this.ctx, t, attack, v * BODY, 0, len - attack)).connect(wet ? this.fx.wet : this.fx.dry);
  }
  ping(t, f, len, v, type = 'sine', bend = f) {
    const o = osc(this.ctx, type, f, t, t + len + 0.03);
    if (bend !== f) o.frequency.exponentialRampToValueAtTime(bend, t + len);
    o.connect(env(this.ctx, t, 0.003, v * BODY, 0, len)).connect(this.fx.wet);
  }
  chord(t, voice, notes, gap, dur, v) {
    notes.forEach((n, i) => VOICE[voice](this.kit, this.fx.wet, t + i * gap, midi(n), dur, v));
  }

  // interface tick
  playStep() {
    const t = this.cue('tick', 0.03);
    if (t === null) return;
    this.ping(t, 1250, 0.04, 0.15, 'triangle', 820);
    this.sweep(t, { from: 3200, to: 1800, len: 0.03, v: 0.05, wet: false, attack: 0.001 });
  }

  footstep(zone = 'town') {
    const t = this.cue('foot', 0.05);
    if (t === null) return;
    const [f, v] = { ice: [3600, 0.12], volcano: [700, 0.16], grave: [900, 0.14], swamp: [420, 0.2], astral: [1500, 0.1] }[zone] || [620, 0.16];
    this.sweep(t, { from: f * (0.9 + Math.random() * 0.25), to: f * 0.5, len: 0.075, v, q: 0.8, attack: 0.002, wet: false });
    this.ping(t, 150, 0.06, 0.13, 'sine', 85);
    if (zone === 'astral') this.ping(t, midi(84 + (Math.random() * 4 | 0) * 2), 0.25, 0.03);
  }

  // One knock of a die on stone. strength 0..1
  dieHit(strength = 1) {
    const t = this.cue('die', 0.018);
    if (t === null) return;
    const k = 0.92 + Math.random() * 0.2;
    this.sweep(t, { from: 4200 * k, to: 1700, len: 0.028, v: 0.4 * strength, q: 1.4, attack: 0.001 });
    this.ping(t, 1480 * k, 0.045, 0.16 * strength, 'triangle', 1180 * k);
    this.ping(t, 420 * k, 0.07, 0.24 * strength, 'sine', 270);
  }
  // shaken in the hand
  playDiceRoll() {
    const t = this.cue('shake', 0.2);
    if (t === null) return;
    for (let i = 0; i < 6; i++) {
      const at = t + i * 0.043 + Math.random() * 0.012, k = 0.85 + Math.random() * 0.4;
      this.sweep(at, { from: 3600 * k, to: 2100, len: 0.02, v: 0.13, q: 2, attack: 0.001, wet: false });
      this.ping(at, 900 * k, 0.025, 0.05, 'triangle');
    }
  }
  doubles() {
    const t = this.cue('doubles', 0.4);
    if (t !== null) this.chord(t, 'bell', [76, 81, 85, 88], 0.06, 0.4, 0.75);
  }

  playCoin() {
    const t = this.cue('coin', 0.07);
    if (t === null) return;
    for (let i = 0; i < 3; i++) {
      const at = t + i * 0.055 + Math.random() * 0.015, f = 2300 + Math.random() * 900;
      for (const [r, v] of [[1, 0.075], [1.48, 0.05], [2.71, 0.026]]) this.ping(at, f * r, 0.16 - i * 0.02, v);
    }
  }
  // hammer, then the deed is yours
  playBuy() {
    const t = this.cue('buy', 0.25);
    if (t === null) return;
    for (const d of [0, 0.13]) { this.ping(t + d, 190, 0.09, 0.2, 'triangle', 110); this.sweep(t + d, { from: 2600, to: 900, len: 0.05, v: 0.22, attack: 0.001 }); }
    this.chord(t + 0.24, 'harp', [67, 71, 74, 79, 83], 0.045, 0.5, 0.8);
  }

  playSwing(magic) {
    const t = this.cue('swing', 0.05);
    if (t === null) return;
    if (magic) { this.sweep(t, { from: 700, to: 4200, len: 0.26, v: 0.15, q: 3, attack: 0.08 }); this.ping(t, 520, 0.24, 0.045, 'sine', 1500); }
    else { this.sweep(t, { from: 900, to: 3400, len: 0.16, v: 0.3, q: 1.6, attack: 0.05 }); this.ping(t + 0.03, 2900, 0.12, 0.02, 'triangle', 3300); }
  }
  // Blow landing. element: slash | crush | fire | ice | lightning | poison | holy | shadow
  hit(element = 'slash', critical = false, heavy = 1) {
    const t = this.cue('hit', 0.045);
    if (t === null) return;
    const v = Math.min(1.25, (critical ? 1.2 : 0.85) * heavy);
    this.ping(t, critical ? 170 : 140, 0.17, 0.5 * v, 'sine', 46);
    this.sweep(t, { from: 2600, to: 380, len: critical ? 0.2 : 0.12, v: 0.42 * v, q: 0.6, attack: 0.001 });
    if (element === 'fire') { this.sweep(t, { from: 900, to: 180, len: 0.55, v: 0.4, q: 0.5, type: 'lowpass', attack: 0.02 }); this.sweep(t + 0.05, { from: 2600, to: 1200, len: 0.35, v: 0.1, q: 0.8 }); }
    else if (element === 'ice') for (let i = 0; i < 6; i++) this.ping(t + i * 0.018, 2600 + Math.random() * 3400, 0.14, 0.055, 'triangle');
    else if (element === 'lightning') { for (let i = 0; i < 4; i++) this.sweep(t + i * 0.03, { from: 7000, to: 1500, len: 0.04, v: 0.34, q: 0.5, attack: 0.001 }); this.sweep(t + 0.1, { from: 320, to: 70, len: 0.6, v: 0.45, q: 0.5, type: 'lowpass' }); }
    else if (element === 'poison') for (let i = 0; i < 5; i++) this.ping(t + i * 0.05, 240 + Math.random() * 320, 0.06, 0.1, 'sine', 620 + Math.random() * 300);
    else if (element === 'holy') this.chord(t, 'bell', [74, 78, 81], 0.02, 0.4, 0.5);
    else if (element === 'shadow') { this.ping(t, 330, 0.4, 0.09, 'sawtooth', 90); this.sweep(t, { from: 1800, to: 300, len: 0.4, v: 0.12, q: 4 }); }
    else if (element === 'crush') this.sweep(t, { from: 500, to: 90, len: 0.3, v: 0.4, q: 0.5, type: 'lowpass', attack: 0.002 });
    else { this.ping(t, 3300, 0.2, 0.028, 'triangle', 2900); this.ping(t, 4630, 0.16, 0.018, 'triangle'); }
    if (critical) this.ping(t, 82, 0.4, 0.36, 'sine', 34);
  }
  playDamage() { this.hit('crush', false, 0.8); }
  block() {
    const t = this.cue('block', 0.06);
    if (t === null) return;
    for (const f of [640, 1010, 1730, 2650]) this.ping(t, f, 0.3, 0.07, 'triangle');
    this.sweep(t, { from: 3000, to: 1200, len: 0.05, v: 0.2, attack: 0.001 });
  }
  heal() {
    const t = this.cue('heal', 0.2);
    if (t !== null) this.chord(t, 'bell', [72, 76, 79, 84], 0.07, 0.5, 0.5);
  }
  fall() {
    const t = this.cue('fall', 0.2);
    if (t === null) return;
    this.sweep(t, { from: 1500, to: 120, len: 0.6, v: 0.24, q: 0.5, type: 'lowpass' });
    DRUM.taiko(this.kit, this.fx.wet, t + 0.05, 1, 0.8);
    for (let i = 0; i < 7; i++) this.ping(t + 0.08 + i * 0.035, 500 + Math.random() * 1500, 0.05, 0.06, 'triangle');
  }

  playCombatStart() {
    const t = this.cue('war', 0.5);
    if (t === null) return;
    DRUM.taiko(this.kit, this.fx.wet, t, 1);
    DRUM.taiko(this.kit, this.fx.wet, t + 0.17, 0.7, 1.2);
    DRUM.taiko(this.kit, this.fx.wet, t + 0.34, 1, 0.9);
    this.chord(t + 0.02, 'brass', [50, 57, 62], 0.0, 0.5, 0.95);
  }
  dragon() {
    const t = this.cue('dragon', 1);
    if (t === null) return;
    const { ctx } = this, g = env(ctx, t, 0.18, 0.5, 0.5, 1.0), f = filter(ctx, 'bandpass', 380, 1.4);
    for (const [a, b] of [[92, 58], [137, 84], [71, 43]]) { const o = osc(ctx, 'sawtooth', a, t, t + 1.75); o.frequency.exponentialRampToValueAtTime(b, t + 1.7); o.connect(f); }
    f.frequency.setValueAtTime(300, t);
    f.frequency.linearRampToValueAtTime(900, t + 0.4);
    f.frequency.linearRampToValueAtTime(260, t + 1.6);
    f.connect(g).connect(this.fx.wet);
    this.sweep(t, { from: 500, to: 220, len: 1.6, v: 0.26, q: 0.7, attack: 0.25 });
  }

  playSabotage() {
    const t = this.cue('sabotage', 0.25);
    if (t === null) return;
    this.chord(t, 'brass', [45, 51, 52], 0.0, 0.42, 0.9);
    this.sweep(t, { from: 1600, to: 260, len: 0.5, v: 0.14, q: 5 });
    this.ping(t + 0.18, 290, 0.4, 0.07, 'sawtooth', 130);
  }
  playSupport() {
    const t = this.cue('support', 0.2);
    if (t === null) return;
    this.chord(t, 'harp', [62, 69, 74, 78], 0.05, 0.6, 0.85);
    this.chord(t + 0.05, 'choir', [62, 69], 0, 0.5, 0.35);
  }
  levelUp() {
    const t = this.cue('level', 0.5);
    if (t === null) return;
    this.chord(t, 'harp', [62, 66, 69, 74, 78, 81, 86], 0.048, 0.5, 0.9);
    this.chord(t + 0.3, 'bell', [81, 86, 90], 0.05, 0.6, 0.7);
    this.chord(t + 0.3, 'brass', [62, 69, 74], 0, 0.55, 0.6);
  }
  // world event: a gong, and one phrase in its colour
  omen(id) {
    const t = this.cue('omen', 1);
    if (t === null) return;
    for (const [f, v, l] of [[98, 0.3, 2.4], [147.5, 0.16, 1.9], [233, 0.12, 1.5], [377, 0.07, 1.1], [611, 0.05, 0.7]]) this.ping(t, f, l, v / 2.6, 'sine', f * 0.985);
    const phrase = { blood: ['choir', [50, 53, 56]], market: ['lute', [69, 73, 76, 81]], fog: ['flute', [70, 68]], gold: ['brass', [62, 66, 69, 74]], stars: ['bell', [93, 88, 85, 81, 76]] }[id];
    if (phrase) this.chord(t + 0.25, phrase[0], phrase[1], phrase[0] === 'choir' ? 0 : 0.12, 0.5, 0.7);
  }
  // the last deed of a set: the castle rises, then its bells
  setDone() {
    const t = this.cue('set', 1.5);
    if (t === null) return;
    this.sweep(t, { from: 90, to: 260, len: 1.5, v: 0.4, q: 0.8, attack: 0.5 });
    for (const [n, at] of [[62, 0.2], [66, 0.55], [69, 0.9], [74, 1.25]]) for (const k of [0, -12]) VOICE.brass(this.kit, this.fx.wet, t + at, midi(n + k), at > 1 ? 0.9 : 0.3, 0.6);
    for (const at of [0.2, 0.9, 1.25]) DRUM.taiko(this.kit, this.fx.wet, t + at, 0.8);
    this.chord(t + 1.35, 'bell', [81, 86, 90, 93], 0.07, 0.8, 0.7);
  }
  // a tap right in the gold zone
  perfect() {
    const t = this.cue('perfect', 0.15);
    if (t !== null) this.chord(t, 'bell', [86, 93], 0.05, 0.3, 0.8);
  }
  gavel() {
    const t = this.cue('gavel', 0.4);
    if (t === null) return;
    for (const d of [0, 0.2]) { this.ping(t + d, 230, 0.1, 0.3, 'triangle', 120); this.sweep(t + d, { from: 3000, to: 900, len: 0.05, v: 0.3, attack: 0.001 }); }
  }
  playVictory() {
    const t = this.cue('victory', 1.5);
    if (t === null) return;
    if (this.ctx && this.on.music) { this.fade(this.music.b.gain, MUSIC * 0.25, 0.15); setTimeout(() => this.on.music && this.fade(this.music.b.gain, MUSIC, 1.5), 2600); }
    [[62, 0, 0.12], [62, 0.14, 0.12], [62, 0.28, 0.12], [66, 0.42, 0.3], [69, 0.74, 0.18], [74, 0.94, 0.9]].forEach(([n, at, d]) => {
      for (const k of [0, 7, 12]) VOICE.brass(this.kit, this.fx.wet, t + at, midi(n + k - 12), d, 0.6);
    });
    for (const at of [0, 0.42, 0.94]) DRUM.taiko(this.kit, this.fx.wet, t + at, 0.9);
    DRUM.crash(this.kit, this.fx.wet, t + 0.94, 0.8);
    this.chord(t + 1.0, 'harp', [74, 78, 81, 86, 90], 0.06, 0.8, 0.8);
  }
}

window.retroAudio = new GameAudio();
export { GameAudio };
