// Pixel art in rig space. The feet are at y=0 and all equipment is drawn relative to the wrist.
const ink = '#191329', gold = '#f1b84d', gleam = '#fff3ba', brass = '#99522f';
const STEEL = ['#586384', '#d8efff', '#2b2748'];
let [iron, pearl, shadow] = STEEL;
// Draw with another metal: costumes also dye the armour. Sprites are baked synchronously, so this is safe.
export function forged(metal, draw) {
  if (!metal) return draw();
  [iron, pearl, shadow] = metal;
  try { return draw(); } finally { [iron, pearl, shadow] = STEEL; }
}
const styles = {
  // cloth, highlight, shadow, edging, gem, skin, hair, hair sheen
  warrior: ['#bc2435','#ff5440','#5a1835',gold,'#ff9349','#ffbd85','#672f32','#c5592b'],
  mage: ['#4333a2','#7262ef','#21184f',gold,'#4cdfff','#ffcca0','#a3313b','#ff8351'],
  rogue: ['#0b686d','#1bbda3','#16354a','#62e7b8','#93ffe0','#d89264','#18233b','#3c526c'],
  paladin: ['#2955aa','#4cafff','#192956',gold,'#72edff','#dc895d','#f5c259','#fff4aa'],
  necromancer: ['#58288b','#a252d9','#231944','#c696ff','#b4ff63','#beafc7','#47395d','#aa86ba'],
  ranger: ['#37613d','#80ba4f','#153637','#f9c461','#c8ff7b','#e5a16f','#7d3525','#ea7438'],
  druid: ['#087052','#41c472','#123640','#d89c49','#91ffab','#bc714c','#adc9de','#fff3db'],
  bard: ['#b51f69','#ff6092','#4c1d55',gold,'#68faff','#f4ad74','#55233f','#b44940']
};

// Cut facets and bright edges are baked once. Use integer coordinates for small detail.
export function brush(pb) {
  const poly = (c,...xy) => {
    for (let j=2;j<xy.length-2;j+=2) pb.tri(xy[0],xy[1],xy[j],xy[j+1],xy[j+2],xy[j+3],c);
  };
  const line = (c,...xy) => {
    for (let j=0;j<xy.length-2;j+=2) pb.line(xy[j],xy[j+1],xy[j+2],xy[j+3],c);
  };
  const gem = (x,y,c,r=3) => {
    poly(ink,x-r-1,y,x,y-r-1,x+r+1,y,x,y+r+1);
    poly(c,x-r,y,x,y-r,x+r,y,x,y+r);
    pb.rect(x-1,y-2,1,2,'#ffffff');
  };
  return {poly,line,gem};
}

function cloak(pb,p) {
  const {poly,line}=brush(pb);
  const [c,hi,lo,trim] = p.palette;
  const short = ['rogue','ranger','bard'].includes(p.id);
  const hem = short ? -11 : -4;
  poly(lo, -7,-31, 6,-29, 2,hem-4, -12,hem, -20,hem-4, -16,-17);
  poly(c, -8,-30, -1,-25, -10,hem-3, -19,hem-5, -15,-18);
  poly(lo, -5,-27, -11,hem-4, -15,hem-5);
  poly(hi, -10,-28, -12,-19, -18,hem-6);
  line(trim,-19,hem-5,-11,hem-2,-6,hem-4);
  if (p.id==='rogue') {
    poly(c,-6,-32,-22,-26,-31,-30,-25,-23,-11,-22);
    line(hi,-10,-30,-22,-26,-29,-29);
  }
  if (p.id==='ranger') {
    pb.line(-11,-19,-18,-35,'#672b20',6);
    for(let j=0;j<3;j++){
      const x=-23+j*3;
      pb.line(-15+j,-30,x,-44,gleam);
      poly('#fc5f39',x,-45,x+3,-43,x+4,-39,x,-41);
    }
    pb.line(-20,-34,-15,-36,gold,2);
  }
}

function costume(pb,p) {
  const {poly,line,gem}=brush(pb);
  const [c,hi,lo,trim,jewel]=p.palette;
  const plate=p.id==='warrior'||p.id==='paladin';
  const light=p.id==='paladin'?gleam:pearl;
  if (p.robe) {
    poly(lo,-7,-19,8,-19,13,-2,4,0,-11,-2);
    poly(c,-6,-17,4,-17,-1,-4,-11,-3);
    poly(hi,-7,-16,-3,-17,-9,-4);
    poly(ink,2,-14,7,-15,6,-3,1,-2);
    poly(c,7,-15,12,-3,7,-3);
    line(trim,-10,-4,-1,-3,4,-13,9,-3,11,-4);
    line(hi,-6,-8,-4,-11,-4,-8);
  } else {
    poly(lo,-8,-18,8,-18,10,-10,1,-7,-10,-10);
    poly(c,-4,-16,6,-17,4,-8,1,-5,-3,-8);
    line(trim,-3,-10,1,-7,4,-10);
  }
  poly(plate?iron:lo,-9,-30,9,-30,8,-13,-7,-13);
  poly(plate?'#9db1cc':c,-5,-27,9,-26,6,-17,-3,-18);
  poly(plate?light:hi,-3,-25,8,-25,3,-21);
  line(ink,-5,-24,1,-20,8,-23);
  line(trim,-5,-25,1,-21,8,-24);
  pb.rect(-7,-18,15,4,'#462134');
  pb.rect(-6,-18,14,1,'#be7340');
  pb.srect(0,-18,5,4,trim);
  pb.rect(1,-17,3,2,ink);
  // Mantle, collar and overlapping pauldrons
  poly(lo,-12,-30,-5,-33,8,-32,10,-27,2,-23,-10,-26);
  line(hi,-10,-31,-1,-28,8,-30);
  line(trim,-9,-28,0,-25,8,-28);
  if(plate){
    poly(shadow,-15,-22,-12,-29,-5,-30,-2,-24,-5,-20,-13,-20);
    poly(iron,-14,-23,-12,-28,-6,-29,-3,-24,-7,-22);
    poly(light,-13,-25,-10,-28,-5,-28,-8,-25);
    line(trim,-14,-23,-6,-22,-3,-24);
  }else{
    poly(c,-14,-22,-10,-29,-6,-30,-5,-23,-9,-19);
    line(hi,-13,-24,-10,-28,-7,-28);
    line(trim,-13,-22,-10,-21,-6,-23);
  }
  gem(1,-25,jewel,3);
}

function shield(pb,p) {
  const {poly,line,gem}=brush(pb);
  const holy=p.id==='paladin';
  poly(ink,-20,-25,-12,-28,-4,-24,-4,-14,-12,-6,-19,-13);
  poly(brass,-19,-24,-12,-27,-5,-24,-5,-14,-12,-7,-18,-13);
  poly(gold,-18,-24,-12,-26,-6,-24,-6,-15,-12,-8,-18,-14);
  poly(holy?pearl:'#274584',-17,-23,-12,-25,-7,-23,-7,-15,-12,-10,-17,-15);
  poly(holy?'#87a6d8':'#16214b',-12,-25,-7,-23,-7,-15,-12,-10);
  line(gleam,-18,-19,-18,-24,-12,-26,-7,-24);
  poly(holy?brass:gold,-16,-19,-13,-20,-12,-23,-11,-20,-8,-19,-11,-18,-12,-12,-13,-18);
  gem(-12,-19,holy?'#5adfff':'#ff5732',2);
}

function feather(pb,x,y,mid,hi) {
  const {poly,line}=brush(pb);
  poly(mid,x,y,x-5,y-10,x-14,y-13,x-21,y-12,x-16,y-7,x-8,y-7);
  poly(hi,x-4,y-6,x-13,y-12,x-20,y-12,x-13,y-9);
  line(gleam,x,y,x-7,y-8,x-16,y-11);
  line(ink,x-9,y-7,x-12,y-9);
}

function face(pb,p) {
  const {poly,line,gem}=brush(pb);
  const [c,hi,lo,trim,jewel,skin,hair,hairHi]=p.palette;
  const id=p.id;
  const ghost=id==='necromancer', mask=id==='rogue';
  const long=['mage','paladin','druid','bard'].includes(id);
  const base=ghost?'#463360':mask?'#46314a':'#974746';
  pb.sell(0,-41,12,12,hair,{spec:false});
  if (long) {
    poly(hair,-12,-44,-6,-41,-4,-28,-14,-24,-11,-32);
    poly(hairHi,-10,-41,-7,-34,-11,-28);
    line(hairHi,-12,-35,-13,-30,-15,-28);
  }
  poly(base,-7,-46,11,-45,11,-36,7,-31,-1,-31,-7,-36);
  poly(ghost||mask?ink:skin,-4,-44,11,-44,11,-36,7,-32,0,-32,-4,-36);
  if(!ghost && !mask){
    poly('#c6694a',-6,-44,10,-44,11,-41,-3,-40);
    pb.rect(4,-37,2,1,'#ffe0ab');
    pb.rect(3,-35,3,1,'#853841');
    pb.rect(-4,-36,3,1,'#d46754');
    poly(hair,-8,-48,4,-47,-3,-40,-4,-42,-6,-35);
    line(hairHi,-6,-44,-7,-39);
  }
  if(id==='warrior'){
    // Crested sallet with a stepped brow and cheek plates.
    feather(pb,-3,-51,'#bf1e35','#ff6843');
    pb.sell(0,-44,13,11,iron,{clip:(x,y)=>y<-43});
    poly('#a4bad6',-12,-45,-9,-51,-2,-55,6,-53,12,-45);
    poly(pearl,-10,-48,-7,-52,0,-54,-3,-50);
    poly(shadow,-13,-45,2,-43,13,-45,12,-41,3,-40,-9,-41);
    line(gold,-12,-46,2,-44,12,-46);
    poly(iron,-13,-45,-6,-43,-5,-35,-1,-32,-8,-31,-12,-35);
    poly(pearl,-11,-42,-7,-42,-7,-35,-9,-37);
    line(gold,0,-54,1,-46,3,-42,4,-46,3,-53);
    gem(-10,-43,gold,2);
    pb.line(8,-37,7,-34,'#a34637');
  } else if(id==='mage'){
    poly(lo,-16,-46,-8,-52,-7,-63,0,-68,10,-49,18,-46,8,-42,-7,-43);
    poly(c,-11,-49,-6,-63,0,-68,5,-55,10,-48);
    poly(hi,-9,-50,-6,-62,-1,-65,-4,-55);
    poly(c,0,-68,-8,-67,-17,-60,-7,-61);
    line(hi,-15,-62,-8,-67,0,-68);
    gem(-16,-59,jewel,2);
    pb.line(-10,-52,8,-53,brass,3);
    line(gold,-10,-53,7,-54);
    poly(hi,-19,-47,-9,-50,10,-51,19,-47,4,-46);
    line(gold,-18,-46,4,-45,18,-47);
    gem(1,-52,jewel,4);
    pb.rect(-2,-60,3,1,gleam);pb.rect(-1,-61,1,3,gleam);
    line(trim,-8,-38,-9,-33);gem(-9,-32,jewel,2);
  } else if(mask||ghost){
    poly(lo,-16,-34,-13,-49,-3,-57,7,-53,14,-43,11,-41,3,-46,-5,-42,-5,-32);
    poly(c,-14,-40,-11,-49,-4,-55,5,-52,10,-47,-3,-45);
    poly(hi,-12,-47,-5,-54,3,-52,-4,-51);
    line(trim,-10,-39,-5,-44,3,-47,12,-43);
    poly(lo,-8,-36,3,-37,12,-37,10,-31,3,-28,-7,-30);
    line(c,-6,-35,2,-33,11,-36);
    if(mask){
      line(hi,-7,-33,1,-30,9,-32);
      gem(-10,-37,gold,2);
    }else{
      for(const d of [-1,1]){
        pb.line(8*d,-50,14*d,-53,'#ac826f',4);
        pb.line(14*d,-53,15*d,-59,'#ffdeaa',3);
        line(gleam,8*d,-51,13*d,-54,15*d,-61);
      }
      gem(2,-50,jewel);
      pb.srect(-12,-35,7,6,'#ddc9a3');pb.rect(-11,-33,2,2,ink);pb.rect(-8,-33,2,2,ink);
      pb.rect(-11,-29,4,2,gleam);
    }
  } else if(id==='paladin'){
    poly('#c26727',-9,-43,-2,-54,8,-52,12,-45,8,-43);
    poly(hairHi,-8,-47,-3,-53,6,-52,1,-49);
    for(const d of [-1,1]){
      for(let j=0;j<3;j++){
        const x=(19-j*2)*d, y=-58+j*5;
        poly('#799bd2',7*d,-43,x,y,x,y+5,10*d,-39);
        poly('#f3ffff',8*d,-45,x,y,x,y+3);
      }
    }
    poly(brass,-11,-48,-1,-47,3,-54,6,-47,13,-49,10,-44,3,-42,-9,-44);
    line(gold,-11,-47,-1,-46,3,-53,6,-46,12,-48);
    gem(3,-46,jewel,3);
    line(gleam,-8,-41,-8,-33,-6,-31);
  } else if(id==='ranger'){
    poly(lo,-16,-44,-8,-55,11,-53,7,-48,16,-46,7,-43);
    poly(c,-13,-46,-7,-54,10,-53,2,-48);
    poly(hi,-12,-47,-6,-54,6,-53);
    line(gold,-10,-45,8,-48,15,-46);
    feather(pb,-7,-45,'#c83728','#ff9548');
    gem(-7,-45,gold,2);
    poly('#ba5141',-6,-38,-16,-43,-10,-36,-6,-35);
    line(skin,-6,-38,-15,-42,-9,-37);
    line('#954833',0,-36,-2,-34);
    pb.rect(-9,-36,2,3,gold);
  } else if(id==='druid'){
    for(const d of [-1,1]){
      pb.line(d*6,-46,d*15,-55,brass,4);
      pb.line(d*15,-54,d*13,-64,'#ce8f50',3);
      pb.line(d*12,-51,d*9,-60,'#e1a566',2);
      line(gleam,d*6,-47,d*14,-56,d*13,-64);
      line(gold,d*14,-55,d*19,-58,d*20,-62);
      poly(hi,d*7,-45,d*19,-51,d*15,-45);
      poly(c,d*4,-45,d*16,-46,d*10,-42);
    }
    line(gold,-9,-46,3,-44,11,-46);
    gem(3,-46,jewel,3);
    poly('#7292a7',-6,-37,1,-35,5,-36,11,-35,7,-27,1,-23,-5,-29);
    poly(hairHi,-4,-36,2,-34,9,-35,4,-29,1,-26);
    line(hair,0,-33,2,-30,3,-32);
    pb.rect(3,-35,3,1,'#684255');
  } else if(id==='bard'){
    pb.sell(0,-49,14,7,lo);
    pb.sell(3,-51,12,6,c);
    poly(hi,-8,-53,0,-57,9,-56,0,-53);
    line(gold,-11,-46,2,-44,13,-47);
    feather(pb,-5,-48,'#158da4','#68fcf5');
    gem(-5,-47,gold,3);
    pb.rect(-8,-36,2,4,gold);pb.rect(6,-36,2,1,'#832c35');
  }
}

export function heroGear(pb,x,y,p,bare){
  const {poly,line,gem}=brush(pb);
  const [,hi,lo,,jewel]=p.palette;
  switch(p.weapon){
    case 'sword':
    case 'dagger': {
      const l=p.weapon==='sword'?22:13;
      const edge=p.weapon==='sword'?pearl:'#67ffce';
      poly('#4774a0',x-2,y-3,x-2,y-l+4,x+1,y-l,x+3,y-l+4,x+3,y-3);
      poly(edge,x+1,y-l,x+3,y-l+4,x+3,y-3,x,y-3);
      line('#ffffff',x+1,y-l+1,x+1,y-5);
      line(gold,x-6,y-5,x-5,y-3,x+5,y-3,x+6,y-5);
      pb.rect(x-1,y,3,7,brass);
      gem(x,y-3,jewel);gem(x,y+6,gold,2);
      break;
    }
    case 'staff':
      pb.line(x,y+10,x+2,y-23,lo,4);
      line(gold,x-1,y+9,x+1,y-18);
      for(const d of [-1,1]){
        const xx=x+2+d*7;
        pb.line(x+2,y-16,xx,y-23,brass,3);
        line(gold,x+2,y-16,xx,y-22,xx,y-26);
        if(p.id==='druid') poly(hi,xx,y-22,xx+d*4,y-28,xx+d*5,y-24,xx,y-18);
        if(p.id==='necromancer') pb.line(xx,y-22,xx+d*2,y-31,gleam,2);
      }
      if(p.id==='mage') gem(x+2,y-32,gleam,2);
      gem(x+2,y-24,jewel,6);
      pb.rect(x+1,y-27,2,5,'#f8ffff');
      pb.rect(x,y-26,4,2,'#ffffff');
      break;
    case 'hammer':
      pb.line(x,y+7,x+1,y-19,brass,3);
      pb.srect(x-7,y-24,17,10,'#cf7b25');
      pb.srect(x-5,y-23,13,8,pearl);
      for(const dx of [-8,7]) pb.srect(x+dx,y-25,4,12,gold);
      line(gleam,x-6,y-24,x+9,y-24);
      gem(x+1,y-19,jewel,4);
      break;
    case 'bow':
      for(const d of [-1,1]){
        pb.line(x+1,y-4,x+8,y-4+7*d,'#713628',3);
        pb.line(x+8,y-4+7*d,x+5,y-4+13*d,gold,3);
        line(gleam,x+3,y-4,x+9,y-4+7*d,x+5,y-4+14*d);
      }
      gem(x+3,y-4,jewel,2);
      if(!bare){
        line('#ffeaca',x+5,y-17,x+5,y+9);
        line(gleam,x-5,y-4,x+14,y-4);
        poly(jewel,x+17,y-4,x+12,y-7,x+12,y-1);
      }
      break;
    case 'lute':
      pb.line(x-6,y+2,x+10,y-17,brass,5);
      pb.sell(x-5,y+2,8,8,'#b85325');
      pb.sell(x-4,y+1,6,6,'#fcbb56');
      pb.sell(x-3,y,3,3,ink);
      pb.srect(x+7,y-19,6,6,'#af4f28');
      for(const dx of [-1,1]) line(gleam,x-5+dx,y+4,x+9+dx,y-15);
      gem(x+11,y-18,jewel);
      break;
  }
}

// Costumes recolour cloth, trim and hair; the face stays the hero's own.
// cloth, highlight, shadow, edging, gem, (skin), hair, hair sheen
export const HERO_PALETTES = {
  night: ['#27315f','#5668b8','#131731','#8fb4ff','#6ff2ff',null,'#1b2140','#4d5fae'],
  frost: ['#a9cfee','#f2fbff','#5f8cbd','#4b9be0','#9ff4ff',null,'#dcedfb','#ffffff'],
  ember: ['#43191f','#a3352a','#210c13','#ff9a3c','#ffd35a',null,'#2c1017','#ff6a2a'],
  emerald: ['#0d7a50','#3bd394','#07382f','#ffe27a','#c8ff7b',null,'#2b4a2a','#7fc46a'],
  shadow: ['#30244c','#6a48a8','#160f27','#c98bff','#ff7ad9',null,'#1a1230','#59409a'],
  gold: ['#d0921f','#ffdf6b','#7e4711','#fff3ba','#ff4f78',null,'#fff0c0','#ffffff']
};
const METALS = {
  night: ['#3b4a86','#b9d2ff','#1a1d42'], frost: ['#8fb6da','#ffffff','#4a6f9e'], ember: ['#6a343c','#ffc38a','#2a1219'],
  emerald: ['#2f7d63','#d6ffe9','#123b33'], shadow: ['#54437e','#e3c9ff','#1d1433'], gold: ['#c08a2a','#fff3c4','#6a3d14']
};
export function heroDef(id,palette){
  const [c,hi,lo,trim,jewel,skin]=palette;
  const weapon={warrior:'sword',paladin:'hammer',rogue:'dagger',ranger:'bow',bard:'lute'}[id] || 'staff';
  const plate=id==='paladin'||id==='warrior';
  const glow=id==='necromancer'||id==='rogue';
  return ['hero_'+id, {
    id,palette,skin,rig:'humanoid',size:1,head:{cy:-40,rx:12,ry:11},
    body:{top:-28,w:17,h:14,col:c},sleeve:plate?iron:c,handCol:plate?iron:skin,
    legs:{col:plate?iron:lo,boot:plate?shadow:'#412335'},robe:weapon==='staff'?lo:null,
    eyes:{y:-40,col:lo,glow:glow?jewel:null,socket:glow},
    hand:[weapon==='staff'?14:weapon==='bow'?13:11,-19],weapon,orb:jewel,
    back:cloak,offhand:plate?shield:null,faceArt:face,torsoArt:costume
  }];
}
export const heroes = Object.fromEntries(Object.entries(styles).map(([id,palette])=>heroDef(id,palette)));
export function dressed(id,look){
  const base=styles[id],dye=HERO_PALETTES[look];
  if(!base || !dye)return null;
  const metal=METALS[look];
  return {...forged(metal,()=>heroDef(id,dye.map((c,i)=>c || base[i]))[1]),metal};
}


// The opposing party shares the same metal and gem highlights, with colder shadows.
export function enemyArmor(pb, p) {
  const {poly,line,gem}=brush(pb);
  const top=p.body.top;
  const cold=p.weapon==='club';
  const edge=cold?'#5edfff':gold;
  if (p.face!=='skull' && !p.robe) {
    poly('#54233b',-8,-16,8,-16,10,-9,1,-6,-8,-10);
    line('#bd573b',-7,-11,1,-8,7,-11);
    pb.line(-6,top+1,7,-16,'#421e2b',4);
    line('#e07b42',-6,top,8,-17);
    pb.rect(-7,-17,16,4,ink);
    pb.rect(-7,-17,16,1,brass);
    pb.srect(0,-17,5,4,edge);
    pb.rect(1,-16,3,2,ink);
    gem(0,top+5,edge,2);
  }
  if (p.robe) {
    line(edge,-8,top+1,2,top+6,7,top+1);
    line(edge,-8,-4,1,-2,9,-4);
    gem(2,top+5,'#83fc6d');
  } else {
    poly(shadow,-16,top+7,-13,top,-6,top-2,-3,top+6,-8,top+9);
    poly(iron,-15,top+6,-12,top,-7,top-1,-5,top+5);
    line(pearl,-14,top+4,-11,top,-7,top-1);
    line(edge,-15,top+6,-9,top+7,-4,top+5);
    if (p.size>1) {
      poly(pearl,-15,top+4,-19,top-2,-11,top+2);
      poly(pearl,-13,top,-14,top-6,-9,top);
    }
  }
}

export function enemyFace(pb,p) {
  const {poly,line,gem}=brush(pb);
  const y=p.head.cy;
  if(p.weapon==='axe'||p.weapon==='club'){
    const orc=p.skin==='#65a30d',cold=p.weapon==='club';
    if(orc||cold){
      const skin=cold?'#369ac0':'#467229';
      poly(skin,-11,y-1,-19,y-6,-13,y+3,-7,y+3);
      line(cold?pearl:'#baf05c',-18,y-5,-10,y-2);
      pb.rect(-14,y+1,2,4,gold);
      poly(skin,-5,y+4,12,y+3,13,y+8,8,y+11,-2,y+10);
      pb.rect(-3,y+5,15,2,ink);
      for(const x of [-3,9]) {
        poly(gleam,x,y+7,x-1,y+1,x+4,y+7);
        pb.rect(x,y+6,2,2,'#db9451');
      }
      line(ink,2,y+3,3,y+4,4,y+3);
    }
    if(orc){
      poly('#711c32',-10,y-9,-13,y-17,-4,y-14,-2,y-19,6,y-15,6,y-10);
      poly('#f04c29',-9,y-11,-12,y-16,-3,y-12,-1,y-17,4,y-12);
      pb.line(-11,y-6,10,y-6,'#582f35',3);
      line(gold,-11,y-7,10,y-7);
      gem(2,y-6,'#ff592c');
    }
    line('#823332',-8,y-4,-6,y+2,-4,y+4);
    line('#ffb289',-8,y-1,-6,y-2);
  } else if (p.weapon==='greatsword') {
    line(brass,-11,y-7,2,y-5,12,y-7);
    line(gold,-11,y-8,2,y-6,11,y-8);
    gem(1,y-7,'#ff532c');
    if (p.face==='none'){
      poly(iron,-10,y,-3,y+2,1,y+8,-6,y+6);
      line('#e46345',-10,y+1,-5,y+5);
      for(let i=1;i<9;i+=3) pb.rect(i,y+3,1,4,ink);
    }
  } else if(p.weapon==='dagger'||p.weapon==='spear'){
    pb.line(-9,y-5,9,y-5,'#952039',4);
    poly('#c53d2f',-10,y-4,-21,y-11,-13,y-4,-19,y-3);
    line('#ff7848',-9,y-7,7,y-7);
    pb.rect(-12,y,2,3,gold);
  } else if(p.face==='skull'){
    line('#775b60',-5,y-7,-2,y-5,-4,y-3);
    pb.rect(0,y+6,8,2,'#a9988f');
    for(let i=0;i<4;i++) pb.rect(i*2,y+5,1,2,gleam);
  } else if(p.weapon==='staff'){
    gem(0,y-10,'#b0ff40',4);
    line('#c079fa',-8,y-12,-4,y-23,-3,y-21);
  }
}

export function axe(pb,x,y) {
  const {poly,line,gem}=brush(pb);
  pb.line(x,y+7,x+1,y-24,'#562833',4);
  line('#ea8540',x,y+6,x+1,y-24);
  poly(shadow,x-5,y-20,x+3,y-20,x+12,y-25,x+15,y-16,x+11,y-7,x+5,y-12,x-6,y-12);
  poly(iron,x-4,y-19,x+6,y-19,x+11,y-23,x+13,y-15,x+10,y-9,x+5,y-13,x-4,y-13);
  poly(pearl,x+10,y-23,x+14,y-17,x+11,y-8,x+9,y-11,x+11,y-17);
  line('#ffcf97',x+5,y-18,x+8,y-17,x+7,y-14);
  gem(x+1,y-16,'#ff613e');
  pb.rect(x-2,y-6,5,2,gold);
}
