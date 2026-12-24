import {relicImage, relics} from './relicArt.js';
// One tile occupies 1x1 grid cells, pivoted at the upper plane's centre.
// All pixel art uses local units; zoom, pan and the two projections are applied by the board.
const ink = '#100d22',
  brass = '#865035',
  gold = '#f6bb59',
  light = '#fff0ad',
  stone = '#64648b',
  silver = '#c4d9ff';
const colors = {
  brown: ['#644e48', '#cb8851'],
  cyan: ['#285571', '#4eddf4'],
  purple: ['#503877', '#bd7bff'],
  orange: ['#7a4335', '#ff923c'],
  ice: ['#427799', '#9eeaff'],
  red: ['#782d47', '#ff5044'],
  gold: ['#6a4c33', '#ffc337'],
  black: ['#32344d', '#8697bb'],
  green: ['#325542', '#86d452'],
  companion: ['#1c5b4f', '#61efab'],
  item: ['#354784', '#6aa6ff'],
  corner: ['#543971', gold],
  special: ['#553266', '#f29dff']
};

function path(g, pts) {
  g.beginPath();
  for (const [x, y] of pts) g.lineTo(x, y);
  g.closePath();
}
function fill(g, c, pts) {
  path(g, pts);
  g.fillStyle = c;
  g.fill();
}
function stroke(g, c, w, pts) {
  path(g, pts);
  g.lineWidth = w;
  g.strokeStyle = c;
  g.stroke();
}
function box(g, c, x, y, w, h) {
  g.fillStyle = c;
  g.fillRect(Math.round(x), Math.round(y), w, h);
}
function oval(g, c, x, y, w, h) {
  g.beginPath();
  g.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
  g.fillStyle = c;
  g.fill();
}
function jewel(g, x, y, r, c) {
  fill(g, ink, [
    [x - r - 1, y],
    [x, y - r - 1],
    [x + r + 1, y],
    [x, y + r + 1]
  ]);
  fill(g, c, [
    [x - r, y],
    [x, y - r],
    [x + r, y],
    [x, y + r]
  ]);
  box(g, '#fffbe4', x - 1, y - 2, 1, 2);
}
function halo(g, x, y, r, c) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, c + 'ac');
  gr.addColorStop(1, c + '00');
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}
function plinth(g, x, y, w, metal) {
  box(g, ink, x - w / 2 - 1, y - 5, w + 2, 7);
  box(g, '#343054', x - w / 2, y - 4, w, 5);
  box(g, metal, x - w / 2, y - 4, w, 1);
  box(g, light, x - w / 2 + 1, y - 4, w * 0.37, 1);
  box(g, stone, x - w / 2 + 2, y, w - 4, 1);
}

const terrain = new Map();
function slab(g, tile, points, theme, tilt, direction) {
  // Cache the masonry, mosaic floor, and scatter separately from all live actors.
  const key = [tile.index, theme, tilt, direction].join('.');
  let image = terrain.get(key);
  if (!image) {
    image = document.createElement('canvas');
    image.width = 224;
    image.height = 192;
    const b = image.getContext('2d');
    b.scale(2, 2);
    b.translate(56, 46);
    const [floor, rim] = colors[theme];
    const inset = (f) => points.map(([x, y]) => [x * f, y * f]);
    const depth = tile.type === 'corner' ? 29 : 23;
    for (let i = 0; i < 4; i++) {
      const [x, y] = points[i],
        [u, v] = points[(i + 1) % 4];
      if (u >= x) continue;
      b.save();
      b.transform((x - u) / 44, (y - v) / 44, 0, 1, u, v);
      box(b, ink, -0.5, 0, 45, depth + 1);
      for (let j = 0; j < 3; j++) {
        for (let n = 0; n < 4; n++) {
          const left = Math.max(0, n * 15 - (j % 2) * 7);
          const w = Math.min(44, (n + 1) * 15 - (j % 2) * 7) - left - 1;
          if (w <= 0) continue;
          box(b, i === 2 ? '#393352' : '#252239', left, 5 + j * 6, w, 5);
          box(b, '#ffffff19', left, 5 + j * 6, w, 1);
          box(b, '#100d274d', left, 8 + j * 6, w, 2);
        }
      }
      box(b, rim, 0, 0, 44, 4);
      box(b, '#fffbde6b', 0, 0, 44, 1);
      box(b, '#170e2a70', 0, 3, 44, 1);
      for (const x of [2, 39]) {
        box(b, '#493041', x, 4, 3, depth - 6);
        box(b, brass, x, 4, 1, depth - 7);
        box(b, gold, x, 6, 2, 2);
      }
      box(b, '#0b081d99', 0, depth - 5, 44, 5);
      b.restore();
    }
    fill(b, ink, points);
    fill(b, floor, inset(0.97));
    fill(b, '#ffffff13', [points[3], points[0], points[1]]);
    stroke(b, rim, 1.3, inset(0.94));
    stroke(b, '#14102f9c', 1, inset(0.82));
    b.save();
    path(b, inset(0.8));
    b.clip();
    for (let j = 0; j < 18; j++) {
      const x = ((j * 37 + tile.index * 9) % 61) - 30,
        y = ((j * 11 + tile.index) % 23) - 11;
      box(b, j % 2 ? '#ffffff23' : '#120f293a', x, y, 2 + (j % 4), 1);
    }
    b.restore();
    if (tile.type === 'dungeon' || tile.type === 'companion') {
      b.save();
      b.scale(direction, 1);
      // Keep the outer contour pointed away from the route.
      const x = tilt ? 18 : 20;
      oval(b, '#10092288', x, -1, 9, 3);
      if (['brown', 'cyan', 'green', 'companion', 'orange'].includes(theme)) {
        const c = theme === 'orange' ? '#ff8a37' : '#7ecc4f';
        for (let j = 0; j < 6; j++) {
          const dx = x - 6 + j * 2,
            h = 4 + ((j * 5 + tile.index) % 8);
          fill(b, '#133746', [
            [dx, 0],
            [dx - 3, -h],
            [dx + 3, -3],
            [dx + 3, 0]
          ]);
          box(b, c, dx - 2, -h, 2, 3);
        }
        if (tile.index % 2 === 0) {
          box(b, '#ffdba3', x + 3, -7, 2, 7);
          box(b, '#d13743', x, -8, 8, 3);
          box(b, '#ff7a45', x + 2, -10, 5, 2);
          box(b, light, x + 2, -8, 2, 1);
        }
      } else {
        for (let j = 0; j < 3; j++) {
          const dx = x - 5 + j * 5,
            h = j === 1 ? 13 : 6 + j;
          fill(b, ink, [
            [dx - 4, -3],
            [dx, -h - 2],
            [dx + 4, -4],
            [dx + 1, 0]
          ]);
          fill(b, rim, [
            [dx - 3, -3],
            [dx, -h],
            [dx + 2, -4],
            [dx, 0]
          ]);
          fill(b, '#ffffffa0', [
            [dx - 3, -3],
            [dx, -h],
            [dx, -4]
          ]);
        }
      }
      b.restore();
    }
    terrain.set(key, image);
  }
  g.drawImage(image, -56, -46, 112, 96);
}

function portal(g, c, bars, time) {
  plinth(g, 0, 3, 33, gold);
  for (let j = 0; j < 4; j++) {
    const w = 30 - j * 5;
    box(g, ink, -w / 2, -21 - j * 3, w, 20 + j * 3);
    box(g, stone, 1 - w / 2, -20 - j * 3, w - 2, 19 + j * 3);
  }
  box(g, ink, -9, -20, 18, 18);
  box(g, ink, -6, -23, 12, 4);
  for (const d of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      box(g, '#383556', d * 12 - 3, -21 + j * 5, 6, 4);
      box(g, silver, d * 12 - 3, -21 + j * 5, 5, 1);
    }
    box(g, gold, d * 12 - 4, -18, 8, 2);
  }
  if (bars) {
    for (let j = -6; j < 9; j += 4) box(g, '#989ac4', j, -20, 2, 18);
    box(g, brass, -9, -11, 18, 3);
    box(g, gold, -3, -13, 6, 7);
    box(g, ink, -1, -11, 2, 3);
  } else {
    oval(g, c, 0, -12, 8, 10);
    oval(g, '#360e3f', 0, -11, 6, 8);
    halo(g,0,-12,15+3*Math.sin(time*4),c);
    for(let i=0;i<6;i++){
      const a=time*2+i*Math.PI/3;
      box(g,light,6*Math.cos(a)-1,-13+8*Math.sin(a),2,2);
    }
    jewel(g, 0, -11+Math.sin(time*4), 4, c);
  }
  jewel(g, 0, -26, 4, c);
}

function landmark(g, tile, time) {
  const bob = Math.sin(time * 3 + tile.index) * 1.4;
  const type = tile.sprite;
  oval(g, '#12091e88', 0, 1, 17, 4);
  if (type === 'tile_jail' || type === 'tile_gotojail' || type === 'tile_start') {
    portal(g, type === 'tile_gotojail' ? '#ff5531' : type === 'tile_start' ? '#64eeff' : gold, type === 'tile_jail',time);
  } else if (type === 'tile_tavern') {
    plinth(g, 0, 2, 34, brass);
    box(g, ink, -14, -19, 28, 16);
    box(g, '#a5603c', -12, -17, 24, 13);
    for(let i=0;i<4;i++){
      const u=(time*.56+i*.25)%1;
      oval(g,'rgba(232,222,239,'+(.55*(1-u))+')',10+u*6+Math.sin(time*3+i),-31-u*15,1+3*u,2+u);
    }
    box(g, stone, 8, -31, 5, 15);
    box(g, silver, 7, -31, 7, 2);
    for (let i = 0; i < 7; i++) {
      const w = 18 - i * 2;
      box(g, ink, -w - 1, -19 - i * 2, w * 2 + 2, 3);
      box(g, i % 2 ? '#b63138' : '#d94339', -w, -19 - i * 2, w * 2, 2);
      box(g, '#ff8551', -w, -19 - i * 2, 5, 1);
    }
    box(g, ink, -4, -13, 8, 10);
    for (const x of [-10, 6]) {
      box(g, '#ffb434', x, -14, 4, 6);
      box(g, light, x, -14, 3, 3);
      halo(g, x + 2, -11, 8, '#ff8838');
    }
    jewel(g, 0, -20, 4, gold);
  } else if (type === 'tile_chest') {
    halo(g, 0, -11, 24, gold);
    box(g, ink, -14, -19, 28, 21);
    box(g, '#a84220', -12, -17, 24, 17);
    box(g, '#f07324', -11, -16, 22, 5);
    for (const x of [-11, 8]) box(g, gold, x, -17, 3, 17);
    box(g, ink, -13, -11, 26, 3);
    box(g, light, -12, -11, 24, 1);
    jewel(g, 0, -9, 5, '#54f5ff');
  } else if (type === 'tile_trap') {
    plinth(g, 0, 2, 32, '#ff5935');
    for (let j = -2; j <= 2; j++) {
      const x = j * 6,
        h = 16 + (j % 2) * 3 + bob;
      fill(g, ink, [
        [x - 4, -3],
        [x, -h - 3],
        [x + 4, -3]
      ]);
      fill(g, silver, [
        [x - 2, -4],
        [x, -h],
        [x + 2, -4]
      ]);
    }
  } else if (type === 'tile_curse') {
    plinth(g, 0, 2, 30, '#d88fff');
    g.translate(0, bob);
    halo(g, 0, -14, 19, '#da54ff');
    box(g, ink, -11, -24, 22, 17);
    box(g, '#dcc2ff', -9, -23, 18, 14);
    box(g, '#f6e5ff', -6, -11, 12, 5);
    for (const x of [-7, 2]) box(g, '#5b1579', x, -18, 5, 6);
    for (const x of [-3, 1]) box(g, ink, x, -8, 2, 3);
  } else {
    g.translate(0, bob);
    halo(g, 0, -14, 24, '#ff59f1');
    jewel(g, 0, -14, 15, '#ff93fa');
    jewel(g, 0, -14, 12, '#6a258e');
    box(g, light, -4, -21, 8, 3);
    box(g, light, 2, -19, 3, 5);
    box(g, light, -1, -15, 4, 3);
    box(g, light, -1, -10, 3, 3);
  }
}

function relic(g, type, time) {
  plinth(g, 0, 2, 27, '#86cdff');
  g.save();
  g.translate(0, Math.sin(time * 3) * 1.7 - 16);
  const image = relicImage(type);
  if (image) {
    halo(g, 0, 0, 22, relics[type].palette[2]);
    g.imageSmoothingEnabled = false;
    g.drawImage(image, -16, -16, 32, 32);
  }
  g.restore();
  const u = (time * 0.78) % 1;
  if (u < 0.6) {
    box(g, '#fff9ca', 9, -23 - u * 15, 1, 7);
    box(g, '#fff9ca', 6, -20 - u * 15, 7, 1);
  }
}

export function paintLandmark(g, tile, time) {
  g.save();
  if (tile.type === 'item') relic(g, tile.sprite, time);
  else landmark(g, tile, time);
  g.restore();
}

// The overview and its key share the same silhouettes, even at phone scale.
const seals = {
  dungeon: ['#352439','#dd856b','#ffc699',[
    '   +++++   ',
    '  +#++##+  ',
    ' +##...##+ ',
    ' +#.....#+ ',
    ' ##.....## ',
    ' ++.*.*.++ ',
    ' ##.....## ',
    ' ##.....## ',
    '###.....###'
  ]],
  companion: ['#193744','#5adcb6','#acfbe2',[
    '   +# +#   ',
    '   ## ##   ',
    '+# ## ## +#',
    '##       ##',
    '##  +++  ##',
    '   +####   ',
    '  +######  ',
    '  #######  ',
    '   ## ##   '
  ]],
  item: ['#1e3053','#6bbafa','#ddf6ff',[
    '   +++++   ',
    '  ++###++  ',
    ' +++##+##+ ',
    '+++++++++++',
    ' ##+###+## ',
    '  #+###+#  ',
    '   #+#+#   ',
    '    +#+    ',
    '     +     '
  ]]
};

const sealImages = new Map();
export function paintSeal(g, type) {
  let stamp = sealImages.get(type);
  if (!stamp) {
    const [,mid,shine,rows] = seals[type];
    const palette={'+':shine,'#':mid,'.':'#140f24','*':'#ffe96f'};
    stamp=document.createElement('canvas');
    stamp.width=11;
    stamp.height=9;
    const b=stamp.getContext('2d');
    rows.forEach((row,y)=>[...row].forEach((ch,x)=>{
      if(palette[ch])box(b,palette[ch],x,y,1,1);
    }));
    sealImages.set(type,stamp);
  }
  g.save();
  g.imageSmoothingEnabled=false;
  g.drawImage(stamp,-11,-9,22,18);
  g.restore();
}

function overviewTile(g,cell,layer,time) {
  const {tile,points,owner,focus,glow,mystery,occupied,st,active}=cell;
  const corner=tile.type==='corner';
  const seal=!mystery && seals[tile.type];
  const floor=corner?'#513947':seal?seal[0]:'#392955';
  const edge=focus?'#fff6cb':active || glow || corner ? gold : owner?.color || '#686383';
  if(layer===0) {
    g.lineJoin='round';
    g.save();
    g.translate(0,10);
    fill(g,'#100d20',points);
    stroke(g,'#09081a',2,points);
    g.translate(0,-3);
    fill(g,owner?.color || '#363049',points);
    g.restore();
    fill(g,focus || active ? '#755335' : floor,points);
    if(glow) fill(g,'#f6b44766',points);
    // A single lit bevel separates adjacent stones without a second colour code.
    path(g,points);
    g.save();
    g.clip();
    g.translate(0,2);
    stroke(g,'#ffffff14',3,points);
    g.restore();
    stroke(g,edge,focus||active||owner||glow?2.5:1,points);
    if(active || focus) {
      g.shadowColor=gold;
      g.shadowBlur=7;
      stroke(g,light,1.25,points);
    }
    return;
  }
  if(layer!==1 || occupied)return;
  if(owner && tile.type==='dungeon' && !mystery) {
    g.translate(0,4);
    g.scale(.73,.73);
    fortress(g,st.level,owner.color,time);
  } else if(seal) {
    g.translate(0,-2);
    paintSeal(g,tile.type);
  } else {
    g.translate(0,corner?2:6);
    if(!corner)g.scale(.74,.74);
    paintLandmark(g,mystery?{sprite:'tile_mystery'}:tile,time);
  }
}

export function paintTile(g, cell, layer, time, drawChar) {
  const { tile, st, x, y, k, points, tilt, dir, mystery, owner, occupied, focus, glow } = cell;
  const theme = tile.type === 'corner' ? 'corner' : colors[tile.group] ? tile.group : 'special';
  const t = time + tile.index * 0.79;
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  if (!cell.detail && (!cell.focus && !cell.active || layer===0 || mystery || tile.type==='corner')) {
    overviewTile(g,cell,layer,t);
    g.restore();
    return;
  }
  if (layer === 0) {
    slab(g, tile, points, theme, tilt, dir);
    if (focus || glow || owner || mystery) {
      const c = focus ? '#fff3b9' : glow ? '#ffdb48' : owner?.color || '#ff88f3';
      g.globalAlpha = focus || owner || mystery ? 1 : Math.min(1, glow * 1.6);
      if (glow || focus) fill(g, '#ffb0356e', points);
      stroke(g, c, focus || glow ? 2.5 : 1.7, points);
    }
  } else if (layer === 1) {
    if (owner) {
      const fx = dir * 18;
      box(g, ink, fx - 1, -29, 3, 30);
      box(g, gold, fx, -30, 1, 30);
      g.save();
      g.translate(fx, -29);
      g.scale(dir, 1);
      const dy = 1.8 * Math.sin(time * 5 + tile.index);
      const flag = [
        [0, 0],
        [14, dy],
        [11, 5 + dy],
        [14, 10 + dy],
        [0, 10]
      ];
      fill(g, owner.color, flag);
      stroke(g, ink, 1, flag);
      jewel(g, 0, 0, 2, gold);
      if (st.metrics?.fullSet) {
        for (const a of [2, 6, 10]) box(g, light, a, -6, 2, 5);
        box(g, gold, 2, -3, 10, 3);
      }
      g.restore();
      for (let j = 0; j < st.level; j++) jewel(g, fx + dir * 6, -14 + j * 5, 2.6, gold);
    }
    if (owner && tile.type === 'dungeon') {
      g.save();
      if(occupied) { g.translate(-dir*12,-4); g.scale(.72,.72); }
      fortress(g,st.level,owner.color,t);
      g.restore();
    } else if (!occupied) {
      if (tile.type === 'dungeon' || tile.type === 'companion') {
        const large = /dragon|hydra|golem|troll|minotaur|treant/.test(tile.sprite);
        drawChar(g, tile.sprite, {
          x: 0,
          y: 4,
          t,
          face: dir === 1 ? -1 : 1,
          scale: (large ? 0.82 : 0.96) * (cell.side ? 0.86 : 1)
        });
      } else paintLandmark(g, tile, t);
    }
    if(cell.rise>0 && cell.rise<1) {
      g.globalAlpha=Math.sin(Math.PI*cell.rise);
      for(let j=0;j<12;j++){
        const u=(cell.rise+j*.34)%1;
        jewel(g,22*Math.sin(j*13),-4-44*u,1.5+Math.sin(u*3),j%2?gold:light);
      }
      g.globalAlpha=1;
    }
    if (mystery && tile.subtype !== 'mystery') {
      const xx = owner ? -dir * 14 : dir * 15,
        yy = -23 + Math.sin(t * 4) * 2;
      jewel(g, xx, yy, 8, '#ac38d6');
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = 'bold 12px Arial';
      g.fillStyle = 'white';
      g.fillText('?', xx, yy);
    }
  } else {
    const foe = tile.type === 'dungeon';
    const reward = tile.type === 'item' || tile.type === 'companion';
    const text = foe
      ? String(st?.metrics?.monsterPower ?? tile.monster.level)
      : reward
        ? '+' + (st?.metrics?.combatProvided ?? tile.combatBonus)
        : { start: 'BAŞLA', jail: 'HAPİS', tavern: 'HAN', gotojail: 'PUSU' }[tile.subtype] || '';
    if (text) {
      const w = foe ? 14 : reward ? 11 : 19;
      const accent = foe ? '#ff9880' : reward ? '#82ffc0' : gold;
      const p = [
        [-w + 3, -7],
        [w - 3, -7],
        [w, -4],
        [w, 4],
        [w - 3, 7],
        [-w + 3, 7],
        [-w, 4],
        [-w, -4]
      ];
      g.translate(cell.side ? -dir * 22 : 0, cell.side ? 5 : 15);
      fill(g, foe ? '#381b32' : reward ? '#102838' : ink, p);
      stroke(g, accent, 1, p);
      if (foe) {
        box(g, accent, -10, -4, 7, 6);
        box(g, accent, -9, 2, 5, 2);
        box(g, ink, -9, -2, 2, 2);
        box(g, ink, -6, -2, 2, 2);
      }
      g.fillStyle = reward ? accent : '#fff3cc';
      g.font = 'bold ' + (foe || reward ? 11 : 9) + 'px Arial';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, foe ? 4 : 0, 0.7, w * 2 - (foe ? 12 : 4));
    }
  }
  g.restore();
}

// A jewelled brass surround, with dark gaps between the segments.
export function rim(g, x, y, w, h) {
  g.save();
  g.translate(x, y);
  const k = w / 220;
  for (const [color, offset, width] of [
    [ink, 4, 5],
    [brass, 3, 3],
    [gold, 1, 1],
    ['#6f4561', -1, 1]
  ]) {
    g.beginPath();
    g.ellipse(0, 0, w + offset * k, h + offset * k, 0, 0, 2 * Math.PI);
    g.strokeStyle = color;
    g.lineWidth = k * width;
    g.stroke();
  }
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16;
    const px = Math.cos(a) * (w + 2 * k),
      py = Math.sin(a) * (h + 2 * k);
    if (i % 8 === 0) jewel(g, px, py, 6 * k, '#74dbff');
    else box(g, i % 2 ? brass : light, px - k, py - k, 2 * k, 2 * k);
  }
  g.restore();
}

export function routeArrow(g, x, y, angle, k, large = false) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.scale(k, k);
  const pts = large
    ? [
        [0, 0],
        [-8, -9],
        [0, -6],
        [8, -9]
      ]
    : [
        [6, 0],
        [-2, -4],
        [0, 0],
        [-2, 4]
      ];
  stroke(g, '#472136', 3, pts);
  fill(g, large ? '#fff095' : '#fffcd8', pts);
  g.restore();
}

export function locationSign(g, text, x, y, px) {
  g.save();
  g.translate(x, y);
  g.font = '700 ' + Math.round(px) + 'px "Chakra Petch", sans-serif';
  const w = Math.ceil(g.measureText(text).width / 2) + 20,
    h = px * 0.86;
  const p = [
    [-w - 9, 0],
    [-w, -h],
    [w, -h],
    [w + 9, 0],
    [w, h],
    [-w, h]
  ];
  stroke(g, ink, 6, p);
  fill(g, '#21172f', p);
  stroke(g, '#dc9b55', 1.6, p);
  for (const dx of [10 - w, w - 10]) jewel(g, dx, 0, 4, gold);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#ffe4a4';
  g.fillText(text, 0, 0.6);
  g.restore();
}

// The five silhouettes share a gate, so even the smallest keep reads as a claimed dungeon.
export function fortress(g, level, color, time) {
  const royal = level === 5, trim = royal ? gold : silver;
  oval(g, '#12091e88', 0, 1, 20, 5);
  plinth(g, 0, 3, 32, royal ? gold : stone);
  function tower(x, base, w, h, roof) {
    const y = base-h, l = x-w/2;
    box(g, ink, l-1,y-1,w+2,h+2);
    box(g, '#484466', l,y,w,h);
    box(g, '#8a91b7', l,y,w*.57,h);
    box(g, '#d4d7ec', l,y,1,h);
    for (let i=4; i<h; i+=5) {
      box(g,'#26223c85',l,y+i,w,1);
      box(g,'#26223c85',l+((i%3)+1)*w/4,y+i-3,1,3);
    }
    for (let i=5; i<h-2; i+=8) {
      box(g,ink,x-2,y+i-1,4,6);
      box(g,'#ff7c28',x-1,y+i,2,4);
      box(g,light,x-1,y+i,2,2);
    }
    box(g,ink,l-2,y-1,w+4,5);
    box(g,trim,l-1,y,w+2,2);
    if (roof) {
      for(let i=0; i<=w/2+1; i++) {
        const a=w/2+1-i;
        box(g,ink,x-a-1,y-2*i-3,a*2+3,3);
        box(g,color,x-a,y-2*i-2,a*2+1,2);
        box(g,'#250c3680',x,y-2*i-2,a+1,2);
        box(g,'#ffffff99',x-a,y-2*i-2,1,1);
      }
      if(royal) jewel(g,x,y-w-4,2,gold);
    } else for (let i=l; i<l+w; i+=5) {
      box(g,ink,i-1,y-5,5,5);
      box(g,trim,i,y-4,3,4);
    }
  }
  if(level>1) tower(0,-6,12,level*3+7,level>=4);
  if(level>=3) for(const d of [-1,1]) tower(12*d,0,8,level*3+4,level>=4);
  tower(0,0,18,level>1?13:10,false);
  box(g,ink,-5,-8,10,9);
  box(g,ink,-3,-10,6,3);
  for(let i=-3;i<=3;i+=3) box(g,brass,i,-7,1,7);
  box(g,gold,-4,-6,8,1);
  jewel(g,0,level>1?-13:-10,3,color);
  for(const d of [-1,1]) flame(g,7*d,-5,time+d,.46);
}

export function flame(g,x,y,t,k) {
  g.save();
  g.translate(x,y);
  g.scale(k,k);
  const wind=Math.sin(t*8)*2;
  halo(g,0,-4,13,'#ff671e');
  for(let j=0;j<3;j++){
    const w=4-j, h=12-j*3+2*Math.cos(t*13+j);
    fill(g,['#ff4718','#ffac21','#fff3ab'][j], [[-w,0],[-w,-h*.55],[0,-h*.42],[wind,-h],[w,-h*.43],[w,0],[0,2]]);
    const u=(t*1.1+j/3)%1;
    box(g,gold,Math.sin(j*8+t*3)*4+u*3,-8-13*u,2-u,2-u);
  }
  g.restore();
}

// Follow the outside of the board, including bends between members of a set.
export function paintSets(g,cells,time) {
  const sets=new Map(), pathCells=[];
  for (const c of cells) {
    pathCells[c.tile.index]=c;
    if(!c.st?.metrics?.fullSet || !c.owner) continue;
    const key=c.tile.group;
    if(!sets.has(key)) sets.set(key,[]);
    sets.get(key).push(c.tile.index);
  }
  if(!sets.size) return;
  g.save();
  for(const [group,ids] of sets){
    ids.sort((a,b)=>a-b);
    const c=colors[group][1], start=ids[0], end=ids.at(-1);
    const pts=pathCells.slice(start,end+1).map(({x,y,k,points,tile})=>{
      const side=Math.floor(tile.index/(cells.length/4));
      const a=points[(2+side)%4], b=points[(3+side)%4];
      const offset=k*(group==='black' ? .86 : .68);
      return [x+(a[0]+b[0])*offset,y+(a[1]+b[1])*offset];
    });
    const k=pathCells[start].k;
    g.beginPath();
    for(const [x,y] of pts) g.lineTo(x,y);
    g.lineJoin='round';
    g.lineWidth=k*4; g.strokeStyle=ink;g.stroke();
    g.lineWidth=k*2; g.strokeStyle=c;g.stroke();
    g.setLineDash([6*k,20*k]);g.lineDashOffset=-time*24*k;
    g.lineWidth=k; g.strokeStyle=light;g.stroke();g.setLineDash([]);
    for(const i of ids) {
      const [x,y]=pts[i-start];
      halo(g,x,y,9*k,c);
      jewel(g,x,y,4*k,c);
    }
  }
  g.restore();
}
