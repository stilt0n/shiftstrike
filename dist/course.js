// Arc-length samples. Local X is across the road, Y is the road normal, and -Z is forward.
import {Vector3, Quaternion, Matrix4} from './three.module.js';
export const laneWidth=3.65;
const PI=Math.PI, TAU=2*PI;
const ease=x=>x*x*(3-2*x);
export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export const STUNT={loop:'Loop',roll:'Corkscrew',rex:'Rex jaws',bank:'Wall ride',jump:'Boost jump'};
export const COURSES=[
  {name:'Pacific Plunge',rank:'Rookie',bossName:'Hammerhead',armor:5,route:['loop','rex','roll','rex','loop'],waves:['12','11','12','111','112'], jumpsAfter:[1,3]},
  {name:'Afterburn Bay',rank:'Pro',bossName:'Firestorm',armor:4,route:['bank','roll','rex','loop','bank','roll'],waves:['11','12','111','22','112','212'], jumpsAfter:[0,2,4]},
  {name:'Neon Reef',rank:'Elite',bossName:'Blackout',armor:4,route:['roll','loop','bank','rex','roll','rex','loop'],waves:['12','22','121','212','222','112','222'], jumpsAfter:[2,3,5]}
];
export const formatTime=seconds=>{
  const ms=Math.floor(seconds*100);
  return Math.floor(ms/6000)+':'+String(Math.floor(ms/100)%60).padStart(2,'0')+'.'+String(ms%100).padStart(2,'0')
};
export function course(level) {
  const spec=COURSES[level];
  const points=[], stunts=[], waves=[], pads=[], jumps=[], rivals=[], lasers=[];
  const sections=[],blocks=[],rollers=[],tunnels=[],choices=[];
  let x=0,y=258+level*12,z=0;
  const distance=()=>points.length-35;
  function block(n,at){
    const start=new Vector3(x,y,z);
    const add=i=>{
      const [dx,dy,dz,roll=0]=at(i/n);
      const p=start.clone().add(new Vector3(dx,dy,dz));
      if (i===n){x=p.x;y=p.y;z=p.z;return}
      points.push({p,roll});
    };
    for(let i=0;i<=n;i++)add(i)
  }
  block(35,u=>[0,0,-u*35]);
  // Five fixed columns. Track pieces only connect along the columns
  // shared by both ends, even when both pieces are three lanes wide.
  function straight(n,drop=0){
    if(n)block(n,u=>[0,-drop*ease(u),-u*n])
  }
  function piece(width,center,n){
    const start=distance(),end=start+n;
    const type=width===5?'table':width===1?'connector':'track';
    sections.push({start,end,width,center,type});
    straight(n,type==='track'?2:0);
    return start
  }
  function table(n,rows){
    const start=piece(5,0,n);
    for(const [d,...lanes] of rows)for(const lane of lanes)
      blocks.push({s:start+d,lane,kind:(blocks.length+level)%3})
  }
  function sprint(phase){
    straight(distance()%2);
    const s=distance(),k=(level+phase)%2?-1:1;
    rollers.push(s+40);
    tunnels.push({start:s+88,end:s+304});
    straight(342,3);
    if(phase===0){
      table(810,[[358,0,k]]);
      piece(3,k,404);
      piece(1,k,154);
    }else if(phase===1){
      // A misplaced piece hanging off the outside, then a single
      // shared column between two pieces mounted on opposite sides.
      piece(3,k,416);
      piece(1,k*2,144);
      piece(3,k,400);
      piece(3,-k,400);
      piece(1,-k,160);
    }else{
      table(1050,[[340,0,-k,k],[660,-2*k,k]]);
      piece(3,k,392);
      piece(3,-k,404);
      piece(1,-k*2,176);
      piece(3,-k,388);
      if(level){
        table(812,[[378,0,2*k,-k]]);
        piece(3,k,368);
        piece(1,k,140)
      }
    }
    piece(3,0,176);
    if(phase===2){
      rollers.push(distance()+14);
      tunnels.push({start:distance()+64,end:distance()+300});
      straight(390,4)
    }
  }
  const lanes=[0,-1,1,0,1,-1,0,1];
  for(let i=0;i<spec.route.length;i++){
    const type=spec.route[i], dir=(i+level)%2?1:-1;
    const previous=waves.at(-1);
    const chase=type==='loop'||type==='roll'||(type==='bank'&&level===2);
    const approach=chase?566:966;
    // Leave room for pursuing drones to finish on the far side of a stunt.
    if(previous?.chase&&!spec.jumpsAfter.includes(i-1))straight(720,3);
    if(i===1||i===3)sprint(i===1?0:1);
    const runway=(i?700:954)-level*22+(i%3)*26;
    const n=runway+approach, s=distance();
    const drop=i?11:28;
    block(n,u=>[0,-drop*ease(clamp(u*1.65))-(i?0:106*ease(clamp(u*n/180)))-Math.sin(u*TAU)**2*(i?8:6),-u*n]);
    if(!i){
      rollers.push(114);
      tunnels.push({start:194,end:490})
    }else if(i%2===0)tunnels.push({start:s+64,end:s+332});
    const waveAt=s+n-approach;
    const open=waveAt-runway;
    // Alternate lane mines and speed gates. Keep automatic boosts and
    // passing cars beyond each beam so the player controls the crossing.
    const laser=i%2===1, clear=open+448;
    if(laser)lasers.push(clear);
    pads.push({s:laser?clear+24:open+76,lane:lanes[(i+level)%8]},{s:waveAt-58,lane:lanes[(i+level+1)%8]});
    rivals.push({s:laser?clear+10:open+(i?42:415),end:0,variant:(i+level)%3,mine:laser?null:waveAt-38});
    const start=distance();
    const double=type==='loop'&&i>=3;
    if(type==='loop') {
      const r=37+i*1.4;
      const loop=radius=>block(Math.round(Math.hypot(radius*TAU,21)),u=>
        [dir*21*ease(u),radius*(1-Math.cos(TAU*u)),-radius*Math.sin(TAU*u)]);
      loop(r);
      if(double){
        straight(112);loop(r-6)
      }
    }else if(type==='roll'){
      block(264,u=>{
        const a=TAU*ease(u);
        return [dir*15*Math.sin(a),14*(1-Math.cos(a)),-u*235,dir*a]
      });
    }else if(type==='bank'){
      block(300,u=>[dir*150*ease(u),20*Math.sin(u*PI)**2,-u*241,dir*1.19*Math.sin(u*TAU)*Math.sin(u*PI)]);
    }else{
      block(105,u=>[0,0,-105*u]);
    }
    const gate={type,start,end:distance(),dir,double};
    stunts.push(gate);
    waves.push({s:waveAt,units:spec.waves[i],gate,chase,
      retreat:chase ? gate.end+674 : gate.start-190});
    rivals.at(-1).end=waves.at(-1).retreat+10;
    if(spec.jumpsAfter.includes(i)){
      // Align the deck edges with the two-metre mesh strips. The invisible portion
      // is the ballistic flight path, with matched launch and landing tangents.
      const run=500+(chase?720:0)+(distance()%2),ramp=62,gap=182,slope=.34;
      // Opposite banks at launch and landing. Aerial roll follows a
      // smooth half turn between the matching road normals.
      const bank=jumps.length===1?dir*1.14:0;
      block(run,u=>[0,.5*slope*ramp*clamp((u*run-run+ramp)/ramp)**2,-run*u,
        bank*ease(clamp((u*run-run+154)/154))]);
      const lip=distance();
      block(gap,u=>[0,slope*gap*u*(1-u),-gap*u,bank*(1-2*ease(u))]);
      const jump={type:'jump',start:lip,end:distance(),dir:0,ramp,bank};
      jumps.push(jump);stunts.push(jump);
      block(ramp,u=>[0,-slope*ramp*(u-u*u/2),-ramp*u,-bank*(1-ease(u))]);
    }
  }
  const bossStart=distance()+1110;
  const bossEnd=bossStart+[4370,5270,5640][level];
  pads.push({s:distance()+729,lane:1},{s:distance()+854,lane:0});
  straight(1110,7);
  const stretch=bossEnd-bossStart;
  block(stretch,u=>[0,-13*ease(u)-6*Math.sin(u*4*TAU)**2,-u*stretch]);
  straight(136);
  sprint(2);
  const length=distance();
  straight(360);
  // Precompute lane restrictions once. A steering cue looks only at the
  // nearest one and never asks the driver to move into an absent lane.
  const normal={width:3,center:0,type:'track'};
  const roadAt=s=>sections.find(g=>g.start<=s&&s<g.end)||normal;
  const cols=[-2,-1,0,1,2];
  const has=(g,lane)=>Math.abs(lane-g.center)<=Math.floor(g.width/2);
  for(const s of new Set([...sections.map(g=>g.start),...blocks.map(b=>b.s)])){
    const before=roadAt(s-1),after=roadAt(s);
    const bad=blocks.filter(b=>b.s===s).map(b=>b.lane);
    const from=cols.filter(i=>has(before,i));
    const safe=from.filter(i=>has(after,i)&&!bad.includes(i));
    if(safe.length===from.length)continue;
    const kind=bad.length?'block':after.width===1?'connector':before.width===5?'exit':'offset';
    choices.push({s,from,safe,kind})
  }
  choices.sort((a,b)=>a.s-b.s);
  for(const [i,mark] of choices.entries()){
    const before=roadAt(mark.s-1);
    const last=choices[i-1];
    mark.range=Math.min(366,mark.s-(before.start??0)-5,last?mark.s-last.s-12:Infinity)
  }
  const right=new Vector3(),up=new Vector3(),back=new Vector3(),m=new Matrix4();
  for(let i=0;i<points.length;i++){
    const a=points[i];
    back.subVectors(points[Math.max(0,i-1)].p,points[Math.min(points.length-1,i+1)].p).normalize();
    // Angle around the lateral axis can go beyond 90 degrees on loops.
    right.set(1,0,0).addScaledVector(back,-back.x).normalize();
    up.crossVectors(back,right);
    a.q=new Quaternion().setFromRotationMatrix(m.makeBasis(right,up,back));
    if (a.roll) a.q.multiply(new Quaternion().setFromAxisAngle(new Vector3(0,0,1),a.roll));
  }
  const frame=(s,pos=new Vector3(),q=new Quaternion())=>{
    const f=clamp(s+35,0,points.length-1.001),i=Math.floor(f),a=points[i],b=points[i+1];
    pos.lerpVectors(a.p,b.p,f-i);q.slerpQuaternions(a.q,b.q,f-i);
    return {p:pos,q}
  };
  function point(s,x=0,y=0){
    const {p,q}=frame(s);
    return new Vector3(x,y,0).applyQuaternion(q).add(p)
  }
  // Downhill momentum on straight sections. Stunt motors carry the car through inversions.
  const grade=s=>{
    if(stunts.some(t=>s>=t.start&&s<t.end))return 0;
    const i=(s|0)+35;
    return clamp((points[i-1].p.y-points[i+1].p.y)*20,-6,12)
  };
  return {...spec,level,length,stunts,waves,pads,jumps,rivals,lasers,sections,choices,roadAt,blocks,tunnels,rollers,bossStart,bossEnd,frame,point,grade};
}
