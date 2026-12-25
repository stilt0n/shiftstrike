import {clamp,laneWidth} from './course.js';

export function nearest(safe,lane){
  return safe.reduce((best,x)=>Math.abs(x-lane)<Math.abs(best-lane)?x:best)
}
const names={block:'Kitchen run',connector:'Single connector',exit:'Table exit',offset:'Track shifts'};
export function routeCue(r){
  const g=r.choice;
  if(!g)return null;
  const lane=Math.round(r.x/laneWidth);
  const delta=nearest(g.safe,lane)-lane;
  const label=names[g.kind];
  const text=delta?(delta<0?'Move left':'Move right')+(Math.abs(delta)>1?' ×2':'!'):label;
  const detail=(delta?label:'Lined up')+'  /  '+Math.ceil(g.s-r.s)+' m';
  return {text,detail,color:delta?'red':'cyan'}
}
export function route(r,previous){
  const c=r.course,road=c.roadAt(r.s);
  const roller=c.rollers[r.nextRoller];
  if(r.s>=roller){
    r.nextRoller++;
    if(roller>=previous&&!r.mech){
      r.overdrive=1.4;r.padBoost=1.4;r.dry=false;r.charge=1;
      r.event('roller');r.announce('Power rollers!','',1.19,'gold')
    }
  }
  const marks=c.choices;
  while(r.nextChoice<marks.length&&marks[r.nextChoice].s<previous)r.nextChoice++;
  let g=marks[r.nextChoice];
  if(g&&r.s>=g.s){
    // Judge actual lateral position. Holding an unavailable column past
    // the seam drops the car, just steering toward it before the edge is fine.
    const lane=Math.round(r.x/laneWidth);
    if(!g.safe.includes(lane)){
      if(g.kind==='block')r.hurt('block');
      else{
        r.hurt('edge');r.fallFrom=r.x;r.fellAt=r.time;
        r.lane=nearest(g.safe,lane);r.x=r.lane*laneWidth
      }
    }else{r.lines++;r.event('line')}
    r.nextChoice++;g=marks[r.nextChoice];r.choice=null
  }
  if(road!==r.road){
    r.road=road;
    const half=(road.width-1)/2;
    r.lane=clamp(r.lane,road.center-half,road.center+half);
    if(road.type==='table'){
      r.charge=1;r.dry=false;
      r.announce('Kitchen run!','Five lanes open',1,'gold')
    }
  }
  if(g&&g.s-r.s<=g.range&&r.choice!==g){
    r.choice=g;r.event('warn')
  }
}
