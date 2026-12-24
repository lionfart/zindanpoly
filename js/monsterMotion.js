import {hydraMouth} from './monsterArt.js';
// Choreography is cosmetic. Which units are hit, and when, comes from the combat round.
const melee = (style,name,color,arc=0) => ({style,name,color,arc,close:true});
const cast = (style,name,color,arc=0) => ({style,name,color,arc,close:false});
export const monsterSprite = fight => fight.mode==='final_boss' ? 'monster_elder_dragon' : fight.monster.sprite;
const signatures = {
  monster_elder_dragon:cast('royalFire','Taç Ateşi','#ffae39',4),
  monster_rat: melee('gnaw','Taç Dişi','#ffb448',8),
  monster_slime: cast('acid','Asit Yağmuru','#87fc42',4),
  monster_mushroom: cast('spores','Spor Patlaması','#ff9d60',11),
  monster_kobold: cast('trap','Çifte Kapan','#84ebff',3),
  monster_goblin: melee('flurry','Cep Kesen','#d5ff61',4),
  monster_wolf: melee('moon','Ay Pençesi','#8faaff',16),
  monster_orc: melee('quake','Yarma Darbesi','#ff8429',14),
  monster_skeleton: melee('legion','Lejyon Hamlesi','#ffda7d',2),
  monster_witch: cast('hex','Bataklık Laneti','#a6ff57',7),
  monster_wraith: melee('reap','Ruh Hasadı','#69f9ff',6),
  monster_mummy: cast('sand','Kum Mezar','#ffca59',0),
  monster_spider: cast('web','Zehir Ağı','#ef8bff',5),
  monster_treant: cast('roots','Kök Kapanı','#a0f25e',0),
  monster_troll: melee('glacier','Buz Kıran','#67e5ff',21),
  monster_hydra: cast('storm','Üçlü Yıldırım','#65eeff',3),
  monster_minotaur: melee('charge','Labirent Hücumu','#ffa14b',2),
  monster_vampire: melee('bats','Gece Ziyafeti','#fa396a',13),
  monster_golem: melee('magma','Lav Yumruğu','#ff592e',8),
  monster_demon: melee('rift','Cehennem Yarığı','#ff7033',16),
  monster_dark_knight: melee('eclipse','Tutulma','#ff3a60',6),
  monster_lich: cast('souls','Ruh Sürüsü','#7effbe',9),
  monster_dragon: cast('breath','Ejder Nefesi','#ff762e',0)
};
const second = {
  monster_elder_dragon:cast('starfall','Yıldız Çöküşü','#ffb852',10),
  monster_demon: melee('inferno','Alev Dalgası','#ffb326',23),
  monster_dark_knight: melee('judgment','Kara Hüküm','#b48aff',20),
  monster_lich: cast('void','Hiçlik Girdabı','#c989ff',14),
  monster_dragon: cast('sunfire','Kor Güneş','#ffcb30',4)
};

export function signature(sprite,fx){
  return (fx==='heavy'||fx==='drain') && second[sprite] || signatures[sprite];
}

const tau=Math.PI*2;
const clamp=t=>Math.min(1,Math.max(0,t));
const mix=(a,b,t)=>a+(b-a)*t;
const ease=t=>{t=clamp(t);return t*t*(3-2*t);};

// Changes of height come from the legs and the jump arc. Swing angles are relative to the wrist.
export function monsterPose(m,p,t,contact) {
  const {style,signature:s,dir,travel,origin}=m;
  const wind=p.windup, hit=p.strike;
  const out=ease((t-.19)/(contact-.21)), back=ease((t-.58)/.42);
  const lunge=out-back;
  const jump=Math.sin(Math.PI*out);
  const heavy=['quake','glacier','magma','rift','inferno','judgment'].includes(style);
  p.x=origin+dir*(lunge*travel-wind*(heavy?7:4));
  if(m.split){
    // Keep a double attacker close between the two hits, even when the second target changes.
    const mid=m.midpoint;
    if(m.first) p.x+=back*(mid-origin);
    else p.x+=(1-out)*(mid-origin);
  }
  p.lift=s.arc*(jump+(m.close ? .3 : .58)*Math.sin(Math.PI*back));
  if (!m.close) p.lift+=s.arc*.42*lunge;
  p.lean=.09*lunge-.12*wind;
  p.trail=m.close?jump:0;
  if(heavy){
    p.angle=-1.26*wind+1.67*hit+.34*back*hit;
    p.duck=wind*5+hit*3;
    p.lean=.16*lunge-.17*wind;
  }
  switch(style){
    case 'gnaw': p.lean=-.15*jump+.18*wind;break;
    case 'moon': p.lean=(m.first?-.22:.12)*jump-.13*wind;break;
    case 'flurry': p.angle=(m.first?1.77:1.06)*hit-.81*wind;p.duck=hit*(m.first?3:6);break;
    case 'legion': p.angle=1.49*hit-.4*wind;p.handX=hit*9;p.handY=-hit*5;break;
    case 'charge': p.angle=-.95*lunge;p.lean=.39*lunge-.08*wind;p.duck=6*lunge;break;
    case 'reap': p.angle=-1.45*wind+1.58*hit; p.lift+=5*hit;break;
    case 'bats': p.lean=.25*lunge;p.lift+=6*lunge;break;
    case 'eclipse': p.angle=1.21*hit-1.28*wind;p.duck=5*wind;break;
    case 'roots': p.lean=.17*lunge-.15*wind;break;
    case 'acid': p.lean=-.14*wind+.28*lunge;break;
    case 'spores': p.lean=.14*Math.sin(t*tau)*lunge;break;
    case 'trap': p.angle=1.83*hit-.41*wind;p.handY=-5*hit;break;
    case 'web': p.lean=-.16*wind+.22*hit;break;
    case 'hex': p.angle=.94*hit-.51*wind;p.handX=4*hit;break;
    case 'sand': p.angle=.41*hit-.92*wind;p.handY=-10*hit;break;
    case 'souls':case 'void': p.angle=(style==='void'?1.05:.55)*hit-.44*wind;break;
    case 'storm': p.lean=-.14*wind+.16*hit;break;
    case 'royalFire':p.lean=-.12*wind+.12*hit;break;
    case 'starfall':p.lean=-.22*wind-.06*hit;p.lift+=7*lunge;break;
    case 'breath':case 'sunfire':p.lean=(style==='sunfire' ? .15 : .08)*hit-.11*wind;break;
  }
  p.knee=p.lift*.35;
  return p;
}

function line(g,c,w,...coords){
  g.beginPath();
  for(let i=0;i<coords.length;i+=2)g.lineTo(coords[i],coords[i+1]);
  g.strokeStyle=c;g.lineWidth=w;g.stroke();
}
function shard(g,c,x,y,dx,dy,w){
  const len=Math.max(1,Math.hypot(dx,dy)),a=w*dy/len,b=w*dx/len;
  g.beginPath();g.moveTo(x-a,y+b);g.lineTo(x+dx,y+dy);g.lineTo(x+a,y-b);g.closePath();
  g.fillStyle=c;g.fill();
}
function dot(g,c,x,y,w=3){
  g.fillStyle=c;g.fillRect(Math.round(x-w/2),Math.round(y-w/2),w,w);
}
function arc(g,c,x,y,r,w,sy=1,start=0,end=tau){
  g.beginPath();g.ellipse(x,y,r,r*sy,0,start,end);g.strokeStyle=c;g.lineWidth=w;g.stroke();
}
function bat(g,x,y,t,c){
  const h=7*Math.sin(t*28);
  dot(g,'#280e39',x,y,5);
  for(const d of [-1,1]){
    shard(g,'#4b153f',x+d*2,y,9*d,h,4);
    line(g,c,1,x,y-2,x+10*d,y+h);
  }
}
function skull(g,x,y,c) {
  dot(g,c,x,y,10);dot(g,c,x,y+5,6);
  for(const d of [-1,1])dot(g,'#260d3f',x+d*2,y+1,3);
}
const white='#fff8ce';
// Effects are computed in stage units with the origin on the floor. Each hit retains its actual target.
export function monsterEffect(g,m,t,p,contact) {
  const {color:c,style,dir:d,scale:k}=m;
  const f=ease((t-.18)/(contact-.18)), v=clamp((t-contact)/.46);
  const arriving=t>=contact;
  const age=clamp((t-.15)/.74);
  const hand=p.x+d*k*10, floor=-p.lift*k-(m.hover||0);
  g.save();
  g.lineCap='round';g.lineJoin='round';
  if(t<contact && m.close) {
    for(let i=0;i<4;i++){
      const y=floor-8-i*8;
      line(g,c,1.5,p.x-d*6,y,p.x-d*(7+p.trail*(18+i*5)),y+3);
    }
  }
  if(style==='bats'||style==='eclipse'){
    for(let i=0;i<5;i++){
      const x=p.x+Math.cos(t*10+i*5)*25,y=floor-25+18*Math.sin(t*8+i*5);
      if(style==='bats')bat(g,x,y,t+i,c);
      else shard(g,'#ab2353',x,y,-d*18,9,3);
    }
  }
  if(style==='charge'||style==='magma'){
    for(let i=0;i<7;i++){
      const a=(t*3+i*.21)%1;
      dot(g,i%2?c:'#b6805c',p.x-d*(12+a*40),-2-11*Math.sin(a*Math.PI),5-3*a);
    }
  }
  for(let n=0;n<m.targets.length;n++){
    const x=m.targets[n], y=-(m.heights?.[n]||m.height);
    const r=6+v*27, from=hand, sx=mix(from,x,f);
    const sy=mix(floor-26,y,f);
    g.save();
    g.globalAlpha*=1-v*v;
    switch(style){
      case 'gnaw':
        if(t>.28) for(const a of [-1,1]){
          const gap=5+15*(1-f)+v*16;
          arc(g,c,x,y+a*gap,15,2,.58,a>0?0:Math.PI,a>0?Math.PI:tau);
          for(let j=-1;j<=1;j++)shard(g,white,x+j*9,y+a*(gap+5),0,-a*10,3);
        }
        break;
      case 'flurry':
        if(t>.3){
          const q=m.first?1:-1;
          shard(g,c,x-d*23,y+q*14,d*53*f,-q*31*f,5);
          if(arriving)for(let j=0;j<4;j++)arc(g,'#ffbd39',x+Math.sin(11*j)*v*27,y-23*Math.sin(v*3)+6*j,4,2,.9);
        }
        break;
      case 'moon':
        if(t>.28)for(let i=-1;i<=1;i++){
          const a=m.first?0:Math.PI;
          arc(g,c,x+i*6,y,20+v*9,3,.85,a-.9,a-.89+f*2.55);
          arc(g,white,x+i*6,y,19+v*9,1,.85,a-.9,a-.89+f*2.55);
        }
        break;
      case 'legion':
        for(const j of [-1,0,1]){
          const a=mix(hand,x+d*13,f);
          line(g,j?c:white,2,hand-d*8,y+j*14,a,y+j*7);
          shard(g,white,a,y+j*7,10*d,0,3);
        }
        break;
      case 'charge':
        if(arriving)for(const j of [-1,1]){
          shard(g,'#c97835',x-14*j,y+18,28*j,-35-v*16,6);
          shard(g,white,x-14*j,y+18,28*j,-35-v*16,2);
          arc(g,c,x,-3,12+1.8*r,2,.18);
        }
        break;
      case 'reap':case 'bats':{
        if(t>.29)arc(g,c,x,y,19+v*12,4,.86,-2,-1.98+4*f);
        if(arriving && m.drain)for(let i=0;i<5;i++){
          const q=clamp(v*1.38-i*.085),u=mix(x,p.x,q),w=y-20*Math.sin(Math.PI*q)+Math.sin(9*i)*7;
          if(style==='bats')bat(g,u,w,t+i,c);
          else {dot(g,c,u,w,6);dot(g,white,u,w,2);}
        }
        break;
      }
      case 'quake':case 'glacier':case 'magma':case 'rift':case 'inferno':case 'judgment':{
        if(!arriving)break;
        const cold=style==='glacier',blade=style==='judgment';
        const molten=['rift','inferno','magma'].includes(style);
        arc(g,c,x,-2,r*1.48,2,.17);
        for(let j=-2;j<=2;j++){
          const a=x+j*(8+v*9), h=(1-Math.abs(j)*.17)*(14+Math.sin(Math.PI*v)*(blade?58:cold?42:molten?39:20));
          if(style==='quake'){
            line(g,'#391b22',4,x,0,a,-3,a+6,1,a+j*7,3);
            dot(g,'#b6816d',a,-h,6);dot(g,c,a,-h-3,3);
          }else if(blade){
            line(g,c,3,a,-h,a,-6);line(g,white,2,a-5,-h+9,a+5,-h+9);
            shard(g,c,a,-10,0,9,4);
          }else{
            const tilt=cold?j*5:Math.sin(t*39+j)*7;
            shard(g,cold?'#448ceb':'#de251c',a,0,tilt,-h,8);
            shard(g,c,a,0,tilt,-h*.84,6);
            shard(g,white,a,0,tilt,-h*.56,2);
            if(style==='magma')dot(g,'#432839',a,-h,6);
          }
        }
        if(style==='rift'){
          line(g,'#60122d',7,x-15,y+18,x+4,y-5,x,y-4,x+23,y-39);
          line(g,white,2,x-15,y+18,x+4,y-5,x,y-4,x+23,y-39);
        }
        if(style==='inferno') for(let i=0;i<3;i++){
          const a=i*tau/3+t*11;
          arc(g,'#ff6125',x,y,17+r*.65,5,1,a,a+1.9);
          arc(g,white,x,y,16+r*.65,1.5,1,a,a+1.9);
        }
        break;
      }
      case 'eclipse':
        if(t>.24){
          arc(g,c,x,y,24+v*13,4,.95,0,Math.max(.01,f)*tau);
          shard(g,white,x-29,y+21,60*f,-48*f,3);
          shard(g,'#ff255b',x+18,y+23,-43*f,-56*f,3);
        }
        break;

      case 'acid':
        for(let i=-1;i<=1;i++){
          const a=mix(p.x+d*8,x+i*9,f)+v*i*22;
          const b=mix(floor-15,y,f)-(20+7*i)*Math.sin(Math.PI*f)+v*24;
          dot(g,'#12753c',a,b,11);dot(g,c,a,b,8);dot(g,white,a-2,b-2,3);
          if(arriving)arc(g,c,x+i*8,-2,r*.66,2,.2);
        }
        break;
      case 'spores':
        for(let i=0;i<16;i++){
          const a=i*2.4+t*6,spread=(9+i*.88)*(f+v);
          const bx=mix(p.x,x,f)+Math.cos(a)*spread,by=mix(floor-34,y,f)+Math.sin(a)*spread-15*age;
          dot(g,i%2?'#ff606e':c,bx,by,5);dot(g,white,bx,by-1,2);
        }
        break;
      case 'trap':{
        const radius=17+v*6;
        if(!arriving)line(g,'#a76e4f',2,hand,floor-19,sx,-3);
        for(let a of [-1,1]){

          line(g,'#4f7897',5,sx,-1,sx+a*radius,-4,sx+a*radius*(1-f*.83),-22*f);
          for(let i=0;i<3;i++)shard(g,white,sx+a*(radius-4*i*f),-4-5*i*f,-a*6,-5,3);
          dot(g,c,sx+a*radius,-3,5);
        }
        break;
      }
      case 'hex': {
        const a=mix(p.x+d*18*k,x,f),b=mix(floor-24*k,y,f)-14*Math.sin(Math.PI*f);
        for(let i=0;i<5;i++){
          const ang=t*8+i*tau/5, rad=9+10*v;
          line(g,'#dc83ff',2,a+Math.cos(ang)*rad,b+Math.sin(ang)*rad,
            a+Math.cos(ang+2.51)*rad,b+Math.sin(ang+2.51)*rad);
        }
        arc(g,c,a,b,10+v*11,2);skull(g,a,b,c);break;
      }
      case 'sand':
        for(let i=0;i<6;i++){
          const rad=(9+i*2)*(.3+.7*f);
          const z=-i*7*f-v*14, a=t*15+i;
          arc(g,i%2?c:white,sx,z,rad,3,.22,a,a+4.3);
          dot(g,'#46f3ff',sx+rad*Math.cos(a),z,3);
        }
        break;
      case 'web':{
        const cy=mix(floor-15,y,f),size=4+f*17+v*11;
        if(!arriving)line(g,'#efe5ff',2,p.x+12*d,floor-16,sx,cy);
        for(let i=0;i<8;i++){
          const a=tau*i/8+t;
          line(g,'#ebe6ff',1,sx,cy,sx+Math.cos(a)*size,cy+Math.sin(a)*size);
          for(const r of [size*.44,size*.88])line(g,c,1.6,sx+Math.cos(a)*r,cy+Math.sin(a)*r,sx+Math.cos(a+tau/8)*r,cy+Math.sin(a+tau/8)*r);
        }
        break;
      }
      case 'roots':
        for(let i=0;i<7;i++){
          const a=mix(hand,x,i/7),h=Math.max(0,f-i/8)*14;
          shard(g,'#a65732',a,0,-d*5,-h,4);
        }
        if(t>.34)for(const dir of [-1,1]){
          const h=(f-.45)*68+v*12;
          line(g,'#693827',7,x+dir*10,0,x+dir*16,-h*.55,x-dir*6,-h);
          line(g,c,2,x+dir*8,0,x+dir*14,-h*.55,x-dir*6,-h);
          shard(g,'#54e467',x+dir*14,-h*.55,dir*11,-7,4);
        }
        break;
      case 'storm':
        for(let i=0;i<3;i++){
          const [startX,startY]=hydraMouth(i,m.clock||0,p,d,k);
          const endX=mix(startX,x+(i-1)*6,f),endY=mix(startY,y,f);
          const a=mix(startX,endX,.42)+Math.sin(66*t+i)*6,b=mix(startY,endY,.42)+i*6;
          for(const [w,col] of [[4,'#365af1'],[1.6,i===1?white:c]])
            line(g,col,w,startX,startY,a,b,a-d*6,b+4,endX,endY);
          dot(g,white,endX,endY,5);
        }
        break;
      case 'souls':case 'void':{
        const hole=style==='void';
        if(hole){
          dot(g,'#20122f',sx,sy,16);
          for(let j=0;j<3;j++)arc(g,j===1?'#45fdd8':c,sx,sy,10+j*4,2,.9,j+t*11,j+t*11+4.8);
        }
        for(let j=0;j<3;j++){
          const q=hole&&arriving?v:0,a=t*9+tau*j/3;
          const bx=mix(sx,p.x,q)+Math.cos(a)*16,by=mix(sy,floor-32,q)+Math.sin(a)*14;
          shard(g,'#543e98',bx,by,-d*18,Math.sin(a)*8,5);
          skull(g,bx,by,j%2?c:'#ceffef');
        }
        break;
      }
      case 'starfall':{
        const b=mix(-102,y,f),a=x+29*d*(f-1);
        if(!arriving){
          shard(g,'#c448ed',a,b,-d*19,-57,11);
          shard(g,white,a,b,-d*16,-47,5);
          dot(g,c,a,b,16);dot(g,white,a,b,10);
        }
        for(let j=0;j<8;j++){
          const angle=j*tau/8+t*4;
          const u=Math.cos(angle),w=Math.sin(angle);
          shard(g,j%2?'#ff583d':white,a,b,u*r*1.6,w*r*1.6,4);
        }
        arc(g,c,x,0,16+v*29,2,.18);
        if(arriving)arc(g,'#ff7c3a',x,y,r,3);
        break;
      }
      case 'sunfire':
        if(t<contact){
          const a=mix(p.x+d*k*30,x,f),b=mix(floor-29*k,y,f)-Math.sin(Math.PI*f)*18;
          dot(g,'#ff5b1f',a,b,20);dot(g,white,a,b,12);arc(g,c,a,b,13,2);
        }else for(let i=0;i<12;i++){
          const a=i*tau/12+t;
          shard(g,i%2?c:'#ff5821',x,y,Math.cos(a)*r*1.65,Math.sin(a)*r*1.65,5);
        }
        break;
    }
    g.restore();
  }
  g.restore();
}
