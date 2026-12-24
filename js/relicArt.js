// Forty-pixel inventory sprites. The same pixels feed the tray, portraits, board and casts.
// Facets run from an outline on the lower right to a specular edge on the upper left.
const ramp = s => s.split(' ').map(x=>'#'+x);
const G=ramp('6b3026 b45624 f5942f ffd363 fff5b0'), S=ramp('252344 494974 798cb9 bfddf9 f6ffff'),
  R=ramp('591338 9c1843 ed3446 ff8052 ffe290'), B=ramp('1e235b 374ab2 238ce8 59ebff d5ffff'),
  V=ramp('351753 692c9d a653e9 e799ff fff2ff'), M=ramp('0f3946 107765 26c492 90ffbe e7fff0'),
  L=ramp('31351e 487f32 98ce32 d9ff63 fcffd0'), P=ramp('601651 a42174 f94894 ff95bf fff3de'),
  O=ramp('881938 d83c21 ff751a ffb532 fff59c'), D=ramp('141127 28223f 433966 726195 b29cce'),
  T=ramp('452038 793b39 ac5c3a e09056 ffce82'), W='#fffbd7', K='#130e24';
export const relics={};
function define(id,palette,gesture,mote,draw){
  relics[id]={palette,gesture,mote,draw};
}

const N=40;
function pen(){
  const cells=Array(N*N).fill(null);
  function put(x,y,color){
    x=Math.round(x);y=Math.round(y);
    if(x>=0&&x<N&&y>=0&&y<N)cells[y*N+x]=color;
  }
  function box(c,x,y,w=1,h=w){
    for(let j=0;j<h;j++)for(let i=0;i<w;i++)put(x+i,y+j,c);
  }
  function line(c,w,...points){
    for(let i=2;i<points.length;i+=2){
      const x=points[i-2],y=points[i-1],dx=points[i]-x,dy=points[i+1]-y;
      const n=Math.max(1,Math.abs(dx),Math.abs(dy));
      for(let t=0;t<=n;t++)box(c,x+dx*t/n-(w-1)/2,y+dy*t/n-(w-1)/2,w);
    }
  }
  function oval(c,x,y,a,b=a){
    for(let j=-b;j<=b;j++)for(let i=-a;i<=a;i++)
      if((i/a)**2+(j/b)**2<=1.035)put(x+i,y+j,c);
  }
  function poly(c,...p){
    for(let y=0;y<N;y++){
      const edges=[];
      for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
        const a=p[i+1],b=p[j+1];
        if((a>y)!==(b>y))edges.push(p[i]+(p[j]-p[i])*(y-a)/(b-a));
      }
      edges.sort((a,b)=>a-b);
      for(let i=0;i<edges.length;i+=2)
        for(let x=Math.ceil(edges[i]);x<=edges[i+1];x++)put(x,y,c);
    }
    line(c,1,...p,p[0],p[1]);
  }
  function gem(c,x,y,r){
    poly(c[1],x,y-r,x+r,y,x,y+r,x-r,y);
    poly(c[3],x,y-r,x+r-1,y,x-r+1,y);
    poly(c[2],x,y+r-1,x,y,x-r+1,y);
    line(c[4],1,x-r+1,y,x,y-r+1);
    put(x,y-1,W);
  }
  function star(x,y,c=W,r=3){
    line(c,1,x-r,y,x+r,y);line(c,1,x,y-r-1,x,y+r+1);box(c,x-1,y-1,3);
    put(x,y,'#ffffff');
  }
  function band(c,x,y,w,h){
    box(c[0],x,y,w,h);box(c[2],x+1,y,w-2,h-1);
    box(c[3],x+2,y,w-5,1);box(c[4],x+3,y,2,h-1);
  }
  function mirror(fn){
    for(const d of [-1,1])fn((x)=>20+x*d,d);
  }
  function coin(x,y,r=4){
    oval(G,x,y,r);oval(G[1],x,y,r-2);box(G[3],x-1,y-r+2,2,2*r-3);put(x-1,y-r+2,W);
  }
  function wing(x,y,d,c=S){
    const a=n=>x+d*n;
    for(let j=2;j>=0;j--){
      const t=12-j*2,v=y-10+6*j;
      poly(c,a(0),y+j*2-3,a(t),v,a(t-2),v+5,a(2),y+j*2+1);
      line(c[4],1,a(1),y+j*2-3,a(t),v);
    }
  }
  function horn(x,y,d,c=G){
    const a=n=>x+d*n;
    poly(c,x,y,a(4),y-4,a(6),y-12,a(9),y-6,a(9),y-1,a(3),y+5);
    line(c[4],1,x,y,a(4),y-4,a(6),y-11);
    line(c[1],1,a(4),y-3,a(7),y-2);
  }
  function bolt(c,x=20,y=19,s=1){
    const a=(...v)=>v.map((n,i)=>Math.round((i%2?y:x)+n*s));
    poly(c,...a(1,-14,9,-14,1,-2,8,-2,-7,15,-2,3,-9,3));
    line(W,1,...a(4,-12,-5,1,4,0,-4,10));
  }
  function flame(c,x=20,y=20,r=1){
    const form=(tone,s,offset)=>poly(tone,...[-11,3,-9,-6,-5,-1,1,-16,6,-5,6,0,10,-5,11,4,7,10,0,13,-8,10].map((n,i)=>Math.round(n*s*r+(i%2?y+offset*r:x))));
    form(c,1,0);form(c[3],.69,3);form(c[4],.37,7);
    line(W,1,x-5,y+4,x-4,y+7,x-1,y+8);
  }
  function skull(c,x=20,y=20,r=8){
    oval(c,x,y-2,r,r-1);band(c,x-r+3,y+2,2*r-5,5);
    for(const d of [-1,1]){
      oval(K,x+d*(r-4),y-1,2);put(x+d*(r-4),y,R[3]);
      box(K,x+2*d,y+4,1,3);
    }
    box(K,x-1,y+1,2,2);
  }
  function heart(c,x=20,y=20){
    oval(c,x-4,y-2,5);oval(c,x+4,y-2,5);
    poly(c,x-9,y,x+9,y,x,y+9);line(c[4],2,x-7,y-2,x-5,y-5,x-3,y-5);
  }
  function cross(c,x,y,r=6){
    line(c,4,x,y-r,x,y+r);line(c,4,x-r,y,x+r,y);line(W,1,x-1,y-r,x-1,y+1);line(W,1,x-r,y-1,x+r,y-1);
  }
  function bottle(c,shape=0){
    const glass=S;
    band(glass,15,7,11,12);
    if(shape===1)poly(glass,15,12,25,12,34,29,31,35,9,35,6,29);
    else oval(glass,20,24,shape===2?10:13,12);
    const a=shape===2?8:11;
    if(shape===1)poly(c,14,18,25,18,32,30,30,33,10,33,8,30);
    else oval(c,20,25,a,9);
    oval(c[3],20,18,a-3,2);
    band(T,16,3,9,5);band(G,13,7,15,4);band(G,14,12,13,3);
    line(W,2,20-a+1,24,20-a+2,21,20-a+4,19);
    put(24,19,W);box(c[4],24,28,2);
  }
  function shield(c,trim=G){
    poly(trim,5,11,20,4,35,11,33,24,28,31,20,37,12,31,7,24);
    poly(c,8,13,20,7,32,13,30,24,26,29,20,33,14,29,10,24);
    line(c[3],1,20,8,20,31);
    for(const x of [7,33])box(W,x-1,12,2);
  }
  function sword(c,short=false,broken=false){
    line(K,6,6,34,15,25);line(T,4,6,34,15,25);
    line(G[3],1,6,30,10,34);line(G[3],1,9,27,13,31);
    if(broken){
      poly(c,10,23,17,15,17,21,23,20,17,30);
      poly(c,20,12,26,6,36,3,34,12,27,18,25,12,20,16);
      line(W,1,21,13,34,5);
    }else{
      const u=short?31:36;
      poly(c,10,22,u-8,41-u,u,40-u,u-1,48-u,18,30);
      poly(c[3],11,22,u-8,42-u,u-1,41-u,14,26);
      line(W,1,12,21,u-8,42-u,u-1,41-u);line(c[1],1,18,27,u-4,45-u);
    }
    line(G,5,6,19,14,26,21,34);line(W,1,5,17,16,27,21,32);
    gem(G,14,26,6);gem(c===S?R:c,14,26,4);gem(G,5,35,3);
  }
  function hammer(c,trim){
    line(T,6,7,33,24,16);line(G[3],1,6,31,21,16);gem(trim,7,33,4);
    poly(c,10,10,18,2,37,21,29,29);
    for(const [x,y] of [[11,11],[26,26]])line(trim,5,x,y,x+8,y-8);
    line(W,1,12,8,18,2,35,19);
    gem(trim,24,15,7);gem(c,24,15,4);
  }
  function scroll(c){
    poly(G,8,8,33,8,30,32,6,32);
    poly(T[4],10,10,30,10,28,29,8,29);
    band(G,6,5,29,6);band(G,4,29,29,6);
    for(const y of [5,29]){band(c,8,y,4,6);band(c,26,y,4,6);}
    for(let j=0;j<4;j++)line(T[1],1,12,14+j*3,25-j,14+j*3);
    oval(c,20,20,9);
  }
  function bake(){
    const pixel=(x,y)=>cells[x+y*N];
    return cells.map((color,i)=>{
      const x=i%N,y=i/N|0;
      const up=pixel(x,y-1),left=pixel(x-1,y),right=pixel(x+1,y),down=pixel(x,y+1);
      if(!color)return up||left||right||down?K:null;
      if(typeof color==='string')return color;
      const shade=up!==color||left!==color?(!up||!left?4:3):
        down!==color||right!==color?0:pixel(x+2,y+2)!==color?1:
        pixel(x-3,y-3)!==color||x+y<30?3:2;
      return color[shade];
    });
  }
  return {put,box,line,oval,poly,gem,star,band,mirror,coin,wing,horn,bolt,flame,skull,heart,cross,bottle,shield,sword,hammer,scroll,bake};
}

// Forged gear and board workshops
define('eq_boots',O,'launch','jet',({band,box,poly,line,gem})=>{
  for(const [x,y] of [[4,7],[16,3]]){
    poly(O,x+1,y+19,x+7,y+19,x+3,y+29,x+2,y+25,x,y+26);
    line(W,1,x+3,y+20,x+3,y+25);
    poly(S,x+2,y+2,x+12,y+2,x+12,y+13,x+19,y+17,x+19,y+22,x+1,y+22);
    band(G,x+1,y,13,5);band(D,x,y+19,20,4);
    band(G,x+3,y+9,11,4);gem(R,x+7,y+11,3);box(W,x+14,y+16,3,1);
  }
});
define('eq_helm',S,'drop','horns',({horn,mirror,oval,band,box,gem,poly,line})=>{
  oval(S,20,22,13,13);mirror(x=>poly(D,x(3),23,x(12),22,x(10),34,x(5),31));
  box(K,8,23,25,6);band(G,18,8,5,24);band(G,6,19,29,5);
  mirror((x,d)=>{horn(x(9),16,d,G);line(B[3],2,x(4),27,x(9),25);box(W,x(10),21,2);});
  gem(B,20,21,4);
});
function glove({band,box,gem,poly,line},c,trim){
  poly(c,9,14,31,13,31,24,26,30,12,30,4,21,4,16,8,16,10,18);
  for(let j=0;j<4;j++){
    const y=[8,4,5,8][j];band(c,9+j*6,y,6,17-y);box(trim[2],10+j*6,y+5,4,2);
  }
  line(c[4],2,5,17,10,22);band(trim,10,28,20,8);gem(trim,20,21,7);gem(c===G?R:M,20,21,4);
}
define('eq_gauntlet',G,'punch','quake',p=>glove(p,G,S));
define('eq_amulet',O,'orbit','wyrm',({line,gem,oval,horn,mirror,poly})=>{
  line(G,3,6,4,11,12,20,17,29,12,34,4);
  oval(G,20,24,12);oval(R,20,24,9);
  mirror((x,d)=>horn(x(6),19,d,G));
  poly(G,12,18,22,16,29,25,24,28,18,23,15,31,10,26);
  gem(M,20,20,2);line(K,1,21,25,26,26);
});
function cloak(p,c,trim){
  const {poly,oval,gem,mirror,line}=p;
  poly(c,4,34,9,14,20,10,31,14,36,34,28,31,22,36,15,32,10,35);
  mirror(x=>{poly(c[1],x(10),17,x(5),33,x(9),30);line(trim[2],1,x(10),17,x(14),32);});
  oval(c,20,14,11,10);oval(K,20,16,8,6);
  line(trim,3,8,17,20,23,32,17);gem(trim,20,22,4);
}
define('eq_vamp_cloak',R,'fold','bats',p=>{
  cloak(p,R,G);p.mirror(x=>{p.poly(D,x(8),20,x(15),9,x(14),19);p.line(R[3],1,x(2),17,x(5),15);});
});
define('eq_crown',G,'ascend','corona',({poly,band,gem,star})=>{
  poly(G,4,11,12,18,14,10,17,16,20,6,24,16,27,10,29,18,36,11,31,30,9,30);
  band(G,7,26,27,6);
  for(const x of [6,20,34])gem(x===20?R:B,x,x===20?7:12,3);
  gem(G,20,23,7);gem(R,20,23,5);gem(M,12,24,2);gem(M,28,24,2);star(21,6);
});
define('eq_excalibur',G,'slash','sun',p=>{
  p.wing(14,25,-1);p.wing(17,28,1);p.sword(S);p.star(31,6,G[4],4);
});
function ring(p,c){
  p.oval(G,20,24,11,12);p.oval(null,20,25,7,8);p.gem(G,20,14,9);p.gem(c,20,14,6);
}
define('eq_winged_ring',B,'soar','wings',p=>{
  ring(p,B);p.mirror((x,d)=>p.wing(x(6),15,d));p.star(18,12);
});
define('eq_dragon_shield',R,'guard','scales',p=>{
  p.shield(R);
  for(let i=0;i<3;i++)for(let j=-1;j<2;j++)p.gem(R,20+j*(7-i),15+i*5,4);
  p.mirror((x,d)=>p.horn(x(6),15,d,G));p.gem(G,20,19,6);p.gem(M,20,19,3);
});
define('eq_rabbit_foot',M,'hop','clover',({line,oval,band,box,gem})=>{
  oval(G,26,9,6);oval(null,26,9,3);line(G,3,25,13,19,19);
  oval(S,17,24,8,10);oval(S,13,29,9,7);
  for(let x=7;x<18;x+=5)oval(P,x,31,2,3);
  band(G,13,13,14,6);gem(M,20,16,4);
  for(const [x,y] of [[28,23],[31,26],[25,26],[28,29]])oval(M,x,y,3);
  box(W,27,25,2);
});
function bow(p,c){
  p.line(S[4],1,4,12,18,22,28,36);
  p.line(c,5,5,12,12,12,18,7,26,8,33,15,33,22,28,28,28,35);
  p.line(G,3,23,7,33,17);p.line(G,3,6,34,30,10);
  p.poly(S,25,9,36,4,31,15);p.gem(c,29,11,3);
  for(let i=0;i<3;i++)p.line(c,2,5+i*3,29-i*3,6+i*3,34-i*3,10+i*3,35-i*3);
}
define('eq_elf_bow',M,'draw','arrows',p=>bow(p,M));
define('eq_storm_hammer',B,'smash','storm',p=>{p.hammer(S,G);p.bolt(B,23,15,.52);});
define('item_sword',O,'slash','embers',p=>{p.flame(O,23,17);p.sword(R);p.star(30,8);});
define('item_armor',B,'guard','plates',p=>{
  p.poly(S,7,8,16,6,20,12,24,6,33,8,31,23,28,34,12,34,9,23);
  p.mirror(x=>{p.oval(B,x(12),14,6,7);p.line(G,2,x(17),16,x(9),19);p.line(S[1],2,x(8),22,20,27);});
  p.band(G,11,29,19,4);p.gem(G,20,19,7);p.gem(B,20,19,5);
});
define('item_staff',V,'orbit','stars',p=>{
  p.line(G,4,6,34,26,14);p.line(W,1,4,34,22,16);
  p.oval(G,26,13,10);p.oval(D,26,13,8);p.gem(V,26,13,7);p.star(24,11);p.gem(V,6,34,3);
});
define('item_dagger',V,'lunge','shade',p=>{p.sword(V,true);p.star(31,9);p.gem(P,13,26,3);});
define('item_ring',P,'pulse','royal',p=>{ring(p,P);p.star(19,12);p.gem(G,7,18,3);p.gem(G,33,18,3);});

// Support
define('pot_rage',G,'lob','blast',p=>{
  p.oval(D,19,24,12);p.line(G,3,6,24,31,24);p.band(G,14,10,11,5);
  p.line(T,2,19,10,25,5,31,9);p.cross(G,19,24);p.star(31,9,O[3],4);
});
define('pot_fire',O,'tilt','breath',p=>{
  p.bottle(R,2);p.flame(O,20,25,.62);p.line(M,3,19,5,24,4,28,8);
});
define('pot_giant',L,'grow','lift',p=>{
  p.bottle(L,1);p.line(D,3,20,30,20,21);p.poly(G,13,26,20,18,27,26);p.box(G[3],18,24,5,7);
});
define('pot_polymorph',M,'hop','frogs',p=>{
  p.bottle(M);p.oval(L,20,26,9,5);
  p.mirror(x=>{p.oval(L,x(5),21,4);p.oval(W,x(5),21,2);p.box(K,x(5),20,2,3);});
  p.line(D[0],1,15,26,18,28,22,28,25,26);
});
function dice(p,c,spots){
  p.poly(c,6,12,20,5,34,12,34,28,20,35,6,28);
  p.poly(c[1],20,19,33,13,33,27,20,34);
  p.poly(c[3],7,12,20,6,33,12,20,18);
  p.line(c[4],1,6,12,20,19,34,12);p.line(c[4],1,20,20,20,34);
  for(const [x,y] of spots)p.oval(D[0],x,y,2);
  for(const [x,y] of [[24,21],[30,25]])p.oval(W,x,y,2);
}
const six=[[10,17],[16,20],[10,21],[16,24],[10,25],[16,28]];
define('pot_luck',G,'tumble','odds',p=>{dice(p,G,[[13,23],[25,12],[15,12]]);p.gem(M,28,24,6);p.star(10,9);});
define('pot_berserk',R,'quake','claws',p=>{
  p.bottle(R,1);p.mirror((x,d)=>p.horn(x(7),19,d,S));p.skull(S,20,26,7);
});
define('pot_midas',G,'pour','dust',p=>{
  p.bottle(G,2);for(let i=0;i<3;i++)p.coin(24+4*i,31-i*2);p.star(15,21);p.star(31,9,G[3]);
});
define('pot_dice_max',B,'tumble','sixes',p=>{
  dice(p,B,six);p.gem(G,20,12,4);p.star(31,8);
});
define('pot_vampire',P,'pulse','blood',p=>{
  p.mirror((x,d)=>p.wing(x(6),20,d,D));p.bottle(P,2);p.poly(W,15,21,19,21,18,28);p.poly(W,22,21,26,21,23,28);
});
define('pot_treasure_magnet',R,'pull','magnet',p=>{
  p.oval(R,20,24,13,12);p.box(R,7,11,27,14);p.box(null,15,8,11,17);p.oval(null,20,24,5);
  p.band(S,7,9,8,7);p.band(S,26,9,8,7);p.coin(21,7);p.bolt(G,20,19,.43);
});
define('pot_thunder',B,'lunge','fork',p=>{
  p.line(G,4,5,35,25,15);p.bolt(B,20,18);p.poly(S,20,11,36,4,29,20);p.gem(B,25,15,4);
});
define('pot_holy_water',B,'pour','drops',p=>{
  p.mirror((x,d)=>p.wing(x(6),20,d));p.bottle(B,2);p.cross(G,20,25,5);
});
define('pot_war_horn',G,'tilt','sound',p=>{
  p.poly(S,4,7,13,15,21,16,26,12,30,6,36,27,27,32,15,29,8,23);
  p.poly(G,3,5,10,10,6,15);p.line(G,6,28,6,35,27);p.line(G,4,16,16,13,27);p.gem(R,24,23,4);
});
define('pot_smoke',D,'lob','smoke',p=>{
  for(let i=0;i<4;i++)p.oval(S,19+Math.round(Math.sin(i*2)*8),7+4*i,4+i);
  p.oval(D,20,26,10);p.band(R,10,23,21,5);p.gem(S,20,25,5);p.gem(D,20,25,2);
});
define('pot_dragon_egg',O,'hatch','hatch',p=>{
  p.oval(R,20,23,12,13);p.oval(R,20,16,10,12);
  for(let j=0;j<3;j++)for(let i=-1;i<2;i++)p.gem(j===1?O:R,20+i*(j?7:5),11+j*8,4);
  p.line(G[4],2,10,21,15,19,21,25,24,20,30,18);
});

// Sabotage
function fiend(p,c,offset=0,y=20,r=11){
  const x=20+offset;
  p.oval(c,x,y,r);
  for(const d of [-1,1]){
    p.poly(G,x+d*(r-4),y-6,x+d*(r+2),y-r-3,x+d*r,y-2);
    p.line(K,3,x+d*2,y,x+d*(r-2),y-4);
    p.line(G[4],1,x+d*2,y+1,x+d*(r-4),y-1);
    p.poly(W,x+d*2,y+4,x+d*5,y+3,x+d*3,y+7);
  }
}
define('sab_enrage',R,'quake','rage',p=>{p.flame(O,20,18);fiend(p,R,0,23);p.star(27,19,R[3]);});
define('sab_clone',V,'split','twins',p=>{fiend(p,V,-7,15,9);fiend(p,B,6,24,10);});
define('sab_wandering',O,'pounce','tracks',p=>{
  p.oval(T,20,26,11,9);for(let i=0;i<4;i++)p.oval(O,8+i*8,i===1||i===2?10:14,3,5);
  p.box(W,19,20,3,7);p.box(W,19,29,3);
});
define('sab_armor',S,'guard','thorns',p=>{
  p.shield(D,S);p.mirror(x=>{for(let j=0;j<3;j++)p.poly(S,x(9-j*2),15+j*7,x(17-j*2),6+j*8,x(13-j*2),20+j*6);});
  p.skull(S);
});
define('sab_fog',L,'fold','mist',p=>{
  for(let i=0;i<5;i++)p.oval(L,9+i*5,23+Math.round(Math.cos(i*3)*4),6,7);
  p.oval(M,20,16,11);p.skull(L,20,17,10);p.oval(L,10,7,2);
});
define('sab_curse_blade',P,'shatter','shards',p=>{p.sword(S,false,true);p.line(P,2,13,10,21,15,19,19,29,23);});
define('sab_thief_imp',V,'pull','steal',p=>{fiend(p,V,-1,17,11);p.coin(25,29,7);p.line(D,4,9,24,18,31);});
define('sab_curse_dice',R,'tumble','crack',p=>{
  dice(p,R,[[13,23]]);p.line(K,3,23,5,18,12,22,16,17,28,20,34);p.line(W,1,25,6,20,11,24,16,19,27);
});
function chest(p,c,teeth){
  p.oval(c,20,15,15,10);p.band(c,5,24,31,10);p.box(K,5,16,31,9);
  p.band(G,4,12,33,5);p.band(G,4,24,33,4);
  for(const x of [8,29])p.band(G,x,28,4,6);
  if(teeth){
    for(let i=0;i<5;i++)p.poly(W,6+i*6,16,10+i*6,16,8+i*6,22);
    p.line(P,4,18,23,21,31,26,34,30,32);p.mirror(x=>p.line(O[3],2,x(3),11,x(9),8));
  }else p.gem(G,20,22,6);
}
define('sab_loot_burn',O,'hatch','cinders',p=>{chest(p,T,false);p.flame(O,20,16,.87);});
define('sab_trap_net',S,'drop','web',p=>{
  for(let i=-2;i<=2;i++){
    const r=15-3*Math.abs(i);
    for(const d of [-1,1])p.line(S[3],2,20-r+i*3,20+d*(r+i*3),20+r+i*3,20+d*(-r+i*3));
  }
  p.line(T,3,5,5,35,5,35,35,5,35,5,5);
  for(const x of [5,35])for(const y of [5,35])p.gem(R,x,y,3);
});
define('sab_double_trouble',P,'grow','mutate',p=>{p.mirror((x,d)=>p.horn(x(7),16,d,R));fiend(p,P,0,22);p.gem(G,20,16,5);p.gem(V,20,16,3);});
define('sab_ancient_titan',R,'smash','lava',p=>{p.bottle(D);p.bolt(R,19,24,.8);p.line(O[3],2,10,29,15,26,19,27,28,18);});
define('sab_banana',G,'tumble','slip',p=>{
  p.poly(G,3,31,9,21,17,19,19,6,25,5,23,19,33,21,37,28,25,25,20,22,19,34,11,36,14,25);
  p.line(W,2,4,29,11,22,18,21,21,8);p.band(T,19,4,7,4);
});
define('sab_mimic',P,'pounce','bite',p=>chest(p,V,true));
define('sab_bees',G,'quake','swarm',p=>{
  for(let i=0;i<5;i++)p.oval(G,20,10+i*5,14-Math.abs(2-i)*3,5);
  p.oval(K,20,26,4,6);
  for(const x of [7,32]){p.oval(S,x,13,4);p.oval(G,x,18,5,3);p.box(K,x-1,15,2,7);}
});
define('sab_dark_ritual',V,'orbit','sigil',p=>{
  p.oval(V,20,20,15);p.oval(D,20,20,12);p.line(P[3],2,20,32,12,12,30,23,10,23,28,12,20,32);p.gem(R,20,19,4);
});

// Utility and learned moves
define('util_heal',P,'rise','hearts',p=>{p.bottle(P);p.cross(M,20,25,5);p.star(10,12);});
define('util_escape',B,'fold','vanish',p=>{cloak(p,B,S);p.star(20,16);for(let i=0;i<4;i++)p.box(null,6+i*6,27+i,4);});
define('util_level',G,'ascend','level',p=>{
  p.oval(T,20,24,13,11);p.poly(T,11,6,28,6,23,17,16,17);p.band(G,12,12,17,4);p.coin(20,25,7);
  p.line(W,2,15,25,20,20,25,25);p.line(W,2,20,20,20,30);p.star(31,10);
});
define('util_steal',V,'pull','shadowGold',p=>{
  p.scroll(D);p.mirror(x=>p.line(M[3],2,x(2),20,x(6),17));p.coin(28,27,5);
});
define('util_free_upgrade',G,'smash','bricks',p=>{p.hammer(T,G);p.line(W,2,17,16,24,10,30,16);p.band(S,20,16,9,5);});
define('util_tax_all',R,'drop','seal',p=>{
  p.scroll(R);p.poly(G,14,16,18,19,20,14,23,19,26,16,24,24,16,24);p.line(W,1,16,23,24,23);
});
define('util_jackpot_raid',G,'unlock','vault',p=>{
  p.line(G,5,7,33,24,16);p.line(G,4,7,31,12,36);p.line(G,4,13,26,17,30);
  p.oval(G,26,13,10);p.oval(D,26,13,7);p.gem(B,26,13,6);p.star(24,11);
});
define('util_curse_rival',L,'quake','pins',p=>{
  p.line(T,7,7,19,20,25,33,19);p.line(T,7,13,33,20,22,27,33);p.oval(T,20,13,10);
  p.gem(R,20,24,4);p.mirror(x=>{p.line(K,2,x(2),10,x(6),14);p.line(K,2,x(6),10,x(2),14);});
  p.line(S[4],2,20,24,35,11);p.oval(L,35,11,3);
});
define('util_phoenix_feather',O,'soar','plumes',p=>{
  p.poly(O,9,30,10,19,14,11,16,16,18,8,34,3,32,16,25,18,30,19,22,26,9,30);
  p.line(G[4],2,5,35,30,7);p.line(G[3],2,17,23,25,21);p.line(W,1,21,16,23,9);p.star(31,9);
});
define('util_gold_rain',G,'pour','rain',p=>{p.scroll(B);p.coin(19,19,6);p.coin(10,28,4);p.coin(30,27,5);});
define('util_pickpocket',M,'pull','pocket',p=>{glove(p,D,T);p.coin(29,11,7);});
define('sk_fireball',O,'lob','fireball',p=>{p.scroll(R);p.flame(O);});
define('sk_thunder',B,'lunge','chain',p=>{p.scroll(B);p.bolt(G);});
define('sk_poison',L,'slash','venom',p=>{p.sword(L,true);p.oval(L,26,27,3,4);p.line(L[3],2,26,18,26,26);p.star(15,12,L[3]);});
define('sk_shield',B,'guard','ice',p=>{
  p.shield(B,S);for(let i=-1;i<2;i++)p.line(W,2,20+7*i,12+4*Math.abs(i),20-7*i,29-4*Math.abs(i));p.gem(B,20,20,5);
});
define('sk_heal',M,'rise','grace',p=>{p.mirror((x,d)=>p.wing(x(5),19,d));p.gem(G,20,21,14);p.gem(M,20,21,11);p.cross(S,20,21);});
define('sk_rage',R,'punch','vow',p=>{p.flame(R);glove(p,R,D);p.bolt(G,20,22,.56);});
define('sk_meteor',O,'drop','meteors',p=>{
  p.band(D,5,6,29,29);p.band(G,5,5,5,29);p.band(G,12,30,22,5);
  p.poly(O,12,21,31,8,26,25);p.oval(R,19,22,7);p.gem(O,19,22,5);p.line(W,1,17,19,26,14);
});
define('sk_smite',G,'smash','ray',p=>{p.oval(G,20,20,15);p.oval(D,20,20,12);p.wing(15,18,-1);p.wing(25,18,1);p.cross(G,20,20,9);p.gem(B,20,20,4);});
define('sk_ice_lance',B,'lunge','icicles',p=>{
  p.poly(B,5,35,12,18,36,4,23,28);p.poly(B[1],5,35,36,4,23,28);
  p.line(W,2,5,35,34,6);p.line(S[3],1,11,28,13,19,32,7);p.star(28,11);
});
define('sk_drain',V,'pull','souls',p=>{p.flame(V);p.skull(S,20,24,9);p.star(31,11,P[3]);});
define('sk_regrowth',M,'grow','leaves',p=>{
  p.oval(T,20,28,8,7);p.line(M,4,20,29,20,17,25,10);
  p.poly(L,20,22,8,19,4,8,15,11);p.poly(M,20,16,24,6,35,4,30,14);
  p.line(W,1,8,12,20,22);p.line(M[4],1,20,17,32,7);p.gem(L,20,28,4);
});

// Curses and fate
define('curse_chicken',R,'hop','chicks',p=>{
  p.oval(R,21,10,5,6);p.oval(S,16,24,12,9);p.oval(S,23,19,9,10);
  p.poly(G,28,16,36,19,28,21);p.box(K,24,15,3);p.oval(R,27,24,3);p.oval(S,13,25,7,5);
  for(const x of [13,20])p.line(G,2,x,32,x,36,x+3,36);
});
define('curse_tax',P,'drop','debt',p=>{p.scroll(P);p.skull(S,20,20,7);});
define('curse_hole',T,'pour','spill',p=>{
  p.oval(T,19,18,12,10);p.band(G,10,7,19,5);p.oval(K,23,23,6,4);p.coin(24,25);p.coin(30,32);p.coin(15,34,3);
});
define('curse_weakness',T,'shatter','rust',p=>{p.shield(T,D);p.line(K,3,18,6,24,16,15,19,23,34);p.box(O[2],12,14,3);});
define('curse_shackle',D,'pull','shackle',p=>{
  p.oval(S[1],13,14,9,9);p.oval(S[3],12,13,7,7);p.oval(K,13,14,5,5);p.band(S,4,18,18,6);p.box(R[2],11,20,4,3);
  for(const [x,y] of [[22,24],[27,27]]){p.oval(S[2],x,y,3,3);p.oval(K,x,y,1,1);}
  p.oval(D,29,31,7,6);p.oval(D[3],28,29,4,3);p.box(W,26,27,2);
});
define('ev_smith',O,'smash','forge',p=>{
  p.poly(S,3,18,36,18,33,25,26,26,29,34,10,34,14,26,7,24);p.line(T,4,13,10,32,5);p.band(G,9,5,10,12);p.star(16,18,O[3]);
});
define('ev_guild_dividend',G,'orbit','guild',p=>{p.shield(B,G);p.coin(20,20,8);p.star(30,10);});
define('ev_jackpot',B,'hatch','jewels',p=>{chest(p,T,false);p.gem(B,20,15,10);p.star(16,13);});
define('ev_robinhood',L,'draw','bounty',p=>{bow(p,T);p.coin(15,14,7);});
define('ev_level_blessing',V,'ascend','wisdom',p=>{p.scroll(V);p.star(20,20,G[3],7);p.gem(G,20,20,4);});

export function relicPixels(id){
  const def=relics[id];
  if(!def)return null;
  const brush=pen();
  def.draw(brush);
  return brush.bake();
}

const cache=new Map();
export function relicImage(id){
  if(!Object.hasOwn(relics,id))return null;
  if(!cache.has(id)){
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=N;
    const g=canvas.getContext('2d');
    relicPixels(id).forEach((c,i)=>{
      if(c){g.fillStyle=c;g.fillRect(i%N,i/N|0,1,1);}
    });
    cache.set(id,{canvas});
  }
  return cache.get(id).canvas;
}
export function relicURL(id){
  const canvas=relicImage(id);
  if(!canvas)return '';
  const entry=cache.get(id);
  return entry.url ||= canvas.toDataURL();
}

// A small, shared painted backdrop per elemental palette. Separate from the transparent sprite.
const skies=new Map();
export function relicSky(id){
  const pal=relics[id]?.palette;
  if(!pal)return '';
  if(skies.has(pal))return skies.get(pal);
  const canvas=document.createElement('canvas');
  canvas.width=100;canvas.height=56;
  const g=canvas.getContext('2d');
  const haze=g.createRadialGradient(50,29,3,50,29,54);
  haze.addColorStop(0,pal[2]);haze.addColorStop(.45,pal[1]);haze.addColorStop(1,'#100e28');
  g.fillStyle=haze;g.fillRect(0,0,100,56);
  for(let i=0;i<55;i++){
    g.fillStyle=i%4===1?pal[4]:pal[3]+'88';
    const x=(i*57)%98,y=(i*i*7+i*11)%47;
    g.fillRect(x,y,1,1);
    if(i%13===1){g.fillRect(x-1,y,3,1);g.fillRect(x,y-2,1,5);}
  }
  for(const flip of [false,true]){
    g.save();if(flip){g.translate(100,0);g.scale(-1,1);}
    for(let j=0;j<2;j++){
      g.fillStyle=j?'#100f23':'#15132e9c';
      for(let x=0;x<=50;x++){
        const y=29+j*10+Math.round(x*.43+Math.sin(x*.22+j*2)*4);
        g.fillRect(x,y,1,56-y);
      }
    }
    for(const [x,y] of [[4,15],[13,24],[22,32]]){
      g.fillStyle='#120e25';g.fillRect(x-3,y,7,35);
      for(let i=0;i<5;i++)g.fillRect(x-4+i,y-i*2,9-i*2,2);
      g.fillStyle=pal[3];g.fillRect(x+1,y+3,1,3);g.fillRect(x-1,y+9,1,2);
    }
    g.restore();
  }
  g.fillStyle=pal[3]+'50';g.fillRect(22,51,56,1);
  const url=canvas.toDataURL();skies.set(pal,url);return url;
}
