// The rules as six small moving pictures, each with one short sentence. The long text stays one tap away.
// Every picture is a function of time (seconds) on a 320x220 field, so it can be tested without a browser.
import { fortress, paintSeal } from './boardArt.js';
import { drawCharHD } from './chars.js';
import { combatReach } from './chibi.js';
import { CONTACT, attackPlan, paintMotion, samplePose } from './combatMotion.js';
import { disc, glow, paintSpoils } from './spellArt.js';

export const SIZE = { w: 320, h: 220 };
const { w: W, h: H } = SIZE;
const TAU = Math.PI * 2;
const clamp = (x) => Math.max(0, Math.min(1, x));
const ramp = (x, a, b) => clamp((x - a) / (b - a));
const ease = (x, a, b) => { const k = ramp(x, a, b); return k * k * (3 - 2 * k); };
const mix = (a, b, f) => a + (b - a) * f;
const INK = '#160e24', GOLD = '#ffc848';

// ---------- brushes ----------
function box(g, c, x, y, w, h) { g.fillStyle = c; g.fillRect(x, y, w, h); }
function poly(g, c, pts, edge) {
  g.beginPath();
  for (const [x, y] of pts) g.lineTo(x, y);
  g.closePath();
  g.fillStyle = c;
  g.fill();
  if (edge) { g.strokeStyle = edge; g.lineWidth = 1.5; g.stroke(); }
}
function word(g, text, x, y, px, color = '#fff6d8', grow = 1) {
  if (grow <= 0) return;
  g.save();
  g.translate(x, y);
  g.scale(grow, grow);
  g.font = `400 ${px}px "Jersey 10", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = px * 0.24;
  g.strokeStyle = INK;
  g.strokeText(text, 0, 0);
  g.fillStyle = color;
  g.fillText(text, 0, 0);
  g.restore();
}
const pop = (t, at, len = 0.3) => { const k = ramp(t, at, at + len); return k <= 0 ? 0 : k < 0.6 ? 1.35 * (k / 0.6) : mix(1.35, 1, (k - 0.6) / 0.4); };
function coin(g, x, y, r, spin = 0) {
  const w = Math.max(0.8, r * Math.abs(Math.cos(spin)));
  const cut = r * 0.32, thin = Math.max(0.5, w - cut); // round enough in three steps
  box(g, INK, x - w - 1.2, y - r + cut - 1.2, w * 2 + 2.4, (r - cut) * 2 + 2.4);
  box(g, INK, x - thin - 1.2, y - r - 1.2, thin * 2 + 2.4, r * 2 + 2.4);
  box(g, '#d98a1f', x - thin, y - r, thin * 2, r * 2);
  box(g, '#d98a1f', x - w, y - r + cut, w * 2, (r - cut) * 2);
  box(g, GOLD, x - thin, y - r, thin * 2, r * 1.6);
  box(g, GOLD, x - w, y - r + cut, w * 2, r * 1.1);
  box(g, '#fff2b0', x - thin, y - r + cut * 0.6, Math.max(0.6, thin * 0.6), r * 0.8);
}
// money on its way: n coins between two points, all inside a..b
function pay(g, t, a, b, from, to, n = 7) {
  for (let i = 0; i < n; i++) {
    const k = ramp(t, a + (i * (b - a)) / (n + 5), a + ((i + 5.5) * (b - a)) / (n + 5));
    if (k > 0 && k < 1) coin(g, mix(from[0], to[0], k), mix(from[1], to[1], k) - Math.sin(k * Math.PI) * (34 + (i % 3) * 9), 4.5, t * 9 + i);
  }
}
function stamp(g, rows, colors, x, y, s) {
  const left = x - (rows[0].length * s) / 2, top = y - (rows.length * s) / 2;
  rows.forEach((row, j) => [...row].forEach((ch, i) => { if (colors[ch]) box(g, colors[ch], left + i * s, top + j * s, s + 0.15, s + 0.15); }));
}
const HAND = ['   ##      ', '  #..#     ', '  #..#     ', '  #..###   ', '  #..#..## ', '###..#..#.#', '#.#..#..#.#', '#.........#', ' #........#', ' #.......+ ', '  #.....+# ', '  ######## '];
const ICONS = {
  sword: ['        ##', '       #.#', '      #.# ', '     #.#  ', ' #  #.#   ', ' ###.#    ', '  #+#     ', ' #+###    ', '#+#  #    ', '##        '],
  shield: ['##########', '#...##+++#', '#...##+++#', '#...##+++#', '##########', '#+++##...#', ' #++##..# ', ' #++##..# ', '  #+##.#  ', '   ####   '],
  star: ['    ##    ', '    ##    ', '   #..#   ', '####..####', '#........#', ' ##....## ', '  #....#  ', '  #.##.#  ', ' #.#  #.# ', ' ##    ## ']
};
const CROWN = ['+  +  +', '+  +  +', '++ + ++', '+++++++', '+*+*+*+', '+++++++'];

// ---------- the place ----------
const MOODS = {
  day: { sky: ['#3a7fcb', '#4f9adb', '#74b8e8', '#9fd6ee', '#cdeee6'], far: '#79b3cb', near: '#3f9272', top: '#8ccf5e', alt: '#7dc053', side: '#558b42' },
  dusk: { sky: ['#281c52', '#452a70', '#743c80', '#b2567b', '#ec8c66'], far: '#5a3872', near: '#362552', top: '#75638f', alt: '#695883', side: '#453960' },
  night: { sky: ['#0e1030', '#161a46', '#23285f', '#343a7c', '#4b4f97'], far: '#2a2f66', near: '#1a1d48', top: '#4c5a86', alt: '#435079', side: '#2b3459' },
  lair: { sky: ['#1a0e24', '#32142e', '#561c33', '#892b32', '#c6502e'], far: '#451c30', near: '#2a1326', top: '#5b3c49', alt: '#4f3340', side: '#331f2c' }
};
function place(g, mood, t, floor) {
  const M = MOODS[mood], band = (floor - 8) / M.sky.length;
  M.sky.forEach((c, i) => box(g, c, 0, i * band, W, band + 1));
  if (mood !== 'day') for (let i = 0; i < 22; i++) {
    const s = 1 + (i % 3) * 0.5;
    g.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin(t * 1.4 + i * 1.7));
    box(g, '#fff3cf', (i * 73) % W, (i * 37) % (floor * 0.5), s, s);
  }
  g.globalAlpha = 1;
  if (mood === 'day') for (let i = 0; i < 3; i++) { // clouds in steps
    const x = ((i * 130 + t * 5) % (W + 90)) - 60, y = 22 + i * 17;
    box(g, '#ffffffb0', x, y, 44, 7); box(g, '#ffffffb0', x + 8, y - 6, 24, 6); box(g, '#ffffff70', x - 8, y + 5, 58, 4);
  }
  for (let x = 0; x < W; x += 8) {
    const h = 26 + 15 * Math.sin(x * 0.027 + 1) + 9 * Math.sin(x * 0.083);
    box(g, M.far, x, floor - 8 - Math.round(h / 4) * 4, 8.3, h + 12);
  }
  for (let i = 0; i < 9; i++) { // pines
    const x = 14 + i * 38 + ((i * 17) % 13), s = 0.8 + ((i * 7) % 5) * 0.12;
    for (let j = 0; j < 4; j++) box(g, M.near, x - (4 + j * 3) * s, floor - 40 * s + j * 9 * s, (8 + j * 6) * s, 9.4 * s);
    box(g, M.near, x - 2, floor - 7, 4, 7);
  }
  box(g, M.side, 0, floor - 4, W, H - floor + 4);
  for (let y = floor - 4, j = 0; y < H; y += 12, j++) for (let x = -8 + (j % 2) * 10; x < W; x += 20) box(g, (x / 20 + j) % 2 < 1 ? M.top : M.alt, x, y, 20.2, 9 + Math.min(3, j));
}
const shadowRing = (g, x, y, r, color, t) => {
  g.save();
  g.strokeStyle = color;
  g.lineWidth = 2.5;
  g.globalAlpha = 0.65 + 0.35 * Math.sin(t * 6);
  g.beginPath();
  g.ellipse(x, y, r, r * 0.3, 0, 0, TAU);
  g.stroke();
  g.restore();
};
const pointer = (g, x, y, t) => { const d = Math.sin(t * 6) * 2; poly(g, GOLD, [[x - 7, y - 8 + d], [x + 7, y - 8 + d], [x, y + 1 + d]], INK); };
function lifeBar(g, x, y, part) {
  box(g, INK, x - 24, y - 4, 48, 8);
  box(g, '#4b1f2b', x - 22, y - 2, 44, 4);
  box(g, '#ff5a4e', x - 22, y - 2, 44 * clamp(part), 4);
}

/** One real attack of the game between two standing figures. k runs 0..1 over the move. */
function strike(kit, step, x, tx, floor, scale, mid, crit) {
  const m = attackPlan(kit.hero, { side: 'hero', actor: 'a', step, hits: [{ dmg: 9, crit }] }, x, [tx], scale, combatReach(kit.hero), mid);
  m.heights = [mid];
  m.hover = 0;
  return {
    figure: (g, k, t) => { const on = k > 0 && k < 1, pose = on ? samplePose(m, k) : null; kit.char(g, kit.hero, { x: pose?.x ?? x, y: floor, scale, face: 1, t, pose }); },
    effect: (g, k, t) => { if (k <= 0 || k >= 1) return; g.save(); g.translate(0, floor); m.clock = t; paintMotion(g, m, k); g.restore(); }
  };
}
const hurt = (k) => (k > CONTACT && k < CONTACT + 0.22 ? Math.sin(((k - CONTACT) / 0.22) * Math.PI) : 0);

// ---------- the six pictures ----------
const PICTURES = {
  goal(g, t, kit) {
    place(g, 'lair', t, 176);
    const steps = [1, Math.round(kit.goal * 0.4), Math.round(kit.goal * 0.7), kit.goal], X = (i) => 26 + i * 44, Y = (i) => 190 - i * 17;
    glow(g, 262, 92, 96, '#ff6d1c', 0.34 + 0.08 * Math.sin(t * 3));
    let at = 0, lift = 0;
    for (let i = 1; i < 4; i++) { const k = ease(t, i * 0.6, i * 0.6 + 0.42); at += k; lift += Math.sin(k * Math.PI) * 13; }
    steps.forEach((level, i) => {
      const last = i === 3, x = i * 44 + 4, wide = last ? W - x : 45, reached = at >= i - 0.02;
      box(g, INK, x - 1, Y(i) - 1, wide + 2, H);
      box(g, last ? '#5a3a63' : '#4c3a60', x, Y(i), wide, H);
      box(g, reached ? GOLD : '#8b7a9c', x, Y(i), wide, 4);
      for (let y = Y(i) + 12, j = 0; y < H; y += 11, j++) for (let bx = x + (j % 2) * 11; bx < x + wide - 3; bx += 22) box(g, '#ffffff12', bx, y, 19, 1.5);
      word(g, `Sv.${level}`, x + 22, Y(i) + 16, last ? 21 : 17, reached ? '#ffe38a' : '#b6a8cc', last && reached ? 1 + 0.06 * Math.sin(t * 7) : 1);
    });
    const k = ramp(t, 2.75, 4.05), fall = ramp(t, 3.85, 4.45), hit = hurt(k), dragon = 260, top = Y(3), big = 1.7;
    const move = strike(kit, 'attack', X(3) + 6, dragon - 22, top, big, 50, true);
    if (fall < 1) {
      g.save();
      g.globalAlpha = 1 - fall;
      kit.char(g, 'monster_dragon', { x: dragon + fall * 14, y: top + fall * 12, scale: 1.75, face: -1, t, recoil: hit * 1.3, flash: fall ? 0 : hit * 0.3 });
      g.restore();
    }
    if (k > 0) move.figure(g, k, t);
    else kit.char(g, kit.hero, { x: mix(X(0), X(3) + 6, at / 3), y: Y(0) + (Y(3) - Y(0)) * (at / 3) - lift, scale: big, face: 1, t, walk: at > 0 && at < 3 });
    move.effect(g, k, t);
    if (t > 3.9 && t < 5.2) paintSpoils(g, dragon, top, t - 3.9, 1.3);
    const c = ease(t, 4.3, 4.9);
    if (c > 0) {
      const y = mix(-20, top - 68, c);
      glow(g, X(3) + 6, y, 44, '#ffc038', 0.5 * c);
      stamp(g, CROWN, { '+': GOLD, '*': '#ff5b6e' }, X(3) + 6, y + Math.sin(t * 4) * 1.5, 3.6);
    }
  },

  roll(g, t, kit) {
    place(g, 'day', t, 158);
    const kinds = [null, 'dungeon', 'item', 'companion', 'dungeon', 'item'], X = (i) => 30 + i * 52, y = 192, tint = { dungeon: '#a34f52', item: '#3a62a8', companion: '#2b8570' };
    let at = 0, lift = 0;
    for (let i = 0; i < 4; i++) { const k = ease(t, 1.9 + i * 0.42, 2.25 + i * 0.42); at += k; lift += Math.sin(k * Math.PI) * 17; }
    kinds.forEach((kind, i) => {
      const x = X(i), lit = t > 1.4 && i > 0 && i <= 4, goal = lit && i === 4;
      const face = [[x - 20, y - 24], [x + 28, y - 24], [x + 21, y + 6], [x - 27, y + 6]];
      poly(g, INK, face.map(([a, b]) => [a, b + 11]));
      poly(g, '#3c3056', [[x - 27, y + 6], [x + 21, y + 6], [x + 21, y + 15], [x - 27, y + 15]]);
      poly(g, tint[kind] || '#8a6a3a', face, goal ? '#fff3b0' : lit ? GOLD : '#efe2c0');
      if (goal) { g.save(); g.globalAlpha = 0.35 + 0.25 * Math.sin(t * 7); poly(g, GOLD, face); g.restore(); }
      if (kind && Math.abs(at - i) > 0.35) { g.save(); g.translate(x, y - 9); kit.seal(g, kind); g.restore(); }
    });
    kit.char(g, kit.hero, { x: X(0) + at * 52, y: y - 4 - lift, scale: 1.8, face: 1, t, walk: at > 0 && at < 4 });
    for (const [i, x] of [96, 146].entries()) {
      const k = ramp(t, 0.35 + i * 0.12, 1.2 + i * 0.12), bounce = Math.abs(Math.cos(k * Math.PI * 2.5)) * (1 - k) ** 1.4 * 95;
      if (k > 0) die(g, x - (1 - k) * 70, 66 - bounce, k < 1 ? 1 + (Math.floor(t * 14 + i * 3) % 6) : 2, (1 - k) * -7);
    }
    if (t > 1.35) {
      word(g, '+40G', 208, 72 - 6 * ease(t, 1.35, 1.8), 30, '#ffe06e', pop(t, 1.35));
      if (t < 2.6) for (let i = 0; i < 12; i++) {
        const age = t - 1.35 - i * 0.02, a = -Math.PI * (0.12 + 0.76 * (i / 11));
        if (age > 0) coin(g, 121 + Math.cos(a) * age * 115, 66 + Math.sin(a) * age * 125 + age * age * 190, 4, t * 10 + i);
      }
    }
  },

  dungeon(g, t, kit) {
    place(g, 'day', t, 160);
    const floor = 196, foe = 184, won = t > 3.5, mine = '#ffb52e';
    const blows = [ramp(t, 0.6, 1.8), ramp(t, 1.9, 3.1)], k = t < 1.85 ? blows[0] : blows[1], hit = hurt(k), fall = ramp(t, 2.75, 3.25);
    g.save();
    g.translate(262, 176);
    g.scale(3.3, 3.3);
    fortress(g, 2, won ? mine : '#8d86a8', t);
    g.restore();
    if (won) { // the flag of the new owner goes up
      const up = ease(t, 3.6, 4.3), x = 262, y = mix(150, 98, up);
      box(g, INK, x - 2, y - 26, 4, 34); box(g, '#e8dcc0', x - 1, y - 25, 2, 32);
      poly(g, mine, [[x + 1, y - 25], [x + 25 + Math.sin(t * 7) * 2, y - 18], [x + 1, y - 9]], INK);
      glow(g, x, y + 20, 60, '#ffc038', 0.35 * (1 - ramp(t, 4.2, 5)));
    }
    const move = strike(kit, 'attack', 70, foe, floor, 2.2, 30, t > 1.85);
    if (fall < 1) {
      g.save();
      g.globalAlpha = 1 - fall;
      kit.char(g, 'monster_goblin', { x: foe + fall * 12, y: floor + fall * 4, scale: 2.2, face: -1, t, recoil: hit * 1.2, flash: fall ? 0 : hit * 0.3 });
      g.restore();
      lifeBar(g, foe, floor - 88, 1 - 0.5 * ramp(blows[0], CONTACT, CONTACT + 0.12) - 0.5 * ramp(blows[1], CONTACT, CONTACT + 0.12));
    }
    move.figure(g, k, t);
    move.effect(g, k, t);
    if (t > 2.9 && t < 4.2) paintSpoils(g, foe, floor, t - 2.9, 1.3);
    if (t > 3.7) { // the deed for half its price
      const s = pop(t, 3.7);
      g.save();
      g.translate(140, 62);
      g.scale(s, s);
      box(g, INK, -48, -34, 96, 68); box(g, '#f3dfae', -45, -31, 90, 62); box(g, mine, -45, -31, 90, 13); box(g, '#d9bd7e', -45, 27, 90, 4);
      g.save(); g.translate(-27, 5); g.scale(1.15, 1.15); kit.seal(g, 'dungeon'); g.restore();
      word(g, '120G', 17, -6, 17, '#d8c9a4');
      const cut = ramp(t, 4.1, 4.35);
      if (cut > 0) box(g, '#e0463c', -3, -7.5, 40 * cut, 3);
      word(g, '60G', 17, 13, 27, '#ffe06e', pop(t, 4.3));
      g.restore();
    }
  },

  fight(g, t, kit) {
    place(g, 'dusk', t, 108);
    const floor = 128, foe = 218, tap = 1.92, k = ramp(t, tap + 0.25, tap + 1.85), hit = hurt(k), done = ramp(k, CONTACT, CONTACT + 0.1);
    const move = strike(kit, kit.timed ? 'meteor' : 'fireball', 88, foe, floor, 1.8, 30, kit.timed);
    kit.char(g, 'monster_orc', { x: foe, y: floor, scale: 1.7, face: -1, t, recoil: hit * 1.4, flash: hit * 0.3 });
    lifeBar(g, foe, floor - 84, 1 - (kit.timed ? 0.7 : 0.4) * done);
    move.figure(g, k, t);
    move.effect(g, k, t);
    if (k > CONTACT) word(g, kit.timed ? '-35!' : '-28', foe - 58, floor - 70 - 6 * done, 38, kit.timed ? '#ffe06e' : '#ffffff', pop(k, CONTACT, 0.16));
    const keys = [['sword', '#6b3f93', 104], ['shield', '#2f6fa3', 160], ['star', '#a3532c', 216]], on = t > tap;
    box(g, INK, 32, 135, 256, 74); box(g, '#241a3c', 34, 137, 252, 70);
    if (kit.timed) {
      const x = 48, w = 224, y = 145, run = ramp(t, 0.5, 2.6), at = on ? ramp(tap, 0.5, 2.6) : run, gold = [0.6, 0.76], flash = on ? 1 - ramp(t, tap, tap + 0.5) : 0;
      box(g, '#5d4a80', x - 2, y - 2, w + 4, 15); box(g, '#0f0a1c', x, y, w, 11);
      box(g, '#ff944555', x, y, w * at, 11);
      if (flash) glow(g, x + w * 0.68, y + 5, 60, '#ffc038', 0.9 * flash);
      box(g, GOLD, x + w * gold[0], y, w * (gold[1] - gold[0]), 11); box(g, '#fff1ad', x + w * gold[0], y, w * (gold[1] - gold[0]), 3);
      box(g, INK, x + w * at - 3, y - 4, 6, 19); box(g, '#ffffff', x + w * at - 1.5, y - 3, 3, 17);
      if (on) word(g, '+%25', x + w * 0.68, y - 14, 25, '#ffe06e', pop(t, tap) * (1 - ramp(t, tap + 1.3, tap + 1.6)));
    }
    for (const [icon, color, x] of keys) {
      const mine = icon === 'star', press = mine && on ? 1 - ramp(t, tap, tap + 0.3) : 0, y = (kit.timed ? 184 : 172) + press * 3;
      if (mine && on) glow(g, x, y, 46, '#ffc038', 0.75 * (1 - ramp(t, tap + 0.2, tap + 1)));
      box(g, INK, x - 24, y - 17, 48, 36); box(g, mine && on ? '#ffd56a' : '#d9b98a', x - 22, y - 15, 44, 31); box(g, color, x - 20, y - 13, 40, 27); box(g, '#ffffff28', x - 20, y - 13, 40, 4);
      stamp(g, ICONS[icon], { '#': INK, '.': '#fff6dc', '+': '#ffc45a' }, x, y, 2.1);
    }
    const come = ease(t, 0.5, 1.4), leave = ease(t, tap + 0.5, tap + 1.1), y = (kit.timed ? 198 : 188) + (1 - come + leave) * 44 + (Math.abs(t - tap) < 0.12 ? -3 : 0);
    if (leave < 1) stamp(g, HAND, { '#': INK, '.': '#ffffff', '+': '#cfc6e4' }, 229 + (1 - come) * 26, y, 2.5);
  },

  council(g, t, kit) {
    place(g, 'night', t, 142);
    const floor = 180, left = ease(t, 1, 1.7) - ease(t, 3.5, 4.2), right = ease(t, 4.9, 5.6) - ease(t, 7.4, 8), side = right - left;
    const friend = kit.hero.startsWith('hero_ranger') ? 'hero_paladin' : 'hero_ranger', helping = left > 0.98, hindering = right > 0.98;
    glow(g, 160, 130, 120, '#7f9cff', 0.16);
    const beat = (t * 0.9) % 1, a = beat < 0.4 ? beat / 0.4 : 0, b = beat > 0.5 && beat < 0.9 ? (beat - 0.5) / 0.4 : 0;
    if (helping) shadowRing(g, 80, floor, 62, '#5af0a0', t);
    if (hindering) shadowRing(g, 244, floor, 62, '#ff5d55', t);
    kit.char(g, 'monster_troll', { x: 214, y: floor, scale: 1.85, face: -1, t, atk: b, recoil: helping && a > 0.4 ? 0.8 : 0 });
    kit.char(g, friend, { x: 108, y: floor, scale: 1.85, face: 1, t: t + 0.7, atk: a, recoil: hindering && b > 0.4 ? 0.8 : 0 });
    const x = 160 + side * 114, y = mix(214, floor + 3, Math.abs(side)), walk = Math.abs(side) > 0.02 && Math.abs(side) < 0.98;
    const face = helping || (walk && ((t > 3.4 && t < 4.3) || (t > 4.8 && t < 5.7))) ? 1 : hindering || walk ? -1 : 1;
    kit.char(g, kit.hero, { x, y, scale: 1.85, face, t, walk, atk: helping ? a : hindering ? b : 0 });
    if (!helping && !hindering) { if (walk) pointer(g, x, y - 78, t); else word(g, '?', x, y - 92, 40, '#ffe06e', 1 + 0.12 * Math.sin(t * 7)); }
    if (helping) {
      word(g, 'DESTEK', 82, 62, 38, '#7dffb4', pop(t, 1.7));
      for (let i = 0; i < 3; i++) { const u = clamp((t - 2.2 - i * 0.16) / 0.5); if (u > 0) coin(g, 64 + i * 18, 92 - Math.sin(u * Math.PI) * 18, 6.5, u < 1 ? t * 10 : 0); }
    }
    if (hindering) {
      word(g, 'KÖSTEK', 236, 74, 38, '#ff8a7d', pop(t, 5.6));
      for (let i = 0; i < 9; i++) { const u = (t * 1.1 + i / 9) % 1; g.globalAlpha = 1 - u; disc(g, 214 + Math.sin(i * 2.4) * 34, floor - 8 - u * 78, 3.8 * (1 - u) + 1, i % 2 ? '#ff5d55' : '#ffb04a'); }
      g.globalAlpha = 1;
    }
  },

  castle(g, t, kit) {
    place(g, 'day', t, 158);
    const floor = 194, level = 1 + [0.8, 1.45, 2.1, 2.75].filter((at) => t >= at).length, grown = level === 1 ? 9 : t - (0.15 + (level - 1) * 0.65);
    const toll = Math.round(20 * (1 + (level - 1) * 0.65) * (kit.castles ? (level === 5 ? 2.5 : level > 2 ? 2 : 1) : 1)), color = '#ffb52e', x = 196;
    const jump = grown < 0.35 ? Math.sin((grown / 0.35) * Math.PI) * 0.14 : 0;
    if (grown < 0.4) glow(g, x, 130, 90, '#ffc038', 0.6 * (1 - grown / 0.4));
    g.save();
    g.translate(x, 180);
    g.scale(3.1 * (1 - jump * 0.5), 3.1 * (1 + jump));
    fortress(g, kit.castles ? level : Math.min(2, level), color, t); // without castles in the room a deed stays small
    g.restore();
    kit.char(g, kit.hero, { x: 280, y: floor, scale: 1.9, face: -1, t, atk: t < 3.1 ? clamp(1 - grown / 0.5) : 0 });
    pointer(g, 284, floor - 82, t);
    if (t < 3.1 && grown < 0.4) for (let i = 0; i < 8; i++) { const a = -Math.PI * (i / 7), r = 12 + grown * 120; disc(g, 232 + Math.cos(a) * r, 160 + Math.sin(a) * r * 0.7, 2.6 * (1 - grown * 2.2) + 0.6, i % 2 ? '#fff2b0' : GOLD); }
    const rival = kit.hero.startsWith('hero_mage') ? 'hero_necromancer' : 'hero_mage', come = ease(t, 2.9, 4.1);
    kit.char(g, rival, { x: mix(-34, 92, come), y: floor, scale: 1.9, face: 1, t, walk: come > 0 && come < 1, recoil: t > 4.4 && t < 4.7 ? 0.9 : 0 });
    pay(g, t, 4.3, 5.7, [92, 150], [280, 150], 9);
    if (t > 4.35 && t < 6.6) word(g, `-${toll}G`, 70, 100 - 8 * ease(t, 4.35, 5.4), 28, '#ff8a7d', pop(t, 4.35));
    if (t > 5) word(g, `+${toll}G`, 276, 92 - 8 * ease(t, 5, 5.9), 28, '#8dffae', pop(t, 5));
    // its level, and what the next visitor pays
    for (let i = 0; i < 5; i++) { box(g, INK, 11 + i * 22, 50, 20, 9); box(g, i < level ? GOLD : '#4b3a63', 13 + i * 22, 52, 16, 5); }
    box(g, INK, 10, 10, 112, 36); box(g, '#38264f', 12, 12, 108, 32); box(g, '#ffffff14', 12, 12, 108, 5);
    coin(g, 30, 28, 8, 0);
    word(g, `${toll}G`, 76, 28, 32, '#ffe06e', 1 + (grown < 0.35 ? Math.sin((grown / 0.35) * Math.PI) * 0.3 : 0));
  }
};
const LENGTH = { goal: 6.8, roll: 5.2, dungeon: 6.4, fight: 5, council: 8.6, castle: 7 };
// the moment that tells the most, for players who asked their device for less motion
const STILL = { goal: 5.4, roll: 1.75, dungeon: 5.2, fight: 1.9, council: 2.8, castle: 5.2 };
const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
function die(g, x, y, n, turn) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  box(g, INK, -21, -21, 42, 42); box(g, '#c9a878', -19, -19, 38, 38); box(g, '#fff4da', -19, -19, 38, 33); box(g, '#ffffff', -19, -19, 38, 4);
  for (const [a, b] of PIPS[n]) box(g, '#5b1f3d', a * 10.5 - 3.6, b * 9.5 - 5.6, 7.2, 7.2);
  g.restore();
}

/** Paints the card `id` at t seconds. kit: { hero, goal, timed, castles, char, seal } */
export function paintRule(g, id, t, kit) {
  const length = LENGTH[id], at = ((t % length) + length) % length;
  g.save();
  PICTURES[id](g, at, kit);
  g.restore();
  const dark = Math.max(1 - at / 0.25, 1 - (length - at) / 0.3); // from the end back to the start without a jump
  if (dark > 0) { g.save(); g.globalAlpha = clamp(dark); box(g, '#120b20', 0, 0, W, H); g.restore(); }
}
export const pictureLength = (id) => LENGTH[id];

/** The cards for a room: a rule that is switched off is not taught. */
export function ruleCards(settings = {}) {
  const on = (id) => settings[id] !== false;
  return [
    { id: 'goal', title: 'Ejderhayı yen', text: 'Hedef seviyeye ulaş, sonra ejderhayı devir. Maç senin.' },
    { id: 'roll', title: 'Zar at', text: 'İki zarı at, ilerle. Çift gelirse altın kazanırsın.' },
    { id: 'dungeon', title: 'Zindanı fethet', text: 'Canavarı yenersen tapuyu yarı fiyata alırsın.' },
    on('timedStrike')
      ? { id: 'fight', title: 'Zamanında vur', text: 'İbre altın bölgedeyken hamleni seç, %25 güçlensin.' }
      : { id: 'fight', title: 'Hamleni seç', text: 'Her tur bir hamle seç: vur, savun ya da becerini kullan.' },
    { id: 'council', title: 'Dost mu, hain mi?', text: 'Rakip savaşırken yanında dur, altından pay al. Ya da canavara katıl.' },
    { id: 'castle', title: on('castles') ? 'Kaleni kur' : 'Mülkünü geliştir', text: on('castles') ? 'Zindanını geliştir, kaleye dönüşsün. Gelen rakip daha çok haraç öder.' : 'Geliştirdiğin mülke gelen rakip daha çok haraç öder.' }
  ];
}

/** The card that belongs to what is on the table right now */
export function cardFor(state, meId) {
  if (state?.status !== 'playing') return 'goal';
  if (state.activeCombat) return state.activeCombat.stage === 'BATTLE' ? 'fight' : 'council';
  if (state.currentPlayerId !== meId) return 'goal';
  return { PRE_ROLL: 'roll', TILE_CHOICE: 'dungeon', POST_ACTION: 'castle' }[state.phase] || 'goal';
}

// ---------- the book on the screen ----------
const KEY = 'zindanpoly.guide';
export function lessonSeen() { try { return localStorage.getItem(KEY) === '1'; } catch { return true; } }
function markSeen() { try { localStorage.setItem(KEY, '1'); } catch { /* private browser */ } }

export function createRuleBook(dialog, { onTurn = () => {} } = {}) {
  const find = (sel) => dialog.querySelector(sel);
  const canvas = find('canvas.rule-picture'), title = find('.rule-title'), text = find('.rule-text'), dots = find('.rule-dots');
  const prev = find('.rule-prev'), next = find('.rule-next'), close = find('.rule-close'), deck = find('.rule-deck'), details = find('.rule-details');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let cards = [], index = 0, kit = null, after = null, finish = '', since = 0, frame = 0;

  function draw(now) {
    frame = 0;
    if (!dialog.open || deck.hidden) return;
    const wide = Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio || 1));
    if (wide) {
      if (canvas.width !== wide) { canvas.width = wide; canvas.height = Math.round((wide * H) / W); }
      const g = canvas.getContext('2d'), id = cards[index].id;
      g.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
      paintRule(g, id, calm.matches ? STILL[id] : (now - since) / 1000, kit);
    }
    frame = requestAnimationFrame(draw);
  }
  function show(i) {
    index = Math.max(0, Math.min(cards.length - 1, i));
    const card = cards[index], last = index === cards.length - 1;
    title.textContent = card.title;
    text.textContent = card.text;
    canvas.setAttribute('aria-label', card.title);
    prev.disabled = index === 0;
    next.textContent = last ? finish : 'İleri';
    [...dots.children].forEach((d, j) => d.setAttribute('aria-current', String(j === index)));
    since = performance.now();
  }
  function turn(step) {
    if (index + step >= cards.length) return dialog.close();
    if (index + step < 0) return;
    onTurn();
    show(index + step);
  }
  function page(long) {
    deck.hidden = long;
    details.hidden = !long;
    close.hidden = long; // the long text has its own way back
    dialog.scrollTop = 0;
    if (!long) { since = performance.now(); if (!frame) frame = requestAnimationFrame(draw); }
  }

  /** then: called once the book is closed, however it is closed */
  function open({ at = 'goal', settings, hero, goal = 8, then = null }) {
    if (dialog.open) return;
    markSeen();
    cards = ruleCards(settings);
    kit = { hero, goal, timed: settings?.timedStrike !== false, castles: settings?.castles !== false, char: drawCharHD, seal: paintSeal };
    after = then;
    finish = then ? 'OYNA' : 'Tamam';
    close.textContent = then ? 'Geç' : '✕';
    close.classList.toggle('is-skip', Boolean(then));
    close.setAttribute('aria-label', then ? 'Kartları geç' : 'Kapat');
    dots.replaceChildren(...cards.map((card, i) => {
      const dot = document.createElement('button');
      dot.setAttribute('aria-label', card.title);
      dot.onclick = () => { onTurn(); show(i); };
      return dot;
    }));
    dialog.showModal();
    show(Math.max(0, cards.findIndex((c) => c.id === at)));
    page(false);
    next.focus({ preventScroll: true });
  }

  prev.onclick = () => turn(-1);
  next.onclick = () => turn(1);
  close.onclick = () => dialog.close();
  find('.rule-more').onclick = () => page(true);
  find('.rule-back').onclick = () => page(false);
  dialog.addEventListener('close', () => { const go = after; after = null; go?.(); });
  dialog.addEventListener('keydown', (e) => {
    if (deck.hidden) return;
    if (e.key === 'ArrowRight' && index < cards.length - 1) turn(1);
    if (e.key === 'ArrowLeft') turn(-1);
  });
  // a swipe turns the page, a tap on the picture goes on
  let from = null;
  deck.addEventListener('pointerdown', (e) => { from = { x: e.clientX, y: e.clientY }; });
  deck.addEventListener('pointercancel', () => { from = null; });
  deck.addEventListener('pointerup', (e) => {
    if (!from) return;
    const dx = e.clientX - from.x, dy = e.clientY - from.y;
    from = null;
    if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.3) { if (dx > 0 || index < cards.length - 1) turn(dx < 0 ? 1 : -1); }
    else if (e.target === canvas && Math.hypot(dx, dy) < 8 && index < cards.length - 1) turn(1);
  });
  return { open, close: () => { if (dialog.open) dialog.close(); } };
}
