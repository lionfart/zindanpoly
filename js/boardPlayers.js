import {drawChibi} from './chibi.js';

const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const ink='#100d23', gold='#ffcf60';

// Project the pawn outside the ring of tiles. Scoring a few candidate positions lets
// four portraits share a square without covering the other players, numbers or dice.
export function placePawns(heroes,tiles,view) {
  const {width,height,ratio,center,tilt,dice,top,bottom,obstacles=[],sign}=view;
  const placed=[];
  for (const hero of heroes) {
    const {x,y,k}=hero;
    // A zoomed follow camera can leave whole sections of the board off screen.
    if(x < -24*k || x > width+24*k || y < -16*k || y > height+16*k)continue;
    const radius=clamp(18*k,15*ratio,25*ratio)+(hero.active?2:0)*ratio;
    const padding=radius+5*ratio;
    const dx=x-center.sx,dy=y-center.sy;
    const sx=Math.sign(dx),sy=Math.sign(dy);
    const angle=tilt ? Math.atan2(hero.rowEdge ? sy : 0,hero.colEdge ? sx : 0)
      : Math.atan2(Math.abs(dy)<k ? 0 : sy,Math.abs(dx)<k ? 0 : sx*.1);
    let best,score=Infinity;
    // The start corner is close to the bottom controls. Fan out on either side.
    const nearDock=dy>0 && bottom-y<2*radius+45*k;
    const gap=radius+Math.max(11*ratio,k*(dy<0?52:nearDock?28:41));
    for(const extra of [0,1,2.2,3.4]) {
      const distance=gap+extra*radius;
      for(let j=0;j<20;j++){
        const a=angle+(j%2?-1:1)*Math.ceil(j/2)*Math.PI/10;
        const px=x+Math.cos(a)*distance,py=y+Math.sin(a)*distance;
        const cx=clamp(px,padding,width-padding);
        const cy=clamp(py,top+padding,bottom-padding);
        let cost=(Math.abs(px-cx)+Math.abs(py-cy))*.7+j*radius*.085+extra*radius;
        if(sign && Math.abs(cx-sign.x)<sign.halfWidth+padding &&
          Math.abs(cy-sign.y)<sign.halfHeight+padding) cost+=radius*14;
        for (const box of obstacles) {
          if(cx+padding>box.left*width && cx-padding<box.right*width &&
            cy+padding>box.top*height && cy-padding<box.bottom*height) cost+=radius*24;
        }
        if (dice && Math.hypot(cx-dice.sx,(cy-dice.sy)*1.45)<dice.r+padding) cost+=radius*32;
        for (const other of placed) {
          const overlap=other.radius+padding-Math.hypot(cx-other.sx,cy-other.sy);
          if(overlap>0) cost+=overlap*90;
        }
        if(cost>=score)continue;
        for(const tile of tiles){
          const tx=Math.abs(cx-tile.sx);
          if(tx>padding+tile.r)continue;
          // Tile props reach higher than their bases.
          const ty=Math.max(0,Math.abs(cy-(tile.baseY??tile.sy)+tile.r*.34)-tile.r*.65);
          const overlap=padding+tile.r*.63-Math.sqrt(tx*tx+ty*ty);
          if(overlap>0)cost+=overlap*9;
        }
        if(cost<score){score=cost;best={sx:cx,sy:cy};}
      }
      if(score<radius*.6)break;
    }
    placed.push({...hero,...best,radius,r:Math.max(radius+ratio*2,19*ratio)});
  }
  return placed;
}

// The outer touch padding is shared fairly between neighbouring portraits.
// The centre of a tile remains selectable, including when a player stands on it.
export function pawnAt(boxes,point,tiles) {
  let nearest=null, distance=Infinity;
  for(const pawn of boxes) {
    const d=Math.hypot(point.x-pawn.sx,point.y-pawn.sy);
    if(d<=pawn.r && d<distance){distance=d;nearest=pawn;}
  }
  if(nearest && distance>nearest.radius &&
    tiles.some(t=>Math.hypot(point.x-t.sx,point.y-t.sy)<distance)) return null;
  return nearest;
}

export function drawTether(g,pawn) {
  const {x,y,sx,sy,radius,active,player}=pawn;
  const dx=sx-x,dy=sy-y,dist=Math.max(1,Math.hypot(dx,dy));
  const start=Math.max(0,Math.min(dist-radius,pawn.k*(dy>0?27:18)));
  g.save();
  g.lineCap='round';
  g.beginPath();g.moveTo(x+dx*start/dist,y+dy*start/dist);g.lineTo(sx,sy);
  g.lineWidth=radius*.23;g.strokeStyle=ink;g.stroke();
  g.lineWidth=radius*.11;g.strokeStyle=active?gold:player.color;g.stroke();
  g.translate(x+dx*start/dist,y+dy*start/dist);
  g.rotate(Math.PI/4);
  const a=radius*.19;
  g.fillStyle=ink;g.fillRect(-a,-a,2*a,2*a);
  g.fillStyle=player.color;g.fillRect(-a*.7,-a*.7,1.4*a,1.4*a);
  g.restore();
}

export function drawPawn(g,pawn,t,hovered) {
  const {player,sx,sy,active,radius,idx}=pawn;
  g.save();
  g.translate(Math.round(sx),Math.round(sy));
  g.scale(radius/20,radius/20);
  const circle=(r,c)=>{
    g.fillStyle=c;g.beginPath();g.arc(0,0,r,0,2*Math.PI);g.fill();
  };
  if(active || hovered) {
    const pulse=hovered?1:.65+.25*Math.sin(t*4);
    g.globalAlpha=pulse;
    circle(24,hovered?'#fffee166':'#ffb53866');
    g.globalAlpha=1;
  }
  circle(21.5,ink);
  circle(20,hovered?'#fffbea':active?gold:'#c7bcdb');
  circle(18.5,ink);
  circle(17.5,player.color);
  circle(15,ink);
  g.save();
  g.clip();
  g.fillStyle=player.color;g.globalAlpha=.28;g.fillRect(-16,-16,32,32);g.globalAlpha=1;
  g.translate(-1,28.6);
  g.scale(1.12,1.12);
  drawChibi(g,player.sprite,{t:t+idx,portrait:true});
  g.restore();
  if(active){
    g.save();g.translate(0,-20);
    g.beginPath();g.moveTo(-9,-6);g.lineTo(-4,-3);g.lineTo(0,-9);g.lineTo(4,-3);g.lineTo(9,-6);
    g.lineTo(7,1);g.lineTo(-7,1);g.closePath();
    g.strokeStyle=ink;g.lineWidth=2.5;g.stroke();g.fillStyle=gold;g.fill();
    g.fillStyle='#fff5b2';g.fillRect(-6,-2,12,1);g.fillStyle='#ea4859';g.fillRect(-1,-5,3,3);
    g.restore();
  }
  g.translate(14,13);
  circle(8.1,ink);circle(7,active?gold:player.color);circle(5.6,'#1e1934');
  g.font='bold 10px Arial';g.fillStyle='#fff9de';g.textAlign='center';g.textBaseline='middle';g.fillText(String(idx+1),0,.5);
  g.restore();
}
