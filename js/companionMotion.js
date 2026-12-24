// The server chooses the move and recipients. Only motion and light are sampled here.
const moves = {
  comp_dwarf:     {style:'bronzeArc',color:'#ffb335',close:true},
  comp_elf:       {style:'twinArrow',color:'#74ffc0'},
  comp_wolfpup:   {style:'pounce',color:'#77cfff',close:true},
  comp_fox:       {style:'foxfire',color:'#ff622b'},
  comp_imp:       {style:'ambush',color:'#ec62ff',close:true},
  comp_merc:      {style:'breaker',color:'#ff644d',close:true},
  comp_phoenix:   {style:'frostDive',color:'#76eaff',close:true},
  comp_spirit:    {style:'wisp',color:'#c592ff'},
  monster_skeleton:{style:'boneBlade',color:'#9fff80',close:true},
  monster_wolf:   {style:'wildFang',color:'#63ffb9',close:true}
};
const radiance={style:'iceBloom',color:'#95ffeb',support:true};
const ward={style:'prism',color:'#9abaff',support:true};

export function companionMove(sprite,action){
  if(!action.pet) return;
  if(action.target!=='team') return moves[sprite];
  if(sprite==='comp_phoenix') return radiance;
  if(sprite==='comp_spirit') return ward;
}

const tau=Math.PI*2;
const mix=(a,b,t)=>a+(b-a)*t;
const ramp=(t,a,b)=>Math.max(0,Math.min(1,(t-a)/(b-a)));
const smooth=t=>t*t*(3-2*t);

export function companionPose(m,p,t,contact){
  const wind=p.windup,hit=p.strike;
  const out=smooth(ramp(t,.19,contact-.01)),back=smooth(ramp(t,.59,1));
  const fly=Math.sin(out*Math.PI),land=Math.sin(back*Math.PI);
  const drive=out-back;
  const high=Math.max(0,m.height-16*m.scale);
  const k=m.scale;
  p.x=m.origin+m.dir*(drive*m.travel-(m.self?0:wind*4));
  p.lift=0;p.lean=0;
  switch(m.style){
    case 'bronzeArc':
      p.lift=10*fly+high*.5*drive+3*land;
      p.angle=-1.14*wind+1.59*hit+.36*back*hit;
      p.duck=wind*5+hit*3;
      p.lean=.14*drive-.14*wind;
      break;
    case 'twinArrow':
      p.angle=(m.first?-.18:.09)*hit;p.handY=-6*wind-5*hit;
      p.lean=-.14*wind+.09*hit;p.stride=2*drive;
      p.lift=m.first?0:6*Math.sin(Math.PI*t);
      break;
    case 'pounce':
      p.lift=14*fly+Math.max(3,m.height-11*k)*drive+6*land;
      p.lean=-.33*fly+.18*hit-.11*land;break;
    case 'foxfire':
      p.lift=6*fly+4*drive+2*land;p.lean=.18*wind-.24*drive;break;
    case 'ambush':
      p.lift=15*fly+high*drive+8*land;
      p.lean=-.25*wind+.31*drive;break;
    case 'breaker':
      p.lift=20*fly+high*.4*drive+5*land;
      p.angle=-1.55*wind+1.54*hit+.35*hit*back;
      p.lean=-.23*wind+.18*drive;p.duck=6*wind+hit*4;
      break;
    case 'frostDive':
      p.lift=11*wind+24*fly+Math.max(0,m.height-16*k)*drive+9*land;
      p.lean=-.23*wind+.38*hit;break;
    case 'iceBloom':
      p.lift=21*Math.sin(Math.PI*t);p.lean=-.22*hit;break;
    case 'wisp':
      p.lift=5*wind+7*drive;p.lean=.25*hit-.11*wind;break;
    case 'prism':
      p.lift=12*Math.sin(Math.PI*t);p.lean=-.15*hit;break;
    case 'boneBlade':
      p.lift=4*fly+high*drive;p.angle=-.8*wind+1.32*hit;break;
    case 'wildFang':
      p.lift=19*fly+Math.max(3,m.height-13*k)*drive+5*land;
      p.lean=-.24*fly+.24*hit;break;
  }
  p.knee=p.lift*.25;
  return p;
}

function line(g,c,w,...pts){
  g.strokeStyle=c;g.lineWidth=w;g.beginPath();
  for(let i=0;i<pts.length;i+=2)g.lineTo(pts[i],pts[i+1]);
  g.stroke();
}
function ring(g,c,x,y,r,w=1,s=1,a=0,b=tau){
  g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.ellipse(x,y,r,r*s,0,a,b);g.stroke();
}
function dot(g,c,x,y,w=2){
  g.fillStyle=c;g.fillRect(Math.round(x-w/2),Math.round(y-w/2),w,w);
}
function glint(g,c,x,y,r){
  line(g,c,1.4,x-r,y,x+r,y);line(g,c,1.4,x,y-r*1.45,x,y+r*1.45);
  dot(g,'#fff',x,y,2);
}
function feather(g,x,y,a,c){
  g.save();g.translate(x,y);g.rotate(a);
  line(g,c,4,-2,-4,-2,1,0,5);
  line(g,'#e1fcff',1.4,-3,-7,0,2,0,7);g.restore();
}
function rune(g,x,y,r,c){
  line(g,c,2,x,y-r,x+r*.67,y,x,y+r,x-r*.67,y,x,y-r);
  glint(g,'#fff',x,y,r*.27);
}
function arcPath(g,c,w,x,y,dx,dy,r){
  g.beginPath();g.moveTo(x,y);g.quadraticCurveTo((x+dx)*.5,(y+dy)*.5-r,dx,dy);
  g.lineWidth=w;g.strokeStyle=c;g.stroke();
}

// Used by the formation preview and the live stage. Hero summons have a distinct binding mark.
export function summonMark(g,x,y,t,sprite){
  const c=moves[sprite]?.color || '#9fffd0';
  g.save();
  ring(g,c,x,y-1,15,1,.22);
  for(let i=0;i<5;i++){
    const f=(t*.9+i/5)%1;
    g.globalAlpha=1-f;
    dot(g,c,x+14*Math.cos(i*9),y-18*f,2);
  }
  g.restore();
}

export function companionEffect(g,m,t,p,contact){
  const c=m.color,charge=ramp(t,0,.23),f=ramp(t,.23,contact),v=ramp(t,contact,.94);
  const arrived=t>=contact,white='#fff7d8';
  const high=-p.lift*m.scale;
  g.save();
  g.lineCap='round';
  if(m.style==='ambush'||m.style==='frostDive'||m.style==='wildFang'){
    for(let i=0;i<7;i++){
      const q=(t*3+i/7)%1;
      const x=p.x-(8+31*q)*p.trail,y=high-16-12*Math.sin(q*3+i);
      if(m.style==='frostDive')feather(g,x,y,t*5+i,c);
      else dot(g,i%2?c:'#6843b4',x,y,4-q*3);
    }
  }
  for(const [idx,x] of m.targets.entries()){
    const y=-(m.heights?.[idx]??m.height);
    g.save();g.globalAlpha*=1-v*v;
    switch(m.style){
      case 'bronzeArc': {
        const sweep=smooth(ramp(t,.26,.62));
        if(sweep>0)for(const j of [-1,1]){
          const angle=-2.8+sweep*4.6+j*.16;
          ring(g,j<0?'#f9731b':white,p.x,high-16,30+j,3,.66,angle-2.1,angle);
        }
        if(arrived){
          ring(g,c,x,-2,7+31*v,2,.21);
          for(let i=-2;i<=2;i++)dot(g,i%2?c:white,x+i*12*v,-2-(14+i*i*3)*Math.sin(Math.PI*v),4-v*2);
        }
        break;
      }
      case 'twinArrow':{
        // The arrow leaves the drawn string, then follows the tangent of its own arc.
        if(t<.23) glint(g,c,p.x+12*m.scale,high-19*m.scale,charge*4);
        else if(v<.45){
          const start=m.origin-3+20*m.scale, sy=-(m.first?20:24)*m.scale;
          const bend=m.first?-9:6;
          const pathY=u=>mix(sy,y,u)+4*bend*u*(1-u);
          const px=mix(start,x,f),py=pathY(f);
          const tail=Math.max(0,f-.52);
          g.beginPath();
          for(let i=0;i<=6;i++){
            const u=mix(tail,f,i/6);
            g.lineTo(mix(start,x,u),pathY(u));
          }
          g.strokeStyle=c;g.lineWidth=2;g.stroke();
          g.save();g.translate(px,py);
          g.rotate(Math.atan2(y-sy+4*bend*(1-2*f),x-start));
          line(g,white,1.5,-16,0,0,0);
          line(g,c,2.5,-6,-3,0,0,-6,3);
          g.restore();
        }
        if(arrived)for(let i=0;i<4;i++)feather(g,x+v*(i-1)*14,y-12*v*Math.sin(i*4),i+v,c);
        break;
      }
      case 'pounce':case 'wildFang':{
        const wild=m.style==='wildFang';
        if(t>.31)for(const d of [-1,1]){
          const a=y+d*(6+16*(1-f)+v*12);
          line(g,c,2,x-12,a-d*4,x,a,x+12,a-d*4);
          for(const j of [-1,0,1])line(g,white,2,x+8*j-2,a,x+8*j,a-d*6,x+8*j+2,a);
        }
        if(arrived){
          if(wild)for(let i=-1;i<=1;i++)line(g,c,2,x+8*i-12,y+18,x+8*i+13,y-19);
          else{
            dot(g,c,x,y-18*v,7);
            for(let j=-1;j<=1;j++)dot(g,white,x+6*j,y-18*v-8+Math.abs(j)*3,4);
          }
        }
        break;
      }
      case 'foxfire':{
        for(let j=-1;j<=1;j++){
          const a=mix(p.x+12,x,f),b=mix(high-18,y,f)+(j*16-8)*Math.sin(f*Math.PI)+j*6;
          const dx=arrived?Math.cos(10*v+j*2)*16*v:0;
          line(g,'#db2f24',5,a-13*f+dx,b-6,a+dx,b);
          dot(g,'#ff9025',a+dx,b,10);dot(g,white,a+dx+2,b,5);
        }
        if(arrived)ring(g,c,x,-2,9+17*v,2,.25);
        break;
      }
      case 'ambush':
        if(t>.28)for(let i=-1;i<=1;i++){
          const a=-1.6+f*1.3;
          ring(g,c,x-9+i*6,y,21+v*4,3,.9,a-1.1,a+1.35);
          ring(g,white,x-9+i*6,y,20+v*4,1,.9,a-1.1,a+1.35);
        }
        if(arrived)for(let i=0;i<6;i++)rune(g,x+v*26*Math.cos(i),y+v*26*Math.sin(i),3,c);
        break;
      case 'breaker':case 'boneBlade':{
        const bone=m.style==='boneBlade';
        if(t>.31){
          const s=bone?1:-1;
          line(g,c,5,x-s*23,y-31,x+s*19*(2*f-1),y-30+55*f);
          line(g,white,2,x-s*23,y-31,x+s*19*(2*f-1),y-30+55*f);
          if(bone)for(const d of [-1,1])dot(g,white,x+s*19*(2*f-1)+3*d,y-30+55*f,5);
        }
        if(arrived)for(let j=-2;j<=2;j++){
          const a=x+j*14*v;
          line(g,c,2,x,0,a,-3,a+5,1);
          dot(g,bone?white:'#b28a70',a,-4-(16+3*j)*Math.sin(v*Math.PI),6-v*3);
        }
        break;
      }
      case 'frostDive':
        if(arrived)for(let i=0;i<6;i++){
          const a=i*tau/6,dx=Math.cos(a),dy=Math.sin(a),r=10+v*23;
          line(g,c,2,x,y,x+r*dx,y+r*dy);
          for(const d of [-1,1])line(g,white,1.5,x+dx*r*.6,y+dy*r*.6,x+dx*r*.8-dy*d*5,y+dy*r*.8+dx*d*5);
        }
        break;
      case 'iceBloom':
        ring(g,c,x,-2,charge*(13+v*12),2,.24);
        for(let j=0;j<5;j++){
          const a=j*tau/5+t*5;
          feather(g,x+(15+v*7)*Math.cos(a),-6-t*39+8*Math.sin(a),a,c);
        }
        if(arrived && m.heals[idx]>0){
          line(g,'#7dffae',4,x,y-10,x,y+8);line(g,'#7dffae',4,x-9,y,x+9,y);
        }
        break;
      case 'wisp':{
        const a=mix(p.x+12,x,f),b=mix(high-19,y,f)-14*Math.sin(f*Math.PI);
        for(let j=0;j<3;j++){
          const angle=t*14+j*tau/3;
          dot(g,j===0?white:c,a+Math.cos(angle)*9,b+Math.sin(angle)*9,5);
        }
        rune(g,a,b,7+v*8,'#78fff5');break;
      }
      case 'prism':{
        const r=charge*(19+v*7);
        if(!arrived)arcPath(g,c,2,p.x,high-22,mix(p.x,x,f),mix(high-22,y,f),12);
        ring(g,'#65edff',x,y,r,2,1.24);
        for(let j=0;j<6;j++){
          const a=t*3+j*tau/6;
          rune(g,x+Math.cos(a)*r,y+Math.sin(a)*r*1.24,4,c);
        }
        if(arrived)rune(g,x,y,11,white);
        break;
      }
    }
    g.restore();
  }
  g.restore();
}

// The mark from the actual killing move remains while the enemy breaks apart.
export function companionFinish(g,sprite,x,y,t){
  const move=moves[sprite];
  if(!move)return;
  const r=12+37*(1-(1-t)**3);
  g.save();g.translate(x,y);g.globalAlpha=1-t*t;
  g.globalCompositeOperation='lighter';
  ring(g,move.color,0,0,r,2);
  for(let j=0;j<8;j++){
    g.save();g.rotate(j*tau/8+t);
    if(sprite==='comp_phoenix'||sprite==='comp_elf')feather(g,r,0,t,move.color);
    else if(sprite==='comp_spirit'||sprite==='comp_imp')rune(g,r,0,5,move.color);
    else if(sprite==='comp_wolfpup'||sprite==='monster_wolf')glint(g,move.color,r,0,5);
    else line(g,move.color,3,r*.5,0,r+6,7);
    g.restore();
  }
  g.restore();
}
