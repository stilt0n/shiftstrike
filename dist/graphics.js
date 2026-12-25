import * as T from './three.module.js';
import {makeNavigation} from './navigation.js';
import {makeIncoming} from './incoming.js';
import {makeRivalArt} from './rival-art.js';
import {makeLaserArt} from './laser-art.js';
import {makeBossArt} from './boss-art.js';
import {makeWreck} from './wreck.js';
import {makeRacer} from './racer.js';
import {makeDrone} from './props.js';
import {createWorld} from './world.js';
import {clamp,laneWidth} from './course.js';
const vec=(...a)=>new T.Vector3(...a);
const scratch=vec(),dir=vec(0,0,1);
const transform=new T.Object3D();
const cloudMap=typeof document==='undefined'?null:new T.TextureLoader().load('sky.webp');
if(cloudMap){cloudMap.colorSpace=T.SRGBColorSpace;cloudMap.wrapS=T.MirroredRepeatWrapping}
function contact(w,l) {
  const shadow=new T.Mesh(new T.PlaneGeometry(w,l),new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 v;void main(){ vec2 r=abs(v-.5)*2.;float a=1.-smoothstep(.50,1.,length(r*r));gl_FragColor=vec4(.045,.018,.086,.56*a);}`
  }));
  shadow.rotation.x=-Math.PI/2;shadow.position.y=.104;return shadow
}
class FX{
  constructor(scene){
    this.sparks=[];
    const triangles=new T.OctahedronGeometry(1,0);
    this.bits=new T.InstancedMesh(triangles,new T.MeshBasicMaterial(),150);
    this.bits.frustumCulled=false; this.bits.count=0;scene.add(this.bits);
    this.beams=[];
    for(let i=0;i<2;i++){
      const laser=new T.Group();
      for(const [rad,tone,opacity] of [[.063,0xffffff,1],[.155,0x07edff,.58],[.26,0x267fff,.2]]){
        const m=new T.Mesh(new T.CylinderGeometry(rad,rad,1,6),new T.MeshBasicMaterial({color:tone,transparent:opacity<1,depthWrite:opacity===1,opacity}));
        m.rotation.x=Math.PI/2;m.position.z=.5;laser.add(m)
      }
      laser.visible=false;scene.add(laser);this.beams.push(laser)
    }
    this.laserLife=0;
  }
  burst(origin,n,palette,size){
    const random=Math.random;
    for(let i=0;i<n;i++){
      if(this.sparks.length>=145)this.sparks.shift();
      const v=vec(random()-.5,random()-.28,random()-.5).normalize().multiplyScalar((4+random()*14)*size);
      const life=.18+random()*.46;
      this.sparks.push({p:origin.clone(),v,c:new T.Color(palette[i%palette.length]),life,ttl:life,size:size*(.058+.24*random())})
    }
  }
  shot(racer,target){
    this.laserLife=.077;this.end=target;
    this.burst(target,7,[0xffffff,0x00ffff,0xffcf2a],.73)
  }
  update(dt,racer){
    this.laserLife-=dt;
    for(let i=0;i<2;i++){
      const beam=this.beams[i];beam.visible=this.laserLife>0;
      if(beam.visible){
        racer.muzzles[i].getWorldPosition(beam.position);
        beam.lookAt(this.end);beam.scale.z=beam.position.distanceTo(this.end)
      }
    }
    let k=0;
    for(let i=this.sparks.length-1;i>=0;i--){
      const b=this.sparks[i];
      b.ttl-=dt;if(b.ttl<=0){this.sparks.splice(i,1);continue}
      b.v.y-=dt*14;
      b.p.addScaledVector(b.v,dt);
      transform.position.copy(b.p);transform.quaternion.setFromUnitVectors(dir,scratch.copy(b.v).normalize());
      const r=b.size*(b.ttl/b.life);
      transform.scale.set(r,r,r*3.8);transform.updateMatrix();
      this.bits.setMatrixAt(k,transform.matrix);this.bits.setColorAt(k++,b.c)
    }
    this.bits.count=k;this.bits.instanceMatrix.needsUpdate=true;
    if(this.bits.instanceColor)this.bits.instanceColor.needsUpdate=true
  }
}
export class Graphics{
  constructor(canvas){
    this.canvas=canvas;
    this.renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:false,powerPreference:'high-performance'});
    this.camera=new T.PerspectiveCamera(62,1,.23,830);
    this.rescale=1;this.lowFrames=0;this.slow=0;this.resize();
  }
  resize(){
    const w=this.canvas.clientWidth||innerWidth,h=this.canvas.clientHeight||innerHeight;
    this.width=w;this.height=h;
    const r=Math.min(2,Math.max(1.25,window.devicePixelRatio||1),Math.sqrt(1580000/(w*h)))*this.rescale;
    this.camera.aspect=w/h;
    this.renderer.setSize(Math.round(w*r),Math.round(h*r),false);
    this.camera.updateProjectionMatrix()
  }
  load(course){
    if(course===this.course)return;
    if(this.scene){
      const dispose=new Set();
      this.scene.traverse(m=>{if(m.isInstancedMesh)dispose.add(m);if(m.geometry)dispose.add(m.geometry);if(m.material)dispose.add(m.material)});
      dispose.forEach(g=>g.dispose());
    }
    this.course=course;this.world=createWorld(course,cloudMap);this.scene=this.world.scene;
    this.player=makeRacer();
    this.shadow=contact(3.4,5.55);
    this.actor=new T.Group();this.actor.add(this.player.root,this.shadow);this.scene.add(this.actor);
    this.enemies=Array.from({length:3},()=>[false,true].map(heavy=>{
      const d=makeDrone(heavy),group=new T.Group();group.visible=false;
      group.add(d.root,contact(3.4,1.95));this.scene.add(group);
      return {...d,group}
    }));
    this.fx=new FX(this.scene);this.shake=0;
    this.navigation=makeNavigation(this.scene,course);
    this.incoming=makeIncoming(this.scene,course);
    this.rival=makeRivalArt(this.scene,course);
    this.boss=makeBossArt(this.scene,course);
    this.laser=makeLaserArt(this.scene,course);
    this.wreck=makeWreck(this.scene,course);
    this.tracers=Array.from({length:2},()=>{
      const line=new T.Mesh(new T.CylinderGeometry(.075,.19,1,6),
        new T.MeshBasicMaterial({color:0xffde38,transparent:true,depthWrite:false}));
      line.visible=false;this.scene.add(line);return line
    })
  }
  reset(){
    this.wreck.reset();this.kick=0;this.close=0;this.fx.laserLife=this.shake=0;this.fx.sparks.length=0;this.lowFrames=0;
  }
  event(r,name,d){
    const pos=d?this.course.point(r.s+d.z,d.x,d.y):this.course.point(r.s,r.x,1.2);
    switch(name){
      case 'shot':this.beamTarget=d;this.fx.shot(this.player,d?pos:this.course.point(r.s+60,r.x,2.5));break;
      case 'kill':this.fx.burst(pos,47,[0xff2a18,0xff8d00,0xffea34,0xfffdcb,0x312353],1.35);this.shake=.076;break;
      case 'hurt':case 'crash':case 'lose':this.fx.burst(pos,53,[0xff3100,0xff9d10,0xffeb34,0x2c378d],1.25);this.shake=.32;break;
      case 'toCar': case 'toMech':this.fx.burst(pos,20,[0x08ffff,0xffb900,0xffffff],.87);break;
      case 'bomb': case 'takedown': case 'bossKill':
        this.wreck.burst(r,d,name);
        this.fx.burst(pos,85,[0xff9823,0xffd56a,0xff4400,0xffcc17,0x181b37],2.5);
        this.shake=name==='takedown'?.19:.50;break;
      case 'boss':case 'chase':this.shake=.1;break;
      case 'shove':case 'grind':
        this.fx.burst(pos,22,[0xffda00,0xffefad,0xff8c10],1.05);
        this.kick=-d.side*.11;this.shake=.15;break;
      case 'land':
        for(const side of [-1,1]){
          this.fx.burst(this.course.point(r.s,r.x+1.16*side,.14),22,[0xffd31b,0xffefc3,0xff7c00],.92)
        }
        this.shake=.18;break;
      case 'launch':this.fx.burst(pos,24,[0x00d9ff,0xc4ffff],1.4);break;
      case 'laserClear':this.fx.burst(pos,14,[0x17e6ff,0xffffff,0x7fffff],.76);break;
      case 'roller':this.fx.burst(pos,35,[0x02dbff,0xffef22,0xffffff],1.08);this.shake=.12;break;
      case 'pad':this.fx.burst(pos,15,[0xffffff,0x37fffc],1.2);break;
    }
  }
  draw(r,dt,opening=0){
    const {course,camera,actor,player}=this;
    course.frame(r.s,actor.position,actor.quaternion);
    actor.translateX(r.x);
    const m=r.morph,b=r.boost,shake=this.shake;
    player.update(dt,r.time,m,r.speed,r.steer,b,r.shot);
    player.root.rotation.set(0,0,0);player.root.position.y=0;
    const tumble=r.time-r.fellAt;
    this.shadow.visible=!r.airborne&&!r.hole&&tumble>.75;
    const flight=r.airborne?clamp((r.s-r.stunt.start)/(r.stunt.end-r.stunt.start)):0;
    const lift=Math.sin(Math.PI*flight);
    if(r.hole){
      const fall=Math.max(0,(r.s-r.hole)/17);
      player.root.position.y=-24*fall*fall;
      player.root.rotation.x=-fall*2.9;
      player.root.rotation.z=fall*3.6
    }else if(tumble<1.1){
      const u=clamp(tumble/1.1);
      player.root.rotation.z=u*2*Math.PI;
      if(u<.48){
        actor.translateX(r.fallFrom-r.x);
        player.root.position.y=-52*u*u
      }else player.root.position.y=14*(1-u)*(1-u)
    }else if(r.airborne){
      if(r.crashed){
        // Without the launch impulse the car drops below the landing deck.
        player.root.position.y=-22*flight*flight;
        player.root.rotation.x=-flight*1.15;
        player.root.rotation.z=flight*2.8
      }else{
        player.root.rotation.x=.073*Math.sin(flight*Math.PI*2);
        player.root.rotation.z=-r.steer*.13
      }
    }else if(r.stun>0){
      const u=clamp(1-r.stun/1.1);
      player.root.rotation.z=u*Math.PI*2;
      player.root.rotation.x=Math.sin(u*Math.PI)*.45;
      player.root.position.y=Math.sin(u*Math.PI)*2.6
    }
    const portrait=clamp((1.37-camera.aspect)*1.05);
    const zoom=clamp(r.speed/143);
    const extra=clamp((r.speed-215)/70),shakeSpeed=clamp((r.speed-164)/130)*(1-m);
    const speed=clamp((r.speed-100)/112)*(1-m);
    const close=r.rival&&!r.rival.leaving?clamp((r.rival.z+7)/7):0;
    this.close=close+(this.close-close)*Math.exp(-10*dt);
    const traffic=this.close;
    camera.fov=56+portrait*19+zoom*6+b*8+speed*4+extra*7+traffic*portrait*3-4*opening;
    camera.updateProjectionMatrix();
    camera.position.copy(actor.position);camera.quaternion.copy(actor.quaternion);
    camera.translateX(-r.x*(.34-portrait*.12+traffic*portrait*.39)+shake*(Math.random()-.5));
    camera.translateZ(8.33+lift*2.6+1.7*m+portrait*.91+b*.42+opening*3.3+traffic*portrait*1.38);
    camera.translateY(4.03-speed*.78+.031*shakeSpeed*Math.sin(r.time*84)+traffic*.5+lift*1.12+3.23*m+.36*portrait+opening*1.3+shake*(Math.random()-.5));
    camera.rotateX(-.166-.063*m-.022*opening+.048*speed+.017*portrait);
    camera.rotateZ(-.067*r.steer+.004*shakeSpeed*Math.sin(r.time*53)+this.kick+shake*(Math.random()-.5)*.2);
    this.kick*=Math.exp(-6*dt);
    if(r.hole)camera.rotateX(-clamp((r.s-r.hole+6)/26)*.69);
    if(r.airborne)camera.rotateX(-lift*.095);
    const landing=clamp((r.time-r.landedAt)/.33);
    camera.translateY(-.53*Math.sin(landing*Math.PI)*(1-landing));
    camera.updateMatrixWorld();
    this.shake*=Math.exp(-6*dt);
    for(const pair of this.enemies)for(const a of pair)a.group.visible=false;
    for(const d of r.drones){
      const a=this.enemies[d.id][+d.heavy];
      a.group.visible=true;
      course.frame(r.s+d.z,a.group.position,a.group.quaternion);
      a.group.translateX(d.x);
      a.root.position.y=d.y;
      a.root.rotation.z=-.15*Math.cos(r.time*2.8+d.id)+(d.to!==undefined?(d.lane-d.to)*.28:0);
      a.update(r.time,d.hit);
      scratch.set(0,d.y+(d.heavy?1.6:1.3),0).applyQuaternion(a.group.quaternion).add(a.group.position).project(camera);
      d.screenX=(scratch.x*.5+.5)*this.width;d.screenY=(.5-scratch.y*.5)*this.height;
    }
    // The reticle and hit test share the same world-space target.
    if(r.canFire){
      const d=r.aim,offset=d?.z??(r.attacking?r.boss.z:17);
      const point=course.point(r.s+offset,d?.x??r.x,d?.y??(r.attacking?r.boss.y:2.9));
      point.project(camera);
      r.sightX=(point.x*.5+.5)*this.width;r.sightY=(.5-point.y*.5)*this.height
    }
    this.navigation(r);
    this.rival(r,dt);this.boss(r,dt);this.laser(r,dt);this.wreck.update(r,dt);
    for(let i=0;i<2;i++){
      const h=r.hazards[i],line=this.tracers[i];
      line.visible=!!(h?.boss&&r.boss&&h.age<.36);
      if(!line.visible)continue;
      const b=r.boss;
      const from=course.point(r.s+b.z,b.x,b.y),to=course.point(h.s,h.lane*laneWidth,.25);
      line.position.lerpVectors(from,to,.5);
      line.scale.y=from.distanceTo(to);
      line.quaternion.setFromUnitVectors(scratch.set(0,1,0),to.sub(from).normalize());
      line.material.opacity=1-h.age/.36
    }
    this.incoming(r);
    if(this.fx.laserLife>0){
      const d=this.beamTarget;
      this.fx.end=course.point(r.s+(d?.z??55),d?.x??r.x,d?.y??(r.attacking?4.65:2.9))
    }
    this.fx.update(dt,player);this.world.update(r.s,r.time,camera,this.rescale<.7,r.hole);
    this.renderer.render(this.scene,camera)
  }
}
