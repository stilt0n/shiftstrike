import {clamp,laneWidth} from './course.js';

import {takedown} from './traffic.js';
export {traffic,steer,takedown} from './traffic.js';

const atLane=x=>Math.round(x/laneWidth);
export function drop(r,lane,s,boss){
  const h={s,lane,age:0,boss,distance:s-r.s};
  r.hazards.push(h);
  if(r.hazards.length===1)r.event('mine',{x:lane*laneWidth,y:1,z:h.distance})
}
export function obstacles(r,dt){
  for(let i=r.hazards.length-1;i>=0;i--){
    const h=r.hazards[i];
    h.age+=dt;
    const v=r.rival;
    if(v&&!v.leaving&&r.s+v.z>=h.s&&atLane(v.x)===h.lane){
      takedown(r,'Mine takedown!');
      r.hazards.splice(i,1);continue
    }
    if(r.s<h.s)continue;
    if(atLane(r.x)===h.lane)r.hurt('mine');
    r.hazards.splice(i,1)
  }
}

const laserRange=368;
function armLaser(r,s,fast){
  // Lock the pulse to the track and a clock. Once armed, changing speed
  // changes only the arrival time, never the firing window.
  const grace=Math.max(0,143-r.speed)*.003+(r.mech ? .47 : 0);
  const on=fast?2.2+grace:.24;
  r.laser={s,age:0,fast,on,off:fast?on+1.18:1.86,active:false};
  r.overdrive=r.padBoost=0;r.hint=null;
  r.charge=Math.max(r.charge,.64);r.dry=false;
  r.event(fast?'laserFast':'laserSlow')
}
export function lasers(r,dt){
  const g=r.laser;
  if(!g){
    if(r.boss)return;
    const s=r.course.lasers[r.nextLaser];
    if(s!==undefined&&s-r.s<=laserRange){
      r.nextLaser++;
      // Read entry speed once, so both coasting and full-throttle
      // approaches get a gate that calls for a change of pace.
      if(s>r.s)armLaser(r,s,r.speed<181)
    }
    return
  }
  // Resolve at the exact crossing even if a frame also spans a pulse edge.
  const crossed=r.s>=g.s;
  g.age+=crossed?clamp(dt-(r.s-g.s)/r.speed,0,dt):dt;
  const live=g.age>=g.on&&g.age<g.off;
  if(live&&!g.active)r.event('laserOn');
  g.active=live;
  if(!crossed)return;
  r.laser=null;
  if(live)r.hurt('laser');
  else{
    r.lasersCleared++;r.event('laserClear');
    if(!r.boss)r.announce('Laser clear!','',.66,'cyan')
  }
}

function beginChase(r,first){
  const b=r.boss;
  b.phase='chase';b.age=0;b.cycle++;b.drops=0;
  b.nextDrop=first?1.12:1.28;
  // Break up the mine pattern with a lift, then a sprint on the next pass.
  b.pattern=b.cycle%2?['mine','mine','coast']:['mine','coast','boost'];
  r.charge=1;r.dry=false;r.hint=null;
  r.event(first?'boss':'chase',b)
}
export function beginBoss(r){
  const lv=r.course.level,max=[26,32,40][lv];
  r.rival=null;r.roadMine=null;r.laser=null;r.volley=null;r.hazards.length=0;
  r.boss={x:0,y:5,z:65,s:r.s+65,lead:65,limit:[252,236,223][lv],
    id:-1,hit:0,hp:max,max,cycle:0,window:[3.85,3.72,3.65][lv]};
  beginChase(r,true)
}
function failBoss(r,reason){
  r.done='lost';r.lastHit=reason;r.boss.phase=reason;r.volley=null;r.laser=null;r.hazards.length=0;
  if(reason==='bomb'){
    r.hole=Math.ceil((r.s+9)/2)*2;
    r.armor=0;
    r.event('bomb',{x:0,y:1,z:14})
  }else r.event('lose')
}
function shootBoss(r,b){
  const hit=r.aim===b;
  r.reload=.112;r.shot=1;r.event('shot',hit?b:null);
  if(!hit)return;
  b.hit=1;
  if(--b.hp>0){r.event('hit',b);return}
  b.phase='dead';b.age=0;
  r.volley=null;r.hazards.length=0;r.charge=1;r.dry=false;
  r.event('bossKill',b);
  r.announce('Boss destroyed!','Tap Car for the final sprint',1.9,'gold')
}
export function bossRace(r,dt){
  const b=r.boss,lv=r.course.level;
  b.age+=dt;b.hit=Math.max(0,b.hit-dt*7);
  if(b.phase==='dead')return;
  const chase=b.phase==='chase';
  // Pace independently of the player. Shield deployment allows a short
  // transition from skating to full throttle before the boss accelerates.
  let pace=58;
  if(chase){
    pace=[194,201,206][lv];
    // Surge away once per chase, then give a boosting car a chance to close.
    if(b.age>1.15&&b.age<2.34&&b.lead<100)pace+=47;
    if(b.cycle>1)pace=58+(pace-58)*clamp((b.age-.35)/.62);
    // The boss eases off while the barrier is live. A clean lift
    // still costs a little ground, recoverable on the next burst.
    if(r.laser&&!r.laser.fast)pace=173;
    if(b.age>5.5)pace=152
  }
  const minGap=chase?48:23;
  b.s=Math.max(b.s+pace*dt,r.s+Math.min(minGap,b.lead+dt*54));
  b.lead=b.s-r.s;
  // The exposed core sweeps toward the opening in its own volley.
  // Following the core lines up a shot while dodging the incoming barrage.
  const goal=chase?2.15*Math.sin(r.time*1.54):b.aimLane*laneWidth;
  b.x=goal+(b.x-goal)*Math.exp(-dt*6.7);
  b.y=4.65+.54*Math.sin(r.time*3.14)+(chase?1.2:0);
  b.z=b.lead;
  if(b.lead>=b.limit){failBoss(r,'bomb');return}
  if(b.s>=r.course.bossEnd){failBoss(r,'escaped');return}
  if(chase){
    if(b.age>=b.nextDrop&&!r.laser&&!r.hazards.length&&b.drops<b.pattern.length){
      const kind=b.pattern[b.drops];
      if(kind==='mine'){
        const s=r.s+[250,237,224][lv];
        drop(r,r.lane,s,true);
        if(lv===2||lv===1&&(b.drops===1||b.cycle>1)){
          // At the edge leave the middle free. From the middle either
          // edge can be reached in one swipe.
          const extra=r.lane===0?(Math.random()<.5?-1:1):-r.lane;
          drop(r,extra,s,true)
        }
      }else armLaser(r,r.s+laserRange,kind==='boost');
      b.drops++;b.nextDrop=b.age+[1.42,1.33,1.25][lv]
    }
    if(b.age>=5.94&&b.drops===b.pattern.length&&!r.hazards.length&&!r.laser&&b.lead<=68){
      b.phase='attack';b.aimLane=r.lane;b.age=0;r.hint=null;r.nextShot=r.time+.68;r.event('attack',b)
    }
  }else{
    if(b.age>=b.window)beginChase(r,false);
    else if(r.time>=r.nextShot&&b.window-b.age>[1.05,.9,.74][lv]){
      r.lockOn(b);
      if(r.targeted)b.aimLane=r.volley.shots.length===2?r.escapeLane:(r.lane===0?(b.cycle%2?-1:1):0)
    }
  }
  if(r.canFire&&r.holding&&r.reload<=0)shootBoss(r,b)
}
