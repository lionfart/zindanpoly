// Art uses the same pixel grid and hand pivots as the heroes. Each independent layer is baked once.
import {brush, heroGear} from './heroArt.js';

const ink='#191329', gold='#ffbf50', ivory='#fff5ca', brass='#a45634', steel='#566386',
  pearl='#c2e6ff', ice='#64efff', mint='#95ffbe', navy='#252653', plum='#552874';

function mantle(b,p){
  const {line,poly}=brush(b);
  const [cloth,hi,lo]=p.palette;
  poly(lo,-4,-30,-15,-24,-21,-5,-10,-7,-5,-3,4,-11);
  poly(cloth,-6,-28,-14,-23,-19,-8,-13,-10,-9,-8);
  line(hi,-9,-26,-15,-13,-18,-10);
  line(gold,-21,-6,-12,-8,-6,-5);
  if(p.id==='elf'){
    b.line(-8,-15,-17,-35,'#744633',6);
    for(const j of [-2,2]){
      const x=-19+j;
      b.line(-13+j,-25,x,-42,ivory);
      poly(mint,x,-39,x-5,-42,x-3,-35,x+2,-34);
    }
    b.line(-20,-33,-14,-35,gold,2);
  }
  if(p.id==='merc'){
    poly('#9a233b',-7,-40,-26,-36,-32,-42,-29,-33,-12,-31);
    line('#ff7952',-11,-38,-25,-36,-30,-40);
  }
}

function costume(b,p) {
  const {line,poly,gem}=brush(b);
  const [cloth,hi,lo,edge,c]=p.palette;
  const w=p.id==='dwarf'?11:8;
  b.srect(-w,-28,w*2,17,cloth);
  b.rect(-5,-32,11,6,lo);
  poly(lo,-w,-16,0,-18,w,-16,w+2,-8,1,-6,-w,-10);
  line(edge,-w,-11,1,-7,w,-10);
  b.line(-6,-27,6,-17,ink,4);
  line(gold,-6,-28,7,-18);
  b.srect(-w,-16,w*2+1,4,'#542c34');
  b.srect(0,-16,5,4,gold);b.rect(1,-15,3,2,ink);
  if(p.id==='elf'){
    b.sell(-9,-25,6,5,'#337849');
    for(let i=0;i<3;i++)poly(i===1?c:hi,-6,-28+i*2,-15,-26+i*3,-13,-22+i*4,-8,-24+i*2);
    gem(1,-24,c,3);
  }else{
    for(let i=0;i<3;i++) {
      const y=-29+3*i;
      poly(i%2?steel:navy,-8,y,8,y,7,y+4,1,y+6,-6,y+3);
      line(i===2?edge:pearl,-8,y+1,1,y+5,7,y+3);
    }
    b.sell(-10,-25,7,6,steel);
    line(pearl,-16,-25,-11,-30,-6,-28);
    line(edge,-17,-24,-12,-20,-5,-22);gem(-11,-25,c,3);
    b.srect(-14,-19,6,7,lo);b.rect(-14,-15,6,2,edge);
  }
}

function face(b,p) {
  const {line,poly,gem}=brush(b);
  b.sell(2,-39,12,11,p.skin,{spec:false});
  b.rect(-4,-41,15,6,p.skin);
  b.rect(2,-34,4,1,'#96412f');
  switch(p.id){
    case 'dwarf':
      b.sell(1,-47,14,10,'#587495');
      b.srect(-13,-47,28,4,brass);
      b.rect(-13,-46,28,2,gold);
      b.srect(-1,-56,5,13,gold);
      gem(2,-48,'#ff6228',3);
      for(const d of [-1,1]){
        poly('#db864c',1+d*10,-50,1+d*17,-48,1+d*21,-54,1+d*19,-62,1+d*14,-55);
        line(ivory,1+d*11,-52,1+d*17,-51,1+d*20,-58);
        b.line(1+d*9,-40,1+d*8,-30,'#992e1b',5);
      }
      poly('#8a2c20',-10,-35,12,-34,12,-24,4,-18,-4,-21,-10,-26);
      for(let i=-2;i<=2;i++){
        const x=1+i*4;
        poly('#dd4b1b',x-3,-33,x+3,-33,x,-19-Math.abs(i)*3);
        line('#ff9d39',x-1,-31,x,-24-Math.abs(i)*2);
      }
      b.sell(3,-35,4,2.5,'#ee8252');
      b.rect(1,-32,5,1,ink);
      b.srect(0,-24,5,3,gold);break;
    case 'elf':
      poly('#f6b94e',-9,-29,-16,-19,-14,-47,0,-52,11,-49,14,-40,7,-45,-4,-42);
      poly('#115239',-14,-39,-22,-54,-6,-62,11,-55,15,-44,1,-50);
      poly('#2e9759',-19,-54,-6,-60,9,-55,11,-48,-4,-53);
      line(mint,-20,-54,-7,-61,5,-56);
      line(gold,-12,-47,-4,-52,11,-47,15,-43);
      gem(4,-49,mint,3);
      poly(p.skin,-7,-40,-24,-48,-17,-38,-9,-34);
      line('#c96452',-18,-43,-11,-38);
      b.srect(-13,-37,2,5,gold);
      for(let i=0;i<5;i++)b.sell(-8-i%2,-34+3*i,3,3,'#ffa537');
      b.srect(-11,-22,5,2,mint);
      poly(ivory,-1,-49,9,-46,4,-43,-6,-40);
      break;
    case 'merc':
      poly('#3a2334',-12,-35,-14,-51,-7,-49,-4,-57,1,-53,9,-57,15,-46,8,-44,-4,-43,-6,-34);
      line('#995347',-13,-50,-7,-47,-3,-54,0,-51,9,-55);
      b.srect(-12,-47,27,5,'#b6243e');
      b.rect(-12,-46,26,1,'#ff7b44');
      b.srect(-7,-47,5,5,gold);b.rect(-6,-46,3,3,steel);
      b.line(6,-43,9,-35,'#ce6c53');
      poly('#50303b',-9,-37,-2,-32,12,-34,9,-28,1,-27,-7,-30);
      b.rect(2,-33,5,2,'#f0986d');b.rect(-10,-35,2,4,gold);break;
  }
}

function gear(b,x,y,p,bare){
  const {line,poly,gem}=brush(b);
  if(p.id==='elf'){
    heroGear(b,x,y,p,bare);
    for(const d of [-1,1]) {
      poly('#218c64',x+6,y-4+d*9,x+13,y-4+d*15,x+7,y-4+d*4);
      line(mint,x+7,y-4+d*7,x+12,y-4+d*13);
    }
    return;
  }
  if(p.id==='dwarf'){
    b.line(x,y+7,x,y-23,'#6d3326',4);
    b.line(x,y+6,x,y-23,'#dc842e');
    for(const d of [-1,1]){
      poly(steel,x,y-19,x+12*d,y-24,x+14*d,y-17,x+11*d,y-9,x+3*d,y-13,x,y-13);
      line(pearl,x+11*d,y-23,x+13*d,y-17,x+10*d,y-10);
      line(gold,x+3*d,y-18,x+8*d,y-20,x+7*d,y-14);
    }
    gem(x,y-17,'#ff6619',4);
    b.srect(x-3,y-6,7,2,gold);
  }else{
    b.srect(x-1,y-10,3,17,brass);
    poly(steel,x-4,y-6,x-4,y-29,x+4,y-34,x+5,y-7);
    poly(pearl,x+1,y-7,x,y-28,x+4,y-34,x+5,y-7);
    line('#fff8df',x-4,y-29,x+4,y-34,x+5,y-8);
    b.rect(x-2,y-26,1,14,'#fe6744');
    b.srect(x-7,y-8,16,4,gold);gem(x,y-6,'#ff5544');
  }
}

function fighter(id,palette,weapon){
  return {id,rig:'humanoid',palette,size:id==='dwarf' ? .9 : 1,skin:palette[5],
    head:{cy:-40,rx:12,ry:11},eyes:{y:-40},body:{top:-27,col:palette[0]},
    legs:{col:palette[2],boot:'#472435'},sleeve:palette[0],hand:id==='dwarf'?[16,-16]:[id==='elf'?13:12,-19],
    faceArt:face,torsoArt:costume,gear,weapon,back:mantle};
}

export const companions={
  comp_dwarf:fighter('dwarf',['#a34e2a','#e37431','#492c46',gold,'#ff7628','#ffbe8b'],'axe'),
  comp_elf:fighter('elf',['#1f905b','#63de77','#133b38',gold,mint,'#ffcf98'],'bow'),
  comp_merc:fighter('merc',['#9c2839','#fc6543','#282137',gold,'#ff4734','#e79a69'],'greatsword'),
  comp_fox:{rig:'familiar',size:1.06},
  comp_wolfpup:{rig:'familiar',size:1.04},
  comp_imp:{rig:'familiar',size:1},
  comp_phoenix:{rig:'familiar',size:1.05},
  comp_spirit:{rig:'familiar',size:1}
};

function hound(PB,fox) {
  const body=new PB(),head=new PB(),tail=new PB(),jaw=new PB(),leg=new PB();
  const {poly,line,gem}=brush(head);
  const fur=fox?'#f15c20':'#52668e', mid=fox?'#ff9832':'#93b4dd', low=fox?'#91333c':navy;
  const accent=fox?gold:ice;
  body.sell(-3,-16,14,10,fur);
  body.ell(-1,-12,9,5,ivory);
  body.sell(-10,-13,7,7,fur);
  const t=brush(tail);
  t.poly(low,-10,-13,-23,-10,-32,-20,-32,-38,-26,-32,-20,-34,-12,-24);
  t.poly(fur,-12,-15,-23,-12,-30,-22,-31,-35,-22,-28,-19,-31,-15,-21);
  t.poly(mid,-16,-18,-25,-18,-30,-28,-21,-24);
  t.poly(fox?ivory:pearl,-32,-37,-25,-30,-20,-33,-17,-24,-21,-26,-23,-21,-30,-26);
  t.line(accent,-30,-34,-25,-27,-21,-29);
  if(!fox){
    t.poly(pearl,-26,-20,-33,-19,-29,-26,-27,-31,-19,-24);
    t.line(ice,-32,-20,-26,-25,-22,-22);
  }
  if(fox) {
    t.poly('#ff6e17',-28,-32,-28,-41,-23,-37,-23,-46,-18,-40,-20,-34);
    t.line(ivory,-24,-34,-22,-40,-21,-36);
  }
  for(const d of [-1,1]) {
    const x=9+d*8;
    poly(low,x-7,-30,x+d*6,-47,x+7,-30);
    poly(mid,x-5,-29,x+d*5,-45,x+5,-29);
    poly('#aa4360',x-3,-31,x+d*4,-41,x+3,-30);
  }
  head.sell(9,-25,14,12,fur,{spec:false});
  for(let j=0;j<3;j++){
    poly(j===2?ivory:mid,-2,-30+j*4,-12,-33+j*4,-5,-25+j*4,4,-22+j*4);
  }
  poly(ivory,4,-23,10,-19,17,-22,26,-20,23,-15,10,-14,3,-18);
  head.sell(24,-21,3,2,ink);
  line(ink,10,-16,23,-16);
  jaw.srect(10,-16,13,4,mid);jaw.rect(11,-16,10,2,'#b5374f');
  for(const x of [14,20])head.tri(x,-16,x+3,-16,x+2,-12,ivory);
  if(fox) {
    poly('#bf3130',6,-34,12,-30,8,-28,4,-27);
    gem(11,-32,gold,3);
    line(ivory,6,-25,0,-25,-4,-27);
    line(ivory,5,-23,0,-22);
  }else{
    poly(navy,-2,-25,-14,-22,-5,-20,-11,-15,2,-14);
    line(pearl,-9,-22,-2,-21,-6,-16,1,-17);
    poly(pearl,-2,-32,3,-39,11,-32,15,-35,13,-27,9,-30,4,-27);
    line(pearl,17,-30,21,-31,19,-28);
  }
  const band=fox?'#bf2030':'#126a85';
  if(!fox) {
    const scarf=brush(body);
    scarf.poly('#277ac1',-9,-21,-1,-15,7,-12,-3,-4);
    scarf.line(ice,-8,-18,-3,-6,5,-12);
  }
  body.line(-3,-22,5,-9,band,5);
  body.line(-4,-21,4,-9,gold);
  body.tri(-2,-19,-17,-23,-10,-17,band);
  brush(body).gem(4,-12,accent,3);
  leg.srect(-3,-11,6,10,low);
  leg.srect(-3,-11,4,7,fur);
  leg.srect(-3,-4,8,4,fox?'#4f2535':pearl);
  leg.rect(-2,-5,5,1,accent);
  return {body,head,tail,leg,jaw};
}

function imp(PB) {
  const body=new PB(),head=new PB(),wing=new PB(),claw=new PB(),tail=new PB();
  const {line,poly,gem}=brush(head);
  const a=brush(wing);
  a.poly('#401642',-5,-22,-16,-40,-33,-45,-30,-22,-22,-28,-17,-19,-10,-22);
  a.poly('#9d2865',-11,-26,-17,-37,-31,-42,-29,-26,-23,-30,-16,-23);
  for(const [x,y] of [[-30,-24],[-21,-28],[-16,-20]])a.line(plum,-30,-42,x,y);
  a.line('#e771d5',-6,-24,-16,-40,-31,-44);
  wing.tri(-30,-41,-34,-49,-27,-44,gold);
  const s=brush(tail);
  s.line('#d5399b',-3,-13,-16,-6,-23,-12,-21,-18);
  s.poly('#f04f9b',-26,-15,-21,-24,-17,-15);
  body.sell(0,-18,10,12,plum);
  body.srect(-6,-26,14,13,'#281933');
  body.line(-8,-25,2,-21,gold,2);
  body.line(2,-21,9,-26,gold,2);
  brush(body).gem(2,-21,'#f462cd');
  for(const x of [-6,6])body.tri(x-3,-11,x+4,-12,x,-3,'#7c3299');
  head.sell(2,-37,14,12,'#742ca1');
  for(const d of [-1,1]){
    const x=1+d*9;
    poly('#86295a',x-4,-45,x+3,-41,x+10*d,-50,x+10*d,-59,x+6*d,-51);
    line('#ffbd53',x,-45,x+7*d,-51,x+10*d,-58);
    head.line(x-1,-45,x+2,-44,gold,2);
    poly('#ca4797',x,-39,x+14*d,-43,x+5*d,-33);
  }
  head.ell(4,-36,11,7,ink);
  line('#c877ff',-9,-42,3,-39,14,-43);gem(3,-44,'#f64da3',3);
  head.rect(1,-31,8,2,'#e54578');
  for(const x of [1,7])head.tri(x,-31,x+2,-31,x,-27,ivory);
  claw.line(6,-20,13,-17,plum,5);claw.sell(14,-17,5,5,'#b445aa');
  for(let y=-21;y<=-13;y+=4)claw.tri(15,y,24,y-3,17,y+2,'#ffabeb');
  return {body,head,wing,claw,tail};
}

function phoenix(PB) {
  const body=new PB(),head=new PB(),wing=new PB(),tail=new PB();
  const {poly,line,gem}=brush(wing);
  for(let i=0;i<6;i++){
    const x=-32+i*2,y=-59+i*7;
    poly('#285bc9',-3,-25,x,y,x+1,y+9,-9,-16);
    poly(i%2?ice:pearl,-7,-24,x,y,x+3,y+9);
    line('#caffff',x,y,x+6,y+9);
  }
  poly('#399bea',-4,-22,-13,-21,-26,-38,-13,-31,-15,-38,-3,-31);
  line(gold,-23,-36,-11,-29,-5,-31);gem(-9,-26,ice,3);
  for(let i=0;i<3;i++){
    const x=-33+5*i,y=-2-6*i;
    tail.tri(-6,-28,x,y,4,-16,'#3861c8');
    tail.tri(-6,-23,x,y,-12,-14,ice);
    brush(tail).gem(x+2,y-1,ice,2);
  }
  body.sell(0,-22,11,13,'#388cdf');
  body.ell(4,-22,7,10,pearl);
  for(const x of [-4,3,9])body.tri(x-4,-24,x+4,-25,x,-12,'#e7fcff');
  body.line(-5,-30,5,-24,gold,2);brush(body).gem(5,-24,'#2764ee');
  head.sell(7,-37,11,10,'#409cd8');
  const h=brush(head);
  for(let i=0;i<3;i++){
    h.poly(i===1?ice:pearl,1,-40,-11+i*6,-53-i*3,8+i*2,-45,11,-40);
  }
  h.poly(pearl,-1,-39,13,-40,8,-32,0,-30);
  h.poly(gold,14,-38,26,-34,16,-31);
  h.line(ivory,15,-38,24,-35);
  h.line(navy,14,-34,22,-34);h.gem(6,-43,'#3d67ed',3);
  return {body,head,tail,wing};
}

function spirit(PB){
  const body=new PB(),head=new PB(),arm=new PB(),halo=new PB();
  const {line,poly,gem}=brush(body);
  poly('#42359a',-7,-32,8,-31,13,-11,7,-15,4,-6,-4,-12,-10,-5,-13,-16);
  poly('#837cf9',-6,-27,4,-30,7,-13,1,-9,-7,-18);
  line(ice,-8,-26,-4,-19,-5,-13,-10,-6);
  line(mint,8,-26,4,-17,6,-12);gem(1,-22,mint,4);
  head.sell(0,-38,15,14,'#6d6bd9');
  head.ell(1,-37,13,12,'#a4b6ff');
  head.ell(3,-36,11,9,'#172051');
  const h=brush(head);
  for(const d of [-1,1]){
    const x=d*12;
    h.poly(mint,x,-38,x+d*10,-51,x+d*7,-40,x+d*2,-34);
    h.line(gold,x,-40,x+d*3,-35,x,-30);
    head.rect(x,-33,2,8,ice);
  }
  h.line(ivory,-10,-45,2,-42,12,-46);h.gem(2,-45,ice);
  head.rect(3,-31,3,1,mint);
  arm.srect(8,-24,9,7,'#6662e4');arm.ell(17,-22,4,4,mint);
  halo.ell(0,-55,14,4,gold);halo.ell(0,-55,12,2,ink);
  halo.rect(-6,-58,11,1,ivory);brush(halo).gem(0,-52,ice);
  return {body,head,arm,halo};
}

export function buildFamiliar(PB,key){
  const layers=key==='comp_imp'?imp(PB):key==='comp_phoenix'?phoenix(PB):
    key==='comp_spirit'?spirit(PB):hound(PB,key==='comp_fox');
  return Object.fromEntries(Object.entries(layers).map(([id,b])=>[id,b.bake()]));
}

// The shadow and body transform have already been applied. Rotate around each joint, never the canvas centre.
export function drawFamiliar(g,key,L,ap,walk,t,flash,blit) {
  const hit=ap.strike, wind=ap.windup, stride=ap.stride||0;
  const beat=Math.sin(t*3.8);
  const blink=t%3.4<.10 && !ap.active;
  const paint=(layer,x=0,y=0,angle=0,dx=0,dy=0,sx=1,sy=1)=>{
    g.save();g.translate(x+dx,y+dy);g.rotate(angle);g.scale(sx,sy);g.translate(-x,-y);
    blit(g,layer,flash);g.restore();
  };
  const spark=(x,y,c,s=2)=>{
    g.fillStyle=c;g.fillRect(Math.round(x),Math.round(y),s,s);
  };
  if(L.leg){
    const fox=key==='comp_fox';
    const run=walk?Math.sin(t*12):0;
    paint(L.tail,-13,-15,.17*beat+.35*wind-.25*hit);
    if(fox){
      for(let i=0;i<5;i++){
        const f=(t*1.4+i*.2)%1;
        spark(-26+6*Math.sin(9*f+i),-34-16*f,i%2?gold:'#ff6236',2-f);
      }
    }
    for(const [i,x] of [-12,-6,3,8].entries()){
      const a=i%2?1:-1, dx=(run*3+stride)*a;
      paint(L.leg,0,-10,dx*.08,x+dx,-Math.max(0,a*run*3)-(ap.knee||0)*.22);
    }
    paint(L.body,0,-10,0,0,wind*2,1,1+.03*beat);
    g.save();g.translate(3*hit-2*wind,.7*beat+wind*3);
    paint(L.jaw,11,-15,.04+.45*wind+.28*(ap.trail||0));
    paint(L.head);
    spark(14,-25,ink,5);
    if(!blink){
      spark(15,-24,fox?gold:ice,3);spark(16,-24,ink,2);spark(15,-25,'white',1);
    }else {spark(14,-25,fox?'#f15c20':'#52668e',4);}
    g.restore();
    return;
  }
  if(key==='comp_spirit'){
    g.translate(0,-4+beat*1.8);
    for(let i=0;i<10;i++){
      const f=(i*.2+t*.8)%1;
      spark(-11+Math.sin(i*12+t*4)*7,-18+f*17,i%2?ice:'#a37bff',3-2*f);
    }
    paint(L.arm,0,-22,-.22*beat+.52*wind-.95*hit,0,0,-1);
    paint(L.body,0,-20,-.07*beat);
    paint(L.head,2,-35,.08*beat-.15*wind,0,-hit);
    for(const x of [-3,6]){
      spark(x,-38,ice,blink?2:4);spark(x+1,-38,'white',2);
    }
    paint(L.halo,0,-55,.12*beat,0,-3*hit-2*Math.sin(t*4.2));
    paint(L.arm,0,-22,.14*beat-.8*wind-.35*hit,hit*4);
    return;
  }
  const bird=key==='comp_phoenix';
  const wingBeat=Math.sin(t*(ap.active?15:bird?6:10));
  g.translate(0,-2+Math.round(2*wingBeat));
  paint(L.tail,-5,-17,.19*beat-.27*hit);
  const flap=.45*wingBeat+.45*wind-.65*hit;
  paint(L.wing,0,-24,-flap,0,0,-.76,.94);
  paint(L.body,0,-20,.04*beat);
  paint(L.wing,-5,-24,flap);
  if(!bird)paint(L.claw,5,-20,.26*beat,0,0,-1);
  g.save();g.translate((bird?6:2)*hit,2*wind+beat);
  paint(L.head);
  if(bird){
    spark(9,-39,navy,5);spark(10,-38,ice,3);spark(10,-39,'white',2);
    g.fillStyle=navy;g.fillRect(7,-40,5,1);
    for(let i=0;i<6;i++) {
      const f=(i*.37+t*.82)%1;
      spark(-9-f*24,-24+Math.sin(i*4+f*3)*12+f*16,i%2?ice:pearl,2-f);
    }
  }else{
    for(const x of [-3,6]){
      spark(x,-37,gold,blink?2:4);spark(x+1,-37,ivory,2);
    }
  }
  g.restore();
  if(!bird)paint(L.claw,6,-20,-.55*wind-.58*hit,hit*8);
}

// Highest combat bonus wins, with ties resolved in board order, as in GameEngine._makePet.
export function activeCompanion(state,tiles,owner){
  let best=null;
  for(const tile of tiles){
    if(tile.type!=='companion') continue;
    const property=state.boardState[tile.index];
    if(!property || property.ownerId!==owner) continue;
    const bonus=tile.combatBonus+(property.level-1)*(tile.upgradeCombatBonus||2);
    if(!best || bonus>best.bonus)best={tile,bonus};
  }
  return best;
}
