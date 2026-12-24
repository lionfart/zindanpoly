// Bakes the game's own pixel characters and relics into one texture, frame by frame, on demand.
import { drawCharHD } from '../chars.js';
import { relicImage } from '../relicArt.js';

const SIZE = 2048, CELL = 128, COLS = SIZE / CELL;
const FRAMES = { idle: 4, walk: 6 };
const PERIOD = { idle: (Math.PI * 2) / 2.6, walk: (Math.PI * 2) / 8.5 };
const BASE_K = 0.62;

const GLYPHS = {
  mystery: ['.######.', '########', '##....##', '......##', '....###.', '...###..', '...##...', '........', '...##...', '...##...']
};

export class SpriteAtlas {
  constructor(gl) {
    this.gl = gl;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = SIZE;
    this.g = this.canvas.getContext('2d', { willReadFrequently: false });
    this.next = 0;
    this.map = new Map();
    this.dirty = true;
    this.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 3);
  }

  cell(paint) {
    const n = this.next++;
    if (n >= COLS * COLS) return this.map.values().next().value;
    const x = (n % COLS) * CELL, y = Math.floor(n / COLS) * CELL, g = this.g;
    g.save();
    g.beginPath();
    g.rect(x + 1, y + 1, CELL - 2, CELL - 2);
    g.clip();
    g.translate(x, y);
    g.imageSmoothingEnabled = false;
    try { paint(g); } catch (e) { /* an unknown sprite stays blank */ }
    g.restore();
    this.dirty = true;
    return [x / SIZE, y / SIZE, (x + CELL) / SIZE, (y + CELL) / SIZE];
  }

  // uv rect of a character frame; `t` in seconds
  character(kind, t, walk = false) {
    const mode = walk ? 'walk' : 'idle', n = FRAMES[mode];
    const f = Math.floor(((t / PERIOD[mode]) % 1) * n);
    const key = kind + '|' + mode + f;
    let uv = this.map.get(key);
    if (!uv) {
      const big = /dragon|hydra/.test(kind);
      uv = this.cell((g) => drawCharHD(g, kind, {
        x: CELL / 2, y: CELL - 6, face: 1, t: (f / n) * PERIOD[mode], walk,
        // two texels per art pixel (large rigs are fitted into the cell)
        scale: big ? 1.42 / BASE_K : 2 / (BASE_K * sizeOf(kind))
      }));
      this.map.set(key, uv);
    }
    return uv;
  }

  relic(id) {
    const key = 'relic|' + id;
    if (!this.map.has(key)) {
      this.map.set(key, this.cell((g) => {
        const im = relicImage(id);
        if (im) g.drawImage(im, 4, 4, 120, 120);
      }));
    }
    return this.map.get(key);
  }

  glyph(name) {
    const key = 'glyph|' + name;
    if (!this.map.has(key)) {
      this.map.set(key, this.cell((g) => {
        const rows = GLYPHS[name], k = 11, ox = 20, oy = 9;
        for (const [d, c] of [[3, '#2a1040'], [0, '#fff3ff']])
          rows.forEach((row, y) => [...row].forEach((ch, x) => {
            if (ch !== '#') return;
            g.fillStyle = c;
            if (d) g.fillRect(ox + x * k - d, oy + y * k - d, k + d * 2, k + d * 2);
            else { g.fillStyle = y < 4 ? '#ffffff' : '#ffc4f4'; g.fillRect(ox + x * k, oy + y * k, k, k); }
          }));
      }));
    }
    return this.map.get(key);
  }

  upload() {
    if (!this.dirty) return;
    this.dirty = false;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.canvas);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
}

// Large monsters were drawn with a size factor in the arena; on the board the cell keeps their full art.
const BIG = { monster_golem: 1.3, monster_treant: 1.3, monster_troll: 1.3, monster_minotaur: 1.3, monster_demon: 1.35, monster_dark_knight: 1.32, monster_orc: 1.15, monster_witch: 1.25,
  monster_slime: 1.21, monster_mushroom: 1.16, monster_spider: 1.18, monster_rat: 1.17, monster_wolf: 1.21, monster_wraith: 1.05, monster_lich: 1.1 };
function sizeOf(kind) {
  return BIG[kind] || 1;
}
export const BOARD_SIZE = { monster_golem: 1.2, monster_treant: 1.2, monster_troll: 1.2, monster_minotaur: 1.2, monster_demon: 1.22, monster_dark_knight: 1.2, monster_dragon: 1.55, monster_hydra: 1.45,
  monster_kobold: 0.95, comp_fox: 0.95, comp_wolfpup: 0.9 };
