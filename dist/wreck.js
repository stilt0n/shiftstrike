// A reusable blast and a spray of spinning body panels. Debris starts in the
// track's local frame so the explosion reads correctly on a tilted road.
import * as T from './three.module.js';
import {clamp} from './course.js';

export function makeWreck(scene,course){
  const root=new T.Group();root.visible=false;scene.add(root);
  const debris=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),46);
  debris.instanceMatrix.setUsage(T.DynamicDrawUsage);debris.frustumCulled=false;
  const fire=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),new T.MeshBasicMaterial(),21);
  fire.frustumCulled=false;
  const ring=new T.Mesh(new T.TorusGeometry(1,.023,5,40),
    new T.MeshBasicMaterial({color:0xffed87,transparent:true,depthWrite:false}));
  root.add(debris,fire,ring);
  const temp=new T.Object3D(),color=new T.Color();
  const pieces=Array.from({length:debris.count},(_,i)=>{
    const a=i*2.4;
    return {vx:Math.sin(a)*(4+i%9),vy:1+(i%7)*2.1,vz:Math.cos(a)*(4+i%5)-4,
      rot:Math.sin(i*11),size:.14+i%5*.08}
  });
  let t=0,scale=1,bomb=false,wipeout=false,lateral=0,offset=0;
  function burst(r,d,kind){
    t=0;bomb=kind==='bomb';wipeout=kind==='takedown';
    lateral=d.x;offset=d.z;
    scale=bomb?2.4:kind==='bossKill'?1.68:.86;
    course.frame(r.s+d.z,root.position,root.quaternion);
    root.translateX(d.x);root.translateY(d.y);
    root.visible=true;
    const colors=bomb?[0xff691a,0xff3e01,0x342747,0x3b2a47,0xffc813]:[0x24304b,0xff3814,0x140f27,0xffca1a,0xb4bcc5];
    pieces.forEach((_,i)=>debris.setColorAt(i,color.set(colors[i%5])));
    debris.instanceColor.needsUpdate=true
  }
  function update(r,dt){
    if(!root.visible)return;
    t+=dt;
    if(t>1.65){root.visible=false;return}
    // Carry the wreck forward with its momentum as the player pulls away.
    if(wipeout){
      course.frame(r.s+offset-10*t-20*t*t,root.position,root.quaternion);
      root.translateX(lateral);root.translateY(.8)
    }
    ring.visible=t<.48;
    ring.scale.setScalar((1-Math.exp(-t*5))*9*scale);
    ring.material.opacity=clamp(1-t/.48);
    fire.visible=t<.53;
    if(fire.visible){
      for(let i=0;i<fire.count;i++){
        const p=pieces[i],u=clamp((t-i%4*.024)/.42);
        const sz=scale*(.97+.24*(i%4))*Math.sin(Math.PI*Math.sqrt(u));
        temp.scale.setScalar(sz);
        temp.position.set(p.vx*u*.29*scale,(p.vy*.24+1)*u*scale,p.vz*u*.21*scale);
        temp.rotation.set(i,u*3,i+t);temp.updateMatrix();
        fire.setMatrixAt(i,temp.matrix);
        fire.setColorAt(i,color.set(u<.12+i%3*.09?0xfffabc:u<.3+i%4*.07?0xffaa0b:u<.68+i%3*.05?0xff3410:0x33273b))
      }
      fire.instanceMatrix.needsUpdate=fire.instanceColor.needsUpdate=true
    }
    pieces.forEach((p,i)=>{
      const h=p.size*scale*clamp((1.6-t)*1.8);
      temp.scale.set(h*1.9,h*.34,h);
      temp.position.set(p.vx*t*scale,p.vy*t-14*t*t,p.vz*t*scale);
      if(bomb){temp.position.x+=p.rot*4;temp.position.z-=i%10*3}
      temp.rotation.set(p.rot*t*16,t*9,i+t*7);temp.updateMatrix();
      debris.setMatrixAt(i,temp.matrix)
    });
    debris.instanceMatrix.needsUpdate=true
  }
  return {burst,update,reset(){root.visible=false}}
}
