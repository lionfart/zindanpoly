// ============================================================================
// WALLPAPER GAME: QUESTBAR RPG - BİREBİR PİKSEL SANATI DÜNYA, HARİTA & HAVA MOTORU
// ============================================================================
// 10 Farklı Harita (meadow, highland, cherry, autumn, swamp, desert, tundra, wasteland, graveyard, volcano),
// Gerçek saate göre Güneş / Ay yörüngesi (sunT), Şafak/Alacakaranlık/Gece gökyüzü geçişleri,
// Tam ekran piksel yağmur, kar, sis, yaprak/sakura/kor parçacıkları ve derin yeraltı kesiti.

export const W = 320;
export const H = 180;
export const TILE_W = 1024;
export const GROUND_Y = 120;

const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const hex = (r, g, b) =>
  '#' +
  [r, g, b]
    .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
    .join('');
const mix = (a, b, t) => {
  const A = rgb(a), B = rgb(b);
  return hex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
};
const mul = (a, k) => {
  const A = rgb(a);
  return hex(A[0] * k, A[1] * k, A[2] * k);
};
const rng = (s) => () => {
  s = (s * 16807) % 2147483647;
  return (s - 1) / 2147483646;
};
const hash2d = (ix, iy) => {
  let n = (ix * 374761393 + iy * 668265263) ^ 0x5bf03635;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
};

// 4x4 Bayer Dithering Matrisi (Questbar RPG bulut kenarları ve gölge geçişleri için)
const BAYER4 = [
  [0 / 16,  8 / 16,  2 / 16, 10 / 16],
  [12 / 16, 4 / 16, 14 / 16,  6 / 16],
  [3 / 16, 11 / 16,  1 / 16,  9 / 16],
  [15 / 16, 7 / 16, 13 / 16,  5 / 16],
];
const bayer = (x, y) => BAYER4[((y % 4) + 4) % 4][((x % 4) + 4) % 4];

// Questbar RPG - 10 Harita / Biyom Paleti
const PAL = {
  meadow: {
    sky: ['#587aa3', '#7597bf', '#9dbce0'],
    cloudTop: '#ffffff', cloudMid: '#dce8f5', cloudBot: '#a5bdd6',
    hill1: '#659c44', hill2: '#4e8030',
    leaf1: '#8ee03b', leaf2: '#63b824', leaf3: '#418515', leaf4: '#27520b',
    trunk1: '#7d522b', trunk2: '#543519',
    turf1: '#80db2e', turf2: '#55a81c', turf3: '#346e0b',
    cliff1: '#7c4c38', cliff2: '#663c2b', crack: '#9e6b54',
    deep1: '#4d2e1f', deep2: '#361f14', deep3: '#1c0f09',
    flower: ['#fff36b', '#ffffff', '#ff94b8'],
    particle: ['#8ee03b', '#63b824', '#fff36b'],
  },
  highland: {
    sky: ['#48688f', '#6485ad', '#89a9cf'],
    cloudTop: '#f5f9ff', cloudMid: '#cfdfef', cloudBot: '#96b0cc',
    hill1: '#4e8032', hill2: '#396321',
    leaf1: '#7acc2e', leaf2: '#529e1b', leaf3: '#356e0e', leaf4: '#1e4206',
    trunk1: '#704824', trunk2: '#4a2e15',
    turf1: '#6ec425', turf2: '#489114', turf3: '#295907',
    cliff1: '#6b402e', cliff2: '#573223', crack: '#8c5b46',
    deep1: '#45281a', deep2: '#2e1910', deep3: '#170c07',
    flower: ['#ffd84d', '#ffffff'],
    particle: ['#7acc2e', '#529e1b', '#a3e635'],
  },
  cherry: {
    sky: ['#6878a8', '#8ea0cc', '#f2c6de'],
    cloudTop: '#fff7fb', cloudMid: '#f5d5e6', cloudBot: '#c99bb8',
    hill1: '#639652', hill2: '#48753a',
    leaf1: '#ffb8d8', leaf2: '#f285b8', leaf3: '#c7548a', leaf4: '#7d2850',
    trunk1: '#664032', trunk2: '#45281e',
    turf1: '#78d446', turf2: '#52a329', turf3: '#306914',
    cliff1: '#75493a', cliff2: '#5e382b', crack: '#996654',
    deep1: '#4a2c22', deep2: '#331d16', deep3: '#1a0e0a',
    flower: ['#ffb8d8', '#ffffff', '#ff80b5'],
    particle: ['#ffb8d8', '#ff85ba', '#ffffff'],
  },
  autumn: {
    sky: ['#5c688c', '#8c7d96', '#d9a384'],
    cloudTop: '#fff3e6', cloudMid: '#ebd0bd', cloudBot: '#b8927d',
    hill1: '#8c622b', hill2: '#6b471b',
    leaf1: '#ffb02e', leaf2: '#e66e19', leaf3: '#b33c12', leaf4: '#6e1d09',
    trunk1: '#6e4226', trunk2: '#472916',
    turf1: '#c4922d', turf2: '#966819', turf3: '#5e3d0b',
    cliff1: '#75422e', cliff2: '#5c3120', crack: '#995c44',
    deep1: '#472518', deep2: '#30180f', deep3: '#1a0c07',
    flower: ['#ffcf40', '#ff6b2b', '#fff0b8'],
    particle: ['#ffb02e', '#e66e19', '#d9381e'],
  },
  swamp: {
    sky: ['#566952', '#73876b', '#99ab8e'],
    cloudTop: '#edf2e1', cloudMid: '#cad1bc', cloudBot: '#949e84',
    hill1: '#4c5e33', hill2: '#384722',
    leaf1: '#8ca34b', leaf2: '#657a2e', leaf3: '#44541b', leaf4: '#28330d',
    trunk1: '#594833', trunk2: '#3b2e1f',
    turf1: '#688230', turf2: '#4c631d', turf3: '#30420e',
    cliff1: '#543c2c', cliff2: '#422e21', crack: '#735542',
    deep1: '#38251a', deep2: '#241710', deep3: '#120b07',
    flower: ['#a3ff47', '#58f2b8'],
    particle: ['#a3ff47', '#657a2e'],
  },
  desert: {
    sky: ['#4a78a8', '#7ba4c9', '#ebd29b'],
    cloudTop: '#fffdf5', cloudMid: '#f2e4c9', cloudBot: '#c9b38f',
    hill1: '#c99b49', hill2: '#a87b2d',
    leaf1: '#7ec838', leaf2: '#569c1e', leaf3: '#387010', leaf4: '#204507',
    trunk1: '#9c7144', trunk2: '#704e2a',
    turf1: '#f0c869', turf2: '#d4a442', turf3: '#9e7222',
    cliff1: '#ab6e3e', cliff2: '#8c552b', crack: '#cc8c58',
    deep1: '#6e4020', deep2: '#4d2b14', deep3: '#291509',
    flower: ['#ffe680', '#7ec838'],
    particle: ['#f0c869', '#ffe680'],
  },
  tundra: {
    sky: ['#5c7fa3', '#88abc9', '#c2dbed'],
    cloudTop: '#ffffff', cloudMid: '#dfeef7', cloudBot: '#9cb8d1',
    hill1: '#6e8c9e', hill2: '#547082',
    leaf1: '#e8f7ff', leaf2: '#b3d9f2', leaf3: '#73a5c7', leaf4: '#3e6887',
    trunk1: '#594233', trunk2: '#38281d',
    turf1: '#edf8ff', turf2: '#bce0f5', turf3: '#7ba6c4',
    cliff1: '#54606e', cliff2: '#3f4954', crack: '#7c8c9e',
    deep1: '#2d3640', deep2: '#1e242b', deep3: '#101317',
    flower: ['#79e0ff', '#ffffff'],
    particle: ['#ffffff', '#bce0f5'],
  },
  wasteland: {
    sky: ['#382238', '#59334d', '#7d4963'],
    cloudTop: '#dfd0de', cloudMid: '#b094b3', cloudBot: '#785a7d',
    hill1: '#4a3d3b', hill2: '#362b2a',
    leaf1: '#8c7a6b', leaf2: '#66574b', leaf3: '#453a32', leaf4: '#29221d',
    trunk1: '#453835', trunk2: '#29201e',
    turf1: '#b89e7a', turf2: '#8f7758', turf3: '#594633',
    cliff1: '#5c3842', cliff2: '#472932', crack: '#7a4f5b',
    deep1: '#381f27', deep2: '#241319', deep3: '#12090c',
    flower: ['#d8b4fe', '#fde047'],
    particle: ['#c084fc', '#fde047'],
  },
  graveyard: {
    sky: ['#261830', '#402647', '#633960'],
    cloudTop: '#d6c3d9', cloudMid: '#a388a8', cloudBot: '#6c5273',
    hill1: '#382e38', hill2: '#261e26',
    leaf1: '#78685e', leaf2: '#574a42', leaf3: '#3b312b', leaf4: '#211b18',
    trunk1: '#3d312e', trunk2: '#241c1a',
    turf1: '#7d8560', turf2: '#596142', turf3: '#383d28',
    cliff1: '#4d323d', cliff2: '#38222b', crack: '#6e4754',
    deep1: '#2b1820', deep2: '#1c0f14', deep3: '#0e070a',
    flower: ['#c084fc', '#67e8f9'],
    particle: ['#c084fc', '#67e8f9'],
  },
  volcano: {
    sky: ['#2e1111', '#591c16', '#94351c'],
    cloudTop: '#d9b8b0', cloudMid: '#9e6b60', cloudBot: '#5e342e',
    hill1: '#3d221e', hill2: '#291512',
    leaf1: '#ff6b28', leaf2: '#c93b14', leaf3: '#6e1d0b', leaf4: '#2e0c05',
    trunk1: '#33221f', trunk2: '#1c1210',
    turf1: '#593a34', turf2: '#3d2520', turf3: '#241411',
    cliff1: '#42201b', cliff2: '#2e1410', crack: '#ff5519',
    deep1: '#260f0c', deep2: '#1a0907', deep3: '#0d0403',
    flower: ['#ff7b24', '#ffd038'],
    particle: ['#ff7b24', '#ffd038', '#ff3319'],
  },
};

export function lightFor(world) {
  let c = { dawn: '#ffeedd', day: '#ffffff', dusk: '#ffe0c2', night: '#9cb6e0' }[world.phase] || '#ffffff';
  if (world.cond === 'rain') c = mix(c, '#c8d8f0', 0.16);
  if (world.cond === 'storm') c = mix(c, '#b4c4e0', 0.20);
  return c;
}

function getBiomePalette(world) {
  const base = PAL[world.biome.id] || PAL.meadow;
  const k = { dawn: 0.95, day: 1, dusk: 0.90, night: 0.68 }[world.phase] || 1;
  let sky = base.sky.map((c) => mul(c, k));
  let cTop = mul(base.cloudTop, Math.max(0.78, k));
  let cMid = mul(base.cloudMid, Math.max(0.74, k));
  let cBot = mul(base.cloudBot, Math.max(0.70, k));

  // Gerçek saat Şafak (dawn) veya Alacakaranlık (dusk) ise gökyüzü ve bulut altlarına sıcak kızıl/altın ton kat
  if (world.phase === 'dawn') {
    sky = [mix(sky[0], '#4a3b6e', 0.3), mix(sky[1], '#b86b7d', 0.35), mix(sky[2], '#ffba82', 0.45)];
    cBot = mix(cBot, '#f59e7a', 0.35);
  } else if (world.phase === 'dusk') {
    sky = [mix(sky[0], '#3b2854', 0.35), mix(sky[1], '#9e475c', 0.40), mix(sky[2], '#f28c52', 0.48)];
    cMid = mix(cMid, '#f5b895', 0.25);
    cBot = mix(cBot, '#d96548', 0.40);
  }

  return {
    ...base,
    sky,
    cloudTop: cTop,
    cloudMid: cMid,
    cloudBot: cBot,
  };
}

// ---------------------------------------------------------------------------
// QUESTBAR RPG BAYER-DITHERED PUFFY PIXEL CLOUD DRAWER
// ---------------------------------------------------------------------------
function drawDitheredCloud(ctx, cx, cy, rx, ry, cTop, cMid, cBot, wrapW = 0) {
  const puffs = [
    { dx: 0, dy: -ry * 0.28, r: ry * 0.95 },
    { dx: -rx * 0.38, dy: ry * 0.04, r: ry * 0.80 },
    { dx: rx * 0.40, dy: ry * 0.06, r: ry * 0.78 },
    { dx: -rx * 0.70, dy: ry * 0.22, r: ry * 0.58 },
    { dx: rx * 0.72, dy: ry * 0.24, r: ry * 0.56 },
    { dx: -rx * 0.18, dy: -ry * 0.36, r: ry * 0.75 },
    { dx: rx * 0.20, dy: -ry * 0.30, r: ry * 0.72 },
  ];

  const x0 = Math.floor(cx - rx * 1.35);
  const x1 = Math.ceil(cx + rx * 1.35);
  const y0 = Math.floor(cy - ry * 1.30);
  const y1 = Math.ceil(cy + ry * 0.90);
  const flatBottom = cy + ry * 0.48;

  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      if (py > flatBottom + 3) continue;
      let minD = 999;
      for (const pf of puffs) {
        const dx = px - (cx + pf.dx);
        const dy = (py - (cy + pf.dy)) * (py > cy + pf.dy ? 1.35 : 1.0);
        const d = Math.hypot(dx, dy) / pf.r;
        if (d < minD) minD = d;
      }
      if (minD > 1.15) continue;

      const bm = bayer(px, py);
      if (minD > 0.88 && bm > (1.15 - minD) * 3.6) continue;
      if (py > flatBottom && bm > (flatBottom + 3.2 - py) / 3.2) continue;

      const vNorm = (py - (cy - ry)) / (ry * 1.6);
      let col;
      if (vNorm < 0.42 - bm * 0.16) col = cTop;
      else if (vNorm < 0.76 - bm * 0.16) col = cMid;
      else col = cBot;

      const drawX = wrapW > 0 ? ((px % wrapW) + wrapW) % wrapW : px;
      ctx.fillStyle = col;
      ctx.fillRect(drawX, py, 1, 1);
    }
  }
}

// ---------------------------------------------------------------------------
// ÇÖL KAKTÜSÜ (Desert Biome Özel Piksel Sanatı)
// ---------------------------------------------------------------------------
function drawDesertCactus(ctx, tx, groundY, scale, pal) {
  const h = Math.round(24 * scale);
  const w = Math.max(4, Math.round(5 * scale));
  const y0 = groundY - h;

  const fillOut = (rx, ry, rw, rh, col) => {
    ctx.fillStyle = '#141f0a';
    ctx.fillRect(((rx - 1) % TILE_W + TILE_W) % TILE_W, ry - 1, rw + 2, rh + 2);
    ctx.fillStyle = col;
    ctx.fillRect((rx % TILE_W + TILE_W) % TILE_W, ry, rw, rh);
  };

  // Sol ve sağ kaktüs kolları
  const armY = y0 + Math.round(h * 0.38);
  fillOut(tx - w - 5, armY, 5, 3, pal.leaf2);
  fillOut(tx - w - 5, armY - 7, 3, 8, pal.leaf1);
  fillOut(tx + w, armY + 2, 5, 3, pal.leaf3);
  fillOut(tx + w + 2, armY - 5, 3, 8, pal.leaf2);

  // Ana gövde
  fillOut(tx - (w >> 1), y0, w, h, pal.leaf2);
  ctx.fillStyle = pal.leaf1;
  ctx.fillRect(((tx - (w >> 1)) % TILE_W + TILE_W) % TILE_W, y0 + 1, Math.max(1, w >> 1), h - 2);
  // Kaktüs tepesi çiçeği
  ctx.fillStyle = '#ff6b9c';
  ctx.fillRect((tx % TILE_W + TILE_W) % TILE_W, y0 - 2, 2, 2);
}

// ---------------------------------------------------------------------------
// QUESTBAR RPG SİYAH KONTURLU YUVARLAK MEŞE / SAKURA / AKÇAAĞAÇ / ÇAM AĞACI
// ---------------------------------------------------------------------------
function drawQuestbarTree(ctx, tx, groundY, scale, pal, biomeId, R) {
  if (biomeId === 'desert' && R() < 0.68) {
    drawDesertCactus(ctx, tx, groundY, scale, pal);
    return;
  }

  const isDead = biomeId === 'wasteland' || biomeId === 'graveyard' || biomeId === 'volcano';
  const isSwamp = biomeId === 'swamp';
  const trunkH = Math.round((20 + R() * 8) * scale);
  const trunkW = Math.max(5, Math.round(7 * scale));

  // 1. Gövde ve Kökler (1px siyah dış hat + gövde kovuğu detayı)
  const ty0 = groundY - trunkH;
  for (let y = ty0; y <= groundY + 1; y++) {
    const prog = (y - ty0) / Math.max(1, trunkH);
    const flare = prog > 0.72 ? Math.round((prog - 0.72) * 10 * scale) : 0;
    const hw = (trunkW >> 1) + flare;
    for (let dx = -hw - 1; dx <= hw + 1; dx++) {
      const px = (tx + dx + TILE_W) % TILE_W;
      if (dx === -hw - 1 || dx === hw + 1 || y === groundY + 1) {
        ctx.fillStyle = '#14100a';
      } else if (Math.abs(dx) <= 1 && prog > 0.52 && prog < 0.82) {
        ctx.fillStyle = biomeId === 'volcano' ? '#ff5519' : '#160d06';
      } else {
        ctx.fillStyle = dx < 0 ? pal.trunk1 : pal.trunk2;
      }
      ctx.fillRect(px, y, 1, 1);
    }
  }

  if (isDead) {
    const branches = [[-10, -14], [11, -13], [-16, -8], [15, -7], [-6, -20], [7, -19]];
    ctx.fillStyle = '#1f181b';
    for (const [bx, by] of branches) {
      const steps = 14;
      for (let s = 0; s <= steps; s++) {
        const px = Math.round(tx + (bx * scale * s) / steps);
        const py = Math.round(ty0 + 4 + (by * scale * s) / steps);
        ctx.fillRect((px + TILE_W) % TILE_W, py, 2, 2);
      }
    }
    return;
  }

  // 2. Çok Loblu Yuvarlak Yaprak Tacı (1px koyu dış hat + 4 ton piksel yaprak kümeleri)
  const cy = ty0 - Math.round(10 * scale);
  const rMain = Math.round(17 * scale);
  const lobes = [
    { dx: 0, dy: -rMain * 0.25, r: rMain * 0.92 },
    { dx: -rMain * 0.55, dy: rMain * 0.1, r: rMain * 0.78 },
    { dx: rMain * 0.55, dy: rMain * 0.12, r: rMain * 0.76 },
    { dx: -rMain * 0.32, dy: -rMain * 0.45, r: rMain * 0.72 },
    { dx: rMain * 0.34, dy: -rMain * 0.42, r: rMain * 0.70 },
    { dx: 0, dy: rMain * 0.25, r: rMain * 0.82 },
  ];

  const x0 = Math.floor(tx - rMain * 1.45), x1 = Math.ceil(tx + rMain * 1.45);
  const y0 = Math.floor(cy - rMain * 1.35), y1 = Math.ceil(cy + rMain * 1.15);

  const inside = (px, py) => {
    for (const lb of lobes) {
      const d = Math.hypot(px - (tx + lb.dx), py - (cy + lb.dy));
      if (d <= lb.r) return true;
    }
    return false;
  };

  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const wrapX = ((px % TILE_W) + TILE_W) % TILE_W;
      if (!inside(px, py)) {
        if (inside(px - 1, py) || inside(px + 1, py) || inside(px, py - 1) || inside(px, py + 1)) {
          ctx.fillStyle = '#141f0a';
          ctx.fillRect(wrapX, py, 1, 1);
        }
        continue;
      }

      const v = (py - (cy - rMain)) / (rMain * 2.1) + (px - tx) * 0.008;
      const cluster = ((px >> 1) * 13 + (py >> 1) * 7) & 3;
      const bump = (cluster === 0 ? -0.1 : cluster === 3 ? 0.1 : 0);
      const val = v + bump;

      if (val < 0.30) ctx.fillStyle = pal.leaf1;
      else if (val < 0.58) ctx.fillStyle = pal.leaf2;
      else if (val < 0.82) ctx.fillStyle = pal.leaf3;
      else ctx.fillStyle = pal.leaf4;

      ctx.fillRect(wrapX, py, 1, 1);
    }
  }

  if (isSwamp) {
    ctx.fillStyle = pal.leaf1;
    for (let dx = -rMain; dx <= rMain; dx += 4) {
      if (Math.abs(dx) < 4) continue;
      const mossLen = 4 + ((Math.abs(dx * 7)) % 7);
      const mx = ((tx + dx) % TILE_W + TILE_W) % TILE_W;
      ctx.fillRect(mx, cy + Math.round(rMain * 0.55), 1, mossLen);
    }
  }
}

function drawQuestbarBush(ctx, bx, groundY, r, pal) {
  const lobes = [
    { dx: 0, dy: -r * 0.3, r: r * 0.85 },
    { dx: -r * 0.55, dy: 0, r: r * 0.7 },
    { dx: r * 0.55, dy: 0, r: r * 0.7 },
  ];
  const inside = (px, py) => py <= groundY && lobes.some((l) => Math.hypot(px - (bx + l.dx), py - (groundY - 2 + l.dy)) <= l.r);
  for (let py = Math.floor(groundY - r * 1.4); py <= groundY; py++) {
    for (let px = Math.floor(bx - r * 1.4); px <= Math.ceil(bx + r * 1.4); px++) {
      const wx = ((px % TILE_W) + TILE_W) % TILE_W;
      if (!inside(px, py)) {
        if (py <= groundY && (inside(px - 1, py) || inside(px + 1, py) || inside(px, py - 1))) {
          ctx.fillStyle = '#141f0a';
          ctx.fillRect(wx, py, 1, 1);
        }
        continue;
      }
      const v = (py - (groundY - r)) / r;
      ctx.fillStyle = v < 0.35 ? pal.leaf1 : v < 0.75 ? pal.leaf2 : pal.leaf3;
      ctx.fillRect(wx, py, 1, 1);
    }
  }
}

function renderSkyLayer(world, pal) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const [s0, s1, s2] = pal.sky;
  for (let y = 0; y <= GROUND_Y; y++) {
    const t = y / GROUND_Y;
    g.fillStyle = t < 0.5 ? mix(s0, s1, t * 2) : mix(s1, s2, (t - 0.5) * 2);
    g.fillRect(0, y, W, 1);
  }
  return c;
}

function renderCloudsLayer(world, pal) {
  const c = document.createElement('canvas'); c.width = TILE_W; c.height = H;
  const g = c.getContext('2d');
  const R = rng(712);
  const count = world.cond === 'clear' ? 7 : 10;
  for (let i = 0; i < count; i++) {
    const cx = Math.floor((i + 0.5) * (TILE_W / count) + (R() - 0.5) * 35);
    const cy = 18 + (i % 3) * 13 + Math.floor(R() * 6);
    const rx = 24 + Math.floor(R() * 14);
    const ry = 9 + Math.floor(R() * 5);
    drawDitheredCloud(g, cx, cy, rx, ry, pal.cloudTop, pal.cloudMid, pal.cloudBot, TILE_W);
  }
  return c;
}

function renderFarHills(world, pal) {
  const c = document.createElement('canvas'); c.width = TILE_W; c.height = H;
  const g = c.getContext('2d');
  const bid = world.biome.id;

  for (let x = 0; x < TILE_W; x++) {
    const h1 = bid === 'volcano' || bid === 'tundra'
      ? 22 + Math.abs(Math.sin((x / TILE_W) * Math.PI * 8)) * 18 + Math.cos((x / TILE_W) * Math.PI * 16) * 5
      : 16 + Math.sin((x / TILE_W) * Math.PI * 6) * 8 + Math.cos((x / TILE_W) * Math.PI * 14) * 4;
    const y0 = Math.floor(GROUND_Y - h1);
    g.fillStyle = pal.hill1;
    g.fillRect(x, y0, 1, GROUND_Y - y0);
  }

  // Haritaya özel uzak silüet yapıları (Piramitler, Harabe Kuleler, Volkan Krateri, Torii Tapınağı)
  if (bid === 'wasteland' || bid === 'graveyard') {
    for (let bx = 180; bx < TILE_W; bx += 340) {
      g.fillStyle = '#3b3338';
      g.fillRect(bx, GROUND_Y - 38, 46, 38);
      for (let r = 0; r < 18; r++) {
        g.fillRect(bx - 4 + r, GROUND_Y - 38 - r, 54 - r * 2, 1);
      }
      g.fillStyle = '#171216';
      g.fillRect(bx + 18, GROUND_Y - 22, 10, 22);
      g.fillRect(bx + 7, GROUND_Y - 26, 6, 12);
      g.fillRect(bx + 33, GROUND_Y - 26, 6, 12);
    }
  } else if (bid === 'desert') {
    for (let px = 140; px < TILE_W; px += 320) {
      for (let row = 0; row < 34; row++) {
        const w = (34 - row) * 2;
        g.fillStyle = '#b88635';
        g.fillRect(px - (w >> 1), GROUND_Y - 8 - row, w >> 1, 1);
        g.fillStyle = '#8f6420';
        g.fillRect(px, GROUND_Y - 8 - row, w >> 1, 1);
      }
    }
  } else if (bid === 'cherry') {
    // Uzak Japon Torii Kapısı silüetleri
    for (let tx = 210; tx < TILE_W; tx += 360) {
      g.fillStyle = '#8c283e';
      g.fillRect(tx - 14, GROUND_Y - 30, 3, 24);
      g.fillRect(tx + 11, GROUND_Y - 30, 3, 24);
      g.fillRect(tx - 19, GROUND_Y - 32, 38, 3);
      g.fillRect(tx - 16, GROUND_Y - 25, 32, 2);
    }
  }
  return c;
}

function renderMidTrees(world, pal) {
  const c = document.createElement('canvas'); c.width = TILE_W; c.height = H;
  const g = c.getContext('2d');
  const R = rng(901);
  for (let x = 25; x < TILE_W; x += 58 + Math.floor(R() * 35)) {
    drawQuestbarTree(g, x, GROUND_Y - 3, 0.78 + R() * 0.15, pal, world.biome.id, R);
  }
  return c;
}

function renderNearTrees(world, pal) {
  const c = document.createElement('canvas'); c.width = TILE_W; c.height = H;
  const g = c.getContext('2d');
  const R = rng(1337);
  const bid = world.biome.id;
  const isGrave = bid === 'wasteland' || bid === 'graveyard';

  for (let x = 10; x < TILE_W; x += 36 + Math.floor(R() * 24)) {
    if (isGrave) {
      // Demir mezarlık korkulukları ve mezar taşları
      g.fillStyle = '#1c181c';
      for (let f = 0; f < 20; f += 4) {
        g.fillRect((x + f) % TILE_W, GROUND_Y - 12, 1, 10);
      }
      g.fillRect(x, GROUND_Y - 9, 20, 1);
      g.fillStyle = '#635b61';
      g.fillRect((x + 24) % TILE_W, GROUND_Y - 11, 7, 9);
      g.fillStyle = '#3d363b';
      g.fillRect((x + 26) % TILE_W, GROUND_Y - 9, 3, 5);
    } else if (bid === 'swamp' && R() < 0.45) {
      // Parlayan bataklık mantarları
      g.fillStyle = '#d9c8a9';
      g.fillRect(x, GROUND_Y - 6, 2, 5);
      g.fillStyle = '#58f2b8';
      g.fillRect(x - 2, GROUND_Y - 8, 6, 3);
    } else if (bid === 'tundra' && R() < 0.4) {
      // Buz kristali dikitleri
      g.fillStyle = '#79e0ff';
      g.fillRect(x, GROUND_Y - 10, 3, 9);
      g.fillStyle = '#ffffff';
      g.fillRect(x + 1, GROUND_Y - 12, 1, 11);
    } else {
      drawQuestbarBush(g, x, GROUND_Y - 2, 5 + Math.floor(R() * 4), pal);
    }
  }

  for (let x = 44; x < TILE_W; x += 74 + Math.floor(R() * 42)) {
    drawQuestbarTree(g, x, GROUND_Y - 1, 1.0 + R() * 0.22, pal, bid, R);
  }
  return c;
}

function renderGroundBase(world, pal) {
  const c = document.createElement('canvas'); c.width = TILE_W; c.height = H;
  const g = c.getContext('2d');
  const R = rng(2026);

  // 1. Yürünebilir Çimen / Kum / Kar / Volkan Şeridi (y = GROUND_Y - 7 .. GROUND_Y + 5)
  g.fillStyle = '#182b06';
  g.fillRect(0, GROUND_Y - 8, TILE_W, 1);
  g.fillStyle = pal.turf1;
  g.fillRect(0, GROUND_Y - 7, TILE_W, 4);
  g.fillStyle = pal.turf2;
  g.fillRect(0, GROUND_Y - 3, TILE_W, 6);
  g.fillStyle = pal.turf3;
  g.fillRect(0, GROUND_Y + 3, TILE_W, 3);

  // 2. Üst Toprak / Kaya Uçurum Duvarı (y = GROUND_Y + 6 .. H)
  for (let y = GROUND_Y + 6; y < H; y++) {
    const t = (y - (GROUND_Y + 6)) / (H - (GROUND_Y + 6));
    if (y < GROUND_Y + 46) {
      g.fillStyle = t < 0.45 ? pal.cliff1 : pal.cliff2;
    } else {
      g.fillStyle = pal.deep1;
    }
    g.fillRect(0, y, TILE_W, 1);
  }

  // 3. Kök / Toprak / Magma Çatlak Çizgileri
  for (let x = 8; x < TILE_W; x += 14 + Math.floor(R() * 14)) {
    let cx = x;
    const len = 26 + Math.floor(R() * 20);
    for (let dy = 0; dy < len; dy++) {
      if (dy % 5 === 0) cx += R() < 0.55 ? -1 : 1;
      const wx = ((cx % TILE_W) + TILE_W) % TILE_W;
      g.fillStyle = pal.crack;
      g.fillRect(wx, GROUND_Y + 7 + dy, 1, 1);
      if (dy < len * 0.6) {
        g.fillStyle = mul(pal.cliff2, 0.82);
        g.fillRect((wx + 1) % TILE_W, GROUND_Y + 7 + dy, 1, 1);
      }
    }
  }

  // 4. Uçurumdan Sarkan Tırtıklı Çim / Kar / Kum Dudağı
  for (let x = 0; x < TILE_W; x++) {
    const jag = Math.floor(Math.abs(Math.sin(x * 0.35) * 3.5 + Math.cos(x * 0.8) * 2));
    for (let dy = 0; dy <= jag; dy++) {
      g.fillStyle = dy === jag ? '#182b06' : dy > jag - 2 ? pal.turf3 : pal.turf2;
      g.fillRect(x, GROUND_Y + 5 + dy, 1, 1);
    }
  }

  // 5. Zemin Üzerindeki Küçük Çiçekler / Kristaller / Kor Noktaları
  for (let i = 0; i < 160; i++) {
    const fx = Math.floor(R() * TILE_W);
    const fy = GROUND_Y - 5 + Math.floor(R() * 8);
    g.fillStyle = pal.flower[i % pal.flower.length];
    g.fillRect(fx, fy, i % 3 === 0 ? 2 : 1, 1);
  }

  // 6. Alt Geçiş Sınırı
  for (let x = 0; x < TILE_W; x++) {
    const j2 = Math.floor(Math.sin(x * 0.4) * 2 + Math.cos(x * 1.1) * 2);
    const ty = GROUND_Y + 45 + j2;
    g.fillStyle = pal.deep1;
    g.fillRect(x, ty, 1, H - ty);
  }

  return c;
}

// 1px Siyah Konturlu 3-Ton Gri Yeraltı Taşı / Cevheri Çizici
function drawEmbeddedStone(vctx, cx, cy, rx, ry, s, biomeId = 'meadow') {
  const w = Math.max(4, Math.round(rx * s));
  const h = Math.max(3, Math.round(ry * s));
  const p = Math.max(1, Math.round(s * 0.85));
  const isVolcano = biomeId === 'volcano';
  const isTundra = biomeId === 'tundra';

  for (let dy = -h; dy <= h; dy += p) {
    for (let dx = -w; dx <= w; dx += p) {
      const d = Math.hypot(dx / w, dy / h);
      if (d > 1.08) continue;
      if (d > 0.82) vctx.fillStyle = '#121317';
      else if (dy < -h * 0.2 && dx < w * 0.25) vctx.fillStyle = isVolcano ? '#ff7b24' : isTundra ? '#9ce5ff' : '#7c828c';
      else if (dy < h * 0.3) vctx.fillStyle = isVolcano ? '#5c342e' : isTundra ? '#5c8299' : '#585d66';
      else vctx.fillStyle = '#363940';
      vctx.fillRect(Math.round(cx + dx), Math.round(cy + dy), p, p);
    }
  }
}

// ---------------------------------------------------------------------------
// GERÇEK SAATE GÖRE PİKSEL GÜNEŞ VE AY ÇİZİCİ (sunT: 0..1 Yörünge)
// ---------------------------------------------------------------------------
function drawCelestialBody(vctx, world, vw, groundScreenY, s) {
  const sunT = Math.max(0.05, Math.min(0.95, world.sunT ?? 0.5));
  const cx = Math.round(vw * (0.12 + sunT * 0.76));
  const arc = Math.sin(sunT * Math.PI); // 0 uçlarda, 1 öğlen/gece yarısı zirvede
  const maxSkyH = Math.max(40, groundScreenY - Math.round(52 * s));
  const cy = Math.round(maxSkyH * (0.72 - arc * 0.52));
  const p = Math.max(2, Math.round(s * 1.1));
  const r = 7;

  if (world.phase === 'night') {
    // Piksel Hilal / Dolunay + Krater Detayları
    for (let dy = -r - 2; dy <= r + 2; dy++) {
      for (let dx = -r - 2; dx <= r + 2; dx++) {
        const dist = Math.hypot(dx, dy);
        if (dist > r + 2) continue;
        if (dist > r) {
          if ((dx + dy) & 1) {
            vctx.fillStyle = 'rgba(200, 225, 255, 0.22)';
            vctx.fillRect(cx + dx * p, cy + dy * p, p, p);
          }
          continue;
        }
        const crater = (dx === -2 && dy === -1) || (dx === 2 && dy === 2) || (dx === 1 && dy === -3);
        vctx.fillStyle = crater ? '#b8CBE0' : dx < -2 ? '#ffffff' : '#e2eeff';
        vctx.fillRect(cx + dx * p, cy + dy * p, p, p);
      }
    }
  } else {
    // Piksel Güneş (Şafak/Alacakaranlıkta kızıl-altın, gündüz parlak sarı-beyaz)
    const isLow = world.phase === 'dawn' || world.phase === 'dusk';
    const coreCol = isLow ? '#fff0b8' : '#ffffe0';
    const midCol = isLow ? '#ff9838' : '#ffd84a';
    const rimCol = isLow ? '#e64825' : '#ff9c28';

    for (let dy = -r - 3; dy <= r + 3; dy++) {
      for (let dx = -r - 3; dx <= r + 3; dx++) {
        const dist = Math.hypot(dx, dy);
        if (dist > r + 2.5) continue;
        if (dist > r) {
          if (((dx + dy) & 1) === 0) {
            vctx.fillStyle = rimCol;
            vctx.fillRect(cx + dx * p, cy + dy * p, p, p);
          }
          continue;
        }
        vctx.fillStyle = dist < r * 0.5 ? coreCol : dist < r * 0.82 ? midCol : rimCol;
        vctx.fillRect(cx + dx * p, cy + dy * p, p, p);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// TAM EKRAN GERÇEK HAVA DURUMU PARÇACIKLARI (Yağmur, Kar, Sis, Yaprak/Sakura)
// ---------------------------------------------------------------------------
function drawWeatherOverlay(vctx, world, pal, vw, groundScreenY, time, s) {
  const cond = world.cond;
  const p = Math.max(1, Math.round(s * 0.85));

  if (cond === 'rain' || cond === 'storm') {
    // Tam ekran diyagonal piksel yağmur damlaları + çimen üstünde su sıçrama noktaları
    const count = cond === 'storm' ? 95 : 60;
    vctx.fillStyle = cond === 'storm' ? '#c2dcff' : '#9ec2f5';
    for (let i = 0; i < count; i++) {
      const seedX = hash2d(i, 501) * vw;
      const seedY = hash2d(i, 502) * groundScreenY;
      const speed = (220 + (i % 5) * 30) * s;
      const ry = (seedY + time * speed) % Math.max(20, groundScreenY);
      const rx = ((seedX - time * speed * 0.22) % vw + vw) % vw;
      vctx.fillRect(Math.round(rx), Math.round(ry), p, p * 4);
      // Yere çarpma su halkası
      if (ry > groundScreenY - p * 6) {
        vctx.fillStyle = '#d8ecff';
        vctx.fillRect(Math.round(rx) - p, groundScreenY - p, p * 3, p);
        vctx.fillStyle = cond === 'storm' ? '#c2dcff' : '#9ec2f5';
      }
    }
    // Fırtınada ara sıra uzak gökyüzü şimşek çakması
    if (cond === 'storm' && Math.sin(time * 3.7) > 0.96) {
      vctx.fillStyle = 'rgba(225, 240, 255, 0.22)';
      vctx.fillRect(0, 0, vw, groundScreenY);
    }
  } else if (cond === 'snow' || world.biome.id === 'tundra') {
    // Tam ekran süzülen piksel kar taneleri
    for (let i = 0; i < 65; i++) {
      const seedX = hash2d(i, 601) * vw;
      const seedY = hash2d(i, 602) * groundScreenY;
      const speed = (32 + (i % 4) * 10) * s;
      const ry = (seedY + time * speed) % Math.max(20, groundScreenY);
      const sway = Math.sin(time * 1.8 + i) * 12 * s;
      const rx = ((seedX + sway) % vw + vw) % vw;
      const sz = i % 3 === 0 ? p * 2 : p;
      vctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#d8f0ff';
      vctx.fillRect(Math.round(rx), Math.round(ry), sz, sz);
    }
  } else if (cond === 'fog' || world.biome.id === 'graveyard') {
    // Çimenlik üzerinde hafif süzülen pus/sis kuşakları ve ateşböcekleri
    vctx.fillStyle = 'rgba(210, 195, 225, 0.14)';
    for (let i = 0; i < 8; i++) {
      const mw = Math.round((80 + (i % 3) * 40) * s);
      const mh = Math.round(8 * s);
      const mx = Math.round(((hash2d(i, 701) * vw + time * (10 + i * 2) * s) % (vw + mw)) - mw * 0.5);
      const my = groundScreenY - Math.round((10 + (i % 4) * 7) * s);
      vctx.fillRect(mx, my, mw, mh);
    }
  }

  // Questbar RPG imzası: Rüzgârda uçuşan piksel yapraklar / sakura taç yaprakları / volkan korları
  const pCols = pal.particle || ['#8ee03b', '#63b824'];
  const isEmber = world.biome.id === 'volcano';
  for (let i = 0; i < 22; i++) {
    const sx = hash2d(i, 801) * vw;
    const sy = hash2d(i, 802) * Math.max(20, groundScreenY - 12 * s);
    const rx = ((sx - time * (24 + (i % 4) * 8) * s) % vw + vw) % vw;
    const ry = isEmber
      ? ((sy - time * 28 * s) % Math.max(20, groundScreenY) + groundScreenY) % Math.max(20, groundScreenY)
      : (sy + Math.sin(time * 2.2 + i) * 8 * s + time * 10 * s) % Math.max(20, groundScreenY);
    vctx.fillStyle = pCols[i % pCols.length];
    vctx.fillRect(Math.round(rx), Math.round(ry), p * 2, p);
  }
}

export function buildBackground(world) {
  const pal = getBiomePalette(world);
  return {
    world,
    pal,
    skyTop: pal.sky[0],
    sky: renderSkyLayer(world, pal),
    clouds: renderCloudsLayer(world, pal),
    farMount: renderFarHills(world, pal),
    midRidge: renderMidTrees(world, pal),
    nearFoliage: renderNearTrees(world, pal),
    groundBase: renderGroundBase(world, pal),
  };
}

/**
 * Tüm ekran genişliği (0..vw) ve yüksekliği (0..vh) boyunca gökyüzü, Güneş/Ay, bulutlar,
 * ağaçlar, hava durumu parçacıkları, çimenlik uçurum ve derin yeraltı toprağını tek parça çizer.
 */
export function drawWallpaperExtensions(vctx, bg, L, scrollX = 0, time = 0, light = '#ffffff') {
  if (!bg) return;
  const vw = vctx.canvas.width, vh = vctx.canvas.height;
  const s = L.s, oy = L.oy;
  const pal = bg.pal;
  const night = bg.world.phase === 'night';
  const stripH = Math.round(H * s);
  const groundScreenY = oy + Math.round(GROUND_Y * s);

  // 1. TÜM GÖKYÜZÜ GRADYANI
  const zenith = mul(bg.skyTop, night ? 0.72 : 0.84);
  const skyBands = 32;
  for (let i = 0; i < skyBands; i++) {
    const t = i / (skyBands - 1);
    const col = t < 0.45
      ? mix(zenith, pal.sky[0], t / 0.45)
      : t < 0.75
        ? mix(pal.sky[0], pal.sky[1], (t - 0.45) / 0.30)
        : mix(pal.sky[1], pal.sky[2], (t - 0.75) / 0.25);
    vctx.fillStyle = col;
    const y0 = Math.floor((i * groundScreenY) / skyBands);
    const y1 = Math.ceil(((i + 1) * groundScreenY) / skyBands) + 1;
    vctx.fillRect(0, y0, vw, y1 - y0);
  }

  // Gece yıldızları
  if (night) {
    const sp = Math.max(1, Math.round(s * 0.75));
    for (let i = 0; i < 85; i++) {
      const sx = Math.floor(hash2d(i, 401) * vw);
      const sy = Math.floor(hash2d(i, 402) * Math.max(10, groundScreenY - 35 * s));
      const twinkle = Math.sin(time * 3 + i * 1.7) > 0.3 ? 1 : 0;
      vctx.fillStyle = i % 5 === 0 ? '#fff5c0' : '#d8e8ff';
      vctx.fillRect(sx, sy, sp + twinkle, sp + twinkle);
    }
  }

  // Gerçek saate göre Güneş veya Ay (bulutların arkasında, gökyüzü yayında)
  drawCelestialBody(vctx, bg.world, vw, groundScreenY, s);

  // 2. ÜST GÖKYÜZÜ BULUTLARI (Dikey modda oy > 60 ise üst gökyüzü katmanları)
  const tw = Math.round(TILE_W * s);
  const cloudScroll = scrollX * 0.04 + time * 3.5;
  if (oy > Math.round(45 * s)) {
    let cx = Math.round(L.ox - ((cloudScroll * 0.7) % TILE_W) * s);
    while (cx > 0) cx -= tw;
    while (cx < vw) {
      vctx.drawImage(bg.clouds, 0, 0, TILE_W, 75, cx, Math.round(oy * 0.08), tw, Math.round(75 * s));
      if (oy > Math.round(120 * s)) {
        vctx.drawImage(bg.clouds, 0, 0, TILE_W, 75, Math.round(cx - tw * 0.45), Math.round(oy * 0.48), tw, Math.round(75 * s));
      }
      cx += tw;
    }
  }

  // 3. ANA DÜNYA KATMANLARI (Bulutlar, Tepeler, Orta Ağaçlar, Ön Ağaçlar, Çimenlik & Uçurum)
  const layers = [
    [bg.clouds, cloudScroll],
    [bg.farMount, scrollX * 0.14],
    [bg.midRidge, scrollX * 0.38],
    [bg.nearFoliage, scrollX * 0.72],
    [bg.groundBase, scrollX * 1.0],
  ];

  for (const [layer, off] of layers) {
    const wrapped = ((off % TILE_W) + TILE_W) % TILE_W;
    let lx = Math.round(L.ox - wrapped * s);
    while (lx > 0) lx -= tw;
    while (lx < vw) {
      vctx.drawImage(layer, 0, 0, TILE_W, H, lx, oy, tw, stripH);
      lx += tw;
    }
  }

  // Tam ekran gerçek hava durumu ve rüzgar parçacıkları
  drawWeatherOverlay(vctx, bg.world, pal, vw, groundScreenY, time, s);

  // Orta şeritteki gömülü taşlar
  {
    const chunkPx = 48 * s;
    const startCh = Math.floor((scrollX * s - L.ox) / chunkPx) - 1;
    const endCh = Math.floor((scrollX * s - L.ox + vw) / chunkPx) + 1;
    for (let ch = startCh; ch <= endCh; ch++) {
      const sx = Math.round(L.ox + ch * chunkPx - scrollX * s);
      if (hash2d(ch, 77) > 0.45) {
        const rx = sx + Math.floor(hash2d(ch, 88) * 36 * s);
        const ry = oy + Math.round((GROUND_Y + 46 + Math.floor(hash2d(ch, 99) * 10)) * s);
        drawEmbeddedStone(vctx, rx, ry, 4, 3, s, bg.world.biome.id);
      }
    }
  }

  // 4. ALT DERİN YERALTI TOPRAK & TAŞ KESİTİ (botStart..vh)
  const botStart = oy + stripH;
  if (botStart < vh) {
    const remH = vh - botStart;
    const bands = 18;
    for (let i = 0; i < bands; i++) {
      const t = i / (bands - 1);
      vctx.fillStyle = t < 0.5 ? mix(pal.deep1, pal.deep2, t * 2) : mix(pal.deep2, pal.deep3, (t - 0.5) * 2);
      const y0 = botStart + Math.floor((i * remH) / bands);
      const y1 = botStart + Math.ceil(((i + 1) * remH) / bands) + 1;
      vctx.fillRect(0, y0, vw, y1 - y0);
    }

    const chunkPx = 42 * s;
    const startCh = Math.floor((scrollX * s - L.ox) / chunkPx) - 1;
    const endCh = Math.floor((scrollX * s - L.ox + vw) / chunkPx) + 1;
    const sp = Math.max(1, Math.round(s));

    for (let ch = startCh; ch <= endCh; ch++) {
      const screenX = Math.round(L.ox + ch * chunkPx - scrollX * s);
      for (let k = 0; k < 8; k++) {
        const r1 = hash2d(ch, 10 + k);
        const r2 = hash2d(ch, 30 + k);
        const px = screenX + Math.floor(r1 * chunkPx);
        const py = botStart + Math.floor(r2 * Math.max(10, remH - 8));
        vctx.fillStyle = k % 2 === 0 ? '#1a0e08' : pal.crack;
        vctx.fillRect(px, py, sp * 2, sp);
      }
      for (let st = 0; st < 2; st++) {
        const rs = hash2d(ch, 99 + st * 31);
        if (rs > 0.22) {
          const rx = screenX + Math.floor(hash2d(ch, 101 + st * 17) * chunkPx * 0.85);
          const ry = botStart + Math.floor(hash2d(ch, 202 + st * 23) * Math.max(20, remH - 28 * s)) + Math.round(8 * s);
          const rad = 2.8 + (rs - 0.22) * 6.8;
          drawEmbeddedStone(vctx, rx, ry, rad * 1.25, rad * 0.92, s, bg.world.biome.id);
        }
      }
    }
  }

  // Işık/Gece Atmosfer Çarpanı
  if (light && light !== '#ffffff') {
    vctx.save();
    vctx.globalCompositeOperation = 'multiply';
    vctx.fillStyle = light;
    vctx.fillRect(0, 0, vw, vh);
    vctx.restore();
  }
}

export function drawBackground(g) {
  g.clearRect(0, 0, g.canvas.width, g.canvas.height);
}
