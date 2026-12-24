// Adaptive score. One bright and one dark theme are re-orchestrated for every region; a fight keeps the
// region's key but turns minor and brings in drums, bass and strings, so changes never sound like a cut.
import { VOICE, DRUM, midi } from './instruments.js';

const MODES = {
  major: [0, 2, 4, 5, 7, 9, 11], lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10], dorian: [0, 2, 3, 5, 7, 9, 10],
  minor: [0, 2, 3, 5, 7, 8, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], harmonic: [0, 2, 3, 5, 7, 8, 11]
};
// notes: [sixteenth within four bars, scale step, length]
const BRIGHT = {
  a: { chords: [0, 3, 5, 4], notes: [[0, 4, 6], [6, 5, 2], [8, 4, 4], [12, 2, 4], [16, 3, 6], [22, 2, 2], [24, 0, 8], [32, 4, 4], [36, 5, 4], [40, 7, 6], [46, 6, 2], [48, 4, 12]] },
  b: { chords: [5, 3, 4, 0], notes: [[0, 7, 6], [6, 6, 2], [8, 5, 4], [12, 4, 4], [16, 5, 6], [22, 4, 2], [24, 3, 8], [32, 1, 4], [36, 2, 4], [40, 4, 4], [44, 1, 4], [48, 0, 12]] }
};
const DARK = {
  a: { chords: [0, 6, 5, 4], notes: [[0, 0, 6], [6, 1, 2], [8, 2, 8], [16, 3, 4], [20, 2, 4], [24, 1, 8], [32, 2, 4], [36, 4, 4], [40, 5, 8], [48, 4, 12]] },
  b: { chords: [5, 0, 6, 0], notes: [[0, 7, 4], [4, 6, 4], [8, 5, 8], [16, 4, 6], [22, 3, 2], [24, 2, 8], [32, 3, 4], [36, 2, 4], [40, 1, 4], [44, -1, 4], [48, 0, 14]] }
};
const FORM = ['a-', 'a', 'b', 'a+', 'b', 'b-']; // '-' accompaniment only, '+' second lead joins
const ROLL = [0, null, 1, null, 2, null, 3, null, 4, null, 3, null, 2, null, 1, null];
const LILT = [0, null, null, 2, null, null, 1, null, 3, null, null, 2, null, null, 1, null];
const DRIP = [null, null, 4, null, null, null, null, 2, null, null, null, 5, null, null, null, null];
const RIPPLE = [0, 2, 4, 5, 4, 2, 0, 2, 4, 5, 4, 2, 4, 2, 5, 4];

const SONGS = {
  lobby: { root: 57, mode: 'dorian', theme: DARK, lead: 'flute', second: 'harp', arp: 'harp', pattern: ROLL, pad: 'pad', beat: null, level: 0.95 },
  town: { root: 60, mode: 'major', theme: BRIGHT, lead: 'flute', second: 'lute', arp: 'harp', pattern: ROLL, pad: 'pad', beat: 'soft' },
  swamp: { root: 55, mode: 'dorian', theme: DARK, lead: 'marimba', second: 'flute', arp: 'marimba', pattern: LILT, pad: 'pad', beat: 'hand', lift: 12 },
  highland: { root: 62, mode: 'mixolydian', theme: BRIGHT, lead: 'flute', second: 'lute', arp: 'lute', pattern: LILT, pad: 'pad', beat: 'hand' },
  grave: { root: 57, mode: 'minor', theme: DARK, lead: 'bell', second: 'choir', arp: 'harp', pattern: DRIP, pad: 'choir', beat: null, lift: 12 },
  autumn: { root: 59, mode: 'dorian', theme: BRIGHT, lead: 'lute', second: 'flute', arp: 'lute', pattern: ROLL, pad: 'pad', beat: 'soft', lift: 12 },
  cherry: { root: 64, mode: 'major', theme: BRIGHT, lead: 'koto', second: 'flute', arp: 'koto', pattern: DRIP, pad: 'pad', beat: null, lift: 12 },
  ice: { root: 61, mode: 'lydian', theme: BRIGHT, lead: 'bell', second: 'flute', arp: 'bell', pattern: RIPPLE, pad: 'pad', beat: null, lift: 12, soft: 0.4 },
  volcano: { root: 52, mode: 'phrygian', theme: DARK, lead: 'brass', second: 'choir', arp: 'strings', pattern: LILT, pad: 'choir', beat: 'war', lift: 12 },
  astral: { root: 58, mode: 'lydian', theme: DARK, lead: 'choir', second: 'bell', arp: 'harp', pattern: RIPPLE, pad: 'pad', beat: 'soft', lift: 12, soft: 0.6 },
  boss: { root: 50, mode: 'harmonic', theme: DARK, lead: 'brass', second: 'choir', arp: 'strings', pattern: RIPPLE, pad: 'choir', beat: 'war', lift: 12, tempo: 138 }
};
export const REGIONS = Object.keys(SONGS);
const BPM = 112;

export class Score {
  constructor(kit, out, wet) {
    this.kit = kit;
    this.out = out;
    this.wet = wet;
    this.step = 0;
    this.region = 'lobby';
    this.next = 'lobby';
    this.fight = false;
    this.playing = false;
  }
  get song() { return SONGS[this.region]; }
  get beat() { return 60 / (this.song.tempo || BPM) / 4; }

  start() {
    if (this.playing) return;
    this.playing = true;
    this.at = this.kit.ctx.currentTime + 0.08;
  }
  stop() { this.playing = false; }

  // Region changes wait for the bar line; a fight may break in on the next beat.
  scene(region, fight = false) {
    if (SONGS[region]) this.next = region;
    this.wantFight = Boolean(fight);
  }

  // schedule everything due before `until`
  run(until) {
    if (!this.playing) return;
    const now = this.kit.ctx.currentTime;
    if (this.at < now - 0.3) this.at = now + 0.05; // woke up after a pause
    let guard = 0;
    while (this.at < until && guard++ < 400) {
      const bar = this.step % 16 === 0, quarter = this.step % 4 === 0;
      if (quarter && this.wantFight && !this.fight) { this.fight = true; this.step = Math.floor(this.step / 64) * 64; this.hit(this.at); }
      else if (bar && !this.wantFight && this.fight) this.fight = false;
      if ((bar || (quarter && this.next === 'boss')) && this.next !== this.region) { this.region = this.next; this.step = this.next === 'boss' ? 0 : Math.floor(this.step / 64) * 64; }
      this.play(this.at, this.step);
      this.at += this.beat;
      this.step++;
    }
  }
  hit(t) {
    DRUM.taiko(this.kit, this.out, t, 1);
    DRUM.crash(this.kit, this.out, t, 0.8);
  }

  play(t, step) {
    const S = this.song, { kit, out, wet } = this, boss = this.region === 'boss', fight = this.fight || boss;
    const mode = MODES[fight && !boss ? (S.mode === 'phrygian' ? 'phrygian' : 'minor') : S.mode];
    const theme = fight ? DARK : S.theme;
    const block = Math.floor(step / 64) % FORM.length, form = FORM[block], part = theme[form[0]], pos = step % 64, s16 = step % 16, bar = Math.floor(pos / 16);
    const chord = part.chords[bar], note = (deg, base) => midi(base + mode[((deg % 7) + 7) % 7] + 12 * Math.floor(deg / 7));
    const root = S.root, len = this.beat, human = () => (Math.random() - 0.5) * 0.006;
    const voice = (name, deg, base, dur, vel, dest = wet) => VOICE[name](kit, dest, Math.max(kit.ctx.currentTime, t + human()), note(deg, base), dur, vel);

    if (pos % 16 === 0) {
      for (const k of [0, 2, 4]) voice(S.pad, chord + k, root - (chord > 3 ? 12 : 0), len * 15, fight ? 0.7 : 0.9);
    }
    if (!fight) {
      if (s16 === 0 || (s16 === 10 && S.beat)) voice('bass', chord, root - 24 + (chord > 4 ? -12 : 0) + 12, len * (s16 ? 5 : 8), 0.8, out);
      const a = S.pattern[s16];
      if (a !== null) voice(S.arp, chord + [0, 2, 4, 7, 9, 11][a], root - (chord > 3 ? 12 : 0), len * 3, (S.soft || 0.62) * (s16 % 8 === 0 ? 1 : 0.75));
      if (!form.endsWith('-')) {
        for (const [at, deg, dur] of part.notes) if (at === pos) {
          voice(S.lead, deg, root + (S.lift || 0), len * dur * 0.92, 0.9);
          if (form.endsWith('+')) voice(S.second, deg + 2, root + (S.lift ? 0 : -12) + 12, len * dur * 0.85, 0.4);
        }
      }
      this.drums(t, s16, S.beat, 0.8);
      return;
    }
    // battle: pulse, ostinato, short calls
    if (s16 % 2 === 0) voice('bass', chord + (s16 % 8 === 6 ? 4 : 0), root - 24 + (chord > 4 ? 0 : 12), len * 1.5, s16 % 8 === 0 ? 1 : 0.75, out);
    voice('strings', chord + [0, 2, 4, 2, 7, 4, 2, 4][s16 % 8], root, len * 0.8, s16 % 4 === 0 ? 1 : 0.62);
    if (form !== 'a-') for (const [at, deg, dur] of part.notes) if (at === pos) voice(boss ? 'brass' : 'brass', deg, root + 12, len * dur * 0.7, 0.85);
    if (boss && pos % 32 === 0) voice('choir', chord + 4, root + 12, len * 30, 0.9);
    this.drums(t, s16, 'battle', boss ? 1 : 0.85);
  }

  drums(t, i, kind, v) {
    const { kit, out } = this;
    if (!kind) return;
    if (kind === 'soft') {
      if (i === 0) DRUM.frame(kit, out, t, v * 0.7);
      if (i % 4 === 2) DRUM.shaker(kit, out, t, v * 0.7);
    } else if (kind === 'hand') {
      if (i === 0 || i === 6 || i === 10) DRUM.frame(kit, out, t, v * (i ? 0.6 : 0.95));
      if (i % 2 === 0) DRUM.shaker(kit, out, t, v * (i % 4 ? 0.9 : 0.5));
    } else if (kind === 'war') {
      if (i === 0 || i === 3 || i === 8) DRUM.taiko(kit, out, t, v * (i === 0 ? 0.55 : 0.32), 0.9);
      if (i % 4 === 2) DRUM.shaker(kit, out, t, v * 0.7);
    } else {
      if (i === 0 || i === 6 || i === 8 || i === 14) DRUM.taiko(kit, out, t, v * (i % 8 === 0 ? 0.62 : 0.36), i === 14 ? 1.25 : 1);
      if (i === 4 || i === 12) DRUM.snare(kit, out, t, v * 0.8);
      DRUM.shaker(kit, out, t, v * (i % 4 === 2 ? 1 : 0.5));
    }
  }
}
