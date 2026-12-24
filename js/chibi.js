// ============================================================================
// ZindanPoly HD chibi sprite builder
// ----------------------------------------------------------------------------
// Characters are composed from shaded shapes into small pixel buffers once
// (spherical light from the upper-left, coloured "selout" outlines), cached as
// canvases, then animated per frame with cheap transforms: breathing, walking
// legs, blinking eyes, weapon swings and hit flashes.
// Sprite space: origin at the feet, +x = facing direction, -y = up.
// Buffers are BW x BH with the origin at (OX, OY).
// ============================================================================

import {companions, buildFamiliar, drawFamiliar} from './companionArt.js';
import { neckAngle, creatureLayers, spectral, monsterHead, monsterBody, monsterGear, monsterExtra } from './monsterArt.js';
import { brush, heroes, dressed, forged, heroGear, enemyArmor, enemyFace, axe } from './heroArt.js';
const BW = 72;
const BH = 80;
const OX = 36;
const OY = 76;
// sprite pixels -> legacy character units (old sprites were ~28 units tall)
const BASE_K = 0.62;

// ---------- colour helpers ----------
function hexToRgb(hex) {
  const n = parseInt(String(hex).replace('#', '').slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex(r, g, b) {
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
export function shade(hex, amt) {
  const [r, g, b] = hexToRgb(hex);
  const f = (c) => Math.max(0, Math.min(255, Math.round(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt))));
  return rgbToHex(f(r), f(g), f(b));
}

// ---------- pixel buffer ----------
class PB {
  constructor() {
    this.c = new Array(BW * BH).fill(null);
  }
  set(x, y, col) {
    x = Math.floor(x + OX);
    y = Math.floor(y + OY);
    if (x >= 0 && y >= 0 && x < BW && y < BH) this.c[y * BW + x] = col;
  }
  get(x, y) {
    x = Math.floor(x + OX);
    y = Math.floor(y + OY);
    if (x < 0 || y < 0 || x >= BW || y >= BH) return null;
    return this.c[y * BW + x];
  }
  rect(x, y, w, h, col) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, col);
  }
  // rectangle with a 1px lit top and a darker lower band
  srect(x, y, w, h, col) {
    this.rect(x, y, w, h, col);
    this.rect(x, y, w, 1, shade(col, 0.22));
    if (h > 3) this.rect(x, y + h - Math.max(1, Math.round(h / 4)), w, Math.max(1, Math.round(h / 4)), shade(col, -0.25));
    if (w > 3) this.rect(x + w - 1, y + 1, 1, h - 1, shade(col, -0.18));
  }
  // ellipse with spherical light (three tones + specular)
  sell(cx, cy, rx, ry, col, opts = {}) {
    const { spec = true, clip = null, flat = false } = opts;
    const hi = shade(col, 0.24);
    const lo = shade(col, -0.28);
    const sp = shade(col, 0.55);
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x + 0.5 - cx) / rx;
        const ny = (y + 0.5 - cy) / ry;
        const d = nx * nx + ny * ny;
        if (d > 1) continue;
        if (clip && !clip(x, y)) continue;
        let c = col;
        if (!flat) {
          const l = -(nx * 0.6 + ny * 0.8);
          if (l > 0.42) c = hi;
          else if (l < -0.35 || d > 0.82) c = lo;
          if (spec && l > 0.72 && d < 0.5) c = sp;
        }
        this.set(x, y, c);
      }
    }
  }
  ell(cx, cy, rx, ry, col, clip = null) {
    this.sell(cx, cy, rx, ry, col, { flat: true, clip });
  }
  line(x0, y0, x1, y1, col, th = 1) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t;
      this.rect(Math.round(x - th / 2), Math.round(y - th / 2), th, th, col);
    }
  }
  tri(ax, ay, bx, by, cx, cy, col) {
    const minX = Math.floor(Math.min(ax, bx, cx));
    const maxX = Math.ceil(Math.max(ax, bx, cx));
    const minY = Math.floor(Math.min(ay, by, cy));
    const maxY = Math.ceil(Math.max(ay, by, cy));
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (!area) return;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        const w0 = ((bx - px) * (cy - py) - (cx - px) * (by - py)) / area;
        const w1 = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 >= 0 && w1 >= 0 && w2 >= 0) this.set(x, y, col);
      }
    }
  }
  // trapezoid: top width tw at y, bottom width bw at y+h, centred on cx
  trap(cx, y, tw, bw, h, col) {
    for (let j = 0; j < h; j++) {
      const w = Math.round(tw + ((bw - tw) * j) / Math.max(1, h - 1));
      this.rect(Math.round(cx - w / 2), y + j, w, 1, col);
    }
  }
  // bake: coloured outline + optional white silhouette for hit flashes
  bake() {
    const out = new Array(BW * BH).fill(null);
    const at = (x, y) => (x < 0 || y < 0 || x >= BW || y >= BH ? null : this.c[y * BW + x]);
    for (let y = 0; y < BH; y++) {
      for (let x = 0; x < BW; x++) {
        const v = this.c[y * BW + x];
        if (v) {
          out[y * BW + x] = v;
          continue;
        }
        const n = at(x, y - 1) || at(x, y + 1) || at(x - 1, y) || at(x + 1, y);
        if (n) out[y * BW + x] = shade(n, -0.72);
      }
    }
    const mk = (fn) => {
      const cv = document.createElement('canvas');
      cv.width = BW;
      cv.height = BH;
      const g = cv.getContext('2d');
      const id = g.createImageData(BW, BH);
      for (let i = 0; i < out.length; i++) {
        if (!out[i]) continue;
        const [r, gg, b] = fn(out[i]);
        id.data[i * 4] = r;
        id.data[i * 4 + 1] = gg;
        id.data[i * 4 + 2] = b;
        id.data[i * 4 + 3] = 255;
      }
      g.putImageData(id, 0, 0);
      return cv;
    };
    return { img: mk(hexToRgb), white: mk(() => [255, 255, 255]) };
  }
}

// ---------- reusable parts ----------
function head(pb, P) {
  const h = P.head;
  pb.sell(h.x || 1, h.cy, h.rx, h.ry, P.skin);
  if (P.ears === 'pointy') {
    pb.tri(-h.rx + 2, h.cy - 1, -h.rx - 5, h.cy - 6, -h.rx + 3, h.cy + 3, P.skin);
    pb.tri(h.rx, h.cy - 1, h.rx + 6, h.cy - 7, h.rx - 1, h.cy + 3, P.skin);
  } else if (P.ears === 'big') {
    pb.tri(-h.rx + 2, h.cy, -h.rx - 9, h.cy - 5, -h.rx + 2, h.cy + 4, P.skin);
    pb.tri(h.rx, h.cy, h.rx + 10, h.cy - 6, h.rx, h.cy + 4, P.skin);
    pb.tri(-h.rx + 1, h.cy + 1, -h.rx - 6, h.cy - 3, -h.rx + 1, h.cy + 3, shade(P.skin, -0.25));
  }
  if (P.blush !== false && P.face !== 'skull') {
    pb.rect(-3, h.cy + 3, 2, 1, shade(P.skin, -0.12));
    pb.rect(7, h.cy + 3, 2, 1, shade(P.skin, -0.12));
  }
  if (P.mouth) P.mouth(pb, h);
  else if (P.face !== 'none') pb.rect(3, h.cy + 5, 2, 1, shade(P.skin, -0.45));
}

function legsStatic(pb, P) {
  // only used for baked idle silhouettes of robed / legless characters
  if (P.robe) pb.trap(1, P.body.top + P.body.h - 1, P.body.w, P.body.w + 6, -(P.body.top + P.body.h) + 1, P.robe);
}

function torso(pb, P) {
  const b = P.body;
  pb.srect(-Math.round(b.w / 2) + 1, b.top, b.w, b.h, b.col);
  if (b.trim) pb.rect(-Math.round(b.w / 2) + 1, b.top + b.h - 3, b.w, 2, b.trim);
  if (b.buckle) pb.rect(0, b.top + b.h - 3, 2, 2, b.buckle);
  if (b.stripe) pb.rect(-1, b.top + 1, 3, b.h - 4, b.stripe);
  // back arm (sleeve + hand)
  pb.srect(-Math.round(b.w / 2) - 2, b.top + 1, 4, 7, P.sleeve || b.col);
  pb.sell(-Math.round(b.w / 2), b.top + 9, 2, 2, P.handCol || P.skin, { spec: false });
}

// weapons are drawn into their own layer around the hand at (hx, hy)
const WEAPONS = {
  sword(pb, hx, hy) {
    pb.line(hx, hy, hx + 1, hy - 21, '#e2e8f0', 3);
    pb.line(hx + 1, hy - 2, hx + 1, hy - 20, '#ffffff', 1);
    pb.line(hx - 1, hy - 1, hx - 1, hy - 19, '#94a3b8', 1);
    pb.rect(hx - 4, hy - 1, 9, 2, '#eab308');
    pb.rect(hx - 1, hy + 1, 3, 4, '#7c2d12');
    pb.sell(hx + 0.5, hy + 6, 2, 2, '#facc15', { spec: false });
  },
  greatsword(pb, hx, hy) {
    pb.line(hx, hy, hx + 2, hy - 26, '#e2e8f0', 4);
    pb.line(hx + 1, hy - 3, hx + 2, hy - 24, '#ffffff', 1);
    pb.rect(hx - 5, hy - 1, 11, 3, '#eab308');
    pb.rect(hx - 1, hy + 2, 3, 5, '#7c2d12');
  },
  staff(pb, hx, hy, P) {
    pb.line(hx, hy + 8, hx + 2, hy - 20, '#8b5a2b', 2);
    pb.line(hx - 1, hy + 8, hx + 1, hy - 20, '#a16207', 1);
    pb.sell(hx + 2, hy - 24, 4, 4, P.orb || '#38bdf8');
    pb.line(hx - 1, hy - 21, hx + 5, hy - 21, '#facc15', 1);
  },
  bow(pb, hx, hy, P, bare = false) {
    for (let a = -1.25; a <= 1.25; a += 0.06) {
      pb.rect(Math.round(hx + 3 + Math.cos(a) * 7), Math.round(hy - 4 + Math.sin(a) * 12), 2, 1, '#92400e');
    }
    if (bare) return;
    pb.line(hx + 5, hy - 15, hx + 5, hy + 7, '#f5f5f4', 1);
    pb.line(hx - 6, hy - 4, hx + 9, hy - 4, '#d6d3d1', 1);
    pb.tri(hx + 9, hy - 6, hx + 13, hy - 4, hx + 9, hy - 2, '#e2e8f0');
  },
  hammer(pb, hx, hy) {
    pb.line(hx, hy + 6, hx + 1, hy - 16, '#92400e', 2);
    pb.srect(hx - 5, hy - 23, 12, 8, '#facc15');
    pb.rect(hx - 5, hy - 20, 12, 2, '#eab308');
    pb.sell(hx + 1, hy - 19, 2, 2, '#ffffff', { spec: false });
  },
  axe,
  dagger(pb, hx, hy) {
    pb.line(hx, hy, hx + 2, hy - 10, '#e2e8f0', 2);
    pb.rect(hx - 3, hy - 1, 7, 2, '#a16207');
    pb.rect(hx - 1, hy + 1, 2, 3, '#451a03');
  },
  spear(pb, hx, hy) {
    pb.line(hx, hy + 10, hx + 2, hy - 22, '#78350f', 2);
    pb.tri(hx - 1, hy - 21, hx + 5, hy - 21, hx + 2, hy - 29, '#cbd5e1');
  },
  club(pb, hx, hy) {
    pb.line(hx, hy + 4, hx + 3, hy - 14, '#78350f', 3);
    pb.sell(hx + 4, hy - 18, 5, 6, '#92400e');
    pb.rect(hx + 1, hy - 20, 2, 2, '#e5e7eb');
    pb.rect(hx + 6, hy - 15, 2, 2, '#e5e7eb');
  },
  scythe(pb, hx, hy) {
    pb.line(hx, hy + 12, hx + 2, hy - 22, '#3f3f46', 2);
    for (let a = 0; a <= 1.6; a += 0.05) pb.rect(Math.round(hx + 2 - Math.sin(a) * 13), Math.round(hy - 22 + (1 - Math.cos(a)) * 6), 2, 2, '#cbd5e1');
  },
  lute(pb, hx, hy) {
    pb.line(hx - 2, hy - 2, hx + 9, hy - 16, '#78350f', 2);
    pb.rect(hx + 8, hy - 19, 3, 4, '#422006');
    pb.sell(hx - 3, hy + 1, 5, 4, '#b45309');
    pb.sell(hx - 3, hy + 1, 1.5, 1.5, '#1c1917', { spec: false });
    pb.line(hx - 2, hy - 1, hx + 8, hy - 15, '#fde68a', 1);
  },
  claw(pb, hx, hy, P) {
    pb.sell(hx, hy, 3, 3, P.skin, { spec: false });
    pb.line(hx + 2, hy - 2, hx + 5, hy - 5, '#f5f5f4', 1);
    pb.line(hx + 3, hy, hx + 7, hy - 2, '#f5f5f4', 1);
  }
};

// ---------- character definitions ----------
// Humanoids share one rig; specials provide their own build() + draw details.
const H = (o) => Object.assign({ rig: 'humanoid', size: 1, head: { cy: -40, rx: 11, ry: 10 } }, o);


const DEFS = {
  ...heroes,

  ...companions,

  monster_goblin: H({
    skin: '#84cc16',
    ears: 'big',
    head: { cy: -36, rx: 11, ry: 9 },
    body: { top: -24, w: 13, h: 11, col: '#78350f', trim: '#422006' },
    legs: { col: '#4d7c0f', boot: '#3f2a14' },
    eyes: { y: -37, col: '#facc15', pupil: '#1c1917', angry: true },
    weapon: 'dagger', hand: [9, -15],
    mouth(pb, h) {
      pb.rect(0, h.cy + 4, 7, 2, '#3f6212');
      pb.rect(1, h.cy + 4, 1, 1, '#f5f5f4');
      pb.rect(5, h.cy + 4, 1, 1, '#f5f5f4');
    }
  }),
  monster_orc: H({
    size: 1.15,
    skin: '#65a30d',
    head: { cy: -40, rx: 12, ry: 10 },
    body: { top: -28, w: 19, h: 14, col: '#57534e', trim: '#7c2d12', buckle: '#a8a29e' },
    legs: { col: '#3f3f46', boot: '#1c1917' },
    sleeve: '#65a30d',
    eyes: { y: -41, col: '#dc2626', angry: true },
    weapon: 'axe', hand: [12, -20],
    hair(pb, h) {
      pb.rect(-3, h.cy - h.ry - 2, 6, 5, '#1c1917');
    },
    mouth(pb, h) {
      pb.rect(-1, h.cy + 5, 9, 2, '#365314');
      pb.rect(-1, h.cy + 2, 2, 4, '#f5f5f4');
      pb.rect(6, h.cy + 2, 2, 4, '#f5f5f4');
    },
  }),
  monster_skeleton: H({
    skin: '#f5f5f4',
    face: 'skull',
    body: { top: -26, w: 12, h: 12, col: '#292524' },
    legs: { col: '#e7e5e4', boot: '#d6d3d1' },
    sleeve: '#e7e5e4',
    hand: [9, -17],
    eyes: { y: -40, col: '#1c1917', glow: '#ef4444', socket: true },
    weapon: 'sword',
    torsoExtra(pb) {
      for (let i = 0; i < 4; i++) pb.rect(-4, -24 + i * 3, 11, 1, '#e7e5e4');
      pb.rect(0, -26, 2, 12, '#d6d3d1');
    },
    mouth(pb, h) {
      pb.rect(-1, h.cy + 4, 8, 3, '#1c1917');
      for (let i = 0; i < 4; i++) pb.rect(i * 2 - 1, h.cy + 4, 1, 2, '#f5f5f4');
    }
  }),
  monster_vampire: H({
    skin: '#e7e5e4',
    body: { top: -27, w: 15, h: 13, col: '#18181b', trim: '#7f1d1d', buckle: '#facc15', stripe: '#991b1b' },
    legs: { col: '#18181b', boot: '#09090b' },
    sleeve: '#27272a',
    eyes: { y: -40, col: '#dc2626', angry: true },
    weapon: 'claw', hand: [10, -18],
    back(pb) {
      pb.trap(-2, -32, 20, 30, 30, '#18181b');
      pb.trap(-2, -30, 16, 24, 26, '#991b1b');
      pb.tri(-12, -33, -4, -33, -14, -42, '#18181b');
      pb.tri(10, -33, 2, -33, 12, -42, '#18181b');
    },
    hair(pb, h) {
      pb.sell(1, h.cy - 4, h.rx + 1, h.ry - 2, '#18181b', { clip: (x, y) => y < h.cy - 4 || x < -6 });
      pb.tri(-1, h.cy - 6, 5, h.cy - 6, 2, h.cy - 2, '#18181b');
    },
    mouth(pb, h) {
      pb.rect(0, h.cy + 5, 6, 1, '#7f1d1d');
      pb.rect(1, h.cy + 6, 1, 2, '#ffffff');
      pb.rect(4, h.cy + 6, 1, 2, '#ffffff');
    }
  }),
  monster_mummy: H({
    skin: '#d6c7a1',
    body: { top: -27, w: 15, h: 13, col: '#c8b88f' },
    legs: { col: '#c8b88f', boot: '#a8976b' },
    sleeve: '#d6c7a1',
    eyes: { y: -40, col: '#1c1917', glow: '#22d3ee', one: true },
    weapon: 'claw', hand: [10, -18],
    torsoExtra(pb) {
      for (let i = 0; i < 5; i++) pb.line(-7, -25 + i * 3, 8, -24 + i * 3 - 1, '#a8976b', 1);
      pb.trap(1, -27, 10, 14, 4, '#1d4ed8');
      pb.rect(-4, -27, 10, 1, '#facc15');
    },
    hat(pb, h) {
      pb.sell(1, h.cy - 2, h.rx + 2, h.ry + 1, '#facc15', { clip: (x, y) => y < h.cy - 2 || x < -7 });
      for (let i = 0; i < 4; i++) pb.rect(-h.rx - 1, h.cy - h.ry + 2 + i * 4, h.rx * 2 + 4, 1, '#1d4ed8');
      pb.trap(-h.rx + 1, h.cy, 5, 7, 12, '#facc15');
      for (let i = 0; i < 3; i++) pb.line(-6, h.cy + 1 + i * 3, 10, h.cy + i * 3, '#a8976b', 1);
    },
    mouth() {}
  }),
  monster_troll: H({
    size: 1.3,
    skin: '#7dd3fc',
    head: { cy: -40, rx: 12, ry: 10 },
    body: { top: -28, w: 20, h: 14, col: '#e0f2fe', trim: '#0369a1' },
    legs: { col: '#38bdf8', boot: '#0c4a6e' },
    sleeve: '#7dd3fc',
    eyes: { y: -41, col: '#1e3a8a', angry: true },
    weapon: 'club', hand: [13, -19],
    hair(pb, h) {
      for (let i = 0; i < 5; i++) pb.tri(-8 + i * 4, h.cy - h.ry + 2, -6 + i * 4, h.cy - h.ry - 6, -4 + i * 4, h.cy - h.ry + 2, '#f8fafc');
    },
    mouth(pb, h) {
      pb.rect(-1, h.cy + 5, 9, 2, '#0c4a6e');
      pb.rect(-1, h.cy + 2, 2, 4, '#ffffff');
      pb.rect(6, h.cy + 2, 2, 4, '#ffffff');
    }
  }),
  monster_demon: H({
    size: 1.35,
    skin: '#dc2626',
    head: { cy: -40, rx: 12, ry: 10 },
    body: { top: -28, w: 19, h: 14, col: '#991b1b', trim: '#1c1917', buckle: '#f97316' },
    legs: { col: '#7f1d1d', boot: '#1c1917' },
    sleeve: '#dc2626',
    eyes: { y: -41, col: '#fde047', angry: true, glow: '#facc15' },
    weapon: 'greatsword', hand: [13, -20],
    back(pb) {
      pb.tri(-4, -30, -26, -46, -22, -16, '#450a0a');
      pb.tri(-4, -30, -22, -40, -18, -18, '#7f1d1d');
      pb.line(-4, -30, -26, -46, '#1c1917', 1);
    },
    hat(pb, h) {
      pb.tri(-8, h.cy - 6, -3, h.cy - 7, -12, h.cy - 20, '#f5f5f4');
      pb.tri(6, h.cy - 7, 11, h.cy - 6, 13, h.cy - 20, '#f5f5f4');
    },
    mouth(pb, h) {
      pb.rect(-1, h.cy + 4, 9, 3, '#1c1917');
      pb.rect(0, h.cy + 4, 1, 2, '#f97316');
      pb.rect(6, h.cy + 4, 1, 2, '#f97316');
    }
  }),
  monster_wraith: { rig: 'float', size: 1.05, robe: '#1e1b4b', hood: '#312e81', face: '#0b0a1a', eye: '#22d3ee', weapon: 'scythe' },
  monster_lich: { rig: 'float', size: 1.1, robe: '#4c1d95', hood: '#5b21b6', face: '#e7e5e4', skull: true, eye: '#4ade80', weapon: 'staff', orb: '#4ade80', crown: true },

  // ---- creatures ----
  monster_slime: { rig: 'slime', size: 1.21, col: '#22c55e' },
  monster_mushroom: { rig: 'mushroom', size: 1.16 },
  monster_spider: { rig: 'spider', size: 1.18 },
  monster_rat: { rig: 'quad', size: 1.17, col: '#825869', belly: '#d6d3d1', ear: '#f9a8d4', eye: '#ef4444', tail: 'rat', crown: true },
  monster_wolf: { rig: 'quad', size: 1.21, col: '#354473', belly: '#cbd5e1', ear: '#334155', eye: '#facc15', tail: 'bushy' },
  monster_golem: { rig: 'golem', size: 1.3 },
  monster_treant: { rig: 'treant', size: 1.3 },
  monster_dragon: { rig: 'dragon', size: 1.4 },
  monster_elder_dragon: { rig:'dragon', size:1.4, elder:true },
  monster_hydra: { rig: 'hydra', size: 1.4 },

  // ---- expansion monsters ----
  monster_kobold: H({
    size: 1,
    skin: '#ea580c',
    ears: 'pointy',
    head: { cy: -36, rx: 10, ry: 9 },
    body: { top: -24, w: 12, h: 11, col: '#57534e', trim: '#292524', buckle: '#a8a29e' },
    legs: { col: '#c2410c', boot: '#431407' },
    sleeve: '#ea580c',
    eyes: { y: -37, col: '#fde047', pupil: '#1c1917', angry: true },
    weapon: 'spear', hand: [9, -15],
    hair(pb, h) {
      for (let i = 0; i < 3; i++) pb.tri(-6 + i * 4, h.cy - h.ry + 2, -4 + i * 4, h.cy - h.ry - 4, -2 + i * 4, h.cy - h.ry + 2, '#9a3412');
    },
    mouth(pb, h) {
      pb.rect(1, h.cy + 4, 8, 2, '#7c2d12');
      pb.rect(2, h.cy + 4, 1, 1, '#f5f5f4');
      pb.rect(6, h.cy + 4, 1, 1, '#f5f5f4');
    }
  }),
  monster_witch: H({
    skin: '#86efac',
    body: { top: -27, w: 15, h: 13, col: '#3b0764', trim: '#16a34a', buckle: '#facc15' },
    legs: { col: '#3b0764', boot: '#1c1917' },
    sleeve: '#4c1d95',
    robe: '#3b0764',
    eyes: { y: -40, col: '#a3e635', angry: true, glow: '#84cc16' },
    weapon: 'staff', hand: [11, -19], orb: '#84cc16',
    hair(pb, h) {
      pb.sell(1, h.cy - 2, h.rx + 2, h.ry, '#1c1917', { clip: (x, y) => y < h.cy - 2 || x < -5 });
      pb.rect(-h.rx - 1, h.cy - 2, 4, 16, '#1c1917');
    },
    hat(pb, h) {
      pb.ell(1, h.cy - 6, h.rx + 8, 3, '#1c1917');
      pb.tri(-7, h.cy - 6, 9, h.cy - 6, 6, h.cy - 30, '#27272a');
      pb.tri(6, h.cy - 30, 8, h.cy - 26, 14, h.cy - 24, '#27272a');
      pb.rect(-6, h.cy - 10, 14, 3, '#16a34a');
      pb.rect(0, h.cy - 10, 3, 3, '#facc15');
    },
    mouth(pb, h) {
      pb.rect(1, h.cy + 5, 6, 1, '#14532d');
      pb.rect(8, h.cy + 1, 2, 3, '#15803d');
    }
  }),
  monster_minotaur: H({
    size: 1.32,
    skin: '#92400e',
    head: { cy: -40, rx: 12, ry: 10 },
    body: { top: -28, w: 20, h: 14, col: '#78350f', trim: '#1c1917', buckle: '#d6d3d1' },
    legs: { col: '#451a03', boot: '#1c1917' },
    sleeve: '#92400e',
    eyes: { y: -41, col: '#dc2626', angry: true, glow: '#ef4444' },
    weapon: 'axe', hand: [13, -20],
    hat(pb, h) {
      pb.tri(-h.rx + 1, h.cy - 5, -h.rx - 10, h.cy - 12, -h.rx - 7, h.cy - 22, '#f5f5f4');
      pb.tri(-h.rx + 1, h.cy - 5, -h.rx - 4, h.cy - 4, -h.rx - 10, h.cy - 12, '#d6d3d1');
      pb.tri(h.rx - 1, h.cy - 5, h.rx + 10, h.cy - 12, h.rx + 7, h.cy - 22, '#f5f5f4');
      pb.tri(h.rx - 1, h.cy - 5, h.rx + 4, h.cy - 4, h.rx + 10, h.cy - 12, '#d6d3d1');
    },
    mouth(pb, h) {
      pb.sell(5, h.cy + 5, 7, 4, '#b45309');
      pb.rect(3, h.cy + 4, 2, 2, '#1c1917');
      pb.rect(8, h.cy + 4, 2, 2, '#1c1917');
      pb.sell(6, h.cy + 9, 3, 2, '#facc15', { spec: false });
    }
  }),
  monster_dark_knight: H({
    size: 1.25,
    skin: '#1f2937',
    face: 'none',
    head: { cy: -40, rx: 11, ry: 10 },
    body: { top: -28, w: 18, h: 14, col: '#1f2937', trim: '#7f1d1d', buckle: '#ef4444', stripe: '#374151' },
    legs: { col: '#111827', boot: '#030712' },
    sleeve: '#374151',
    eyes: { y: -41, col: '#ef4444', glow: '#f87171', socket: true },
    weapon: 'greatsword', hand: [12, -20],
    back(pb) {
      pb.trap(-3, -31, 16, 22, 26, '#450a0a');
      pb.trap(-3, -30, 12, 16, 22, '#7f1d1d');
    },
    hat(pb, h) {
      pb.sell(1, h.cy - 1, h.rx + 1, h.ry + 1, '#374151');
      pb.rect(-h.rx + 3, h.cy - 2, h.rx * 2 - 4, 2, '#030712');
      pb.tri(-1, h.cy - h.ry - 1, 3, h.cy - h.ry - 1, 1, h.cy - h.ry - 14, '#b91c1c');
      pb.tri(1, h.cy - h.ry - 14, 3, h.cy - h.ry - 1, 7, h.cy - h.ry - 9, '#7f1d1d');
    },
    mouth() {}
  }),


};

// aliases used by the stage / older call sites
const ALIAS = {
  warrior: 'hero_warrior', knight: 'hero_warrior', mage: 'hero_mage', rogue: 'hero_rogue', archer: 'hero_rogue',
  paladin: 'hero_paladin', cleric: 'hero_paladin', goblin: 'monster_goblin', orc: 'monster_orc', skeleton: 'monster_skeleton',
  vampire: 'monster_vampire', mummy: 'monster_mummy', troll: 'monster_troll', demon: 'monster_demon', wraith: 'monster_wraith',
  skeleton_knight: 'monster_wraith', ghost: 'monster_lich', slime: 'monster_slime', mushroom: 'monster_mushroom',
  spider: 'monster_spider', rat: 'monster_rat', wolf: 'monster_wolf', golem: 'monster_golem', treant: 'monster_treant',
  dragon: 'monster_dragon', hydra: 'monster_hydra', dwarf: 'comp_dwarf', fox: 'comp_fox', bat: 'comp_imp', phoenix: 'comp_phoenix',
  kobold: 'monster_kobold', witch: 'monster_witch', minotaur: 'monster_minotaur', dark_knight: 'monster_dark_knight',
  wolfpup: 'comp_wolfpup', spirit: 'comp_spirit', merc: 'comp_merc',
  necromancer: 'hero_necromancer', ranger: 'hero_ranger', druid: 'hero_druid', bard: 'hero_bard'
};

// ---------- builders ----------
function buildHumanoid(P, key) {
  const enemy=key.startsWith('monster_');
  const L = {};
  if (P.back) {
    const pb = new PB();
    P.back(pb, P);
    L.back = pb.bake();
  }
  {
    const pb = new PB();
    if (P.torsoArt) P.torsoArt(pb, P);
    else {
      torso(pb, P);
      if (P.robe) legsStatic(pb, P);
    }
    if (P.torsoExtra) P.torsoExtra(pb, P);
    if (enemy) {
      pb.rect(-4,P.body.top-5,9,6,'#392037');
      enemyArmor(pb,P);
      monsterBody(pb,key);
    }
    L.body = pb.bake();
  }
  if (P.offhand) {
    const pb = new PB();
    P.offhand(pb, P);
    L.off = pb.bake();
  } else if(enemy){
    const pb=new PB();
    if(monsterExtra(pb,key)) L.off=pb.bake();
  }
  {
    const pb = new PB();
    if (P.hair) P.hair(pb, P.head, P);
    if (P.faceArt) P.faceArt(pb,P);
    else head(pb, P);
    if (P.hair) {
      // fringe over the forehead
      const pb2 = new PB();
      P.hair(pb2, P.head, P);
      for (let i = 0; i < pb2.c.length; i++) if (pb2.c[i]) {
        const y = Math.floor(i / BW) - OY;
        if (y < P.head.cy - 3) pb.c[i] = pb2.c[i];
      }
    }
    if (P.hat) P.hat(pb, P.head, P);
    if (P.face === 'skull') {
      pb.rect(-4, P.head.cy - 2, 4, 4, '#292524');
      pb.rect(4, P.head.cy - 2, 4, 4, '#292524');
      pb.rect(2, P.head.cy + 2, 2, 2, '#44403c');
    }
    if (enemy) { enemyFace(pb,P); monsterHead(pb,key,P.head.cy); }
    L.head = pb.bake();
  }
  if (P.weapon) {
    const pb = new PB();
    const [hx, hy] = P.hand;
    const held = new PB();
    const gear = P.gear || (P.palette ? heroGear : WEAPONS[P.weapon]);
    gear(held, hx, hy, P, true);
    if(enemy) monsterGear(held,key,hx,hy);
    L.held = held.bake();
    gear(pb, hx, hy, P);
    if(enemy) monsterGear(pb,key,hx,hy);
    // front arm: sleeve from the shoulder to the hand
    pb.line(5, P.body.top + 2, hx - 1, hy + 1, P.sleeve || P.body.col, 4);
    pb.sell(hx, hy + 1, 2.5, 2.5, P.handCol || P.skin, { spec: false });
    L.weapon = pb.bake();
  }
  return L;
}

function buildFloat(P) {
  const L = {};
  const body = new PB();
  // tattered robe (bottom drawn per frame as flutter, top baked)
  body.trap(1, -32, 14, 26, 26, P.robe);
  body.trap(1, -32, 8, 14, 22, shade(P.robe, 0.12));
  body.srect(-9, -30, 5, 12, P.hood);

  const hd = new PB();
  hd.sell(1, -38, 12, 11, P.hood);
  hd.sell(3, -36, 8, 8, P.face, { spec: false });
  if (P.skull) {
    hd.rect(0, -38, 3, 3, '#1c1917');
    hd.rect(5, -38, 3, 3, '#1c1917');
    hd.rect(1, -33, 6, 2, '#44403c');
  }
  if (P.crown) {
    hd.rect(-5, -50, 13, 3, '#facc15');
    for (let i = 0; i < 4; i++) hd.tri(-5 + i * 4, -50, -3 + i * 4, -55, -1 + i * 4, -50, '#facc15');
    hd.rect(0, -49, 2, 1, '#22c55e');
  }

  const w = new PB();
  WEAPONS[P.weapon](w, 11, -22, P);
  w.sell(11, -21, 3, 3, P.skull ? '#e7e5e4' : '#1e1b4b', { spec: false });
  spectral(body,hd,w,P.skull);
  L.body=body.bake();
  L.head=hd.bake();
  L.weapon = w.bake();
  return L;
}

function buildDragon(P) {
  const back=new PB(), tail=new PB(), b=new PB(), h=new PB(), jaw=new PB();
  const [ink,wine,red,scarlet,edge]=P.elder
    ? ['#160e28','#302040','#432c70','#8552aa','#ffc054']
    : ['#2e1029','#671332','#bd2038','#f34132','#ff8b43'];
  const bone='#fff1ba', amber='#ffbd49', shade='#b7562b';
  // Scalloped membrane stretched between four articulated wing fingers.
  const fingers=[[-34,-48],[-33,-33],[-28,-22],[-19,-16],[-5,-18]];
  for(let i=1;i<fingers.length;i++){
    const [x,y]=fingers[i-1], [u,v]=fingers[i], a=(x+u)/2+5, d=(y+v)/2-5;
    back.tri(-13,-51,x,y,a,d,wine);
    back.tri(-13,-51,a,d,u,v,'#9f1733');
    back.tri(-14,-49,a,d,u+3,v-4,'#e4392c');
  }
  for(const [x,y] of fingers){
    back.line(-13,-51,x,y,ink,3);
    back.line(-13,-52,x,y,'#943246',1);
  }
  back.line(-4,-23,-13,-51,wine,5);
  back.line(-3,-24,-13,-52,scarlet,2);
  back.line(-14,-52,-33,-48,red,3);
  back.line(-14,-53,-33,-49,edge);
  back.tri(-16,-50,-11,-50,-9,-59,amber);
  back.tri(-13,-52,-11,-50,-9,-59,bone);
  for(let i=0;i<23;i++) {
    const x=-8-i,y=-10+4*Math.sin(i*.19)-i*i*.013,r=6-i*.18;
    tail.ell(x,y,r,r,wine);
    tail.ell(x,y-1,r*.92,r*.78,red);
    if(i%4===0)tail.tri(x,y-r+1,x-4,y-r+2,x-6,y-r-4,amber);
  }
  tail.tri(-30,-14,-34,-24,-26,-20,amber);
  tail.tri(-30,-14,-34,-24,-31,-19,bone);
  b.sell(0,-17,16,14,red);
  b.sell(6,-17,9,12,shade);
  for(let i=0;i<6;i++) b.srect(i-1,-29+4*i,14-i,3,i%2?amber:'#f49737');
  for(const [x,y] of [[-11,-12],[9,-10]]){
    b.sell(x,y,6,8,wine);
    b.sell(x-1,y-2,5,6,red);
    b.srect(x-3,-7,8,6,red);
    b.srect(x-4,-7,10,2,amber);
    for(let j=0;j<3;j++) b.tri(x-3+3*j,-1,x+1+3*j,-1,x-1+3*j,-5,bone);
  }
  b.line(1,-25,3,-15,wine,6);
  b.sell(0,-24,6,6,scarlet);
  b.srect(-1,-20,8,3,amber);
  for(let i=0;i<3;i++) b.tri(i*3,-17,2+i*3,-17,3+i*3,-13,bone);
  for(let i=0;i<4;i++) b.line(-11+i*2,-16+i%2*3,-10+i*2,-15+i%2*3,edge);
  // A plated throat, swept horns, crests, separate jaw and a lit brow.
  h.line(5,-26,11,-42,wine,12);
  h.line(5,-29,11,-42,red,9);
  for(let i=0;i<4;i++){
    h.tri(1+i,-25-4*i,3+i,-30-4*i,-6+i,-32-4*i,edge);
    h.srect(8+i,-29-3*i,6,3,amber);
  }
  h.sell(16,-44,12,10,red);
  for(let i=0;i<3;i++){
    h.tri(11,-48+i*4,10,-43+i*4,-4,-54+i*6,wine);
    h.line(9,-47+i*4,-2,-53+i*6,scarlet,2);
  }
  for(const [x,y] of [[23,-51],[13,-49]]) {
    h.tri(x-4,y+3,x+3,y,x-10,y-14,shade);
    h.tri(x-4,y+1,x+2,y,x-10,y-14,amber);
    h.line(x+1,y,x-10,y-14,bone);
    h.rect(x-5,y-2,6,2,shade);
  }
  h.tri(14,-49,21,-51,16,-57,amber);
  h.tri(11,-46,23,-45,21,-39,ink);
  h.line(12,-47,22,-44,wine,2);
  h.line(13,-49,23,-46,edge);
  h.srect(22,-42,11,6,scarlet);
  h.srect(28,-44,5,4,red);
  h.rect(30,-42,2,2,ink);
  h.line(16,-37,32,-37,ink,2);
  h.line(11,-41,16,-38,edge,2);
  for(const x of [19,24,30]) h.tri(x,-37,x+3,-37,x+1,x===30?-32:-34,bone);
  jaw.srect(16,-37,16,4,wine);
  jaw.line(18,-36,31,-36,'#ff8629',2);
  jaw.line(18,-33,30,-33,scarlet);
  jaw.tri(16,-34,21,-33,19,-29,amber);
  for(let i=0;i<3;i++){
    const x=-10+i*4;
    b.tri(x-2,-23,x+4,-24,x,-17,wine);
    b.line(x-2,-23,x,-20,edge);
    h.rect(10+i*3,-42+i,2,1,edge);
  }
  h.tri(16,-50,19,-55,21,-50,scarlet);
  h.rect(18,-53,1,3,bone);
  back.line(-14,-43,-25,-38,'#d84a43');
  back.line(-15,-42,-20,-31,'#df622f');
  if(P.elder) {
    // Gilded guards, a diadem and glowing wing veins distinguish the final challenger.
    const helm=brush(h), armor=brush(b);
    helm.poly('#261e4e',6,-47,12,-54,24,-51,27,-46,18,-47,10,-43);
    helm.line(amber,7,-48,14,-52,22,-49,27,-46);
    helm.gem(13,-49,'#ff3554',4);
    for(const x of [9,15,21]) {
      h.tri(x-3,-52,x+2,-52,x-3,-61,amber);
      h.line(x-2,-59,x+1,-53,bone);
    }
    h.srect(7,-54,16,3,amber);
    h.line(11,-41,15,-37,amber,2);
    armor.poly('#271d43',-11,-23,-6,-31,3,-32,10,-25,7,-17,-4,-16);
    armor.line(amber,-11,-23,-6,-31,3,-32,10,-25,7,-17,-4,-16,-11,-23);
    armor.gem(0,-24,'#ff4630',5);
    armor.gem(0,-24,'#ffe75d',2);
    for(const [x,y] of fingers.slice(0,4)) {
      back.line(-13,-51,x,y,amber);
      back.rect(x-1,y-1,3,3,bone);
    }
    for(let i=0;i<4;i++) tail.tri(-22+i*4,-10,-17+i*4,-10,-25+i*4,-17,amber);
  }
  return {back:back.bake(),tail:tail.bake(),body:b.bake(),head:h.bake(),jaw:jaw.bake()};
}

const BUILDERS = {
  humanoid: buildHumanoid, float: buildFloat,
  familiar: (_, key) => buildFamiliar(PB,key),
  dragon: buildDragon,

};

// 'hero_mage~gold' is the mage in the gold costume; its definition is made the first time it is seen
function known(kind) {
  if (Object.hasOwn(DEFS, kind)) return kind;
  const [base, look] = String(kind).split('~');
  if (!look) return Object.hasOwn(ALIAS, kind) ? ALIAS[kind] : undefined;
  const def = base.startsWith('hero_') && dressed(base.slice(5), look);
  if (!def) return Object.hasOwn(DEFS, base) ? base : undefined;
  DEFS[kind] = def;
  return kind;
}

const cache = new Map();
function layersFor(key) {
  if (!cache.has(key)) {
    const P = DEFS[key];
    let L = null;
    try {
      L = forged(P.metal, () => creatureLayers(PB,key) || BUILDERS[P.rig](P,key));
    } catch (e) {
      console.error('Sprite',key,e);
      L = null;
    }
    cache.set(key, L);
  }
  return cache.get(key);
}

// Static portrait (data URL) for DOM avatars: HUD pills, lobby class tiles, waiting room.
// focus 'head' crops to the face for small round avatars.
const portraitCache = new Map();
export function chibiPortraitURL(kind, size = 64, focus = 'full') {
  const id = `${kind}|${size}|${focus}`;
  if (portraitCache.has(id)) return portraitCache.get(id);
  let url = null;
  try {
    const cv = document.createElement('canvas');
    cv.width = size;
    cv.height = size;
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    const key = known(kind);
    const P = key && DEFS[key];
    if (P) {
      const big = (P.size || 1) > 1.15;
      if (focus === 'head') {
        const s = size / (big ? 40 : P.palette ? 25 : 30);
        g.translate(size / 2 - 1 * s, size * (big ? 1.55 : P.palette ? 1.52 : 1.45));
        g.scale(s, s);
      } else {
        const span = {comp_imp:48,comp_phoenix:49,comp_spirit:47,comp_wolfpup:43,comp_fox:44,monster_hydra:60,monster_elder_dragon:62,monster_dragon:61,monster_witch:47,monster_lich:44,monster_treant:55,
          monster_kobold:40,monster_dark_knight:54,monster_demon:57,monster_troll:52,monster_minotaur:54,
          monster_wolf:47,monster_rat:47,monster_slime:35,monster_spider:47,monster_mushroom:39,monster_orc:45};
        const s = size / (span[key] || (big ? 52 : P.palette ? 45 : 40));
        g.translate(size / 2, size * (['monster_rat','monster_wolf','monster_spider','comp_fox','comp_wolfpup'].includes(key) ? .84 : .965));
        g.scale(s, s);
      }
      if (drawChibi(g, key, { t: 0.19, portrait: focus === 'head' })) url = cv.toDataURL();
    }
  } catch (e) {
    url = null;
  }
  portraitCache.set(id, url);
  return url;
}

export function hasChibi(kind) {
  const key = known(kind);
  return Boolean(key && DEFS[key] && typeof document !== 'undefined');
}

// ---------- per-frame drawing ----------
function attackPhase(atk, skill) {
  const a = Math.max(atk || 0, skill || 0);
  if (a <= 0) return { active: false, windup: 0, strike: 0 };
  if (a < 0.25) return { active: true, windup: a / 0.25, strike: 0 };
  if (a < 0.65) return { active: true, windup: 0, strike: 1 - ((a - 0.25) / 0.4) * 0.3 };
  return { active: true, windup: 0, strike: (1 - (a - 0.65) / 0.35) * 0.7 };
}

function blit(g, layer, flash) {
  if (!layer) return;
  g.drawImage(layer.img, -OX, -OY);
  if (flash > 0) {
    g.globalAlpha = Math.min(1, flash);
    g.drawImage(layer.white, -OX, -OY);
    g.globalAlpha = 1;
  }
}

function drawLeg(g, x, lift, swing, col, boot) {
  const fx = Math.round(x + swing);
  const top = -14;
  // Bridge hip to boot when the feet spread on impact.
  g.strokeStyle=shade(col,-.6);
  g.lineWidth=6;
  g.beginPath(); g.moveTo(x,-13); g.lineTo(fx,-8-lift); g.stroke();
  g.strokeStyle=col;
  g.lineWidth=4;g.stroke();
  g.fillStyle = shade(col, -0.72);
  g.fillRect(fx - 3, top - 1 - lift, 6, 15);
  g.fillRect(fx - 3, -4 - lift, 8, 5);
  g.fillStyle = col;
  g.fillRect(fx - 2, top - lift, 4, 10);
  g.fillStyle = shade(col, 0.2);
  g.fillRect(fx - 2, top - lift, 1, 9);
  g.fillStyle = boot;
  g.fillRect(fx - 2, -4 - lift, 6, 4);
  g.fillStyle = shade(boot, 0.3);
  g.fillRect(fx - 2, -4 - lift, 6, 1);
}

function drawEyes(g, P, t, rig, pose, recoil) {
  if (P.palette) {
    const blink = recoil > .45 || (t * .43 + P.id.length * .18) % 2.1 < .06;
    const [,,lo,,jewel] = P.palette;
    for(const x of [-1,7]) {
      const y=-40;
      const glow=P.eyes.glow;
      g.fillStyle = glow || '#211428';
      g.fillRect(x-2,y,5,1);
      if (blink) continue;
      g.fillStyle=glow || '#fff2ce';
      g.fillRect(x-1,y+1,4,3);
      g.fillStyle=glow ? '#f0ffcf' : lo;
      g.fillRect(x,y+1,3,3);
      g.fillStyle=glow || '#261531';
      g.fillRect(x+1,y+1,2,2);
      g.fillStyle='#ffffff';
      g.fillRect(x,y+1,1,1);
      const fierce = pose?.strike>.25 || P.id==='warrior' || P.id==='ranger';
      g.fillStyle=glow ? jewel : '#5e2930';
      g.fillRect(x-2,y-2,4,1);
      if(fierce) g.fillRect(x<0?x+1:x-2,y-1,2,1);
    }
    return;
  }
  const E = P.eyes || {};
  const y = E.y ?? (rig === 'float' ? -38 : -40);
  const blink = (t * 0.37 + (P.size || 1) * 0.13) % 3.1 < 0.11;
  const xs = E.one ? [6] : [-2, 6];
  for (const x of xs) {
    if (P.ears==='big' && P.weapon==='dagger' && x<0) continue;
    if (E.socket || rig === 'float') {
      const col = E.glow || P.eye || '#ef4444';
      g.fillStyle = col;
      g.globalAlpha = 0.35 + 0.25 * Math.sin(t * 4);
      g.fillRect(x - 2, y - 2, 5, 5);
      g.globalAlpha = 1;
      g.fillRect(x, y, 2, 2);
      continue;
    }
    if (blink) {
      g.fillStyle = E.col || '#1e1b4b';
      g.fillRect(x - 1, y + 2, 4, 1);
      continue;
    }
    g.fillStyle = E.pupil ? E.col : '#ffffff';
    g.fillRect(x - 1, y - 1, 4, 5);
    g.fillStyle = E.pupil || E.col || '#1e1b4b';
    g.fillRect(x, y, 3, 4);
    g.fillStyle = '#ffffff';
    g.fillRect(x, y, 1, 1);
    if (E.glow) {
      g.globalAlpha = 0.3;
      g.fillStyle = E.glow;
      g.fillRect(x - 2, y - 2, 6, 7);
      g.globalAlpha = 1;
    }
    if (E.angry) {
      g.fillStyle = '#281735';
      g.fillRect(x < 0 ? x - 3 : x + 1, y - 3, 4, 2);
      g.fillRect(x < 0 ? x : x - 2, y - 2, 4, 2);
    }
  }
}

// glowing eyes for the non-humanoid rigs that share the biped draw path
function drawCreatureEyes(g, rig, t) {
  const spots = { golem: [[-3, -42], [3, -42]], treant: [[-3, -28], [4, -28]], imp: [[-2, -32], [4, -32]] }[rig];
  if (!spots) return;
  const col = { golem: '#ffad28', treant: '#facc15', imp: '#fde047' }[rig];
  const blink = rig === 'imp' && (t * 0.45) % 2.7 < 0.1;
  for (const [x, y] of spots) {
    g.globalAlpha = 0.3 + 0.2 * Math.sin(t * 4);
    g.fillStyle = col;
    g.fillRect(x - 2, y - 2, 6, 6);
    g.globalAlpha = 1;
    if (blink) g.fillRect(x, y + 1, 3, 1);
    else g.fillRect(x, y, 2, 3);
  }
  if (rig === 'treant') {
    g.fillStyle = '#3b1a06';
    g.fillRect(-1, -22, 5, 2);
  }
}

function drawGlowOrb(g, x, y, col, t) {
  const r = 5 + Math.sin(t * 5) * 1.2;
  for(let j=0;j<3;j++){
    const a=t*2.5+j*2.1;
    g.fillStyle=j===0?'#fffdec':col;
    g.fillRect(Math.round(x+Math.sin(a)*8),Math.round(y+Math.cos(a)*8),1,2);
  }
  g.globalAlpha = 0.28;
  g.fillStyle = col;
  g.beginPath();
  g.arc(x, y, r + 3, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;
}

/**
 * Draws a chibi character in the caller's (already translated / face-flipped / scaled) space.
 * Returns false when the kind is unknown so the caller can fall back.
 */
// Approximate the horizontal reach of the hand and rotated weapon in stage coordinates.
export function combatReach(kind) {
  const p = DEFS[known(kind)];
  const reach={comp_dwarf:42,comp_merc:52,comp_imp:31,comp_wolfpup:27,comp_phoenix:31,monster_rat:27,monster_wolf:27,monster_golem:36,monster_minotaur:38,
    monster_demon:53,monster_dark_knight:52,monster_troll:45,monster_wraith:42};
  const tip = reach[kind] || { dagger: 28, sword: 37, greatsword: 42, hammer: 36, club: 36, spear: 45,
    axe: 34, claw: 24, scythe: 31 }[p?.weapon] || (p?.rig === 'quad' ? 21 : 17);
  return tip * BASE_K * (p?.size || 1);
}

// Rotating only the weapon around the shoulder makes the wrist detach at full extension.
// Keep the hand at its own pivot, join it to the shoulder through a bent elbow.
function restAngle({weapon,id}) {
  if(id==='dwarf')return .56;
  return { hammer:.51, staff:.25, sword:.17, axe:.29, greatsword:.2 }[weapon] || 0;
}

function swingArm(g,P,L,pose,flash,t) {
  const [hx,hy]=P.hand;
  const sx=5, sy=P.body.top+2;
  let x=hx+pose.handX, y=hy+pose.handY;
  // Match the shoulder pivot of the idle layer as the animated hand takes over.
  if(P.palette && pose.rest){
    const a=restAngle(P), dx=hx-sx, dy=hy-sy;
    x+=pose.rest*((Math.cos(a)-1)*dx-Math.sin(a)*dy);
    y+=pose.rest*(Math.sin(a)*dx+(Math.cos(a)-1)*dy);
  }
  const elbow=[(sx+x)/2-2,(sy+y)/2+4*(1-pose.strike)];
  const sleeve=P.sleeve || P.body.col;
  const arm=(points,c,width)=>{
    g.beginPath();
    for (const pt of points) g.lineTo(...pt);
    g.strokeStyle=c; g.lineWidth=width; g.stroke();
  };
  g.save();
  g.lineJoin='round';
  arm([[sx,sy],elbow,[x,y]],'#120e20',6);
  arm([[sx,sy],elbow,[x,y]],flash>.24?'#fff':sleeve,4);
  g.translate(x,y);
  g.rotate(pose.angle + restAngle(P) * pose.rest);
  g.translate(-hx,-hy);
  blit(g,L.held,flash);
  if (P.weapon==='bow') {
    const pull=hx+5-16*pose.draw;
    arm([[hx+5,hy-15],[pull,hy-4],[hx+5,hy+7]],'#fffaed',1);
    if (!pose.released) {
      arm([[pull,hy-4],[pull+21,hy-4]],'#ffe2a0',1.6);
      arm([[pull+17,hy-6],[pull+21,hy-4],[pull+17,hy-2]],'#d9ffb6',1.6);
    }
    if(pose.draw>0) {
      arm([[hx-9,hy-1],[pull,hy-4]],sleeve,4);
      g.fillStyle=P.skin; g.fillRect(pull-2,hy-6,4,4);
    }
  }
  if (P.weapon==='staff') drawGlowOrb(g,hx+2,hy-24,P.orb,t);
  g.fillStyle='#181325'; g.fillRect(hx-3,hy-2,6,6);
  g.fillStyle=flash>.24?'#fff':P.handCol||P.skin; g.fillRect(hx-2,hy-1,4,4);
  g.restore();
}

export function drawChibi(g, kind, o) {
  const key = known(kind);
  const P = key && DEFS[key];
  if (!P) return false;
  const L = layersFor(key);
  if (!L) return false;
  const { t = 0, walk = false, atk = 0, skill = 0, flash = 0 } = o;
  const k = BASE_K * (P.size || 1);
  const pose = o.pose;
  const ap = pose ? {active:true, ...pose} : attackPhase(atk, skill);
  const ph = t * 8.5;
  const fl = flash > 0.01 ? Math.min(.72, flash * 2.1) : 0;
  const prevSmooth = g.imageSmoothingEnabled;
  g.imageSmoothingEnabled = false;

  g.save();
  g.scale(k, k);

  // ground shadow
  g.fillStyle = 'rgba(6, 8, 12, 0.4)';
  g.beginPath();
  g.ellipse(1, 0, P.rig === 'quad' || P.rig === 'dragon' || P.rig === 'hydra' ? 20 : 13, 3.5, 0, 0, Math.PI * 2);
  g.fill();

  const floating = P.rig === 'float';
  const breathe = Math.sin(t * 2.6);
  const bob = walk ? Math.abs(Math.sin(ph)) * 2.2 : floating ? 3 + Math.sin(t * 2.2) * 2.5 : breathe * 0.6;
  const lunge = pose ? 0 : ap.strike * 6 - ap.windup * 2.5;
  if (pose) {
    g.translate(0,-pose.lift/k);
    g.rotate(pose.lean);
  }
  if (o.recoil) g.rotate(-o.recoil * .15);
  g.translate(Math.round(lunge), -Math.round(bob));

  if (P.rig==='familiar') {
    drawFamiliar(g,key,L,ap,walk,t,fl,blit);
  } else if (P.rig === 'humanoid' || P.rig === 'golem' || P.rig === 'treant') {
    const legCol = (P.legs && P.legs.col) || shade(P.skin || '#57534e', -0.2);
    const boot = (P.legs && P.legs.boot) || shade(legCol, -0.4);
    const sL = (P.robe ? 0 : 1.4) + (pose ? pose.stride : walk ? Math.sin(ph) * 3.2 : 0);
    const lL = pose ? pose.knee : walk ? Math.max(0, Math.cos(ph)) * 2.4 : 0;
    const lR = pose ? pose.knee*.4 : walk ? Math.max(0, -Math.cos(ph)) * 2.4 : 0;
    if (pose && P.rig === 'humanoid') g.translate(0,pose.duck);
    if (L.back) {
      g.save();
      g.translate(0,-26);
      g.rotate((pose ? pose.trail*.68 + pose.strike*.19 : walk ? .25+Math.sin(ph)*.09 : 0) +
        (P.palette ? .08+.06*Math.sin(t*3.8) : breathe*.015));
      g.translate(0,26);
      blit(g, L.back, fl);
      g.restore();
    }
    if (P.rig === 'humanoid' && !P.robe) drawLeg(g, -3, lL+(pose?.duck || 0), -sL, shade(legCol, -0.15), shade(boot, -0.1));
    if (P.rig === 'humanoid' && P.robe) {
      g.fillStyle = shade(P.robe, -0.3);
      g.fillRect(-6 + Math.round(sL * 0.4), -3, 6, 3);
      g.fillRect(2 - Math.round(sL * 0.4), -3, 6, 3);
    }
    g.save();
    // breathing squash keeps the feet planted
    g.scale(1 + breathe * 0.012, 1 - breathe * 0.012);
    blit(g, L.body, fl);
    g.restore();
    if (P.rig === 'humanoid' && !P.robe) drawLeg(g, 4, lR+(pose?.duck || 0), sL, legCol, boot);
    if (P.rig === 'humanoid' && !P.robe) {
      for (const [cx,cy] of [[-3-sL,-5-lL-(pose?.duck || 0)],[4+sL,-5-lR-(pose?.duck || 0)]]) {
        g.fillStyle=P.palette?.[3] || '#a87452';
        g.fillRect(Math.round(cx)-2,Math.round(cy),5,1);
        g.fillStyle='#d3c4bf';
        g.fillRect(Math.round(cx)+1,Math.round(cy)+1,2,1);
      }
    }
    if (L.off) {
      g.save();
      if(P.rig==='golem' || P.rig==='treant'){
        g.translate(-9,-27);
        g.rotate(.06*Math.sin(t*3)+.82*ap.windup-.56*ap.strike);
        g.translate(9,27);
      }
      g.translate(Math.round(ap.strike * -1 + (pose?.guard || 0)*23), walk ? Math.round(Math.sin(ph) * 1) : 0);
      blit(g, L.off, fl);
      g.restore();
    }
    g.save();
    g.translate(0, Math.round(breathe * 0.5 + (walk ? Math.sin(ph * 2) * 0.5 : 0)));
    if (ap.active) g.rotate(ap.strike * 0.08 - ap.windup * 0.05);
    blit(g, L.head, fl);
    if (P.rig === 'humanoid') drawEyes(g, P, t, P.rig, pose, o.recoil);
    else drawCreatureEyes(g, P.rig, t);
    g.restore();
    if (pose && L.held) {
      swingArm(g,P,L,pose,fl,t);
    } else if (L.weapon && !o.portrait) {
      const sx = P.rig === 'humanoid' ? 5 : 8;
      const sy = P.rig === 'humanoid' ? P.body.top + 2 : -28;
      const idle = restAngle(P);
      const rot = pose && P.rig==='golem' ? .56*pose.windup-.86*pose.strike :
        pose && P.rig==='treant' ? -1.2*pose.windup+1.08*pose.strike :
        ap.active ? -0.9 * ap.windup + 1.25 * ap.strike : idle + (walk ? Math.sin(ph + Math.PI) * 0.12 : breathe * 0.04);
      g.save();
      g.translate(sx+(P.rig==='golem' ? 7*ap.strike : 0), sy);
      g.rotate(rot);
      g.translate(-sx, -sy);
      blit(g, L.weapon, fl);
      if (P.weapon === 'staff') drawGlowOrb(g, P.hand[0] + 2, P.hand[1] - 24, P.orb || '#38bdf8', t);
      g.restore();
    }
  } else if (P.rig === 'float') {
    // tattered hem flutters below the baked robe
    g.fillStyle = shade(P.robe, -0.15);
    for (let i = 0; i < 6; i++) {
      const fx = -11 + i * 4;
      const len = 5 + Math.sin(t * 6 + i * 1.3) * 2;
      g.fillRect(fx, -7, 3, Math.round(len));
    }
    blit(g, L.body, fl);
    g.save();
    g.translate(0, Math.round(Math.sin(t * 2.2 + 1) * 0.8));
    blit(g, L.head, fl);
    drawEyes(g, { eyes: { y: -38, glow: P.eye, socket: true }, size: P.size }, t, 'float');
    g.restore();
    const rot = pose ? pose.angle : ap.active ? -0.9 * ap.windup + 1.2 * ap.strike : Math.sin(t * 1.8) * 0.06;
    g.save();
    g.translate(11, -22);
    g.rotate(rot);
    g.translate(-11, 22);
    blit(g, L.weapon, fl);
    if (P.weapon === 'staff') drawGlowOrb(g, 13, -46, P.orb, t);
    g.restore();
  } else if (P.rig === 'quad') {
    if (L.back) {
      g.save();
      g.translate(-12, -14);
      g.rotate(Math.sin(t * (walk ? 10 : 3)) * 0.18);
      g.translate(12, 14);
      blit(g, L.back, fl);
      g.restore();
    }
    const legs = [-10, -4, 4, 9];
    legs.forEach((lx, i) => {
      const s = pose ? (i < 2 ? -1 : 1) * pose.stride : walk ? Math.sin(ph + (i % 2 ? Math.PI : 0)) * 2.4 : 0;
      const lift = pose ? pose.knee : walk ? Math.max(0, Math.cos(ph + (i % 2 ? Math.PI : 0))) * 1.6 : 0;
      g.fillStyle = shade(P.col, -0.72);
      g.fillRect(Math.round(lx + s) - 2, -9 - lift, 5, 10);
      g.fillStyle = i < 2 ? shade(P.col, -0.2) : P.col;
      g.fillRect(Math.round(lx + s) - 1, -8 - lift, 3, 8);
    });
    g.save();
    g.scale(1 + breathe * 0.015, 1 - breathe * 0.015);
    blit(g, L.body, fl);
    g.restore();
    g.save();
    g.translate(Math.round(ap.strike * 4), Math.round(Math.sin(t * 2.4) * 0.6 + ap.strike * 2));
    if(L.jaw){
      g.save();g.translate(12,-15);
      g.rotate(.06+.08*breathe+.55*ap.windup+.28*(pose?.trail||0));
      g.translate(-12,15);blit(g,L.jaw,fl);g.restore();
    }
    blit(g, L.head, fl);
    const blink = (t * 0.41) % 3.3 < 0.1;
    g.fillStyle = P.eye;
    if (blink) g.fillRect(13, -21, 4, 1);
    else {
      if(key==='monster_wolf')g.fillStyle='#6bf7ff';
      g.fillRect(13, -23, 4, 4);
      g.fillStyle = '#1c1917';
      g.fillRect(15, -22, 2, 3);
      g.fillStyle = '#ffffff';
      g.fillRect(14, -23, 1, 1);
    }
    g.restore();
  } else if (P.rig === 'slime') {
    const sq = pose ? 3 * pose.windup - pose.trail * 2 + pose.strike : Math.sin(t * (walk ? 9 : 3.4));
    g.save();
    g.scale(1 + sq * 0.07, 1 - sq * 0.07);
    blit(g, L.body, fl);
    g.restore();
    const ey = -15 + Math.round(sq * 0.8);
    const blink = (t * 0.4) % 3 < 0.1;
    g.fillStyle = '#052e16';
    if (blink) {
      g.fillRect(-2, ey + 2, 4, 1);
      g.fillRect(6, ey + 2, 4, 1);
    } else {
      g.fillRect(-2, ey, 3, 5);
      g.fillRect(6, ey, 3, 5);
      g.fillStyle = '#ffffff';
      g.fillRect(-2, ey, 1, 2);
      g.fillRect(6, ey, 1, 2);
    }
    g.fillStyle = '#ceff56';
    for(let i=0;i<3;i++){
      const life=(t*.72+i/3)%1;
      g.fillRect(Math.round(-7+Math.cos(t*3+i)*8),Math.round(-26-life*17),2,2);
    }
  } else if (P.rig === 'mushroom') {
    const hop = pose ? -3*pose.windup+4*pose.strike : walk ? Math.abs(Math.sin(ph)) * 2 : 0;
    g.translate(0, -Math.round(hop));
    blit(g, L.body, fl);
    g.save();
    g.translate(0, Math.round(Math.sin(t * 2.6) * 0.8));
    g.translate(0,-22);g.rotate(Math.sin(t * 2) * 0.04+ap.strike*.18-ap.windup*.26);g.translate(0,22);
    blit(g, L.head, fl);
    g.restore();
    const blink = (t * 0.38) % 3 < 0.1;
    g.fillStyle = '#1c1917';
    if (blink) {
      g.fillRect(-2, -12, 3, 1);
      g.fillRect(4, -12, 3, 1);
    } else {
      g.fillRect(-2, -14, 2, 4);
      g.fillRect(4, -14, 2, 4);
    }
    g.fillStyle = '#ffde85';
    for(let i=0;i<5;i++){
      const life=(t*.6+i*.2)%1;
      g.fillRect(Math.round((i%2?1:-1)*(13+life*9)),Math.round(-17-16*life),2,2);
    }
  } else if (P.rig === 'spider') {
    // Two alternating groups of jointed legs brace before the web is released.
    for(const d of [-1,1])for(let i=0;i<4;i++){
      const a=Math.sin(t*(walk?14:3)+i*2+d)*2;
      const x=1+d*(14+i*4+ap.windup*3),y=-28+3*i+a-ap.strike*4;
      for(const [w,c] of [[4,'#160e2c'],[2,i%2?'#a256bd':'#62257c']]){
        g.strokeStyle=c;g.lineWidth=w;g.beginPath();
        g.moveTo(1+d*4,-13);g.lineTo(x,y);g.lineTo(x+d*(5+a),-Math.max(0,-a));g.stroke();
      }
      g.fillStyle='#f29e52';g.fillRect(x-2,y-1,4,3);
    }
    blit(g, L.body, fl);
    g.save();
    g.translate(Math.round(ap.strike * 3), 0);
    blit(g, L.head, fl);
    g.globalAlpha = 0.3 + 0.2 * Math.sin(t * 5);
    g.fillStyle = '#ef4444';
    g.fillRect(8, -18, 9, 7);
    g.globalAlpha = 1;
    g.restore();
  } else if(P.rig==='hydra'){
    L.necks.forEach((neck,i)=>{
      const x=(i-1)*7;
      g.save();g.translate(x,-18);
      g.rotate(neckAngle(i,t,ap));
      g.translate(-x,18);blit(g,neck,fl);g.restore();
    });
    blit(g,L.body,fl);
  } else {
    // Wings and tails rotate at separate joints.
    if(L.tail){
      g.save();
      g.translate(-10,-10);
      g.rotate(.16*Math.sin(t*2.6));
      g.translate(10,10);
      blit(g,L.tail,fl);
      g.restore();
    }
    if (L.back) {
      g.save();
      g.translate(-2, -28);
      if(L.tail) g.scale(1+.07*Math.sin(t*3.2),.94+.08*Math.cos(t*3.2));
      g.rotate(Math.sin(t*3.2)*.1);
      g.translate(2, 28);
      blit(g, L.back, fl);
      g.restore();
    }
    g.save();
    g.scale(1 + breathe * 0.015, 1 - breathe * 0.015);
    blit(g, L.body, fl);
    g.restore();
    g.save();
    g.translate(Math.round(ap.strike * 5), Math.round(Math.sin(t * 2.2) * 1.2 - ap.windup * 2));

    if(L.jaw){
      g.save();
      g.translate(16,-37);
      g.rotate(.09+.07*Math.sin(t*2.2)+ap.strike*.38);
      g.translate(-16,37);
      blit(g,L.jaw,fl);
      g.restore();
    }
    blit(g, L.head, fl);
    if (P.rig === 'dragon') {
      if(P.elder){
        g.fillStyle='#ff8735';
        for(let i=0;i<6;i++){
          const a=(t*.78+i/6)%1;
          g.fillRect(Math.round(14+13*Math.sin(i*13+t)),Math.round(-51-a*18),2,2);
        }
      }
      g.fillStyle = '#fde047';
      g.fillRect(16, -45, 5, 2);
      g.fillRect(18,-43,3,1);
      g.fillStyle = '#1c1917';
      g.fillRect(19, -45, 1, 3);
      for(let i=0;i<5;i++){
        const a=(t*1.6+i*.2)%1;
        g.fillStyle=i%2?'#ffb329':'#ff5537';
        g.fillRect(31+a*(7+ap.strike*12),-36+ap.strike*a*7-6*a*a+Math.sin(i*13+t*8),2-a,2-a);
      }
    }
    g.restore();
  }

  // boss / current-turn crown floats above the head
  if (o.crown) {
    const top = P.palette ? -72 : key.startsWith('monster_') ?
      ({monster_rat:-45,monster_wolf:-45,monster_spider:-45,monster_slime:-45,monster_mushroom:-50,
        monster_witch:-74,monster_dragon:-68,monster_kobold:-56,monster_goblin:-56}[key] || -68) :
      P.rig === 'humanoid' ? P.head.cy - P.head.ry - (P.hat ? 9 : 4) : -54;
    const cy = Math.round(top - 4 + Math.sin(t * 3) * 1);
    g.fillStyle = '#713f12';
    g.fillRect(-5, cy - 1, 13, 6);
    g.fillStyle = '#facc15';
    g.fillRect(-4, cy + 1, 11, 3);
    for (let i = 0; i < 3; i++) g.fillRect(-4 + i * 5, cy - 2, 2, 3);
    g.fillStyle = '#fef08a';
    g.fillRect(-4, cy + 1, 11, 1);
    g.fillStyle = '#ef4444';
    g.fillRect(1, cy + 2, 2, 1);
  }

  g.restore();
  g.imageSmoothingEnabled = prevSmooth;
  return true;
}
