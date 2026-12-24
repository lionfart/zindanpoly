// Original dungeon sprites, assembled once in the same pixel space as the party.
import {brush} from './heroArt.js';

const ink='#180f28', steel='#536284', silver='#b8d2ec', bone='#fff2cc', gold='#ffbb48',
  copper='#ad572b', ember='#ff5726', blood='#9b193b', mint='#76ffce', ice='#66ebff', violet='#ad71ff';

function horn(b,x,y,d,h=12) {
  const {poly,line}=brush(b);
  poly('#bf8054',x-3,y,x+3,y+1,x+8*d,y-6,x+9*d,y-h,x+4*d,y-6);
  line(bone,x,y-2,x+6*d,y-6,x+9*d,y-h);
  b.line(x,y-1,x+4*d,y-5,'#ffe6af',3);
  b.line(x-2,y,x+2,y+1,gold,2);
}
function crown(b,x,y,c) {
  const {gem}=brush(b);
  for(let j=-1;j<=1;j++){
    const u=x+j*6,v=y-(j?8:11);
    b.tri(u-4,y,u+4,y,u+j*2,v,copper);
    b.tri(u-3,y,u+2,y,u+j*2,v,gold);
    b.rect(u+j*2-1,v,2,2,bone);
  }
  b.srect(x-8,y-2,17,4,gold);gem(x,y-1,c,3);
}
function tuft(b,x,y,r) {
  b.sell(x,y,r,r*.76,'#126643',{spec:false});
  b.sell(x-2,y-2,r*.68,r*.59,'#23934b',{spec:false});
  for(let i=0;i<6;i++) {
    const u=x+Math.floor(Math.cos(i*7)*r*.65);
    const v=y+Math.floor(Math.sin(i*7)*r*.46);
    b.tri(u-3,v,u+1,v+2,u+3,v-3,i%2?'#7ccf50':'#43ac45');
  }
  b.rect(x-3,y-4,3,1,'#d2f58b');
}
function rock(b,x,y,r) {
  const {poly,line}=brush(b);
  poly('#2d233c',x-r,y-3,x-3,y-r,x+r-2,y-r+2,x+r,y+3,x+3,y+r,x-r+2,y+r-2);
  poly('#624350',x-r,y-3,x-3,y-r,x+r-2,y-r+2,x+2,y,x-4,y+4);
  poly('#92605a',x-r,y-3,x-3,y-r,x+r-2,y-r+2,x-2,y-r+4);
  line('#f3a06b',x-r,y-3,x-3,y-r,x+2,y-r+1);
  line(ember,x-2,y+r-2,x+2,y+2,x+1,y,x+r-2,y-2);
  b.rect(x+1,y+1,2,2,gold);
}

function beast(PB,wolf) {
  const back=new PB(),b=new PB(),h=new PB(),jaw=new PB();
  const {poly,line,gem}=brush(h);
  const fur=wolf?'#354473':'#825869',pelt=wolf?'#818bce':'#ce8c79';
  if(wolf){
    const {poly,line}=brush(back);
    poly('#292049',-10,-11,-19,-10,-27,-16,-33,-34,-22,-28,-17,-21);
    poly('#6253a3',-11,-13,-22,-14,-29,-25,-26,-24,-32,-34,-21,-26);
    poly('#97b2ff',-21,-21,-29,-24,-33,-34,-23,-28,-27,-29);
    line(ice,-30,-32,-22,-26,-16,-18);
  } else {
    for(const [c,w] of [[ink,4],['#de7b91',2]]){
      back.line(-13,-12,-23,-6,c,w);back.line(-23,-6,-31,-10,c,w);
      back.line(-31,-10,-28,-17,c,w);back.line(-28,-17,-24,-15,c,w);
    }
  }
  b.sell(-3,-15,16,10,fur);
  b.ell(-2,-10,9,4,pelt);
  b.sell(-11,-12,7,7,fur);
  if(wolf){
    for(let j=0;j<4;j++){
      const y=-30+j*5;
      b.tri(-12,y-4,7,y-2,2,y+10,'#222046');
      b.tri(-10,y-3,5,y-2,1,y+5,j%2?'#6977b5':'#9999d9');
    }
    poly(fur,2,-23,2,-42,11,-30,17,-39,20,-23);
    poly('#b498e9',4,-29,4,-37,9,-29);
  }else{
    b.tri(-19,-11,-14,-25,4,-23,blood);
    b.line(-17,-13,-9,-22,gold,2);
    for(const x of [3,15]){
      h.sell(x,-28,7,7,fur);
      h.ell(x,-28,4,4,'#ff8c91');
    }
  }
  h.sell(10,-21,11,9,fur);
  poly(pelt,8,-19,17,-21,26,-18,24,-14,13,-13);
  poly(fur,10,-22,19,-22,25,-18,20,-17,12,-18);
  h.srect(22,-20,4,3,ink);
  line(ink,13,-15,23,-15);
  line(wolf?ice:gold,7,-26,14,-24,19,-26);
  if(!wolf){
    crown(h,9,-31,'#e5244a');
    for(const y of [-17,-15])line(bone,15,y,6,y+(y===-17?-1:3));
  }
  for(const x of wolf?[15,21]:[20,23]) h.tri(x-1,-15,x+2,-15,x,-10,bone);
  jaw.srect(12,-15,12,4,fur);jaw.rect(15,-15,7,1,'#ec6873');
  b.line(0,-24,7,-10,ink,5); b.line(0,-24,7,-10,gold,2);
  brush(b).gem(4,-15,wolf?ice:'#ff3752',3);
  return {body:b.bake(),head:h.bake(),back:back.bake(),jaw:jaw.bake()};
}

function slime(PB){
  const b=new PB();
  b.ell(0,-3,21,4,'#075644');
  for(const [x,y,r] of [[-14,-6,6],[13,-7,6],[1,-14,16]]) b.sell(x,y,r,r,'#0bb563',{spec:false});
  b.ell(0,-14,12,11,'#27e58e');
  b.ell(3,-12,10,8,'#087754');
  b.line(-13,-17,-8,-24,'#b5ffab',3);
  b.rect(-8,-26,7,2,'#efffc9');b.rect(-11,-19,3,3,'#ffffff');
  for(const [x,y] of [[6,-23],[-12,-10],[14,-9],[1,-31],[-4,-35]]){
    b.sell(x,y,2.6,2.6,'#a7ff4b');
    b.rect(x-1,y-2,2,1,bone);
  }
  for(const x of [-18,-9,8,14])b.rect(x,-3,5,1,'#7bfc68');
  b.rect(-3,-9,11,3,ink);
  for(const x of [-2,5]) b.tri(x,-9,x+3,-9,x+1,-5,bone);
  return {body:b.bake()};
}

function mushroom(PB){
  const b=new PB(),h=new PB();
  for(const x of [-6,5])b.srect(x-3,-8,7,8,'#7e414b');
  b.sell(1,-14,11,12,'#f8d282');
  for(const d of [-1,1]){
    b.line(7*d,-16,13*d,-9,'#d79053',5);
    b.sell(13*d,-9,4,4,bone);
    b.tri(d*2,-20,d*15,-20,d*10,-10,'#783065');
  }
  brush(b).gem(2,-6,'#ff8e43');
  h.sell(0,-23,21,6,'#98204c');
  h.sell(0,-28,19,13,'#d42f4f',{clip:(x,y)=>y<-22});
  h.ell(0,-22,19,5,'#e59848');
  for(let i=-4;i<=4;i++) h.line(2*i,-24,4*i,-21,bone,2);
  h.line(-18,-26,17,-26,'#ff7256',2);
  for(const [x,y,r] of [[-12,-31,4],[0,-37,3],[8,-31,4],[15,-29,2],[-3,-29,2]]){
    h.ell(x,y,r,r*.7,bone);h.rect(x-1,y,2,2,'#ffc86d');
  }
  for(const x of [-13,-6]) {
    h.srect(x,-43,3,9,bone); h.sell(x+1,-43,5,4,'#ad355f');h.rect(x-1,-46,3,2,bone);
  }
  return {body:b.bake(),head:h.bake()};
}

function spider(PB){
  const b=new PB(),h=new PB();
  b.sell(-9,-18,15,15,'#402059');
  b.sell(-12,-20,10,11,'#702b87',{spec:false});
  const {poly,line,gem}=brush(b);
  for(let i=0;i<3;i++)line('#c479ee',-22+i*4,-24-i*3,-17+i*4,-22-i*2,-19+i*4,-16-i*2);
  poly('#ff3952',-17,-25,-7,-25,-12,-19,-7,-13,-17,-13,-12,-19);
  gem(-12,-19,'#ff5834');
  h.sell(10,-15,11,9,'#502074');
  h.ell(13,-15,8,6,ink);
  crown(h,10,-23,'#fe3453');
  for(const [x,y] of [[7,-18],[11,-16],[16,-16],[18,-20],[11,-21],[5,-14]]) {
    h.sell(x,y,1.9,1.9,'#ff274b'); h.set(x,y-1,bone);
  }
  for(const x of [8,16])h.tri(x,-11,x+4,-12,x+3,-4,bone);
  return {body:b.bake(),head:h.bake()};
}

function guardian(PB,magma){
  const b=new PB(),back=new PB(),head=new PB();
  const {poly,gem,line}=brush(b);
  if(magma){
    for(const x of [-8,8]){
      b.srect(x-5,-18,10,18,'#352137');rock(b,x,-12,7);
      b.srect(x-6,-5,13,5,'#5f4251');b.rect(x-5,-4,9,1,ember);
    }
    b.srect(-15,-36,31,22,ember);
    for(const x of [-9,9])rock(b,x,-28,10);
    rock(b,0,-19,9);gem(1,-26,ember,8);gem(1,-26,gold,5);
    head.srect(-8,-48,18,13,'#302135');
    rock(head,1,-44,10);
    head.rect(-6,-42,15,5,ink);head.rect(-5,-41,13,2,ember);
    for(const x of [-6,6])head.tri(x-4,-47,x+3,-48,x*1.8,-56,'#553b4e');
    brush(head).line(ember,-3,-51,1,-47,0,-42);
  }else{
    for(const [x,y,r] of [[-12,-41,13],[3,-47,14],[14,-39,12],[-2,-38,14]])tuft(back,x,y,r);
    for(const d of [-1,1]){
      back.line(9*d,-43,19*d,-55,'#71442f',4);
      back.line(18*d,-54,24*d,-56,'#ca7435',2);
      back.line(17*d,-52,16*d,-61,'#84502c',3);
      tuft(back,23*d,-58,5);
    }
    poly('#703635',-12,-34,-5,-38,12,-34,9,-16,15,0,-14,0,-9,-16);
    for(let i=-2;i<=2;i++){
      const x=i*4;
      b.line(x,-32,x*.7,-13,'#9f4c28',3);
      b.line(x*.7,-13,x*1.9,-1,'#a95732',4);
      line('#e29748',x,-32,x*.7,-14,x*1.9,-2);
    }
    for(const x of [-4,5]){
      b.ell(x,-27,5,4,ink);
      b.line(x,-30,x*2,-34,'#c17b37',3);
      b.tri(x-4,-21,x+4,-22,x,-9,'#134d43');
      tuft(b,x,-19,4);
    }
    tuft(b,-9,-36,7);tuft(b,5,-36,6);
    gem(1,-13,'#a8ff59',4);
  }
  function arm(d){
    const a=new PB();
    if(magma) {
      a.line(d*14,-31,d*20,-13,'#f35423',9);
      rock(a,d*16,-32,10);rock(a,d*20,-14,10);
      for(let j=-1;j<=1;j++) a.srect(d*20+j*5-2,-15,4,8,'#614353');
    }else{
      a.line(d*9,-24,d*21,-17,'#512735',7);
      a.line(d*20,-18,d*26,-27,'#a25b30',6);
      a.line(d*10,-25,d*21,-19,'#edab52',2);
      for(let j=0;j<3;j++)a.line(d*25,-27,(21+j*5)*d,-34+j,'#b5753c',3);
      tuft(a,17*d,-22,8);
      tuft(a,28*d,-34,4);
    }
    return a.bake();
  }
  return {body:b.bake(),back:back.bake(),head:head.bake(),off:arm(-1),weapon:arm(1)};
}

// The renderer and the lightning paths share these neck pivots and mouth anchors.
const heads=[[-21,-42],[-3,-55],[16,-36]];
export function neckAngle(i,t,pose){
  return .063*Math.sin(t*2.7+i*2)-pose.windup*.22+pose.strike*[.12,.20,.4][i];
}
export function hydraMouth(i,t,pose,dir,scale){
  const [x,y]=heads[i],pivot=(i-1)*7,a=neckAngle(i,t,pose);
  const dx=x+13-pivot,dy=y+20;
  const u=pivot+Math.cos(a)*dx-Math.sin(a)*dy;
  const v=-18+Math.sin(a)*dx+Math.cos(a)*dy-Math.round(.6*Math.sin(t*2.6));
  const k=.62*1.4*scale;
  return [pose.x+dir*k*(Math.cos(pose.lean)*u-Math.sin(pose.lean)*v),
    -pose.lift*scale+k*(Math.sin(pose.lean)*u+Math.cos(pose.lean)*v)];
}
function hydra(PB){
  const b=new PB();
  for(let i=0;i<22;i++){
    const r=6-i*.2,x=-10-i,y=-12+6*Math.sin(i*.2);
    b.sell(x,y,r,r,'#235193',{spec:false});
    if(i%5===0)b.tri(x-4,y-r-5,x+2,y-r,x-3,y-r+2,ice);
  }
  b.sell(0,-13,19,12,'#1b529d');
  for(let i=0;i<5;i++)b.srect(-7+i,-22+i*4,19-i*2,3,i%2?'#55cbc8':'#91eed4');
  for(const x of [-12,13]) {
    b.sell(x,-7,6,6,'#284ab0');
    for(let i=0;i<3;i++)b.tri(x-3+i*3,-5,x-4+i*3,-1,x+i*3,-1,bone);
  }
  const necks=heads.map(([x,y],j)=>{
    const n=new PB(),root=(j-1)*7;
    for(let k=0;k<18;k++){
      const t=k/17,u=root+(x-root)*t-4*Math.sin(t*Math.PI),v=-18+(y+18)*t;
      n.ell(u,v,5,5,'#193868');n.ell(u+1,v,4,4,'#298eb4');
      if(k%3===0) {
        n.tri(u-4,v+2,u-9,v-4,u-3,v-2,ice);
        n.rect(u+1,v,3,1,'#acfff0');
      }
    }
    n.sell(x+1,y,8,7,j===1?'#2856aa':'#19799f');
    horn(n,x-2,y-4,-1,9);
    n.srect(x+4,y-1,10,6,'#49afb8');
    n.rect(x+4,y+2,10,2,ink);
    for(const i of [6,11])n.tri(x+i,y+2,x+i+2,y+2,x+i,y+6,bone);
    n.rect(x,y-3,6,3,ink);n.rect(x+2,y-2,3,2,gold);
    brush(n).line(ice,x-5,y-6,x+4,y-4,x+6,y-6);
    return n.bake();
  });
  return {body:b.bake(),necks};
}

export function creatureLayers(PB,key){
  switch(key){
    case 'monster_rat': return beast(PB,false);
    case 'monster_wolf': return beast(PB,true);
    case 'monster_slime': return slime(PB);
    case 'monster_mushroom': return mushroom(PB);
    case 'monster_spider': return spider(PB);
    case 'monster_treant': return guardian(PB,false);
    case 'monster_golem': return guardian(PB,true);
    case 'monster_hydra': return hydra(PB);
  }
}

export function spectral(b,h,w,lich) {
  const {gem,line,poly}=brush(b), edge=lich?gold:ice;
  poly('#1b163b',-9,-30,9,-30,15,-5,6,-12,3,-3,-4,-9,-16,-3);
  for(const d of [-1,1]){
    b.line(d*8,-32,d*4,-23,edge,2);
    line(lich?violet:ice,d*3,-22,d*5,-15,d*11,-8);
    poly(steel,d*5,-28,d*11,-34,d*19,-28,d*13,-23);
    b.tri(d*11,-31,d*13,-23,d*21,-37,lich?'#7733ad':'#495fa1');
    line(edge,d*8,-26,d*14,-24,d*20,-34);
    h.line(d*8,-45,d*11,-37,edge,2);
    h.line(d*11,-37,d*8,-30,edge);
    h.rect(d*10,-34,2,10,lich?gold:'#5ba5cb');
  }
  gem(0,-23,lich?mint:ice,4);
  if(lich){
    crown(h,1,-48,mint);
    h.rect(-3,-39,12,4,ink);
    h.rect(-1,-33,8,3,ink);
    for(let i=0;i<4;i++)h.rect(-1+i*2,-33,1,2,bone);
    for(const d of [-1,1]) horn(w,13+d*3,-41,d,12);
    brush(w).gem(13,-46,mint,5);
  }else{
    const art=brush(h);
    for(const d of [-1,1]) horn(h,d*8,-45,d,15);
    art.poly(steel,-9,-44,0,-51,11,-44,4,-40);
    art.gem(1,-45,ice);
    for(let x=-4;x<9;x+=3)h.rect(x,-34,1,4,steel);
    const sc=brush(w);
    sc.poly('#6b77aa',11,-47,16,-51,25,-49,32,-41,34,-31,26,-40,17,-43);
    sc.line(ice,13,-44,22,-43,28,-40,34,-31);sc.gem(14,-46,ice);
  }
}

// Helmets and facial detail follow the head joint. Cloaks and shields have their own pivots.
export function monsterHead(b,key,y){
  const {poly,gem,line}=brush(b);
  switch(key){
    case 'monster_kobold':
      horn(b,-6,y-5,-1,10);horn(b,6,y-6,1,9);
      b.srect(-10,y-10,21,5,'#864a39');
      for(const x of [-3,6]){
        b.sell(x,y-7,5,4,copper);b.sell(x,y-7,3,3,'#1596bb');
        b.line(x-2,y-6,x,y-9,bone);
      }
      b.sell(8,y+5,7,4,'#f09243');b.rect(11,y+3,3,2,ink);b.rect(4,y+6,10,1,ink);
      b.tri(6,y+6,9,y+6,7,y+9,bone);
      break;
    case 'monster_goblin':
      poly('#4e213a',-12,y-6,-14,y-13,-6,y-17,6,y-15,12,y-6);
      poly('#b72e42',-14,y-12,-6,y-17,7,y-13,11,y-7,-10,y-8);
      line('#ff8254',-13,y-12,-6,y-16,3,y-14);
      gem(2,y-7,gold);
      b.line(-10,y-10,8,y+2,ink,2);b.srect(-6,y-2,7,6,'#342033');
      b.tri(3,y+1,4,y+5,12,y+5,'#589129');
      for(const x of [0,7])b.tri(x,y+6,x+2,y+6,x,y+3,bone);
      b.rect(-15,y,2,4,gold);break;
    case 'monster_orc':
      for(const x of [-10,10]){
        b.line(x,y-8,x-1,y+4,steel,3);b.line(x-1,y-7,x-2,y+3,gold);
      }
      b.trap(3,y+7,17,11,5,steel);
      for(let j=-3;j<10;j+=4)b.srect(j,y+7,3,4,silver);
      b.rect(-5,y+9,17,1,'#494259');break;
    case 'monster_skeleton':
      b.sell(-1,y-8,12,6,steel);
      poly('#9e2544',-2,y-11,-12,y-13,-20,y-6,-17,y-18,-8,y-23,7,y-18,4,y-11);
      line('#ff5640',-19,y-11,-15,y-18,-8,y-21,4,y-17);
      b.srect(-11,y-8,24,4,copper);b.rect(-10,y-7,22,1,gold);
      b.srect(-10,y-5,4,12,steel);gem(2,y-6,ember);break;
    case 'monster_witch':
      poly('#51277a',-9,y-10,-5,y-24,6,y-30,16,y-22,5,y-23,8,y-11);
      line('#c790ff',-10,y-11,-5,y-24,6,y-30,15,y-23);
      line('#85ff77',-17,y-5,-6,y-6,9,y-6,18,y-8);
      b.line(-10,y-3,-15,y+10,'#793886',4);gem(-14,y+7,mint);
      for(const x of [-16,-11,9])b.rect(x,y-8,2,2,gold);
      b.rect(14,y-22,1,5,gold);gem(14,y-16,mint,2);break;
    case 'monster_mummy':
      for(const d of [-1,1]){
        b.trap(d*11,y-9,6,9,18,'#24458c');
        for(let i=-8;i<10;i+=4)b.srect(d*11-3,y+i,7,2,gold);
      }
      b.srect(-12,y-8,26,4,gold);gem(1,y-6,ice);
      b.sell(1,y-14,4,5,copper);b.srect(0,y-15,4,9,gold);b.rect(2,y-15,3,1,ink);
      b.srect(1,y+7,5,8,'#274788');b.rect(1,y+11,5,2,gold);break;
    case 'monster_troll':
      for(let i=-2;i<=2;i++){
        const x=i*5;
        poly('#3db0ec',x-4,y-8,x-2,y-14,x+2,y-20+i*i,x+3,y-8);
        line('#e4ffff',x-3,y-10,x+2,y-19+i*i,x+1,y-12);
        b.tri(x-1,y+8,x+3,y+8,x,y+15-i*i,'#e2ffff');
      }
      b.line(-7,y-5,0,y-2,bone,2);b.line(5,y-2,11,y-5,bone,2);break;
    case 'monster_minotaur':
      b.sell(-7,y-4,5,8,'#412338');
      for(const x of [-6,-2,2,6])b.tri(x-5,y-11,x+4,y-12,x,y-3,'#562337');
      for(const d of [-1,1]){
        b.line(10*d,y-6,15*d,y-11,gold,3);
        b.line(14*d,y-11,18*d,y-16,'#e7ad70',2);
      }
      b.sell(6,y+5,8,5,'#cd8454'); b.rect(2,y+4,2,2,ink);b.rect(9,y+4,2,2,ink);
      b.ell(6,y+10,4,4,gold);b.ell(6,y+10,2,2,ink);gem(1,y-9,ember);break;
    case 'monster_vampire':
      for(const d of [-1,1]){
        poly('#eed7df',10*d,y-2,17*d,y-6,12*d,y+3,9*d,y+4);
        b.rect(12*d,y+2,2,4,gold);
        b.line(d*6,y-6,d*10,y-2,'#695072',2);
      }
      poly('#1f1931',-12,y-3,-16,y-14,-9,y-12,-6,y-17,8,y-15,13,y-8,6,y-8,2,y-3);
      line('#6e4969',-13,y-11,-7,y-9,-4,y-14,7,y-13);
      b.rect(0,y+5,7,1,blood);for(const x of [0,5])b.tri(x,y+6,x+2,y+6,x+1,y+9,bone);break;
    case 'monster_demon':
      for(const d of [-1,1]){
        horn(b,8*d,y-6,d,18);
        b.line(d*9,y-9,d*13,y-14,ink,4);
        b.line(d*8,y-8,d*13,y-13,ember,2);
        line(gold,d*6,y+4,d*9,y+1,d*11,y+3);
      }
      poly('#52122e',-5,y+7,2,y+14,9,y+7);
      for(let i=0;i<4;i++)b.tri(i*3-2,y+4,i*3,y+4,i*3-1,y+8,bone);break;
    case 'monster_dark_knight':
      poly('#8b1434',-1,y-10,-9,y-19,-21,y-15,-26,y-7,-24,y-19,-10,y-24,3,y-20);
      line('#fa3456',-24,y-13,-20,y-19,-10,y-22,0,y-20);
      for(const d of [-1,1]){
        poly('#5d5f85',d*9,y-4,d*18,y-14,d*13,y+2,d*8,y+6);
        line(silver,d*10,y-4,d*17,y-12,d*13,y-3);
      }
      b.rect(-8,y-2,19,3,ink);b.rect(-6,y-1,15,1,'#ff354e');
      b.line(2,y-6,2,y+6,steel,2);gem(2,y-7,'#ff3459');break;
  }
}

export function monsterBody(b,key){
  const {poly,gem,line}=brush(b);
  if(key==='monster_mummy'){
    b.trap(0,-27,22,13,18,'#ebce92');
    for(let j=0;j<4;j++)b.line(-7,-26+j*4,7,-23+j*4,'#986941');
    for(let j=0;j<3;j++)line(j===1?ice:gold,-10,-28+j*2,1,-22+j*2,9,-28+j*2);
    gem(2,-20,ice);b.srect(-14,-26,6,14,gold);
  }else if(key==='monster_troll'){
    for(let i=0;i<6;i++) {
      const x=i*4-15; b.tri(x,-27,x+8,-26,x+4,-16-i%3,'#c7ecff');
      b.tri(x,-27,x+6,-27,x+1,-21,'#ffffff');
    }
    gem(-9,-23,ice);
  }else if(key==='monster_vampire'||key==='monster_witch'){
    const witch=key==='monster_witch';
    poly(witch?'#500e78':'#280e32',-15,-24,-9,-29,2,-25,8,-18,-6,-14,-16,-17);
    line(witch?mint:gold,-12,-27,-3,-19,3,-20);
    gem(0,-22,witch?mint:'#fa2140');
    if(witch){b.sell(-12,-15,4,5,'#51db60');b.rect(-14,-21,4,3,copper);}
    else b.tri(-2,-20,3,-20,0,-15,bone);
  }else if(['monster_demon','monster_dark_knight','monster_orc','monster_minotaur'].includes(key)){
    const red=key==='monster_demon', dark=key==='monster_dark_knight';
    const edge=red?ember:dark?'#fb285d':gold;
    for(let i=0;i<3;i++){
      const y=-26+i*4;
      poly(red?'#3d1c34':dark?'#282542':'#65413b',-9,y,1,y+2,10,y,7,y+4,1,y+6,-8,y+3);
      line(edge,-8,y+2,1,y+5,8,y+2);
    }
    b.sell(-11,-24,8,7,dark?steel:'#794245');gem(-11,-24,edge,4);
    for(let j=0;j<3;j++) b.tri(-16+4*j,-28,-11+4*j,-28,-21+6*j,-37,red?ember:bone);
    gem(1,-22,edge,3);
  }else if(key==='monster_goblin'||key==='monster_kobold'){
    b.srect(-15,-25,10,12,key==='monster_goblin'?'#b4542d':'#315374');
    b.rect(-14,-22,8,2,gold);gem(-10,-20,key==='monster_goblin'?gold:ice,2);
  }
}

export function monsterExtra(b,key){
  const {poly,line,gem}=brush(b);
  if(key==='monster_skeleton'||key==='monster_dark_knight'){
    const dark=key==='monster_dark_knight', edge=dark?'#ed2758':gold;
    poly(dark?steel:copper,-21,-24,-13,-29,-4,-24,-5,-11,-13,-5,-21,-12);
    poly(dark?'#231c35':'#8d283a',-19,-23,-13,-27,-6,-23,-7,-12,-13,-7,-19,-12);
    line(edge,-19,-23,-13,-27,-6,-23,-7,-12,-13,-7,-19,-12,-19,-23);
    b.srect(-14,-23,3,13,dark?steel:gold);gem(-13,-18,edge,4);
  }else if(key==='monster_goblin'){
    b.sell(-14,-13,7,8,'#99553c');b.srect(-17,-22,8,3,gold);
    b.line(-14,-19,-16,-9,'#ea9749',2);gem(-14,-13,gold,3);
  }else if(key==='monster_kobold'){
    b.line(-10,-17,-22,-12,copper,4);
    for(let i=0;i<4;i++)b.tri(-25+i*4,-14,-22+i*4,-13,-23+i*4,-19,silver);
    b.srect(-25,-14,16,4,steel);gem(-17,-12,ice);
  }else return false;
  return true;
}

export function monsterGear(b,key,x,y){
  const {poly,line,gem}=brush(b);
  if(key==='monster_troll'){
    poly('#237bb6',x-6,y-8,x-8,y-21,x,y-29,x+8,y-20,x+6,y-9);
    poly(ice,x-5,y-10,x-6,y-21,x,y-28,x+1,y-17,x+6,y-20,x+2,y-8);
    line(bone,x-6,y-15,x-6,y-21,x,y-28,x+2,y-16);
    b.srect(x-6,y-10,12,3,gold);
  }else if(key==='monster_dark_knight'||key==='monster_demon'){
    const dark=key==='monster_dark_knight', c=dark?'#ff255c':'#ff8326';
    poly('#2a1e3d',x-4,y-7,x-4,y-26,x,y-35,x+5,y-25,x+4,y-7);
    line(dark?silver:gold,x-4,y-7,x-4,y-26,x,y-35,x+5,y-25,x+4,y-7);
    line(c,x,y-30,x+2,y-19,x-1,y-21,x,y-8);
    for(const d of [-1,1])b.tri(x,y-5,x+d*8,y-11,x+d*6,y-4,dark?steel:ember);
    gem(x,y-6,c);
  }else if(key==='monster_minotaur'){
    poly(steel,x,y-21,x-9,y-26,x-11,y-17,x-9,y-9,x,y-13);
    line(gold,x-9,y-26,x-11,y-17,x-9,y-9);
  }else if(key==='monster_mummy'){
    b.line(x,y+9,x,y-20,gold,3);
    b.line(x,y-20,x+5,y-24,gold,3);b.line(x+5,y-24,x+10,y-18,gold,3);
    gem(x,y-14,ice);
  }else if(key==='monster_kobold'){
    b.tri(x-4,y-23,x+4,y-23,x,y-33,silver);gem(x,y-23,ice);
  }else if(key==='monster_goblin'||key==='monster_skeleton'){
    b.rect(x-5,y-6,11,2,gold);gem(x,y-5,key==='monster_goblin'?mint:ember,2);
  }else if(key==='monster_witch'){
    horn(b,x-1,y-20,-1,10);horn(b,x+4,y-20,1,11);
  }
}
