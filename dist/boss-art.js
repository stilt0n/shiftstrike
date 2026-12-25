// The boss is built from a handful of articulated castings. All the detailing
// on a casting shares a single vertex-coloured buffer, including its lights.
import * as T from './three.module.js';
import {laneWidth} from './race.js';

const TAU=Math.PI*2, sat=n=>Math.max(0,Math.min(1,n));
const ink=0x0b0c22,steel=0x343659,pewter=0x737995,silver=0xe7f2ff;
const carbon=0x171730,amber=0xffb000,red=0xff1926,hot=0xfff194;
const colors=new Map();
const paint=c=>{
  if(!colors.has(c))colors.set(c,new T.Color(c).toArray());
  return colors.get(c)
};

class Casting{
  positions=[];colors=[];
  face(a,b,c,tone){
    const col=paint(tone);
    this.positions.push(...a,...b,...c);
    this.colors.push(...col,...col,...col)
  }
  // Join concentric sections along local Z, facing back down the track.
  hull(rings,tones){
    const n=rings[0].length;
    for(let i=1;i<rings.length;i++){
      const a=rings[i-1],b=rings[i];
      for(let j=0;j<n;j++){
        const k=(j+1)%n;
        this.face(a[j],a[k],b[k],tones[i-1]);
        this.face(a[j],b[k],b[j],tones[i-1]);
      }
    }
    const a=rings[0],b=rings.at(-1);
    for(let j=1;j<n-1;j++){
      this.face(a[0],a[j+1],a[j],tones[0]);
      this.face(b[0],b[j],b[j+1],tones.at(-1));
    }
  }
  panel(outline,z,front,tone,trim=ink,bevel=.16){
    const x=outline.reduce((u,p)=>u+p[0],0)/outline.length;
    const y=outline.reduce((u,p)=>u+p[1],0)/outline.length;
    const ring=(d,b)=>outline.map(([a,c])=>[a+(x-a)*b,c+(y-c)*b,d]);
    this.hull([ring(z,0),ring(front-Math.min((front-z)*.45,bevel),0),ring(front,bevel)],[trim,tone,tone])
  }
  disc(x,y,profile,n=12,stretch=1){
    this.hull(profile.map(([z,r])=>Array.from({length:n},(_,i)=>{
      const a=TAU*(i+.5)/n;
      return [x+r*Math.cos(a),y+r*stretch*Math.sin(a),z]
    })),profile.map(p=>p[2]))
  }
  geometry(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
    g.computeVertexNormals();
    return g
  }
}

function airframe(level){
  const shell=new Casting(),iris=new Casting(),dial=new Casting();
  const wing=new Casting(),shield=new Casting(),jet=new Casting();
  const [enamel,trim,accent]=[
    [0xff2535,0xa40724,0xffdb18],
    [0xb434ff,0x5217a7,0x49ffff],
    [0xffac05,0xc23807,0xff2139]
  ][level];
  shell.disc(0,0,[[-2,.84,steel],[-1.2,1.72,carbon],[.29,1.88,trim],[.9,1.59,steel],[1.1,1.46,ink]],12,.94);
  shell.panel([[-1.33,-1.06],[0,-2.07],[1.33,-1.06],[.86,-.6],[-.86,-.6]],-.83,.8,enamel,trim);
  shell.panel([[-.44,-1.34],[0,-1.71],[.44,-1.34]],.79,.86,accent);
  shell.panel([[-1.43,1.12],[-.39,1.88],[.39,1.88],[1.43,1.12],[0,.7]],-.96,.87,enamel,trim);
  shell.panel([[-.47,1.49],[0,1.86],[.47,1.49],[0,1.2]],.86,1.02,accent,ink);
  if(level===2)shell.panel([[-.39,1.31],[.39,1.31],[0,2.82]],-1.5,.1,enamel,trim);

  // The exposed reactor has a rotating, broken targeting ring and a hot
  // central lens. The blast shutters close into two slanted eyes in pursuit.
  shell.disc(0,0,[[.82,1.46,steel],[1.1,1.49,silver],[1.19,1.37,carbon],[1.27,1.24,ink]],16);
  for(let i=0;i<12;i++){
    const pt=(d,r)=>[r*Math.cos((i+d)*TAU/12),r*Math.sin((i+d)*TAU/12)];
    dial.panel([pt(.09,1.03),pt(.11,1.28),pt(.89,1.28),pt(.91,1.03)],1.28,1.32,i%3===0?silver:amber,red,.05);
  }
  iris.disc(0,0,[[1.26,.98,0x940032],[1.37,.91,red],[1.46,.75,0xff6304],[1.52,.56,0xffdd1c],[1.57,.41,hot],[1.61,.31,0xffffff]],16);
  shield.panel([[.015,-.35],[1.57,.25],[1.72,.89],[.98,1.29],[.015,.77]],1.48,1.83,steel,ink,.12);
  shield.panel([[.025,-.06],[1.66,.53],[1.67,.98],[.93,1.4],[.025,.95]],1.79,1.91,enamel,trim,.1);
  shield.panel([[.18,.52],[1.21,1.11],[1.42,.99],[.19,.36]],1.9,1.95,accent);
  shield.panel([[.08,-.15],[1.39,.35],[1.32,.07],[.26,-.38]],1.81,1.9,0xff4a0c);
  shield.panel([[.19,-.2],[1.32,.22],[1.19,.08],[.32,-.28]],1.9,1.95,hot);
  shield.panel([[.015,-1.25],[.88,-1.36],[1.58,-.7],[1.56,.18],[.015,-.38]],1.47,1.78,carbon,ink,.12);
  for(let i=0;i<3;i++){
    const x=i*.24+.13;
    shield.panel([[x,-.68],[x+.14,-.65],[x+.22,-1.09],[x+.07,-1.12]],1.78,1.81,pewter);
  }

  // Both wings share geometry. The hinge is at x=1.14 on the main hull.
  wing.panel([[-.45,-.33],[1.9,-.78],[3.29,.57],[2.37,1.05],[.28,.87]],-1.1,.45,steel);
  wing.panel([[-.02,.15],[2.85,.37],[3.74,1.61],[1.19,1.43],[.07,.82]],-.92,.71,enamel,trim,.11);
  wing.panel([[1.81,1.04],[3.35,1.4],[3.14,1.12],[2,.94]],.7,.75,accent);
  if(level===0){
    wing.panel([[.27,.53],[1.13,1.1],[1.75,2.55],[1.24,2.39],[.24,1.47]],-1.12,.35,enamel,trim);
    wing.panel([[1.04,1.86],[1.36,1.97],[1.56,2.39],[1.27,2.25]],.32,.45,accent);
  }else if(level===1){
    wing.panel([[.25,.93],[2.78,2.64],[2.01,1.36],[1.68,1.14]],-.85,.07,steel);
    wing.panel([[.49,1.43],[2.69,2.54],[2.46,2.17],[.57,1.29]],.06,.16,accent);
    wing.panel([[1.42,-.52],[2.73,.16],[3.62,-1.44],[2.19,-1.14]],-.85,.48,enamel,trim);
  }else{
    for(let i=0;i<3;i++){
      const x=.44+.72*i,h=2.04+.26*i;
      wing.panel([[x,.75],[x+.71,.74],[x+.94,h],[x+.52,h-.09]],-.9,-.01,enamel,trim);
      wing.panel([[x+.45,h-.56],[x+.76,h-.47],[x+.84,h-.11],[x+.55,h-.22]],-.02,.1,accent);
    }
  }
  // Outboard turbines and twin inner gun barrels.
  wing.disc(2.11,-.17,[[-1.7,.63,steel],[-.62,1.05,enamel],[.86,1.04,trim],[1.06,1.01,silver],[1.15,.89,carbon],[1.21,.8,ink]],10);
  wing.disc(2.11,-.17,[[1.22,.69,accent],[1.27,.55,steel],[1.32,.49,ink],[1.4,.37,red],[1.47,.28,hot]],10);
  for(let i=0;i<2;i++){
    const x=.88+.38*i,y=-.42-.6*i;
    wing.disc(x,y,[[-.4,.39,steel],[.9,.43,pewter],[1.13,.37,ink],[1.36,.38,accent],[1.52,.39,carbon],[1.67,.38,steel],[1.74,.28,ink]],8);
    wing.disc(x,y,[[1.75,.19,red],[1.77,.12,hot]],8);
  }
  wing.panel([[1.77,-.8],[2.63,-.77],[2.48,-1.58],[1.79,-1.58]],-.68,.58,steel);
  wing.panel([[1.74,-1.61],[2.53,-1.61],[2.52,-1.42],[1.73,-1.42]],-.62,.62,accent);
  const rings=[[0,.37],[-.26,.29],[-.53,.21],[-1.16,.015]].map(([h,r])=>
    Array.from({length:8},(_,i)=>[r*Math.cos(TAU*i/8),h,r*Math.sin(TAU*i/8)]));
  jet.hull(rings,[0xffffff,hot,0xff6205,red]);
  return [shell,iris,dial,shield,wing,jet].map(p=>p.geometry())
}

function mineBody(){
  const body=new Casting();
  const box=[[-1.51,.25],[-1.2,.04],[1.2,.04],[1.51,.25],[1.51,1.77],[1.17,2.1],[-1.17,2.1],[-1.51,1.77]];
  body.panel(box,-.7,.58,ink,steel,.09);
  for(const side of [-1,1]){
    const p=(x,y)=>[side*x,y];
    body.panel([p(.89,.14),p(1.49,.14),p(1.49,1.84),p(1.23,2.04),p(.89,2.04)],-.67,.72,amber,0xd94702,.08);
    for(let k=0;k<3;k++){
      const y=.31+.52*k;
      body.panel([p(.92,y-.1),p(1.47,y+.17),p(1.47,y+.4),p(.92,y+.13)],.71,.76,ink);
    }
    body.panel([p(.96,2),p(1.4,2),p(1.29,2.34),p(1.02,2.34)],-.2,.41,red);
  }
  body.disc(0,1.11,[[.57,.98,steel],[.71,.89,red],[.77,.78,0x89001a],[.82,.67,red]],8);
  for(const s of [-1,1]){
    const d=[[-.49,-.3],[-.3,-.49],[.49,.3],[.3,.49]];
    body.panel(d.map(([x,y])=>[x,1.11+y*s]),.82,s>0?.88:.9,hot,red,.03)
  }
  return body.geometry()
}

// Track-following caution ribbons ensure the player can see which lane is
// threatened even before the obstacle itself is large enough to recognise.
function makeHazards(scene,course,painted){
  const max=4,rows=221,half=laneWidth*.464;
  const mines=new T.InstancedMesh(mineBody(),painted,max);
  mines.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mines.frustumCulled=false;mines.visible=false;
  const geometry=new T.BufferGeometry(),faces=[];
  const coords=new T.BufferAttribute(new Float32Array(max*rows*6),3).setUsage(T.DynamicDrawUsage);
  const uv=new T.BufferAttribute(new Float32Array(max*rows*4),2).setUsage(T.DynamicDrawUsage);
  for(let k=0;k<max;k++)for(let i=1;i<rows;i++){
    const p=2*(k*rows+i);
    faces.push(p-2,p-1,p,p-1,p+1,p);
  }
  geometry.setIndex(faces);
  geometry.setAttribute('position',coords);
  geometry.setAttribute('uv',uv);
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,uniforms:{t:{value:0}},
    vertexShader:`
      varying vec2 v;
      void main(){
        v=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 v;
      uniform float t;
      void main(){
        float x=abs(v.x);
        float pulse=sin(16.*t)*.5+.5;
        float bars=step(.44,fract((v.y+1.22*x-t*10.)*.26));
        vec3 warning=mix(vec3(1.,.49,.008),vec3(1.,.9,.17),pulse);
        vec3 dark=vec3(.027,.017,.062);
        vec3 stripe=mix(dark,warning,bars);
        vec3 shade=mix(stripe,warning,smoothstep(.84,.89,x));
        float alpha=mix(.32+.28*bars,.95,smoothstep(.65,.7,x));
        // A dark contact patch anchors the mine as it falls.
        float contact=(1.-smoothstep(.68,1.,x))*(1.-smoothstep(.81,1.39,abs(v.y)));
        gl_FragColor=vec4(mix(shade,dark,contact),mix(alpha,.88,contact));
      }`
  });
  material.forceSinglePass=true;
  const strips=new T.Mesh(geometry,material);
  strips.frustumCulled=false;strips.visible=false;strips.renderOrder=2;
  scene.add(mines,strips);
  const origin=new T.Vector3(),rot=new T.Quaternion(),edge=new T.Vector3(),stamp=new T.Object3D();
  return r=>{
    const n=Math.min(max,r.hazards?.length??0);
    mines.visible=strips.visible=n>0;
    if(!n)return;
    mines.count=n;
    material.uniforms.t.value=r.time;
    for(let k=0;k<n;k++){
      const h=r.hazards[k],x=h.lane*laneWidth;
      const drop=sat(h.age/.34);
      course.frame(h.s,stamp.position,stamp.quaternion);
      stamp.translateX(x);stamp.translateY(.1+11*(1-drop*drop));
      stamp.rotateZ((1-drop)*.9);
      stamp.updateMatrix();mines.setMatrixAt(k,stamp.matrix);
      const length=Math.max(5,h.s-r.s+3);
      const steps=Math.min(rows-1,Math.ceil(length+1.2));
      for(let i=0;i<rows;i++){
        const j=2*(k*rows+i);
        const d=(length+1.2)*Math.min(i,steps)/steps-1.2;
        if(i<=steps)course.frame(h.s-d,origin,rot);
        for(let side=0;side<2;side++){
          edge.set(x+half*(2*side-1),.17,0).applyQuaternion(rot).add(origin);
          coords.setXYZ(j+side,edge.x,edge.y,edge.z);
          uv.setXY(j+side,2*side-1,d)
        }
      }
    }
    geometry.setDrawRange(0,n*(rows-1)*6);
    coords.needsUpdate=uv.needsUpdate=mines.instanceMatrix.needsUpdate=true;
  }
}

export function makeBossArt(scene,course){
  const metal=new T.MeshPhongMaterial({vertexColors:true,specular:0x262a47,shininess:23,side:T.DoubleSide});
  const glow=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  const mines=makeHazards(scene,course,new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide}));
  const [shell,lens,ring,guard,wing,plume]=airframe(course.level);
  const frame=new T.Group(),hull=new T.Group();
  scene.add(frame);frame.add(hull);frame.visible=false;frame.scale.setScalar(1.34);
  const mesh=(parent,geo,mat=metal)=>{
    const m=new T.Mesh(geo,mat);parent.add(m);return m
  };
  mesh(hull,shell);
  const eye=mesh(hull,lens,glow),dial=mesh(hull,ring,glow);
  const sides=[-1,1].map(s=>{
    const flap=mesh(hull,guard),pod=mesh(hull,wing);
    flap.scale.x=pod.scale.x=s;
    const fire=mesh(pod,plume,glow);
    fire.position.set(2.13,-1.59,0);
    return {s,flap,pod,fire}
  });
  let opening=0;
  return function update(r,dt){
    mines(r);
    const b=r.boss;
    frame.visible=!!b&&b.phase!=='dead';
    if(!frame.visible){opening=0;return}
    const t=r.time,hit=b.hit||0;
    const open=b.phase==='attack'?1:0;
    opening+=(open-opening)*(dt>0?1-Math.exp(-14*dt):1);
    course.frame(r.s+b.z,frame.position,frame.quaternion);
    frame.translateX(b.x);frame.translateY(b.y);
    hull.rotation.z=.066*Math.sin(t*4.2)-.043*b.x;
    hull.rotation.x=.04*Math.sin(t*5.3);
    hull.position.z=-.23*hit;
    metal.emissive.setRGB(hit*.62,hit*.15,hit*.045);
    glow.color.setScalar(1+hit+.12*Math.sin(t*24));
    eye.scale.setScalar(.94+.06*Math.sin(t*22));
    eye.position.z=1.45*(1-eye.scale.x);
    dial.rotation.z=t*1.81;
    for(const {s,flap,pod,fire} of sides){
      flap.position.x=s*(.009+1.44*opening);
      flap.rotation.z=s*.17*opening;
      pod.position.set(s*(1.13+.51*opening),-.18*opening,0);
      pod.rotation.z=s*(.11*(1-opening)-.19*opening+.047*Math.cos(7*t));
      fire.scale.y=(1.4-.56*opening)*(1+.19*Math.sin(59*t+s)+.13*Math.cos(42*t+s))
    }
  }
}
