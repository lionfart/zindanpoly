// Geometry of the board diorama: the winding track, voxel terrain, scenery and buildings.
// Everything is generated; there are no model files.
import { rgb, noise, seeded, clamp, mix } from './gl.js';

const GOLD = '#f6bd4b', WOOD = '#8a5a3a', DARKWOOD = '#5b3828', FIRE = '#ff9a3c', INK = '#1a1428';

// ---------- mesh builder ----------
export const STRIDE = 24; // pos f32x3 | normal i8x4 | colour u8x4 (a = glow) | anim u8x4 (kind, phase, amount, -)
export const ANIM = { none: 0, sway: 1, flag: 2, bob: 3, flicker: 4, spin: 5 };

export class Mesh {
  constructor(quads = 4096) {
    this.buf = new ArrayBuffer(quads * 4 * STRIDE);
    this.view();
    this.n = 0;
    this.idx = [];
    this.at(0, 0, 0);
    this.anim = [0, 0, 0, 0];
  }
  view() {
    this.f = new Float32Array(this.buf);
    this.b = new Uint8Array(this.buf);
    this.s = new Int8Array(this.buf);
  }
  // local frame for the calls that follow: position, heading, scale
  at(x, y, z, yaw = 0, k = 1) {
    this.ox = x; this.oy = y; this.oz = z; this.k = k;
    this.c = Math.cos(yaw); this.sn = Math.sin(yaw);
    return this;
  }
  vert(x, y, z, nx, ny, nz, col, glow) {
    if ((this.n + 1) * STRIDE > this.buf.byteLength) {
      const next = new ArrayBuffer(this.buf.byteLength * 2);
      new Uint8Array(next).set(this.b);
      this.buf = next;
      this.view();
    }
    const i = this.n * STRIDE, o = i / 4, { c, sn, k } = this;
    this.f[o] = this.ox + (x * c + z * sn) * k;
    this.f[o + 1] = this.oy + y * k;
    this.f[o + 2] = this.oz + (z * c - x * sn) * k;
    this.s[i + 12] = Math.round((nx * c + nz * sn) * 127);
    this.s[i + 13] = Math.round(ny * 127);
    this.s[i + 14] = Math.round((nz * c - nx * sn) * 127);
    this.b[i + 16] = col[0]; this.b[i + 17] = col[1]; this.b[i + 18] = col[2]; this.b[i + 19] = Math.round(glow * 255);
    this.b[i + 20] = this.anim[0]; this.b[i + 21] = this.anim[1]; this.b[i + 22] = this.anim[2];
    return this.n++;
  }
  // corners counter-clockwise seen from outside; shade = per-corner multipliers
  quad(p, col, glow = 0, shade = null, n = null) {
    if (!n) {
      const ux = p[1][0] - p[0][0], uy = p[1][1] - p[0][1], uz = p[1][2] - p[0][2];
      const last = p[p.length - 1];
      const vx = last[0] - p[0][0], vy = last[1] - p[0][1], vz = last[2] - p[0][2];
      n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      const l = Math.hypot(...n) || 1;
      n = n.map((v) => v / l);
    }
    const v = p.map((q, i) => this.vert(q[0], q[1], q[2], n[0], n[1], n[2], shade ? col.map((c) => clamp(c * shade[i], 0, 255)) : col, glow));
    this.idx.push(v[0], v[1], v[2]);
    if (v.length === 4) this.idx.push(v[0], v[2], v[3]);
  }
  // box standing on y, centred on x/z
  box(x, y, z, w, h, d, hex, glow = 0, taper = 1) {
    const c = typeof hex === 'string' ? rgb(hex) : hex;
    const a = w / 2, b = d / 2, u = a * taper, v = b * taper, t = y + h;
    const foot = [0.74, 0.74, 1.04, 1.04], flat = glow ? null : foot;
    this.quad([[x - u, t, z + v], [x + u, t, z + v], [x + u, t, z - v], [x - u, t, z - v]], c, glow);
    this.quad([[x - a, y, z + b], [x + a, y, z + b], [x + u, t, z + v], [x - u, t, z + v]], c, glow, flat);
    this.quad([[x + a, y, z - b], [x - a, y, z - b], [x - u, t, z - v], [x + u, t, z - v]], c, glow, flat);
    this.quad([[x + a, y, z + b], [x + a, y, z - b], [x + u, t, z - v], [x + u, t, z + v]], c, glow, flat);
    this.quad([[x - a, y, z - b], [x - a, y, z + b], [x - u, t, z + v], [x - u, t, z - v]], c, glow, flat);
    return this;
  }
  // n-sided prism / cone
  drum(x, y, z, r, h, sides, hex, { glow = 0, top = r, cap = null, turn = 0, capGlow = glow } = {}) {
    const c = rgb(hex), k = cap ? rgb(cap) : c;
    const at = (i, q, yy) => {
      const a = turn + (i / sides) * Math.PI * 2;
      return [x + Math.sin(a) * q, yy, z + Math.cos(a) * q];
    };
    for (let i = 0; i < sides; i++) {
      if (top > 0.001) {
        this.quad([at(i, r, y), at(i + 1, r, y), at(i + 1, top, y + h), at(i, top, y + h)], c, glow, glow ? null : [0.78, 0.78, 1.04, 1.04]);
        this.quad([[x, y + h, z], at(i, top, y + h), at(i + 1, top, y + h)], k, capGlow, null, [0, 1, 0]);
      } else this.quad([at(i, r, y), at(i + 1, r, y), [x, y + h, z]], c, glow, glow ? null : [0.82, 0.82, 1.12]);
    }
    return this;
  }
  gem(x, y, z, r, h, hex, glow = 0.5, sides = 6) {
    const c = rgb(hex), hi = c.map((v) => mix(v, 255, 0.35));
    const at = (i) => [x + Math.sin((i / sides) * Math.PI * 2) * r, y + h * 0.45, z + Math.cos((i / sides) * Math.PI * 2) * r];
    for (let i = 0; i < sides; i++) {
      this.quad([at(i), at(i + 1), [x, y + h, z]], i % 2 ? hi : c, glow);
      this.quad([at(i + 1), at(i), [x, y, z]], c, glow * 0.8);
    }
    return this;
  }
  // gabled roof: ridge along x
  gable(x, y, z, w, h, d, hex, over = 0.08) {
    const c = rgb(hex), a = w / 2 + over, b = d / 2 + over, t = y + h;
    this.quad([[x - a, y, z + b], [x + a, y, z + b], [x + a, t, z], [x - a, t, z]], c, 0, [0.8, 0.8, 1.1, 1.1]);
    this.quad([[x + a, y, z - b], [x - a, y, z - b], [x - a, t, z], [x + a, t, z]], c, 0, [0.8, 0.8, 1.1, 1.1]);
    const e = c.map((v) => v * 0.72);
    this.quad([[x + a, y, z + b], [x + a, y, z - b], [x + a, t, z]], e);
    this.quad([[x - a, y, z - b], [x - a, y, z + b], [x - a, t, z]], e);
    return this;
  }
  moving(kind, phase = 0, amount = 128) {
    this.anim = [ANIM[kind], Math.round(phase * 255) & 255, Math.round(amount), 0];
    return this;
  }
  still() {
    this.anim = [0, 0, 0, 0];
    return this;
  }
  get data() {
    return { vertices: new Uint8Array(this.buf, 0, this.n * STRIDE), indices: new Uint32Array(this.idx) };
  }
}

// ---------- the track ----------
const GAP = 2.12, CORNER = 2.62;
const BEND = [[0.55, 0.95], [0.75, -0.8], [0.5, 0.9], [0.8, -0.85]];

export const ZONES = {
  town: { top: ['#86cf5f', '#79c354', '#95da6c'], side: '#93643f', path: '#e3c48c', stone: '#d8cfc0' },
  swamp: { top: ['#5e9550', '#53874a', '#719f4b'], side: '#5d4a3a', path: '#a99a6a', stone: '#a9ab8c' },
  highland: { top: ['#9bd65a', '#8bc950', '#abe069'], side: '#94704a', path: '#e6cf93', stone: '#d9d2b4' },
  grave: { top: ['#686296', '#5c5789', '#7770a6'], side: '#403862', path: '#918aae', stone: '#aca6c9' },
  autumn: { top: ['#b8a24e', '#a68d42', '#cdb35c'], side: '#7a4c33', path: '#ead3a0', stone: '#dcc9a6' },
  cherry: { top: ['#93d678', '#85ca6c', '#a6e08a'], side: '#8f6446', path: '#f0d6a4', stone: '#e5d5cb' },
  ice: { top: ['#e9f5ff', '#d7eafd', '#f7fcff'], side: '#83aed8', path: '#bfd8ef', stone: '#cfe2f2' },
  volcano: { top: ['#5c414c', '#503743', '#6b4d56'], side: '#36232e', path: '#8d6a66', stone: '#a08685' },
  astral: { top: ['#7a63bd', '#6b55ab', '#8d76cf'], side: '#43337a', path: '#b7a3e6', stone: '#c5b6ea' }
};
export const ZONE_OF = (i) =>
  i === 0 || i === 44 ? 'town' : i < 7 ? 'swamp' : i < 11 ? 'highland' : i < 19 ? 'grave' : i < 22 ? 'autumn' : i === 22 ? 'cherry' : i < 28 ? 'ice' : i < 37 ? 'volcano' : 'astral';
const LEVELS = { town: 0.25, swamp: 0, highland: 0.75, grave: 0.45, autumn: 0.75, cherry: 0.95, ice: 1.5, volcano: 1.05, astral: 0.8 };

// Track geometry for any tile count divisible by four.
export function makeTrack(count = 44) {
  const side = count / 4;
  const length = CORNER * 2 + GAP * (side - 2), half = length / 2;
  const dirs = [[-1, 0, 0, 1], [0, -1, -1, 0], [1, 0, 0, -1], [0, 1, 1, 0]];
  const starts = [[half, half], [-half, half], [-half, -half], [half, -half]];
  const zones = Array.from({ length: count }, (_, i) => ZONE_OF(Math.round((i * 44) / count)));
  const raw = zones.map((z) => LEVELS[z]);
  const height = raw.map((_, i) => {
    let sum = 0;
    for (let d = -2; d <= 2; d++) sum += raw[(i + d + count) % count] * [1, 2, 3, 2, 1][d + 2];
    return Math.round((sum / 9) * 8) / 8;
  });
  const tiles = [];
  for (let i = 0; i < count; i++) {
    const s = Math.floor(i / side), j = i % side;
    const along = j === 0 ? 0 : CORNER + (j - 1) * GAP;
    const t = along / length, [fx, fz, nx, nz] = dirs[s];
    const [a, b] = BEND[s];
    const o = b * Math.sin(Math.PI * t) + a * Math.sin(2 * Math.PI * t);
    let n = [nx, nz], f = [fx, fz];
    if (j === 0) {
      const p = dirs[(s + 3) % 4];
      const q = Math.SQRT1_2;
      n = [(nx + p[2]) * q, (nz + p[3]) * q];
      f = [(fx + p[0]) * q, (fz + p[1]) * q];
    }
    // Buildings always stand on the far side of their slab as seen from the overview camera (+x +z).
    let m = s === 0 || s === 3 ? [-n[0], -n[1]] : [n[0], n[1]];
    if (j === 0 && s === 0) m = [-0.05, 0.999]; // the inner corner belongs to its two neighbours
    if (j === 0 && s === 1) m = [-0.97, -0.243];
    if (j === 0 && s === 3) m = [-0.243, -0.97];
    // near Start the plots on both sides share one inner corner: slide them apart along the road
    const slide = { 1: 0.65, 2: 0.4, 3: 0.2, [count - 1]: -0.65, [count - 2]: -0.4, [count - 3]: -0.2 }[i] || 0;
    tiles.push({ m, slide, i, x: starts[s][0] + fx * along + nx * o, z: starts[s][1] + fz * along + nz * o, y: height[i], n, f, corner: j === 0, r: j === 0 ? 1.34 : 0.93, zone: zones[i] });
  }
  // fractional position → world point on the track
  const at = (pos) => {
    const p = ((pos % count) + count) % count, i = Math.floor(p) % count, t = p - Math.floor(p);
    const a = tiles[i], b = tiles[(i + 1) % count];
    return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), z: mix(a.z, b.z, t) };
  };
  return { count, half, tiles, at };
}

// ---------- terrain ----------
const CELL = 0.5;
export const WATER = -0.62;
export const PEAK = 4.4;

export function buildTerrain(track) {
  const N = Math.ceil((track.half + 5.6) * 2 / CELL), off = (-N * CELL) / 2 + CELL / 2;
  const cells = new Array(N * N).fill(null);
  const samples = [];
  for (let i = 0; i < track.count * 4; i++) {
    const p = track.at(i / 4), k = Math.floor(i / 4);
    samples.push([p.x, p.z, i / 4, track.tiles[k].n, p.y]);
  }
  const plots = track.tiles.map((p) => plotOf(p));
  const quant = (v) => Math.round(v * 8) / 8;
  const shore = new Float32Array(N * N);
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++) {
      const x = off + c * CELL, z = off + r * CELL;
      let best = 1e9, hit = samples[0];
      for (const s of samples) {
        const d = (x - s[0]) ** 2 + (z - s[1]) ** 2;
        if (d < best) { best = d; hit = s; }
      }
      const d = Math.sqrt(best), i = Math.round(hit[2]) % track.count;
      const outside = (x - hit[0]) * hit[3][0] + (z - hit[1]) * hit[3][1] > 0;
      const n1 = noise(x * 0.33 + 40, z * 0.33 + 17), n2 = noise(x * 0.95 + 3, z * 0.95 + 71);
      const centre = Math.hypot(x, z);
      const jitter = Math.round(hit[2] + (noise(x * 1.7, z * 1.7) - 0.5) * 1.15);
      const zone = track.tiles[((jitter % track.count) + track.count) % track.count].zone;
      let y = null, kind = 'land';
      let yard = null, near = 1.62;
      for (let k = 0; k < plots.length; k++) {
        const e = Math.hypot(x - plots[k].x, z - plots[k].z) - (track.tiles[k].corner ? 0.35 : 0);
        if (e < near) { near = e; yard = track.tiles[k]; }
      }
      if (yard || (outside ? d < 1.75 + n1 * 1.9 : d < 2.0 + n1 * 1.3)) {
        y = hit[4];
        if (yard && near < 1.3) y = yard.y;
        else if (outside) y += d > 1.5 ? (n2 - 0.45) * 0.6 : 0;
        else if (d > 1.9) y = mix(y, WATER + 0.2, clamp((d - 1.9) / 0.9));
        if (yard) kind = 'yard';
        if (d < 0.62) kind = 'path';
      } else if (!outside && centre < 4.9 + n1 * 1.2) {
        kind = 'rock';
        const f = clamp(1 - centre / 5.5);
        y = WATER + 0.12 + Math.pow(f, 1.2) * 6.2 + (n2 - 0.5) * 1.1 * f + (n1 - 0.5) * 0.5;
        if (centre < 1.55) y = PEAK;
        else y = Math.min(y, PEAK - 0.15);
      } else if (!outside) kind = 'water';
      if (y !== null) cells[r * N + c] = { y: quant(y), kind, zone, d, i, outside, n1, n2, x, z, centre };
      shore[r * N + c] = outside || y !== null ? 0 : 1;
    }

  const get = (r, c) => (r < 0 || c < 0 || r >= N || c >= N ? null : cells[r * N + c]);
  const mesh = new Mesh(26000);
  const lava = [];
  // how far a land cell sits from the outer rim, for the hanging rock underneath
  const rim = new Float32Array(N * N).fill(-1);
  let edge = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    if (!cells[r * N + c]) continue;
    const open = [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([a, b]) => !get(r + a, c + b) && !shore[(r + a) * N + c + b]);
    if (open) { rim[r * N + c] = 0; edge.push([r, c]); }
  }
  for (let step = 1; edge.length && step < 9; step++) {
    const next = [];
    for (const [r, c] of edge) for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const j = (r + a) * N + c + b;
      if (get(r + a, c + b) && rim[j] < 0) { rim[j] = step; next.push([r + a, c + b]); }
    }
    edge = next;
  }
  const bottom = (r, c) => {
    const q = get(r, c), e = rim[r * N + c];
    return q ? Math.round((q.y - 1.1 - (e < 0 ? 8 : e) * 0.75 - q.n2 * 1.5) * 4) / 4 : 99;
  };

  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++) {
      const q = get(r, c);
      if (!q) continue;
      const Z = ZONES[q.zone], h = CELL / 2, { x, z, y } = q;
      let top, glow = 0;
      if (q.kind === 'rock') {
        const crack = Math.abs(noise(x * 0.75 + 9, z * 0.75 + 5) - 0.5) < 0.045 && q.centre > 1.9;
        top = crack ? '#ff7a1f' : q.centre < 1.6 ? '#4b3a5e' : y > 3.2 ? '#54426b' : y > 1.2 ? '#463759' : '#3b2f4d';
        if (crack) { glow = 0.95; if ((r + c) % 7 === 0) lava.push([x, y + 0.3, z]); }
      } else if (q.kind === 'path') top = Z.path;
      else if (q.kind === 'yard' && (r + c) % 2 === 0 && q.n2 > 0.4) top = Z.path;
      else {
        top = Z.top[q.n2 > 0.62 ? 2 : q.n2 < 0.36 ? 1 : 0];
        if (q.zone === 'volcano' && q.d > 1.5 && Math.abs(q.n1 - 0.5) < 0.05) { top = '#ff6a1a'; glow = 0.9; if ((r + c) % 6 === 0) lava.push([x, y + 0.3, z]); }
        if (!q.outside && y < WATER + 0.36) top = '#e4cf9a';
      }
      const col = rgb(top);
      const higher = (a, b) => { const n = get(r + a, c + b); return n && n.y > y + 0.2 ? 1 : 0; };
      const ao = (a, b) => 1 - 0.13 * (higher(a, 0) + higher(0, b) + higher(a, b));
      mesh.quad(
        [[x - h, y, z + h], [x + h, y, z + h], [x + h, y, z - h], [x - h, y, z - h]],
        col, glow, glow ? null : [ao(1, -1), ao(1, 1), ao(-1, 1), ao(-1, -1)], [0, 1, 0]
      );
      const sideCol = rgb(q.kind === 'rock' ? '#352a48' : Z.side), lip = col.map((v) => v * 0.84);
      const low = bottom(r, c);
      const wall = (a, b, p0, p1, n) => {
        const nb = get(r + a, c + b);
        const wet = !nb && shore[(r + a) * N + c + b];
        const face = (from, to) => {
          // grass lip, then earth in darkening bands
          let t = from;
          if (from === y && !glow && q.kind !== 'rock') {
            const e = Math.max(to, from - 0.16);
            mesh.quad([[...p0, e], [...p1, e], [...p1, from], [...p0, from]].map(([X, Z2, Y]) => [X, Y, Z2]), lip, 0, null, n);
            t = e;
          }
          while (t > to + 0.001) {
            const e = Math.max(to, t - 1.2), k0 = clamp(1 - (y - e) * 0.13, 0.32, 1), k1 = clamp(1 - (y - t) * 0.13, 0.32, 1);
            mesh.quad([[...p0, e], [...p1, e], [...p1, t], [...p0, t]].map(([X, Z2, Y]) => [X, Y, Z2]), sideCol, 0, [k0, k0, k1, k1], n);
            t = e;
          }
        };
        if (!nb) face(y, wet ? WATER - 0.7 : low);
        else {
          if (nb.y < y - 0.001) face(y, nb.y);
          const under = bottom(r + a, c + b);
          if (under > low + 0.01 && rim[r * N + c] >= 0) face(Math.min(y, under), low);
        }
      };
      wall(1, 0, [x - h, z + h], [x + h, z + h], [0, 0, 1]);
      wall(-1, 0, [x + h, z - h], [x - h, z - h], [0, 0, -1]);
      wall(0, 1, [x + h, z + h], [x + h, z - h], [1, 0, 0]);
      wall(0, -1, [x - h, z - h], [x - h, z + h], [-1, 0, 0]);
    }
  const groundAt = (x, z) => get(Math.round((z - off) / CELL), Math.round((x - off) / CELL));
  return { mesh, cells, groundAt, lava, N, shore };
}

// ---------- scenery ----------
const PLANTS = {
  oak(m, r, tones = ['#4fae4a', '#63c455', '#3f9843']) {
    m.box(0, 0, 0, 0.16, 0.5, 0.16, WOOD);
    m.moving('sway', r(), 90);
    m.box(0, 0.42, 0, 0.82, 0.42, 0.78, tones[2]).box(0.06, 0.72, -0.03, 0.66, 0.4, 0.66, tones[0]).box(-0.08, 1.02, 0.03, 0.4, 0.26, 0.42, tones[1]);
    m.still();
  },
  pine(m, r, tones = ['#2f7a55', '#3c9163', '#f4fbff']) {
    m.box(0, 0, 0, 0.14, 0.3, 0.14, DARKWOOD);
    m.moving('sway', r(), 70);
    for (let j = 0; j < 4; j++) {
      const w = 0.86 - j * 0.2;
      m.box(0, 0.24 + j * 0.3, 0, w, 0.26, w, tones[j % 2], 0, 0.72);
      if (tones[2]) m.box(0, 0.49 + j * 0.3, 0, w * 0.66, 0.06, w * 0.66, tones[2]);
    }
    m.still();
  },
  dead(m) {
    const c = '#4a3d58';
    m.box(0, 0, 0, 0.14, 0.85, 0.14, c, 0, 0.7).box(0.17, 0.5, 0, 0.3, 0.09, 0.09, c).box(0.3, 0.55, 0, 0.08, 0.28, 0.08, c).box(-0.15, 0.68, 0.02, 0.26, 0.08, 0.08, c).box(-0.26, 0.72, 0.02, 0.07, 0.24, 0.07, c);
  },
  mushroom(m, r) {
    const cap = r() < 0.5 ? '#d9484f' : '#8f59d8';
    m.box(0, 0, 0, 0.12, 0.26, 0.12, '#efe3c8').box(0, 0.22, 0, 0.36, 0.1, 0.36, cap, 0.05, 0.92).box(0, 0.32, 0, 0.24, 0.08, 0.24, cap, 0.05, 0.8);
    for (const [a, b] of [[0.12, 0.1], [-0.1, 0.12], [-0.02, -0.1]]) m.box(a, 0.31, b, 0.07, 0.04, 0.07, '#fff4dc', 0.15);
    m.box(0.26, 0, 0.12, 0.07, 0.13, 0.07, '#efe3c8').box(0.26, 0.11, 0.12, 0.18, 0.08, 0.18, cap, 0.05, 0.7);
  },
  grave(m, r) {
    if (r() < 0.6) m.box(0, 0, 0, 0.34, 0.42, 0.12, '#9a94b8').box(0, 0.42, 0, 0.24, 0.09, 0.12, '#aba5c9');
    else m.box(0, 0, 0, 0.1, 0.55, 0.1, '#aba5c9').box(0, 0.32, 0, 0.36, 0.1, 0.1, '#aba5c9');
    m.box(0, 0, 0.2, 0.34, 0.07, 0.3, '#4e4672');
  },
  rock(m, r, c = '#8f8a99') {
    m.box(0, 0, 0, 0.42, 0.26, 0.36, c, 0, 0.7).box(0.2, 0, 0.12, 0.22, 0.15, 0.2, c, 0, 0.7);
  },
  crystal(m, r, c = '#8ee9ff') {
    m.gem(0, -0.1, 0, 0.16, 0.85, c, 0.5).gem(0.2, -0.1, 0.05, 0.1, 0.5, c, 0.45).gem(-0.16, -0.1, 0.12, 0.09, 0.42, c, 0.45);
  },
  tuft(m, r, c = '#5fae4a') {
    m.moving('sway', r(), 160);
    for (let j = 0; j < 4; j++) m.box((r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3, 0.05, 0.13 + r() * 0.13, 0.05, c, 0, 0.6);
    m.still();
  },
  flower(m, r, c) {
    m.moving('sway', r(), 120);
    for (let j = 0; j < 3; j++) {
      const x = (r() - 0.5) * 0.34, z = (r() - 0.5) * 0.34;
      m.box(x, 0, z, 0.035, 0.14, 0.035, '#4f9e47').box(x, 0.13, z, 0.1, 0.08, 0.1, c, 0.1);
    }
    m.still();
  },
  lamp(m, r) {
    m.box(0, 0, 0, 0.09, 0.78, 0.09, '#4a3a50').box(0, 0.74, 0, 0.2, 0.05, 0.2, '#2f2538').box(0, 0.79, 0, 0.14, 0.17, 0.14, '#ffd37a', 0.95).box(0, 0.96, 0, 0.22, 0.06, 0.22, '#2f2538');
  },
  vent(m, r) {
    m.drum(0, 0, 0, 0.34, 0.26, 6, '#46303a', { top: 0.18, cap: '#ff8a2a', capGlow: 1 });
  },
  spike(m, r) {
    m.drum(0, 0, 0, 0.2, 0.9 + r() * 0.5, 4, '#3a2733', { top: 0 }).drum(0.2, 0, 0.1, 0.12, 0.5, 4, '#46303a', { top: 0 });
  }
};
const CHERRY = ['#ff9cc4', '#ffc3da', '#f27fae'], MAPLE = ['#ef7f2f', '#ffad3b', '#d85f28'];
// [weight, plant, extra, tall]
const FLORA = {
  town: [[3, 'oak', undefined, 1], [3, 'tuft'], [3, 'flower', '#ffe26b'], [1, 'lamp']],
  swamp: [[2, 'mushroom'], [3, 'tuft', '#7c9c3f'], [1.6, 'dead', undefined, 1], [1, 'oak', ['#3f7d47', '#4f9150', '#2f6a3d'], 1], [1, 'rock', '#747a66']],
  highland: [[3, 'oak', undefined, 1], [2, 'pine', ['#3f9a57', '#51ad62', null], 1], [3, 'flower', '#ff8fb1'], [3, 'tuft', '#6cbb48'], [1, 'rock']],
  grave: [[4, 'grave'], [2, 'dead', undefined, 1], [1.2, 'lamp'], [1, 'crystal', '#c58bff'], [1, 'tuft', '#7f79ad']],
  autumn: [[4, 'oak', MAPLE, 1], [2, 'mushroom'], [2, 'tuft', '#c98b2f'], [1, 'rock', '#a48a72']],
  cherry: [[5, 'oak', CHERRY, 1], [2, 'flower', '#ffd3e4'], [1, 'lamp']],
  ice: [[4, 'pine', undefined, 1], [2, 'crystal'], [2, 'rock', '#b9d3ea']],
  volcano: [[2, 'vent'], [3, 'spike', undefined, 1], [2, 'rock', '#55404a'], [1, 'dead', undefined, 1]],
  astral: [[3, 'crystal', '#ffd45e'], [2, 'crystal', '#c58bff'], [2, 'oak', ['#9b7ae6', '#b796f5', '#8263cf'], 1], [1, 'lamp']]
};

export function buildScenery(track, land, mesh) {
  const lights = [];
  const r = seeded(7431);
  const free = land.cells.filter((q) => q && (q.kind === 'land' || q.kind === 'yard') && q.y > WATER + 0.45);
  const taken = [], sites = track.tiles.map((p) => plotOf(p));
  for (let tries = 0; tries < 2600 && taken.length < 300; tries++) {
    const q = free[Math.floor(r() * free.length)];
    if (q.d < 1.2) continue;
    // leave the building plots clear
    if (sites.some((s) => Math.hypot(q.x - s.x, q.z - s.z) < 1.3)) continue;
    const list = FLORA[q.zone];
    let pick = r() * list.reduce((s, e) => s + e[0], 0), k = 0;
    while (pick > list[k][0]) pick -= list[k++][0];
    const [, plant, extra, tall] = list[k];
    if (tall && q.outside && q.d < 1.9) continue;
    const gap = tall ? 0.95 : 0.5;
    const x = q.x + (r() - 0.5) * 0.3, z = q.z + (r() - 0.5) * 0.3;
    if (taken.some((p) => Math.hypot(p[0] - x, p[1] - z) < Math.max(gap, p[2]))) continue;
    taken.push([x, z, gap]);
    mesh.at(x, q.y, z, r() * 6.28, 0.8 + r() * 0.45);
    PLANTS[plant](mesh, r, extra);
    if (plant === 'lamp') lights.push({ p: [x, q.y + 0.95, z], c: [1, 0.72, 0.36], r: 2.6, k: 1.5 });
  }
  // braziers around the dragon's ledge
  for (let j = 0; j < 4; j++) {
    const a = j * Math.PI / 2 + Math.PI / 4, x = Math.cos(a) * 1.25, z = Math.sin(a) * 1.25;
    mesh.at(x, PEAK, z).drum(0, 0, 0, 0.1, 0.45, 6, '#5a4a72').drum(0, 0.45, 0, 0.2, 0.14, 6, '#7a5a3a', { top: 0.26, cap: '#ffb347', capGlow: 1 });
    mesh.moving('flicker', j / 4, 200).gem(0, 0.5, 0, 0.14, 0.42, '#ff8a2a', 1, 4).still();
  }
  lights.push({ p: [0, PEAK + 1.2, 0], c: [1, 0.42, 0.12], r: 7, k: 2.2 });
  land.lava.filter((_, i) => i % 3 === 0).slice(0, 7).forEach((p) => lights.push({ p, c: [1, 0.36, 0.08], r: 3, k: 1.6 }));
  return lights;
}

// ---------- tiles ----------
export const GROUP_COLOR = {
  brown: '#c98a55', green: '#7ed957', cyan: '#35d0e6', purple: '#b06cff', orange: '#ff9235', ice: '#7fd4ff', black: '#7f8fb8', red: '#ff4b46', gold: '#ffcb3d',
  item: '#5c9dff', companion: '#4fe3a0', corner: '#f6bd4b', special: '#ff86d8'
};
export const accentOf = (t) => (t.type === 'dungeon' ? GROUP_COLOR[t.group] : GROUP_COLOR[t.type] || GROUP_COLOR.special);

export function buildSlabs(track, tiles, mesh) {
  for (const p of track.tiles) {
    const t = tiles[p.i], accent = accentOf(t), stone = ZONES[p.zone].stone;
    mesh.at(p.x, p.y, p.z, Math.atan2(p.m[0], p.m[1]));
    const turn = Math.PI / 8, S = p.corner ? 12 : 8;
    mesh.drum(0, -0.12, 0, p.r + 0.04, 0.2, S, '#51466a', { turn });
    mesh.drum(0, 0.08, 0, p.r, 0.08, S, accent, { turn, glow: 0.12 });
    mesh.drum(0, 0.16, 0, p.r - 0.13, 0.055, S, stone, { turn, top: p.r - 0.16 });
    // two-tone paving
    const k = p.r * 0.36, c = rgb(stone).map((v) => v * 0.87);
    for (const [a, b] of [[-1, -1], [1, 1]]) {
      const x = (a * k) / 1.9, z = (b * k) / 1.9, h = k / 2.2;
      mesh.quad([[x - h, 0.219, z + h], [x + h, 0.219, z + h], [x + h, 0.219, z - h], [x - h, 0.219, z - h]], c, 0, null, [0, 1, 0]);
    }
  }
}
export const TILE_TOP = 0.215;

// ---------- buildings ----------
const THEMES = {
  brown: ['#8d7a66', '#6f5d4d', '#9be86a'], green: ['#7f8a62', '#626d4b', '#8cff5a'], cyan: ['#a08a68', '#80694c', '#5ff0ff'],
  purple: ['#7d74a8', '#615989', '#c98bff'], orange: ['#a5794f', '#82593a', '#ffb347'], ice: ['#b7d3ec', '#8fb2d6', '#a6f1ff'],
  black: ['#5a6284', '#434a68', '#7fb0ff'], red: ['#7a4a4f', '#5a343c', '#ff6a2f'], gold: ['#b0965e', '#8a7142', '#ffe066']
};

function lair(m, level, group, owner) {
  const [stone, dark, glow] = THEMES[group];
  const roof = owner || '#6d6480', trim = level >= 5 ? GOLD : dark;
  // mouth of the dungeon: always there
  m.box(0, -0.1, 0.1, 1.5, 0.18, 1.0, dark);
  for (const d of [-1, 1]) m.box(d * 0.42, 0.05, 0.3, 0.26, 0.86, 0.3, stone, 0, 0.92).box(d * 0.42, 0.88, 0.3, 0.34, 0.1, 0.38, trim);
  m.box(0, 0.96, 0.3, 1.2, 0.2, 0.32, stone).box(0, 0.05, 0.2, 0.62, 0.92, 0.1, INK);
  m.box(0, 0.1, 0.27, 0.34, 0.5, 0.02, glow, 0.55, 0.6);
  m.gem(0, 1.1, 0.34, 0.1, 0.3, glow, 0.8, 4);
  if (level < 2) {
    m.box(-0.62, 0, -0.1, 0.42, 0.42, 0.4, stone, 0, 0.7).box(0.62, 0, -0.08, 0.36, 0.3, 0.42, dark, 0, 0.7).box(0, 0, -0.18, 0.9, 0.85, 0.5, dark, 0, 0.62);
  } else {
    m.box(0, 0, -0.25, 1.35, 1.12, 0.72, stone);
    for (const x of [-0.5, -0.17, 0.17, 0.5]) m.box(x, 1.12, 0.02, 0.18, 0.15, 0.14, trim).box(x, 1.12, -0.52, 0.18, 0.15, 0.14, trim);
    for (const d of [-1, 1]) m.box(d * 0.42, 0.55, 0.49, 0.08, 0.2, 0.08, DARKWOOD).moving('flicker', d * 0.3 + 0.5, 160).box(d * 0.42, 0.74, 0.49, 0.1, 0.16, 0.1, FIRE, 1, 0.5).still();
  }
  if (level >= 3) {
    const h = level >= 4 ? 1.75 : 1.4;
    for (const d of [-1, 1]) {
      m.drum(d * 0.86, 0, 0, 0.3, h, 6, stone).drum(d * 0.86, h, 0, 0.36, 0.12, 6, trim).drum(d * 0.86, h + 0.12, 0, 0.36, 0.55, 6, roof, { top: 0 });
      m.box(d * 0.86, h * 0.62, 0.27, 0.1, 0.2, 0.06, '#ffd98a', 0.85);
    }
  }
  if (level >= 4) {
    m.box(0, 1.1, -0.3, 0.74, 0.85, 0.6, stone).box(0, 1.93, -0.3, 0.86, 0.1, 0.72, trim);
    m.drum(0, 2.03, -0.3, 0.56, 0.62, 4, roof, { top: 0, turn: Math.PI / 4 });
    for (const d of [-1, 1]) m.box(d * 0.17, 1.42, 0.01, 0.12, 0.24, 0.04, '#ffd98a', 0.9);
  }
  if (level >= 5) {
    m.moving('bob', 0.3, 130).gem(0, 2.8, -0.3, 0.2, 0.52, glow, 1, 6).still();
    for (const d of [-1, 1]) m.box(d * 0.86, 2.4, 0, 0.09, 0.16, 0.09, GOLD, 0.35);
  }
}

// Level 3 and 4: the lair is walled in. The fourth level adds the towers at the back and a higher keep.
function fort(m, level, group, owner) {
  const [stone, dark, glow] = THEMES[group], roof = owner || '#6d6480', tall = level >= 4;
  m.box(0, -0.1, 0, 2.2, 0.2, 1.8, dark);
  for (const [x, z, w, d] of [[0, 0.68, 1.6, 0.2], [0, -0.68, 1.6, 0.2], [0.82, 0, 0.2, 1.2], [-0.82, 0, 0.2, 1.2]]) m.box(x, 0, z, w, 0.72, d, stone).box(x, 0.72, z, w + 0.05, 0.07, d + 0.07, dark);
  for (const x of [-0.56, 0.56]) m.box(x, 0.79, 0.69, 0.17, 0.15, 0.14, stone);
  m.box(0, 0, 0.76, 0.66, 0.98, 0.2, stone).box(0, 0.98, 0.76, 0.76, 0.1, 0.28, dark).box(0, 0, 0.87, 0.4, 0.58, 0.04, glow, 0.7, 0.8);
  for (let j = 0; j < level; j++) m.gem((j - (level - 1) / 2) * 0.18, 0.72, 0.9, 0.055, 0.16, '#ffe27a', 0.9, 4);
  for (const x of [-0.86, 0.86]) for (const z of tall ? [0.7, -0.7] : [0.7]) {
    const h = z < 0 ? 1.6 : 1.28;
    m.drum(x, 0, z, 0.28, h, 8, stone).drum(x, h, z, 0.34, 0.11, 8, dark).drum(x, h + 0.11, z, 0.35, 0.58, 8, roof, { top: 0 });
    m.box(x, h * 0.6, z + 0.26, 0.1, 0.2, 0.05, '#ffd98a', 0.9);
  }
  const top = tall ? 1.95 : 1.5;
  m.box(0, 0, -0.16, 0.94, top, 0.8, stone).box(0, top, -0.16, 1.06, 0.1, 0.92, dark);
  for (const x of [-0.17, 0.17]) m.box(x, top - 0.42, 0.25, 0.13, 0.25, 0.04, '#ffd98a', 0.95);
  m.drum(0, top + 0.1, -0.16, 0.66, 0.66, 4, roof, { top: 0, turn: Math.PI / 4 });
  m.box(0, top + 0.7, -0.16, 0.05, 0.42, 0.05, '#4a3550').box(0, top + 1.1, -0.16, 0.1, 0.09, 0.1, GOLD, 0.3);
}

// Level 5, or a completed colour set: the deed (in a set the middle one) carries a great castle.
function castle(m, level, group, owner) {
  const [stone, dark, glow] = THEMES[group], roof = owner || '#6d6480';
  m.box(0, -0.1, 0, 2.3, 0.2, 1.9, dark);
  // curtain wall with a lit gate
  for (const [x, z, w, d] of [[0, 0.72, 1.7, 0.2], [0, -0.72, 1.7, 0.2], [0.86, 0, 0.2, 1.3], [-0.86, 0, 0.2, 1.3]]) m.box(x, 0, z, w, 0.95, d, stone).box(x, 0.95, z, w + 0.06, 0.08, d + 0.08, GOLD, 0.12);
  for (let j = 0; j < 5; j++) m.box(-0.64 + j * 0.32, 1.03, 0.74, 0.17, 0.16, 0.14, stone);
  m.box(0, 0, 0.8, 0.62, 0.78, 0.12, dark).box(0, 0, 0.87, 0.42, 0.62, 0.04, glow, 0.75, 0.8);
  // one gem over the gate for every level of the deed
  for (let j = 0; j < level; j++) m.gem((j - (level - 1) / 2) * 0.2, 0.8, 0.9, 0.06, 0.17, '#ffe27a', 0.9, 4);
  for (const x of [-0.9, 0.9]) for (const z of [-0.74, 0.74]) {
    const h = z < 0 ? 1.95 : 1.6;
    m.drum(x, 0, z, 0.29, h, 8, stone).drum(x, h, z, 0.35, 0.12, 8, GOLD, { glow: 0.15 }).drum(x, h + 0.12, z, 0.36, 0.62, 8, roof, { top: 0 });
    m.box(x, h * 0.62, z + 0.27, 0.1, 0.22, 0.05, '#ffd98a', 0.9);
  }
  // the keep
  m.box(0, 0, -0.12, 1.0, 2.15, 0.86, stone).box(0, 2.15, -0.12, 1.14, 0.12, 1.0, GOLD, 0.15);
  for (const x of [-0.42, 0, 0.42]) m.box(x, 2.27, 0.3, 0.2, 0.17, 0.14, stone).box(x, 2.27, -0.54, 0.2, 0.17, 0.14, stone);
  for (const x of [-0.24, 0.24]) for (const y of [1.2, 1.68]) m.box(x, y, 0.32, 0.14, 0.27, 0.04, '#ffd98a', 0.95);
  m.box(0, 2.2, -0.12, 0.62, 0.66, 0.56, stone).drum(0, 2.86, -0.12, 0.52, 0.72, 4, roof, { top: 0, turn: Math.PI / 4 });
  m.moving('bob', 0.4, 130).gem(0, 3.62, -0.12, 0.2, 0.5, glow, 1, 6).still();
}

function forge(m, level, owner) {
  const roof = owner || '#6d6480', stone = '#8890b5', dark = '#5d6590', trim = level >= 5 ? GOLD : '#4a5080';
  m.drum(0, -0.1, 0.1, 0.86, 0.22, 8, dark).drum(0, 0.12, 0.1, 0.72, 0.1, 8, stone);
  m.box(-0.12, 0.22, 0.25, 0.42, 0.14, 0.26, '#39405f').box(-0.12, 0.36, 0.25, 0.56, 0.13, 0.3, '#56608c'); // anvil
  m.box(0.02, 0.1, -0.32, 0.82, 0.62, 0.46, stone).box(0.02, 0.2, -0.08, 0.36, 0.34, 0.04, '#ff8a2a', 1);
  if (level >= 2) for (const d of [-1, 1]) m.box(d * 0.6, 0.12, 0.5, 0.12, 1.0, 0.12, WOOD).box(d * 0.6, 0.12, -0.45, 0.12, 1.0, 0.12, WOOD);
  if (level >= 3) m.gable(0, 1.12, 0.02, 1.4, 0.55, 1.15, roof);
  const c = level >= 4 ? 1.95 : 1.1;
  m.box(0.34, 0.5, -0.5, 0.3, c - 0.5, 0.3, dark).box(0.34, c, -0.5, 0.38, 0.1, 0.38, trim).box(0.34, c + 0.08, -0.5, 0.2, 0.05, 0.2, FIRE, 1);
  if (level >= 4) for (const d of [-1, 1]) m.box(d * 0.6, 0.86, 0.62, 0.16, 0.24, 0.05, '#8ec8ff', 0.7);
  if (level >= 5) m.moving('bob', 0.7, 130).gem(-0.1, 1.95, 0.02, 0.18, 0.5, '#6fc3ff', 1, 6).still();
}

function camp(m, level, owner) {
  const cloth = owner || '#cdb98f';
  m.gable(-0.32, 0, -0.1, 0.8, 0.86, 0.9, cloth, 0.02).box(-0.32, 0, 0.345, 0.26, 0.5, 0.02, INK, 0, 0.35);
  for (const d of [-1, 1]) m.box(-0.32 + d * 0.41, 0, -0.1, 0.05, 0.98, 0.05, WOOD);
  // camp fire
  m.box(0.45, 0, 0.35, 0.36, 0.08, 0.1, DARKWOOD).box(0.45, 0, 0.35, 0.1, 0.08, 0.36, DARKWOOD);
  m.moving('flicker', 0.2, 200).gem(0.45, 0.04, 0.35, 0.12, 0.4, FIRE, 1, 4).still();
  if (level >= 2) m.box(0.62, 0, -0.3, 0.36, 0.34, 0.36, WOOD).box(0.62, 0.34, -0.3, 0.28, 0.22, 0.28, '#a06c45');
  if (level >= 3) {
    for (const [x, z] of [[0.45, -0.7], [0.85, -0.7], [0.45, -0.32], [0.85, -0.32]]) m.box(x, 0, z, 0.07, 1.35, 0.07, WOOD);
    m.box(0.65, 1.3, -0.5, 0.62, 0.09, 0.62, DARKWOOD).box(0.65, 1.39, -0.18, 0.58, 0.18, 0.05, WOOD).drum(0.65, 1.78, -0.5, 0.52, 0.4, 4, cloth, { top: 0, turn: Math.PI / 4 });
    for (const [x, z] of [[0.42, -0.72], [0.88, -0.28]]) m.box(x, 1.39, z, 0.05, 0.42, 0.05, WOOD);
  }
  if (level >= 4) for (let j = 0; j < 9; j++) m.box(-0.95 + j * 0.2, 0, -0.85, 0.15, 0.62 + (j % 2) * 0.1, 0.12, j % 2 ? WOOD : DARKWOOD, 0, 0.75);
  if (level >= 5) m.box(-0.32, 0.86, -0.1, 0.98, 0.07, 0.09, GOLD, 0.25).box(0.65, 2.16, -0.5, 0.1, 0.2, 0.1, GOLD, 0.5);
}

function banner(m, color, h = 1.5) {
  m.box(0, 0, 0, 0.07, h, 0.07, '#4a3550').box(0, h, 0, 0.12, 0.1, 0.12, GOLD, 0.3);
  const c = rgb(color), n = 5, w = 0.56, t = h - 0.05, b = h - 0.47;
  for (const face of [1, -1])
    for (let j = 0; j < n; j++) {
      const x0 = 0.04 + (w * j) / n, x1 = 0.04 + (w * (j + 1)) / n, e = j === n - 1 ? 0.1 : 0;
      const put = (x, y) => {
        m.anim = [ANIM.flag, 40, Math.round((x / w) * 255), 0];
        return m.vert(x, y, 0, 0, 0, face, c, 0.16);
      };
      const v = [put(x0, b), put(x1, b + e), put(x1, t - e), put(x0, t)];
      if (face > 0) m.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]);
      else m.idx.push(v[0], v[2], v[1], v[0], v[3], v[2]);
    }
  m.still();
}

const LANDMARK = {
  start(m) {
    for (let j = 0; j < 9; j++) {
      const a = Math.PI * (j / 8);
      m.box(Math.cos(a) * 0.86, Math.sin(a) * 1.15 + 0.35, 0.35, 0.34, 0.34, 0.34, j % 2 ? '#b9c6e8' : '#93a4d1');
    }
    for (const d of [-1, 1]) m.box(d * 0.86, 0, 0.35, 0.4, 0.42, 0.42, '#7d8dbd');
    m.moving('flicker', 0.1, 40).box(0, 0.05, 0.35, 1.4, 1.28, 0.06, '#4fe3ff', 0.85, 0.72).still();
    for (const d of [-1, 1]) m.box(d * 1.25, 0, 0.35, 0.09, 1.0, 0.09, '#4a3a50').box(d * 1.25, 1.0, 0.35, 0.16, 0.2, 0.16, '#7ff0ff', 0.95);
  },
  tavern(m) {
    m.box(0, 0, -0.3, 1.7, 0.9, 1.1, '#e6c894').box(0, 0.86, -0.3, 1.8, 0.1, 1.2, DARKWOOD);
    for (const x of [-0.8, -0.28, 0.28, 0.8]) m.box(x, 0, 0.27, 0.09, 0.9, 0.06, DARKWOOD);
    m.gable(0, 0.95, -0.3, 1.8, 0.85, 1.25, '#c0433f').box(0.58, 1.1, -0.45, 0.26, 0.95, 0.26, '#8b7f8f');
    m.box(0, 0, 0.27, 0.4, 0.62, 0.05, DARKWOOD);
    for (const d of [-1, 1]) m.box(d * 0.54, 0.35, 0.27, 0.3, 0.28, 0.05, '#ffd37a', 0.95).box(d * 0.95, 0.75, 0.35, 0.13, 0.17, 0.13, '#ffb347', 1);
    m.box(-0.95, 0.9, 0.5, 0.05, 0.05, 0.4, DARKWOOD).box(-0.95, 0.5, 0.62, 0.06, 0.34, 0.34, '#f6bd4b', 0.15);
    for (const x of [0.95, 1.2]) m.drum(x, 0, 0.1 - (x - 1) * 1.4, 0.18, 0.36, 8, WOOD, { cap: '#b5764a' });
  },
  jail(m) {
    m.box(0, 0, -0.1, 1.5, 0.22, 1.2, '#5b6485');
    for (let j = 0; j < 6; j++) m.box(-0.62 + j * 0.25, 0.22, 0.42, 0.07, 0.98, 0.07, '#aab4d3');
    for (let j = 0; j < 4; j++) for (const d of [-1, 1]) m.box(d * 0.66, 0.22, -0.52 + j * 0.27, 0.07, 0.98, 0.07, '#aab4d3');
    m.box(0, 0.22, -0.6, 1.4, 0.98, 0.14, '#6d7699').box(0, 1.2, -0.1, 1.56, 0.16, 1.24, '#4a5272').drum(0, 1.36, -0.1, 0.95, 0.5, 4, '#6d7699', { top: 0.1, turn: Math.PI / 4 });
    m.box(0, 0.24, -0.1, 1.2, 0.03, 0.9, '#2a2740').drum(0.75, 0, 0.62, 0.15, 0.18, 6, '#30364e');
  },
  gotojail(m) {
    for (const d of [-1, 1]) m.box(d * 0.72, 0, 0, 0.44, 1.5, 0.5, '#7d3a44').box(d * 0.72, 1.5, 0, 0.54, 0.14, 0.6, '#4e222e').drum(d * 0.72, 1.64, 0, 0.36, 0.5, 4, '#d9313b', { top: 0, turn: Math.PI / 4 }).box(d * 0.72, 0.85, 0.27, 0.12, 0.22, 0.05, '#ff7a3a', 1);
    m.box(0, 1.1, 0, 1.0, 0.36, 0.4, '#6a303b');
    for (const x of [-0.36, -0.12, 0.12, 0.36]) m.box(x, 0.28, 0, 0.07, 0.86, 0.07, '#2f2636').box(x, 0.14, 0, 0.07, 0.15, 0.07, '#c9d0e6', 0, 0.2);
    m.box(0, 1.18, 0.21, 0.26, 0.2, 0.04, '#ffdf9a', 0.6);
  },
  chest(m) {
    m.box(0, 0, -0.05, 1.05, 0.5, 0.7, '#9b5a32').box(0, 0.5, -0.3, 1.05, 0.42, 0.2, '#b26a3b').box(0, 0.48, -0.02, 0.92, 0.1, 0.52, '#ffd44a', 0.6);
    for (const d of [-1, 1]) m.box(d * 0.36, 0, -0.05, 0.1, 0.54, 0.74, GOLD, 0.1).box(d * 0.36, 0.5, -0.3, 0.1, 0.44, 0.24, GOLD, 0.1);
    m.box(0, 0.26, 0.31, 0.18, 0.2, 0.05, GOLD, 0.35);
    for (const [x, z, h] of [[-0.75, 0.2, 0.2], [0.75, 0.15, 0.26], [0.6, 0.45, 0.12], [-0.5, 0.5, 0.1]]) m.drum(x, 0, z, 0.16, h, 8, '#ffcb3d', { glow: 0.2, cap: '#ffe684' });
    m.gem(0.2, 0.55, 0.08, 0.09, 0.24, '#ff5a7a', 0.7, 4).gem(-0.2, 0.55, 0, 0.09, 0.24, '#5ad1ff', 0.7, 4);
  },
  curse(m) {
    m.drum(0, 0, 0, 0.85, 0.16, 8, '#3b2a52').drum(0, 0.16, 0, 0.62, 0.14, 8, '#4d3769').box(0, 0.3, 0, 0.62, 0.42, 0.44, '#5a417c').box(0, 0.72, 0, 0.78, 0.1, 0.58, '#6f52a0');
    m.moving('flicker', 0.5, 210).gem(0, 0.8, 0, 0.2, 0.75, '#c46bff', 1, 5).still();
    for (const d of [-1, 1]) m.drum(d * 0.72, 0.1, -0.2, 0.13, 1.15, 4, '#2d2140', { top: 0.04 }).box(d * 0.72, 1.2, -0.2, 0.1, 0.13, 0.1, '#d78bff', 1);
  },
  trap(m) {
    m.box(0, -0.05, 0, 1.4, 0.14, 1.0, '#4b4456');
    for (let a = 0; a < 5; a++) for (let b = 0; b < 3; b++) m.drum(-0.52 + a * 0.26, 0.08, -0.3 + b * 0.3, 0.085, 0.48 + ((a + b) % 2) * 0.14, 4, '#d3d9ea', { top: 0 });
    for (const d of [-1, 1]) m.box(d * 0.78, 0, -0.3, 0.2, 0.95, 0.2, '#6b6078').box(d * 0.78, 0.95, -0.3, 0.12, 0.12, 0.12, '#ff5a4a', 1);
  },
  event(m) {
    m.drum(0, 0, 0, 0.72, 0.18, 6, '#5b3a78').drum(0, 0.18, 0, 0.5, 0.12, 6, '#7d4fa6');
    for (let j = 0; j < 3; j++) {
      const a = j * 2.094;
      m.drum(Math.sin(a) * 0.72, 0, Math.cos(a) * 0.72, 0.1, 0.8, 4, '#8f62bd', { top: 0.03 });
    }
  }
};
// Plot (building site) of a tile; the building faces its slab.
export function plotOf(p) {
  const d = p.corner ? 2.45 : 2.12;
  return { x: p.x + p.m[0] * d + p.f[0] * p.slide, z: p.z + p.m[1] * d + p.f[1] * p.slide, yaw: p.corner ? Math.PI / 4 : Math.atan2(-p.m[0], -p.m[1]) };
}

export function buildLandmarks(track, tiles, land, mesh) {
  const lights = [];
  const LIGHT = { start: [0.3, 0.85, 1], tavern: [1, 0.66, 0.3], gotojail: [1, 0.3, 0.2], chest: [1, 0.78, 0.3], curse: [0.75, 0.35, 1], event: [1, 0.45, 0.9] };
  for (const p of track.tiles) {
    const t = tiles[p.i], name = t.type === 'corner' ? t.subtype : t.type;
    if (!LANDMARK[name]) continue;
    const s = plotOf(p), g = land.groundAt(s.x, s.z);
    mesh.at(s.x, Math.max(p.y - 0.1, g ? Math.min(g.y, p.y + 0.1) : p.y), s.z, s.yaw, name === 'start' ? 0.82 : p.corner ? 1 : 0.95);
    LANDMARK[name](mesh);
    if (LIGHT[name]) lights.push({ p: [s.x - p.m[0] * 0.5, p.y + 1, s.z - p.m[1] * 0.5], c: LIGHT[name], r: 3.4, k: 1.7 });
  }
  return lights;
}

/** 0: none, 1: a castle, 2: a great one. `keep` is the tile that carries the castle of its region once the set is complete. */
export function castleTier(state, tile, st, keep = -1) {
  if (tile.type !== 'dungeon' || !st?.ownerId) return 0;
  if (st.metrics?.fullSet && keep === tile.index) return 2;
  return !state.settings?.castles || st.level < 3 ? 0 : st.level < 5 ? 1 : 2;
}

// One property. `owner` is the owner's colour or null. `tier`: 1 a castle, 2 a great one, `rise` (0..1) while it comes out of the ground.
export function buildProperty(mesh, p, tile, level, owner, y, grow = 1, rise = 1, tier = 0) {
  const s = plotOf(p);
  mesh.at(s.x, y - (1 - rise) * 4.2, s.z, s.yaw, grow * (tier ? 1.16 : 1.18));
  if (tier) (tier > 1 ? castle : fort)(mesh, level, tile.group, owner);
  else if (tile.type === 'dungeon') lair(mesh, level, tile.group, owner);
  else if (tile.type === 'item') forge(mesh, level, owner);
  else camp(mesh, level, owner);
  if (owner) {
    // banner beside the slab, on the side the track comes from
    mesh.at(p.x + p.m[0] * 0.78 - p.f[0] * 0.8, p.y, p.z + p.m[1] * 0.78 - p.f[1] * 0.8, Math.PI / 4, grow);
    banner(mesh, owner);
    // the owner's colour runs around the slab
    mesh.at(p.x, p.y, p.z, s.yaw, 1).drum(0, 0.1, 0, p.r + 0.09, 0.075, 8, owner, { turn: Math.PI / 8, glow: 0.42 });
  }
}

// ---------- battle grounds ----------
// A stage seen from low in front: fighters stand along z = 0, their dungeon rises behind the monster.
const FAR = {
  town: '#4d7fa8', swamp: '#3f5a52', highland: '#5e93a8', grave: '#4a4378', autumn: '#8a5a55', cherry: '#8d79b0', ice: '#8fb7e0', volcano: '#4a2432', astral: '#4d3f96'
};
export function buildArena(zone, group, { finale = false, tile = null, phase = 1 } = {}) {
  const broken = finale && phase >= 3; // only the fighters' ledge is left standing over the lava
  const mesh = new Mesh(9000), lights = [], Z = ZONES[zone], r = seeded(zone.length * 977 + (group || 'x').length * 31 + (tile ? tile.index * 7 : 0));
  const h = 0.25, cols = 72, rows = 66, FRONT = 14.5;
  const heights = [], at = (c, d) => heights[clamp(d, 0, rows - 1) * cols + clamp(c, 0, cols - 1)];
  for (let d = 0; d < rows; d++) for (let c = 0; c < cols; c++) {
    const x = (c - cols / 2 + 0.5) * 0.5, z = FRONT - d * 0.5, n = noise(x * 0.4 + 20, z * 0.4 + 9), n2 = noise(x * 1.1 + 5, z * 1.1 + 2);
    let y = 0;
    if (z < -2) y = (n2 - 0.4) * 0.3 + Math.max(0, -z - 5) * 0.16 * (0.5 + n);
    if (Math.abs(x) > 6.5) y += (Math.abs(x) - 6.5) * 0.16 * (0.4 + n);
    if (z > 1.8) y -= Math.min(1, (z - 1.8) * 0.13) + (n2 - 0.5) * 0.22;
    if (finale) y = z < -3.5 || Math.abs(x) > 5.5 ? y * 0.5 - 0.25 : 0;
    if (broken) y = Math.abs(x) < 4.4 + n * 0.8 && z > -1.7 - n * 0.7 && z < 1.5 + n * 0.9 ? 0 : n2 > 0.66 ? -0.35 : -1.1;
    heights.push(Math.round(y * 8) / 8);
  }
  for (let d = 0; d < rows; d++) for (let c = 0; c < cols; c++) {
    const x = (c - cols / 2 + 0.5) * 0.5, z = FRONT - d * 0.5, y = at(c, d), n = noise(x * 0.75 + 9, z * 0.75 + 5), n2 = noise(x * 1.3 + 3, z * 1.3 + 7);
    const trod = Math.abs(z) < 1.25 + n * 0.7 && Math.abs(x) < 5.4 + n2;
    let top = finale ? (trod ? ((c + d) % 2 ? '#6a5487' : '#5c4877') : '#43345a') : trod ? Z.path : Z.top[n2 > 0.62 ? 2 : n2 < 0.36 ? 1 : 0], glow = 0;
    if ((finale || zone === 'volcano') && !trod && Math.abs(n - 0.5) < (z > 2 ? 0.022 : 0.05)) { top = '#ff6a1a'; glow = 0.95; if ((c * 3 + d) % 9 === 0 && lights.length < 5) lights.push({ p: [x, y + 0.4, z], c: [1, 0.36, 0.08], r: 4, k: 1.7 }); }
    if (broken && y < -1) { top = n > 0.52 ? '#ff7a24' : '#b8330f'; glow = n > 0.52 ? 0.8 : 0.55; }
    const shade = trod && !finale && (c + d) % 2 ? 0.94 : 1, col = rgb(top).map((v) => v * shade);
    const up = (a, b) => (at(c + a, d + b) > y + 0.1 ? 1 : 0), ao = (a, b) => 1 - 0.12 * (up(a, 0) + up(0, b) + up(a, b));
    mesh.quad([[x - h, y, z + h], [x + h, y, z + h], [x + h, y, z - h], [x - h, y, z - h]], col, glow, glow ? null : [ao(-1, -1), ao(1, -1), ao(1, 1), ao(-1, 1)], [0, 1, 0]);
    const side = rgb(finale ? '#2f2443' : Z.side), wall = (o, a, b, n3) => { if (o < y - 0.01) mesh.quad([[...a, o], [...b, o], [...b, y], [...a, y]].map(([X, Z2, Y]) => [X, Y, Z2]), side, 0, [0.7, 0.7, 1, 1], n3); };
    wall(d ? at(c, d - 1) : y - 1.4, [x - h, z + h], [x + h, z + h], [0, 0, 1]);
    wall(at(c + 1, d), [x + h, z + h], [x + h, z - h], [1, 0, 0]);
    wall(at(c - 1, d), [x - h, z - h], [x - h, z + h], [-1, 0, 0]);
  }
  const groundAt = (x, z) => at(Math.floor(x / 0.5 + cols / 2), Math.floor((FRONT - z) / 0.5 + 0.5));

  // ridges on the horizon, two depths of them
  const far = finale ? '#3a1c38' : FAR[zone];
  for (let j = 0; j < 17; j++) {
    const back = j % 2, x = (j - 8) * 2.5 + (r() - 0.5) * 1.6, tall = 3.2 + r() * 3.6 + back * 2.2;
    const c = rgb(far).map((v) => v * (back ? 0.92 : 0.72)), hex = '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
    mesh.at(x, -0.6, -19 - back * 5).drum(0, 0, 0, 2.4 + r() * 1.6, tall, 5, hex, { top: 0.25, turn: r() * 6 });
    if (zone === 'ice' && !finale) mesh.drum(0, tall * 0.72, 0, 0.95, tall * 0.34, 5, '#eef7ff', { top: 0.1, turn: 0 });
  }

  if (finale) {
    // the dragon's hall: broken pillars, braziers and hoard
    for (const [x, z, k] of [[-5.4, -3.2, 1], [-3.2, -4.8, 0.7], [3.6, -5.2, 0.85], [6, -3.4, 1.1], [-7.4, -1.6, 0.8], [8, -1.8, 0.6]]) {
      mesh.at(x, groundAt(x, z), z, r()).box(0, 0, 0, 0.95, 0.3, 0.95, '#6b5a88').drum(0, 0.3, 0, 0.34, 3.1 * k, 8, '#8a78ab').box(0, 0.3 + 3.1 * k, 0, 0.9, 0.2, 0.9, '#6b5a88');
    }
    for (const [x, z] of [[-4.2, -1.9], [4.6, -2.1], [-1.2, -4.4], [1.9, -6]]) {
      mesh.at(x, groundAt(x, z), z).drum(0, 0, 0, 0.13, 0.75, 6, '#5a4a72').drum(0, 0.75, 0, 0.26, 0.2, 6, '#8a6438', { top: 0.38, cap: '#ffb347', capGlow: 1 }).moving('flicker', x * 0.1 + 0.5, 220).gem(0, 0.8, 0, 0.22, 0.75, '#ff8a2a', 1, 4).still();
      lights.push({ p: [x, 1.6, z], c: [1, 0.5, 0.16], r: 5.5, k: 2.1 });
    }
    for (let j = 0; j < 46; j++) {
      const a = r() * 6.28, q = Math.sqrt(r()) * 2.1, x = 4.8 + Math.cos(a) * q, z = -4.6 + Math.sin(a) * q * 0.6;
      mesh.at(x, groundAt(x, z), z, r() * 6).drum(0, 0, 0, 0.2, 0.1 + (2.1 - q) * 0.42 * (0.6 + r()), 7, '#f0b52e', { glow: 0.14, cap: '#ffe07a' });
    }
    lights.push({ p: [4.8, 1.4, -3.6], c: [1, 0.76, 0.3], r: 4.5, k: 1.3 });
  } else {
    mesh.at(3.3, groundAt(3.3, -4.6) - 0.05, -4.6, -0.34, 2.5);
    lair(mesh, 3, group || 'purple', null);
    lights.push({ p: [2.4, 2.1, -3.1], c: [1, 0.62, 0.28], r: 5, k: 1.8 }, { p: [4.6, 2.1, -3.4], c: [1, 0.62, 0.28], r: 4.5, k: 1.6 });
    const list = FLORA[zone], taken = [[3.3, -4.6, 2.9]];
    for (let tries = 0; tries < 520 && taken.length < 92; tries++) {
      const front = r() < 0.27;
      const x = (r() - 0.5) * (front ? 13 : 27), z = front ? 2.0 + r() * 5.5 : -2.1 - r() * 12.5;
      let pick = r() * list.reduce((s, e) => s + e[0], 0), k = 0;
      while (pick > list[k][0]) pick -= list[k++][0];
      const [, plant, extra, tall] = list[k];
      const gap = tall && !front ? 1.35 : 0.7;
      if (taken.some((p) => Math.hypot(p[0] - x, p[1] - z) < Math.max(gap, p[2]))) continue;
      taken.push([x, z, gap]);
      mesh.at(x, groundAt(x, z), z, r() * 6.28, (tall ? 1.7 : 1.35) + r() * 0.6);
      if (front) {
        // low growth only, so nothing hides the fighters
        const pickLow = r();
        if (pickLow < 0.5) PLANTS.tuft(mesh, r, Z.top[2]);
        else if (pickLow < 0.75) PLANTS.rock(mesh, r, Z.stone);
        else PLANTS.flower(mesh, r, { swamp: '#d9484f', highland: '#ff8fb1', grave: '#c58bff', autumn: '#ffb347', cherry: '#ffd3e4', ice: '#9fe8ff', volcano: '#ff8a3a', astral: '#ffd45e' }[zone] || '#ffe26b');
        continue;
      }
      PLANTS[plant](mesh, r, extra);
      if (plant === 'lamp' && lights.length < 9) lights.push({ p: [x, 1.7, z], c: [1, 0.72, 0.36], r: 3.6, k: 1.5 });
    }
  }
  return { mesh, lights };
}

// ---------- dice ----------
export const DICE_LOOKS = {
  ivory: { body: '#f6e8c8', edge: '#c99a62', pip: '#33203f', one: '#c8283a' },
  ember: { body: '#5b1d22', edge: '#2c0d14', pip: '#ffb13d', one: '#ffe27a', glow: 0.9 },
  frost: { body: '#cdefff', edge: '#6fb4e6', pip: '#1c4f96', one: '#2f8ff0' },
  jade: { body: '#2fa873', edge: '#176247', pip: '#eafff0', one: '#ffe27a' },
  void: { body: '#2a1f4d', edge: '#120c28', pip: '#c98bff', one: '#6ff2ff', glow: 0.95 },
  royal: { body: '#ffc93d', edge: '#a86a14', pip: '#5b1130', one: '#d3223c', shine: 0.16 },
  bone: { body: '#ddd8c8', edge: '#8b8472', pip: '#1a1a22', one: '#6bd44a', glow: 0.35 }
};
const PIP_AT = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]] };
// face value, outward normal, and the two axes lying in the face (u × v = normal)
const DIE_FACES = [
  [1, [0, 1, 0], [0, 0, 1], [1, 0, 0]], [6, [0, -1, 0], [1, 0, 0], [0, 0, 1]],
  [2, [0, 0, 1], [1, 0, 0], [0, 1, 0]], [5, [0, 0, -1], [0, 1, 0], [1, 0, 0]],
  [3, [1, 0, 0], [0, 1, 0], [0, 0, 1]], [4, [-1, 0, 0], [0, 0, 1], [0, 1, 0]]
];
// Unit cube centred on the origin with cut edges and sunk pips
export function buildDie(name) {
  const L = DICE_LOOKS[name] || DICE_LOOKS.ivory, m = new Mesh(300), h = 0.5, c = 0.4;
  const body = rgb(L.body), edge = rgb(L.edge);
  const at = (n, u, v, d, a, b) => [0, 1, 2].map((i) => n[i] * d + u[i] * a + v[i] * b);
  for (const [val, n, u, v] of DIE_FACES) {
    m.quad([[-c, -c], [c, -c], [c, c], [-c, c]].map(([a, b]) => at(n, u, v, h, a, b)), body, L.shine || 0, null, n);
    // bevel towards each neighbour; every edge is shared, so draw half of it from both sides
    for (const [a0, b0, a1, b1] of [[-c, -c, c, -c], [c, -c, c, c], [c, c, -c, c], [-c, c, -c, -c]]) {
      const mid = (a, b) => at(n, u, v, (h + c) / 2, Math.abs(a0 + a1) > 0.01 ? Math.sign(a) * (h + c) / 2 : a, Math.abs(b0 + b1) > 0.01 ? Math.sign(b) * (h + c) / 2 : b);
      const outer = [mid(a1, b1), mid(a0, b0)];
      m.quad([at(n, u, v, h, a1, b1), at(n, u, v, h, a0, b0), outer[1], outer[0]], edge, 0);
    }
    const pip = rgb(val === 1 ? L.one : L.pip), r = val === 1 ? 0.13 : 0.078, sides = 10;
    for (const [px, py] of PIP_AT[val]) {
      const x = px * 0.225, y = py * 0.225, ring = (k, q) => at(n, u, v, h + 0.004, x + Math.cos((k / sides) * 6.2832) * q, y + Math.sin((k / sides) * 6.2832) * q);
      for (let k = 0; k < sides; k += 2) m.quad([at(n, u, v, h + 0.004, x, y), ring(k, r), ring(k + 1, r), ring(k + 2, r)], pip, L.glow || 0, null, n);
    }
  }
  // corners
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
    const q = (h + c) / 2, t = [[x * q, y * q, z * c], [x * c, y * q, z * q], [x * q, y * c, z * q]];
    m.quad(x * y * z > 0 ? t : [t[0], t[2], t[1]], edge);
  }
  return m;
}
