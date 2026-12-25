import * as T from './three.module.js';

const ink=0x07163b,cobalt=0x104dbc,blue=0x218cff,aqua=0x2dffff,
      gold=0xffbb08,lemon=0xffeb40,white=0xfaffff;
const rollerX=9.82,TAU=Math.PI*2;

// The casing stays in the static track batch. Only the rubber drums turn.
function casing(b,c,s){
  const {p,q}=c.frame(s);
  const at=(x,y,z)=>new T.Vector3(x,y,z).applyQuaternion(q).add(p);
  for(const side of [-1,1]){
    const P=(x,y,z)=>at(x*side,y,z);
    function prism(points,z,back,t,a=ink){
      const f=points.map(([x,y])=>P(x,y,z)),r=points.map(([x,y])=>P(x,y,back));
      for(let i=1;i<points.length-1;i++){
        b.tri(f[0],f[i],f[i+1],t);b.tri(r[0],r[i+1],r[i],a)
      }
      for(let i=0;i<points.length;i++){
        const j=(i+1)%points.length;
        b.quad(f[i],f[j],r[j],r[i],a)
      }
    }
    // Motor housing beneath each rubber wheel, with overhanging top cap.
    prism([[6.4,-1.6],[12.5,-1.6],[14.8,-.1],[14.8,.66],[6.4,.66]],3.98,-3.98,cobalt,ink);
    prism([[6.38,.36],[14.8,.36],[14.8,.94],[6.38,.94]],4,-4,aqua,blue);
    prism([[13.55,.53],[15.16,-.04],[15.16,9.64],[13.55,9.64]],3.6,-3.6,ink,cobalt);
    prism([[13.8,1.12],[14.87,.59],[14.87,7.84],[13.8,7.84]],3.61,3.52,blue);
    for(let i=0;i<5;i++){
      const y=1.44+i*1.27;
      prism([[13.78,y],[14.89,y-.33],[14.89,y+.21],[13.78,y+.54]],3.64,3.6,lemon)
    }
    prism([[5.45,8.09],[15.16,8.09],[15.16,10.34],[12.85,11.62],[6.22,11.62]],4,-4,ink,cobalt);
    prism([[5.53,8.41],[15.12,8.41],[15.12,10.28],[12.8,11.54],[6.13,11.54]],4.04,3.95,blue);
    prism([[5.57,8.36],[15.16,8.36],[15.16,8.83],[5.57,8.83]],4.06,3.9,aqua);
    for(let i=0;i<3;i++){
      const x=7.05+i*1.66;
      for(const k of [-1,1]){
        const y=10+k*.81;
        b.quad(P(x,10,4.11),P(x+1.1,y,4.11),P(x+2.27,y,4.11),P(x+1.17,10,4.11),i===0?white:lemon)
      }
    }
    prism([[0,10.47],[5.9,8.14],[8.26,9.2],[7.65,11.21],[0,13.55]],3.89,-3.89,ink,cobalt);
    prism([[0,10.75],[5.9,8.45],[6.08,8.89],[0,11.41]],3.9,3.8,aqua);
    prism([[0,11.64],[6.16,9.36],[6.53,10.94],[0,13.26]],3.93,3.85,cobalt);
    // Matching stripes on the deck lead the eye into the accelerator.
    for(let j=-12;j<8;j+=2){
      const v=(x,d,h)=>c.point(s+d,side*x,h);
      b.quad(v(0,j,.03),v(5.79,j,.03),v(5.79,j+2,.03),v(0,j+2,.03),blue,ink,ink,blue);
      if(j%4===0)b.quad(v(0,j+2,.061),v(5.34,j,.061),v(5.34,j+1.2,.061),v(0,j+3.2,.061),white,aqua,aqua,white)
    }
  }
  // Raised lightning emblem, readable on the approach.
  const plate=(r,z,i)=>at(Math.sin(i*TAU/8+TAU/16)*r,11.9+Math.cos(i*TAU/8+TAU/16)*r,z);
  for(let i=0;i<8;i++){
    b.quad(plate(2.71,4.27,i),plate(2.71,4.27,i+1),plate(2.71,3.42,i+1),plate(2.71,3.42,i),ink);
    b.quad(plate(2.71,4.27,i),plate(2.71,4.27,i+1),plate(2.42,4.27,i+1),plate(2.42,4.27,i),i<4?lemon:gold);
    b.tri(plate(2.42,4.27,i),plate(2.42,4.27,i+1),at(0,11.9,4.27),ink)
  }
  const bolt=(x,y)=>at(x,y+11.9,4.32);
  b.quad(bolt(.14,1.91),bolt(1.35,1.91),bolt(-.1,.36),bolt(-1.64,-.34),lemon);
  b.quad(bolt(-1.64,-.34),bolt(-.1,.36),bolt(1.63,.36),bolt(.02,-.34),lemon);
  b.tri(bolt(-.02,-.28),bolt(1.63,.36),bolt(-1.15,-1.97),lemon,gold,gold)
}

function drum(Batch,mat){
  const b=new Batch(),steps=32;
  for(let j=0;j<steps;j++){
    const a=j*TAU/steps,z=(j+1)*TAU/steps;
    const point=(angle,y,r)=>new T.Vector3(Math.sin(angle)*r,y,Math.cos(angle)*r);
    const band=(lo,hi,r,R,t,u=t,twist=0,to=twist)=>{
      b.quad(point(a+twist,lo,r),point(z+twist,lo,r),point(z+to,hi,R),point(a+to,hi,R),t,t,u,u)
    };
    band(.86,1.14,2.76,2.76,ink);
    band(1.14,1.52,3.17,3.48,0x213865,0x435481);
    band(1.52,1.89,3.49,3.49,0xff6a13,gold);
    band(1.89,2.02,3.48,3.48,white);
    const rubber=j%2?0x1a2548:0x0c1129;
    const tread=j%8===1?lemon:j%8===2?gold:j%2?0x354676:0x171d38;
    band(2.02,4.5,3.48,3.48,rubber,tread,0,.4);
    band(4.5,6.97,3.48,3.48,tread,rubber,.4,0);
    band(6.97,7.1,3.48,3.48,white);
    band(7.1,7.47,3.49,3.49,gold,0xff6a13);
    band(7.47,7.85,3.48,3.17,0x435481,0x213865);
    band(7.85,8.11,2.76,2.76,ink);
  }
  return b.bake(mat).geometry
}

const ribs=24;
const angle=i=>Math.PI*7/6*(i/ribs-.5);
const tubeLight=[0x28f6ff,0xffcb42,0xff59e5];
const bayCount=t=>Math.max(1,Math.round((t.end-t.start)/24));

// Heavy collars at the entry and exit, then thin luminous hoops. These
// use the same road frames as the glass, including over crests.
function hoop(b,c,s,mouth,index){
  const {p,q}=c.frame(s);
  const v=(i,r,z)=>new T.Vector3(Math.sin(angle(i))*r,1.8+Math.cos(angle(i))*r,z).applyQuaternion(q).add(p);
  const light=tubeLight[c.level],front=mouth ? .88 : .34;
  for(let i=0;i<ribs;i++){
    const quad=(r,z,R,Z,t,u=t)=>b.quad(v(i,r,z),v(i+1,r,z),v(i+1,R,Z),v(i,R,Z),t,t,u,u);
    const trim=(i+index)%5===0?white:light;
    quad(7.99,front,mouth?9.85:8.61,front,ink,cobalt);
    quad(7.99,front,7.99,-front,trim);
    quad(8.06,front+.02,mouth?8.53:8.31,front+.02,trim);
    if(mouth){
      quad(8.72,.91,9.59,.91,i%6<3?gold:ink);
      quad(9.85,.88,9.85,-.88,cobalt);
      quad(9.85,-.88,7.99,-.88,ink)
    }
  }
}

export function addHardware(b,c,start,end){
  for(const s of c.rollers)if(s>=start&&s<end)casing(b,c,s);
  for(const t of c.tunnels){
    if(t.end<start||t.start>=end)continue;
    const count=bayCount(t);
    for(let j=0;j<=count;j++){
      const s=t.start+(t.end-t.start)*j/count;
      if(s>=start&&s<end)hoop(b,c,s,j===0||j===count,j)
    }
  }
}

// One sheet per tunnel. The shader draws reflected strips, longitudinal
// highlights and the travelling light beneath each physical hoop.
function glass(c,t){
  const count=bayCount(t),steps=count*4,xyz=[],uv=[],faces=[];
  const pos=new T.Vector3(),q=new T.Quaternion(),v=new T.Vector3();
  for(let j=0;j<=steps;j++){
    c.frame(t.start+(t.end-t.start)*j/steps,pos,q);
    for(let i=0;i<=ribs;i++){
      const a=angle(i);
      v.set(8.4*Math.sin(a),1.8+8.4*Math.cos(a),0).applyQuaternion(q).add(pos);
      xyz.push(v.x,v.y,v.z);uv.push(a,j/4);
      const k=j*(ribs+1)+i;
      if(j&&i)faces.push(k-ribs-2,k-ribs-1,k,k-ribs-2,k,k-1)
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(faces);
  const paint=new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,
    uniforms:{tint:{value:new T.Color(tubeLight[c.level]).convertLinearToSRGB()},
      clock:{value:0},sight:{value:500}},
    vertexShader:`
      varying vec2 v;
      varying float dist;
      void main(){
        vec4 mv=modelViewMatrix*vec4(position,1.);
        v=uv;dist=-mv.z;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      varying vec2 v;
      varying float dist;
      uniform float clock,sight;
      uniform vec3 tint;
      void main(){
        float a=abs(v.x);
        float rim=1.-smoothstep(.02,.21,abs(fract(v.y+.5)-.5));
        float shine=1.-smoothstep(.012,.051,abs(a-.68));
        float streak=1.-smoothstep(.009,.023,abs(a-1.44));
        float ticks=smoothstep(.72,.84,fract(v.y*1.3-clock*2.3));
        float light=shine*.43+streak*(.55+ticks*.45)+rim*.45;
        vec3 c=mix(vec3(.025,.08,.32),vec3(.045,.34,.78),.5+.5*cos(a*6.5));
        c=mix(c,tint,min(light,1.));
        c+=vec3(.24)*streak*ticks;
        float opacity=.39+.38*light+.18*smoothstep(1.,1.8,a);
        gl_FragColor=vec4(c,opacity*(1.-smoothstep(sight*.46,sight,dist)));
      }`
  });
  paint.forceSinglePass=true;
  return new T.Mesh(g,paint)
}

export function makeHardware(scene,c,Batch,mat){
  const tire=c.rollers.length?drum(Batch,mat):null;
  const pairs=c.rollers.map(s=>{
    const group=new T.Group(),pair=[];
    c.frame(s,group.position,group.quaternion);
    for(const k of [-1,1]){
      const mesh=new T.Mesh(tire,mat);
      mesh.position.x=k*rollerX;
      group.add(mesh);pair.push(mesh)
    }
    scene.add(group);return {s,group,pair}
  });
  const tubes=c.tunnels.map(t=>{
    const mesh=glass(c,t);
    scene.add(mesh);return {t,mesh}
  });
  return (s,time,sight)=>{
    for(const entry of pairs){
      entry.group.visible=entry.s>s-30&&entry.s<s+sight;
      if(!entry.group.visible)continue;
      entry.pair[0].rotation.y=time*9;
      entry.pair[1].rotation.y=-time*9
    }
    for(const {mesh,t} of tubes){
      mesh.visible=t.end>s-30&&t.start<s+sight;
      if(!mesh.visible)continue;
      mesh.material.uniforms.clock.value=time;
      mesh.material.uniforms.sight.value=sight
    }
  }
}
