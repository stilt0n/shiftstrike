import * as T from './three.module.js';

// Both emitters share two draw calls, one for the armour and one for the
// switchable light strips. Extrude the faces back along the track.
function emitters(gate) {
  const alloy=[],paint=[],lights=[];
  const black=0x0b0d24,gunmetal=0x303053,silver=0xabc1da,white=0xe5f6ff;
  for(const side of [-1,1]){
    function panel(outline,front,color,back=front,trim=black){
      const points=z=>outline.map(([x,y])=>[x*side,y,z]);
      const face=(a,b,c,tint)=>{
        if(!tint){lights.push(...a,...b,...c);return}
        alloy.push(...a,...b,...c);
        const tone=new T.Color(tint).toArray();
        paint.push(...tone,...tone,...tone)
      };
      const p=points(front);
      for(let j=1;j<p.length-1;j++)face(p[0],p[j],p[j+1],color);
      if(back===front)return;
      const q=points(back);
      for(let j=0;j<p.length;j++){
        const k=(j+1)%p.length;
        face(p[j],p[k],q[j],trim);
        face(p[k],q[k],q[j],trim);
      }
    }
    // Split fins, striped foot and a bank of capacitors above the aperture.
    panel([[6.2,-.7],[8.69,-.7],[9.14,1.8],[8.72,3.19],[6.2,3.19]],1.21,gunmetal,-1.2);
    panel([[6.46,-.12],[8.95,.69],[8.88,.34],[6.46,-.47]],1.23,silver);
    panel([[6.22,2.2],[8.45,2.2],[9.7,7.77],[7.48,6.96],[6.22,3.9]],.79,black,-.8,gunmetal);
    panel([[8.29,2.83],[8.91,2.9],[10.09,7.14],[9.36,6.86]],.35,silver,-.52);
    panel([[6.56,3.18],[8.31,3.18],[9.21,7.21],[7.69,6.65]],.82,gunmetal);
    panel([[6.36,3.55],[7.58,6.79],[7.94,6.96],[6.78,3.55]],.84,silver);
    panel([[7.45,6.83],[9.72,7.61],[9.87,8.32],[7.65,7.53]],.87,null,-.7);
    for(let i=0;i<3;i++){
      const x=6.83+.34*i,y=3.62+.95*i;
      panel([[x,y],[x+1.33,y+.32],[x+1.49,y+.95],[x+.22,y+.62]],.89,null);
    }
    panel([[5.87,.87],[6.51,.32],[8.61,1.02],[8.61,2.97],[6.55,3.52],[5.87,2.74]],1.32,black,-1.17,gunmetal);
    panel([[6.13,.91],[6.59,.54],[8.41,1.17],[8.41,2.8],[6.58,3.21],[6.13,2.64]],1.35,silver);
    panel([[5.69,1.05],[6.54,.75],[8.24,1.33],[8.24,2.66],[6.65,2.97],[5.69,2.29]],1.39,gunmetal,-.95);
    panel([[5.51,1],[6.14,.87],[6.14,2.51],[5.51,2.29]],1.44,null,-.82);
    panel([[5.43,1.22],[5.69,1.12],[5.69,2.13],[5.43,2.02]],1.46,white,-.76);
    for(let j=0;j<2;j++){
      const x=6.24+.92*j;
      panel([[x,1.78],[x+.79,1.31],[x+.79,1.69],[x+.51,1.88]],1.42,null);
      panel([[x,1.78],[x+.79,2.5],[x+.79,2.12],[x+.39,1.67]],1.43,null);
    }
  }
  function build(vertices,colors){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    if(colors)g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    const m=new T.MeshBasicMaterial({side:T.DoubleSide,fog:false,vertexColors:!!colors});
    gate.add(new T.Mesh(g,m));return m
  }
  build(alloy,paint);
  return build(lights)
}

const vertexShader=`
  varying vec2 v;
  void main(){
    v=uv;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`;
const beamShader=`
  varying vec2 v;
  uniform float t,live,clear;
  uniform vec3 tint;
  void main(){
    vec2 p=(v-.5)*vec2(17.,5.8);
    float x=abs(p.x),y=abs(p.y);
    vec2 d=vec2(x-5.56,p.y);
    float radius=length(d);
    float pulse=.5+.5*sin(t*24.);
    float glow=1.-smoothstep(.05,1.74+.3*pulse,radius);
    float flare=(1.-smoothstep(.01,.23,min(abs(d.x)*.62,y)))*(1.-smoothstep(.2,2.68,radius));
    float hot=1.-smoothstep(.21,.42,radius);
    float light=max(flare*.89,hot);
    float alpha=max(max(flare,glow),hot);
    if(live>.5){
      // Keep the beam readable from the crest before it fills the screen.
      float w=.12+min(.56,.53*fwidth(p.y))+.026*pulse;
      float line=1.-smoothstep(w*.52,w,y);
      float arc=abs(y-.36-.093*sin(4.*x+18.*t)-.06*sin(8.*x-27.*t));
      float thread=1.-smoothstep(0.,.08,arc);
      float span=1.-smoothstep(5.55,5.78,x);
      light=max(light,max(line,thread*.6)*span);
      float bloom=1.-smoothstep(w,1.49,y);
      alpha=max(alpha,span*max(bloom*bloom,thread*.78));
    }else if(clear<.5){
      // Small converging sparks leave the road visibly open during charge.
      float spark=(1.-smoothstep(.0,.12,y))*smoothstep(.57,1.,fract(.62*x-3.4*t))*step(x,5.5);
      alpha=max(alpha,spark);
      light=max(light,.67*spark);
    }
    gl_FragColor=vec4(mix(tint,vec3(1.),light),alpha);
  }`;

// The track bends over crests. Sample the whole lead-in once per gate, then
// move the warning marks with one uniform rather than rebuilding each frame.
const deckShader=`
  varying vec2 v;
  uniform float t,live,clear,fast,lead;
  uniform vec3 tint;
  void main(){
    float x=abs(v.x),z=v.y,ahead=lead-z;
    float stripes=step(.46,fract((z+x*1.36)*.34));
    float edge=smoothstep(4.41,4.64,x);
    float direction=mix(-1.,1.,max(clear,fast));
    float band=fract((ahead*direction+abs(v.x)*.77-t*12.)/10.);
    float arrow=smoothstep(.11,.15,band)*(1.-smoothstep(.37,.41,band));
    float near=(1.-smoothstep(23.,40.,ahead))*smoothstep(2.,6.,ahead);
    float mark=arrow*near*(1.-smoothstep(3.8,4.31,x));
    vec3 dark=vec3(.024,.023,.094);
    vec3 color=mix(tint,mix(dark,tint,stripes),edge);
    color=mix(color,vec3(1.,.98,.83),mark*.54+smoothstep(5.64,5.75,x)*.69);
    float fade=smoothstep(-3.,1.,ahead);
    float reflection=1.-smoothstep(.05,7.,abs(z));
    color=mix(color,tint,reflection);
    color=mix(color,vec3(1.),live*.82*(1.-smoothstep(.18,1.16,abs(z))));
    float opacity=max(fade*(.08+.78*edge+.41*mark),.87*reflection);
    gl_FragColor=vec4(color,opacity);
  }`;

export function makeLaserArt(scene,course){
  const gate=new T.Group(),lamps=emitters(gate);
  const u={t:{value:0},lead:{value:0},fast:{value:0},live:{value:0},clear:{value:0},tint:{value:new T.Color()}};
  function effect(geometry,fragmentShader,order){
    const m=new T.ShaderMaterial({uniforms:u,vertexShader,fragmentShader,transparent:true,depthWrite:false});
    const mesh=new T.Mesh(geometry,m);
    mesh.renderOrder=order;return mesh
  }
  const plasma=effect(new T.PlaneGeometry(17,5.8),beamShader,4);
  plasma.position.set(0,1.56,1.47);
  gate.add(plasma);
  const rows=121;
  const road=new T.PlaneGeometry(2,2,1,rows-1);
  const ribbon=effect(road,deckShader,2);
  ribbon.frustumCulled=false;
  scene.add(gate,ribbon);gate.visible=ribbon.visible=false;
  const center=new T.Vector3(),rotation=new T.Quaternion(),p=new T.Vector3();
  let location;
  function place(s){
    location=s;
    course.frame(s,gate.position,gate.quaternion);
    const {position,uv}=road.attributes;
    for(let j=0;j<rows;j++){
      const d=3*j-6;
      course.frame(s-d,center,rotation);
      for(let i=0;i<2;i++){
        const x=i?5.91:-5.91;
        p.set(x,.111,0).applyQuaternion(rotation).add(center);
        position.setXYZ(j*2+i,p.x,p.y,p.z);
        uv.setXY(j*2+i,x,d)
      }
    }
    position.needsUpdate=uv.needsUpdate=true
  }
  return function update(r){
    const l=r.laser;
    gate.visible=ribbon.visible=!!l;
    if(!l)return;
    if(location!==l.s)place(l.s);
    const clear=l.age>=l.off;
    u.t.value=l.age;u.lead.value=l.s-r.s;
    u.fast.value=+l.fast;u.live.value=+l.active;u.clear.value=+clear;
    lamps.color.setHex(clear?0x15ffdc:l.fast&&!l.active?0xffc10b:0xff074a);
    u.tint.value.copy(lamps.color).convertLinearToSRGB();
    lamps.color.multiplyScalar(1+.43*Math.sin(l.age*17))
  }
}
