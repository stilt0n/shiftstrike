import * as T from './three.module.js';
import {clamp} from './course.js';

// A compact demolition racer. Bake the body and lighting separately, and
// recolor only the enamel panels when a new rival joins the race.
const finishes=[
  [0xff0e39,0xa00033,0xff7563],
  [0xff6904,0xad290a,0xffca25],
  [0xb5f807,0x458b0f,0xeeff75]
];
const paint='body',shade='shade',edge='edge';
const black=0x080918,iron=0x28314a,metal=0x8898ac,silver=0xe8f5ff;
const sin=Math.sin, cos=Math.cos, tau=2*Math.PI;

class Shell{
  positions=[]; colors=[]; trim=[[],[],[]];
  face(c,...points){
    const index=[paint,shade,edge].indexOf(c);
    const rgb=new T.Color(index<0?c:finishes[0][index]);
    for(let j=2;j<points.length;j++){
      for(const pt of [points[0],points[j-1],points[j]]){
        if(index>=0)this.trim[index].push(this.positions.length/3);
        this.positions.push(...pt);
        this.colors.push(rgb.r,rgb.g,rgb.b)
      }
    }
  }
  link(a,b,colors){
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length;
      this.face(Array.isArray(colors)?colors[i]:colors,a[i],a[j],b[j],b[i])
    }
  }
  solid(a,b,color){
    this.link(a,b,color);this.face(color,...a);this.face(color,...b)
  }
  box(x,y,z,w,h,d,c){
    const slice=t=>[[x-w/2,y-h/2,t],[x+w/2,y-h/2,t],[x+w/2,y+h/2,t],[x-w/2,y+h/2,t]];
    this.solid(slice(z-d/2),slice(z+d/2),c)
  }
  // Axle and exhaust profiles, each ring colors the band before it.
  turn(x,y,z,axis,profile,n=12){
    let last;
    for(const [offset,r,c] of profile){
      const ring=[];
      for(let i=0;i<n;i++){
        const a=tau*(i+.5)/n;
        ring.push(axis==='x'?[x+offset,y+sin(a)*r,z+cos(a)*r]:[x+cos(a)*r,y+sin(a)*r,z+offset])
      }
      if(last)this.link(last,ring,c);
      last=ring
    }
  }
  bake(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
    g.computeVertexNormals();
    return g
  }
}

function bodywork(body,lit,plume){
  const stations=[
    // forward position, width, belt height, deck height
    [-2.44,1.08,.68,.83],[-2.15,1.18,.86,1.00],[-1.20,1.15,.96,1.08],
    [-.78,1.12,.95,1.09],[.81,1.15,1.00,1.12],[1.78,1.23,1.08,1.23],[2.34,1.14,1.02,1.16]
  ];
  function section([z,w,h,top]){
    return [[-w+.1,.27,z],[w-.1,.27,z],[w,.52,z],[w,h,z],[w-.24,top,z],
      [-w+.24,top,z],[-w,h,z],[-w,.52,z]]
  }
  for(let i=1;i<stations.length;i++)
    body.link(section(stations[i-1]),section(stations[i]),[black,iron,shade,edge,paint,edge,shade,iron]);
  body.face(black,...section(stations[0]));
  body.face(shade,...section(stations.at(-1)));
  // Visor, roof and rear louvered glass
  const roof=[
    [-1.05,1.05,1.08],[.01,.85,1.71],[.19,.83,1.77],[.73,.82,1.76],[1.53,1.02,1.18]
  ];
  const glass=([z,x,y])=>[[-1.06,.99,z],[1.06,.99,z],[x,y-.08,z],[x-.12,y,z],[-x+.12,y,z],[-x,y-.08,z]];
  for(let i=1;i<roof.length;i++){
    const pane=i===1||i===4;
    body.link(glass(roof[i-1]),glass(roof[i]),[black,0x102545,shade,pane?0x08112a:paint,shade,0x102545]);
  }
  body.face(0x294878,[-.68,1.747,.77],[-.31,1.747,.77],[.25,1.25,1.45],[-.34,1.25,1.45]);
  for(let i=0;i<3;i++){
    body.box(0,1.67-.146*i,.899+i*.20,1.68+i*.08,.057,.107,iron)
  }
  body.box(0,.38,0,1.92,.4,4.92,black);
  // Hood-mounted scoop and hot turbine throat
  body.solid([[-.55,1,-1.84],[.55,1,-1.84],[.47,1.39,-1.84],[-.47,1.39,-1.84]],
    [[-.46,1,-.8],[.46,1,-.8],[.42,1.21,-.8],[-.42,1.21,-.8]],iron);
  body.box(0,1.245,-1.854,.91,.2,.046,black);
  for(let i=-2;i<=2;i++)lit.box(i*.169,1.246,-1.885,.076,.134,.019,0xff5225);
  // Armored rear panel and central inverted chevron
  body.box(0,.821,2.352,2.16,.51,.093,black);
  body.box(0,.41,2.38,2.51,.19,.19,iron);
  body.box(0,.685,2.41,.37,.38,.10,metal);
  body.box(0,.69,2.47,.30,.30,.04,black);
  for(const s of [-1,1]){
    const pane=(mesh,c,z,...points)=>mesh.face(c,...points.map(([x,y])=>[x*s,y,z]));
    pane(lit,0xff1529,2.412,[.21,.77],[1.02,.995],[.99,.754],[.39,.64]);
    pane(lit,0xffed9e,2.422,[.39,.772],[.99,.937],[.98,.876],[.42,.731]);
    pane(lit,0xffde41,2.497,[0,.58],[.13,.72],[.13,.80],[0,.69]);
    pane(lit,0xfff6b5,-2.45,[.47,.52],[.98,.57],[1.04,.73],[.64,.69]);
    // Vertical bash bars and serrated side guards
    body.box(s*.86,.50,-2.47,.15,.77,.19,metal);
    body.box(s*1.13,.45,-.05,.37,.46,2.08,black);
    body.box(s*1.18,.78,-.03,.28,.28,1.78,paint);
    for(const z of [-.54,0,.54]){
      body.turn(0,.61,z,'x',[[1.28*s,.20],[1.35*s,.20,iron],[1.4*s,.165,metal],[1.64*s,.01,silver]],6)
    }
    // Broad angular fender flares above the exposed wheels
    for(const z of [-1.59,1.56]){
      const arch=[[.56,-.76],[1.07,-.55],[1.25,-.33],[1.25,.33],[1.07,.55],[.56,.76]];
      const ring=x=>arch.map(([y,d])=>[s*x,y,z+d]);
      const a=ring(.91),b=ring(1.38),c=arch.map(([y,d])=>[s*1.48,y-.08,z+d]);
      for(let j=1;j<a.length;j++){
        body.face(j===3?paint:shade,a[j-1],b[j-1],b[j],a[j]);
        body.face(edge,b[j-1],c[j-1],c[j],b[j]);
        body.face(black,c[j-1],c[j],[s*1.16,c[j][1]-.115,c[j][2]],[s*1.16,c[j-1][1]-.115,c[j-1][2]])
      }
      for(let j=-1;j<2;j++)body.box(s*1.165,1.265,z+.18*j,.35,.038,.078,black);
    }
    // Raked steel horns and roof hazard stripes
    const fin=x=>[[x*s,1.18,1.26],[x*s,1.18,2.18],[x*s,2.01,2.24],[x*s,1.69,1.69]];
    body.solid(fin(.96),fin(1.08),shade);
    const horn=x=>[[s*x,1.48,1.935],[s*x,1.56,2.25],[s*x,2.24,2.56]];
    body.solid(horn(1.09),horn(1.165),silver);
    body.face(black,[0,1.79,.30],[s*.68,1.79,.03],[s*.68,1.79,.45],[0,1.79,.75]);
    body.face(0xffdf42,[0,1.8,.41],[s*.68,1.8,.13],[s*.68,1.8,.26],[0,1.8,.55]);
    // Twin afterburners
    body.turn(s*.69,.424,2.385,'z',[[0,.22],[.14,.253,black],[.20,.23,metal],[.20,.162,iron],[.15,.144,black]]);
    lit.turn(s*.69,.424,2.54,'z',[[.02,.158],[.021,.01,0xfff5a3]]);
    plume.turn(s*.69,0,0,'z',[[0,.139],[.32,.105,0xfff4be],[.70,.084,0xffad00],[1,.004,0xff2504]],7)
  }
  body.box(0,1.51,2.057,2.85,.13,.44,black);
  body.box(0,1.58,2.12,2.79,.069,.26,paint);
  lit.box(0,1.565,2.283,1.84,.043,.026,0xff2440)
}

function wheels(){
  const w=new Shell();
  w.turn(0,0,0,'x',[[-.22,.001],[-.22,.47,black],[-.16,.556,iron],
    [.14,.556,black],[.222,.49,iron],[.225,.38,black],[.24,.345,silver],
    [.24,.317,0xffa900],[.235,.002,black]],18);
  for(let i=0;i<5;i++){
    const p=(dr,a,x)=>[x,dr*cos(tau*i/5+a),dr*sin(tau*i/5+a)];
    w.face(metal,p(.098,.30,.258),p(.29,-.27,.24),p(.326,0,.24),p(.102,.87,.257))
  }
  w.turn(0,0,0,'x',[[.224,.14],[.253,.153,iron],[.4,.012,silver]],8);
  return w.bake()
}

function scrapeFX(frame){
  const count=32,geometry=new T.BufferGeometry();
  const position=new T.BufferAttribute(new Float32Array(count*9),3).setUsage(T.DynamicDrawUsage);
  const colors=[];
  for(let i=0;i<count;i++)colors.push(1,.86,.44,1,.77,.178,1,.114,.009);
  geometry.setAttribute('position',position);
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,depthWrite:false}));
  mesh.frustumCulled=false;frame.add(mesh);
  return (time,v)=>{
    const grinding=v.grind>0;
    mesh.visible=grinding||v.shoving;
    if(!mesh.visible)return;
    const n=grinding?count:13;
    geometry.setDrawRange(0,3*n);
    const s=grinding?v.side:-v.side;
    for(let i=0;i<n;i++){
      const u=(time*(3+i%6*.37)+i*.61803)%1;
      const z=(grinding ? .22 : -1)+u*(2+i%7*.49),w=.071-.045*u;
      const x=s*((grinding?1.63:1.49)+u*(cos(i*1.7)*.49-(grinding ? .58 : 0)));
      const y=.58+u*(2.23+sin(i*2.1)*1.46)-u*u*1.28;
      position.setXYZ(3*i,x-w,y,z);
      position.setXYZ(3*i+1,x+w,y,z);
      position.setXYZ(3*i+2,x-.12*s,y+.27+u*.27,z+.62+i%4*.19)
    }
    position.needsUpdate=true
  }
}

// Rear silhouettes identify the three rivals before they attack. Bake a
// single extra batch for the ram bar, interceptor wing or boost fins.
function kit(variant){
  const mesh=new Shell();
  if(variant===0){
    mesh.box(0,.44,2.52,2.96,.34,.22,iron);
    for(let n=-3;n<=3;n++)mesh.box(n*.4,.45,2.655,.18,.31,.07,n%2?0xffb500:black);
    for(const s of [-1,1])mesh.box(1.3*s,.74,2.46,.26,.85,.3,metal)
  }else if(variant===1){
    mesh.box(0,2.1,2.14,3.32,.14,.48,black);
    mesh.box(0,2.16,2.2,3.31,.09,.41,0xff8c13);
    for(const s of [-1,1]){
      mesh.box(s*1.22,1.87,2.14,.13,.56,.3,iron);
      mesh.box(s*1.59,2.17,2.14,.1,.48,.63,0xff5a06)
    }
  }else{
    for(const s of [-1,1]){
      const hull=x=>[[s*x,1.23,1.18],[s*x,1.58,2.21],[s*x,2.65,2.45]];
      mesh.solid(hull(.85),hull(.96),0x386c11);
      mesh.face(0xc6ff10,[s*.95,2.62,2.46],[s*.86,2.62,2.46],[s*.86,1.79,2.3],[s*.95,1.79,2.3]);
      mesh.box(s*1.33,.77,1,.15,.11,1.57,0xc6ff10)
    }
  }
  return mesh.bake()
}

// A small trail of embers cooling into charcoal. All particles share one
// mesh, attached to the car so it follows the road through inversions.
function smokeTrail(frame){
  const n=15;
  const smoke=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
    new T.MeshBasicMaterial({transparent:true,opacity:.76,depthWrite:false}),n);
  smoke.instanceMatrix.setUsage(T.DynamicDrawUsage);
  smoke.frustumCulled=false;smoke.visible=false;
  const stamp=new T.Object3D(),color=new T.Color();
  frame.add(smoke);
  return (time,v)=>{
    smoke.visible=!!v.damaged;
    if(!smoke.visible)return;
    for(let j=0;j<n;j++){
      const u=(time*2+j/n)%1,a=j*2.397;
      const radius=(.08+.43*u)*(1-u*u);
      stamp.position.set(v.side*.89+sin(a)*u*.51,1.17+u*(1.7+.4*cos(a)),1.77+u*5.9);
      stamp.scale.setScalar(radius);
      stamp.rotation.set(a+u*3,u*5,a-u*2);
      stamp.updateMatrix();
      smoke.setMatrixAt(j,stamp.matrix);
      smoke.setColorAt(j,color.setHex(u<.16?0xffdd33:u<.28?0xff4300:j%2?0x252130:0x51445f))
    }
    smoke.instanceMatrix.needsUpdate=smoke.instanceColor.needsUpdate=true
  }
}

export function makeRivalArt(scene,course){
  const frame=new T.Group(),rig=new T.Group(),body=new Shell(),lit=new Shell(),flame=new Shell();
  bodywork(body,lit,flame);
  const enamel=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:46,specular:0x454861});
  const unlit=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  const paintwork=body.bake(),trim=body.trim;
  const kits=[0,1,2].map(i=>{
    const m=new T.Mesh(kit(i),enamel);
    m.visible=false;rig.add(m);return m
  });
  const smoke=smokeTrail(frame);
  const tires=new T.InstancedMesh(wheels(),enamel,4);
  tires.instanceMatrix.setUsage(T.DynamicDrawUsage);
  tires.frustumCulled=false;
  const jets=new T.Mesh(flame.bake(),unlit);
  jets.position.set(0,.424,2.557);
  rig.add(new T.Mesh(paintwork,enamel),new T.Mesh(lit.bake(),unlit),tires,jets);
  // Low-poly contact patch, inset from every side of the wheels
  const shadow=new T.Mesh(new T.CircleGeometry(1,14),new T.MeshBasicMaterial({
    color:0x09021d,transparent:true,opacity:.55,depthWrite:false
  }));
  shadow.rotation.x=-Math.PI/2;shadow.scale.set(1.74,2.94,1);shadow.position.y=.10;
  frame.add(rig,shadow);
  frame.visible=false;scene.add(frame);
  const scrape=scrapeFX(frame);
  const t=new T.Object3D(),color=new T.Color();
  let variant=-1,damage=false,spin=0;
  return function update(r,dt){
    const v=r.rival;
    frame.visible=!!v;
    if(!v)return;
    if(variant!==(v.variant??0)||damage!==!!v.damaged){
      variant=v.variant??0;damage=!!v.damaged;
      // The outer armour breaks away on a hit, exposing the chassis.
      for(let i=0;i<kits.length;i++)kits[i].visible=!damage&&variant===i;
      const rgb=paintwork.attributes.color;
      for(let j=0;j<3;j++){
        color.set(finishes[variant][j]).multiplyScalar(damage ? .62 : 1);
        for(const i of trim[j])rgb.setXYZ(i,color.r,color.g,color.b)
      }
      rgb.needsUpdate=true
    }
    course.frame(r.s+v.z,frame.position,frame.quaternion);
    frame.translateX(v.x);
    const time=r.time,g=clamp(v.grind??0),strike=clamp(v.hit??0);
    const shove=v.shoving?1:0;
    smoke(time,v);
    const wobble=damage ? .025*sin(time*22) : 0;
    rig.position.y=.017*sin(43*time)+.13*strike;
    rig.position.x=v.side*(g*.088*sin(time*99)-shove*.085);
    rig.rotation.set(-strike*.058,wobble+v.side*(shove*.157-g*.132+strike*.08),v.side*(g*.067*sin(time*74)+strike*.125-shove*.05));
    shadow.rotation.z=rig.rotation.y;
    enamel.emissive.setRGB(strike*.74+g*g*.41,strike*.2,strike*.09);
    jets.scale.z=(.5+shove*.86+g*.4+(v.rear ? .78 : 0))*(.86+.14*sin(time*57)+.12*sin(time*97));
    spin=(spin-dt*r.speed/.556)%tau;
    let k=0;
    for(const side of [-1,1])for(const z of [-1.59,1.56]){
      t.position.set(side*1.236,.561,z);
      t.rotation.set(spin,side<0?Math.PI:0,0);
      t.updateMatrix();tires.setMatrixAt(k++,t.matrix)
    }
    tires.instanceMatrix.needsUpdate=true;
    scrape(time,v)
  }
}
