import * as T from './three.module.js';
import {laneWidth} from './course.js';

// One batch paints the approaching seam, anchored to the actual deck.
// Safe columns get luminous chevrons. Dead ends get red crossed bars.
export function makeNavigation(scene,course){
  const vertexShader=`
    attribute float openLane;
    varying vec2 v;
    varying float safe;
    void main(){
      safe=openLane; v=uv;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`;
  const fragmentShader=`
    varying vec2 v;
    varying float safe;
    uniform float lead,time;
    void main(){
      float x=abs(v.x),z=v.y, ahead=lead-z;
      float border=smoothstep(.84,.88,x);
      float stripe=step(.47,fract((z-x*1.28)*.35));
      float line=smoothstep(.82,.88,x)*(1.-smoothstep(.9,.94,x));
      float glow=.7+.3*sin(time*8.);
      float strength=1.-smoothstep(30.,65.,ahead);
      vec3 color;
      float opacity;
      if(safe>.5){
        float arrow=fract((ahead+x*1.34-time*6.)/8.);
        float band=smoothstep(.39,.44,arrow)*(1.-smoothstep(.56,.61,arrow));
        float mark=band*(1.-smoothstep(.61,.75,x))*strength;
        color=mix(vec3(.0,.57,.8),vec3(.01,1.,.96),border);
        color=mix(color,vec3(.86,1.,.97),max(line,mark));
        opacity=.11+.71*border+.65*mark;
      }else{
        float bar=abs(abs(mod(ahead-4.,12.)-6.)*.52-x);
        float cross=(1.-smoothstep(.13,.20,bar))*(1.-smoothstep(.56,.71,x))*strength;
        color=mix(vec3(.87,.014,.1),mix(vec3(.2,.03,.12),vec3(1.,.1,.15),stripe),border);
        color=mix(color,vec3(1.,.91,.66),max(cross,line*.8));
        opacity=.24+.14*glow+.53*border+.48*cross;
      }
      float seam=1.-smoothstep(2.,16.,z);
      opacity=max(opacity,seam*.73);
      gl_FragColor=vec4(color,opacity*smoothstep(-3.,1.,ahead));
    }`;
  const rows=96,indices=[];
  for(let k=0;k<5;k++)for(let i=1;i<rows;i++){
    const j=(k*rows+i)*2;indices.push(j-2,j-1,j,j-1,j+1,j)
  }
  const geom=new T.BufferGeometry(),uniforms={lead:{value:0},time:{value:0}};
  const attr=(key,size)=>{
    const a=new T.BufferAttribute(new Float32Array(5*rows*2*size),size);
    geom.setAttribute(key,a);return a
  };
  const pos=attr('position',3),uv=attr('uv',2),safe=attr('openLane',1);
  geom.setIndex(indices);
  const mat=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,transparent:true,depthWrite:false,side:T.DoubleSide});
  mat.forceSinglePass=true;
  const mesh=new T.Mesh(geom,mat);
  mesh.renderOrder=2;mesh.frustumCulled=false;mesh.visible=false;scene.add(mesh);
  const base=new T.Vector3(),rot=new T.Quaternion(),p=new T.Vector3();
  let previous;
  return r=>{
    const g=r.choice;mesh.visible=!!g;
    if(!g)return;
    uniforms.lead.value=g.s-r.s;uniforms.time.value=r.time;
    if(g===previous)return;
    previous=g;
    for(let i=0;i<rows;i++){
      const z=i*g.range/(rows-1);
      course.frame(g.s-z,base,rot);
      for(let k=0;k<g.from.length;k++){
        const lane=g.from[k];
        for(let side=0;side<2;side++){
          const x=2*side-1,j=2*(k*rows+i)+side;
          p.set(lane*laneWidth+x*1.76,.106,0).applyQuaternion(rot).add(base);
          pos.setXYZ(j,p.x,p.y,p.z);uv.setXY(j,x,z);safe.setX(j,+g.safe.includes(lane))
        }
      }
    }
    pos.needsUpdate=uv.needsUpdate=safe.needsUpdate=true;
    geom.setDrawRange(0,g.from.length*6*(rows-1))
  }
}
