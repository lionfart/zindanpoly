// Synthesised instruments. Each voice plays one note: (kit, out, time, frequency, seconds, velocity).
// No recordings: strings are modelled (Karplus-Strong), the rest is oscillators and shaped noise.

export const midi = (n) => 440 * 2 ** ((n - 69) / 12);

// A plucked string rendered once per register, then pitched by playback speed.
function string(ctx, base, seconds, damping, brightness) {
  const sr = ctx.sampleRate, period = Math.round(sr / base), n = Math.floor(sr * seconds);
  const buffer = ctx.createBuffer(1, n, sr), y = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < period; i++) {
    const white = Math.random() * 2 - 1;
    last += (white - last) * brightness;
    y[i] = last;
  }
  // zero mean, so the string has no thump
  const mean = y.slice(0, period).reduce((a, b) => a + b, 0) / period;
  let peak = 0.001;
  for (let i = 0; i < period; i++) { y[i] -= mean; peak = Math.max(peak, Math.abs(y[i])); }
  for (let i = 0; i < period; i++) y[i] /= peak;
  for (let i = period; i < n; i++) y[i] = damping * 0.5 * (y[i - period] + (i > period ? y[i - period - 1] : 0));
  const fade = Math.floor(sr * 0.08);
  for (let i = 0; i < fade; i++) y[n - 1 - i] *= i / fade;
  return { buffer, pitch: sr / (period + 0.5) };
}

export function makeKit(ctx) {
  const sr = ctx.sampleRate, noise = ctx.createBuffer(1, sr * 2, sr), d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const bases = [98, 196, 392, 784];
  return {
    ctx,
    noise,
    harp: bases.map((b) => string(ctx, b, 2.4, 0.9975, 0.42)),
    lute: bases.map((b) => string(ctx, b, 1.5, 0.993, 0.8)),
    koto: bases.map((b) => string(ctx, b, 1.9, 0.9958, 0.95))
  };
}

export function env(ctx, t, attack, peak, hold, release) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.setValueAtTime(peak, t + attack + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
  return g;
}
export function filter(ctx, type, freq, q = 0.7) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}
export function osc(ctx, type, freq, t, end, detune = 0) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.detune.value = detune;
  o.start(t);
  o.stop(end);
  return o;
}
export function hiss(kit, t, end) {
  const s = kit.ctx.createBufferSource();
  s.buffer = kit.noise;
  s.loop = true;
  s.start(t, Math.random() * 1.6);
  s.stop(end);
  return s;
}

function pluck(kind) {
  return (kit, out, t, f, dur, v) => {
    const set = kit[kind];
    let pick = set[0];
    for (const s of set) if (Math.abs(Math.log2(f / s.pitch)) < Math.abs(Math.log2(f / pick.pitch))) pick = s;
    const s = kit.ctx.createBufferSource(), g = kit.ctx.createGain();
    s.buffer = pick.buffer;
    s.playbackRate.value = f / pick.pitch;
    g.gain.setValueAtTime(v * 0.5, t);
    g.gain.setValueAtTime(v * 0.5, t + dur);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.7);
    s.connect(g).connect(out);
    s.start(t);
    s.stop(t + dur + 0.75);
  };
}

export const VOICE = {
  harp: pluck('harp'),
  lute: pluck('lute'),
  koto: pluck('koto'),

  flute(kit, out, t, f, dur, v) {
    const { ctx } = kit, end = t + dur + 0.22, g = env(ctx, t, 0.07, v * 0.2, Math.max(0.02, dur - 0.08), 0.2);
    const a = osc(ctx, 'sine', f, t, end), b = osc(ctx, 'triangle', f * 2, t, end), low = ctx.createGain();
    low.gain.value = 0.16;
    // vibrato arrives after the note has spoken
    const vib = osc(ctx, 'sine', 5.2, t, end), depth = ctx.createGain();
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(f * 0.007, t + Math.min(0.5, dur));
    vib.connect(depth);
    depth.connect(a.frequency);
    const air = hiss(kit, t, end), af = filter(ctx, 'bandpass', f * 2.2, 1.4), ag = ctx.createGain();
    ag.gain.value = 0.07;
    air.connect(af).connect(ag).connect(g);
    a.connect(g);
    b.connect(low).connect(g);
    g.connect(out);
  },

  bell(kit, out, t, f, dur, v) {
    const { ctx } = kit;
    for (const [ratio, level, len] of [[1, 0.17, 1.7], [2.01, 0.07, 1.1], [3.98, 0.045, 0.6], [6.7, 0.02, 0.28]]) {
      const g = env(ctx, t, 0.003, v * level, 0, len);
      osc(ctx, 'sine', f * ratio, t, t + len + 0.05).connect(g).connect(out);
    }
  },

  marimba(kit, out, t, f, dur, v) {
    const { ctx } = kit;
    for (const [ratio, level, len] of [[1, 0.3, 0.42], [3.9, 0.09, 0.12], [9.2, 0.03, 0.05]]) {
      const g = env(ctx, t, 0.002, v * level, 0, len);
      osc(ctx, 'sine', f * ratio, t, t + len + 0.03).connect(g).connect(out);
    }
  },

  pad(kit, out, t, f, dur, v) {
    const { ctx } = kit, end = t + dur + 1.0, g = env(ctx, t, Math.min(0.7, dur * 0.4), v * 0.05, dur * 0.55, 0.95);
    const lp = filter(ctx, 'lowpass', 500, 0.5);
    lp.frequency.setValueAtTime(420, t);
    lp.frequency.linearRampToValueAtTime(1250, t + dur * 0.5);
    lp.frequency.linearRampToValueAtTime(500, end);
    for (const det of [-9, 0, 8]) osc(ctx, 'sawtooth', f, t, end, det).connect(lp);
    lp.connect(g).connect(out);
  },

  // vowel-shaped saws: a distant choir
  choir(kit, out, t, f, dur, v) {
    const { ctx } = kit, end = t + dur + 0.8, g = env(ctx, t, Math.min(0.4, dur * 0.3), v * 0.2, dur * 0.6, 0.7);
    const mix = ctx.createGain();
    for (const det of [-12, 5, 13]) osc(ctx, 'sawtooth', f, t, end, det).connect(mix);
    for (const [ff, q, l] of [[620, 7, 0.5], [1080, 9, 0.26], [2500, 9, 0.08]]) {
      const b = filter(ctx, 'bandpass', ff, q), l2 = ctx.createGain();
      l2.gain.value = l;
      mix.connect(b).connect(l2).connect(g);
    }
    g.connect(out);
  },

  bass(kit, out, t, f, dur, v) {
    const { ctx } = kit, end = t + dur + 0.14, g = env(ctx, t, 0.012, v * 0.26, Math.max(0.02, dur - 0.05), 0.12), lp = filter(ctx, 'lowpass', 520, 0.8);
    osc(ctx, 'triangle', f, t, end).connect(lp);
    const s = ctx.createGain();
    s.gain.value = 0.32;
    osc(ctx, 'sawtooth', f, t, end, 4).connect(s).connect(lp);
    lp.connect(g).connect(out);
  },

  strings(kit, out, t, f, dur, v) {
    const { ctx } = kit, end = t + dur + 0.12, g = env(ctx, t, 0.014, v * 0.085, Math.max(0.01, dur * 0.5), 0.1), lp = filter(ctx, 'lowpass', 1700, 1.1);
    lp.frequency.setValueAtTime(3000, t);
    lp.frequency.exponentialRampToValueAtTime(900, end);
    for (const det of [-8, 7]) osc(ctx, 'sawtooth', f, t, end, det).connect(lp);
    lp.connect(g).connect(out);
  },

  brass(kit, out, t, f, dur, v) {
    const { ctx } = kit, end = t + dur + 0.2, g = env(ctx, t, 0.05, v * 0.1, Math.max(0.02, dur - 0.06), 0.18), lp = filter(ctx, 'lowpass', 600, 1.6);
    lp.frequency.setValueAtTime(500, t);
    lp.frequency.linearRampToValueAtTime(1500 + v * 900, t + 0.09);
    lp.frequency.linearRampToValueAtTime(900, end);
    for (const det of [-6, 6]) osc(ctx, 'sawtooth', f, t, end, det).connect(lp);
    osc(ctx, 'square', f / 2, t, end).connect(lp);
    lp.connect(g).connect(out);
  }
};

export const DRUM = {
  taiko(kit, out, t, v = 1, tune = 1) {
    const { ctx } = kit, g = env(ctx, t, 0.002, v * 0.7, 0, 0.42), o = osc(ctx, 'sine', 128 * tune, t, t + 0.5);
    o.frequency.exponentialRampToValueAtTime(46 * tune, t + 0.16);
    o.connect(g).connect(out);
    const n = env(ctx, t, 0.001, v * 0.2, 0, 0.05), f = filter(ctx, 'lowpass', 900);
    hiss(kit, t, t + 0.08).connect(f).connect(n).connect(out);
  },
  frame(kit, out, t, v = 1) {
    const { ctx } = kit, g = env(ctx, t, 0.002, v * 0.3, 0, 0.2), o = osc(ctx, 'sine', 190, t, t + 0.25);
    o.frequency.exponentialRampToValueAtTime(92, t + 0.08);
    o.connect(g).connect(out);
    const n = env(ctx, t, 0.001, v * 0.07, 0, 0.05), f = filter(ctx, 'bandpass', 1500, 0.9);
    hiss(kit, t, t + 0.08).connect(f).connect(n).connect(out);
  },
  snare(kit, out, t, v = 1) {
    const { ctx } = kit, n = env(ctx, t, 0.001, v * 0.2, 0, 0.13), f = filter(ctx, 'highpass', 1400);
    hiss(kit, t, t + 0.18).connect(f).connect(n).connect(out);
    osc(ctx, 'triangle', 210, t, t + 0.1).connect(env(ctx, t, 0.001, v * 0.16, 0, 0.08)).connect(out);
  },
  shaker(kit, out, t, v = 1) {
    const { ctx } = kit, n = env(ctx, t, 0.008, v * 0.045, 0, 0.05), f = filter(ctx, 'highpass', 6000);
    hiss(kit, t, t + 0.08).connect(f).connect(n).connect(out);
  },
  crash(kit, out, t, v = 1) {
    const { ctx } = kit, n = env(ctx, t, 0.002, v * 0.16, 0, 1.3), f = filter(ctx, 'highpass', 3800);
    hiss(kit, t, t + 1.4).connect(f).connect(n).connect(out);
  }
};

// ---------- sample bank ----------
// The layered voices cost several oscillators and a moving filter per note. Render each once per register
// in the background and play the result; until the bank is ready the live voices are used.
const BANK = { pad: 2.6, choir: 4.2, brass: 2.0, strings: 0.16 }, LOWEST = 38, STEP = 7, REGISTERS = 7;

export async function renderBank(kit) {
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Offline) return;
  const bank = {};
  for (const [name, hold] of Object.entries(BANK)) {
    const seconds = hold + 1.1, slots = [], rate = 24000;
    const ctx = new Offline(1, Math.ceil(rate * seconds * REGISTERS), rate), temp = { ctx, noise: null };
    for (let i = 0; i < REGISTERS; i++) LIVE[name](temp, ctx.destination, i * seconds + 0.001, midi(LOWEST + i * STEP), hold, 1);
    const all = (await ctx.startRendering()).getChannelData(0), n = Math.floor(rate * seconds);
    for (let i = 0; i < REGISTERS; i++) {
      const buffer = kit.ctx.createBuffer(1, n, rate);
      buffer.getChannelData(0).set(all.subarray(i * n, (i + 1) * n));
      slots.push({ buffer, pitch: midi(LOWEST + i * STEP) });
    }
    bank[name] = slots;
  }
  kit.bank = bank;
}
const LIVE = {};
for (const name of Object.keys(BANK)) {
  const live = LIVE[name] = VOICE[name], tail = name === 'strings' ? 0.1 : name === 'brass' ? 0.2 : 0.8;
  VOICE[name] = (kit, out, t, f, dur, v) => {
    const slots = kit.bank?.[name];
    if (!slots) return live(kit, out, t, f, dur, v);
    let pick = slots[0];
    for (const s of slots) if (Math.abs(Math.log2(f / s.pitch)) < Math.abs(Math.log2(f / pick.pitch))) pick = s;
    const { ctx } = kit, s = ctx.createBufferSource(), g = ctx.createGain(), speed = f / pick.pitch;
    const hold = Math.min(dur, BANK[name] / speed);
    s.buffer = pick.buffer;
    s.playbackRate.value = speed;
    g.gain.setValueAtTime(v, t);
    g.gain.setValueAtTime(v, t + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + hold + tail);
    s.connect(g).connect(out);
    s.start(t);
    s.stop(t + hold + tail + 0.02);
  };
}
