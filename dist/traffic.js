import {clamp,laneWidth} from './course.js';
import {drop} from './encounters.js';

const approach=(x,goal,k,dt)=>goal+(x-goal)*Math.exp(-k*dt);
const adjacent=(r,side)=>r.lane===0?side:-r.lane;

function spawnRival(r,mark){
  const side=adjacent(r,r.nextRival%2?1:-1);
  const lane=r.lane+side;
  r.rival={lane,x:lane*laneWidth,y:.87,z:-8,side,grind:0,hit:0,age:0,shoving:false,
    nextPush:mark.variant===2 ? .75 : 1.05,leaving:false,variant:mark.variant,end:mark.end,
    damaged:false,rear:false,rush:0,rushAge:0,shovedUntil:-1};
}

function pullAhead(v){
  v.grind=0;v.shoving=false;v.rear=true;v.closing=false;v.cutIn=false;
  v.nextPush=v.age+2.15
}

export function takedown(r,reason){
  const v=r.rival;
  if(!v)return;
  // A stray volley knocks off the armour. A deliberate shove into a
  // marked lane wrecks even an intact car, as do mines, pins and rams.
  if(reason==='Friendly fire!'&&!v.damaged&&r.time>v.shovedUntil){
    v.damaged=true;v.hit=1;r.event('shove',v);
    r.combo={text:'Rival armor cracked!',until:r.time+.85};
    pullAhead(v);
    return
  }
  r.takedowns++;
  r.charge=Math.min(1,r.charge+.34);
  r.event('takedown',v);
  r.rival=null;
  r.combo={text:reason+'  +34% boost',until:r.time+1.08};
  r.hint=null
}

// Always honour a dodge or a shot alignment, even if a rival occupies the
// exit lane. A car can actively shove it into a mine or a drone's fire.
export function steer(r,dir,min=-1,max=1){
  const target=clamp(r.lane+dir,min,max),v=r.rival;
  if(target===r.lane)return;
  if(!v||v.leaving||target!==v.lane){
    if(v)v.grind=0;
    r.lane=target;return
  }
  if(v.rear&&v.z>4.5){
    r.lane=target;
    return
  }
  if(r.mech||r.danger||v.rush||v.z< -3.4){
    v.lane=r.lane;v.side=-dir;v.grind=0;v.nextPush=v.age+1.55;
    if(!r.mech&&v.z>=-3.4){
      v.hit=1;v.z=4.9;v.shovedUntil=r.time+1.1;
      r.event('shove',v)
    }
    r.lane=target;
    return
  }
  if(v.grind>0)return;
  if(v.lane===0){r.lane=0;v.lane=dir}
  v.rear=false;v.side=dir;v.hit=1;v.grind=.001;v.shoving=false;
  r.event('grind',v)
}

// A surviving rival can return for a second pass in the same firefight.
// Start the rush between volleys and give it its own independent clock.
function intercept(r){
  if(!r.rival)spawnRival(r,{variant:(r.nextWave+1)%3,end:r.wave.retreat+10});
  const v=r.rival;
  v.rush=[1.32,1.16,1.04][r.course.level];
  v.side=adjacent(r,v.side);v.lane=r.lane+v.side;
  v.rushAge=0;v.grind=0;v.rear=false;v.countering=false;
  r.intercepted=true;r.hint=null;
  r.event('warn')
}
function rush(r,v,dt){
  v.rushAge+=dt;
  const t=v.rushAge/v.rush;
  v.shoving=t>.38;
  v.z=approach(v.z,.5,6,dt);
  // A rush can start in the middle of a swipe. Keep its wheels
  // inside the rail even while the player's body catches up.
  v.x=approach(v.x,clamp(r.x+v.side*(laneWidth-1.35*t*t),-4.26,4.26),13,dt);
  if(!r.mech){
    // Transforming absorbs one hit. The rival recoils into the next lane
    // and exposes its rear for a follow-up attack.
    if(!v.countering){v.countering=true;r.counter=.5;r.padBoost=0}
    v.z=approach(v.z,0,14,dt);
    v.x=approach(v.x,clamp(r.x+v.side*2.45,-4.26,4.26),16,dt);
    if(r.counter>.34)return;
    v.rush=0;v.hit=1;v.damaged=true;
    v.lane=r.lane+v.side;
    r.event('shove',v);pullAhead(v);
    r.charge=Math.max(r.charge,.38);r.dry=false;
    r.combo={text:'Deflected!  Boost to ram',until:r.time+.74};
    r.nextShot=Math.max(r.nextShot,r.time+1.36)
  }else if(t>=1){
    const old=r.lane;
    r.lane=clamp(r.lane-v.side,-1,1);
    v.lane=old===r.lane?r.lane+v.side:old;
    v.rush=0;v.shoving=false;v.nextPush=v.age+1.45;
    r.event('shove',v);r.hurt('rival');
    r.nextShot=Math.max(r.nextShot,r.time+.48)
  }
}

function shove(r,v){
  const dir=Math.sign(r.lane-v.lane);
  v.nextPush=v.age+(v.variant===0?1.48:1.82);
  if(Math.abs(v.lane-r.lane)>1){v.lane+=dir;return}
  v.hit=1;
  if(Math.abs(r.lane+dir)<=1){
    v.lane=r.lane;r.lane+=dir;
    r.speed*=v.variant===0 ? .9 : .94;
    r.announce('Sideswiped!',dir>0?'Swipe left to ram':'Swipe right to ram',.78,'gold')
  }else r.speed*=.9;
  r.event('shove',v)
}

function raceAlongside(r,v,dt){
  const ready=!r.danger&&!r.mech&&!r.stunt&&r.stun<=0&&
    (!r.drones.length||r.nextShot-r.time>.4);
  if(r.lane!==v.lane)v.side=Math.sign(v.lane-r.lane);
  if(v.grind>0&&!r.mech){
    v.grind+=dt/.94;
    if(v.grind>.52)v.damaged=true;
    if(v.grind>=1){takedown(r,'Wall crush!');return}
  }else{
    v.grind=0;
    // Red bruisers check you against the rail. Orange interceptors cut in
    // front, while lime sprinters race for the next boost pad.
    if(v.variant!==0&&!v.rear&&ready&&v.age>=v.nextPush-.45){
      pullAhead(v);
      v.cutIn=true
    }
    if(v.rear){
      if(v.cutIn&&v.z>7&&ready){
        const pad=r.course.pads[r.nextPad];
        const steal=v.variant===2&&pad&&pad.s<v.end;
        // A rival avoids cutting straight into a boosting bumper.
        v.lane=steal?pad.lane:r.engaged?r.lane+adjacent(r,v.side):r.lane;
        v.cutIn=false
      }
      // Don't let a car cruising in front clear the driver's mine for
      // free. Only a late shove or pin should trap it in that lane.
      if(v.z>5&&r.hazards.length&&r.time>v.shovedUntil&&r.laneThreatened(v.lane)){
        v.lane=v.lane===0?v.side:0;v.cutIn=false
      }
      const lined=v.lane===r.lane&&Math.abs(v.x-r.x)<1.9;
      // Close a real gap before contact. Changing lane breaks the run.
      v.closing=!r.danger&&!r.mech&&!r.stunt&&lined&&r.holding&&r.engaged&&r.speed>=185&&(v.closing||v.z>=9);
      if(v.closing){
        v.z-=dt*(r.speed-172);
        if(v.z<=5){takedown(r,'Boost ram!');return}
      }else v.z=approach(v.z,12,5,dt);
      const pad=r.course.pads[r.nextPad];
      if(ready&&v.variant===2&&pad&&pad.s<v.end&&pad.s<=r.s+v.z&&Math.abs(v.x-pad.lane*laneWidth)<1.65){
        r.nextPad++;
        r.combo={text:'Rival stole boost!',until:r.time+.8}
      }
      if(r.danger)v.nextPush+=dt;
      if(v.age>=v.nextPush-.52){
        v.lane=r.lane+adjacent(r,v.side);v.rear=false;v.cutIn=false;v.nextPush=v.age+1.48
      }
    }else{
      v.shoving=ready&&v.age>v.nextPush-.28;
      if(ready&&v.age>=v.nextPush)shove(r,v)
    }
  }
  if(!v.rear)v.z=approach(v.z,1.25+.6*Math.sin(v.age*4),4.5,dt);
  v.x=approach(v.x,v.grind?v.side*4.26:v.lane*laneWidth-(v.shoving ? .45*v.side : 0),12,dt)
}

export function traffic(r,dt){
  const mark=r.course.rivals[r.nextRival];
  if(mark&&r.s>=mark.s)r.nextRival++;
  if(r.laser||r.jumpRun||r.airborne||r.choice||r.road?.start!==undefined){
    r.rival=null;r.roadMine=null;return
  }
  if(mark&&r.s>=mark.s&&r.s<mark.end-100&&!r.stunt){
    spawnRival(r,mark);r.roadMine=mark.mine
  }
  if(!r.intercepted&&r.drones.length&&r.canFire&&r.waveTime>1.25&&
     !r.rival?.leaving&&!r.danger&&!r.carOnly&&r.wave.retreat-r.s>202&&
     (!r.wave.chase||r.s>r.wave.gate.end))intercept(r);
  const v=r.rival;
  if(v){
    v.age+=dt;v.hit=Math.max(0,v.hit-dt*4);
    if(r.s>=v.end){v.leaving=true;v.rush=0;v.grind=0}
    if(v.leaving){
      v.z-=dt*48;
      if(v.z< -13)r.rival=null
    }else if(v.rush)rush(r,v,dt);
    else raceAlongside(r,v,dt)
  }
  if(r.roadMine&&r.s>=r.roadMine-232){
    if(r.s<r.roadMine-160&&!r.stunt&&!r.mech&&!r.drones.length)drop(r,r.lane,r.roadMine,false);
    r.roadMine=null
  }
}
