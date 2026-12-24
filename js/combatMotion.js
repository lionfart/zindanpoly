import {companionMove, companionPose, companionEffect, companionFinish} from './companionMotion.js';
import {signature, monsterEffect, monsterPose} from './monsterMotion.js';
// One normalized beat per action. Distances here use the same floor coordinates as the stage.
export const CONTACT = 0.49;
const TAU = 2 * Math.PI;
const clamp = x => Math.max(0, Math.min(1, x));
const ramp = (x, a, b) => clamp((x - a) / (b - a));
const smooth = x => x * x * (3 - 2 * x);
const ease = (x, a, b) => smooth(ramp(x, a, b));
const mix = (a, b, f) => a + (b - a) * f;

const basic = {
  hero_warrior: 'sweep', hero_rogue: 'stab', hero_paladin: 'hammer', hero_ranger: 'arrow',
  hero_mage: 'arcane', hero_necromancer: 'skull', hero_druid: 'thorn', hero_bard: 'chord',
};
const colors = {
  sweep: '#ffac44', rage: '#ff4736', stab: '#5effc5', poison: '#9bf44a', hammer: '#ffce43',
  arrow: '#caff6d', ice_lance: '#6ef4ff', arcane: '#69acff', fireball: '#ff7224',
  skull: '#bc82ff', drain: '#d16bff', thorn: '#79f175', regrowth: '#5af997',
  chord: '#ff82d3', shield: '#76dfff', heal: '#ffe264', defend: '#80bfff',
  smite: '#ffde64', meteor: '#ff6a37', thunder: '#9fbafa', venom: '#9ffc78',
  crush: '#ff6c4d', claw: '#ff8462'
};
const melee = new Set(['sweep','stab','hammer','rage','poison','crush','claw']);
const support = new Set(['defend','heal','regrowth','shield']);
const heavy = new Set(['crush','hammer','rage']);

// costumes share the moves of their hero
const plain = (sprite) => String(sprite ?? '').split('~')[0];

export function attackPlan(costumed, action, origin, targets, scale, reach, height) {
  const sprite = plain(costumed);
  const skill = action.pet && action.target === 'team'
    ? (action.hits.some(h => h.shield) ? 'shield' : 'heal')
    : action.step;
  const pet=companionMove(sprite,action);
  const special=pet || signature(sprite,action.fx);
  const style = special?.style || (colors[skill] ? skill : basic[sprite]) ||
    (action.fx === 'heavy' || action.fx === 'cleave' ? 'crush' : 'claw');
  const dir = action.side === 'hero' ? 1 : -1;
  const close = special?.close ?? (melee.has(style) && !support.has(skill));
  const self = Boolean(pet?.support) || support.has(style);
  const target = targets[0] ?? origin;
  // Travel stops at the leading edge of the target's torso, wherever their formation placed them.
  const travel = close ? Math.max(0, Math.abs(target - origin) - reach * scale - 4) :
    self ? 0 : Math.min(18, Math.abs(target - origin) * 0.16);
  return { origin, targets, target, travel, dir, scale, style, close, self, sprite, height,
    companion:pet, heals:pet?.support ? action.hits.map(h=>h.heal||0) : [],
    signature:special, split:action.split, first:action.first, drain:action.hits.some(h=>h.drained),
    midpoint:origin+dir*travel*.78, actor:action.actor, 
    step: skill, color:special?.color || colors[style], critical: action.hits.some(h => h.crit) };
}

export function samplePose(m, t) {
  const { dir, travel, origin, style, close, self, sprite } = m;
  const low = style === 'stab' || style === 'poison';
  const force = heavy.has(style);
  const bow = sprite === 'hero_ranger' || sprite === 'comp_elf';
  const music = sprite === 'hero_bard';
  const guard = style === 'defend';
  const wind = ease(t, 0, .18) * (1 - ease(t, .2, .38));
  const out = ease(t, low ? .23 : .16, CONTACT - .015);
  const back = ease(t, .59, .99);
  const drive = out - back;
  const follow = ease(t, .55, .67) * (1 - ease(t, .67, .91));
  const swing = ease(t, low ? .32 : .29, CONTACT) * (1 - ease(t, .62, .97));
  const cast = ease(t, 0, .18) * (1 - ease(t, .54, .95));
  const push = close ? drive : cast;
  const x = origin + dir * (drive * travel - wind * (low ? 7 : force ? 5 : 3));
  const jump = Math.sin(Math.PI * out) * (force ? 16 : low ? 1 : close ? 5 : 0) +
    Math.sin(Math.PI * back) * (close ? 6 : 0) + (self && !guard ? cast * 5 : 0);
  const lift = guard ? 0 : jump;
  // Pitch the swing down at a rat and up at a tall opponent, in the attacker's local space.
  const aim = Math.max(-.48, Math.min(.42, ((low ? 9 : 12) - m.height / m.scale) / 13));
  const lean = guard ? -cast * .09 : close ? drive * (low ? .28 : .12) - wind * .11 :
    (music ? .11 * Math.sin(15*t) : bow ? -.12 : -.08) * cast;
  // The hand is animated independently of the torso. The blade can finish its arc while feet recover.
  let angle = close ? -wind * (force ? 1.18 : .72) + ((low ? 1.27 : 1.49) + aim) * swing + follow * (low ? .12 : .54) : 0;
  if (!close) {
    if (guard) angle = -.36 * cast;
    else if (music) angle = cast * (.22 + Math.sin(23*t) * .28);
    else if (bow) angle = .12 * cast;
    else angle = -.52 * wind + cast * (self ? -.25 : .88);
  }
  const pose = {
    x, lift, lean, angle, rest: 1 - Math.max(wind, swing, cast), windup: wind, strike: swing, guard: guard ? cast : 0,
    stride: close ? 6 * drive + Math.sin(out * TAU) * 4 - Math.sin(back * TAU) * 4 : 3 * push,
    knee: lift * .45, duck: guard ? 5 * cast : wind * 4 + (low ? 6 : 2) * drive + (force ? 4 : 1) * follow,
    handX: guard ? -4 * cast : (close ? 7 * swing : bow ? 5 * cast : 0),
    handY: guard ? -5 * cast : close ? -9 * wind - (6 - aim * 6) * swing : music ? -2 * cast : -6 * cast,
    draw: bow && !guard ? ease(t,0,.195) * (1 - ease(t,.195,.25)) : 0,
    released: !guard && t > .225 && t < .88,
    trail: close ? Math.sin(Math.PI*out) : 0
  };
  if(m.companion)return companionPose(m,pose,t,CONTACT);
  return m.signature ? monsterPose(m,pose,t,CONTACT) : pose;
}

function path(g, color, width, points) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  for (const [x,y] of points) g.lineTo(x,y);
  g.stroke();
}

function ring(g, x, y, r, color, width, squash = 1) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.ellipse(x,y,r,r*squash,0,0,TAU);
  g.stroke();
}

function light(g, x, y, r, color) {
  const fill = g.createRadialGradient(x,y,0,x,y,r);
  fill.addColorStop(0,color);
  fill.addColorStop(1,color+'00');
  g.fillStyle = fill;
  g.fillRect(x-r,y-r,r*2,r*2);
}

function mote(g,x,y,size,color) {
  g.fillStyle = color;
  g.fillRect(Math.round(x-size/2),Math.round(y-size/2),size,size);
}

function note(g,x,y,color) {
  g.fillStyle = color;
  g.fillRect(x-3,y,5,3);
  g.fillRect(x,y-8,2,9);
  g.fillRect(x+2,y-8,4,2);
  g.fillRect(x+5,y-6,2,2);
}

function crest(g,x,y,color) {
  g.fillStyle = color;
  g.fillRect(x-2,y-8,4,17);
  g.fillRect(x-7,y-4,14,4);
  g.fillStyle = '#fffff4';
  g.fillRect(x-1,y-6,2,12);
  g.fillRect(x-5,y-3,10,2);
}

// Rising support auras, also used by class powers before a fight.
function aura(g, x, t, style, color) {
  const r = 22*ease(t,0,.32);
  ring(g,x,0,r,color,1.8,.23);
  if (style === 'defend' || style === 'shield') {
    const radius = 27 * ease(t,0,.24);
    ring(g,x,-24,radius,color,1.6);
    for (let i=0;i<6;i++) {
      const a = i*TAU/6 + t;
      const xx = x+Math.cos(a)*radius, yy = -24+Math.sin(a)*radius;
      mote(g,xx,yy,3,'#fff');
      if (style === 'shield') note(g,xx,yy,i%2 ? '#ff96dc' : '#97faff');
    }
  } else if (style === 'heal') {
    light(g,x,-28,30,'#ffc04b');
    crest(g,x,-38-t*23,'#ffe67b');
    for (let j=-2;j<=2;j++) {
      const h = 36+18*Math.cos(j*4+t*8);
      path(g,'#ffffaf',1,[[x+j*8,-3],[x+j*8,-h]]);
    }
  } else if (style === 'regrowth') {
    for (let j=0;j<15;j++) {
      const a = j*2.4+t*7;
      const xx=x+Math.sin(a)*21, yy= -((t*62+j*9)%58);
      path(g,j%2 ? color : '#fff981',2,[[xx,yy],[xx+Math.cos(a)*5,yy-3]]);
      mote(g,xx+1,yy-2,3,color);
    }
  }
}

function slash(g,m,t) {
  const {dir:d,style,color,height} = m;
  const x = m.target + (t < CONTACT ? samplePose(m,t).x - (m.origin + d*m.travel) : 0);
  const f = ramp(t,.31,.67);
  if (f===0 || f===1) return;
  const y = -height;
  if (style==='stab' || style==='poison') {
    for (const sign of (style==='poison' ? [-1,1] : [1])) {
      const cut = u => [x+d*(u*50-33),y+sign*(u*21-13)];
      const pts = [cut(Math.max(0,f*1.85-.94)),cut(Math.min(1,f*1.85))];
      path(g,color,5,pts);
      path(g,'#fff',1.4,pts);
    }
    return;
  }
  const r = style==='hammer' || style==='crush' ? 33 : 28;
  const a = -1.85 + f*3.65;
  for (let i=0;i<15;i++) {
    const k = i/15;
    const pt = theta => [x+d*(Math.cos(theta)*r-r+4),y+Math.sin(theta)*r];
    const angle = a-k*1.69;
    if (angle < -1.85) continue;
    const pts = [pt(angle),pt(angle-.15)];
    path(g,color,7*(1-k)+.2,pts);
    path(g,'#fffce1',2.4*(1-k)+.2,pts);
  }
  if (style==='rage') {
    for (let j=0;j<9;j++) mote(g,x-d*(12+j*3),-j*3-(t*110+j*11)%24,3,j%2?color:'#ffb157');
  }
}

function dragonBreath(g,m,tx,t,height) {
  const pose=samplePose(m,t);
  const x=pose.x+m.dir*(26+4*pose.strike)*m.scale;
  const y=-(30+pose.lift-pose.lean*26)*m.scale-(m.hover||0);
  const royal=m.style==='royalFire';
  const core=royal?'#fffbe3':'#ffdc56';
  const tip=ramp(t,.22,CONTACT);
  const base=ramp(t,.58,.77);
  if(base>=1) return;
  g.save();
  g.globalCompositeOperation='lighter';
  light(g,x,y,8+16*ease(t,0,.2)*(1-base),'#ff661a');
  if(tip>0){
    for(let i=0;i<26;i++){
      const a=mix(base,tip,i/25);
      const dx=mix(x,tx,a), dy=mix(y,-height,a)-Math.sin(a*Math.PI)*4;
      const width=(1+a*3)*(royal?2.1:1.5);
      const ripple=Math.sin(31*a-42*t);
      mote(g,dx,dy+ripple*width,2*width,'#eb3412');
      mote(g,dx,dy-ripple*width*.72,2*width,'#ff7418');
      mote(g,dx,dy,width,core);
      if(royal) {
        const spiral=Math.sin(a*13-t*24)*11;
        mote(g,dx,dy+spiral,4,'#bd55ff');
        mote(g,dx,dy-spiral,3,'#ffeb74');
      }
      if(i%3===0) mote(g,dx,dy-width*(2+Math.sin(i*7+t*34)),2,'#ffb537');
    }
    light(g,mix(x,tx,tip),mix(y,-height,tip),14,'#ffb62e');
  }
  g.restore();
}

function missile(g,m,tx,t) {
  const {origin,dir:d,style,color,scale} = m;
  const arrow = style==='arrow' || style==='ice_lance';
  const release = arrow ? .225 : .24;
  const f = ramp(t,release,CONTACT);
  const releasePose = samplePose(m, Math.min(release,t));
  const staff = /^hero_(mage|necromancer|druid)$/.test(m.sprite);
  const x0 = releasePose.x+d*scale*(arrow?15:style==='chord'?9:staff?8+14*Math.sin(releasePose.angle):14);
  const y0 = -scale*(arrow?18:style==='chord'?13:staff?16+15*Math.cos(releasePose.angle):22);
  const y1 = -m.height;
  if (t<release) {
    light(g,x0,y0,5+15*t/release,color);
    if (!arrow) ring(g,x0,y0,12*(1-t/release)+1,'#fff8b2',1);
    return;
  }
  if (style==='drain' && t>=CONTACT) {
    for (let j=0;j<3;j++) {
      const s=ramp(t,CONTACT+j*.045,.91+j*.04);
      const x=mix(tx,origin,s), y=mix(y1,y0,s)-Math.sin(s*Math.PI)*(16+j*8);
      light(g,x,y,9,color);
      mote(g,x,y,3,'#ffebff');
    }
    return;
  }
  if (t>CONTACT) return;
  if (style==='thunder') {
    const pts = Array.from({length:10},(_,i)=>[tx+Math.sin(i*17+t*50)*7,mix(-124,-4,i/9)]);
    path(g,color,5,pts); path(g,'#fff',1.6,pts);
    return;
  }
  const arc = arrow ? 2 : style==='thorn' ? -12 : 11;
  const point = u => [mix(x0,tx,u),mix(y0,y1,u)-Math.sin(Math.PI*u)*arc];
  const [x,y] = style==='meteor' ? [tx-d*40*(1-f),mix(-100,y1,f)] : point(f);
  if (style==='thorn') {
    const pts=[];
    for (let i=0;i<=20;i++) {
      const [a,b]=point(f*i/20);
      pts.push([a,b+Math.sin(i*.65)*3]);
      if (i%4===2) path(g,'#c1ff6a',2,[[a,b],[a-5*d,b-8]]);
    }
    path(g,'#217954',5,pts); path(g,color,2,pts);
  } else if (style==='chord') {
    for(let j=0;j<3;j++) {
      const [a,b]=point(Math.max(0,f-j*.15));
      note(g,a,b+Math.cos(j*3+t*16)*8,j===1?'#99faff':color);
    }
    ring(g,x,y,5+f*11,'#ffb7ed',1.5,1.2);
  } else if (arrow) {
    const dy=(y1-y0)/Math.max(1,Math.abs(tx-x0));
    const pts=[[x-d*29,y-29*dy],[x,y]];
    if (style==='ice_lance') {
      path(g,color,6,pts);
      for (let i=0;i<8;i++) mote(g,x-i*4*d,y+Math.cos(i*8+t*40)*5,2,color);
    }
    path(g,'#fffee6',1.7,pts);
    path(g,color,2,[[x-7*d,y-4],[x,y],[x-7*d,y+4]]);
    path(g,color,2,[[x-31*d,y-3],[x-25*d,y],[x-31*d,y+3]]);
  } else {
    for (let j=10;j>=0;j--) {
      const [a,b] = style==='meteor' ? [x-j*d*2,y-j*4] : point(Math.max(0,f-j*.035));
      mote(g,a,b+Math.sin(j*4+t*35)*2,Math.max(1,8-j),j<3?'#ffe6af':color);
    }
    light(g,x,y,16,color);
    const r=style==='fireball' || style==='meteor' ? 14 : 9;
    mote(g,x,y,r,color); mote(g,x,y,r*.6,'#fffadc');
    if (style==='skull' || style==='drain') {
      mote(g,x,y,12,'#dcc5ff'); mote(g,x,y+6,7,'#e9d5ff');
      for (const j of [-3,3]) mote(g,x+j,y,3,'#341654');
    }
    if (style==='arcane') ring(g,x,y,10,'#ceeeff',1.4);
  }
}

export function paintMotion(g,m,t) {
  if (t<0 || t>=1) return;
  const {color,style,targets} = m;
  g.save();
  g.lineJoin = 'round';
  g.globalAlpha = Math.min(1,t*12,(1-t)*5);
  if(m.companion){
    companionEffect(g,m,t,samplePose(m,t),CONTACT);
  } else if(m.signature){
    if(style==='breath' || style==='royalFire') {
      targets.forEach((x,i)=>dragonBreath(g,m,x,t,m.heights?.[i] ?? m.height));
    }
    else monsterEffect(g,m,t,samplePose(m,t),CONTACT);
  } else if (m.self) {
    // the aura is as tall as whoever it is for
    for (const [i,x] of targets.entries()) {
      const k = (m.heights?.[i] ?? m.height) / 24;
      g.save(); g.translate(x,0); g.scale(k,k);
      aura(g,0,t,style,color);
      g.restore();
    }
  } else if (m.close) {
    slash(g,m,t);
    if (style==='rage' && t<.47) light(g,samplePose(m,t).x,-22,29,color);
    if (targets.length>1 && t>.37 && t<.66) {
      const r = ramp(t,.37,.66);
      const start = Math.min(...targets)-15;
      const end = Math.max(...targets)+15;
      path(g,color,3,[[start,-12-8*r],[(start+end)/2,-6],[end,-12-8*r]]);
    }
  } else {
    for (const x of targets) missile(g,m,x,t);
  }
  if (!m.self && t>=CONTACT) {
    const v = ramp(t,CONTACT,.92);
    g.globalAlpha = 1-v;
    for (const [i,x] of targets.entries()) {
      const y = -(m.heights?.[i] ?? m.height);
      light(g,x,y,20+12*v,color);
      if (heavy.has(style)) {
        ring(g,x,-1,4+v*47,color,2,.2);
        for (let i=-3;i<=3;i++) mote(g,x+i*(5+v*9),-Math.sin(v*Math.PI)*((i*i*13)%17+3),3,'#eea451');
      }
      for (let i=0;i<(m.critical?16:10);i++) {
        const a=i*2.4;
        const pt=r=>[x+Math.cos(a)*r,y+Math.sin(a)*r+v*v*9];
        const r=(10+v*25)*(.6+(i%4)*.21);
        path(g,i%2 ? color : '#fff9d9',2.3-v,[pt(r*.53),pt(r)]);
      }
      if (style==='ice_lance') ring(g,x,y,8+v*19,'#92f7ff',2);
    }
  }
  g.restore();
}


// Once-per-turn class powers can also fire on the board before entering a dungeon.
export function paintPower(g, costumed, x, t, foe = null) {
  const sprite = plain(costumed);
  if (t < 0 || t >= 1) return;
  g.save();
  g.globalAlpha = Math.min(1, t*10, (1-t)*4);
  const c = colors[basic[sprite]];
  const target = sprite === 'hero_ranger' && foe !== null ? foe : x;
  const rise = ease(t,0,.55);
  ring(g,target,-1,30*rise,c,1.5,.21);
  switch (sprite) {
    case 'hero_warrior':
      for(let i=0;i<3;i++){
        const r=52*ramp(t,.1*i,.65+.1*i);
        for(const d of [-1,1]) path(g,i%2?'#ffed93':'#ff542d',3-i*.6,
          [[x+d*r*.6,-9],[x+d*r,-30],[x+d*r*.8,-47]]);
      }
      break;
    case 'hero_mage': {
      const pt=i=>[x+27*Math.cos(i*TAU/5+t*3),-33+27*Math.sin(i*TAU/5+t*3)];
      path(g,'#b8e9ff',1.5,[0,2,4,1,3,0].map(pt));
      for(let i=0;i<5;i++) mote(g,...pt(i),5,c);
      break;
    }
    case 'hero_rogue':
      for(let i=0;i<8;i++){
        const f=ramp(t,i*.045,.68+i*.045);
        const xx=x+(1-f)*(60+i*3), yy=-21-Math.sin(f*Math.PI)*(20+i*3);
        ring(g,xx,yy,3.4,'#ffbd2e',2.5,.65+.35*Math.cos(20*t+i));
        mote(g,xx,yy,3,'#fff394');
      }
      break;
    case 'hero_paladin':
      light(g,x,-58,24,'#ffd340');
      crest(g,x,-58,'#fff29d');
      for(let i=0;i<10;i++){
        const pt=r=>[x+Math.cos(i*TAU/10+t)*r,-58+Math.sin(i*TAU/10+t)*r];
        path(g,c,2,[pt(11),pt(11+12*rise)]);
      }
      break;
    case 'hero_necromancer':
      for(const d of [-1,1]){
        const xx=x+30*d, yy=-34*rise;
        light(g,xx,yy,20,c);
        mote(g,xx,yy,14,'#ede2ff'); mote(g,xx,yy+7,8,'#ede2ff');
        for(const j of [-3,3]) mote(g,xx+j,yy,4,'#30135e');
      }
      break;
    case 'hero_ranger':
      for(let j=-3;j<=3;j++){
        const dx=j*8, h=17*Math.sin(t*Math.PI);
        path(g,'#c6ffe2',3,[[target+dx,-1],[target+dx*(1-rise*.55),-h],[target+dx+8,-1]]);
      }
      break;
    case 'hero_druid':
      aura(g,x,t,'regrowth',c);
      for(const d of [-1,1]){
        const xx=x+28*d, yy=-27*rise;
        mote(g,xx,yy,9,'#a6ffbb');
        for(let i=-1;i<=1;i++) mote(g,xx+i*6,yy-11+Math.abs(i)*3,4,'#a6ffbb');
      }
      break;
    case 'hero_bard':
      for(let j=0;j<8;j++){
        const a=j*2.4+t*4;
        note(g,x+Math.cos(a)*(14+t*33),-12-((t*60+j*8)%53),j%2?c:'#a5ffff');
      }
      break;
  }
  g.restore();
}

// Local time dilation preserves the authoritative contact frame and the next input deadline.
export function impactTime(t) {
  const d=t-CONTACT, f=Math.min(1,Math.abs(d)/.26);
  return CONTACT+d*(1-.82*(1-f)**2);
}

// The floor is y = 0, the blow lands at y.
export function finisher(g,costumed,x,y,t) {
  const sprite = plain(costumed);
  if(t<0 || t>=1) return;
  if(sprite?.startsWith('comp_') || sprite==='monster_skeleton' || sprite==='monster_wolf')return companionFinish(g,sprite,x,y,t);
  const style=basic[sprite] || 'sweep', c=colors[style], r=16+34*(1-(1-t)**3);
  g.save();
  g.translate(x,y);
  g.globalAlpha=1-ease(t,.43,1);
  g.lineCap='round';
  g.globalCompositeOperation='lighter';
  light(g,0,0,32*(1-t),c);
  const radial=(n,fn)=>{
    for(let j=0;j<n;j++){
      g.save(); g.rotate(TAU*j/n+t*1.4); fn(j); g.restore();
    }
  };
  if(style==='sweep'){
    for(const d of [-1,1]){
      g.save(); g.rotate(d*.78);
      for(const [w,col] of [[6,c],[2,'#fff6b6']]) path(g,col,w,[[-r,3],[-8,-4],[r*.55,-4],[r,0]]);
      g.restore();
    }
  }else if(style==='stab'){
    radial(7,()=>{
      path(g,c,3,[[r+12,-4],[r*.4,0],[r+9,3]]);
      path(g,'#caffef',1.5,[[r+13,-4],[r*.4,0]]);
    });
  }else if(style==='hammer'){
    radial(12,()=>path(g,c,2,[[r*.6,0],[r,0]]));
    ring(g,0,0,r*.66,c,2);g.scale(2.2,2.2);crest(g,0,0,'#fff0ab');
  }else if(style==='arrow'){
    for(let j=-3;j<=3;j++){
      const bottom=Math.min(-y,(t-.42)*145+Math.cos(j*9)*22);
      const a=j*9-bottom*.45;
      path(g,c,2,[[a+21,bottom-46],[a,bottom],[a-1,bottom-7]]);
      path(g,'#fcffda',1,[[a+7,bottom-5],[a,bottom]]);
    }
  }else if(style==='arcane'){
    ring(g,0,0,r,c,2);ring(g,0,0,r*.85,c,1);
    radial(6,()=>{path(g,c,1,[[r,0],[-r*.5,r*.866]]);mote(g,r,0,5,'#eedfff');});
  }else if(style==='skull'){
    for(let i=-1;i<=1;i++){
      const a=i*r*.72,b=15-r+Math.abs(i)*10;
      light(g,a,b,19,c);mote(g,a,b,13,c);mote(g,a,b+6,8,c);
      g.save();g.globalCompositeOperation='source-over';
      for(const d of [-3,3])mote(g,a+d,b,3,'#280945');
      g.restore();
    }
  }else if(style==='thorn'){
    for(let i=-3;i<=3;i++){
      const a=i*10,b=26-r*1.3+Math.abs(a)*.55;
      path(g,c,3.5,[[a,-y],[a-i*2,b+16],[a,b]]);
      path(g,'#e4ff84',2,[[a,b+16],[a+8,b+6]]);
    }
  }else{
    for(let i=0;i<3;i++)ring(g,0,0,r-i*6,c,1.5,.7);
    for(let i=0;i<6;i++) note(g,r*Math.cos(i*TAU/6+t),r*.72*Math.sin(i*TAU/6+t),c);
  }
  g.restore();
}

// Embers, molten cracks and heat are drawn behind the fighters in stage space.
export function bossHall(g,time,ground,rage) {
  g.save();
  g.fillStyle=rage?'#7e091283':'#55102f70';
  g.fillRect(-100,ground-170,580,210);
  g.globalCompositeOperation='lighter';
  g.globalAlpha=.57;
  light(g,246,ground-30,94+6*Math.sin(time*3),rage?'#ff4214':'#c9381c');
  g.globalAlpha=.64;
  for(const x of [55,325,84,296]){
    const y=ground-15;
    for(let j=0;j<9;j++){
      const h=12+12*Math.sin(time*6+x+j*21)+j*3;
      path(g,j%2?'#f43919':'#ff8727',2,[[x+j-4,y],[x+j-6,y-h*.36],[x+4*Math.cos(h),y-h]]);
    }
    light(g,x,y-9,27,'#ff521b');
  }
  for(let j=0;j<13;j++){
    const x=j*32,y=ground+5+(j%3)*6;
    g.globalAlpha=.42+.3*Math.sin(j+time*2);
    path(g,'#ff6021',1.3,[[x,y],[x+20,y-3],[x+15,y-1],[x+36,y-2]]);
  }
  for(let j=0;j<65;j++){
    const t=(time*(rage ? .53 : .29)+j*.317)%1;
    g.globalAlpha=Math.sin(t*Math.PI);
    mote(g,(j*87)%380+Math.sin(time*3+j)*6,ground+12-t*126,1+j%2,j%3?'#ff872e':'#ffed9c');
  }
  g.restore();
}

export function scatterLoot(g,burst,age) {
  const {canvas,x,y,duration}=burst, t=age/duration;
  if(t<0 || t>=1) return;
  g.save();
  g.translate(x,y);
  g.imageSmoothingEnabled=false;
  g.globalAlpha=1-ease(t,.12,.65);
  for(let j=0;j<12;j++)for(let i=0;i<12;i++){
    const vx=i*10-55, vy=j*10-55, seed=13*i+7*j;
    const dx=vx+t*(vx*1.2+32*Math.sin(seed)), dy=vy+t*(vy-70+32*Math.cos(seed))+t*t*113;
    const size=10*(1-t);
    g.drawImage(canvas,i*20,j*20,20,20,dx,dy,size,size);
  }
  g.globalAlpha=1-ease(t,.78,1);
  for(let i=0;i<14;i++){
    const q=ramp(t,i*.009,.92);
    const xx=(i-7)*8*q, yy=35-(1-q)*30-4*q*(1-q)*(41+i*19%37);
    if(i===4 || i===8){
      g.save();g.translate(xx,yy);g.rotate(.28*Math.sin(8*q+i));
      g.fillStyle='#fadb76';g.fillRect(-5,-8,10,16);g.fillStyle='#423062';g.fillRect(-4,-7,8,14);
      mote(g,0,0,4,'#c8a2ff');g.restore();
    }else{
      const w=1+3*Math.abs(Math.cos(18*q+i));
      g.fillStyle='#b45715';g.fillRect(xx-w,yy-4,2*w,9);
      g.fillStyle='#ffca2b';g.fillRect(xx-w,yy-4,2*w,7);
      mote(g,xx-1,yy-2,2,'#fff9b6');
    }
  }
  g.restore();
}
