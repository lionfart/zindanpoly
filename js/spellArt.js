// The spells of the heroes, painted from chunky glowing pixels that match the sprites.
// Everything is a function of time: t runs from 0 to 1 over one action, CONTACT is the moment of the blow.
// The floor is y = 0, up is negative. d is the direction the caster looks (1 or -1).
const TAU = Math.PI * 2;
const clamp = (x) => Math.max(0, Math.min(1, x));
const ramp = (x, a, b) => clamp((x - a) / (b - a));
const ease = (x, a, b) => { const k = ramp(x, a, b); return k * k * (3 - 2 * k); };
const mix = (a, b, f) => a + (b - a) * f;
// the same "random" number for the same piece in every frame
const rand = (i) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const alpha = (hex, a) => hex + Math.round(clamp(a) * 255).toString(16).padStart(2, '0');

export const PALETTE = {
  fire: ['#fffce6', '#ffe36e', '#ffae33', '#ff6d1c', '#d53512', '#7a1f18'],
  ice: ['#ffffff', '#dffaff', '#9cefff', '#52c9f5', '#2b86d6', '#1c4a94'],
  storm: ['#ffffff', '#e8efff', '#b7c9ff', '#7f9cff', '#5464e6', '#2f2f96'],
  holy: ['#fffff2', '#fff3b8', '#ffe071', '#ffc038', '#e88d1c', '#9a5410'],
  shadow: ['#fbeaff', '#e3b5ff', '#c07bff', '#8f45e0', '#5a2399', '#2c1052'],
  poison: ['#f7ffd8', '#d6ff7e', '#9dee3f', '#5cc22c', '#2f8630', '#16492b'],
  nature: ['#f6ffdc', '#d2ff9a', '#93ee6c', '#4ec95e', '#23925a', '#135244'],
  arcane: ['#ffffff', '#dcecff', '#9cc6ff', '#5e95ff', '#4a5cea', '#312f9c'],
  sound: ['#ffffff', '#ffe0f6', '#ffa6e2', '#ff6dcb', '#c546b8', '#6d2a7e'],
  steel: ['#ffffff', '#fff3cf', '#ffd98a', '#ffab4a', '#d9682c', '#7c3422']
};
export const elementOf = (style) => ({
  fireball: 'fire', meteor: 'fire', rage: 'fire', ice_lance: 'ice', shield: 'ice', thunder: 'storm', smite: 'holy', heal: 'holy', hammer: 'holy',
  drain: 'shadow', skull: 'shadow', poison: 'poison', venom: 'poison', thorn: 'nature', regrowth: 'nature', arcane: 'arcane', chord: 'sound'
}[style] || 'steel');
/** The element of a monster's own attack, read from the colour it is painted in */
export function elementOfColor(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(String(hex).slice(i, i + 2), 16));
  if (!(r >= 0)) return 'steel';
  if (b > r && b > 170) return r > 150 ? 'shadow' : 'ice';
  if (b > g && r > g && b > 120) return 'shadow';
  if (g > r && g > b) return 'poison';
  return r > 200 && g < 150 ? 'fire' : 'steel';
}

// ---------- brushes ----------

/** A filled circle made of rows of pixels */
export function disc(g, x, y, r, color, p = 1.6) {
  if (r < p * 0.5) return;
  g.fillStyle = color;
  const n = Math.max(1, Math.round(r / p));
  for (let j = -n; j < n; j++) {
    const yy = (j + 0.5) * p, w = Math.max(1, Math.round(Math.sqrt(Math.max(0, r * r - yy * yy)) / p)) * p;
    g.fillRect(x - w, y + j * p, w * 2, p + 0.12);
  }
}
export function glow(g, x, y, r, color, a = 1) {
  if (r <= 0 || a <= 0) return;
  const mode = g.globalCompositeOperation, fill = g.createRadialGradient(x, y, 0, x, y, r);
  fill.addColorStop(0, alpha(color, a));
  fill.addColorStop(0.35, alpha(color, a * 0.42));
  fill.addColorStop(1, color + '00');
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = fill;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.globalCompositeOperation = mode;
}
function dot(g, x, y, s, color) { g.fillStyle = color; g.fillRect(x - s / 2, y - s / 2, s, s); }
function line(g, color, width, pts) {
  g.strokeStyle = color; g.lineWidth = width;
  g.beginPath();
  for (const [x, y] of pts) g.lineTo(x, y);
  g.stroke();
}
function poly(g, color, pts) {
  g.fillStyle = color;
  g.beginPath();
  for (const [x, y] of pts) g.lineTo(x, y);
  g.fill();
}
/** A ring of single pixels, flat on the floor when squash is small */
function ring(g, x, y, r, color, size = 1.8, squash = 1) {
  const n = Math.max(10, Math.round(r * 1.5));
  for (let i = 0; i < n; i++) dot(g, x + Math.cos((i / n) * TAU) * r, y + Math.sin((i / n) * TAU) * r * squash, size, color);
}
/** A thin wave of light running outward */
function wave(g, x, y, r, color, width, squash = 1) {
  const mode = g.globalCompositeOperation, keep = g.globalAlpha;
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = color;
  for (const [w, k] of [[width * 3, 0.25], [width, 0.8]]) {
    g.globalAlpha = keep * k; g.lineWidth = w;
    g.beginPath(); g.ellipse(x, y, r, r * squash, 0, 0, TAU); g.stroke();
  }
  g.globalCompositeOperation = mode; g.globalAlpha = keep;
}
/** A crystal: two lit faces and a dark one. a: heading */
function crystal(g, x, y, length, width, a, C) {
  const c = Math.cos(a), s = Math.sin(a), at = (u, v) => [x + c * u - s * v, y + s * u + c * v];
  poly(g, C[4], [at(length, 0), at(length * 0.1, width), at(-length * 0.55, 0), at(length * 0.1, -width)]);
  poly(g, C[2], [at(length, 0), at(length * 0.1, -width), at(-length * 0.55, 0), at(length * 0.12, width * 0.15)]);
  poly(g, C[0], [at(length * 0.86, 0), at(length * 0.12, -width * 0.5), at(-length * 0.2, -width * 0.1)]);
}
const SKULL = ['.11111.', '1111111', '1001001', '1001001', '1110111', '.11111.', '.10101.'];
function skull(g, x, y, p, C) {
  SKULL.forEach((row, j) => [...row].forEach((v, i) => { if (v !== '.') { g.fillStyle = v === '1' ? (j < 2 ? C[0] : C[1]) : C[5]; g.fillRect(x + (i - 3.5) * p, y + (j - 3.5) * p, p + 0.1, p + 0.1); } }));
}

// ---------- things that fly ----------

/** A ball of fire along the path at(u): white core, licking tail, embers that fall behind */
function comet(g, at, u, r, t, C) {
  const [x, y] = at(u);
  glow(g, x, y, r * 4.6, C[3], 0.8);
  for (let j = 24; j > 0; j--) {
    const q = u - j * 0.021;
    if (q < 0) continue;
    const [a, b] = at(q), k = 1 - j / 25, w = rand(j) * TAU + t * 34, off = (1 - k) * r;
    g.globalAlpha = Math.min(1, k * 1.7);
    disc(g, a + Math.cos(w) * off * 0.4, b + Math.sin(w) * off * 0.75 - (1 - k) * 5, r * (0.2 + 0.72 * k), C[Math.min(5, 2 + Math.floor((1 - k) * 4))]);
  }
  g.globalAlpha = 1;
  for (let j = 0; j < 9; j++) {
    const born = u - 0.08 - j * 0.07;
    if (born < 0) continue;
    const [a, b] = at(born), age = u - born;
    dot(g, a + (rand(j) - 0.5) * 12, b + age * age * 90 - age * 16, 2.2 * (1 - age), C[1 + (j % 3)]);
  }
  const beat = 1 + 0.08 * Math.sin(t * 90);
  disc(g, x, y, r * beat, C[3]);
  disc(g, x, y, r * 0.78 * beat, C[2]);
  disc(g, x, y, r * 0.54, C[1]);
  disc(g, x, y, r * 0.3, C[0]);
}

function bolt(g, x, top, bottom, seed, width, C, a) {
  const n = 13, pts = Array.from({ length: n + 1 }, (_, i) => [x + (i === n ? 0 : (rand(seed + i * 3.1) - 0.5) * 24 * (1 - (i / n) * 0.55)), mix(top, bottom, i / n)]);
  g.save();
  g.lineJoin = 'bevel';
  g.globalCompositeOperation = 'lighter';
  for (const [w, color, k] of [[width * 5.5, C[3], 0.22], [width * 2.6, C[3], 0.5]]) { g.globalAlpha = a * k; line(g, color, w, pts); }
  for (let j = 0; j < 4; j++) { // branches
    const i = 2 + Math.floor(rand(seed + j * 7.7) * (n - 5)), side = rand(seed + j) > 0.5 ? 1 : -1, b = [pts[i]];
    for (let k = 1; k < 5; k++) b.push([b[k - 1][0] + side * (4 + rand(seed + j * 5 + k) * 9), b[k - 1][1] + 5 + rand(seed + j * 3 + k) * 8]);
    g.globalAlpha = a * 0.5; line(g, C[3], width * 1.5, b);
    g.globalAlpha = a; line(g, C[1], width * 0.55, b);
  }
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = a;
  line(g, C[1], width, pts);
  line(g, C[0], width * 0.5, pts);
  g.restore();
}

/** What crosses the field before the blow lands, and what falls from the sky around it. */
export function paintSpell(g, m, tx, t, { from: [x0, y0], release, contact, height: h }) {
  const { style, dir: d } = m, C = PALETTE[elementOf(style)], y1 = -h, f = ramp(t, release, contact);
  g.save();
  // the hand gathers light first
  if (t < release) {
    const k = t / release;
    glow(g, x0, y0, 8 + 22 * k, C[3], 0.8 * k);
    for (let j = 0; j < 10; j++) {
      const q = (t * 3.4 + j * 0.13) % 1, a = j * 2.4 + t * 5, r = (1 - q) * 22;
      dot(g, x0 + Math.cos(a) * r, y0 + Math.sin(a) * r, 1 + 1.6 * q, C[j % 3]);
    }
    disc(g, x0, y0, 1 + 4 * k, C[1]);
    disc(g, x0, y0, 0.5 + 2.2 * k, C[0]);
  }
  if (style === 'meteor') {
    // six stones; the third one is the blow itself
    [[-0.19, -30], [-0.1, 20], [0, 0], [0.07, -15], [0.13, 27], [0.2, -34]].forEach(([wait, off], i) => {
      const land = contact + wait, k = ramp(t, land - 0.21, land), ground = i === 2 ? y1 : -2, X = tx + off;
      if (k > 0 && k < 1) comet(g, (u) => [mix(X - d * 62, X, u), mix(ground - 118, ground, u)], k, i === 2 ? 9 : 5 + rand(i) * 2, t, C);
      const v = ramp(t, land, land + 0.24);
      if (i !== 2 && v > 0 && v < 1) paintImpact(g, X, -3, v, 'fire', { power: 0.55, seed: i * 9 });
    });
  } else if (style === 'thunder') {
    if (t > release && t < contact - 0.02) bolt(g, tx, -132, -6, Math.floor(t * 46), 0.9, C, 0.34 + 0.3 * f); // feelers
    const k = ramp(t, contact - 0.03, contact + 0.2);
    if (k > 0 && k < 1) {
      const a = Math.min(1, (1 - k) * 1.9);
      bolt(g, tx, -140, -1, 5 + Math.floor(k * 5), 3.4, C, a);
      bolt(g, tx + 5, -140, -1, 60 + Math.floor(k * 5), 1.7, C, a * 0.7);
      glow(g, tx, -2, 46, C[2], a * 0.8);
      for (let j = 0; j < 7; j++) { // it runs along the floor
        const side = j % 2 ? 1 : -1, r = 8 + k * (26 + rand(j) * 26), z = (rand(j + 4) - 0.5) * 7;
        line(g, alpha(C[1], a), 1.3, [[tx + side * r * 0.4, z], [tx + side * r * 0.7, z - 3 + rand(j + Math.floor(t * 40)) * 6], [tx + side * r, z]]);
      }
    }
  } else if (style === 'smite') {
    // a blade of light comes down on the enemy
    const k = ramp(t, release + 0.02, contact), fade = 1 - ramp(t, contact + 0.06, contact + 0.34);
    if (k > 0 && fade > 0) {
      const tip = mix(-150, -2, k * k * k), a = Math.min(1, k * 2.5) * fade;
      g.globalAlpha = a;
      const fall = g.createLinearGradient(0, -150, 0, 0);
      fall.addColorStop(0, C[2] + '00'); fall.addColorStop(0.6, alpha(C[2], 0.34)); fall.addColorStop(1, alpha(C[1], 0.6));
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = fall; g.fillRect(tx - 15, -150, 30, 150);
      g.fillStyle = fall; g.fillRect(tx - 7, -150, 14, 150);
      g.globalCompositeOperation = 'source-over';
      glow(g, tx, tip - 20, 40, C[3], 0.7);
      poly(g, C[3], [[tx, tip], [tx + 6, tip - 10], [tx + 6, tip - 52], [tx - 6, tip - 52], [tx - 6, tip - 10]]);
      poly(g, C[0], [[tx, tip - 2], [tx + 3, tip - 11], [tx + 3, tip - 52], [tx - 3, tip - 52], [tx - 3, tip - 11]]);
      g.fillStyle = C[4]; g.fillRect(tx - 14, tip - 56, 28, 5); g.fillStyle = C[2]; g.fillRect(tx - 14, tip - 57, 28, 3);
      g.fillStyle = C[4]; g.fillRect(tx - 2.5, tip - 68, 5, 12); disc(g, tx, tip - 70, 4, C[1]);
    }
  } else if (f > 0 && f < 1) {
    const arc = style === 'ice_lance' ? 3 : 12, at = (u) => [mix(x0, tx, u), mix(y0, y1, u) - Math.sin(Math.PI * u) * arc];
    const [x, y] = at(f);
    if (style === 'fireball') comet(g, at, f, 9.5, t, C);
    else if (style === 'ice_lance') {
      const a = Math.atan2(at(Math.min(1, f + 0.03))[1] - y, at(Math.min(1, f + 0.03))[0] - x);
      glow(g, x - d * 8, y, 34, C[3], 0.7);
      for (let j = 1; j < 18; j++) { // frozen breath behind it
        const q = f - j * 0.028;
        if (q < 0) continue;
        const [p, w] = at(q);
        g.globalAlpha = 1 - j / 18;
        dot(g, p, w + Math.sin(j * 5 + t * 30) * j * 0.42, 3.2 - j * 0.12, C[j % 4]);
      }
      g.globalAlpha = 1;
      crystal(g, x - d * 6, y, 25, 6.4, a, C);
      for (const s of [-1, 1]) crystal(g, x - d * 18, y + s * 5, 10, 3, a + s * 0.5 * d, C);
    } else if (style === 'drain' || style === 'skull') {
      glow(g, x, y, 34, C[3], 0.75);
      for (let j = 14; j > 0; j--) {
        const q = f - j * 0.026;
        if (q < 0) continue;
        const [p, w] = at(q), k = 1 - j / 15;
        g.globalAlpha = k;
        disc(g, p, w + Math.sin(j * 1.3 + t * 26) * (1 - k) * 9, 1.6 + 6.5 * k, C[Math.min(5, 2 + Math.floor((1 - k) * 4))]);
      }
      g.globalAlpha = 1;
      disc(g, x, y, 10.5, C[3]);
      skull(g, x, y - 1 + Math.sin(t * 40), 2.3, C);
    } else { // arcane: a star with two rings turning around it
      comet(g, at, f, 7, t, C);
      for (const s of [1, -1]) for (let j = 0; j < 14; j++) {
        const a = (j / 14) * TAU + t * 14 * s, r = 13;
        dot(g, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.42 + Math.cos(a) * s * 5, 1.7, C[j % 2]);
      }
    }
  }
  if (style === 'drain' && t >= contact) { // the life comes back to whoever took it
    for (let j = 0; j < 9; j++) {
      const s = ramp(t, contact + j * 0.022, 0.86 + j * 0.014);
      if (s <= 0 || s >= 1) continue;
      const x = mix(tx, x0, s), y = mix(y1, y0, s) - Math.sin(s * Math.PI) * (12 + (j % 4) * 9);
      glow(g, x, y, 11, C[3], 0.6);
      disc(g, x, y, 3.2 - s * 1.4, C[j % 2]);
    }
  }
  g.restore();
}

// ---------- the blow ----------

/** v 0..1 after contact, at the point that was hit */
export function paintImpact(g, x, y, v, element, { power = 1, seed = 0, floor = null } = {}) {
  if (v <= 0 || v >= 1) return;
  const C = PALETTE[element], out = 1 - (1 - v) ** 3, k = power;
  g.save();
  glow(g, x, y, (34 + 34 * out) * k, C[3], 0.85 * (1 - v) ** 1.5);
  // the flash
  if (v < 0.22) {
    const q = v / 0.22;
    g.globalAlpha = 0.85;
    disc(g, x, y, (6 + 11 * q) * k, C[1]);
    disc(g, x, y, (4 + 8 * q) * k * (1 - q * 0.5), C[0]);
  }
  g.globalAlpha = (1 - v) ** 0.8;
  const quick = clamp(1 - v * 1.7);
  if (quick > 0) {
    wave(g, x, y, (8 + 34 * out) * k, C[2], 2.2 * quick + 0.3);
    if (floor !== null) wave(g, x, floor, (12 + 50 * out) * k, C[2], 2.6 * quick + 0.3, 0.2);
  }
  const n = Math.round(12 + 7 * k);
  for (let j = 0; j < n; j++) {
    const r1 = rand(j + seed), r2 = rand(j * 3 + seed + 1), a = (j / n) * TAU + r1 * 0.7, far = (12 + 40 * r2) * k * out;
    const X = x + Math.cos(a) * far, Y = y + Math.sin(a) * far * 0.9;
    if (element === 'fire') {
      const s = (7.5 * r1 + 3.5) * k * (1 - v) ** 0.7;
      disc(g, X, Y - v * 14, s, C[Math.min(5, 1 + Math.floor(v * 5 + r2))]);
      if (j % 2) disc(g, X, Y - v * 14, s * 0.5, C[Math.min(4, Math.floor(v * 4))]);
    } else if (element === 'ice') {
      crystal(g, X, Y + v * v * 22, (6 + 8 * r1) * (1 - v * 0.6), 2.6, a + v * 3 * (r2 - 0.5), C);
    } else if (element === 'storm') {
      const b = a + (rand(j + Math.floor(v * 12)) - 0.5) * 0.8;
      line(g, C[j % 3], 1.8 * (1 - v) + 0.4, [[x + Math.cos(a) * far * 0.35, y + Math.sin(a) * far * 0.35], [x + Math.cos(b) * far * 0.7, y + Math.sin(b) * far * 0.7], [X, Y]]);
    } else if (element === 'holy') {
      line(g, C[j % 2 ? 2 : 1], 2.8 * (1 - v) + 0.3, [[x + Math.cos(a) * far * 0.3, y + Math.sin(a) * far * 0.3], [X, Y]]);
    } else if (element === 'shadow') {
      const w = a + v * 2.4, s = far * (1 - v * 0.45);
      disc(g, x + Math.cos(w) * s, y + Math.sin(w) * s * 0.85, (1.5 + 4.5 * r1) * (1 - v), C[1 + (j % 4)]);
    } else if (element === 'poison') {
      const rise = v * (16 + 26 * r1);
      disc(g, X, Y - rise, (1.6 + 4.4 * r2) * (1 - v * 0.7), C[1 + (j % 4)]);
      dot(g, X - 1.4, Y - rise - 1.4, 1.3 * (1 - v), C[0]);
    } else if (element === 'nature') {
      const w = Math.sin(v * 12 + j) * 5, L = 3.6 * (1 - v * 0.4);
      poly(g, C[1 + (j % 4)], [[X + w - L, Y + v * 12], [X + w, Y + v * 12 - L * 0.55], [X + w + L, Y + v * 12], [X + w, Y + v * 12 + L * 0.55]]);
    } else if (element === 'arcane' || element === 'sound') {
      const s = 3.4 * (1 - v);
      dot(g, X, Y, s, C[j % 3]); dot(g, X, Y, s * 0.4, C[0]);
      if (j % 2) { g.fillStyle = C[1]; g.fillRect(X - s * 1.5, Y - 0.4, s * 3, 0.9); g.fillRect(X - 0.4, Y - s * 1.5, 0.9, s * 3); }
    } else { // steel: sparks that fly and fall
      const fallen = v * v * 26, tail = Math.max(2, (1 - v) * 13);
      line(g, C[j % 4], 2.1 * (1 - v) + 0.5, [[X, Y + fallen], [X - Math.cos(a) * tail, Y + fallen - Math.sin(a) * tail - v * 5]]);
    }
  }
  g.restore();
}

// ---------- what a hero calls down on friends ----------

export function paintBlessing(g, style, t) {
  const C = PALETTE[elementOf(style === 'defend' ? 'arcane' : style)], grow = ease(t, 0, 0.26);
  g.save();
  const base = g.globalAlpha;
  ring(g, 0, 0, 24 * grow, C[2], 2, 0.22);
  if (style === 'shield' || style === 'defend') {
    const R = 30 * grow, y = -23, pulse = 0.5 + 0.5 * Math.sin(t * 16);
    glow(g, 0, y, R * 1.7, C[3], 0.3 + 0.12 * pulse);
    // a dome of plates with light running over them
    for (let j = 0; j < 7; j++) for (let i = 0; i < 9; i++) {
      const v = (j - 3) / 3.4, w = Math.sqrt(1 - v * v), u = ((i + (j % 2) * 0.5) / 9) * 2 - 0.94;
      if (Math.abs(u) > 1) continue;
      const X = u * w * R, Y = y + v * R, lit = clamp(1 - Math.abs(u * 0.7 + v * 0.5 - (t * 3.4 - 1.5)) * 2.2);
      const s = R * 0.125, edge = Math.hypot(u * w, v);
      poly(g, alpha(C[lit > 0.55 ? 0 : 2], (0.08 + 0.4 * lit + 0.32 * edge ** 5) * grow), [[X - s, Y], [X - s / 2, Y - s], [X + s / 2, Y - s], [X + s, Y], [X + s / 2, Y + s], [X - s / 2, Y + s]]);
    }
    wave(g, 0, y, R, C[1], 1.2);
    if (style === 'shield') for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + t * 2.2, X = Math.cos(a) * R * 1.12, up = Math.sin(a) * R * 0.3;
      crystal(g, X, -8 + up * 0.5, 13 * grow, 4.2, -Math.PI / 2 + Math.cos(a) * 0.28, C);
    }
  } else if (style === 'heal') {
    const a = Math.sin(Math.PI * ramp(t, 0.02, 0.98)) ** 0.6, beam = g.createLinearGradient(-22, 0, 22, 0);
    for (const [at, k] of [[0, 0], [0.3, 0.34], [0.5, 0.6], [0.7, 0.34], [1, 0]]) beam.addColorStop(at, alpha(C[2], k * a));
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = beam; g.fillRect(-22, -86, 44, 86);
    g.restore();
    glow(g, 0, -24, 40, C[3], 0.5 * a);
    for (let j = 0; j < 12; j++) {
      const q = (t * 1.25 + j / 12) % 1, X = (rand(j) - 0.5) * 44 + Math.sin(q * 7 + j) * 3, Y = -q * 74, s = (2.2 + rand(j + 5) * 2.6) * Math.sin(q * Math.PI);
      g.fillStyle = C[j % 3];
      g.fillRect(X - s * 1.5, Y - s * 0.5, s * 3, s); g.fillRect(X - s * 0.5, Y - s * 1.5, s, s * 3);
    }
  } else {
    for (let j = 0; j < 26; j++) { // leaves winding up around the hero
      const q = (t * 1.15 + j / 26) % 1, a = j * 0.95 + q * 7, X = Math.sin(a) * (25 - q * 7), Y = -q * 66, s = 4 * Math.sin(q * Math.PI);
      g.globalAlpha = base * (Math.cos(a) < 0 ? 0.45 : 1);
      poly(g, C[1 + (j % 4)], [[X - s, Y], [X, Y - s * 0.6], [X + s, Y - s * 0.4], [X, Y + s * 0.5]]);
    }
    g.globalAlpha = base;
    glow(g, 0, -22, 36, C[3], 0.4);
  }
  g.restore();
}

/** The path of a blade: a crescent that is thick in the middle, with a hot inner edge and a wide shine. */
export function paintSlash(g, pts, C, size = 1) {
  if (pts.length < 3) return;
  const edge = (grow) => {
    const a = [], b = [];
    pts.forEach(([x, y], i) => {
      const [px, py] = pts[Math.max(0, i - 1)], [nx, ny] = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(nx - px, ny - py) || 1;
      const q = i / (pts.length - 1), w = Math.sin(Math.PI * q ** 0.7) * 5.4 * size * grow + 0.2, ux = -(ny - py) / L, uy = (nx - px) / L;
      a.push([x + ux * w, y + uy * w]); b.unshift([x - ux * w * 0.35, y - uy * w * 0.35]);
    });
    return [...a, ...b];
  };
  g.save();
  g.globalCompositeOperation = 'lighter';
  const keep = g.globalAlpha;
  g.globalAlpha = keep * 0.3; poly(g, C[3], edge(2.3));
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = keep; poly(g, C[3], edge(1.12)); poly(g, C[1], edge(0.72)); poly(g, C[0], edge(0.38));
  g.restore();
}

/** Gold and cards jump out of the fallen monster, bounce and glitter. t in seconds. */
export function paintSpoils(g, x, floor, t, life) {
  t *= 1.3; life *= 1.3; // heavy coins: they are down before the scene ends
  const fade = 1 - ramp(t, life - 0.22, life), fall = 620;
  g.save();
  g.globalAlpha *= fade;
  for (let j = 0; j < 26; j++) {
    const card = j % 9 === 4, born = rand(j + 2) * 0.12, age = t - born;
    if (age <= 0) continue;
    const vx = (rand(j) - 0.5) * 170, vy = 105 + rand(j + 40) * 125, H = 22 + rand(j + 9) * 10;
    // height over the floor, with two bounces
    let h = H + vy * age - (fall * age * age) / 2, v = vy, start = 0;
    const land = (vy + Math.sqrt(vy * vy + 2 * fall * H)) / fall;
    if (age > land) { start = land; v = 84; h = v * (age - start) - (fall * (age - start) ** 2) / 2; const next = (2 * v) / fall; if (age - start > next) h = Math.max(0, 24 * (age - start - next) - (fall * (age - start - next) ** 2) / 2); }
    const slow = age > land ? land + (age - land) * 0.35 : age, X = x + vx * slow, Y = floor - 3 - Math.max(0, h);
    if (card) {
      const w = 5.5 * Math.abs(Math.cos(age * 9 + j)) + 0.8;
      g.fillStyle = '#ffe08a'; g.fillRect(X - w - 1, Y - 8, w * 2 + 2, 16);
      g.fillStyle = '#4a2f78'; g.fillRect(X - w, Y - 7, w * 2, 14);
      g.fillStyle = '#d8a8ff'; g.fillRect(X - w * 0.4, Y - 2, w * 0.8, 4);
    } else {
      const w = 0.9 + 3 * Math.abs(Math.cos(age * (13 + (j % 5)) + j));
      g.fillStyle = '#9c4f0e'; g.fillRect(X - w, Y - 3, w * 2, 7.4);
      g.fillStyle = '#ffc42e'; g.fillRect(X - w, Y - 4, w * 2, 6.6);
      g.fillStyle = '#fff2a8'; g.fillRect(X - w, Y - 4, Math.max(1, w * 0.7), 2.4);
    }
    const gleam = Math.sin(age * 17 + j * 2);
    if (gleam > 0.72) { const s = (gleam - 0.72) * 17; g.fillStyle = '#fffbe0'; g.fillRect(X - s, Y - 4.5, s * 2, 0.9); g.fillRect(X - 0.45, Y - 4 - s, 0.9, s * 2); }
  }
  g.restore();
}
