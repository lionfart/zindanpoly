import {relics,relicImage} from './relicArt.js';

const {PI,sin,cos}=Math;
const tau=2*PI;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>1-(1-clamp(t))**3;
const gold='#ffd35c',hot='#fffadc',dark='#1b1133';

// A short wind-up, contact at 38%, then release. All times are local to the cast.
function motion(type,t){
  const u=clamp(t/.38),v=clamp((t-.38)/.62),s=sin(PI*u),hit=sin(PI*v);
  const fade=1-ease(v),start=1-u;
  let x=0,y=0,angle=0,size=1;
  switch(type){
    case 'launch': y=8*s-36*v;angle=-.28*hit;break;
    case 'drop': y=-42*start+6*s-4*hit;break;
    case 'punch': x=-15*s+8*fade;y=-5*hit;size=1+.4*fade;break;
    case 'orbit': x=20*sin(tau*t);y=-10*cos(tau*t);angle=.4*sin(tau*t);break;
    case 'fold': size=1-.3*s+.22*hit;angle=.24*sin(2*tau*t);break;
    case 'ascend': y=22*start-20*v;size=1+hit*.2;break;
    case 'slash': angle=-1.7*start+.78*fade;x=-23*start+9*fade;y=-14*s;break;
    case 'soar': x=22*sin(tau*t);y=10*start-24*v;angle=.25*cos(tau*t);break;
    case 'guard': size=.7+.3*u+.21*fade;angle=-.3*start;break;
    case 'hop': y=-29*s-14*Math.abs(sin(tau*v))*(1-v);angle=-.18*s;break;
    case 'draw': x=-18*s;angle=.64*u-.28*hit;break;
    case 'smash': angle=-1.48*s+.65*fade;y=-25*s+8*fade;break;
    case 'lunge': x=-30*start+13*fade;y=-x*.55;angle=.36;break;
    case 'pulse': size=1+.19*sin(PI*5*t);break;
    case 'lob': x=-32*start;y=-26*s;angle=-tau*start;break;
    case 'tilt': angle=.97*sin(PI*t);x=-6*hit;break;
    case 'grow': size=.52+.83*ease(u)-.35*v;break;
    case 'tumble': angle=tau*(u-1)+.29*hit;y=-18*s;break;
    case 'quake': x=4*sin(61*t)*(1-v);angle=.14*cos(43*t)*(1-v);break;
    case 'pour': x=-12*u;angle=1.67*sin(PI*t);y=-10*u;break;
    case 'pull': x=-9*hit;angle=-.37*hit;size=1+hit*.17;break;
    case 'hatch': angle=.24*sin(t*47)*(1-v);size=1+.24*fade;break;
    case 'split': x=23*hit;angle=.22*hit;break;
    case 'pounce': x=-27*start+10*fade;y=-20*s;size=1+.38*fade;break;
    case 'shatter': angle=-.5*s+.3*hit;x=3*sin(55*t)*fade;break;
    case 'rise': y=14*start-18*v;angle=.2*sin(tau*t);break;
    case 'unlock': angle=PI*ease(u)-.35*hit;break;
  }
  return {x,y,angle,size};
}

function burst(g,type,pal,t){
  const [base,,c,lite,white]=pal;
  const r=ease(t),a=sin(PI*t),d=22+36*r;
  const path=(color,w,...points)=>{
    g.beginPath();
    for(let i=0;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);
    g.strokeStyle=color;g.lineWidth=w;g.stroke();
  };
  const dot=(color,x,y,w=3,h=w)=>{g.fillStyle=color;g.fillRect(Math.round(x-w/2),Math.round(y-h/2),w,h);};
  const arc=(color,w,x,y,r,h=r,start=0,end=tau)=>{
    g.strokeStyle=color;g.lineWidth=w;g.beginPath();g.ellipse(x,y,r,h,0,start,end);g.stroke();
  };
  const star=(x,y,k=4,color=hot)=>{dot(color,x,y,2,k*2);dot(color,x,y,k*2,2);dot(white,x,y,3);};
  const coin=(x,y)=>{dot('#a04321',x,y,8,9);dot(gold,x,y,7,7);dot(hot,x-1,y-1,2,5);};
  const rune=(x,y,k=6)=>{path(lite,2,x,y-k,x+k*.7,y,x,y+k,x-k*.7,y,x,y-k);dot(white,x,y);};
  const cut=(x,y,dx,dy)=>{path(c,5,x,y,dx,dy);path(white,1.5,x,y,dx,dy);};
  const fork=(x,y,dx,dy)=>{
    const m=(x+dx)/2,n=(y+dy)/2;
    const p=[x,y,m-5,n+5,m+6,n-3,dx,dy];
    path(c,5,...p);path(white,1.6,...p);
  };
  const both=fn=>{for(const side of [-1,1])fn(side);};
  const around=(n,dist,fn,angle=0)=>{
    for(let i=0;i<n;i++){const m=i*tau/n+angle;fn(cos(m)*dist,sin(m)*dist*.78,i,m);}
  };
  const stream=(n,fn)=>{
    for(let i=0;i<n;i++){
      const u=(t+i*.137)%1;
      fn((i*37)%99-49,48-96*u,i,u);
    }
  };
  const flecks=(n,size,speed=1)=>around(n,d,(x,y,i,m)=>{
    const f=(i%3+3)/5;
    path(i%2?lite:white,size,x*f,y*f,x*(f+.22*speed),y*(f+.22*speed));
  },t*.4);
  const coins=(n,dist)=>around(n,dist,(x,y)=>coin(x,y),t*2);
  const rays=(n,h)=>around(n,d,(x,y,i,m)=>cut(x*.61,y*.61,x,y-h),t*.5);
  const wings=(rows,color)=>both(s=>{
    for(let j=0;j<rows;j++){
      const y=j*7;
      path(color,4,18*s,y,(d-4*j)*s,y-20*a,(d-9-j*4)*s,y+6-16*a);
    }
  });
  const cloud=(color,n)=>around(n,d*.75,(x,y,i)=>{arc(color,6,x,y,5+i%4);dot(color,x,y,10);},1.2*t);
  const cracks=(count,h)=>both(s=>{
    for(let i=0;i<count;i++)fork(3*s,h,s*(30+i*14)*r,h+(i%2?1:-1)*(10+i*6));
  });
  switch(type){
    case 'jet':both(s=>{for(let j=0;j<6;j++)dot(j%2?gold:c,9*s+sin(t*37+j)*3,12+j*6-24*t,8-j,11);});break;
    case 'horns':both(s=>{arc(gold,4,24*s,-19,d*.42,d*.39,0,PI);star(46*s,-18);});break;
    case 'quake':cracks(3,16);arc(gold,3,0,22,d,9);break;
    case 'wyrm':around(17,d*.78,(x,y,i)=>dot(i?c:gold,x,y,10-i*.47),-6*t);wings(2,gold);break;
    case 'bats':around(6,d,(x,y,i)=>{const h=5*cos(t*26+i);path(base,4,x-9,y+h,x-4,y-2,x,y+3,x+4,y-2,x+9,y+h);dot(lite,x,y,2);},t);break;
    case 'corona':rays(10,9);around(5,40,(x,y)=>rune(x,y));break;
    case 'sun':arc(gold,6,0,2,42,38,-2.7+2*r,.8+2*r);cut(-44,34,48,-32);flecks(18,2);break;
    case 'wings':wings(5,white);both(s=>star(48*s,-15));break;
    case 'scales':around(8,36+6*a,(x,y)=>rune(x,y,10),t);arc(gold,2,0,0,d);break;
    case 'clover':around(4,32,(x,y)=>around(4,6,(u,v)=>dot(lite,x+u,y+v,7)),t);break;
    case 'arrows':case 'bounty':
      for(let j=-1;j<=1;j++){const x=112*t-51,y=25*j;cut(x-25,y,x,y);path(lite,3,x-6,y-5,x,y,x-6,y+5);if(type==='bounty')coin(x+10,y);}
      break;
    case 'storm':cracks(3,0);fork(20,-51,0,5);break;
    case 'embers':cut(-42,28,42,-28);stream(14,(x,y,i)=>dot(i%2?gold:c,x,y,3,7));break;
    case 'plates':both(s=>{for(let j=0;j<3;j++)path(lite,3,13*s,22-j*9,s*d*.72,-j*9,38*s,-10-j*9);});break;
    case 'stars':around(7,43,(x,y)=>star(x,y,6,lite),5*t);break;
    case 'shade':for(let i=0;i<4;i++)cut(-48,30-i*9,48,-8-i*9);break;
    case 'royal':for(let i=0;i<3;i++)arc(i===1?gold:lite,2,0,7-i*9,d-i*7,13);break;
    case 'blast':arc(white,4,0,0,d,d*.84);rays(16,0);break;
    case 'breath':for(let i=0;i<12;i++)dot(i%2?gold:c,12+i*4,-11+sin(i*.7+t*15)*i,6+i*.74);break;
    case 'lift':stream(7,(x,y)=>path(lite,3,x-5,y,x,y-6,x+5,y));break;
    case 'frogs':around(4,d,(x,y)=>{dot(lite,x,y,15,8);both(s=>{dot('#bcff66',x+4*s,y-5,6);dot(dark,x+4*s,y-5,2);});},.6*t);break;
    case 'odds':coins(5,d);arc(white,2,0,0,d,21);break;
    case 'claws':for(let i=-1;i<=1;i++)cut(-28+10*i,39,21+10*i,-39);break;
    case 'dust':stream(28,(x,y,i)=>star(x,-y,i%3+1,gold));break;
    case 'sixes':around(6,d,(x,y)=>{arc(gold,3,x,y,5);dot(white,x,y,5);},3*t);break;
    case 'blood':around(8,62-38*t,(x,y)=>{dot('#fb274a',x,y,6,8);dot(white,x-1,y-2,2);},2*t);break;
    case 'magnet':coins(8,60-44*t);both(s=>fork(9*s,-15,46*s,-32));break;
    case 'fork':fork(-22,42,28,-49);fork(5,1,-40,-36);fork(7,-3,48,12);break;
    case 'drops':stream(12,(x,y,i)=>{dot(lite,x,-y,4,7);dot(white,x,-y,2);});break;
    case 'sound':for(let j=0;j<4;j++)arc(white,3,-3,0,19+d*.85-j*6,35-j*6,-.9,.9);break;
    case 'smoke':cloud('#685982',13);flecks(9,2);break;
    case 'hatch':wings(4,c);cracks(2,-9);break;
    case 'rage':both(s=>{path(c,4,s*22,-19,s*29,-27,s*26,-36,s*39,-32);cut(s*23,17,s*35,-8);});break;
    case 'twins':both(s=>arc(lite,2,s*23*a,0,27,30));break;
    case 'tracks':for(let j=0;j<4;j++){const x=(j%2?1:-1)*31,y=42-j*24-t*20;dot(c,x,y,9,7);for(let k=-1;k<=1;k++)dot(lite,x+k*5,y-7,3,4);}break;
    case 'thorns':rays(12,0);around(12,d,(x,y)=>rune(x,y,5),t*.5);break;
    case 'mist':cloud(base,11);stream(9,(x,y)=>arc(lite,1,x,y,4));break;
    case 'shards':around(10,d,(x,y,i)=>path(i%2?white:lite,4,x,y,x+6,y-11),1.4*t);break;
    case 'steal':coins(4,54-36*t);cloud(base,5);break;
    case 'crack':fork(7,-44,-14,41);cracks(2,3);break;
    case 'cinders':stream(18,(x,y,i)=>dot(i%3?c:hot,x,y,4,9));cloud('#ad361f',7);break;
    case 'web':for(let j=-2;j<=2;j++)both(s=>path(white,1.5,-d*.75,17*s+j*10,d*.75,-17*s+j*10));break;
    case 'mutate':both(s=>{fork(0,-13,37*s,-29);arc(lite,3,34*s,8,10);dot(white,34*s,8,4,12);});break;
    case 'lava':cracks(3,16);stream(12,(x,y)=>dot(gold,x,y,4));break;
    case 'slip':for(let j=0;j<3;j++)arc(gold,3,0,10+j*7,d,10,-.3,3.4);break;
    case 'bite':both(s=>{for(let j=-3;j<=3;j++){const x=j*11,h=s*(14+21*(1-r));path(hot,4,x-4,h,x,h-s*8,x+4,h);}});break;
    case 'swarm':around(9,41,(x,y,i)=>{y+=sin(i+t*27)*7;dot(white,x,y-4,10,4);dot(gold,x,y,10,6);dot(dark,x,y,3,6);},5*t);break;
    case 'sigil':arc(lite,2,0,0,42);g.rotate(2*t);for(let i=0;i<2;i++){path(c,3,0,-40,35,20,-35,20,0,-40);g.rotate(PI);}break;
    case 'hearts':stream(8,(x,y)=>{dot(lite,x,y,7);dot(lite,x-3,y-3,5);dot(lite,x+3,y-3,5);dot(white,x-3,y-4,2);});break;
    case 'vanish':stream(18,(x,y,i)=>dot(i%2?lite:base,x,y,10,3));break;
    case 'level':for(let j=0;j<3;j++)path(hot,4,-30,20+j*14-r*40,0,j*14-r*40,30,20+j*14-r*40);coins(4,47);break;
    case 'shadowGold':arc(c,4,-31,0,14,29);for(let i=0;i<5;i++)coin(49-(80*t+i*17)%82,i*10-20);break;
    case 'bricks':both(s=>{for(let j=0;j<9*r;j++)dot(j%2?lite:c,(24+j%2*13)*s,23-(j>>1)*9,12,8);});break;
    case 'seal':arc(gold,2,0,0,d);arc(c,5,0,0,d-6);around(6,d,(x,y)=>star(x,y,4),.3);break;
    case 'vault':both(s=>path(gold,4,s*d*.6,-32,s*d*.6,32));coins(7,d);break;
    case 'pins':around(6,58-32*r,(x,y)=>{path(white,2,x*.6,y*.6,x,y);dot(c,x,y,7);},.3);break;
    case 'plumes':wings(4,gold);stream(10,(x,y)=>path(c,3,x-3,y+7,x,y,x+1,y-5));break;
    case 'rain':stream(14,(x,y)=>coin(x,-y));break;
    case 'pocket':for(let i=0;i<6;i++)coin(57-64*t,32-i*12+sin(t*6+i)*6);break;
    case 'fireball':around(8,d,(x,y)=>{dot(c,x,y,10);dot(hot,x,y,5);path(lite,3,x,y,x*.6,y*.6);},t);break;
    case 'chain':around(6,42,(x,y,i,m)=>fork(x,y,42*cos(m+PI/3),33*sin(m+PI/3)),t);break;
    case 'venom':cut(-37,35,38,-38);stream(9,(x,y,i)=>arc(lite,2,x,-y,2+i%4));break;
    case 'ice':around(6,d,(x,y)=>{cut(x*.45,y*.45,x,y);rune(x,y,9);},PI/6);break;
    case 'grace':stream(8,(x,y)=>star(x,y,6,lite));arc(white,2,0,28,d,10);break;
    case 'vow':both(s=>cut(-30,s*33,30,-s*33));flecks(7,4);break;
    case 'meteors':stream(7,(x,y)=>{x+=y*.52;cut(x,-y,x+12,-y-24);dot(gold,x,-y,9);});break;
    case 'ray':path(white,10,0,-54,0,44);both(s=>path(gold,3,22*s,-53,13*s,35));rays(8,2);break;
    case 'icicles':for(let j=-2;j<=2;j++){const x=60*r-30+j*13;cut(x-21,30-j*6,x+12,-18-j*6);rune(x+13,-20-j*6);}break;
    case 'souls':around(6,56-37*t,(x,y)=>{arc(lite,3,x,y,6);dot(white,x-2,y,2);dot(white,x+2,y,2);},5*t);break;
    case 'leaves':both(s=>{for(let i=0;i<7*r;i++){const y=28-i*11,x=(27+cos(i)*7)*s;path(lite,3,x,y,x+9*s,y-7,x+4*s,y);}});break;
    case 'chicks':around(6,d,(x,y)=>{dot(gold,x,y,10);dot(dark,x+2,y-1,2);dot('#ff7443',x+6,y+1,4);},t);break;
    case 'debt':coins(6,d);both(s=>path(c,4,30*s,-16,30*s,23,22*s,15));break;
    case 'spill':for(let i=0;i<8;i++)coin(13+(i-4)*r*10,(t*58+i*11)%45);break;
    case 'rust':stream(18,(x,y,i)=>dot(i%2?c:base,x,-y,6));fork(3,-36,-15,40);break;
    case 'shackle':both(s=>arc(lite,4,s*(38-14*r),20,10,8));for(let j=-2;j<=2;j++)arc(j%2?white:c,3,j*8,24+3*a-j*j,5,4);flecks(8,2);break;
    case 'forge':flecks(22,3,2);arc(gold,2,0,20,d,7);break;
    case 'guild':coins(9,45);star(0,-35,8);break;
    case 'jewels':around(9,d,(x,y)=>rune(x,y,9),2*t);coins(4,32);break;
    case 'wisdom':around(5,d,(x,y)=>star(x,y,8,gold),-2*t);wings(3,lite);break;
  }
}

export function paintRelicCast(g,id,t){
  const image=relicImage(id);
  if(!image || t>=1 || t<0)return;
  const {palette,gesture,mote}=relics[id];
  const v=clamp((t-.38)/.62);
  const {x,y,angle,size}=motion(gesture,t);
  g.save();
  g.imageSmoothingEnabled=false;
  g.globalAlpha*=clamp(t*9)*clamp((1-t)*4);
  g.lineJoin='round';g.lineCap='round';
  const glow=g.createRadialGradient(0,0,3,0,0,55);
  glow.addColorStop(0,palette[2]);glow.addColorStop(.6,palette[1]+'90');glow.addColorStop(1,palette[0]+'00');
  g.fillStyle=glow;g.fillRect(-55,-55,110,110);
  g.save();
  g.rotate(t*2);g.strokeStyle=palette[3];g.lineWidth=1;
  for(let i=0;i<8;i++){
    g.rotate(PI/4);g.beginPath();g.arc(0,0,27+v*7,0,.6);g.stroke();
    g.fillStyle=hot;g.fillRect(29+v*7,-1,2,2);
  }
  g.restore();
  if(v>0){
    g.save();g.globalAlpha*=clamp(v*13);burst(g,mote,palette,v);g.restore();
  }
  function stamp(offset,a){
    g.save();g.translate(offset,y);g.rotate(a);
    const k=size*(.52+.48*ease(t/.24))*(1-.36*v*v);
    g.scale(k,k);g.drawImage(image,-24,-24,48,48);g.restore();
  }
  if(gesture==='split')stamp(-x,-angle);
  stamp(x,angle);
  g.restore();
}

export function freshCues(prev,next){
  if(!prev||prev.roomId!==next.roomId||prev.status!=='playing'||next.status!=='playing')return [];
  const last=prev.relicCues?.at(-1)?.seq||0;
  return (next.relicCues||[]).filter(q=>q.seq>last && Object.hasOwn(relics,q.id));
}

// Use one click-through layout and one clock, even for a whole hand of auto-equips.
const waves = new WeakMap();
export function clearCasts(layer) {
  const wave = waves.get(layer);
  if (!wave) return;
  cancelAnimationFrame(wave.frame);
  wave.group.remove();
  waves.delete(layer);
}

export function showCasts(layer, cues) {
  if (!cues.length || document.hidden) return;
  let wave = waves.get(layer);
  if (!wave) {
    const group = document.createElement('div');
    group.className = 'relic-wave';
    group.setAttribute('aria-hidden','true');
    layer.appendChild(group);
    wave = {group, items:[], frame:0};
    waves.set(layer,wave);
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const start = performance.now();
  for (const {id} of cues) {
    const canvas = document.createElement('canvas');
    canvas.width=144;
    canvas.height=116;
    canvas.className='relic-cast';
    canvas.dataset.relic=id;
    const g=canvas.getContext('2d');
    g.translate(72,58);
    wave.group.appendChild(canvas);
    if (reduced) paintRelicCast(g,id,.54);
    wave.items.push({id,canvas,g,start,reduced});
  }
  function layout() {
    const n=wave.items.length;
    const cols=Math.min(n,Math.max(3,Math.ceil(Math.sqrt(n))));
    const rows=Math.ceil(n/cols);
    wave.group.style.setProperty('--cast-size',`min(246px,${98/cols}vw,${58/rows}dvh)`);
  }
  function frame(now) {
    if (!layer.isConnected || document.hidden) return clearCasts(layer);
    const count=wave.items.length;
    wave.items=wave.items.filter(item=>{
      const {canvas,g,start,id,reduced}=item;
      const t=(now-start)/(reduced?450:820);
      if (t>=1) {
        canvas.remove();
        return false;
      }
      if (!reduced && t>=0) {
        g.clearRect(-72,-58,144,116);
        paintRelicCast(g,id,t);
      }
      return true;
    });
    if (!wave.items.length) return clearCasts(layer);
    if (wave.items.length !== count) layout();
    wave.frame=requestAnimationFrame(frame);
  }
  layout();
  if (!wave.frame) wave.frame=requestAnimationFrame(frame);
}
