// ============================================================================
// QUESTBAR RPG - BİREBİR 16-BIT PİKSEL MATRİS KARAKTER & ANİMASYON MOTORU
// ============================================================================
// Referans (media_1794077290047_8c6ccc18.png - Wallpaper Game: Questbar RPG):
// Dikdörtgen/kutu çizimler yerine her karakterin baş/miğfer/şapka, zırh/cübbe,
// kalkan ve silah parçaları gerçek 1x1 piksel matrisi (pixel-stepped organic
// silhouettes + otomatik 1px #0d0f14 siyah piksel kontur) ile çizilir ve
// eklemli bacak/kol/silah animasyonlarıyla hareket ettirilir.

import { drawChibi, hasChibi } from './chibi.js';

const OUTLINE = '#0d0f14';

function px(g, x, y, w = 1, h = 1, c) {
  if (c) g.fillStyle = c;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/**
 * Piksel sanat matrisini (string dizisi) (x0, y0) noktasından itibaren çizer.
 * autoOutline=true ise dolu piksellerin 4-komşuluğundaki boş piksellere
 * otomatik olarak 1px siyah (#0d0f14) Questbar RPG dış konturu ekler!
 */
function drawMatrix(g, rows, pal, x0, y0, autoOutline = true) {
  const h = rows.length;
  const w = rows[0] ? rows[0].length : 0;
  const rx = Math.round(x0);
  const ry = Math.round(y0);

  const isSolid = (r, c) => {
    if (r < 0 || r >= h || c < 0 || c >= w) return false;
    const ch = rows[r][c];
    return ch && ch !== '.' && ch !== ' ';
  };

  if (autoOutline) {
    g.fillStyle = OUTLINE;
    for (let r = -1; r <= h; r++) {
      for (let c = -1; c <= w; c++) {
        if (isSolid(r, c)) continue;
        if (isSolid(r - 1, c) || isSolid(r + 1, c) || isSolid(r, c - 1) || isSolid(r, c + 1)) {
          g.fillRect(rx + c, ry + r, 1, 1);
        }
      }
    }
  }

  for (let r = 0; r < h; r++) {
    const row = rows[r];
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch === '.' || ch === ' ') continue;
      g.fillStyle = ch === 'k' ? OUTLINE : (pal[ch] || '#ffffff');
      g.fillRect(rx + c, ry + r, 1, 1);
    }
  }
}

function drawShadow(g, rx, ry = 2.2) {
  g.fillStyle = 'rgba(8, 12, 6, 0.42)';
  for (let dy = -Math.ceil(ry); dy <= Math.ceil(ry); dy++) {
    const hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry + 0.5))));
    if (hw > 0) g.fillRect(-hw, dy - 1, hw * 2, 1);
  }
}

// Eklemli 2-parça (uyluk -> diz -> bilek -> çizme) piksel bacak çizici
function calcLegPose(ph, walk) {
  if (!walk) return { hipX: 0, kneeX: 0, kneeY: 3, footX: 0, footY: 6 };
  const s = Math.sin(ph);
  const c = Math.cos(ph);
  // s = sin(ph): -1 (arkada) -> +1 (önde).
  // Bacak arkadan (-1) öne (+1) savrulurken c = cos(ph) > 0'dır:
  // Ayak yerden kalkar (lift > 0), diz öne kırılır ve ileriye (+x) doğru adım atar.
  // Bacak önden (+1) arkaya (-1) giderken c = cos(ph) < 0'dır:
  // Ayak yere basılı kalır (lift = 0) ve zemini geriye iterek karakteri ileri taşır.
  const lift = Math.max(0, c) * 2.6;
  const stride = s * 3.2;
  return {
    hipX: stride * 0.25,
    kneeX: stride * 0.65 + (c > 0 ? c * 1.4 : 0.2),
    kneeY: 3 - lift * 0.65,
    footX: stride,
    footY: 6 - lift,
  };
}

function drawPixelLeg(g, hipX, hipY, pose, pantCol, bootCol, bootHi) {
  const kx = Math.round(hipX + pose.kneeX);
  const ky = Math.round(hipY + pose.kneeY);
  const fx = Math.round(hipX + pose.footX);
  const fy = Math.round(hipY + pose.footY);

  // Siyah dış hatlar
  g.fillStyle = OUTLINE;
  g.fillRect(Math.round(hipX) - 2, Math.round(hipY) - 1, 4, 4);
  g.fillRect(kx - 2, ky - 1, 4, 4);
  g.fillRect(fx - 2, fy - 2, 6, 4);

  // Uyluk & Diz
  g.fillStyle = pantCol;
  g.fillRect(Math.round(hipX) - 1, Math.round(hipY), 2, 3);
  g.fillRect(kx - 1, ky, 2, 2);

  // Çizme (Topuk arkada fx-1, burun önde fx+2)
  g.fillStyle = bootCol;
  g.fillRect(fx - 1, fy - 1, 4, 2);
  if (bootHi) {
    g.fillStyle = bootHi;
    g.fillRect(fx + 1, fy - 1, 2, 1);
  }
}

function attackPhase(atk, skill) {
  const a = Math.max(atk || 0, skill || 0);
  if (a <= 0) return { active: false, windup: 0, strike: 0, swing: 0 };
  if (a < 0.25) {
    const w = a / 0.25;
    return { active: true, windup: w, strike: 0, swing: -w * 0.6 };
  }
  if (a < 0.65) {
    const s = (a - 0.25) / 0.40;
    return { active: true, windup: 0, strike: 1 - s * 0.3, swing: 1 - s * 0.2 };
  }
  const r = (a - 0.65) / 0.35;
  return { active: true, windup: 0, strike: 0, swing: (1 - r) * 0.8 };
}

// ============================================================================
// 1. ŞÖVALYE (KNIGHT) - media_1794077290047_8c6ccc18.png Birebir Piksel Sanatı
// Yuvarlak çelik miğfer, geriye kıvrılan kızıl sorguç, omuz zırhı, kalkan ve kılıç
// ============================================================================
const KNIGHT_HEAD = [
  "..rrrr.......",
  ".rRRRRr......",
  "rRRrrrWWWW...",
  "rRr..WAAAAB..",
  ".r..WAAAAABB.",
  "....WAAABBBBB",
  "....WABBBkkkk",
  "....WABBkSSkk",
  "....WABBkkkkB",
  ".....BBBBBBBB",
  "......BBBBBB.",
];
const KNIGHT_TORSO = [
  "..AAABBBBBAAA..",
  ".WAAABBBBBAAAB.",
  ".WABBBBBBBBBBC.",
  "..CCCCCCCCCCCC.",
  "..CBBBBBBBBBBC.",
  "..CBBGGGGGBBBC.",
  "..kkkkkkkkkkkk.",
  "..DDkBBBBBBkDD.",
  "..DDkCCCCCCkDD.",
];
const KNIGHT_SHIELD = [
  ".AAAAAA.",
  "ABBBBBBA",
  "ABkGGkBA",
  "ABGGGGBA",
  "ABkGGkBA",
  ".ABBBBA.",
  "..ACCA..",
  "...CC...",
];

function drawKnight(g, o) {
  const ph = o.t * 8.5;
  const bob = o.walk ? Math.abs(Math.sin(ph)) * 1.3 : Math.sin(o.t * 2.5) * 0.4;
  const ap = attackPhase(o.atk, o.skill);
  const lunge = ap.strike * 3.5 - ap.windup * 1.5;

  drawShadow(g, 8.5);
  g.save();
  g.translate(Math.round(lunge), Math.round(-bob));

  const legL = calcLegPose(ph + Math.PI, o.walk);
  const legR = calcLegPose(ph, o.walk);

  // 1. Dalgalanan Kızıl Pelerin
  const capeWave = Math.round(Math.sin(ph - 0.8) * (o.walk ? 1.5 : 0.5));
  drawMatrix(g, [
    "..rrrr..",
    ".rRRRRr.",
    ".rRRRRr.",
    "rRRRRRRr",
    "rRRRRRRr",
    "rRRrrrRr",
    ".rr..rr.",
  ], { r: '#991b1b', R: '#dc2626' }, -9 + capeWave * 0.5, -18);

  // 2. Arka Bacak
  drawPixelLeg(g, -2, -7, legL, '#475569', '#64748b', '#cbd5e1');

  // 3. Gövde & Omuz Zırhı
  drawMatrix(g, KNIGHT_TORSO, {
    W: '#ffffff', A: '#cbd5e1', B: '#94a3b8', C: '#475569', D: '#334155', G: '#eab308',
  }, -7, -17);

  // 4. Ön Bacak
  drawPixelLeg(g, 1, -7, legR, '#64748b', '#94a3b8', '#e2e8f0');

  // 5. Miğfer & Kızıl Sorguç
  drawMatrix(g, KNIGHT_HEAD, {
    r: '#b91c1c', R: '#ef4444', W: '#f8fafc', A: '#cbd5e1', B: '#64748b', S: '#38bdf8',
  }, -7, -27);

  // 6. Kılıç Kolu & Çelik Kılıç (Saldırıda savrulur, yürürken 45° açıyla taşınır)
  const armSwing = o.walk ? Math.sin(ph + Math.PI) * 1.5 : 0;
  g.save();
  g.translate(3 + Math.round(armSwing * 0.5 + ap.strike * 3), -13);
  const swordRot = ap.active ? (-0.7 * ap.windup + 1.15 * ap.strike + 0.4 * ap.swing) : (o.walk ? Math.sin(ph) * 0.12 : 0);
  g.rotate(swordRot);
  // Eldiven & Kabza & Çapraz Kılıç Matrisi
  drawMatrix(g, [
    ".........WW",
    "........WWA",
    ".......WWAB",
    "......WWAB.",
    ".....WWAB..",
    "....WWAB...",
    ".GG.WAB....",
    "..GGGG.....",
    ".DDBGD.....",
    ".DD..G.....",
  ], { W: '#ffffff', A: '#cbd5e1', B: '#64748b', G: '#facc15', D: '#475569' }, -2, -8);
  g.restore();

  // 7. Sol Kalkan Kolu (media_1794077290047_8c6ccc18.png'deki şövalye kalkanı)
  const shieldX = -4 + Math.round((o.walk ? Math.sin(ph) * 1.2 : 0) + ap.strike * 1.5);
  drawMatrix(g, KNIGHT_SHIELD, {
    A: '#cbd5e1', B: '#334155', C: '#1e293b', G: '#facc15',
  }, shieldX, -16);

  g.restore();
}

// ============================================================================
// 2. BÜYÜCÜ (MAGE) - media_1794077290047_8c6ccc18.png Birebir Piksel Sanatı
// Kıvrık uçlu geniş mavi büyücü şapkası (sarı kuşaklı), kahverengi gezgin cübbesi ve asa
// ============================================================================
const MAGE_HAT_AND_HEAD = [
  "..bbbb........",
  ".bBBBBb.......",
  "bBBAAABb......",
  ".bbBAAABb.....",
  "...bAAAABb....",
  "...bGGGGGGb...",
  ".bbBBBBBBBBbb.",
  "bAAAAAAAAAAAAB",
  ".kkkkSSSSkkkk.",
  "..hSSkSSkSS...",
  "..hhSSSSSS....",
  "...hWWWWWW....",
  "....WWWWWW....",
];
const MAGE_ROBE = [
  "..ccCCCCCCcc..",
  ".cCCBBBBBBCCc.",
  ".cCBBBBBBBBBC.",
  "..cBBGGGGGBBc.",
  "..cBBBBBBBBBc.",
  ".cCBBBBBBBBBCc",
  ".cCCCCCCCCCCCc",
  ".kkkkkkkkkkkkk",
];

function drawMage(g, o) {
  const ph = o.t * 7.8;
  const bob = o.walk ? Math.abs(Math.sin(ph)) * 1.2 : Math.sin(o.t * 2.4) * 0.4;
  const ap = attackPhase(o.atk, o.skill);
  const castLift = (o.skill > 0 ? 2.5 : 0) + ap.strike * 2;

  drawShadow(g, 7.5);
  g.save();
  g.translate(Math.round(ap.strike * 1.5), Math.round(-bob));

  const legL = calcLegPose(ph + Math.PI, o.walk);
  const legR = calcLegPose(ph, o.walk);

  // 1. Cübbe altından yürüyen kahverengi çizmeler
  drawPixelLeg(g, -2, -6, legL, '#451a03', '#5c2d16', '#92400e');
  drawPixelLeg(g, 1, -6, legR, '#451a03', '#78350f', '#b45309');

  // 2. Kahverengi Gezgin Büyücü Cübbesi (media_1794077290047_8c6ccc18.png)
  drawMatrix(g, MAGE_ROBE, {
    B: '#92400e', C: '#78350f', c: '#451a03', G: '#eab308',
  }, -7, -15);

  // 3. Mavi Büyücü Şapkası & Yüz & Sakal (media_1794077290047_8c6ccc18.png)
  drawMatrix(g, MAGE_HAT_AND_HEAD, {
    A: '#3b82f6', B: '#1d4ed8', b: '#1e3a8a', G: '#facc15',
    S: '#f5cba7', h: '#78350f', W: '#e2e8f0',
  }, -7, -27);

  // 4. Ön Kol & Kristal Küreli Ahşap Asa (Hafif eğimli, büyü atarken parlar)
  const staffX = 4 + Math.round((o.walk ? Math.sin(ph) * 1.0 : 0) + ap.strike * 2);
  const staffY = -17 - Math.round(castLift);
  drawMatrix(g, [
    "..CCC..",
    ".CWWWC.",
    ".CWQWC.",
    "..GGG..",
    "...D...",
    "..SS...",
    "...D...",
    "...D...",
    "...D...",
    "...D...",
    "...D...",
    "...D...",
    "...D...",
  ], {
    C: '#0284c7', Q: '#38bdf8', W: '#e0f2fe', G: '#facc15', D: '#78350f', S: '#f5cba7',
  }, staffX, staffY);

  if (ap.active || o.skill > 0) {
    px(g, staffX + 2, staffY - 2, 3, 3, '#7dd3fc');
    px(g, staffX + 3, staffY - 1, 1, 1, '#ffffff');
  }

  g.restore();
}

// ============================================================================
// 3. OKÇU / KORUCU (ARCHER) - Piksel Kukuleta, Deri Zırh, Sadak ve Yay Çekme
// ============================================================================
const ARCHER_HEAD = [
  ".rr.........",
  "rRRr..gggg..",
  ".rr..gAAAAg.",
  "....gAAAAABg",
  "...gAAABBBBg",
  "...gABBBSSSS",
  "...gABBSSkSS",
  "...gABBSSSSS",
  "....gBBBBBBB",
];
const ARCHER_TORSO = [
  "..ggggBBBBgggg..",
  ".gAAABBBBBBBAAg.",
  "..gBBBBBBBBBBg..",
  "..DDDDGGGGDDDD..",
  "..DDDDDDDDDDDD..",
  "..BBBBBBBBBBBB..",
];

function drawArcher(g, o) {
  const ph = o.t * 9.0;
  const bob = o.walk ? Math.abs(Math.sin(ph)) * 1.3 : Math.sin(o.t * 2.8) * 0.4;
  const ap = attackPhase(o.atk, o.skill);
  const drawPull = ap.active ? Math.min(1, ap.windup + ap.strike) * 3.5 : 0;

  drawShadow(g, 7.5);
  g.save();
  g.translate(0, Math.round(-bob));

  const legL = calcLegPose(ph + Math.PI, o.walk);
  const legR = calcLegPose(ph, o.walk);

  // 1. Sırt Sadağı ve Ok Tüyleri
  drawMatrix(g, [
    "rR.rR",
    "WW.WW",
    ".DDD.",
    ".DDD.",
    "..DD.",
  ], { r: '#dc2626', R: '#f87171', W: '#f8fafc', D: '#78350f' }, -8, -21);

  // 2. Bacaklar
  drawPixelLeg(g, -2, -7, legL, '#3f2e21', '#5c4028', '#8c6239');
  drawPixelLeg(g, 1, -7, legR, '#4a3728', '#78350f', '#a16207');

  // 3. Gövde (Yeşil Korucu Pelerini & Deri Zırh)
  drawMatrix(g, ARCHER_TORSO, {
    A: '#22c55e', g: '#15803d', B: '#854d0e', D: '#451a03', G: '#facc15',
  }, -8, -14);

  // 4. Kukuleta & Yüz
  drawMatrix(g, ARCHER_HEAD, {
    r: '#b91c1c', R: '#ef4444', A: '#22c55e', B: '#15803d', g: '#14532d', S: '#f5cba7',
  }, -7, -23);

  // 5. Yay ve Kiriş Çeken Kol
  const bowX = 5;
  drawMatrix(g, [
    ".DD...",
    "..DD..",
    "...DD.",
    "...GG.",
    "...DD.",
    "...GG.",
    "...DD.",
    "..DD..",
    ".DD...",
  ], { D: '#92400e', G: '#facc15' }, bowX, -18);

  // Yay Kirişi ve Ok
  const pullX = Math.round(bowX + 1 - drawPull);
  g.fillStyle = '#e2e8f0';
  px(g, bowX + 1, -17, 1, 2);
  px(g, pullX, -15, 1, 3);
  px(g, bowX + 1, -12, 1, 2);
  // Gerilen el
  drawMatrix(g, ["SS"], { S: '#f5cba7' }, pullX - 1, -14);
  if (ap.active && ap.windup + ap.strike > 0.15) {
    px(g, pullX, -14, 7, 1, '#fde047');
    px(g, pullX + 7, -15, 2, 3, '#ffffff');
  }

  g.restore();
}

// ============================================================================
// 4. TAPINAKÇI / BAŞ RAHİP (CLERIC) - Altın Kanatlı Taç, Kutsal Tabard & Savaş Çekici
// ============================================================================
const CLERIC_HEAD = [
  ".GG..GGGG..GG.",
  "GWWGGGGGGGGWWG",
  ".GAAABBBBAAAG.",
  "..ABBBSSSSBBA.",
  "..ABBSSkSSkBA.",
  "..ABBSSSSSSBA.",
  "...BBBBBBBBBB.",
];
const CLERIC_TORSO = [
  ".GGGGWWWWWWGGGG.",
  "GWWGWWWWWWWWGWWG",
  ".GG..WWrrWW..GG.",
  ".....rrrrrr.....",
  ".....WWrrWW.....",
  "....GGGGGGGG....",
  "...WWWWWWWWWW...",
  "...CCCCCCCCCC...",
];

function drawCleric(g, o) {
  const ph = o.t * 8.0;
  const bob = o.walk ? Math.abs(Math.sin(ph)) * 1.2 : Math.sin(o.t * 2.5) * 0.4;
  const ap = attackPhase(o.atk, o.skill);

  drawShadow(g, 8.0);
  g.save();
  g.translate(Math.round(ap.strike * 2), Math.round(-bob));

  const legL = calcLegPose(ph + Math.PI, o.walk);
  const legR = calcLegPose(ph, o.walk);

  // 1. Altın Çizmeli Bacaklar
  drawPixelLeg(g, -2, -7, legL, '#64748b', '#ca8a04', '#fde047');
  drawPixelLeg(g, 1, -7, legR, '#94a3b8', '#eab308', '#fef08a');

  // 2. Kutsal Zırh & Tabard
  drawMatrix(g, CLERIC_TORSO, {
    G: '#facc15', W: '#f8fafc', C: '#cbd5e1', r: '#dc2626',
  }, -8, -15);

  // 3. Kanatlı Tapınakçı Miğferi/Tacı & Yüz
  drawMatrix(g, CLERIC_HEAD, {
    G: '#facc15', W: '#ffffff', A: '#e2e8f0', B: '#94a3b8', S: '#f5cba7',
  }, -7, -22);

  // 4. Kutsal Savaş Çekici
  const hX = 5 + Math.round(ap.strike * 2);
  const hY = -19 + Math.round(ap.strike * 3 - ap.windup * 2);
  drawMatrix(g, [
    ".GGGGGG.",
    "GWWAAWWG",
    "GBBBBBBG",
    ".GGGGGG.",
    "...DD...",
    "...SS...",
    "...DD...",
    "...DD...",
    "...DD...",
    "...GG...",
  ], { G: '#facc15', W: '#ffffff', A: '#bae6fd', B: '#94a3b8', D: '#78350f', S: '#f5cba7' }, hX - 2, hY);

  g.restore();
}

// ============================================================================
// 5. YEŞİL BALÇIK (SLIME) - media_1794077290047_8c6ccc18.png Birebir Piksel Sanatı
// ============================================================================
const SLIME_BODY = [
  "....AAAA....",
  "..AAWWWWAA..",
  ".AAWBBBBBBAA.",
  "AABBBBBBBBBBA",
  "ABBkWBBBbkWBA",
  "ABBkBBBBbkBBA",
  "ABBBBBBBBBCCA",
  ".ACCCCCCCCCA.",
];

function drawSlime(g, o) {
  const ph = o.t * 6.5;
  const hop = o.walk ? Math.max(0, Math.sin(ph)) * 3.5 : 0;
  const ap = attackPhase(o.atk, o.skill);
  const lunge = ap.strike * 4;

  drawShadow(g, 7.5);
  g.save();
  g.translate(Math.round(lunge), Math.round(-hop));
  drawMatrix(g, SLIME_BODY, {
    W: '#e2f9b8', A: '#84cc16', B: '#4d7c0f', C: '#365314', b: '#1a2e05',
  }, -6, -8);
  g.restore();
}

// ============================================================================
// 6. GOBLİN MIZRAKÇI (GOBLIN) - media_1794077290047_8c6ccc18.png Birebir Piksel Sanatı
// Yatay sivri kulaklar, zeytin-yeşili ten, kambur duruş, deri tunik ve mızrak
// ============================================================================
const GOBLIN_HEAD = [
  "....ggggg....",
  "gg.gAAAAAg.gg",
  "gAAgAAAAAgAAg",
  ".gAAkRAAkRAg.",
  "..gAAAAAAAgg.",
  "...gBBBBBg...",
];
const GOBLIN_TORSO = [
  "..ccDDDDcc..",
  ".cDDDDDDDDc.",
  "..DDDDDDDD..",
  "..GGGGGGGG..",
  "..cccccccc..",
];

function drawGoblin(g, o) {
  const ph = o.t * 9.5;
  const bob = o.walk ? Math.abs(Math.sin(ph)) * 1.2 : 0;
  const ap = attackPhase(o.atk, o.skill);
  const thrust = ap.strike * 5 - ap.windup * 2;

  drawShadow(g, 7.0);
  g.save();
  g.translate(Math.round(thrust * 0.4), Math.round(-bob));

  const legL = calcLegPose(ph + Math.PI, o.walk);
  const legR = calcLegPose(ph, o.walk);
  drawPixelLeg(g, -2, -6, legL, '#6e8542', '#4a3322', '#6b4c35');
  drawPixelLeg(g, 1, -6, legR, '#8fa85c', '#543824', '#785238');

  drawMatrix(g, GOBLIN_TORSO, {
    D: '#785238', c: '#4a3322', G: '#a16207',
  }, -6, -12);

  drawMatrix(g, GOBLIN_HEAD, {
    A: '#8fa85c', B: '#6e8542', g: '#4d5e2c', R: '#ef4444',
  }, -6, -18);

  // Mızrak
  const spX = Math.round(thrust);
  drawMatrix(g, [
    "...........WW.",
    "DDDDDDDDDDWAAW",
    "...........WW.",
  ], { D: '#78350f', W: '#f8fafc', A: '#94a3b8' }, -4 + spX, -11);

  g.restore();
}

// ============================================================================
// 7. GOBLİN OKÇUSU (GOBLIN ARCHER) - Kırmızı Bandana ve Kısa Yay
// ============================================================================
function drawGoblinArcher(g, o) {
  const ph = o.t * 9.0;
  const bob = o.walk ? Math.abs(Math.sin(ph)) * 1.2 : 0;
  const ap = attackPhase(o.atk, o.skill);

  drawShadow(g, 7.0);
  g.save();
  g.translate(0, Math.round(-bob));

  const legL = calcLegPose(ph + Math.PI, o.walk);
  const legR = calcLegPose(ph, o.walk);
  drawPixelLeg(g, -2, -6, legL, '#6e8542', '#4a3322', '#6b4c35');
  drawPixelLeg(g, 1, -6, legR, '#8fa85c', '#543824', '#785238');

  drawMatrix(g, GOBLIN_TORSO, {
    D: '#5c4028', c: '#3b2516', G: '#dc2626',
  }, -6, -12);

  drawMatrix(g, [
    "...rrrrrrr...",
    "gg.RRRRRRR.gg",
    "gAAgAAAAAgAAg",
    ".gAAkRAAkRAg.",
    "..gAAAAAAAgg.",
  ], { r: '#991b1b', R: '#ef4444', A: '#8fa85c', g: '#4d5e2c' }, -6, -17);

  // Kısa Yay
  drawMatrix(g, [
    ".DD..",
    "..DD.",
    "..GG.",
    "..DD.",
    ".DD..",
  ], { D: '#78350f', G: '#84cc16' }, 4, -14);

  g.restore();
}

// ============================================================================
// 8. KURT SÜVARİSİ / WARG (WOLF) - media_1794077290047_8c6ccc18.png Birebir
// Koyu zümrüt/orman yeşili zırhlı Warg kurdu, kahverengi eyer ve Goblin binici
// ============================================================================
const WARG_BODY = [
  "............AA......",
  "...........AAAA.....",
  "..BBDDDDDDBAAAAABB..",
  ".BBBBDDDDDBAAAAkRBB.",
  "BBBBBBDDDDBBBBBBBWWW",
  "BBBBBBBBBBBBBBBBCCC.",
  ".CCCCCCCCCCCCCCCCC..",
];

function drawWolf(g, o) {
  const ph = o.t * 11.5;
  const runBob = o.walk ? Math.sin(ph) * 1.5 : 0;
  const ap = attackPhase(o.atk, o.skill);
  const lunge = ap.strike * 5;

  drawShadow(g, 11.0);
  g.save();
  g.translate(Math.round(lunge), Math.round(- Math.abs(runBob)));

  // 4 Koşan Kurt Bacağı (İleri atılırken yerden kalkar, geriye iterken yere basar)
  const s1 = o.walk ? Math.round(Math.sin(ph) * 3) : 0;
  const s2 = o.walk ? Math.round(Math.sin(ph + Math.PI) * 3) : 0;
  const l1 = o.walk ? Math.round(Math.max(0, Math.cos(ph)) * 2) : 0;
  const l2 = o.walk ? Math.round(Math.max(0, Math.cos(ph + Math.PI)) * 2) : 0;
  drawMatrix(g, ["BB", "CC", "CC"], { B: '#1e4d3b', C: '#133326' }, -7 + s2, -4 - l2);
  drawMatrix(g, ["BB", "CC", "CC"], { B: '#2d6e55', C: '#1e4d3b' }, -4 + s1, -4 - l1);
  drawMatrix(g, ["BB", "CC", "CC"], { B: '#1e4d3b', C: '#133326' }, 3 + s1, -4 - l1);
  drawMatrix(g, ["BB", "CC", "CC"], { B: '#2d6e55', C: '#1e4d3b' }, 6 + s2, -4 - l2);

  // Sırtındaki Küçük Goblin Binici
  drawMatrix(g, [
    ".gAAAg.",
    "gAkRAkA",
    ".DDDDD.",
  ], { A: '#8fa85c', g: '#4d5e2c', R: '#ef4444', D: '#78350f' }, -4, -16);

  // Warg Gövdesi, Eyer & Baş (media_1794077290047_8c6ccc18.png sol kenardaki koyu yeşil Warg)
  drawMatrix(g, WARG_BODY, {
    A: '#438f72', B: '#2d6e55', C: '#1e4d3b', D: '#784b2a', R: '#ef4444', W: '#ffffff',
  }, -10, -11);

  g.restore();
}

// ============================================================================
// 9. ZEHİRLİ MANTAR (MUSHROOM) - Benekli Kırmızı Şapka & Yürüyen Kök Gövde
// ============================================================================
const MUSHROOM_CAP = [
  "...RRRRRR...",
  ".RRWWWRRRWW.",
  "RRWWWWRRRWWR",
  "RRRRRRRRRRRR",
  "DDDDDDDDDDDD",
  "..SSSSSSSS..",
  "..SSkSSSkS..",
  "..SSSSSSSS..",
];

function drawMushroom(g, o) {
  const ph = o.t * 8.5;
  const bob = o.walk ? Math.abs(Math.sin(ph)) * 1.4 : 0;
  const ap = attackPhase(o.atk, o.skill);

  drawShadow(g, 7.5);
  g.save();
  g.translate(Math.round(ap.strike * 3.5), Math.round(-bob));

  const legL = calcLegPose(ph + Math.PI, o.walk);
  const legR = calcLegPose(ph, o.walk);
  drawPixelLeg(g, -2, -5, legL, '#d6c7b2', '#a89882', '#e7dccb');
  drawPixelLeg(g, 1, -5, legR, '#e7dccb', '#b8a892', '#f5ebe0');

  drawMatrix(g, MUSHROOM_CAP, {
    R: '#dc2626', W: '#fef2f2', D: '#991b1b', S: '#f5ebe0',
  }, -6, -13);

  g.restore();
}

// ============================================================================
// 10. GÖLGE KEDİSİ / YARASA (BAT) - Çevik Siyah Panter/Kedi
// ============================================================================
const BLACK_CAT = [
  "K.............K...K.",
  "KK...........KKK.KKK",
  ".KK.........KKKKKKKK",
  "..KKKKKKKKKKKKYKKYK.",
  "..KKKKKKKKKKKKKKKK..",
  "...CCCCCCCCCCCCCC...",
];

function drawBlackCat(g, o) {
  const ph = o.t * 11.0;
  const bob = o.walk ? Math.abs(Math.sin(ph)) * 1.5 : 0;
  const ap = attackPhase(o.atk, o.skill);

  drawShadow(g, 8.0);
  g.save();
  g.translate(Math.round(ap.strike * 4), Math.round(-bob));

  const s1 = o.walk ? Math.round(Math.sin(ph) * 2.5) : 0;
  drawMatrix(g, ["KK", "KK"], { K: '#1e1b2e' }, -5 + s1, -3);
  drawMatrix(g, ["KK", "KK"], { K: '#2e2942' }, 4 - s1, -3);
  drawMatrix(g, BLACK_CAT, { K: '#252136', C: '#161321', Y: '#facc15' }, -10, -9);

  g.restore();
}

// ============================================================================
// 11. ORK SAVAŞÇISI (ORC) - Boynuzlu Miğfer, Dişler, Omuz Zırhı ve Dev Balta
// ============================================================================
const ORC_HEAD = [
  "W..MMMMMM..W",
  "WW.MMMMMM.WW",
  ".GGGGGGGGGG.",
  "..AAAAAAAA..",
  "..AAkRAAkR..",
  "..AWAAAAWA..",
  "..BBBBBBBB..",
];
const ORC_TORSO = [
  ".DDDDAAAADDDD.",
  "DDDDAAAAAADDDD",
  ".CCAAAAAAAACC.",
  "..DDDDDDDDDD..",
  "..DDGGGGGGDD..",
  "..DDDDDDDDDD..",
];

function drawOrc(g, o) {
  const ph = o.t * 8.0;
  const bob = o.walk ? Math.abs(Math.sin(ph)) * 1.4 : 0;
  const ap = attackPhase(o.atk, o.skill);

  drawShadow(g, 9.5);
  g.save();
  g.translate(Math.round(ap.strike * 3.5), Math.round(-bob));

  const legL = calcLegPose(ph + Math.PI, o.walk);
  const legR = calcLegPose(ph, o.walk);
  drawPixelLeg(g, -3, -7, legL, '#4d5e2c', '#3b2516', '#5c4028');
  drawPixelLeg(g, 2, -7, legR, '#658038', '#4a3322', '#785238');

  drawMatrix(g, ORC_TORSO, {
    A: '#658038', D: '#5c4028', C: '#3b2516', G: '#eab308',
  }, -7, -14);

  drawMatrix(g, ORC_HEAD, {
    W: '#f8fafc', M: '#52525b', G: '#a16207', A: '#658038', B: '#3f521f', R: '#ef4444',
  }, -6, -21);

  // Dev Savaş Baltası
  const axeY = -18 + Math.round(ap.strike * 4 - ap.windup * 2);
  drawMatrix(g, [
    "..AAWW..",
    ".AABBBW.",
    ".AABBBW.",
    "..AAWW..",
    "...DD...",
    "...DD...",
    "...DD...",
    "...DD...",
  ], { W: '#f8fafc', A: '#94a3b8', B: '#475569', D: '#78350f' }, 5, axeY);

  g.restore();
}

// ============================================================================
// 12. İSKELET OKÇU (SKELETON) - Piksel Kafatası, Kaburga Gövde & Kemik Yay
// ============================================================================
const SKEL_HEAD = [
  "..WWWWWW..",
  ".WWWWWWWW.",
  ".WWkRWWkR.",
  ".WWWWWWWW.",
  "..W.WW.W..",
];
const SKEL_TORSO = [
  ".RRRRRRRR.",
  "..WWWWWW..",
  "...WWWW...",
  "..WWWWWW..",
  "...CCCC...",
];

function drawSkeleton(g, o) {
  const ph = o.t * 8.5;
  const bob = o.walk ? Math.abs(Math.sin(ph)) * 1.1 : 0;

  drawShadow(g, 7.0);
  g.save();
  g.translate(0, Math.round(-bob));

  const legL = calcLegPose(ph + Math.PI, o.walk);
  const legR = calcLegPose(ph, o.walk);
  drawPixelLeg(g, -2, -6, legL, '#cbd5e1', '#94a3b8', '#f8fafc');
  drawPixelLeg(g, 1, -6, legR, '#e2e8f0', '#cbd5e1', '#ffffff');

  drawMatrix(g, SKEL_TORSO, {
    R: '#991b1b', W: '#e2e8f0', C: '#94a3b8',
  }, -5, -13);

  drawMatrix(g, SKEL_HEAD, {
    W: '#f1f5f9', R: '#ef4444',
  }, -5, -19);

  // Kemik Yay
  drawMatrix(g, [
    ".WW.",
    "..WW",
    "..WW",
    "..WW",
    ".WW.",
  ], { W: '#e2e8f0' }, 4, -15);

  g.restore();
}

// ============================================================================
// 13. ÖLÜMSÜZ ŞÖVALYE (SKELETON KNIGHT) - Kara Miğfer, Mor Pelerin & Lanetli Kılıç
// ============================================================================
function drawSkeletonKnight(g, o) {
  const ph = o.t * 8.0;
  const bob = o.walk ? Math.abs(Math.sin(ph)) * 1.2 : 0;
  const ap = attackPhase(o.atk, o.skill);

  drawShadow(g, 8.5);
  g.save();
  g.translate(Math.round(ap.strike * 3.5), Math.round(-bob));

  const legL = calcLegPose(ph + Math.PI, o.walk);
  const legR = calcLegPose(ph, o.walk);
  drawPixelLeg(g, -2, -7, legL, '#1e293b', '#334155', '#64748b');
  drawPixelLeg(g, 1, -7, legR, '#334155', '#475569', '#94a3b8');

  // Mor Pelerin & Kara Plaka Zırh
  drawMatrix(g, [
    ".PPBBBBBBBBPP.",
    "PPBCCCCCCCCBPP",
    "PPBCCCCCCCCBPP",
    ".PBCCGGGGCCBP.",
    "..BCCCCCCCCB..",
  ], { P: '#6b21a8', B: '#475569', C: '#1e293b', G: '#38bdf8' }, -7, -14);

  // Boynuzlu Kara Miğfer
  drawMatrix(g, [
    "W..BBBBBB..W",
    "WWBCCCCCCBWW",
    ".BCCCCCCCCB.",
    ".BCCkSSkCCB.",
    "..CCCCCCCC..",
  ], { W: '#cbd5e1', B: '#475569', C: '#1e293b', S: '#38bdf8' }, -6, -20);

  // Lanetli Mavi Rün Kılıcı
  drawMatrix(g, [
    "......SS",
    ".....SSA",
    "....SSAB",
    "...SSAB.",
    ".GGSAB..",
    "..GGG...",
  ], { S: '#7dd3fc', A: '#38bdf8', B: '#1e293b', G: '#a855f7' }, 4, -16 + Math.round(ap.strike * 3));

  g.restore();
}

// ============================================================================
// 14. AZRAİL TAYFI (GHOST) - Süzülen Yırtık Cübbe & Ruh Tırpanı
// ============================================================================
const GHOST_BODY = [
  "....BBBBBB....",
  "..BBBBBBBBBB..",
  ".BBBBkkkkBBBB.",
  ".BBBkSbbSkBBB.",
  ".BBBBkkkkBBBB.",
  "BBBBBBBBBBBBBB",
  "BBBBCCCCCCCCBB",
  ".BBC.CC..CC.CB",
  "..B..C....C..B",
];

function drawGhost(g, o) {
  const hover = Math.sin(o.t * 3.8) * 2.0;
  const ap = attackPhase(o.atk, o.skill);

  drawShadow(g, 7.5);
  g.save();
  g.translate(Math.round(ap.strike * 3), Math.round(-2 + hover));

  drawMatrix(g, GHOST_BODY, {
    B: '#4c1d95', C: '#2e1065', b: '#090414', S: '#38bdf8',
  }, -7, -16);

  // Ruh Tırpanı
  drawMatrix(g, [
    ".SSSSSS.",
    "SWWWWWBS",
    "S..DD...",
    "...DD...",
    "...DD...",
    "...DD...",
  ], { S: '#38bdf8', W: '#e0f2fe', B: '#0284c7', D: '#581c87' }, 4, -17 + Math.round(ap.strike * 3));

  g.restore();
}

// ============================================================================
// 15. ULU AĞAÇ MUHAFIZI (TREANT) - Yapraklı Taç, Kovuk Gözler & Kök Bacaklar
// ============================================================================
const TREANT_BODY = [
  "...GGGGGGGG...",
  ".GGAAAAAAAAGG.",
  "GGAAAAAAAAAAGG",
  "GBBBBBBBBBBBBG",
  ".DDDDDDDDDDDD.",
  ".DDkYDDDDkYDD.",
  ".DDDDDDDDDDDD.",
  ".DDDDkkkkDDDD.",
  ".DDDDDDDDDDDD.",
];

function drawTreant(g, o) {
  const ph = o.t * 6.5;
  const bob = o.walk ? Math.abs(Math.sin(ph)) * 1.2 : 0;
  const ap = attackPhase(o.atk, o.skill);

  drawShadow(g, 10.0);
  g.save();
  g.translate(Math.round(ap.strike * 3), Math.round(-bob));

  const legL = calcLegPose(ph + Math.PI, o.walk);
  const legR = calcLegPose(ph, o.walk);
  drawPixelLeg(g, -3, -6, legL, '#4a2e15', '#3b2310', '#704824');
  drawPixelLeg(g, 2, -6, legR, '#5c3a1d', '#4a2e15', '#85582e');

  drawMatrix(g, TREANT_BODY, {
    A: '#63b824', G: '#418515', B: '#27520b', D: '#5c3a1d', Y: '#facc15',
  }, -7, -18);

  g.restore();
}

// ============================================================================
// 16. KAYA GOLEMİ (GOLEM) - Fasetli Kaya Gövde, Yosunlu Omuzlar & Dev Kaya Kollar
// ============================================================================
const GOLEM_BODY = [
  "....AAAAAA....",
  "...ABBBBBBA...",
  "...ABkYYkBA...",
  ".MMABBBBBBABMM",
  "MMMABBBBBBBMMM",
  "ACCBBBBBBBBCCA",
  "ACCCCQQQQCCCCA",
  "ACCCCQWWQCCCCA",
  ".CCCCCCCCCCCC.",
];

function drawGolem(g, o) {
  const ph = o.t * 6.5;
  const bob = o.walk ? Math.abs(Math.sin(ph)) * 1.4 : 0;
  const ap = attackPhase(o.atk, o.skill);
  const slam = ap.strike * 4 - ap.windup * 2;

  drawShadow(g, 11.0);
  g.save();
  g.translate(Math.round(slam * 0.4), Math.round(-bob));

  const legL = calcLegPose(ph + Math.PI, o.walk);
  const legR = calcLegPose(ph, o.walk);
  drawPixelLeg(g, -3, -6, legL, '#475569', '#334155', '#64748b');
  drawPixelLeg(g, 2, -6, legR, '#64748b', '#475569', '#94a3b8');

  // Arka Kaya Kol
  const armS = o.walk ? Math.round(Math.sin(ph) * 2) : 0;
  drawMatrix(g, [
    "BBB",
    "CCC",
    "CCC",
    "DDD",
  ], { B: '#64748b', C: '#475569', D: '#334155' }, -9, -12 - armS);

  // Ana Kaya Gövde & Baş
  drawMatrix(g, GOLEM_BODY, {
    A: '#94a3b8', B: '#64748b', C: '#475569', M: '#4d9e2a', Y: '#facc15', Q: '#38bdf8', W: '#ffffff',
  }, -7, -18);

  // Ön Dev Kaya Yumruk
  drawMatrix(g, [
    ".AA.",
    "ABBA",
    "ABBA",
    "CCCC",
    "CCCC",
  ], { A: '#94a3b8', B: '#64748b', C: '#334155' }, 5 + Math.round(slam * 0.5), -13 + armS + Math.round(slam * 0.5));

  g.restore();
}

// ============================================================================
// 17. KADİM KIZIL EJDERHA (DRAGON) - Çırpınan Kanatlar, Altın Karın & Alev Nefesi
// ============================================================================
function drawDragon(g, o) {
  const ph = o.t * 7.5;
  const bob = o.walk ? Math.abs(Math.sin(ph)) * 1.4 : Math.sin(o.t * 3.2) * 0.8;
  const ap = attackPhase(o.atk, o.skill);
  const lunge = ap.strike * 4.5 - ap.windup * 1.5;
  const wingFlap = Math.round(Math.sin(o.t * 6.5) * 2.5);

  drawShadow(g, 13.0);
  g.save();
  g.translate(Math.round(lunge), Math.round(-bob));

  const legL = calcLegPose(ph + Math.PI, o.walk);
  const legR = calcLegPose(ph, o.walk);
  drawPixelLeg(g, -4, -7, legL, '#991b1b', '#7f1d1d', '#facc15');
  drawPixelLeg(g, 2, -7, legR, '#b91c1c', '#991b1b', '#fde047');

  // Arka Ejderha Kanadı
  drawMatrix(g, [
    "..rrrrrr....",
    ".rRRRRRRrr..",
    "rRROOOORRRr.",
    "rROOOOOOORRr",
    ".rOO..OO..rr",
  ], { r: '#7f1d1d', R: '#dc2626', O: '#f97316' }, -14, -25 + wingFlap);

  // Kuyruk
  drawMatrix(g, [
    "rr......",
    ".rrRR...",
    "..rRRRRR",
  ], { r: '#991b1b', R: '#dc2626' }, -15, -11);

  // Gövde & Altın Pullu Karın
  drawMatrix(g, [
    "..rrrrrrrrrr..",
    ".rRRRRRRRRRRr.",
    ".rRRGGGGGGGRr.",
    "rRRRGGGGGGGGRr",
    "rRRRYYYYYYYYRr",
    ".rRRGGGGGGGGRr",
    "..rRRRRRRRRRr.",
  ], { r: '#991b1b', R: '#dc2626', G: '#eab308', Y: '#fef08a' }, -7, -17);

  // Boynuzlu Ejderha Başı
  drawMatrix(g, [
    "Y..rrrrrr..Y",
    "YYrRRRRRRrYY",
    ".rRRRRRRRRRR",
    ".rRRkYRRkYRR",
    "..rRRRRRRRRR",
    "...rWWWWWW..",
  ], { Y: '#facc15', r: '#991b1b', R: '#ef4444', W: '#ffffff' }, -4, -25);

  // Saldırıda Alev Nefesi
  if (ap.active && ap.strike > 0.1) {
    drawMatrix(g, [
      "..OOOOYY..",
      "OOOOYYYYWW",
      "..OOOOYY..",
    ], { O: '#f97316', Y: '#facc15', W: '#ffffff' }, 8, -22);
  }

  g.restore();
}

// ============================================================================
// 18. KANLI KONT DRAKUL (VAMPIRE) - Yüksek Yakalı Pelerin & Kan Büyüsü
// ============================================================================
function drawVampire(g, o) {
  const ph = o.t * 8.2;
  const bob = o.walk ? Math.abs(Math.sin(ph)) * 1.2 : Math.sin(o.t * 2.8) * 0.6;
  const ap = attackPhase(o.atk, o.skill);

  drawShadow(g, 8.5);
  g.save();
  g.translate(Math.round(ap.strike * 3.5), Math.round(-bob));

  const legL = calcLegPose(ph + Math.PI, o.walk);
  const legR = calcLegPose(ph, o.walk);
  drawPixelLeg(g, -2, -7, legL, '#1e1b2e', '#0f172a', '#475569');
  drawPixelLeg(g, 1, -7, legR, '#1e1b2e', '#1e293b', '#64748b');

  // Yüksek Yakalı Siyah-Kızıl Pelerin & Aristokrat Zırhı
  drawMatrix(g, [
    "RR..........RR",
    "RRR.DDDDDD.RRR",
    ".RRDRRRRRRDRR.",
    ".DDDRRRRRRDDD.",
    ".DDDRGGGGGRDD.",
    "DDDDDDDDDDDDDD",
    "DDDD.DDDD.DDDD",
  ], { R: '#dc2626', D: '#1e1b2e', G: '#facc15' }, -7, -16);

  // Solgun Vampir Yüzü & Kızıl Gözler
  drawMatrix(g, [
    "..KKKKKKKK..",
    ".KKKKKKKKKK.",
    ".KKSSSSSSKK.",
    "..SSkRSSkR..",
    "..SSSSSSSS..",
    "...SWssWS...",
  ], { K: '#0f172a', S: '#e2e8f0', s: '#cbd5e1', R: '#ef4444', W: '#ffffff' }, -6, -23);

  // Kan Kılıcı
  drawMatrix(g, [
    ".....RR",
    "....RRA",
    "...RRAB",
    ".GGRAB.",
    "..GGG..",
  ], { R: '#ef4444', A: '#fca5a5', B: '#991b1b', G: '#facc15' }, 4, -15 + Math.round(ap.strike * 3));

  g.restore();
}

// ============================================================================
// 19. KARADUL ÖRÜMCEĞİ (SPIDER) - 8 Eklemli Yürüyen Bacak & Kum Saati Gövde
// ============================================================================
function drawSpider(g, o) {
  const ph = o.t * 12.0;
  const bob = o.walk ? Math.abs(Math.sin(ph)) * 1.2 : Math.sin(o.t * 3.0) * 0.4;
  const ap = attackPhase(o.atk, o.skill);

  drawShadow(g, 10.5);
  g.save();
  g.translate(Math.round(ap.strike * 4), Math.round(-bob));

  const s1 = o.walk ? Math.round(Math.sin(ph) * 2.5) : 0;
  const s2 = o.walk ? Math.round(Math.sin(ph + Math.PI) * 2.5) : 0;

  // Sekiz Örümcek Bacağı
  drawMatrix(g, [".KK.", "K..K", "K..K"], { K: '#312e43' }, -9 + s1, -6);
  drawMatrix(g, [".KK.", "K..K", "K..K"], { K: '#1e1b2e' }, -5 + s2, -5);
  drawMatrix(g, [".KK.", "K..K", "K..K"], { K: '#312e43' }, 2 + s1, -5);
  drawMatrix(g, [".KK.", "K..K", "K..K"], { K: '#1e1b2e' }, 6 + s2, -6);

  // Karın & Kırmızı Kum Saati + Zehirli Dişler
  drawMatrix(g, [
    "..KKKKKKKK....",
    ".KKKRRRRKKK...",
    "KKKK.RR.KKKKKK",
    "KKKRRRRKKKKRkR",
    ".KKKKKKKKKKKKK",
    "..KKKKKKKKGG.G",
  ], { K: '#1e1b2e', R: '#ef4444', G: '#4ade80' }, -8, -12);

  g.restore();
}

// ============================================================================
// 20. DEV SIÇAN KRALI (RAT KING) - Altın Taçlı Dev Lağım Sıçanı
// ============================================================================
function drawRatKing(g, o) {
  const ph = o.t * 10.5;
  const bob = o.walk ? Math.abs(Math.sin(ph)) * 1.4 : 0;
  const ap = attackPhase(o.atk, o.skill);

  drawShadow(g, 8.5);
  g.save();
  g.translate(Math.round(ap.strike * 4), Math.round(-bob));

  const legL = calcLegPose(ph + Math.PI, o.walk);
  const legR = calcLegPose(ph, o.walk);
  drawPixelLeg(g, -3, -5, legL, '#64748b', '#f472b6', '#fbcfe8');
  drawPixelLeg(g, 1, -5, legR, '#94a3b8', '#f472b6', '#fbcfe8');

  // Pembe Kuyruk
  drawMatrix(g, ["pp...", ".ppPP", "...PP"], { p: '#db2777', P: '#f472b6' }, -12, -9);

  // Kambur Kürklü Gövde & Baş & Kral Tacı
  drawMatrix(g, [
    "....G.G.G.....",
    "...GGGGGGG....",
    "..PPAAAAAPP...",
    "..PAAAAAAAP...",
    ".AAAAAAAAAAA..",
    "AAAAABBBBAAkRA",
    "AAAAABBBBAAAAW",
    ".BBBBBBBBBBB..",
  ], { G: '#facc15', P: '#f472b6', A: '#94a3b8', B: '#64748b', R: '#ef4444', W: '#ffffff' }, -6, -15);

  g.restore();
}

// ============================================================================
// 21. CÜCE BERSERKER YOLDAŞ (DWARF) - Örgülü Turuncu Sakal & Çift Yüzlü Balta
// ============================================================================
function drawDwarf(g, o) {
  const ph = o.t * 9.0;
  const bob = o.walk ? Math.abs(Math.sin(ph)) * 1.3 : Math.sin(o.t * 2.8) * 0.4;
  const ap = attackPhase(o.atk, o.skill);

  drawShadow(g, 8.0);
  g.save();
  g.translate(Math.round(ap.strike * 3), Math.round(-bob));

  const legL = calcLegPose(ph + Math.PI, o.walk);
  const legR = calcLegPose(ph, o.walk);
  drawPixelLeg(g, -2, -6, legL, '#78350f', '#451a03', '#a16207');
  drawPixelLeg(g, 1, -6, legR, '#92400e', '#5c2d16', '#ca8a04');

  // Zırh & Gür Turuncu Sakal
  drawMatrix(g, [
    ".GGGOOOOOOGGG.",
    "GGOOOOOOOOOOGG",
    ".BBOOOOOOOOBB.",
    "..BBROOOORBB..",
    "..BBBGGGGGBB..",
  ], { G: '#eab308', O: '#f97316', R: '#ea580c', B: '#475569' }, -7, -13);

  // Boynuzlu Cüce Miğferi
  drawMatrix(g, [
    "W..GGGGGG..W",
    "WWGAAAAAAGWW",
    ".GAAAAAAAAG.",
    "..SSkSSkSS..",
  ], { W: '#f8fafc', G: '#eab308', A: '#94a3b8', S: '#f5cba7' }, -6, -18);

  // Çift Yüzlü Balta
  drawMatrix(g, [
    "WW.WW",
    "WAAAW",
    "WW.WW",
    "..D..",
    "..D..",
    "..D..",
  ], { W: '#ffffff', A: '#94a3b8', D: '#78350f' }, 4, -15 + Math.round(ap.strike * 3));

  g.restore();
}

// ============================================================================
// 22. ATEŞ TİLKİSİ YOLDAŞ (FIRE FOX) - Dokuz Kuyruklu Alev Tilkisi
// ============================================================================
function drawFireFox(g, o) {
  const ph = o.t * 10.5;
  const bob = o.walk ? Math.abs(Math.sin(ph)) * 1.5 : Math.sin(o.t * 3.5) * 0.5;
  const ap = attackPhase(o.atk, o.skill);

  drawShadow(g, 8.0);
  g.save();
  g.translate(Math.round(ap.strike * 3.5), Math.round(-bob));

  const s1 = o.walk ? Math.round(Math.sin(ph) * 2.5) : 0;
  drawMatrix(g, ["OO", "WW"], { O: '#ea580c', W: '#ffffff' }, -4 + s1, -3);
  drawMatrix(g, ["OO", "WW"], { O: '#ea580c', W: '#ffffff' }, 3 - s1, -3);

  // Alevli Kuyruklar & Tilki Gövdesi
  drawMatrix(g, [
    "YY........O..O.",
    "YYOO.....OOOOOO",
    ".OOOO...OOOOOOO",
    "..OOOOOOOOOOOkB",
    "...OOOOOOOOOWWW",
    "....WWWWWWWW...",
  ], { Y: '#fef08a', O: '#f97316', W: '#fff7ed', B: '#38bdf8' }, -9, -11);

  g.restore();
}

// ============================================================================
// 23. LANETLİ FİRAVUN MUMYASI (MUMMY PHARAOH) - Altın Nemes Başlığı & Ankh Asası
// ============================================================================
function drawMummyPharaoh(g, o) {
  const ph = o.t * 8.5;
  const bob = o.walk ? Math.abs(Math.sin(ph)) * 1.3 : Math.sin(o.t * 2.6) * 0.5;
  const ap = attackPhase(o.atk, o.skill);

  drawShadow(g, 8.5);
  g.save();
  g.translate(Math.round(ap.strike * 3.5), Math.round(-bob));

  const legL = calcLegPose(ph + Math.PI, o.walk);
  const legR = calcLegPose(ph, o.walk);
  drawPixelLeg(g, -2, -6, legL, '#d6d3d1', '#a8a29e', '#eab308');
  drawPixelLeg(g, 1, -6, legR, '#e7e5e4', '#d6d3d1', '#facc15');

  // Sargılı Gövde & Altın Göğüslük
  drawMatrix(g, [
    ".GGGGGGGGGG.",
    "GBBGGGGGGGBB",
    ".WWDDDDDDWW.",
    "..WWDDDDWW..",
    "..DDDDDDDD..",
    "..WWDDDDWW..",
  ], { G: '#facc15', B: '#0284c7', W: '#e7e5e4', D: '#a8a29e' }, -6, -13);

  // Firavun Nemes Başlığı & Parlayan Turkuaz Gözler
  drawMatrix(g, [
    "...GGGGGG...",
    "..GBBBBBBG..",
    ".GGBGGGGGBGG",
    "GBBWWkkWWBBG",
    "GGBWWCCWWBGG",
    "GBBDDDDDDBBG",
    "G..GGGGGG..G",
  ], { G: '#facc15', B: '#0369a1', W: '#d6d3d1', D: '#78716c', C: '#38bdf8' }, -6, -20);

  // Altın Ankh Asası
  drawMatrix(g, [
    ".GGG.",
    "G.C.G",
    ".GGG.",
    "GGGGG",
    "..G..",
    "..G..",
    "..G..",
  ], { G: '#facc15', C: '#38bdf8' }, 5, -18 + Math.round(ap.strike * 2));

  g.restore();
}

// ============================================================================
// 24. BUZUL DAĞ TROLÜ (FROST TROLL) - Dev Mavi Gövde, Buz Dişler & Kristal Gürz
// ============================================================================
function drawFrostTroll(g, o) {
  const ph = o.t * 7.5;
  const bob = o.walk ? Math.abs(Math.sin(ph)) * 1.6 : Math.sin(o.t * 2.2) * 0.6;
  const ap = attackPhase(o.atk, o.skill);

  drawShadow(g, 11.5);
  g.save();
  g.translate(Math.round(ap.strike * 4.5), Math.round(-bob));

  const legL = calcLegPose(ph + Math.PI, o.walk);
  const legR = calcLegPose(ph, o.walk);
  drawPixelLeg(g, -4, -7, legL, '#0369a1', '#075985', '#e0f2fe');
  drawPixelLeg(g, 2, -7, legR, '#0284c7', '#0369a1', '#bae6fd');

  // İri Kaslı Buzul Trol Gövdesi & Kürk Kemer
  drawMatrix(g, [
    "..CCCCCCCCCC..",
    ".CCBBBBBBBBCC.",
    "CCBBBBBBBBBBCC",
    "CCBBBBWWBBBBCC",
    ".CBBBBBBBBBBC.",
    "..DDDDDDDDDD..",
    "..WWWWWWWWWW..",
  ], { C: '#38bdf8', B: '#0284c7', W: '#e0f2fe', D: '#475569' }, -7, -15);

  // Trol Başı, Uzun Buz Dişleri & Beyaz Yele
  drawMatrix(g, [
    "..WWWWWWWW..",
    ".WWBBBBBBWW.",
    ".BBBBBBBBBB.",
    ".BBkRBBkRBB.",
    "WBBBBBBBBBBW",
    "WWCCCCCCCCWW",
  ], { W: '#f8fafc', B: '#0284c7', R: '#fef08a', C: '#075985' }, -6, -21);

  // Devasa Dikenli Buz Gürzü
  drawMatrix(g, [
    ".W.W.",
    "WCCCW",
    "CCCCC",
    "WCCCW",
    "..D..",
    "..D..",
    "..D..",
  ], { W: '#ffffff', C: '#38bdf8', D: '#78350f' }, 6, -19 + Math.round(ap.strike * 4));

  g.restore();
}

// ============================================================================
// 25. ÜÇ BAŞLI FIRTINA HİDRASI (STORM HYDRA) - Yıldırım Saçan Üç Ejder Başı
// ============================================================================
function drawStormHydra(g, o) {
  const ph = o.t * 8.0;
  const bob = Math.sin(o.t * 3.2) * 0.8;
  const ap = attackPhase(o.atk, o.skill);

  drawShadow(g, 12.0);
  g.save();
  g.translate(Math.round(ap.strike * 4.5), Math.round(-bob));

  // Kıvrımlı Pullu Gövde & Kuyruk
  drawMatrix(g, [
    "....TTTTTTTT....",
    "..TTCCCCCCCCTT..",
    ".TCCCCCCCCCCCCT.",
    "TTTYYYYYYYYYYTTT",
    ".TTTTTTTTTTTTTT.",
  ], { T: '#0f766e', C: '#14b8a6', Y: '#fef08a' }, -8, -8);

  // Sol Baş, Orta Baş ve Sağ Baş
  const headWave = Math.round(Math.sin(ph) * 1.2);
  drawMatrix(g, [
    "..Y...Y...Y..",
    ".TTT.TTT.TTT.",
    "TTkYTTkYTTkYT",
    "TTTT.TTT.TTTT",
    ".TT..TTT..TT.",
    "..TTTTTTTTT..",
    "...TTTTTTT...",
  ], { Y: '#facc15', T: '#0d9488' }, -6, -16 + headWave);

  if (ap.strike > 0.2) {
    drawMatrix(g, [
      "..YY",
      "YYYY",
      "..YY",
    ], { Y: '#fef08a' }, 8, -14);
  }

  g.restore();
}

// ============================================================================
// 26. CEHENNEM İBLİS LORDU BALROG (DEMON LORD) - Dev Kanatlar, Boynuzlar & Ateş Kılıcı
// ============================================================================
function drawDemonBalrog(g, o) {
  const ph = o.t * 8.5;
  const bob = o.walk ? Math.abs(Math.sin(ph)) * 1.5 : Math.sin(o.t * 3.0) * 0.7;
  const ap = attackPhase(o.atk, o.skill);

  drawShadow(g, 12.0);
  g.save();
  g.translate(Math.round(ap.strike * 4.5), Math.round(-bob));

  // İblis Kanatları
  const wingY = Math.round(Math.sin(o.t * 5.5) * 1.2);
  drawMatrix(g, [
    "KK.......KK",
    "KRK.....KRK",
    "KRRK...KRRK",
    ".KRRK.KRRK.",
    "..KKKKKKK..",
  ], { K: '#18181b', R: '#991b1b' }, -9, -19 + wingY);

  const legL = calcLegPose(ph + Math.PI, o.walk);
  const legR = calcLegPose(ph, o.walk);
  drawPixelLeg(g, -4, -7, legL, '#7f1d1d', '#450a0a', '#18181b');
  drawPixelLeg(g, 2, -7, legR, '#991b1b', '#7f1d1d', '#18181b');

  // Magma Çekirdekli İblis Gövdesi
  drawMatrix(g, [
    ".KKRRRRRRRRKK.",
    "KRRRRROORRRRRK",
    "KRRRROYYORRRRK",
    ".KRRRROORRRRK.",
    "..KKKKKKKKKK..",
  ], { K: '#18181b', R: '#dc2626', O: '#f97316', Y: '#fef08a' }, -7, -14);

  // Kıvrık Boynuzlu İblis Başı
  drawMatrix(g, [
    "K..K......K..K",
    "KKK..RRRR..KKK",
    ".KKRRRRRRRRKK.",
    "..RRYkRRYkRR..",
    "..RRRRRRRRRR..",
    "...RWWWWWWWR..",
  ], { K: '#27272a', R: '#dc2626', Y: '#fef08a', W: '#fca5a5' }, -7, -21);

  // Cehennem Ateşi Kılıcı
  drawMatrix(g, [
    "..Y..",
    ".YYY.",
    ".OOO.",
    ".ORO.",
    ".ORO.",
    "KKKKK",
    "..K..",
  ], { Y: '#fef08a', O: '#f97316', R: '#ef4444', K: '#27272a' }, 6, -20 + Math.round(ap.strike * 4));

  g.restore();
}

// ============================================================================
// 27. BUZ ANKA KUŞU YOLDAŞ (ICE PHOENIX) - Kristal Kanatlı Uçan Anka
// ============================================================================
function drawIcePhoenix(g, o) {
  const hover = Math.sin(o.t * 4.5) * 2.0;
  const wing = Math.sin(o.t * 9.0) > 0;
  const ap = attackPhase(o.atk, o.skill);

  drawShadow(g, 7.5);
  g.save();
  g.translate(Math.round(ap.strike * 3.5), Math.round(-4 - hover));

  if (wing) {
    drawMatrix(g, [
      "WW........WW",
      "WCC..WW..CCW",
      ".CCCBBBBCCC.",
      "..BBBBBBBB..",
    ], { W: '#ffffff', C: '#7dd3fc', B: '#0284c7' }, -6, -13);
  } else {
    drawMatrix(g, [
      ".....WW.....",
      ".CC.BBBB.CC.",
      "WCCCBBBBCCCW",
      "WW........WW",
    ], { W: '#ffffff', C: '#7dd3fc', B: '#0284c7' }, -6, -11);
  }

  // Anka Gövdesi, Kristal İbik & Kuyruk
  drawMatrix(g, [
    "....W.W....",
    "...CCCCC...",
    "..CCBBkYC..",
    ".CCCBBBBYY.",
    "WCCBBBBBB..",
    "WW.CCCCC...",
  ], { W: '#ffffff', C: '#38bdf8', B: '#0284c7', Y: '#facc15' }, -5, -14);

  g.restore();
}

// ============================================================================
// ANA KARAKTER ÇİZİM YÖNLENDİRİCİSİ
// ============================================================================
// How tall a character stands at scale 1 and where the middle of its body is, measured from the drawing
// itself so that blows and spells land on the body whatever its shape.
const spans = new Map();
export function bodySpan(kind) {
  if (spans.has(kind)) return spans.get(kind);
  const canvas = document.createElement('canvas'), size = 160, foot = 130;
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  drawCharHD(g, kind, { x: size / 2, y: foot, t: 1 });
  const d = g.getImageData(0, 0, size, foot - 2).data;
  let top = 0, sum = 0, n = 0;
  for (let y = 0; y < foot - 2; y++) {
    let row = 0;
    for (let x = 0; x < size; x++) if (d[(y * size + x) * 4 + 3] > 200) row++;
    if (row > 2 && !top) top = foot - y;
    sum += row * (foot - y);
    n += row;
  }
  if (!n) return { top: 38, mid: 19 };
  const span = { top, mid: sum / n };
  spans.set(kind, span);
  return span;
}

export function drawCharHD(g, kind, o = {}) {
  const {
    x = 0, y = 0, face = 1, t = 0, walk = false,
    atk = 0, skill = 0, flash = 0, burn = false, slow = false,
    scale = 1, rot = 0, crown = false,
  } = o;

  g.save();
  g.translate(Math.round(x), Math.round(y));
  if (rot) g.rotate(rot);
  g.scale(face * scale, scale);

  const st = { t, walk, atk, skill };

  // HD chibi set (chibi.js) covers every hero, companion and monster in play;
  // the legacy matrix sprites below stay as the fallback for anything else.
  if (hasChibi(kind) && drawChibi(g, kind, { t, walk, atk, skill, flash, crown, pose: o.pose, recoil: o.recoil })) {
    if (burn) {
      px(g, -2, -14, 2, 2, '#f97316');
      px(g, 1, -17, 2, 2, '#facc15');
    } else if (slow) {
      px(g, -2, -15, 3, 2, '#38bdf8');
    }
    g.restore();
    return;
  }

  switch (kind) {
    case 'knight':
    case 'warrior':
    case 'hero_warrior':
      drawKnight(g, st);
      break;
    case 'mage':
    case 'hero_mage':
      drawMage(g, st);
      break;
    case 'archer':
    case 'rogue':
    case 'hero_rogue':
    case 'comp_elf':
      drawArcher(g, st);
      break;
    case 'cleric':
    case 'paladin':
    case 'hero_paladin':
      drawCleric(g, st);
      break;
    case 'slime':
    case 'monster_slime':
      drawSlime(g, st);
      break;
    case 'goblin':
    case 'monster_goblin':
      drawGoblin(g, st);
      break;
    case 'goblin_archer':
      drawGoblinArcher(g, st);
      break;
    case 'wolf':
    case 'monster_wolf':
      drawWolf(g, st);
      break;
    case 'mushroom':
    case 'monster_mushroom':
      drawMushroom(g, st);
      break;
    case 'bat':
    case 'comp_imp':
      drawBlackCat(g, st);
      break;
    case 'orc':
    case 'monster_orc':
      drawOrc(g, st);
      break;
    case 'skeleton':
    case 'monster_skeleton':
      drawSkeleton(g, st);
      break;
    case 'skeleton_knight':
    case 'monster_wraith':
      drawSkeletonKnight(g, st);
      break;
    case 'mummy':
    case 'monster_mummy':
      drawMummyPharaoh(g, st);
      break;
    case 'ghost':
    case 'monster_lich':
      drawGhost(g, st);
      break;
    case 'treant':
    case 'monster_treant':
      drawTreant(g, st);
      break;
    case 'troll':
    case 'monster_troll':
      drawFrostTroll(g, st);
      break;
    case 'hydra':
    case 'monster_hydra':
      drawStormHydra(g, st);
      break;
    case 'golem':
    case 'monster_golem':
      drawGolem(g, st);
      break;
    case 'demon':
    case 'monster_demon':
      drawDemonBalrog(g, st);
      break;
    case 'dragon':
    case 'monster_dragon':
      drawDragon(g, st);
      break;
    case 'vampire':
    case 'monster_vampire':
      drawVampire(g, st);
      break;
    case 'spider':
    case 'monster_spider':
      drawSpider(g, st);
      break;
    case 'rat':
    case 'monster_rat':
      drawRatKing(g, st);
      break;
    case 'dwarf':
    case 'comp_dwarf':
      drawDwarf(g, st);
      break;
    case 'fox':
    case 'comp_fox':
      drawFireFox(g, st);
      break;
    case 'phoenix':
    case 'comp_phoenix':
      drawIcePhoenix(g, st);
      break;
    default:
      drawGoblin(g, st);
      break;
  }

  // Boss Tacı
  if (crown) {
    drawMatrix(g, [
      "G.G.G",
      "GGGGG",
    ], { G: '#facc15' }, -2, -29);
  }

  // Hasar / Durum Parlaması (Dikdörtgen kutu çizmeden sadece karakterin merkezinde hafif piksel kıvılcımı)
  if (flash > 0.15) {
    px(g, -2, -14, 4, 4, '#ffffff');
  } else if (burn) {
    px(g, -2, -12, 2, 2, '#f97316');
    px(g, 1, -15, 2, 2, '#facc15');
  } else if (slow) {
    px(g, -2, -13, 3, 2, '#38bdf8');
  }

  g.restore();
}
