import * as T from './three.module.js';
import {laneWidth} from './race.js';

const clamp = x => Math.min(1,Math.max(0,x));
const maxShots = 2;
const afterTime = .34;
const behind = 7, ahead = 34, trailCount = 13;
const half = laneWidth*.5;

// One continuous strip, with each pair of edges sitting on a local track frame.
// v.x spans [-1,1], v.y is metres ahead of the rider.
const laneVertex = `
  varying vec2 v;
  void main(){
    v=uv;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`;
const laneFragment = `
  varying vec2 v;
  uniform float elapsed, progress, burst;
  void main(){
    float lateral=abs(v.x);
    float pulse=.5+.5*sin(16.*elapsed+progress*progress*8.);
    float sweep=elapsed*(5.25+progress*2.7);
    float arrow=fract((v.y-lateral*1.75+sweep)*.238);
    float arrowMask=smoothstep(.46,.51,arrow)*(1.-smoothstep(.78,.83,arrow));
    float edge=smoothstep(.895,.92,lateral)*(1.-smoothstep(.965,.995,lateral));
    float inset=smoothstep(.69,.71,lateral)*(1.-smoothstep(.85,.88,lateral));
    float ticks=step(.46,fract((v.y+sweep*.58+lateral*2.6)*.61));
    vec3 red=mix(vec3(.66,.004,.12),vec3(1.,.015,.13),.28+pulse*.36+progress*.36);
    vec3 lane=mix(red,vec3(1.,.39,.19),arrowMask*(.66+.34*pulse));
    lane=mix(lane,vec3(.29,.005,.092),smoothstep(.65,.73,lateral));
    lane=mix(lane,vec3(1.,.11,.12),inset*ticks);
    lane=mix(lane,vec3(1.,.92,.71),edge);
    // A hot stripe rushes down the lane as the projectile descends.
    float leading=abs(v.y-26.*(1.-progress*progress));
    float heat=(1.-smoothstep(.05,2.7,leading))*progress;
    lane=mix(lane,vec3(1.,.76,.23),.84*heat);
    float crater=length(vec2(v.x*1.825,v.y));
    float wave=1.-smoothstep(.06,.44,abs(crater-4.6*burst));
    float flash=(1.-smoothstep(0.,2.9,crater))*(1.-burst);
    lane=mix(lane,vec3(1.,.94,.68),min(1.,flash+wave)*step(.001,burst));
    float fade=smoothstep(-7.,-5.,v.y)*(1.-smoothstep(26.,34.,v.y));
    fade*=1.-smoothstep(.1,1.,burst);
    gl_FragColor=vec4(lane,fade*(.87+.13*max(edge,pulse)));
  }`;

// A camera-facing plasma core and its tapering trail share one instance batch.
// The core's centre stays on the course even when the player is inverted.
const boltVertex = `
  attribute float weight;
  varying float w;
  varying vec2 v;
  void main(){
    w=weight;
    v=2.*uv-1.;
    vec4 centre=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
    centre.xy+=v*instanceMatrix[0][0];
    gl_Position=projectionMatrix*centre;
  }`;
const boltFragment = `
  varying vec2 v;
  varying float w;
  uniform float elapsed, burst, charge;
  void main(){
    float r=length(v);
    if(w<.99){
      vec3 tint=mix(vec3(1.,.02,.06),vec3(1.,.77,.04),w*(1.-smoothstep(.04,.55,r)));
      gl_FragColor=vec4(tint,(1.-smoothstep(.13,.96,r))*w*.85);
      return;
    }
    float spin=5.*elapsed;
    vec2 axis=vec2(cos(spin),sin(spin));
    vec2 xy=abs(vec2(dot(axis,v),dot(vec2(axis.y,-axis.x),v)));
    float rays=(1.-smoothstep(.006,.068,min(xy.x,xy.y)))*(1.-smoothstep(.28,.97,r));
    float halo=1.-smoothstep(.018,.054,abs(r-(.81-.21*charge+.26*burst)));
    float core=1.-smoothstep(.24,.35,r);
    vec3 fire=mix(vec3(1.,.015,.07),vec3(1.,.63,.04),1.-smoothstep(.24,.49,r));
    fire=mix(fire,vec3(1.,1.,.88),max(core,rays*.91));
    fire=mix(fire,vec3(1.,.84,.22),halo*.84);
    float alpha=max(max(halo*.9,rays),1.-smoothstep(.42,.88,r));
    gl_FragColor=vec4(fire,alpha*(1.-smoothstep(.04,.84,burst)));
  }`;

// A barrage keeps the primary bolt as a bright aiming point. Each satellite
// has a white core, a contrasting rim and a short trail in the same batch.
const satellites=10,taps=5;
const plasmaFragment = `
  varying vec2 v;
  varying float w;
  uniform float bossFire;
  void main(){
    float r=length(v);
    vec3 red=mix(vec3(1.,.01,.30),vec3(1.,.04,.09),bossFire);
    if(w<.99){
      gl_FragColor=vec4(red,w*.71*(1.-smoothstep(.05,.94,r)));
      return;
    }
    float core=1.-smoothstep(.18,.32,r);
    float rim=smoothstep(.38,.44,r)*(1.-smoothstep(.48,.53,r));
    float edge=smoothstep(.50,.54,r)*(1.-smoothstep(.56,.63,r));
    vec3 accent=mix(vec3(1.,.6,.92),vec3(1.,.82,.15),bossFire);
    vec3 plasma=mix(red,vec3(1.,.98,.94),core);
    plasma=mix(plasma,accent,rim);
    plasma=mix(plasma,vec3(.34,.005,.09),.81*edge);
    gl_FragColor=vec4(plasma,1.-smoothstep(.51,.91,r));
  }`;

export function makeIncoming(scene,course){
  const uniforms={elapsed:{value:0},progress:{value:0},charge:{value:0},burst:{value:0},bossFire:{value:0}};
  function paint(vertexShader,fragmentShader){
    const mat=new T.ShaderMaterial({
      uniforms,vertexShader,fragmentShader,side:T.DoubleSide,
      transparent:true,depthWrite:false
    });
    mat.forceSinglePass=true;
    return mat;
  }
  function attach(mesh,order){
    mesh.frustumCulled=false;
    mesh.visible=false;
    mesh.renderOrder=order;
    scene.add(mesh);
    return mesh;
  }

  // Reserve space for both shots up front. A smaller volley draws just the
  // occupied prefix of each buffer, even after a gunner is destroyed mid-lock.
  const strip=new T.BufferGeometry(),uv=[],faces=[];
  const rows=ahead+behind+1,indicesPerLane=(rows-1)*6;
  for(let k=0;k<maxShots;k++){
    for(let i=0;i<rows;i++){
      uv.push(-1,i-behind,1,i-behind);
      const j=2*(k*rows+i);
      if(i)faces.push(j-2,j-1,j,j-1,j+1,j);
    }
  }
  const coords=new T.BufferAttribute(new Float32Array(3*uv.length/2),3).setUsage(T.DynamicDrawUsage);
  strip.setAttribute('position',coords);
  strip.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  strip.setIndex(faces);
  const lane=attach(new T.Mesh(strip,paint(laneVertex,laneFragment)),3);

  const sprite=new T.PlaneGeometry(2,2);
  const weights=Float32Array.from({length:trailCount*maxShots},(_,i)=>(i%trailCount+1)/trailCount);
  sprite.setAttribute('weight',new T.InstancedBufferAttribute(weights,1));
  const bolt=attach(new T.InstancedMesh(sprite,paint(boltVertex,boltFragment),weights.length),4);
  bolt.instanceMatrix.setUsage(T.DynamicDrawUsage);

  const pellets=new T.PlaneGeometry(2,2);
  const tapsWeight=Float32Array.from({length:taps*satellites*maxShots},(_,i)=>(i%taps+1)/taps);
  pellets.setAttribute('weight',new T.InstancedBufferAttribute(tapsWeight,1));
  const rain=attach(new T.InstancedMesh(pellets,paint(boltVertex,plasmaFragment),tapsWeight.length),4);
  rain.instanceMatrix.setUsage(T.DynamicDrawUsage);

  const count=25;
  const sparks=attach(new T.InstancedMesh(new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({transparent:true,depthWrite:false}),count*maxShots),5);
  sparks.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const colors=[0xff4316,0xff9b08,0xffd83d,0xfff5c4];
  const streaks=Array.from({length:count*maxShots},(_,i)=>{
    sparks.setColorAt(i,new T.Color(colors[i%colors.length]));
    const angle=2.39996*i;
    return new T.Vector3(Math.sin(angle)*1.77,.6+(i%7)*.44,Math.cos(angle)*2.01);
  });
  const base=new T.Vector3(),rot=new T.Quaternion(),p=new T.Vector3(),matrix=new T.Matrix4();
  const up=new T.Vector3(0,1,0),transform=new T.Object3D();
  function barrage(r,v,k,gunner,pod,dz,x){
    const boss=v.shots[k].id===-1,total=boss?satellites:8;
    const spin=k?-1:1;
    // Share a track frame between every pellet at a given trail sample.
    // Spread the pattern in the air, then fold it into the marked lane.
    for(let i=0;i<taps;i++){
      const w=tapsWeight[i],left=v.timer+(1-w)*v.flightTime*.20;
      const wind=clamp((v.duration-left)/(v.duration-v.flightTime));
      const flight=clamp(1-left/v.flightTime),f=flight*(.72+.28*flight);
      const open=1-(1-wind)**2;
      const a=clamp(1.58*flight),lock=a*a*(3-2*a);
      const phase=spin*(wind*1.14+flight*(boss?3.73:2.66));
      const width=open*((boss?2.39:1.91)+.48*Math.sin(flight*Math.PI));
      const height=open*(boss?2.53:2.14)*(1-f*f);
      const cx=(gunner.x+pod)*(1-lock)+x*lock;
      const cy=Math.max(gunner.y,2.45+height)*(1-f)+.49*f+7.6*f*(1-f);
      const close=clamp((flight-.54)/.44),fold=close*close*(3-2*close);
      const size=(boss ? .81 : .72)*open*(i===taps-1?1:.21+.66*w)*(1-.29*fold);
      course.frame(r.s+dz*(1-f),base,rot);
      for(let j=0;j<total;j++){
        const side=j%2?1:-1;
        const row=Math.floor(j/2)/(total/2-1);
        let dx,dy;
        if(v.pattern===1){
          // Twin crescent fans.
          dx=side*(.43+.59*Math.sin(row*Math.PI))+.18*Math.sin(phase+row*3);
          dy=row*2-1;
        }else if(v.pattern===2){
          // Interleaved helices.
          const theta=phase+3.76*row;
          dx=side*Math.cos(theta);
          dy=(2*row-1)*.83+side*.25*Math.sin(theta);
        }else{
          const theta=phase+j*2*Math.PI/total;
          dx=Math.cos(theta);dy=Math.sin(theta)
        }
        const offset=dx*width*(1-fold)+side*1.03*fold;
        const depth=open*((row-.5)*3.9+side*.26);
        p.set(cx+offset,cy+height*dy,depth).applyQuaternion(rot).add(base);
        matrix.makeScale(size,size,size).setPosition(p);
        rain.setMatrixAt(rain.count+j*taps+i,matrix)
      }
    }
    rain.count+=total*taps
  }
  return function update(r){
    const volley=r.volley;
    const n=volley?.shots.length??0;
    strip.setDrawRange(0,n*indicesPerLane);
    lane.visible=n>0;
    rain.visible=bolt.visible=sparks.visible=false;
    rain.count=bolt.count=sparks.count=0;
    if(!n)return;

    const {shots,timer:left,duration,flightTime}=volley;
    const progress=clamp(1-left/duration);
    const charge=clamp((duration-left)/(duration-flightTime));
    const flight=clamp(1-left/flightTime);
    const burst=clamp(-left/afterTime);
    uniforms.elapsed.value=duration-left;
    uniforms.progress.value=progress;
    uniforms.charge.value=charge;
    uniforms.burst.value=burst;

    for(let i=0;i<rows;i++){
      course.frame(r.s+i-behind,base,rot);
      for(let k=0;k<n;k++){
        const x=shots[k].lane*laneWidth,j=2*(k*rows+i);
        p.set(x-half,.138,0).applyQuaternion(rot).add(base);
        coords.setXYZ(j,p.x,p.y,p.z);
        p.set(x+half,.138,0).applyQuaternion(rot).add(base);
        coords.setXYZ(j+1,p.x,p.y,p.z);
      }
    }
    coords.needsUpdate=true;

    const radius=(.58+1.09*charge+.06*Math.sin(32*left))*(1+.85*burst);
    for(let k=0;k<n;k++){
      const shot=shots[k],x=shot.lane*laneWidth;
      const gunner=shot.id===-1?r.boss:r.drones.find(d=>d.id===shot.id)||shot.origin;
      if(!gunner&&left>0)continue;
      const dz=gunner ? Math.max(0,gunner.z-1.1) : 0;
      const pod=shot.id===-1&&n===2?(k?3.25:-3.25):0;
      if(volley.barrage&&left>0)barrage(r,volley,k,gunner,pod,dz,x);
      for(let i=0;i<trailCount;i++){
        const w=weights[i],head=i===trailCount-1;
        const sample=flight-(1-w)*.46;
        if(!head&&(sample<=0||left<=0)){
          matrix.makeScale(0,0,0);
        }else{
          const f=sample*(.72+.28*sample);
          const elevation=(gunner?.y??0)*(1-f)+.68*f+4.9*f*(1-f);
          // Paired boss shots leave the two wing guns, then track
          // their original lanes independently as the hull moves.
          const offset=((gunner?.x??x)+pod)*(1-f)+x*f;
          course.frame(r.s+dz*(1-f),base,rot);
          p.set(offset,elevation,0).applyQuaternion(rot).add(base);
          const size=head?radius:.26+w*.84;
          matrix.makeScale(size,size,size).setPosition(p);
        }
        bolt.setMatrixAt(bolt.count++,matrix);
      }
    }
    if(rain.count){
      uniforms.bossFire.value=shots[0].id===-1?1:0;
      rain.visible=true;
      rain.instanceMatrix.needsUpdate=true
    }
    bolt.visible=bolt.count>0;
    bolt.instanceMatrix.needsUpdate=true;
    if(left>0)return;

    // The sprays share a track frame. Each impact expands around its own lane.
    sparks.visible=true;
    course.frame(r.s,sparks.position,sparks.quaternion);
    sparks.material.opacity=1-burst*burst;
    sparks.count=count*n;
    const reach=.09+burst*(2-burst),width=.12*(1-burst);
    for(let i=0;i<sparks.count;i++){
      const dir=streaks[i];
      transform.position.copy(dir).multiplyScalar(reach);
      transform.position.x+=shots[Math.floor(i/count)].lane*laneWidth;
      transform.position.y+=.22-1.35*burst*burst;
      transform.quaternion.setFromUnitVectors(up,p.copy(dir).normalize());
      transform.scale.set(width,width*(4+i%4),width);
      transform.updateMatrix();
      sparks.setMatrixAt(i,transform.matrix);
    }
    sparks.instanceMatrix.needsUpdate=true;
  };
}
