import * as T from './three.module.js';
import {clamp} from './course.js';
import {laneWidth} from './race.js';
import {makeDino} from './props.js';
import {addKitchen} from './kitchen.js';
import {addHardware,makeHardware} from './rollers.js';
const va=(...a)=>new T.Vector3(...a), TAU=Math.PI*2;
const COLORS=new Map();
const color=c=>{
  if(c?.isColor)return c;
  if(!COLORS.has(c))COLORS.set(c,new T.Color(c));
  return COLORS.get(c)
};
const shade=(c,k)=>color(c).clone().multiplyScalar(k);
const skySets=[
  {zen:0x1258dc,high:0x18afff,line:0xaeecff,sea:0x0ad9d8,deep:0x0867dc,foam:0x69ffeb,sun:0xfffed6,rock:0x817780,grass:0x74d328,leaf:0x18b952,cloud:0xfffdf7},
  {zen:0x32247b,high:0xb253bc,line:0xffbc78,sea:0x9e4da4,deep:0x3b2887,foam:0xffac73,sun:0xffed99,rock:0x89486c,grass:0xe59732,leaf:0xed443f,cloud:0xffbec6},
  {zen:0x0c0c3e,high:0x21389c,line:0x6677eb,sea:0x1845a3,deep:0x0b1350,foam:0x32e7ff,sun:0x92edff,rock:0x382f74,grass:0x08799e,leaf:0x18c8bc,cloud:0x5f75ca}
];
class Batch{
  // Share each quad's diagonal and pack static paint into normalized
  // bytes. This keeps the longer routes affordable on mobile GPUs.
  constructor(){this.v=[];this.c=[];this.indices=[]}
  vertex(a,c){
    this.v.push(a.x,a.y,a.z);
    const {r,g,b}=color(c);this.c.push(r*255,g*255,b*255)
  }
  tri(a,b,c,t,u=t,w=t){
    const i=this.v.length/3;
    this.vertex(a,t);this.vertex(b,u);this.vertex(c,w);
    this.indices.push(i,i+1,i+2)
  }
  quad(a,b,c,d,t,u=t,w=t,j=t){
    const i=this.v.length/3;
    this.vertex(a,t);this.vertex(b,u);this.vertex(c,w);this.vertex(d,j);
    this.indices.push(i,i+1,i+3,i+1,i+2,i+3)
  }
  beam(a,b,width,t,dep=width){
    const dir=b.clone().sub(a).normalize(), r=va().crossVectors(dir,Math.abs(dir.z)>.92?va(0,1,0):va(0,0,1)).normalize().multiplyScalar(width*.5),
      n=va().crossVectors(dir,r).normalize().multiplyScalar(dep*.5);
    const p=(v,j,k)=>v.clone().addScaledVector(r,j).addScaledVector(n,k);
    const corners=v=>[p(v,1,1),p(v,-1,1),p(v,-1,-1),p(v,1,-1)];
    const aa=corners(a),bb=corners(b);
    for(let j=0;j<4;j++)this.quad(aa[j],bb[j],bb[(j+1)%4],aa[(j+1)%4],shade(t,[1,.61,.8,1.09][j]));
    this.quad(...aa,t);this.quad(...bb,t)
  }
  bake(mat){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.v,3));
    g.setAttribute('color',new T.BufferAttribute(new Uint8ClampedArray(this.c),3,true));
    g.setIndex(this.indices);
    g.computeBoundingSphere();const mesh=new T.Mesh(g,mat);
    mesh.matrixAutoUpdate=false;mesh.updateMatrix(); return mesh;
  }
}
function sky(scene,p,level,cloudMap){
  const night=level===2;
  const uniforms=Object.fromEntries(Object.entries(p).map(([k,v])=>[k,{value:color(v)}]));
  uniforms.cloudMap={value:cloudMap};
  const dome=new T.Mesh(new T.SphereGeometry(730,30,22),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms,
    vertexShader:`varying vec3 v;void main(){ v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 v;uniform vec3 zen,high,line,sun;uniform sampler2D cloudMap;
    void main(){
      vec3 d=normalize(v);
      vec3 c=mix(line,high,smoothstep(-.045,.34,d.y));
      c=mix(c,zen,smoothstep(.28,.87,d.y));
      float longitude=atan(d.x,-d.z);
      vec2 uv=vec2(longitude*.31830989+.5,asin(clamp(d.y,-1.,1.))*.91+.04);
      vec3 art=texture2D(cloudMap,uv).rgb;
      float clouds=smoothstep(.1,.99,art.r);
      ${level===0?'c=mix(c,art,smoothstep(-.03,.14,d.y)*(1.-smoothstep(.73,1.,d.y)));':level===1?'c=mix(c,mix(vec3(1.,.37,.23),vec3(1.,.92,.72),clouds),clouds*smoothstep(.02,.1,d.y));':'c=mix(c,vec3(.114,.139,.44),clouds*smoothstep(.02,.1,d.y));'}
      float sd=distance(d,normalize(vec3(-.32,.326,-1.)));
      c=mix(c,sun,exp(-sd*5.)*.76);
      c=mix(c,sun,1.-smoothstep(.063,.066,sd));
      ${night?`vec2 stars=floor(d.xy*370.);float a=fract(sin(dot(stars,vec2(15.711,42.134)))*4038.123);
      if(a>.998&&d.y>.085)c+=vec3(.72);`:''}
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`
  }));
  dome.renderOrder=2;scene.add(dome);
  const ocean=new T.Mesh(new T.PlaneGeometry(1450,1450),new T.ShaderMaterial({
    uniforms,side:T.DoubleSide, vertexShader:`varying vec3 pos;
      void main(){pos=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);}`,
    fragmentShader:`varying vec3 pos;uniform vec3 sea,foam,line,deep;
    float hash(vec2 p){return fract(89.879*fract(.018*p.x+.29*p.y)*fract(.109*p.x+.013*p.y));}
    void main(){
      vec3 view=pos-cameraPosition;float d=length(view);
      vec2 uv=pos.xz*vec2(.21,1.15);uv.x+=sin(uv.y*.18)*1.6;
      float noise=hash(floor(uv));float f=sin(pos.z*.09+pos.x*.05)+cos(pos.z*.18+pos.x*.24);
      vec3 c=mix(sea,deep,.15+smoothstep(20.,360.,d)*.62+f*.1);
      if(noise>.89)c=mix(c,foam,.35*(1.-smoothstep(100.,260.,d)));
      if(noise>.965)c=mix(c,vec3(1.),.8*(1.-smoothstep(25.,182.,d)));
      c=mix(c,line,smoothstep(215.,540.,d));gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`
  }));
  ocean.renderOrder=1;ocean.rotation.x=-Math.PI/2; scene.add(ocean);
  return {dome,ocean}
}
function palm(batch,pos,h,p,random,dir=1){
  const root=pos,mid=root.clone().add(va(.11*dir*h,.63*h,0)),top=root.clone().add(va(.27*dir*h,h,0));
  batch.beam(root,mid,h*.064,0x88513c);batch.beam(mid,top,.05*h,0xc4884f);
  for(let j=0;j<9;j++){
    const t=j*2.4,forward=va(Math.cos(t),0,Math.sin(t)),side=va(Math.sin(t),0,-Math.cos(t));
    const a=.42+random()*.27, b=random()*.45;
    const v=(x,y,z)=>top.clone().addScaledVector(forward,x*h*a).addScaledVector(side,z*h).add(va(0,y*h,0));
    const end=v(1,b-.35,0),center=v(.48,.095+b*.47,0);
    const c=shade(p.leaf,.69+random()*.95);
    for(const k of [-1,1]){
      const l=v(.45,b*.46,.135*k);
      batch.tri(top,center,l,shade(c,k===1?.8:1.25));
      batch.tri(center,l,end,c,shade(c,.8),shade(p.grass,.92));
    }
  }
}
function island(b,base,r,h,p,rng,near){
  const n=near?10:7;
  let prev,off=rng()*.5;
  const jags=Array.from({length:n},()=>.75+.27*rng());
  const rock=p.rock, cap=shade(p.grass,.82);
  for(const [y,rad,c] of [[.12,1.39,p.foam],[.27,1.17,0xfff8bc],[h*.117,1.04,0xffce80],[h*.22,.95,rock],[h*.78,.81,rock],[h*.94,.68,shade(rock,1.35)],[h,.72,cap],[h*1.035,.57,p.grass]]){
    const ring=[];
    for(let i=0;i<n;i++){
      const a=i*TAU/n+off;
      const f=rad*r*jags[i];
      ring.push(va(base.x+Math.cos(a)*f,y*(.927+jags[i]*.078),base.z+Math.sin(a)*f))
    }
    if(prev)for(let i=0;i<n;i++){
      const j=(i+1)%n,light=.46+.42*Math.cos(i*TAU/n-2.3)+rng()*.32;
      const tint=shade(c,.52+.71*light);
      b.tri(prev[i],prev[j],ring[i],tint);
      b.tri(ring[i],ring[j],prev[j],shade(tint,.77+randomFraction(i)*.43));
    }
    prev=ring;
  }
  const at=base.clone().setY(h*1.035);
  for(let j=0;j<n;j++)b.tri(at,prev[j],prev[(j+1)%n],p.grass);
  if(near)for(let j=0;j<3;j++) {
    const dir=j%2?1:-1;
    palm(b,at.clone().add(va(dir*.28*r,-.3,r*(rng()-.5)*.64)),Math.min(23,6+rng()*13),p,rng,dir)
  }
}
const randomFraction=i=>Math.abs(Math.sin(i*137.35));
// On the countertop only paint the lane guides. The wood itself is a
// separate solid, with an exposed end grain where the track picks up again.
function tablePaint(strip,s){
  for(const k of [-1,1]){
    const line=(x,w,y,t)=>strip(k*(x-w),y,k*(x+w),y,t);
    line(2.5*laneWidth,.164,.035,0x253247);
    line(2.5*laneWidth,.081,.043,s%12<8?0xfbf7db:0x47edfb);
    if(s%12<4)for(const x of [.5*laneWidth,1.5*laneWidth]){
      line(x,.115,.035,0x6a3829);
      line(x,.064,.043,0xfff8d6)
    }
  }
}

// The joiner has no spare deck under its edges. The moulded ribs, recessed
// running channels and gold hex fasteners sit below the height of the tyres.
function connector(b,c,t,s,strip){
  const ink=0x062456,navy=0x0b3fa0,blue=0x1374e6,rim=0x4edfff;
  const d=s-t.start,cap=d<6||t.end-s<=6;
  strip(-1.82,-.48,1.82,-.48,ink);
  strip(-.41,0,.41,0,blue,0x35b8ff);
  for(const k of [-1,1]){
    const line=(x,y,X,Y,a,h=a)=>strip(x*k,y,X*k,Y,a,h);
    line(.41,0,.54,-.046,rim,ink);
    line(.54,-.046,1.06,-.046,navy);
    line(1.06,-.046,1.16,0,blue,rim);
    line(1.16,0,1.66,0,blue,0x1644ac);
    line(1.66,0,1.76,.108,0x5cacff);
    line(1.76,.108,1.9,.108,cap?0xffcd12:rim);
    line(1.9,.108,1.82,-.48,navy,ink);
    const p=(x,z,y)=>c.point(s+z,k*x+t.center*laneWidth,y);
    if(d%8===0||cap){
      const nut=(i,r,y)=>p(1.39+r*Math.sin(i*TAU/6),1+r*Math.cos(i*TAU/6),y);
      for(let i=0;i<6;i++){
        b.tri(nut(i,.244,.038),nut(i+1,.244,.038),nut(0,0,.038),ink);
        b.tri(nut(i,.194,.062),nut(i+1,.194,.062),nut(0,0,.088),i<3?0xffbc16:0xffe765)
      }
    }
    if(cap)line(.08,.055,.36,.055,0xffcd12);
    const rib=(at,y,tint)=>b.quad(p(.42,at,y),p(1.14,at,y),p(1.14,at+.21,y),p(.42,at+.21,y),tint);
    rib(.04,.022,ink);rib(.25,.024,0x35aaff)
  }
}

function seams(b,c,start,end){
  const edges=new Set(c.sections.flatMap(t=>[t.start,t.end]));
  for(const s of edges){
    if(s<start||s>=end)continue;
    const before=c.roadAt(s-1),after=c.roadAt(s);
    if(before.center===after.center&&before.width===after.width)continue;
    for(const t of [before,after]){
      if(t.type==='table')continue;
      const narrow=t.width===1;
      const half=narrow?1.89:6.45,x0=t.center*laneWidth;
      const pt=(x,y,z=0)=>c.point(s+z,x+x0,y);
      b.quad(pt(-half,-.54),pt(half,-.54),pt(half,0),pt(-half,0),narrow?0x092459:0xa63510);
      if(t!==after)continue;
      // Small blue clips at the mouth frame the surviving lanes.
      for(const k of [-1,1]){
        const x=k*(half+.22),h=narrow?1.88:2.8;
        b.beam(pt(x,-.38,.59),pt(x,h,.59),.62,0x0a2353,1.18);
        b.beam(pt(x,.16,-.03),pt(x,h-.12,-.03),.28,0x28fbff);
        b.beam(pt(x,h-.4,.59),pt(x,h,.59),.67,0xffca00,1.23)
      }
    }
    // Mark only lanes that actually terminate at this joint.
    for(let lane=before.center-(before.width-1)/2;lane<=before.center+(before.width-1)/2;lane++){
      if(Math.abs(lane-after.center)<after.width/2)continue;
      const p=(x,z,y=.056)=>c.point(s+z,x+lane*laneWidth,y);
      b.quad(p(-1.74,-2.4),p(1.74,-2.4),p(1.74,0),p(-1.74,0),0x201732);
      for(let k=-1.72;k<1.3;k+=.73)
        b.quad(p(k,-2.4,.065),p(k+.34,-2.4,.065),p(k+.78,0,.065),p(k+.44,0,.065),0xff9633)
    }
  }
}

function road(b,c,start,end) {
  const point=c.point,night=c.level===2;
  const orange=night?0xdb3761:0xff711a, warm=night?0xff6659:0xff9433,
    dark=night?0x8c1e63:0xc9310e,hot=night?0xff327f:0xff4910;
  const white=night?0x5affff:0xfff9e7,base=night?0x321247:0x8f260d;
  const n=va();
  // Boss road chunks remember the first index of each 2 m slice. The bomb
  // cuts a real opening in the existing deck, including its rails and pylons.
  const cuts=end>=c.bossStart?[]:null;
  for(let s=start;s<end;s+=2){
    if(cuts)cuts.push(b.indices.length);
    if(c.jumps.some(j=>s>=j.start&&s<j.end))continue;
    const a=c.frame(s),z=c.frame(s+2);
    const section=c.roadAt(s),offset=section.center*laneWidth;
    // Taper the last bit of sidewall down to the joint. A lane can
    // open exactly where the outgoing piece used to have a rail.
    const bevel=section.width===3&&c.roadAt(s+2)!==section;
    const p=(x,y,f)=>va(x+offset,bevel&&f===z?Math.min(y,.05):y,0).applyQuaternion(f.q).add(f.p);
    const lum=clamp(.9+.15*n.set(0,1,0).applyQuaternion(a.q).y,.65,1);
    const strip=(x,y,X,Y,t,u=t)=>{
      const l=shade(t,lum),r=shade(u,lum);
      b.quad(p(x,y,a),p(X,Y,a),p(X,Y,z),p(x,y,z),l,r,r,l)
    };
    if(section.type==='table'){tablePaint(strip,s);continue}
    if(section.type==='connector'){connector(b,c,section,s,strip);continue}
    strip(-4.7,0,-3.2,0,orange,shade(orange,1.095));
    strip(-3.2,0,0,0,shade(orange,1.095),shade(orange,.95));
    strip(0,0,3.2,0,shade(orange,.95),shade(orange,1.095));
    strip(3.2,0,4.7,0,shade(orange,1.095),orange);
    strip(-6.15,-.54,6.15,-.54,base);
    for(const k of [-1,1]){
      const line=(x,y,X,Y,t,u=t)=>strip(x*k,y,X*k,Y,t,u);
      line(4.7,0,5.45,0,orange,warm);
      line(5.45,0,5.59,.005,white);
      line(5.59,.005,6.0,0,hot,base);
      line(5.92,-.06,6.08,.54,dark,hot);
      line(6.08,.54,6.14,.83,s%8<4?white:hot);
      line(6.14,.83,6.45,.83,warm);
      line(6.45,.83,6.45,-.31,hot,dark);
      line(6.45,-.31,6.15,-.54,base);
      if(s%12===0||s%12===2)line(1.78,.018,1.89,.018,night?0xff999b:0xffca77);
      if(s%24===0)line(5.15,.022,5.38,.022,white);
    }
    if(s%16===0){
      b.quad(p(-5.89,.012,a),p(5.89,.012,a),point(s+.055,offset+5.89,.012),point(s+.055,offset-5.89,.012),dark);
    }
    const bossZone=s>=c.bossStart-76&&s<c.bossEnd;
    if(bossZone){
      const neon=[0x42ffff,0xffd027,0xff46d9][c.level];
      const ink=0x111735;
      for(const k of [-1,1]){
        const at=(x,y,z=0)=>point(s+z,(x===0?0:x+3.2)*k,y);
        b.quad(at(4.92,.04),at(5.35,.04),at(5.35,.04,2),at(4.92,.04,2),s%12<8?ink:neon);
        if(s%56===0){
          const high=s%224===0;
          b.beam(at(6.94,-.7),at(6.94,6.1),1.17,ink,1.8);
          b.beam(at(6.94,5.9),at(9.7,10.2),1.11,ink,1.8);
          b.beam(at(6.5,1,-.98),at(6.5,5.96,-.98),.29,neon);
          b.beam(at(6.5,5.96,-.98),at(9.3,10.35,-.98),.29,neon);
          if(high){
            b.beam(at(9.6,10.2),at(0,13.3),1.11,ink,1.8);
            b.beam(at(9.45,9.89,-.98),at(0,12.95,-.98),.29,neon)
          }
          for(let j=0;j<3;j++){
            const y=2.36+j*.74;
            b.quad(at(6.71,y,-.99),at(8.27,y+.57,-.99),at(8.27,y+1.07,-.99),at(6.71,y+.5,-.99),0xffce12)
          }
        }
      }
    }
    if(!bossZone&&s%48===24&&!c.rollers.some(a=>Math.abs(a-s)<12)&&
       !c.tunnels.some(t=>s>t.start-7&&s<t.end+7)&&!c.stunts.some(t=>s>t.start-58&&s<t.end+18)){
      const k=s%96===24?-1:1;
      const v=(x,y,z=0)=>point(s+z,offset+k*x,y);
      b.beam(v(6.51,-.14),v(6.51,4.45),.18,0x204070);
      const flag=c.level===2?0x20e6f2:0x064ab8;
      b.quad(v(6.59,1.22),v(7.97,1.69),v(7.97,4.99),v(6.59,4.53),flag);
      for(let i=0;i<2;i++){
        const y=3.39-i*.72;
        for(const q of [-1,1]){
          b.quad(v(7.28,y,-.02),v(7.28+q*.59,y-.49,-.02),v(7.28+q*.59,y-.095,-.02),v(7.28,y+.41,-.02),0xffec23)
        }
      }
    }
    if(s%48===0&&!c.stunts.some(t=>s>t.start-20&&s<t.end+20)){
      const center=point(s,offset,-1.3);
      b.beam(center,center.clone().setY(-2),2.2,0x24437b);
      b.beam(point(s,offset-5,-1.14),point(s,offset+5,-1.14),1.48,0x375397,2);
      for(const k of [-1,1])b.beam(point(s,offset,-8),point(s,offset+k*4,-1.27),.9,0x5579bf)
    }
  }
  if(cuts)cuts.push(b.indices.length);
  for(const pad of c.pads){
    if(pad.s<start||pad.s>=end)continue;
    const x=pad.lane*laneWidth;
    const v=(u,d,h=.055)=>point(pad.s+d,x+u,h);
    for(let j=-6;j<6;j+=2){
      b.quad(v(-1.6,j),v(1.6,j),v(1.6,j+2),v(-1.6,j+2),0x0457cb);
      for(const k of [-1,1])b.quad(v(k*1.6,j),v(k*1.76,j),v(k*1.76,j+2),v(k*1.6,j+2),0x80ffff)
    }
    for(let j=-5;j<5;j+=2.95)for(const k of [-1,1]){
      b.quad(v(k*1.42,j,.088),v(0,j+1.3,.088),v(0,j+2.47,.088),v(k*1.42,j+1.17,.088),0x00e8ff,0xe9ffff,0xffffff,0x21faff)
    }
  }
  return cuts
}
// The player follows the flight samples over open water. Geometry ends at the
// orange lip and starts again at the landing deck.
function launchPad(b,c,start,end){
  for(const jump of c.jumps){
    const {start:lip,end:landing}=jump;
    if(lip<start||lip>=end)continue;
    const p=(s,x,y)=>c.point(s,x,y);
    const aqua=0x19faff,navy=0x102459,ice=0xf6ffff,yellow=0xffe11d;
    for(const k of [-1,1]){
      for(const d of [lip,landing]){
        b.beam(p(d,6.7*k,-.7),p(d,6.7*k,3.9),.65,navy);
        b.beam(p(d,6.7*k,2.8),p(d,6.7*k,4.05),.74,aqua);
        b.beam(p(d,6.7*k,.75),p(d,6.7*k,2.3),.7,yellow)
      }
      for(let s=lip-86;s<lip;s+=2){
        b.quad(p(s,k*4.88,.055),p(s,k*5.41,.055),p(s+2,k*5.41,.055),p(s+2,k*4.88,.055),s%6?navy:yellow);
        b.quad(p(s,k*6.05,.9),p(s,k*6.53,.9),p(s+2,k*6.53,.9),p(s+2,k*6.05,.9),aqua);
      }
    }
    for(let s=lip-58;s<lip;s+=2){
      b.quad(p(s,-4.88,.05),p(s,4.88,.05),p(s+2,4.88,.05),p(s+2,-4.88,.05),0x03409c,0x017ac9,0x0269c1,0x053592);
    }
    for(let s=lip-58;s<lip-5;s+=7){
      for(const k of [-1,1]){
        b.quad(p(s,k*4.9,.097),p(s+2,0,.097),p(s+4.4,0,.097),p(s+2.4,k*4.9,.097),0x04caff,0xbaffff,ice,aqua);
      }
    }
    for(const s of [lip,landing]){
      b.beam(p(s,-6.5,-.45),p(s,6.5,-.45),.83,navy);
      b.beam(p(s-.4,-6.5,-.21),p(s-.4,6.5,-.21),.26,yellow);
    }
    for(let j=0;j<5;j++){
      const s=landing+3+j*4;
      b.quad(p(s,-5.39,.056),p(s,5.39,.056),p(s+1,5.39,.056),p(s+1,-5.39,.056),j%2?aqua:ice)
    }
    // Double-rimmed hoop at the apex and a larger one over the landing.
    for(const t of [.48,.96]){
      const s=lip+(landing-lip)*t;
      const r=t>.9?11.5:10;
      const ring=(a,offset,z)=>p(s+z,(r+offset)*Math.sin(a),2.2+(r+offset)*Math.cos(a));
      for(let j=0;j<48;j++){
        const a=TAU*j/48,v=TAU*(j+1)/48;
        const stripe=j%6===0?navy:j%6<3?yellow:ice;
        b.quad(ring(a,0,-.45),ring(v,0,-.45),ring(v,1.05,-.45),ring(a,1.05,-.45),navy);
        b.quad(ring(a,0,-.45),ring(v,0,-.45),ring(v,0,.45),ring(a,0,.45),aqua);
        b.quad(ring(a,.16,-.47),ring(v,.16,-.47),ring(v,.66,-.47),ring(a,.66,-.47),stripe);
        b.quad(ring(a,1.05,-.45),ring(v,1.05,-.45),ring(v,1.05,.45),ring(a,1.05,.45),0x116bbc);
        b.quad(ring(a,-.32,-.46),ring(v,-.32,-.46),ring(v,0,-.46),ring(a,0,-.46),aqua);
      }
    }
  }
}
function signs(b,c,start,end) {
  const pt=c.point;
  const finish=c.length;
  for(const s of [31, ...c.stunts.filter(t=>t.type!=='jump').map(a=>a.start),finish]){
    if(s<start||s>=end)continue;
    const isEnd=s===finish||s===31;
    for(const k of [-1,1]){
      const at=(x,y,z=0)=>pt(s+z,k*x,y);
      b.beam(at(7,-1),at(7,5),.86,0x142657);
      b.beam(at(7,5),at(5.5,7.5),.86,0x142657);
      b.beam(at(6.53,.86,-.25),at(6.53,5,-.25),.21,0x2ffcfe);
      b.beam(at(6.53,5,-.25),at(5.27,7.11,-.25),.21,0x2ffcfe);
      b.beam(at(7.17,.1),at(7.17,2),1.3,0xffb400);
      for(let j=0;j<3;j++){
        const d=-9-j*11, t=at(6.4,0,d), top=at(6.4,5,d);
        b.beam(t,top,.125,0x143268);
        const strip=(a,z,y,h,col)=>b.quad(at(a,y,d),at(z,y,d),at(z,y+h,d),at(a,y+h,d),col);
        strip(6.5,8.8,2.1,2.88,j===1?0x1053d0:0xffae00);
        for(let h=0;h<3;h++)b.quad(at(6.5,2.1+h*.69,d-.02),at(6.5,2.38+h*.69,d-.02),at(8.8,3.24+h*.69,d-.02),at(8.8,2.96+h*.69,d-.02),0xffffff);
      }
    }
    b.beam(pt(s,-5.6,7.45),pt(s,5.6,7.45),.97,0x12234b);
    if(!isEnd)b.beam(pt(s-.46,-5.44,7.34),pt(s-.46,5.44,7.34),.2,0xffd328);
    if(isEnd)for(let i=-10;i<10;i++)for(let j=0;j<3;j++){
      const x=i*.6,y=j*.6+6.73,col=(i+j)%2?0xffffff:0x18223b;
      b.quad(pt(s-.52,x,y),pt(s-.52,x+.6,y),pt(s-.52,x+.6,y+.6),pt(s-.52,x,y+.6),col);
      b.quad(pt(s+j*.6,x,.05),pt(s+j*.6,x+.6,.05),pt(s+j*.6+.6,x+.6,.05),pt(s+j*.6+.6,x,.05),col);
    }
  }
}
// A second roller track snakes between the islands in the background.
function skyline(b,c,s,k){
  const p=c.point(s),r=24+11*Math.sin(s*.02),offset=128*k;
  const at=(u,n)=>p.clone().add(va(offset+u*20+n,r*(1-Math.cos(TAU*u))-8,-r*Math.sin(TAU*u)));
  for(let j=0;j<40;j++){
    const u=j/40,v=(j+1)/40;
    b.quad(at(u,-4),at(u,4),at(v,4),at(v,-4),0xff791a);
    for(const a of [-4,4])b.beam(at(u,a),at(v,a),1.2,0xff561a)
  }
  for(const dir of [-1,1]){
    const m=(u,n)=>p.clone().add(va(offset+(dir===1?20:0)+k*50*Math.sin(u*5)+n,-8-32*u+18*Math.sin(u*4),-dir*220*u));
    for(let i=0;i<20;i++){
      let a=i/20,z=(i+1)/20;
      b.quad(m(a,-4),m(z,-4),m(z,4),m(a,4),0xff8f2d);
      for(const side of [-4,4])b.beam(m(a,side),m(z,side),1.4,0xff5010);
      if(i%4===0)b.beam(m(a,0),m(a,0).setY(-2),2,0x2e427b)
    }
  }
}
export function createWorld(c,cloudMap){
  const scene=new T.Scene(),p=skySets[c.level],night=c.level===2;
  scene.fog=new T.Fog(p.line,128,550);
  const {dome,ocean}=sky(scene,p,c.level,cloudMap);
  const hemi=new T.HemisphereLight(c.level===1?0xffded9:0xffffff,0xb7adff,1.86);
  scene.add(hemi);
  const sun=new T.DirectionalLight(0xfff8ed,2.16);sun.position.set(-.55,1,.45);
  scene.add(sun);
  let seed=674+c.level;
  const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  const chunkList=[],dinos=[];

  for(let s=-32;s<c.length+140;s+=192){
    const b=new Batch();
    const cuts=road(b,c,s,s+192);
    addKitchen(b,c,s,s+192);seams(b,c,s,s+192);addHardware(b,c,s,s+192);
    signs(b,c,s,s+192);launchPad(b,c,s,s+192);
    const segment=b.bake(mat);
    scene.add(segment);chunkList.push({s,mesh:segment,range:510,cuts});
  }
  for(let s=0;s<c.length+250;s+=192){
    const b=new Batch();
    for(const side of [-1,1]){
      const loc=c.frame(s).p;
      for(let j=0;j<4;j++){
        const near=j<2,r=near?14+rnd()*24:36+rnd()*63;
        const at=va(loc.x+side*((near?24:98)+r+rnd()*(near?18:126)),0,loc.z+j%2*96-rnd()*73);
        const h=near?loc.y*(.55+rnd()*.53):35+rnd()*119;
        // Keep the inner edge away from banked track sections.
        if(c.stunts.some(t=>t.type==='bank'&&s>t.start-225&&s<t.end+160))at.x+=side*183;
        if(c.stunts.some(t=>s>t.start-180&&s<t.end+195))at.x+=side*20;
        if(c.sections.some(t=>t.type==='table'&&s>t.start-300&&s<t.end+300))at.x+=side*58;
        island(b,at,r,h,p,rnd,near);
      }
    }
    if(s%768===0)skyline(b,c,s+133,s%1536===0?-1:1);
    const mesh=b.bake(mat);scene.add(mesh);chunkList.push({s,mesh,range:840})
  }
  for(const t of c.stunts)if(t.type==='rex'){
    const d=makeDino(),s=t.start+54;
    c.frame(s,d.root.position,d.root.quaternion);
    scene.add(d.root);dinos.push({...d,s});
  }
  const updateHardware=makeHardware(scene,c,Batch,mat);
  let previousHole=null;
  return {scene,update(s,time,camera,budget,hole=null){
    if(previousHole!==hole){
      previousHole=hole;
      for(const chunk of chunkList){
        const {s:start,cuts,mesh}=chunk;
        if(!cuts)continue;
        const g=mesh.geometry;
        g.setDrawRange(0,Infinity);
        if(hole===null||start+192<=hole||start>=hole+312)continue;
        if(hole>start)g.setDrawRange(0,cuts[(hole-start)/2]);
        else if(start+192>hole+312)g.setDrawRange(cuts[(hole+312-start)/2],Infinity);
        else g.setDrawRange(0,0)
      }
    }
    ocean.position.set(camera.position.x,0,camera.position.z);dome.position.copy(camera.position);

    for(const d of dinos){
      const dist=d.s-s;
      d.root.visible=dist<500&&dist>-55;
      if(d.root.visible)d.update(time,clamp((108-dist)/68));
    }
    const sight=budget?350:550;
    scene.fog.far=sight;
    updateHardware(s,time,sight);
    for(const c of chunkList){
      const range=budget?sight+40:c.range;
      c.mesh.visible=s>c.s-range&&s<c.s+192+range*.58
    }
  }};
}
