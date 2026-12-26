// The live board: a floating island rendered with WebGL2. The game engine tells it where heroes are
// and who owns what; it draws the scene and reports where things ended up on screen.
import { m4, add, sub, mulS, norm, cross, mix, mix3, clamp, lin, rgb, program, texture, Targets, seeded } from './gl.js';
import { Mesh, STRIDE, makeTrack, buildTerrain, buildScenery, buildSlabs, buildLandmarks, buildProperty, castleTier, buildArena, buildDie, plotOf, accentOf, TILE_TOP, WATER, PEAK } from './build.js';
import { SpriteAtlas, BOARD_SIZE } from './sprites.js';
import { throwPose, shakePose, LANDINGS } from './dice.js';
import * as S from './shaders.js';

const SPRITE_STRIDE = 28;
const MAP_PITCH = 1.2; // the map camera: high enough to read every tile, low enough to keep the buildings standing

// Light and sky for a normal round and for every world event.
const MOODS = {
  calm: { sun: [1.75, 1.36, 0.92], sky: [0.44, 0.46, 0.76], ground: [0.27, 0.2, 0.32], fog: '#5b4a9a', top: '#17123c', low: '#5a4197', a: '#231d55', b: '#7f66bd', moon: '#cdd8ff', grade: [1, 1, 1], stars: 1, near: 62, span: 95 },
  blood: { sun: [1.95, 0.66, 0.5], sky: [0.5, 0.25, 0.38], ground: [0.4, 0.14, 0.2], fog: '#6b1f3a', top: '#22061c', low: '#7a1f38', a: '#35102a', b: '#c4414a', moon: '#ff4b3f', grade: [1.06, 0.96, 0.96], stars: 0.5, near: 50, span: 80 },
  market: { sun: [1.95, 1.65, 1.15], sky: [0.5, 0.56, 0.76], ground: [0.46, 0.38, 0.34], fog: '#8fa6dc', top: '#2f5fb0', low: '#f3bf95', a: '#6d86c9', b: '#ffe2c0', moon: '#fff3d0', grade: [1.03, 1, 0.97], stars: 0, near: 70, span: 110 },
  fog: { sun: [0.95, 1.0, 1.08], sky: [0.56, 0.6, 0.7], ground: [0.42, 0.42, 0.5], fog: '#93a3bd', top: '#5a6a88', low: '#9fb0c8', a: '#74859f', b: '#c5d2e2', moon: '#e8f0ff', grade: [0.98, 1, 1.03], stars: 0, near: 12, span: 52 },
  stars: { sun: [0.9, 1.12, 1.8], sky: [0.34, 0.38, 0.8], ground: [0.2, 0.2, 0.42], fog: '#2a3a8c', top: '#070a2a', low: '#2b3f9c', a: '#141b52', b: '#4f73d6', moon: '#e2ecff', grade: [0.98, 1, 1.08], stars: 2.2, near: 60, span: 95 },
  gold: { sun: [2.1, 1.55, 0.86], sky: [0.5, 0.44, 0.58], ground: [0.42, 0.3, 0.28], fog: '#9a6a6c', top: '#3d2a68', low: '#d98a6a', a: '#5b3a72', b: '#d99a86', moon: '#fff0c0', grade: [1.05, 1, 0.93], stars: 0.3, near: 64, span: 95 }
};
// A match is one evening: daylight at the start, the sun sets as the levels rise, the last hour belongs to the mountain.
const HOURS = [
  { sun: [1.98, 1.76, 1.36], sky: [0.5, 0.6, 0.88], ground: [0.36, 0.33, 0.36], fog: '#6c9fd6', top: '#1f5cb8', low: '#7fbbea', a: '#4684c8', b: '#d6eaff', moon: '#fff4cc', grade: [1.02, 1.01, 0.99], stars: 0, near: 72, span: 115 },
  { sun: [2.25, 1.24, 0.7], sky: [0.6, 0.44, 0.64], ground: [0.42, 0.27, 0.32], fog: '#a8627e', top: '#3a2c7c', low: '#f08a78', a: '#6a3f86', b: '#ff9f92', moon: '#ffdca6', grade: [1.03, 0.99, 0.97], stars: 0.25, near: 64, span: 98 },
  { ...MOODS.calm, sun: [1.3, 1.1, 0.96], sky: [0.38, 0.42, 0.8], ground: [0.22, 0.18, 0.33], top: '#120d36', low: '#4a368a', a: '#1a1645', b: '#6a57ad' },
  { sun: [1.72, 0.94, 0.7], sky: [0.44, 0.32, 0.54], ground: [0.44, 0.19, 0.2], fog: '#4a2142', top: '#140a1e', low: '#562440', a: '#26122e', b: '#8a4450', moon: '#ff7450', grade: [1.05, 0.98, 0.96], stars: 0.9, near: 56, span: 88 }
];
const blend = (a, b, k) => Object.fromEntries(Object.keys(a).map((n) => [n, Array.isArray(a[n]) ? mix3(a[n], b[n], k) : mix(a[n], b[n], k)]));
const vectorMood = (m) => ({ ...m, fog: lin(m.fog), top: lin(m.top), low: lin(m.low), a: lin(m.a), b: lin(m.b), moon: lin(m.moon) });
const EVENING = HOURS.map(vectorMood);
const FLIGHT = 6.6; // radius of the dragon's rounds over the lake
const SUN = norm([0.34, 0.74, 0.62]);
const smooth = (t) => t * t * (3 - 2 * t);

export class World3D {
  static create(canvas) {
    try {
      const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
      return gl ? new World3D(canvas, gl) : null;
    } catch (e) {
      console.warn('[3D] kullanılamıyor:', e);
      return null;
    }
  }

  constructor(canvas, gl) {
    this.canvas = canvas;
    this.gl = gl;
    this.time = 0;
    this.lost = false;
    this.scale = 1; // adaptive resolution
    this.slow = 0;
    this.random = seeded(99);
    this.mood = vectorMood(MOODS.calm);
    this.moodName = 'calm';
    this.hour = this.hourGoal = 2; // see HOURS
    this.awake = 0; // 0 … 1: the dragon has left its peak
    this.cam = null;
    this.focus = { pos: null, yaw: 0, pitch: 0 };
    this.puffs = [];
    this.meteors = 0;
    this.flashes = []; // lights of the blows in a fight
    this.shake = 0;
    this.heroes = [];
    this.sizes = new Map(); // hero id → smoothed height
    this.slots = new Map(); // hero id → smoothed standing place
    this.builds = new Map(); // tile → { key, start }
    this.fades = new Map();
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.setup(); if (this.tiles) this.load(this.tiles); });
    this.setup();
  }

  setup() {
    const gl = this.gl;
    this.pSolid = program(gl, S.SOLID_VS, S.SOLID_FS);
    this.pDepth = program(gl, S.DEPTH_VS, S.DEPTH_FS);
    this.pSprite = program(gl, S.SPRITE_VS, S.SPRITE_FS);
    this.pSpriteDepth = program(gl, S.SPRITE_DEPTH_VS, S.SPRITE_DEPTH_FS);
    this.pPuff = program(gl, S.PUFF_VS, S.PUFF_FS);
    this.pWater = program(gl, S.WATER_VS, S.WATER_FS);
    this.pSky = program(gl, S.FULL_VS, S.SKY_FS);
    this.pDown = program(gl, S.FULL_VS, S.DOWN_FS);
    this.pUp = program(gl, S.FULL_VS, S.UP_FS);
    this.pFinal = program(gl, S.FULL_VS, S.FINAL_FS);
    this.targets = new Targets(gl);
    this.atlas = new SpriteAtlas(gl);
    this.empty = gl.createVertexArray();
    this.shadowSize = Math.min(window.matchMedia('(pointer: coarse)').matches ? 1536 : 2048, gl.getParameter(gl.MAX_TEXTURE_SIZE));
    this.shadowTex = texture(gl, this.shadowSize, this.shadowSize, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.shadowFb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.spriteBatch = this.batch(SPRITE_STRIDE, 512);
    this.casterBatch = this.batch(SPRITE_STRIDE, 512);
    this.puffBatch = this.batch(SPRITE_STRIDE, 1400);
    this.dieMeshes = new Map();
    this.dice = [];
    this.waterMesh = null;
    this.ground = this.structures = this.marks = null;
  }

  // ---------- buffers ----------
  bindFormat(stride) {
    const gl = this.gl;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    if (stride === STRIDE) gl.vertexAttribPointer(1, 3, gl.BYTE, true, stride, 12);
    else gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 12);
    const o = stride - 8;
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, stride, o);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, stride, o + 4);
  }
  upload(mesh, old = null) {
    const gl = this.gl, m = old || { vao: gl.createVertexArray(), vb: gl.createBuffer(), ib: gl.createBuffer(), n: 0 };
    const { vertices, indices } = mesh.data;
    gl.bindVertexArray(m.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vb);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, old ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, old ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    if (!old) this.bindFormat(STRIDE);
    m.n = indices.length;
    gl.bindVertexArray(null);
    return m;
  }
  batch(stride, quads) {
    const gl = this.gl, buf = new ArrayBuffer(stride * 4 * quads);
    const b = { vao: gl.createVertexArray(), vb: gl.createBuffer(), f: new Float32Array(buf), u: new Uint8Array(buf), n: 0, max: quads, stride };
    const idx = new Uint16Array(quads * 6);
    for (let i = 0; i < quads; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    gl.bindVertexArray(b.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, b.vb);
    gl.bufferData(gl.ARRAY_BUFFER, buf.byteLength, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    this.bindFormat(stride);
    gl.bindVertexArray(null);
    return b;
  }
  // quad from a foot point: right/up vectors already scaled
  push(b, p, right, up, uv, col, alpha, k0, k1) {
    if (b.n >= b.max) return;
    const { f, u, stride } = b;
    for (let c = 0; c < 4; c++) {
      const sx = c === 0 || c === 3 ? -0.5 : 0.5, sy = c > 1 ? 1 : 0;
      const at = (b.n * 4 + c) * stride, o = at / 4;
      f[o] = p[0] + right[0] * sx + up[0] * sy;
      f[o + 1] = p[1] + right[1] * sx + up[1] * sy;
      f[o + 2] = p[2] + right[2] * sx + up[2] * sy;
      f[o + 3] = c === 0 || c === 3 ? uv[0] : uv[2];
      f[o + 4] = sy ? uv[1] : uv[3];
      u[at + 20] = col[0]; u[at + 21] = col[1]; u[at + 22] = col[2]; u[at + 23] = clamp(alpha) * 255;
      u[at + 24] = clamp(k0) * 255; u[at + 25] = clamp(k1) * 255;
    }
    b.n++;
  }
  drawBatch(b) {
    if (!b.n) return;
    const gl = this.gl;
    gl.bindVertexArray(b.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, b.vb);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, b.u, 0, b.n * 4 * b.stride);
    gl.drawElements(gl.TRIANGLES, b.n * 6, gl.UNSIGNED_SHORT, 0);
  }

  // ---------- the world ----------
  load(tiles) {
    const gl = this.gl;
    this.tiles = tiles;
    this.track = makeTrack(tiles.length);
    const land = this.land = buildTerrain(this.track);
    this.rim = World3D.rimOf(land.cells);
    this.lights = buildScenery(this.track, land, land.mesh);
    buildSlabs(this.track, tiles, land.mesh);
    this.lights.push(...buildLandmarks(this.track, tiles, land, land.mesh));
    this.ground = this.upload(land.mesh);
    land.mesh = null;
    this.sites = this.track.tiles.map((p) => plotOf(p));
    // the deed of each colour group that carries its castle
    const groups = {};
    for (const t of tiles) if (t.type === 'dungeon') (groups[t.group] ||= []).push(t.index);
    this.keeps = Object.fromEntries(Object.entries(groups).map(([g, list]) => [g, list[Math.floor((list.length - 1) / 2)]]));
    this.plots = this.track.tiles.map((p) => {
      const s = plotOf(p), g = land.groundAt(s.x, s.z);
      return Math.max(p.y - 0.14, g ? Math.min(g.y, p.y + 0.12) : p.y);
    });
    // distance to the nearest shore, for the lake
    const { N, shore } = land, dist = new Float32Array(N * N).fill(-1);
    let edge = [];
    for (let i = 0; i < N * N; i++) if (!shore[i]) { dist[i] = 0; edge.push(i); }
    for (let step = 1; edge.length; step++) {
      const next = [];
      for (const i of edge) for (const j of [i - 1, i + 1, i - N, i + N]) if (j >= 0 && j < N * N && dist[j] < 0) { dist[j] = step; next.push(j); }
      edge = next;
    }
    const wide = 2.6, big = (N + 40) * 0.5;
    if (this.shoreTex) gl.deleteTexture(this.shoreTex);
    // one extra cell of water runs under the banks so no gap shows
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.shoreTex = texture(gl, N, N, gl.R8, gl.RED, gl.UNSIGNED_BYTE, gl.LINEAR, Uint8Array.from(dist, (d, i) => {
      if (d > 0) return clamp(0.12 + d / 9) * 255;
      const near = [i - 1, i + 1, i - N, i + N].some((j) => dist[j] > 0);
      return near ? 25 : 0;
    }));
    this.span = N * 0.5;
    const w = new Mesh(4), h = this.span / 2;
    w.quad([[-h, WATER, h], [h, WATER, h], [h, WATER, -h], [-h, WATER, -h]], [0, 0, 0], 0, null, [0, 1, 0]);
    this.waterMesh = this.upload(w);
    this.markMesh = new Mesh(400);
    this.marks = this.upload(this.markMesh, { vao: gl.createVertexArray(), vb: gl.createBuffer(), ib: gl.createBuffer(), n: 0 });
    gl.bindVertexArray(this.marks.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.marks.vb);
    this.bindFormat(STRIDE);
    gl.bindVertexArray(null);
    this.structureKey = '';
  }

  // Rebuild the buildings only when a deed or a level changed (or one is still growing).
  updateStructures(state) {
    const owners = new Map(state.players.map((p) => [p.id, p.color]));
    let key = '', growing = false;
    const list = [];
    for (const p of this.track.tiles) {
      const st = state.boardState[p.i];
      if (!st) continue;
      const own = st.ownerId ? owners.get(st.ownerId) || null : null;
      const tile = this.tiles[p.i], tier = own ? castleTier(state, tile, st, this.keeps[tile.group]) : 0;
      const k = `${st.level}|${own}|${tier}`;
      const prev = this.builds.get(p.i);
      if (!prev) this.builds.set(p.i, { key: k, tier, start: -9 });
      else if (prev.key !== k) this.builds.set(p.i, { key: k, tier, start: this.time, rising: tier > prev.tier });
      const now = this.builds.get(p.i), age = this.time - now.start;
      let grow = 1, rise = 1;
      if (now.rising && age < 1.7) {
        growing = true;
        rise = smooth(clamp(age / 1.6));
        this.shake = Math.max(this.shake, 0.35 * (1 - rise));
        const s = this.sites[p.i], a = this.random() * 6.28;
        this.puff({ x: s.x + Math.cos(a) * 1.4, y: this.plots[p.i] + 0.1, z: s.z + Math.sin(a) * 1.2, vx: Math.cos(a) * 1.3, vy: 0.7 + this.random(), vz: Math.sin(a) * 1.3, g: -1.5, drag: 2, life: 0.8, size: 0.26, col: [226, 205, 170], a: 0.75, cover: 1 });
      }
      if (age < 0.7 && !now.rising) {
        growing = true;
        const t = clamp(age / 0.62);
        grow = 1 + Math.sin(t * Math.PI * 1.7) * 0.22 * (1 - t) - (1 - t) ** 3 * 0.75;
      }
      list.push([p, st, own, grow, rise, tier]);
      key += k + ',';
    }
    if (key === this.structureKey && !growing && !this.wasGrowing) return;
    this.structureKey = key;
    this.wasGrowing = growing;
    const mesh = this.structureMesh || (this.structureMesh = new Mesh(9000));
    mesh.n = 0;
    mesh.idx.length = 0;
    for (const [p, st, own, grow, rise, tier] of list) buildProperty(mesh, p, this.tiles[p.i], st.level, own, this.plots[p.i], grow, rise, tier);
    const fresh = !this.structures;
    this.structures = this.upload(mesh, this.structures);
    if (fresh) this.gl.bindVertexArray(null);
  }

  setMood(name) {
    this.moodName = MOODS[name] ? name : 'calm';
  }
  /** 0 day, 1 sunset, 2 night, 3 the mountain is awake. The sky follows slowly, or at once for a match just opened. */
  setHour(hour, now = false) {
    this.hourGoal = hour;
    if (!now) return;
    this.hour = hour;
    this.awake = hour > 2 ? 1 : 0;
    this.mood = { ...this.skyNow() };
  }
  skyNow() {
    if (this.moodName !== 'calm') return vectorMood(MOODS[this.moodName]);
    const i = Math.min(2, Math.floor(this.hour));
    return blend(EVENING[i], EVENING[i + 1], this.hour - i);
  }

  // A blast from the top of the mountain
  erupt(power = 1) {
    this.shake = Math.max(this.shake, 0.55 * power);
    for (let j = 0; j < 46 * power; j++) {
      const a = this.random() * 6.28, s = 0.5 + this.random() * 2.6;
      this.puff({ x: Math.cos(a) * 0.5, y: PEAK + 0.5, z: Math.sin(a) * 0.5, vx: Math.cos(a) * s, vy: 6.5 + this.random() * 5.5, vz: Math.sin(a) * s, g: -8.5, life: 1.7 + this.random() * 0.8, size: 0.14 + this.random() * 0.2, col: j % 4 ? [255, 96 + this.random() * 90, 26] : [255, 232, 150], trail: j % 3 ? 0 : 1 });
    }
    this.puff({ x: 0, y: PEAK + 1, z: 0, life: 0.7, size: 9 * power, col: [255, 130, 50], a: 0.8, shape: 0.5 });
  }
  // Smoke, embers and a blast every few seconds while the mountain is awake
  volcano(dt) {
    this.lavaEmit = Math.min(4, (this.lavaEmit || 0) + dt * 30 * this.awake);
    while (this.lavaEmit > 1) {
      this.lavaEmit--;
      const a = this.random() * 6.28, s = this.random();
      this.puff({ x: Math.cos(a) * 0.7, y: PEAK + 0.4, z: Math.sin(a) * 0.7, vx: Math.cos(a) * (0.4 + s), vy: 3 + this.random() * 4, vz: Math.sin(a) * (0.4 + s), g: -5, life: 1.5, size: 0.13 + s * 0.15, col: [255, 110 + s * 110, 34] });
      if (this.random() < 0.3) this.puff({ x: (s - 0.5) * 1.2, y: PEAK + 1.6, z: (this.random() - 0.5) * 1.2, vx: 0.7 + s * 0.5, vy: 1.9, vz: -0.3, life: 4.6, size: 1.3 + s * 1.3, col: [70, 46, 64], a: 0.55, cover: 1, wave: s });
    }
    this.nextBlast = (this.nextBlast ?? 5) - dt * this.awake;
    if (this.nextBlast < 0) { this.nextBlast = 5 + this.random() * 5; this.erupt(0.55); }
  }

  // ---------- effects ----------
  puff(o) {
    if (this.puffs.length < 1100) this.puffs.push({ vx: 0, vy: 0, vz: 0, g: 0, t: 0, life: 1, size: 0.08, col: [255, 255, 255], a: 1, shape: 0, cover: 0, drag: 0, ...o });
  }
  tilePoint(i, up = 0) {
    const p = this.track.at(i);
    return [p.x, p.y + TILE_TOP + up, p.z];
  }
  dust(i, hex = '#f3dcae') {
    const [x, y, z] = this.tilePoint(i), c = rgb(hex);
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * 6.28 + this.random();
      this.puff({ x: x + Math.cos(a) * 0.3, y: y + 0.03, z: z + Math.sin(a) * 0.3, vx: Math.cos(a) * 1.5, vy: 0.5 + this.random() * 0.6, vz: Math.sin(a) * 1.5, g: -1.6, drag: 3, life: 0.5, size: 0.11, col: c, a: 0.8, cover: 1 });
    }
  }
  burst(i, hex, n = 34, up = 0.3) {
    const [x, y, z] = this.tilePoint(i, up), c = rgb(hex);
    for (let k = 0; k < n; k++) {
      const a = this.random() * 6.28, s = 1 + this.random() * 2.4;
      this.puff({ x, y, z, vx: Math.cos(a) * s, vy: 2.2 + this.random() * 3.4, vz: Math.sin(a) * s, g: -7, life: 0.8 + this.random() * 0.6, size: 0.07 + this.random() * 0.07, col: k % 3 ? c : [255, 246, 214] });
    }
    this.puff({ x, y: y + 0.4, z, life: 0.5, size: 4.2, col: c, a: 0.75, shape: 0.5 });
  }
  coins(i, n) {
    const [x, y, z] = this.tilePoint(i, 0.6);
    for (let k = 0; k < Math.min(26, n); k++) {
      const a = this.random() * 6.28, s = 0.4 + this.random() * 1.3;
      this.puff({ x, y, z, vx: Math.cos(a) * s, vy: 3 + this.random() * 2.2, vz: Math.sin(a) * s, g: -9, life: 0.95, size: 0.13, col: k % 4 ? [255, 200, 50] : [255, 240, 160], floor: y - 0.58 });
    }
  }
  beam(i, hex, life = 1.1, wide = 1.5) {
    const [x, y, z] = this.tilePoint(i);
    this.puff({ x, y, z, life, size: wide, tall: 7, col: rgb(hex), a: 0.9, shape: 1 });
  }

  ambience(dt, focus) {
    this.emit = Math.min(3, (this.emit || 0) + dt * 34);
    while (this.emit > 1) {
      this.emit--;
      const near = this.random() < 0.6 && focus !== null;
      const i = near ? Math.round(focus + (this.random() - 0.35) * 12) : Math.floor(this.random() * this.track.count);
      const p = this.track.at(i), zone = this.track.tiles[((i % this.track.count) + this.track.count) % this.track.count].zone;
      const x = p.x + (this.random() - 0.5) * 6, z = p.z + (this.random() - 0.5) * 6, r = this.random();
      if (zone === 'ice') this.puff({ x, y: p.y + 3.4, z, vx: 0.5, vy: -1.0, vz: 0.2, life: 3.4, size: 0.06, col: [255, 255, 255], a: 0.85, cover: 1, wave: r });
      else if (zone === 'volcano') this.puff({ x, y: p.y + 0.1, z, vx: 0.15, vy: 0.9 + r, life: 2.2, size: 0.06, col: [255, 130 + r * 70, 40], wave: r });
      else if (zone === 'autumn' || zone === 'cherry') this.puff({ x, y: p.y + 2.4, z, vx: 0.8, vy: -0.7, vz: 0.3, life: 3.2, size: 0.09, col: zone === 'cherry' ? [255, 170, 205] : [255, 150 + r * 60, 60], a: 0.95, cover: 1, wave: r });
      else if (zone === 'swamp' || zone === 'highland' || zone === 'town') this.puff({ x, y: p.y + 0.4 + r, z, vy: 0.12, life: 3, size: 0.07, col: [215, 255, 120], wave: r, blink: 1 });
      else this.puff({ x, y: p.y + 0.3 + r, z, vy: 0.35, life: 2.8, size: 0.06, col: zone === 'grave' ? [175, 150, 255] : [255, 215, 120], wave: r, blink: 1 });
      if (this.random() < 0.3) this.puff({ x: (r - 0.5) * 2, y: PEAK + 0.6, z: (this.random() - 0.5) * 2, vx: (r - 0.5) * 0.6, vy: 1.6, life: 2.4, size: 0.08, col: [255, 140, 50], wave: r });
    }
    if (this.moodName === 'stars') {
      this.meteors += dt;
      if (this.meteors > 0.28) {
        this.meteors = 0;
        const a = this.random() * 6.28, d = this.random() * 16;
        this.puff({ x: Math.cos(a) * d + 6, y: 13, z: Math.sin(a) * d - 3, vx: -6, vy: -10, vz: 2, life: 1.5, size: 0.16, col: [190, 215, 255], trail: 1 });
      }
    }
  }

  // ---------- camera ----------
  // view = { mode: 'iso'|'map'|'follow', portrait, pos, close, orbit, scout, panX, panY, zoom, top, bottom, moment }
  aim(view, dt) {
    const T = this.track, aspect = this.canvas.width / this.canvas.height;
    const free = [clamp(view.top ?? 0, 0, 0.6), clamp(view.bottom ?? 1, 0.4, 1)];
    const mid = (free[0] + free[1]) / 2, room = free[1] - free[0];
    let fov = 0.56, eye, look;
    if (this.focus.pos === null) this.focus.pos = view.pos;
    let gap = ((view.pos - this.focus.pos) % T.count + T.count * 1.5) % T.count - T.count / 2;
    const quick = 1 - Math.exp(-dt * (Math.abs(gap) > 9 ? 3.2 : view.walking ? 12 : 6.5));
    this.focus.pos += gap * quick;
    const at = (q) => { const p = T.at(q); return [p.x, p.y, p.z]; };
    const pos = this.focus.pos + (view.scout || 0);
    const here = at(pos);

    if (view.mode === 'follow' && view.portrait) {
      // chase camera: the road climbs the screen, the dragon's peak on the right
      const ahead = at(pos + 3.4), back = at(pos - 2);
      const f = norm([ahead[0] - back[0], 0, ahead[2] - back[2]]);
      let yaw = Math.atan2(f[0], f[2]) + (view.orbit || 0) - 0.3;
      const turn = Math.atan2(Math.sin(yaw - this.focus.yaw), Math.cos(yaw - this.focus.yaw));
      this.focus.yaw += turn * (this.cam ? 1 - Math.exp(-dt * 3.4) : 1);
      yaw = this.focus.yaw;
      const d = [Math.sin(yaw), 0, Math.cos(yaw)], z = 1 / view.zoom;
      const near = view.close;
      const dist = mix(13.4, 11.8, near) * z, rise = mix(9.6, 8.0, near) * z;
      look = add(here, add(mulS(d, mix(3.0, 1.9, near)), [0, 0.35, 0]));
      const inward = norm([-here[0], 0, -here[2]]);
      look = add(look, mulS(inward, mix(0.75, 0.95, near)));
      eye = add(look, add(mulS(d, -dist), [0, rise, 0]));
      fov = 0.74;
    } else {
      // the map hangs over the island and shows all of it; otherwise a tall screen looks at the
      // island square-on and a wide one at its corner
      const map = view.mode === 'map';
      const yaw = map ? 0 : (view.portrait ? 0.1 : Math.PI / 4) + (view.orbit || 0), pitch = map ? MAP_PITCH : view.portrait ? 0.92 : 0.72;
      this.focus.yaw = yaw + Math.PI;
      const d = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
      if (map) fov = 0.5;
      const { far, lift } = this.fit(d, fov, aspect, map ? room * 0.97 : room, map);
      const follow = view.mode === 'follow' ? 0.72 : 0;
      const c = clamp(Math.max(follow, view.close));
      const dist = mix(far, 19, smooth(c)) / view.zoom;
      const centre = [-d[0] * lift, 0, -d[2] * lift];
      look = mix3(centre, add(here, mulS(norm([-here[0], 0, -here[2]]), 1.2)), clamp(c * 1.12));
      const right = [Math.cos(yaw), 0, -Math.sin(yaw)], fwd = [-Math.sin(yaw), 0, -Math.cos(yaw)];
      const unit = (dist * Math.tan(fov / 2) * 2) / this.canvas.height;
      look = add(look, add(mulS(right, -(view.panX || 0) * unit), mulS(fwd, ((view.panY || 0) * unit) / Math.sin(pitch))));
      eye = add(look, mulS(d, dist));
    }
    if (view.moment) {
      const p = T.tiles[view.moment.i], w = Math.sin(clamp(view.moment.progress) * Math.PI) ** 0.8;
      const target = [p.x + p.m[0] * 1.3, p.y + 0.8, p.z + p.m[1] * 1.3];
      const from = norm(sub(eye, look));
      look = mix3(look, target, w * 0.85);
      eye = mix3(eye, add(target, mulS(from, 11)), w * 0.62);
    }
    if (view.fest?.peak) {
      // a look at the waking mountain
      const q = clamp(view.fest.progress), w = smooth(clamp(q / 0.2)) * smooth(clamp((1 - q) / 0.2)), from = norm([eye[0] - look[0], 0, eye[2] - look[2]]);
      const target = [0, PEAK + 1.6, 0], far = view.portrait ? 25 : 21;
      look = mix3(look, target, w);
      eye = mix3(eye, add(target, [from[0] * far, view.portrait ? 9 : 7, from[2] * far]), w);
    } else if (view.fest) {
      // half a turn around the new castle
      const p = T.tiles[view.fest.i], s = plotOf(p), q = clamp(view.fest.progress);
      const w = smooth(clamp(q / 0.14)) * smooth(clamp((1 - q) / 0.14)), a = Math.atan2(-p.m[0], -p.m[1]) + (q - 0.5) * 1.9;
      const target = [s.x, p.y + 1.9, s.z], far = view.portrait ? 12.6 : 10;
      look = mix3(look, target, w);
      eye = mix3(eye, add(target, [Math.sin(a) * far, view.portrait ? 5.2 : 4.4, Math.cos(a) * far]), w);
    }
    const goal = { eye, look, fov, lens: [0, (0.5 - mid) * 2] };
    if (!this.cam || dt > 0.4) this.cam = goal;
    else {
      const k = 1 - Math.exp(-dt * (view.walking ? 8.5 : 5.2));
      this.cam = { eye: mix3(this.cam.eye, eye, k), look: mix3(this.cam.look, look, k), fov: mix(this.cam.fov, fov, k), lens: [0, mix(this.cam.lens[1], goal.lens[1], k)] };
    }
    let e = this.cam.eye;
    if (this.shake > 0.001) {
      const s = this.shake * 0.22;
      e = add(e, [Math.sin(this.time * 61) * s, Math.sin(this.time * 47) * s, Math.cos(this.time * 53) * s]);
      this.shake *= Math.exp(-dt * 6);
    }
    const V = m4.lookAt(e, this.cam.look), P = m4.perspective(this.cam.fov, aspect, 0.6, 210);
    P[9] = -this.cam.lens[1];
    this.vp = m4.mul(P, V);
    this.eye = e;
    this.fwd = norm(sub(this.cam.look, e));
    this.right = norm(cross(this.fwd, [0, 1, 0]));
    this.up = cross(this.right, this.fwd);
    this.tan = [Math.tan(this.cam.fov / 2) * aspect, Math.tan(this.cam.fov / 2)];
  }

  // The outermost ground cell in each direction: what a camera has to fit to show the whole island.
  static rimOf(cells, slices = 72) {
    const far = new Array(slices).fill(null);
    for (const q of cells) {
      if (!q || !q.outside) continue;
      const i = Math.floor(((Math.atan2(q.z, q.x) / (Math.PI * 2) + 1) % 1) * slices), d = Math.hypot(q.x, q.z);
      if (!far[i] || d > far[i][0]) far[i] = [d, [q.x, q.y, q.z]];
    }
    return far.filter(Boolean).map((q) => q[1]);
  }

  // Distance and offset at which the whole island fills the free part of the screen.
  fit(d, fov, aspect, room, whole = false) {
    const key = [d[0], d[1], aspect, room, whole ? 1 : 0].map((v) => v.toFixed(3)).join();
    if (this.fitted?.key === key) return this.fitted;
    const T = this.track, h = T.half + 1.4, pts = [];
    for (const p of T.tiles) pts.push([p.x + p.n[0] * 1.5, p.y - 0.4, p.z + p.n[1] * 1.5], [p.x + p.m[0] * 2.4, p.y + 1.7, p.z + p.m[1] * 2.4]);
    pts.push([h, 0, h], [0, PEAK + 3.2, 0]);
    if (whole) pts.push(...this.rim);
    let lo = 20, hi = whole ? 190 : 140, lift = 0;
    const P = m4.perspective(fov, aspect, 1, 300);
    const span = (far, l) => {
      const c = [-d[0] * l, 0, -d[2] * l], m = m4.mul(P, m4.lookAt(add(c, mulS(d, far)), c));
      let x = 0, y0 = 9, y1 = -9;
      for (const p of pts) {
        const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
        const px = (m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, py = (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w;
        x = Math.max(x, Math.abs(px)); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
      }
      return { x, y0, y1 };
    };
    for (let k = 0; k < 18; k++) {
      const far = (lo + hi) / 2;
      // centre the island vertically at this distance
      for (let j = 0; j < 4; j++) { const s = span(far, lift); lift += ((s.y0 + s.y1) / 2) * Math.tan(fov / 2) * far / Math.max(0.3, d[1]); }
      const s = span(far, lift);
      if (s.x < 0.965 && (s.y1 - s.y0) / 2 < room) hi = far; else lo = far;
    }
    return (this.fitted = { key, far: hi, lift });
  }

  // world point → overlay pixels; `unit` = pixels per world unit there
  project(p, w, h) {
    const m = this.vp;
    if (!m) return null;
    const c = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    if (c < 0.5) return null;
    const x = (m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / c, y = (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / c;
    return { sx: (x * 0.5 + 0.5) * w, sy: (0.5 - y * 0.5) * h, unit: h / (2 * this.tan[1] * c), depth: c };
  }

  // point on the horizontal plane y under a screen position (0..1)
  under(sx, sy, y) {
    const a = (sx * 2 - 1) * this.tan[0], b = (1 - sy * 2 - this.cam.lens[1]) * this.tan[1];
    const r = norm(add(this.fwd, add(mulS(this.right, a), mulS(this.up, b))));
    const t = r[1] < -0.05 ? (y - this.eye[1]) / r[1] : 20;
    return add(this.eye, mulS(r, Math.max(3, t)));
  }

  // roll = { single, d1, d2, phase: 'shake'|'throw'|'rest'|'leave', t, look, from: [x, y] on screen }
  placeDice(roll, view) {
    this.dice.length = 0;
    if (!roll) { this.throwAt = null; return; }
    const mid = ((view.top ?? 0) + (view.bottom ?? 1)) / 2, hero = this.track.at(this.focus.pos ?? 0);
    // the landing spot is fixed when the throw starts, the camera may drift around it
    if (!this.throwAt || (roll.phase === 'shake' && !this.throwAt.shaking)) {
      const y = hero.y + 0.3, to = this.under(0.5, mid - 0.02, y), from = this.under(roll.from?.[0] ?? 0.5, roll.from?.[1] ?? Math.min(0.97, view.bottom ?? 1), y);
      const far = Math.hypot(...sub(to, this.eye));
      this.throwAt = { to, from, size: far * this.tan[1] * 2 * (view.portrait ? 0.074 : 0.088), right: [...this.right], yaw: Math.atan2(this.fwd[0], this.fwd[2]), hits: 0 };
    }
    const T = this.throwAt;
    T.shaking = roll.phase === 'shake';
    const values = roll.single ? [roll.d1] : [roll.d1, roll.d2];
    values.forEach((value, i) => {
      const hand = roll.single ? -1 : i * 2 - 1, side = roll.single ? 0 : hand * T.size * 0.95;
      const o = { from: add(T.from, mulS(T.right, side * 0.7)), to: add(T.to, add(mulS(T.right, side), [0, 0, 0])), size: T.size, value, hand, yaw: T.yaw + 0.62 + hand * 0.33 };
      const pose = T.shaking ? shakePose(this.time, o) : throwPose(roll.phase === 'throw' ? roll.t * (i ? 0.96 : 1.04) : 1, o);
      const k = T.size * (roll.phase === 'leave' ? Math.max(0.001, 1 - roll.t) ** 0.6 : 1), m = pose.m, p = pose.p;
      if (roll.phase === 'leave') p[1] += roll.t * T.size * 0.8;
      this.dice.push({ look: roll.look, at: p, model: new Float32Array([m[0] * k, m[1] * k, m[2] * k, 0, m[3] * k, m[4] * k, m[5] * k, 0, m[6] * k, m[7] * k, m[8] * k, 0, p[0], p[1], p[2], 1]) });
    });
    // knocks: sound and dust as each hop ends
    while (roll.phase !== 'shake' && T.hits < LANDINGS.length && (roll.phase !== 'throw' || roll.t >= LANDINGS[T.hits][0])) {
      const strength = LANDINGS[T.hits++][1];
      window.retroAudio?.dieHit?.(strength);
      if (!roll.single) setTimeout(() => window.retroAudio?.dieHit?.(strength * 0.8), 34);
      this.shake = Math.max(this.shake, strength * 0.45);
      for (const d of this.dice) for (let j = 0; j < 7 * strength; j++) {
        const a = this.random() * 6.28;
        this.puff({ x: d.at[0], y: T.to[1] + 0.04, z: d.at[2], vx: Math.cos(a) * 2.2 * T.size, vy: 1.2 * T.size, vz: Math.sin(a) * 2.2 * T.size, g: -3, drag: 3, life: 0.45, size: 0.12 * T.size, col: [255, 236, 190], a: 0.7, cover: 1 });
      }
    }
  }
  // screen anchor of the resting dice, for the total
  diceAnchor(w, h) {
    if (!this.throwAt) return null;
    return this.project([this.throwAt.to[0], this.throwAt.to[1], this.throwAt.to[2]], w, h);
  }
  drawDice(P) {
    const gl = this.gl;
    for (const d of this.dice) {
      if (!this.dieMeshes.has(d.look)) this.dieMeshes.set(d.look, this.upload(buildDie(d.look)));
      const m = this.dieMeshes.get(d.look);
      gl.uniformMatrix4fv(P.u.uModel, false, d.model);
      gl.bindVertexArray(m.vao);
      gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0);
    }
  }

  // Where each hero stands: alone in the middle, or fanned out over the slab.
  stand(state, anims) {
    const count = this.track.count, groups = new Map(), out = [];
    state.players.forEach((p) => {
      const a = anims[p.id];
      if (a?.walking && a.path?.elapsed > 0) return;
      const i = Math.round(a?.currPos ?? p.position) % count;
      if (!groups.has(i)) groups.set(i, []);
      groups.get(i).push(p.id);
    });
    state.players.forEach((player, idx) => {
      const a = anims[player.id], walking = Boolean(a?.walking && a.path?.elapsed > 0), pos = a?.currPos ?? player.position;
      const i = Math.round(pos) % count, t = this.track.tiles[i], group = groups.get(i) || [player.id];
      const j = group.indexOf(player.id), n = group.length;
      let off = [0, 0];
      if (!walking) {
        const s = n === 1 ? 0 : (j - (n - 1) / 2) * (n > 2 ? 0.44 : 0.58), q = n === 1 ? 0.14 : 0.2 - (j % 2) * 0.2;
        off = [t.f[0] * s - t.m[0] * q, t.f[1] * s - t.m[1] * q];
      }
      const was = this.slots.get(player.id) || off;
      const now = [mix(was[0], off[0], 0.2), mix(was[1], off[1], 0.2)];
      this.slots.set(player.id, now);
      const p = this.track.at(pos);
      const ahead = this.track.at(pos + 0.4 * Math.sign(a?.path?.distance || 1));
      const heading = [ahead.x - p.x, 0, ahead.z - p.z];
      const face = heading[0] * this.right[0] + heading[2] * this.right[2] >= -0.001 ? 1 : -1;
      out.push({ player, idx, walking, i, ground: [p.x + now[0], p.y + TILE_TOP, p.z + now[1]], lift: (a?.lift || 0) / 17, face });
    });
    return out;
  }

  // ---------- frame ----------
  frame(dt, scene) {
    if (this.lost || !this.track) return;
    const { state, anims, view } = scene;
    this.enter('board');
    this.time += dt;
    this.resize(dt);
    if (!this.targets.ms) return; // the screen is not laid out yet
    this.hour += (this.hourGoal - this.hour) * (1 - Math.exp(-dt * 0.55));
    this.awake = clamp(this.awake + (this.hourGoal > 2 && !scene.finale ? dt : -dt) / 2.6);
    const goal = this.skyNow(), k = 1 - Math.exp(-dt * 1.7), m = this.mood;
    for (const n of Object.keys(goal)) m[n] = Array.isArray(goal[n]) ? mix3(m[n], goal[n], k) : mix(m[n], goal[n], k);
    this.updateStructures(state);
    this.aim(view, dt);
    this.heroes = this.stand(state, anims);
    this.ambience(dt, view.pos);
    if (this.hourGoal > 2) this.volcano(dt);
    this.placeDice(scene.roll, view);
    this.compose(dt, scene);
    this.render(view);
  }

  // The battle ground of a dungeon. The overlay draws the fighters; this lines the 3D floor up with their feet.
  // view = { key, tile, finale, feet: 0..1 down the screen, unit: screen heights per world unit, casters, dim }
  frameArena(dt, view) {
    if (this.lost || !this.track) return;
    this.enter('arena');
    this.time += dt;
    this.resize(dt);
    if (!this.targets.ms) return; // the screen is not laid out yet
    const goal = view.finale ? vectorMood(MOODS.blood) : this.skyNow(), k = 1 - Math.exp(-dt * 3), m = this.mood;
    for (const n of Object.keys(goal)) m[n] = Array.isArray(goal[n]) ? mix3(m[n], goal[n], k) : mix(m[n], goal[n], k);
    if (this.arena?.key !== view.key) {
      const zone = this.track.tiles[view.tile.index]?.zone || 'grave';
      const built = buildArena(zone, view.tile.group, { finale: view.finale, tile: view.tile, phase: view.phase || 1 });
      if (view.phase > 1) this.shake = 2.4;
      this.arena = { key: view.key, zone, lights: built.lights, mesh: this.upload(built.mesh, this.arena?.mesh || null), since: this.time };
      this.puffs = [];
    }
    if (this.arena.since > this.time) this.arena.since = this.time; // a new visit replays the push-in
    const A = this.arena, aspect = this.canvas.width / this.canvas.height, fov = 0.52, tan = Math.tan(fov / 2);
    const push = clamp((this.time - A.since) / 1.1), D = (1 / (2 * tan * Math.max(0.02, view.unit))) * (1 + 0.16 * (1 - push) ** 3);
    const sway = Math.sin(this.time * 0.34) * 0.22 + (1 - push) ** 3 * -1.4;
    if (view.hit > (this.lastHit || 0) + 0.2) {
      this.shake = Math.max(this.shake, 0.9);
      for (let j = 0; j < 12; j++) this.puff({ x: view.hitX + (this.random() - 0.5) * 0.4, y: 0.05, z: 0.1, vx: (this.random() - 0.5) * 3.4, vy: 1 + this.random() * 2.2, vz: this.random() * 1.2, g: -7, life: 0.6, size: 0.07 + this.random() * 0.05, col: rgb(this.track && '#e9cfa0'), cover: 1 });
    }
    this.lastHit = view.hit;
    const shake = this.shake * 0.08;
    this.shake *= Math.exp(-dt * 7);
    const eye = [sway + Math.sin(this.time * 63) * shake, 1.15 + D * 0.135 + Math.cos(this.time * 57) * shake, D], look = [sway * 0.35, 0.95, 0];
    const V = m4.lookAt(eye, look), P = m4.perspective(fov, aspect, 0.4, 90);
    const flat = m4.mul(P, V), lens = 1 - 2 * view.feet - flat[13] / flat[15];
    P[9] = -lens;
    this.cam = { eye, look, fov, lens: [0, lens] };
    this.vp = m4.mul(P, V);
    this.eye = eye;
    this.fwd = norm(sub(look, eye));
    this.right = norm(cross(this.fwd, [0, 1, 0]));
    this.up = cross(this.right, this.fwd);
    this.tan = [tan * aspect, tan];
    // weather of the region
    this.emit = Math.min(6, (this.emit || 0) + dt * 26 * (view.phase || 1));
    while (this.emit > 1) {
      this.emit--;
      const x = (this.random() - 0.5) * 12, z = -this.random() * 7 + 1.5, r = this.random(), zone = view.finale ? 'volcano' : A.zone;
      if (zone === 'ice') this.puff({ x, y: 5, z, vx: 0.5, vy: -1.4, life: 3.6, size: 0.06, a: 0.9, cover: 1, wave: r });
      else if (zone === 'volcano') this.puff({ x, y: 0.1, z, vx: 0.2, vy: 1.1 + r, life: 2.6, size: 0.06, col: [255, 130 + r * 70, 40], wave: r });
      else if (zone === 'autumn' || zone === 'cherry') this.puff({ x, y: 4.2, z, vx: 0.9, vy: -0.9, life: 4, size: 0.1, col: zone === 'cherry' ? [255, 170, 205] : [255, 150 + r * 60, 60], cover: 1, wave: r });
      else this.puff({ x, y: 0.3 + r * 2, z, vy: 0.2, life: 3, size: 0.06, col: zone === 'grave' ? [175, 150, 255] : zone === 'astral' ? [255, 215, 120] : [215, 255, 120], wave: r, blink: 1 });
    }
    this.spriteBatch.n = this.casterBatch.n = this.puffBatch.n = 0;
    this.marks.n = 0;
    const sunRight = norm(cross([0, 1, 0], [SUN[0], 0, SUN[2]]));
    for (const q of view.casters || []) this.push(this.casterBatch, [q.x, -0.02, 0], mulS(sunRight, q.size * q.face), [0, q.size, 0], this.atlas.character(q.sprite, this.time), [0, 0, 0], 0, 0, 0);
    this.stepPuffs(dt);
    this.shadowFocus = [0, 0, -2];
    this.shadowReach = 12;
    this.flashes = this.flashes.filter((q) => (q.t += dt) < q.life);
    const flashes = this.flashes.map((q) => ({ ...q, k: q.k * (1 - q.t / q.life) ** 2 }));
    this.render({ portrait: view.portrait, mode: 'arena', dim: view.dim, focus: view.feet - 0.1, arena: { ...A, lights: [...flashes, ...A.lights] } });
  }

  // A blow on the battle ground: its light falls on the walls and the floor, glowing bits fly, fall and bounce.
  // x, y: arena units (floor 0, middle of the screen 0). style: { sparks, up, fall, size, life, light, beam }
  strike(x, y, hex, { sparks = 16, up = 2.4, wide = 2.6, fall = 7, size = 0.075, life = 0.42, light = 1, beam = 0 } = {}) {
    const c = rgb(hex), hot = c.map((v) => v + (255 - v) * 0.6);
    this.flashes.push({ p: [x, Math.max(0.6, y), 0.9], c: lin(hex), r: 6, k: 4.2 * light, t: 0, life });
    for (let j = 0; j < sparks; j++) {
      const a = this.random() * 6.28, s = 0.4 + this.random() * wide;
      this.puff({ x, y, z: 0.15 + this.random() * 0.2, vx: Math.cos(a) * s, vy: up * (0.35 + this.random()) + Math.sin(a) * s * 0.4, vz: this.random() * 0.8, g: -fall, life: 0.55 + this.random() * 0.6, size: size * (0.7 + this.random() * 0.8), col: j % 3 ? c : hot, floor: 0.03 });
    }
    this.puff({ x, y: y + 0.2, z: 0, life: 0.3, size: 2.6 * light, col: c, a: 0.42, shape: 0.5 });
    if (beam) this.puff({ x, y: 0, z: -0.2, life: 0.45, size: beam, tall: 9, col: hot, a: 0.95, shape: 1 });
  }

  // Particles belong to one scene; the two do not share a coordinate space
  enter(place) {
    if (this.place === place) return;
    this.place = place;
    this.flashes = [];
    this.puffs = [];
    this.trails.length = 0;
    if (place === 'board') { this.cam = null; this.arena && (this.arena.since = 1e9); }
  }

  resize(dt) {
    const c = this.canvas, w = c.clientWidth, h = c.clientHeight;
    if (w < 10 || h < 10) return;
    // Drop resolution when frames are slow. If that does not help, the display is the limit: go back.
    if (dt < 0.09) {
      this.slow = mix(this.slow || dt, dt, 0.05);
      this.wait = (this.wait || 0) + dt;
      if (!this.capped && this.wait > 2) {
        this.wait = 0;
        if (this.trial && this.slow > this.trial.slow * 0.92) { this.scale = this.trial.scale; this.capped = true; }
        else if (this.slow > 0.024 && this.scale > 0.55) { this.trial = { slow: this.slow, scale: this.scale }; this.scale -= 0.14; }
        else this.trial = null;
      }
    }
    const dpr = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(2600000 / (w * h))) * this.scale;
    const tw = Math.round(w * dpr), th = Math.round(h * dpr);
    if (Math.abs(c.width - tw) > 1 || Math.abs(c.height - th) > 1) { c.width = tw; c.height = th; }
    this.targets.resize(c.width, c.height);
  }

  // flat ring lying on a slab
  ring(p, r, w, hex, y, glow = 0.9) {
    const M = this.markMesh, c = rgb(hex), n = 24;
    M.at(p[0], y, p[2]);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2;
      M.quad([[Math.sin(a) * r, 0, Math.cos(a) * r], [Math.sin(b) * r, 0, Math.cos(b) * r], [Math.sin(b) * (r + w), 0, Math.cos(b) * (r + w)], [Math.sin(a) * (r + w), 0, Math.cos(a) * (r + w)]].reverse(), c, glow, null, [0, 1, 0]);
    }
  }
  chevron(p, dir, hex, k, y) {
    const M = this.markMesh, c = rgb(hex);
    M.at(p[0], y, p[2], Math.atan2(dir[0], dir[2]), k);
    for (const s of [-1, 1]) {
      const q = [[0, 0, 0.3], [s * 0.34, 0, -0.06], [s * 0.34, 0, -0.26], [0, 0, 0.1]];
      M.quad(s > 0 ? q : q.reverse(), c, 0.95, null, [0, 1, 0]);
    }
  }

  compose(dt, scene) {
    const { state, anims, hover, select, targets, glow, bounce } = scene, T = this.track, t = this.time, map = scene.view.mode === 'map';
    const sprites = this.spriteBatch, cast = this.casterBatch, puffs = this.puffBatch;
    sprites.n = cast.n = puffs.n = 0;
    // sprites lean toward a high camera so faces stay readable
    const lean = clamp(0.35 + -this.fwd[1] * 0.62, 0, 0.92);
    const up = norm(mix3([0, 1, 0], this.up, lean));
    const sunRight = norm(cross([0, 1, 0], [SUN[0], 0, SUN[2]]));
    const sprite = (p, uv, size, face, { tint = [0, 0, 0], amount = 0, light = 0, squash = 1, tall = 1, shadow = true, ghost = 0 } = {}) => {
      const w = size * squash * face, h = (size / squash) * tall;
      this.push(sprites, p, mulS(this.right, w), mulS(up, h), uv, tint, amount, light, ghost);
      if (shadow) this.push(cast, p, mulS(sunRight, w), [0, h, 0], uv, [0, 0, 0], 0, 0, 0);
    };
    const M = this.markMesh;
    M.n = 0;
    M.idx.length = 0;

    // residents of every tile
    const mystery = new Set(state.mysteryTiles || []);
    for (const p of T.tiles) {
      const tile = this.tiles[p.i], top = p.y + TILE_TOP;
      const lit = Math.max(glow?.[p.i] || 0, 0);
      if (lit > 0.05) this.ring([p.x, 0, p.z], p.r - 0.12, 0.1, '#ffe780', top + 0.02 + lit * 0.02, clamp(lit));
      const special = tile.subtype === 'mystery' || mystery.has(p.i);
      const out = [p.x + p.m[0] * 0.68, top - 0.02, p.z + p.m[1] * 0.68];
      const pop = 1 + (bounce?.[p.i] || 0) * 0.02;
      const face = p.f[0] * this.right[0] + p.f[1] * this.right[2] > 0 ? -1 : 1;
      if (tile.type === 'dungeon') sprite(out, this.atlas.character(tile.sprite, t + p.i * 0.37), 1.72 * (BOARD_SIZE[tile.sprite] || 1.05) * pop, face);
      else if (tile.type === 'companion') sprite(out, this.atlas.character(tile.sprite, t + p.i * 0.37), 1.5 * (BOARD_SIZE[tile.sprite] || 1) * pop, face);
      else if (tile.type === 'item') {
        const y = 0.52 + Math.sin(t * 1.9 + p.i) * 0.08;
        sprite([out[0], out[1] + y, out[2]], this.atlas.relic(tile.sprite), 0.92 * pop, 1, { light: 0.55 });
        this.puff2([out[0], out[1] + y - 0.25, out[2]], 1.5, [110, 170, 255], 0.3);
      }
      if (special) {
        const y = 1.35 + Math.sin(t * 2.2 + p.i) * 0.1, turn = Math.cos(t * 1.8 + p.i);
        const base = tile.subtype === 'mystery' ? [this.sites[p.i].x, this.plots[p.i] + 0.1, this.sites[p.i].z] : [p.x - p.m[0] * 0.25, top + 0.25, p.z - p.m[1] * 0.25];
        const size = tile.subtype === 'mystery' ? 1.25 : 0.72;
        sprite([base[0], base[1] + (tile.subtype === 'mystery' ? y - 0.6 : y - 0.55), base[2]], this.atlas.glyph('mystery'), size, 1, { light: 0.45, tint: [255, 90, 220], amount: 0.2 + 0.12 * turn });
        this.puff2([base[0], base[1] + y - 0.4, base[2]], 1.9 * size, [255, 90, 220], 0.42);
      }
    }
    // the final boss waits on its peak; near the end it circles over the lake
    const roar = scene.finale ? 1 : 0, off = smooth(this.awake), round = t * 0.42;
    const at = [Math.cos(round) * FLIGHT * off, PEAK + off * (1.5 + Math.sin(t * 1.7) * 0.45), Math.sin(round) * FLIGHT * off];
    const way = -Math.sin(round) * this.right[0] + Math.cos(round) * this.right[2]; // it looks where it flies; the drawing faces right
    sprite(at, this.atlas.character('monster_elder_dragon', t * (1 + off * 1.6)), 4.7 + roar * 0.5 * Math.sin(t * 6), off > 0.3 && way < 0 ? -1 : 1, { light: Math.max(roar * 0.25, off * 0.12), squash: 1 + off * 0.03 * Math.sin(t * 7) });
    if (off > 0.5 && this.random() < dt * 14) this.puff({ x: at[0], y: at[1] + 1.2, z: at[2], vy: -0.4, life: 1.6, size: 0.12, col: [255, 150, 60], wave: this.random() });

    // heroes
    const current = state.players[state.turnIndex], lead = this.heroes.find((h) => h.player.id === current?.id);
    for (const h of this.heroes) {
      const active = h.player.id === current?.id, p = [h.ground[0], h.ground[1] + h.lift, h.ground[2]];
      const squash = h.walking ? 1 - Math.min(0.12, h.lift * 0.16) + (h.lift < 0.06 ? 0.1 : 0) : 1 + Math.sin(t * 2.6 + h.idx) * 0.012;
      const flash = this.fades.get(h.player.id) || 0;
      if (flash) this.fades.set(h.player.id, Math.max(0, flash - dt * 2.4));
      // whoever is not on turn steps back, and turns see-through where they would cover the hero who is
      const beside = !active && lead && Math.hypot(h.ground[0] - lead.ground[0], h.ground[2] - lead.ground[2]) < 2.6;
      const want = (active ? 1.92 : beside ? 1.22 : 1.42) * (map ? 1.42 : 1);
      h.size = mix(this.sizes.get(h.player.id) ?? want, want, 0.15);
      this.sizes.set(h.player.id, h.size);
      const ghost = beside && !h.walking && !map ? 1 : 0;
      sprite(p, this.atlas.character(h.player.sprite, t + h.idx * 0.6, h.walking), h.size, h.face, { squash, tint: [255, 255, 255], amount: flash * 0.8, light: active ? 0.12 : 0, ghost });
      h.head = [p[0] + up[0] * h.size * 0.78, p[1] + up[1] * h.size * 0.78, p[2] + up[2] * h.size * 0.78];
      this.ring(h.ground, active ? 0.33 : 0.27, active ? 0.1 : 0.07, h.player.color, h.ground[1] + 0.018 + h.idx * 0.002, active ? 0.9 : 0.55);
      if (active && !state.activeCombat) {
        const bob = Math.sin(t * 4) * 0.08, q = add(h.head, [0, 0.42 + bob, 0]);
        M.at(q[0], q[1], q[2], t * 2.2).gem(0, -0.18, 0, 0.13, 0.4, h.player.color, 0.95, 4);
        if (!h.walking) {
          const r = (t * 0.8) % 1;
          this.ring(h.ground, 0.4 + r * 0.42, 0.05 * (1 - r) + 0.01, '#fff2b0', h.ground[1] + 0.012, 0.8 * (1 - r));
        }
      }
    }

    // selection, hover, possible destinations, planned route
    const outline = (i, hex, w = 0.1) => { const p = T.tiles[i]; if (p) this.ring([p.x, 0, p.z], p.r + 0.1, w, hex, p.y + 0.24, 0.95); };
    if (hover >= 0) outline(hover, '#ffffff', 0.08);
    if (select >= 0) outline(select, '#ffe066', 0.13);
    for (const q of targets || []) {
      const p = T.tiles[q.i], w = 0.45 + 0.55 * q.weight;
      this.ring([p.x, 0, p.z], p.r - 0.16, 0.14, q.color || '#7dffc0', p.y + TILE_TOP + 0.03, 0.6 + 0.35 * w);
      if (q.beam) this.push(puffs, [p.x, p.y + TILE_TOP, p.z], mulS(this.right, 1.5), [0, 1 + 2.3 * w, 0], [0, 1, 1, 0], rgb(q.color || '#7dffc0'), 0.2 + 0.4 * w, 1, 0);
    }
    for (const a of Object.values(anims)) {
      if (!a.walking || !a.path) continue;
      const m = a.path, dir = Math.sign(m.distance) || 1, end = T.at(m.to);
      for (let j = a.passed + 1; j < m.length; j++) {
        const q = m.from + dir * (j + 0.5), p = T.at(q), n = T.at(q + dir * 0.4);
        this.chevron([p.x, 0, p.z], [n.x - p.x, 0, n.z - p.z], '#ffe27a', 0.8 + 0.12 * Math.sin(t * 12 - j), p.y + 0.27);
      }
      const e = T.tiles[m.to];
      this.ring([e.x, 0, e.z], e.r - 0.2 + Math.sin(t * 9) * 0.05, 0.13, '#ffd54a', e.y + TILE_TOP + 0.03);
      this.push(puffs, [end.x, end.y + TILE_TOP, end.z], mulS(this.right, 1.7), [0, 5, 0], [0, 1, 1, 0], [255, 205, 90], 0.55, 1, 0);
    }
    this.flock(M, t);
    this.upload(M, this.marks);

    this.stepPuffs(dt);
    this.shadowFocus = view2focus(this, scene.view);
  }

  // Gulls circle the island by day, bats after dark. Neither stays when the mountain wakes.
  flock(M, t) {
    const night = this.hour > 1.45, many = this.awake > 0.3 ? 0 : 8;
    const wing = rgb(night ? '#3a2856' : '#ffffff'), body = rgb(night ? '#22153a' : '#dfe8f4');
    for (let j = 0; j < many; j++) {
      const way = j % 3 ? 1 : -1, a = t * (0.16 + 0.017 * j) * way + j * 1.9, R = 5.6 + (j % 4) * 1.05 + Math.sin(t * 0.23 + j) * 0.6; // over the lake, not over the road
      const at = [Math.cos(a) * R, 5.4 + (j % 3) * 0.8 + Math.sin(t * 0.6 + j * 2) * 0.5, Math.sin(a) * R];
      if (this.eye && Math.hypot(...sub(at, this.eye)) < 11) continue; // never large in front of the camera
      const glide = Math.sin(t * 0.7 + j * 2.2) > 0.35 && !night, flap = glide ? 0.12 : Math.sin(t * (night ? 15 : 8.5) + j * 1.7) * 0.62;
      M.at(at[0], at[1], at[2], Math.atan2(-Math.sin(a) * way, Math.cos(a) * way), night ? 0.62 : 0.74);
      for (const s of [-1, 1]) {
        const w = [[0, 0, 0.2], [s * 0.55, flap * 0.55, 0.1], [s * 0.55, flap * 0.55, -0.16], [0, 0, -0.16]], tip = [[s * 0.55, flap * 0.55, 0.1], [s * 1.05, flap * 0.5, night ? -0.02 : -0.1], [s * 1.05, flap * 0.5, -0.2], [s * 0.55, flap * 0.55, -0.16]];
        for (const q of [w, tip]) { M.quad(q, wing, 0.25, null, [0, 1, 0]); M.quad([...q].reverse(), wing, 0.1, null, [0, -1, 0]); }
      }
      M.box(0, -0.06, 0.02, 0.13, 0.13, 0.52, body, 0.2);
    }
  }

  stepPuffs(dt) {
    const puffs = this.puffBatch, camR = this.right, camU = this.up;
    this.puffs = this.puffs.filter((q) => {
      q.t += dt;
      if (q.t >= q.life) return false;
      const slowdown = Math.exp(-q.drag * dt);
      q.vx *= slowdown; q.vz *= slowdown;
      q.vy += q.g * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      if (q.wave !== undefined) { q.x += Math.sin(q.t * 2.2 + q.wave * 9) * 0.35 * dt; q.z += Math.cos(q.t * 1.8 + q.wave * 7) * 0.35 * dt; }
      if (q.floor !== undefined && q.y < q.floor) { q.y = q.floor; q.vy *= -0.42; q.vx *= 0.6; q.vz *= 0.6; }
      if (q.trail && this.puffs.length < 1000) this.trails.push({ x: q.x, y: q.y, z: q.z, life: 0.45, size: q.size * 0.8, col: q.col });
      const u = q.t / q.life, fade = Math.min(1, u * 8) * (1 - u) ** 0.7;
      const a = q.a * fade * (q.blink ? 0.45 + 0.55 * Math.sin(q.t * 5 + q.wave * 20) : 1);
      const s = q.size * (q.shape === 0.5 && !q.tall ? 0.5 + u * 0.7 : 1);
      this.push(puffs, [q.x, q.y - (q.tall ? 0 : s / 2), q.z], mulS(camR, s), q.tall ? [0, q.tall, 0] : mulS(camU, s), [0, 1, 1, 0], q.col, a, q.shape, q.cover);
      return true;
    });
    for (const q of this.trails.splice(0)) this.puff(q);
  }
  puff2(p, size, col, a) {
    this.push(this.puffBatch, [p[0] - this.up[0] * size * 0.5 + this.up[0] * 0.5, p[1] - this.up[1] * size * 0.5 + this.up[1] * 0.5, p[2] - this.up[2] * size * 0.5 + this.up[2] * 0.5], mulS(this.right, size), mulS(this.up, size), [0, 1, 1, 0], col, a, 0.5, 0);
  }
  trails = [];

  uniforms(P) {
    const gl = this.gl, u = P.u, m = this.mood;
    gl.useProgram(P.p);
    if (u.uVP) gl.uniformMatrix4fv(u.uVP, false, this.vp);
    if (u.uSun) gl.uniform3fv(u.uSun, SUN);
    if (u.uSunC) gl.uniform3fv(u.uSunC, m.sun);
    if (u.uSky) gl.uniform3fv(u.uSky, m.sky);
    if (u.uGround) gl.uniform3fv(u.uGround, m.ground);
    if (u.uFogC) gl.uniform3fv(u.uFogC, m.fog);
    if (u.uFog) gl.uniform2f(u.uFog, this.fogNear ?? m.near * this.reach, this.fogSpan ?? m.span * this.reach);
    if (u.uEye) gl.uniform3fv(u.uEye, this.eye);
    if (u.uShadow) gl.uniformMatrix4fv(u.uShadow, false, this.shadowVP);
    if (u.uTexel) gl.uniform1f(u.uTexel, 1.3 / this.shadowSize);
    if (u.uTime) gl.uniform1f(u.uTime, this.time);
    if (u.uLightP) { gl.uniform4fv(u.uLightP, this.lightP); gl.uniform3fv(u.uLightC, this.lightC); }
    if (u.uShadowMap) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.shadowTex); gl.uniform1i(u.uShadowMap, 1); }
    if (u.uAtlas) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.atlas.tex); gl.uniform1i(u.uAtlas, 0); }
  }

  // the strongest lamps near the camera's subject, plus one that follows the active hero
  pickLights(lights) {
    const f = this.shadowFocus, list = [];
    for (const l of lights) list.push([Math.hypot(l.p[0] - f[0], l.p[2] - f[2]) - l.k * 2, l]);
    list.sort((a, b) => a[0] - b[0]);
    this.lightP = new Float32Array(S.MAX_LIGHTS * 4);
    this.lightC = new Float32Array(S.MAX_LIGHTS * 3);
    // lamps, windows and lava count for more the darker it gets
    const night = this.moodName === 'calm' ? smooth(clamp(this.hour - 0.7)) : 0;
    const pulse = (1 + Math.sin(this.time * 9) * 0.04 + Math.sin(this.time * 17) * 0.03) * (0.85 + 0.75 * night);
    list.slice(0, S.MAX_LIGHTS).forEach(([, l], i) => {
      this.lightP.set([...l.p, l.r], i * 4);
      this.lightC.set(l.c.map((v) => v * l.k * pulse), i * 3);
    });
  }

  render(view) {
    const gl = this.gl, T = this.targets, W = this.canvas.width, H = this.canvas.height, I = m4.identity();
    this.atlas.upload();
    // haze starts beyond the island however far back the camera stands
    this.reach = Math.max(1, Math.hypot(...sub(this.eye, this.cam.look)) / 50);
    this.fogNear = view.arena ? 17 : undefined;
    this.fogSpan = view.arena ? (this.moodName === 'fog' ? 20 : 34) : undefined;
    const arena = view.arena, solids = arena ? [arena.mesh] : [this.ground, this.structures];
    this.pickLights(arena ? arena.lights : this.lights);

    // 1. shadows, fitted around the subject and snapped to texels
    const reach = this.shadowReach, f = this.shadowFocus, texel = (reach * 2) / this.shadowSize;
    const L = m4.lookAt(add(f, mulS(SUN, 45)), f);
    L[12] = Math.round(L[12] / texel) * texel;
    L[13] = Math.round(L[13] / texel) * texel;
    this.shadowVP = m4.mul(m4.ortho(reach * 2, reach * 2, 5, 90), L);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFb);
    gl.viewport(0, 0, this.shadowSize, this.shadowSize);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 2);
    gl.useProgram(this.pDepth.p);
    gl.uniformMatrix4fv(this.pDepth.u.uVP, false, this.shadowVP);
    gl.uniformMatrix4fv(this.pDepth.u.uModel, false, I);
    gl.uniform1f(this.pDepth.u.uTime, this.time);
    for (const m of solids) { gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); }
    if (!arena) this.drawDice(this.pDepth);
    gl.useProgram(this.pSpriteDepth.p);
    gl.uniformMatrix4fv(this.pSpriteDepth.u.uVP, false, this.shadowVP);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.atlas.tex);
    gl.uniform1i(this.pSpriteDepth.u.uAtlas, 0);
    this.drawBatch(this.casterBatch);
    gl.disable(gl.POLYGON_OFFSET_FILL);

    // 2. scene
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms.fb);
    gl.viewport(0, 0, W, H);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.CULL_FACE);
    this.uniforms(this.pSolid);
    gl.uniformMatrix4fv(this.pSolid.u.uModel, false, I);
    gl.uniform4f(this.pSolid.u.uTint, 0, 0, 0, 0);
    for (const m of solids) { gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); }
    gl.disable(gl.CULL_FACE);
    if (this.marks.n) { gl.bindVertexArray(this.marks.vao); gl.drawElements(gl.TRIANGLES, this.marks.n, gl.UNSIGNED_INT, 0); }

    if (!arena) {
    this.uniforms(this.pWater);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.shoreTex);
    gl.uniform1i(this.pWater.u.uShore, 0);
    gl.uniform1f(this.pWater.u.uSpan, this.span);
    gl.uniform3fv(this.pWater.u.uDeep, lin('#1d4fb4'));
    gl.uniform3fv(this.pWater.u.uShallow, lin('#3fc4dc'));
    gl.bindVertexArray(this.waterMesh.vao);
    gl.drawElements(gl.TRIANGLES, this.waterMesh.n, gl.UNSIGNED_INT, 0);
    }

    this.uniforms(this.pSprite);
    this.drawBatch(this.spriteBatch);

    const m = this.mood, u = this.pSky.u;
    gl.useProgram(this.pSky.p);
    gl.bindVertexArray(this.empty);
    gl.depthFunc(gl.LEQUAL);
    for (const [n, v] of [['uRight', this.right], ['uUp', this.up], ['uFwd', this.fwd], ['uEye', this.eye], ['uTop', m.top], ['uLow', m.low], ['uCloudA', m.a], ['uCloudB', m.b], ['uMoonC', m.moon]]) gl.uniform3fv(u[n], v);
    gl.uniform2fv(u.uTan, this.tan);
    gl.uniform2f(u.uLens, 0, -this.cam.lens[1]);
    gl.uniform1f(u.uTime, this.time);
    gl.uniform1f(u.uStars, view.arena ? 0 : m.stars);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthFunc(gl.LESS);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    this.uniforms(this.pPuff);
    this.drawBatch(this.puffBatch);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    if (!arena && this.dice.length) {
      // dice are never hidden by scenery
      gl.clear(gl.DEPTH_BUFFER_BIT);
      this.uniforms(this.pSolid);
      gl.uniform4f(this.pSolid.u.uTint, 0, 0, 0, 0);
      this.drawDice(this.pSolid);
    }
    T.resolve();

    // 3. bloom and grading
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.empty);
    gl.activeTexture(gl.TEXTURE0);
    gl.useProgram(this.pDown.p);
    gl.uniform1i(this.pDown.u.uTex, 0);
    let src = { tex: T.scene.tex, w: W, h: H };
    T.bloom.forEach((b, i) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.fb);
      gl.viewport(0, 0, b.w, b.h);
      gl.bindTexture(gl.TEXTURE_2D, src.tex);
      gl.uniform2f(this.pDown.u.uPx, 1 / src.w, 1 / src.h);
      gl.uniform1f(this.pDown.u.uFirst, i === 0 ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      src = b;
    });
    gl.useProgram(this.pUp.p);
    gl.uniform1i(this.pUp.u.uTex, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = T.bloom.length - 1; i > 0; i--) {
      const a = T.bloom[i], b = T.bloom[i - 1];
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.fb);
      gl.viewport(0, 0, b.w, b.h);
      gl.bindTexture(gl.TEXTURE_2D, a.tex);
      gl.uniform2f(this.pUp.u.uPx, 1 / a.w, 1 / a.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.useProgram(this.pFinal.p);
    gl.bindTexture(gl.TEXTURE_2D, T.scene.tex);
    gl.uniform1i(this.pFinal.u.uTex, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, T.bloom[0].tex);
    gl.uniform1i(this.pFinal.u.uBloom, 1);
    gl.uniform2f(this.pFinal.u.uPx, 1 / W * (H / 900 + 0.4), 1 / H * (H / 900 + 0.4));
    gl.uniform2f(this.pFinal.u.uFocus, arena ? 1 - view.focus : 0.5 + this.cam.lens[1] * 0.5, arena ? 0.16 : view.portrait ? 0.3 : 0.34);
    gl.uniform1f(this.pFinal.u.uBlur, view.mode === 'map' ? 0 : 0.85);
    gl.uniform1f(this.pFinal.u.uDim, view.dim ?? 1);
    gl.uniform3fv(this.pFinal.u.uGrade, this.mood.grade);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(null);
  }
}

// Shadow box: the whole island from afar, a tight box around the hero up close.
function view2focus(world, view) {
  const d = Math.hypot(...sub(world.eye, world.cam.look));
  const reach = clamp(d * 0.72, 13, 21);
  world.shadowReach = Math.ceil(reach);
  const k = clamp((21 - reach) / 8);
  return mix3([0, 0, 0], world.cam.look, k).map((v, i) => (i === 1 ? 0 : v));
}

export { accentOf };
