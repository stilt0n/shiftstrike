import {clamp,STUNT,laneWidth} from './course.js';
import {traffic,steer,takedown,beginBoss,bossRace,obstacles,lasers} from './encounters.js';
import {route,routeCue} from './route.js';
export {laneWidth};
const decay=(v,k,dt)=>v*Math.exp(-k*dt);
const jumpNotice=416;
const carNotice=99;
const lockDuration=[1,.85,.7];
const lanes=[-1,0,1];
const shotPeriod=[2.62,2.35,2.13];
const burstPeriod=[1.48,1.25,1.06];
const bossPeriod=[1.34,1.15,.95];
const hits={block:'Counter crash!',edge:'Off the track!',rival:'Slammed!',laser:'Beam hit!',shot:'Drone fire!',mine:'Mine hit',ram:'Drone hit'};
const makeCue=(text,detail='',color='gold')=>({text,detail,color});

export class Race{
  constructor(course,event=()=>{}){
    this.course=course;this.event=event;
    this.s=0;this.speed=0;this.time=0;this.kills=0;this.perfect=0;this.maxSpeed=0;
    this.mech=false;this.morph=0;this.switchLock=0;this.armor=course.armor;
    this.lane=0;this.x=0;this.steer=0;this.holding=false;this.charge=.75;
    this.padBoost=0;this.boost=0;this.reload=0;this.shot=0;this.dry=false;this.engaged=false;
    this.drones=[];this.nextWave=0;this.nextPad=0;this.waveTime=0;this.wave=null;
    this.nextStunt=0;this.stunt=null;this.crashed=false;this.warned=false;
    this.stun=0;this.invincible=0;this.done='';this.damageCount=0;this.lastHit='';
    this.volley=null;this.nextShot=Infinity;this.salvos=0;this.dodges=0;this.padsHit=0;
    this.hint=null;this.swapTime=-1;this.swiped=false;this.repairs=0;this.clean=0;this.lastRepairKills=0;
    this.rival=null;this.intercepted=false;this.counter=0;this.nextRival=0;this.takedowns=0;this.roadMine=null;
    this.laser=null;this.nextLaser=0;this.lasersCleared=0;
    this.boss=null;this.hazards=[];this.hole=null;this.checkpoint=null;this.retry=false;
    this.road=course.roadAt(0);this.choice=null;this.nextChoice=0;this.lines=0;
    this.fellAt=-10;this.nextRoller=0;this.overdrive=0;this.bank=0;
    this.refueled=false;this.jumpCount=0;this.landedAt=-10;this.resuming=false;
  }
  get aim(){
    if(this.attacking)return Math.abs(this.boss.x-this.x)<2.44?this.boss:null;
    return this.drones.find(d=>Math.abs(this.x-d.x)<1.58)
  }
  get chasing(){return this.boss?.phase==='chase'}
  get attacking(){return this.boss?.phase==='attack'}
  get rushed(){return !!this.rival?.rush}
  get needsCar(){return !!this.choice||this.rushed||!!this.laser||this.carOnly||this.chasing||this.boss?.phase==='dead'}
  get needsMech(){return this.attacking||this.drones.length>0&&!this.carOnly&&!this.rushed}
  get danger(){return this.targeted||this.hazards.length>0}
  get upcoming(){return this.course.stunts[this.nextStunt]}
  get nextGate(){return this.upcoming?this.upcoming.start-this.s:Infinity}
  get airborne(){return this.stunt?.type==='jump'}
  get jumpRun(){return !this.stunt&&this.upcoming?.type==='jump'&&this.nextGate<=jumpNotice}
  get boostReady(){return !this.mech&&this.holding&&this.engaged&&this.speed>=183}
  get carOnly(){return !!this.stunt||this.jumpRun||this.warned||this.nextGate<=Math.max(carNotice,this.speed*.91)}
  get canFire(){return this.mech&&this.morph>.75&&!this.stunt&&this.stun<=0}
  laneThreatened(lane){return (this.targeted&&this.volley.shots.some(s=>s.lane===lane))||this.hazards.some(h=>h.lane===lane)}
  get inFireLane(){return this.laneThreatened(Math.round(this.x/laneWidth))}
  get escapeLane(){
    // A single boss shot can leave two safe lanes. Recommend the one
    // that also lines the cannons up with its moving core.
    if(this.attacking&&this.targeted&&this.volley.shots.length===1)return this.boss.aimLane;
    if((this.targeted?this.volley.shots.length:this.hazards.length)<2)return null;
    return lanes.find(lane=>!this.laneThreatened(lane))
  }
  get targeted(){return !!this.volley&&!this.volley.landed}
  announce(text,detail,duration=1.2,color='cyan'){
    this.hint={text,detail,until:this.time+duration,color}
  }
  shift(){
    if(this.done||this.stun>0||this.switchLock>0)return;
    if(this.stunt){this.event('lock');return}
    this.mech=!this.mech;this.swapTime=this.time;
    this.switchLock=.27;
    if(!this.mech&&!this.rushed&&this.bank>0){
      this.overdrive=.46;this.padBoost=.5;this.bank=0;this.event('boost')
    }
    this.event(this.mech?'toMech':'toCar');
    this.hint=null;
  }
  move(dir){
    if(this.done||this.stun>0)return;
    const half=(this.road.width-1)/2;
    steer(this,dir,this.road.center-half,this.road.center+half);
    this.swiped=true
  }
  hurt(cause){
    const crash=cause==='jump'||cause==='stunt'||cause==='edge';
    if(this.done||this.invincible>0&&!crash)return;
    this.armor=Math.max(0,this.armor-(crash?2:1));
    this.lastHit=cause;this.damageCount++;this.clean=0;
    this.invincible=crash?1.35:.8;
    if(crash){
      this.stun=1.1;this.speed=9;this.bank=this.boost=this.overdrive=this.padBoost=0;
      this.mech=false;this.crashed=true;this.morph=0;this.volley=null;
      this.event('crash');
      if(cause==='edge')this.announce('Off the track!','−2 armor  /  Follow cyan',1.32,'red');
      else if(cause==='jump')this.announce('Fell short!','−2 armor  /  Hold boost at the lip',1.7,'red');
      else this.announce('Wipeout!','−2 armor  /  Stunts need car mode',1.55,'red');
    }else{
      this.speed*=.72;this.overdrive=this.padBoost=0;this.event('hurt');
      this.announce(hits[cause],'−1 armor',.88,'red')
    }
    if(!this.armor){this.done='lost';this.event('lose')}
  }
  cue(){
    const hint=this.hint&&this.time<this.hint.until?this.hint:null;
    if(this.stun>0)return hint;
    if(this.mech&&this.carOnly)
      return makeCue('Shift to car!',(this.upcoming.double?'Double loop':STUNT[this.upcoming.type])+' in '+Math.ceil(this.nextGate)+' m','red');
    if(this.jumpRun){
      const label=this.boostReady?'Keep boosting!':'Hold boost!';
      return makeCue(label,(this.upcoming.bank?'Wall jump in ':'Jump in ')+Math.ceil(this.nextGate)+' m',this.boostReady?'cyan':'gold')
    }
    if(this.airborne)return this.crashed?makeCue('Too slow!','Hold boost at takeoff','red'):null;
    if(this.choice)return routeCue(this);
    if(this.rushed)return this.mech?makeCue('Rival rush!','Tap Car to deflect','red'):makeCue('Counter!','','gold');
    if(this.laser){
      const {age,on,off,fast}=this.laser;
      const left=t=>(Math.ceil((t-age)*10)/10).toFixed(1)+'s';
      if(this.mech)return makeCue('Shift to car!',fast?'Hold boost to beat the laser':'Coast past the laser','red');
      if(age>=off)return makeCue('Laser clear!','','cyan');
      if(fast&&age<on)return makeCue(this.engaged?'Keep boosting!':'Hold boost!','Laser fires in '+left(on),'gold');
      if(fast)return makeCue('Laser live!','Missed the boost window','red');
      return makeCue(this.holding?'Release boost!':'Coast!','Laser off in '+left(off),'red')
    }
    if(this.chasing&&this.mech)return makeCue('Shift to car!','Hold boost to keep up','red');
    if(this.attacking&&!this.mech&&!this.danger)return makeCue('Core exposed!','Tap Mech and hold fire','gold');
    if(this.danger){
      if(this.inFireLane){
        const open=this.escapeLane;
        if(open!==null)return makeCue(open*laneWidth<this.x?'Dodge left!':'Dodge right!','','red');
        if(this.hazards.length)return makeCue('Dodge mine!','','red');
        return makeCue('Dodge!',this.dodges===0?'Swipe out of red':'','red')
      }
      if(this.needsMech&&!this.mech)return makeCue('Lane clear','Tap Mech to fight','cyan');
      return makeCue('Lane clear',this.canFire&&this.needsMech&&!this.holding?'Hold fire':'','cyan')
    }
    if(hint?.color==='red')return hint;
    if(this.chasing){
      if(this.boss.lead>this.boss.limit*.72)return makeCue('Losing ground!','Hold boost or the track blows','red');
      if(!this.engaged||!this.holding)return makeCue('Hold boost!','Keep up with the boss','gold');
      return makeCue('Pursuit','Dodge the mines','cyan')
    }
    if(this.attacking)return this.aim?makeCue(this.holding?'Core locked!':'Hold fire','','gold'):
      makeCue(this.x<this.boss.x?'Aim right!':'Aim left!','Line up with the core','cyan');
    if(this.stunt)return null;
    if(!this.boss&&this.course.bossStart-this.s<320&&!this.drones.length)
      return makeCue('Boss incoming!',this.mech?'Tap Car to chase':'Hold boost to chase','red');
    if(this.rival?.grind>0&&!this.mech)return makeCue('Wall crush','Keep them pinned','gold');
    if(!this.mech&&this.nextGate<(this.drones.length?carNotice:132))return makeCue((this.upcoming.double?'Double loop':STUNT[this.upcoming.type]),'Stay in car mode');
    if(this.drones.length){
      if(!this.mech&&this.counter>0)return makeCue('Back to Mech!','Hold fire','red');
      if(!this.mech)return makeCue(this.resuming?'Fight back!':'Drones ahead','Tap Mech to fight','red');
      if(!this.aim){
        const d=this.drones.reduce((a,b)=>Math.abs(a.x-this.x)<Math.abs(b.x-this.x)?a:b);
        return makeCue(d.x<this.x?'Aim left!':'Aim right!',this.holding?'Line up with a drone':'Line up and hold fire','cyan')
      }
      if(!this.holding)return makeCue('Hold fire','Line up with a drone');
      return null
    }
    if(hint)return hint;
    if(this.rival?.rear&&!this.mech&&!this.rival.leaving)
      return makeCue('Boost ram!',this.rival.lane===this.lane?'Hold boost':'Line up and hold boost');
    if(this.rival&&!this.rival.leaving&&!this.mech&&this.rival.age>.23){
      const dir=this.rival.lane>this.lane?'right':'left';
      return makeCue('Ram '+dir+'!','Pin them against the wall','gold')
    }
    if(this.mech&&this.time-this.swapTime>1.15)return makeCue('Track clear','Tap Car for speed','cyan');
    if(!this.course.level){
      if(this.time<2.65&&!this.swiped)return makeCue('Swipe to steer','','white');
      if(!this.nextWave&&this.time>=2.65&&!this.holding&&this.charge>.45)return makeCue('Hold boost','','cyan')
    }
    return null
  }
  savePoint(){
    this.checkpoint={s:this.s,time:this.time,kills:this.kills,perfect:this.perfect,armor:this.armor,
      dodges:this.dodges,lasersCleared:this.lasersCleared,takedowns:this.takedowns,maxSpeed:this.maxSpeed,jumpCount:this.jumpCount,
      lines:this.lines,nextChoice:this.nextChoice,nextRoller:this.nextRoller};
  }
  startBoss(){
    this.savePoint();beginBoss(this)
  }
  retryBoss(state){
    Object.assign(this,state);
    this.retry=true;this.armor=Math.max(3,this.armor);
    this.speed=143;this.nextWave=this.course.waves.length;this.nextRival=this.course.rivals.length;
    this.nextStunt=this.course.stunts.length;this.nextPad=this.course.pads.length;this.nextLaser=this.course.lasers.length;
    if(state.finishRun){
      this.boss={phase:'dead'};this.checkpoint=state;this.charge=1;
      this.announce('Final sprint!','Hold boost',1.3,'cyan')
    }else this.startBoss()
  }
  step(dt){
    if(this.done)return;
    this.time+=dt;
    this.counter=Math.max(0,this.counter-dt);
    this.switchLock-=dt;this.stun-=dt;this.invincible-=dt;this.reload-=dt;
    this.shot=Math.max(0,this.shot-dt*9);
    this.morph=clamp(this.morph+(this.mech?1:-1)*dt*2.9);
    const previous=this.s;
    this.drive(dt);
    route(this,previous);
    if(this.done)return;
    if(this.boss?.phase==='dead'&&previous<this.course.bossEnd&&this.s>=this.course.bossEnd){
      this.savePoint();this.checkpoint.finishRun=true;
      this.announce('Final sprint!','Follow cyan',1.36,'gold');
      this.charge=1;this.dry=false
    }
    this.track();
    if(this.done)return;
    const wave=this.course.waves[this.nextWave];
    if(wave&&this.s>=wave.s)this.spawn(wave);
    if(!this.boss&&this.s>=this.course.bossStart)this.startBoss();
    lasers(this,dt);
    if(this.done)return;
    if(!this.boss)traffic(this,dt);
    if(this.hazards.length)obstacles(this,dt);
    if(this.done)return;
    if(this.volley)this.incoming(dt);
    if(this.done)return;
    if(this.boss)bossRace(this,dt);
    else if(this.drones.length)this.battle(dt);
    else if(this.canFire&&this.holding&&this.reload<=0)this.fire(null);
    if(!this.done&&this.s>=this.course.length){
      this.s=this.course.length;this.done='won';this.event('finish')
    }
  }
  drive(dt){
    this.padBoost-=dt;this.overdrive-=dt;this.bank-=dt;
    if(!this.holding||this.charge>=.12)this.dry=false;
    const manual=!this.rushed&&this.counter<=0&&this.holding&&!this.dry&&!this.mech&&this.charge>0&&this.stun<=0;
    const boosting=this.airborne?!this.crashed:!this.mech&&this.stun<=0&&(manual||this.padBoost>0);
    if(!this.airborne){
      if(manual&&this.padBoost<=0){
        this.charge=Math.max(0,this.charge-dt*(this.chasing ? .132 : .19));
        if(this.charge===0)this.dry=true
      }else if(!this.mech&&!this.holding)this.charge=Math.min(1,this.charge+dt*.024)
    }
    if(boosting&&!this.engaged)this.event('boost');
    this.engaged=boosting;
    this.boost=clamp(this.boost+(boosting?dt*5:-dt*3));
    if(!this.airborne){
      const slope=this.course.grade(this.s);
      const glide=this.mech&&this.time-this.swapTime<.78;
      const rocket=this.overdrive>0&&boosting;
      const target=this.stun>0?15:this.mech?(glide?Math.max(58,this.speed):58):
        this.counter>0?90:(rocket?288:boosting?216:143)+slope;
      const k=this.stun>0?3:this.mech?3.5:rocket?8:boosting?3.85:2.38;
      this.speed=target+decay(this.speed-target,k,dt);
    }
    this.s+=this.speed*dt;
    this.maxSpeed=Math.max(this.maxSpeed,this.speed);
    const pressure=this.rival?.grind&&!this.mech?this.rival.side*.96:0;
    const dx=this.lane*laneWidth+pressure-this.x;
    this.steer=clamp(dx*.41,-1,1);
    this.x+=dx-decay(dx,11,dt);
    const pad=this.course.pads[this.nextPad];
    if(pad&&this.s>=pad.s){
      this.nextPad++;
      if(!this.mech&&Math.abs(this.x-pad.lane*laneWidth)<1.9){
        this.padBoost=1.1;this.padsHit++;
        this.charge=Math.min(1,this.charge+.28);this.event('pad')
      }
    }
  }
  track(){
    const gate=this.upcoming;
    if(!gate)return;
    if(this.jumpRun&&!this.refueled){
      // The launch zone gives even an empty tank enough fuel for a continuous hold.
      this.refueled=true;this.charge=1;this.dry=false;this.event('jumpWarn')
    }
    if(this.mech&&this.carOnly&&!this.warned){
      this.warned=true;this.event('warn')
    }
    if(this.nextGate<=0&&!this.stunt){
      this.stunt=gate;this.crashed=false;this.warned=false;this.hint=null;
      if(gate.type==='jump'){
        this.crashed=!this.boostReady;
        this.missedShift=this.mech;
        if(this.mech)this.hurt('stunt');
        if(this.crashed){
          this.speed=Math.max(this.speed,100);
          this.event('warn')
        }else this.event('launch')
      }else if(this.mech)this.hurt('stunt');
      else this.event(gate.type==='rex'?'roar':'stunt');
      if(this.drones.length){
        // One fresh lane lock on the inversion, even if the player raced here at full boost.
        this.nextShot=this.time+(this.crashed?1.22:.13);
      }
    }
    if(!this.stunt||this.s<gate.end)return;
    if(this.airborne){
      if(this.crashed){if(!this.missedShift)this.hurt('jump')}
      else {
        this.jumpCount++;this.landedAt=this.time;
        this.event('land')
      }
    }
    if(!this.crashed){
      this.perfect++;
      this.charge=Math.min(1,this.charge+.18);
      this.clean++;
      if(this.clean>=2&&this.kills>this.lastRepairKills&&this.armor<this.course.armor){
        this.clean=0;this.armor++;this.repairs++;this.lastRepairKills=this.kills;
        this.announce('Armor +1','Drone down + two clean stunts',1.25,'cyan')
      }else this.announce(this.airborne?'Jump clear!':(gate.double?'Double loop':STUNT[gate.type])+' clear','',.95,'gold');
      if(!this.airborne)this.event('clear')
    }
    this.stunt=null;this.nextStunt++;this.refueled=false;
    if(this.drones.length){
      this.resuming=true;
      this.nextShot=Math.max(this.nextShot,this.time+.62)
    }
  }
  spawn(wave){
    this.nextWave++;this.wave=wave;this.waveTime=0;this.intercepted=false;this.salvos=0;this.resuming=false;
    const n=wave.units.length;
    const formation=n===3?[-1,0,1]:this.nextWave%2?[0,1]:[-1,0];
    this.weave=1.72;
    this.drones=[...wave.units].map((ch,i)=>{
      const heavy=ch==='2',hp=heavy?4:2,lane=formation[i];
      return {id:i,hp,max:hp,heavy,lane,x:lane*laneWidth,z:82+i*8,y:3,hit:0}
    });
    this.nextShot=this.time+(this.course.level===0 ? .83 : .65);
    this.event('warn');this.hint=null
  }
  fire(d){
    this.reload=.112;this.shot=1;this.event('shot',d);
    if(!d)return;
    d.hit=1;d.hp--;
    if(d.hp>0)this.event('hit',d);
    else{
      this.event('kill',d);this.kills++;this.bank=1.35;this.charge=Math.min(1,this.charge+.19);
      // Only the destroyed gunner's unlaunched shot can be cancelled.
      const v=this.volley;
      if(v&&!v.launched){
        v.shots=v.shots.filter(s=>s.id!==d.id);
        if(!v.shots.length)this.volley=null
      }
    }
  }
  lockOn(boss=null){
    if(this.rushed||this.laser||this.volley||this.hazards.length||(!boss&&!this.drones.length)||this.stun>0)return;
    // Lock the whole volley at once. From an edge always leave the center
    // open. From the center either edge is a single swipe away.
    const guns=boss?[boss]:this.drones.slice().sort((a,b)=>a.x-b.x);
    const first=guns[0],last=guns.at(-1);
    let shots;
    const paired=boss&&(this.course.level>0||boss.hp<=boss.max*.75);
    if(first===last&&!paired)shots=[{id:last.id,lane:this.lane}];
    else{
      const open=this.lane===0?(Math.random()<.5?-1:1):0;
      const targets=lanes.filter(lane=>lane!==open);
      // Keep the left and right projectiles from crossing.
      shots=[{id:first.id,lane:targets[0]},{id:last.id,lane:targets[1]}]
    }
    // Drones fire in two-beat bursts. Bosses keep up the pressure
    // throughout the core window. Each new volley gets its own full lock.
    const lv=this.course.level,duration=lockDuration[lv];
    const barrage=!!boss||shots.length===2||this.salvos%2===1;
    this.volley={shots,timer:duration,duration,flightTime:duration*.59,landed:false,launched:false,
      barrage,pattern:this.salvos%3};
    const cadence=boss?bossPeriod:this.salvos%2===0?burstPeriod:shotPeriod;
    this.salvos++;this.nextShot=this.time+cadence[lv];
    this.event('target')
  }
  incoming(dt){
    const v=this.volley;
    v.timer-=dt;
    if(!v.launched&&v.timer<=v.flightTime){
      v.launched=true;
      for(const shot of v.shots){
        const d=shot.id===-1?this.boss:this.drones.find(d=>d.id===shot.id);
        shot.origin={x:d.x,y:d.y,z:d.z}
      }
      this.event(v.barrage?'barrage':'enemyShot')
    }
    if(v.timer<=0&&!v.landed){
      const hit=this.inFireLane;
      if(this.rival&&!this.rival.leaving&&this.laneThreatened(Math.round(this.rival.x/laneWidth)))
        takedown(this,'Friendly fire!');
      v.landed=true;
      if(hit)this.hurt('shot');
      else {
        this.charge=Math.min(1,this.charge+.18);
        this.dodges+=v.shots.length;this.event('dodge')
      }
    }else if(v.timer<-(this.attacking ? .2 : .34))this.volley=null
  }
  battle(dt){
    const wave=this.wave,remaining=wave.retreat-this.s;
    this.waveTime+=dt;
    // Never ram during a stunt. Give the driver an uninterrupted shift window.
    const flight=this.speed*lockDuration[this.course.level];
    const clearToShoot=this.stunt||this.nextGate>Math.max(157,flight+28);
    if(this.time>=this.nextShot&&clearToShoot&&remaining>Math.max(155,flight+53))this.lockOn();
    // One drone at a time sidesteps into a vacant column. Its cannons
    // stay committed to the original lane once the volley is telegraphed.
    if(this.waveTime>=this.weave&&!this.stunt&&this.drones.length<3&&!this.targeted){
      const free=lanes.filter(l=>!this.drones.some(d=>d.lane===l));
      const d=this.drones.find(d=>!d.hit&&free.some(l=>Math.abs(l-d.lane)===1));
      if(d){
        d.to=free.find(l=>Math.abs(l-d.lane)===1);
        d.turnAt=this.waveTime+.37;
        this.weave=this.waveTime+1.85
      }
    }
    const dive=clamp(1-remaining/39);
    for(const d of this.drones){
      const approach=clamp((this.waveTime-.055*d.id)/1.05);
      if(d.to!==undefined&&this.waveTime>=d.turnAt){d.lane=d.to;delete d.to}
      const offset=d.lane*laneWidth;
      const lean=d.to!==undefined?(d.to-d.lane)*.38:0;
      d.z=(14.8+2.3*d.id+Math.sin(this.time*3+d.id)*.95+60*(1-approach)**3)*(1-dive*dive);
      const goal=offset+lean+.13*Math.sin(this.waveTime*3+d.id);
      d.x=goal+decay(d.x-goal,9,dt);
      d.y=(2.72+.38*Math.cos(this.time*3.4+d.id*2)+d.id*.32+5*(1-approach)**2)*(1-dive)+dive*(this.mech?2:1);
      d.hit=Math.max(0,d.hit-dt*7);
      d.charging=dive>0||this.targeted&&this.volley.shots.some(s=>s.id===d.id);
    }
    const target=this.aim;
    if(this.canFire&&this.holding&&this.reload<=0)this.fire(target);
    if(target&&target.hp<=0){
      this.drones.splice(this.drones.indexOf(target),1);
      if(!this.drones.length)this.announce('All clear',this.mech?'Tap Car for a speed burst':'',1.25,'cyan')
    }
    if(remaining<=0&&this.drones.length){
      this.drones=[];this.volley=null;this.hurt('ram')
    }
  }
}
