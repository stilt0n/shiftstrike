import assert from 'node:assert/strict'
import test from 'node:test'
import {course,COURSES} from '../dist/course.js'
import {Race,laneWidth} from '../dist/race.js'

import {nearest} from '../dist/route.js'
const courses=COURSES.map((_,i)=>course(i));
function run(route,action,fps=60){
  const race=new Race(route);
  const subs=Math.ceil(100/fps);
  for(let i=0;i<200*fps&&!race.done;i++){
    action(race);
    for(let j=0;j<subs;j++)race.step(1/(fps*subs));
    assert.ok(Math.abs(race.x)<=2*laneWidth);
    assert.ok(race.charge>=0&&race.charge<=1);
    assert.ok(race.armor>=0&&race.armor<=route.armor);
    assert.ok(race.speed>=0&&race.speed<=300);
    if(race.stunt)assert.equal(race.mech,false);
    assert.ok(!race.cue()?.detail.includes('in -'));
  }
  return race
}
// Give the simulated player time to react independently to attacks and shifts.
function driver({dodge=true,combat=true,delay=.72,dodgeDelay=.52}={}){
  let react=null,fire=null,choice=null,turn=null;
  return r=>{
    const v=r.volley;
    if(dodge&&r.laneThreatened(r.lane)&&(r.hazards.length?r.hazards[0].age:v.duration-v.timer)>=dodgeDelay){
      const dir=[-1,1].find(d=>Math.abs(r.lane+d)<=1&&!r.laneThreatened(r.lane+d));
      assert.ok(dir,'A single lane change should avoid the attack');
      r.move(dir)
    }
    if(r.choice){
      if(choice!==r.choice){choice=r.choice;turn=r.time+delay}
      if(r.time>=turn&&!choice.safe.includes(r.lane)){
        r.move(Math.sign(nearest(choice.safe,r.lane)-r.lane));turn=r.time+.17
      }
    }
    const aim=combat&&r.needsMech;
    if(aim&&r.mech&&!r.aim&&!r.danger){
      fire??=r.time+delay*.62;
      if(r.time>=fire){
        const target=r.attacking?r.boss:r.drones.reduce((a,b)=>Math.abs(a.x-r.x)<Math.abs(b.x-r.x)?a:b);
        r.move(Math.sign(target.x-r.x));fire=r.time+.17
      }
    }else fire=null;
    if(aim!==r.mech&&!r.stunt){
      react??=r.time+delay;
      if(r.time>=react)r.shift()
    }else react=null;
    if(r.laser){
      if(r.laser.age>=dodgeDelay)r.holding=r.laser.fast||r.laser.age>=r.laser.off;
      return
    }
    r.holding=r.mech?r.time-r.swapTime>delay*.42:r.jumpRun||!!r.boss||r.time-r.swapTime>1;
  }
}
function approach(route,t,distance){
  const r=new Race(route);
  r.nextLaser=route.lasers.length;
  r.nextStunt=route.stunts.indexOf(t);
  r.nextWave=route.waves.length;r.nextPad=route.pads.length;r.nextRival=route.rivals.length;
  r.s=t.start-distance;r.speed=70;
  return r
}
for(const route of courses){
  test(route.name+' can be cleared without damage at 30, 60 and 120 FPS',()=>{
    for(const fps of [30,60,120]){
      const r=run(route,driver(),fps);
      assert.equal(r.done,'won');
      assert.equal(r.boss.phase,'dead');
      assert.equal(r.lines,route.choices.length);
      assert.ok(r.boss.cycle>=2);
      assert.ok(r.lasersCleared>=route.lasers.length+r.boss.cycle+1);
      assert.ok(r.takedowns>0);
      assert.equal(r.kills,route.waves.reduce((n,w)=>n+w.units.length,0));
      assert.equal(r.armor,route.armor);
      assert.equal(r.damageCount,0);
      assert.equal(r.perfect,route.stunts.length);
      assert.equal(r.jumpCount,route.jumps.length);
      assert.ok(r.dodges>=route.waves.length);
      assert.ok(r.padsHit>0&&r.maxSpeed>170);
    }
  });
  test(route.name+' requires combat and dodging, even if all jumps are cleared',()=>{
    assert.equal(run(route,()=>{}).done,'lost');
    const unarmed=run(route,driver({combat:false}));
    assert.equal(unarmed.done,'lost');
    assert.ok(unarmed.dodges>0&&unarmed.kills===0);
    const stationary=run(route,driver({dodge:false}));
    assert.equal(stationary.done,'lost');
    assert.ok(stationary.kills>0&&stationary.dodges===0);
  });
  test(route.name+' has continuous camera frames at every stunt',()=>{
    for(let i=0;i<route.length;i++){
      const a=route.frame(i),b=route.frame(i+1);
      assert.ok(a.q.angleTo(b.q)<.09)
      assert.ok(a.p.distanceTo(b.p)<1.45)
    }
  })
  test(route.name+' charges one crash per missed shift and locks out shifts during stunts',()=>{
    for(const t of route.stunts){
      const r=approach(route,t,.01);
      r.speed=32;r.mech=true;r.morph=1;
      assert.equal(r.cue().text,'Shift to car!');
      r.step(.01);
      assert.equal(r.armor,route.armor-2);
      assert.ok(r.stunt===t);
      for(let j=0;j<115;j++)r.step(.01);
      r.shift();
      assert.equal(r.mech,false);
      for(let j=0;j<1000&&r.stunt;j++)r.step(.01);
      assert.ok(!r.stunt);
      assert.equal(r.armor,route.armor-2);
      assert.equal(r.damageCount,1)
    }
  })
  test(route.name+' keeps surviving drones through inversions and resumes combat',()=>{
    for(const wave of route.waves.filter(w=>w.chase)){
      const r=approach(route,wave.gate,.1);
      r.speed=216;r.holding=true;r.spawn(wave);
      const d=r.drones[0],hp=d.hp;r.step(.01);
      assert.ok(r.stunt);let attacked=false;
      while(r.stunt){
        assert.ok(!r.canFire);
        if(r.targeted){
          attacked=true;
          if(r.laneThreatened(r.lane))r.move(r.escapeLane-r.lane)
        }
        r.step(.01)
      }
      assert.ok(attacked&&r.drones.includes(d));
      assert.equal(d.hp,hp);
      r.lane=d.lane;r.x=d.lane*laneWidth;
      r.shift();advance(r,.31);
      assert.ok(r.canFire&&d.hp<hp)
    }
  });
  test(route.name+' refills launch zones, requires sustained boost and recovers after a miss',()=>{
    for(const t of route.jumps)for(const input of ['hold','coast','release','too late']){
      const r=approach(route,t,250);
      r.charge=0;r.dry=true;
      for(let j=0;j<10;j++)r.step(.01);
      assert.equal(r.charge,1);
      assert.equal(r.cue().text,'Hold boost!');
      for(let i=0;i<800&&!r.airborne;i++){
        r.holding=input==='hold'||(input==='release'&&r.nextGate>2)||(input==='too late'&&r.nextGate<3);
        r.step(.01)
      }
      assert.ok(r.airborne);
      r.holding=false;
      for(let i=0;i<600&&r.s<t.end+30;i++)r.step(.01);
      assert.ok(r.s>=t.end+30&&!r.airborne);
      assert.equal(r.jumpCount,input==='hold'?1:0);
      assert.equal(r.armor,route.armor-(input==='hold'?0:2));
      assert.equal(r.lastHit,input==='hold'?'':'jump')
    }
  })
}
test('Boost makes the car faster than either cruising or skating',()=>{
  function simulate(mech,holding){
    const r=new Race(courses[0]);r.lane=1;
    if(mech)r.shift();
    r.holding=holding;
    for(let i=0;i<140;i++)r.step(.01);
    return r.speed
  }
  assert.ok(simulate(false,true)>simulate(false,false));
  assert.ok(simulate(false,false)>simulate(true,false)*1.8);
})

function attack(c,lane,n,mech=false){
  const r=new Race(c);
  r.mech=mech;r.morph=Number(mech);r.x=lane*laneWidth;r.lane=lane;
  r.spawn(c.waves.find(w=>w.units.length>=n));r.drones.length=n;
  r.lockOn();
  return r
}
test('One or two gunners lock distinct lanes simultaneously and leave a reachable exit',()=>{
  for(const c of courses)for(const lane of [-1,0,1])for(const n of [1,2,3]){
    for(const mech of [true,false])for(const dodge of [true,false]){
      const r=attack(c,lane,n,mech);
      const v=r.volley,count=Math.min(2,n),targets=v.shots.map(s=>s.lane);
      assert.equal(v.duration,[1,.85,.7][c.level]);
      assert.equal(v.shots.length,count);
      assert.equal(new Set(v.shots.map(s=>s.id)).size,count);
      assert.equal(new Set(targets).size,count);
      assert.ok(targets.includes(lane));
      const exit=[-1,0,1].find(x=>!targets.includes(x)&&Math.abs(x-lane)===1);
      assert.notEqual(exit,undefined);
      if(count===2){
        assert.equal(r.escapeLane,exit);
        assert.equal(r.cue().text,exit<lane?'Dodge left!':'Dodge right!')
      }
      // No extra enemy can join or retarget partway through the warning.
      r.incoming(v.duration-v.flightTime-.01);
      assert.equal(v.launched,false);
      r.lockOn();assert.ok(v===r.volley);
      r.incoming(.02);
      assert.equal(v.launched,true);
      assert.ok(v.shots.every(s=>s.origin));
      r.incoming(v.timer-.13);
      if(dodge)r.move(exit-lane);
      for(let i=0;i<12;i++){r.drive(.01);r.incoming(.01)}
      assert.deepEqual(v.shots.map(s=>s.lane),targets);
      assert.equal(r.armor,c.armor);
      assert.ok(r.targeted);
      r.incoming(.02);
      assert.equal(r.targeted,false);
      assert.equal(r.armor,c.armor-(dodge?0:1));
      assert.equal(r.dodges,dodge?count:0);
      r.incoming(.4);
      assert.ok(!r.volley)
    }
  }
});
test('The second red lane independently inflicts damage',()=>{
  const r=attack(courses[2],0,2);
  const other=r.volley.shots.find(s=>s.lane!==0).lane;
  r.move(other);
  for(let i=0;i<72;i++){r.drive(.01);r.incoming(.01)}
  assert.equal(r.lastHit,'shot');
  assert.equal(r.damageCount,1);
  assert.equal(r.dodges,0)
});
test('Destroying a gunner only cancels its own unlaunched shot',()=>{
  for(const launched of [true,false])for(const n of [1,2]){
    const r=attack(courses[0],0,n);
    const v=r.volley;
    if(launched)r.incoming(v.duration-v.flightTime+.01);
    const gunner=r.drones.pop();gunner.hp=1;r.fire(gunner);
    assert.equal(r.targeted,launched||n===2);
    if(!r.targeted)continue;
    assert.equal(v.shots.length,launched?n:n-1);
    assert.equal(v.shots.some(s=>s.id===gunner.id),launched);
    r.incoming(v.timer+.01);
    assert.ok(v.landed);
    if(launched)assert.equal(r.lastHit,'shot')
  }
});
test('Two drones can fire in a loop or roll, but never during a crash stun',()=>{
  for(const route of courses)for(const wave of route.waves.filter(w=>w.chase)){
    const r=approach(route,wave.gate,.01);
    r.spawn(wave);r.speed=178;r.holding=true;r.step(.01);
    assert.ok(r.stunt);
    for(let i=0;i<15;i++)r.step(.01);
    assert.equal(r.volley.shots.length,2);
    const exit=r.escapeLane;
    for(let i=0;i<53;i++)r.step(.01);
    r.move(exit);
    for(let i=0;i<55;i++)r.step(.01);
    assert.equal(r.dodges,2);
    assert.equal(r.damageCount,0);
    r.hurt('stunt');r.lockOn();
    assert.ok(!r.volley)
  }
})

function advance(r,seconds){
  for(let i=0;i<Math.round(seconds*100)&&!r.done;i++)r.step(.01)
}
function meetRival(){
  const r=new Race(courses[0]);
  r.s=r.course.rivals[0].s;r.speed=118;r.nextPad=1;
  advance(r,.5);return r
}
test('Rivals pull up and shove. Steering back into one pins it for just under a second',()=>{
  const r=meetRival();
  assert.equal(r.rival.lane,1);
  advance(r,.61);
  assert.equal(r.lane,-1);
  assert.equal(r.rival.lane,0);
  r.move(1);
  assert.equal(r.lane,0);assert.equal(r.rival.lane,1);
  advance(r,.86);
  assert.ok(r.rival.grind>.85&&r.rival.x>4);
  assert.equal(r.takedowns,0);
  advance(r,.1);
  assert.equal(r.takedowns,1);assert.ok(!r.rival);
  assert.match(r.combo.text,/Wall crush/)
});
test('Steering off the rail releases the pin',()=>{
  const r=meetRival();r.move(1);advance(r,.46);
  assert.ok(r.rival.grind>0);
  r.move(-1);advance(r,.33);
  assert.equal(r.rival.grind,0);assert.equal(r.takedowns,0)
});
test('A rival occupying the escape lane can be shoved into a mine or incoming shot',()=>{
  for(const mine of [true,false]){
    const r=meetRival();r.roadMine=null;
    if(mine)r.hazards.push({s:r.s+93,lane:0,age:0,boss:false,distance:93});
    else{
      r.spawn(r.course.waves[0]);r.drones.length=1;r.lockOn()
    }
    advance(r,.26);
    assert.ok(r.inFireLane);
    r.move(1);
    assert.equal(r.lane,1);assert.equal(r.rival.lane,0);
    advance(r,.85);
    assert.equal(r.damageCount,0);assert.equal(r.takedowns,1);
    assert.match(r.combo.text,mine?/Mine takedown/:/Friendly fire/)
  }
});
test('Drone volleys recur sooner without shortening the reaction window',()=>{
  for(const c of courses){
    const r=attack(c,0,2);
    assert.equal(r.nextShot-r.time,[1.48,1.25,1.06][c.level]);
    assert.ok(r.volley.barrage);
    r.incoming(1);r.incoming(.45);
    r.lockOn();
    assert.equal(r.nextShot-r.time,[2.62,2.35,2.13][c.level]);
    assert.equal(r.volley.duration,[1,.85,.7][c.level])
  }
});
test('Cruise and boost both increase over 20 percent from the previous build',()=>{
  for(const boost of [false,true]){
    const r=new Race(courses[0]);
    r.s=r.course.bossStart+25;r.nextPad=r.course.pads.length;
    r.holding=boost;
    for(let i=0;i<280;i++)r.drive(.01);
    const ratio=r.speed/(boost?178:118);
    assert.ok(ratio>=1.2&&ratio<=1.3)
  }
});
function checkpoint(c){
  const r=new Race(c);
  r.retryBoss({s:c.bossStart,armor:c.armor,time:67});
  return r
}
for(const c of courses){
  test(c.name+' makes dropping behind fatal even with full armor, then resets the track on retry',()=>{
    const r=checkpoint(c);
    r.shift();r.holding=true;advance(r,3);
    assert.equal(r.lastHit,'bomb');assert.equal(r.done,'lost');assert.equal(r.armor,0);
    assert.ok(r.hole>r.s&&r.boss.lead>=r.boss.limit);
    assert.equal(r.boss.hp,r.boss.max);
    const retry=new Race(c);
    retry.retryBoss(r.checkpoint);
    assert.equal(retry.hole,null);assert.equal(retry.armor,c.armor);
    assert.equal(retry.retry,true);assert.equal(retry.boss.phase,'chase');
    assert.ok(!retry.mech&&!retry.rival)
  });
  test(c.name+' loses when a surviving boss reaches the exit even if the car keeps up',()=>{
    const r=checkpoint(c);let mines=0;
    r.holding=true;
    for(let i=0;!r.done&&i<4800;i++){
      r.holding=!r.laser||r.laser.fast||r.laser.age<.56;
      assert.ok(!r.rival);
      if(r.laneThreatened(r.lane)){
        const dir=[-1,1].find(d=>Math.abs(r.lane+d)<=1&&!r.laneThreatened(r.lane+d));
        assert.ok(dir);r.move(dir);
        if(r.hazards.length)mines++
      }
      r.step(.01)
    }
    assert.ok(mines>=3&&r.boss.s>=c.bossEnd);
    assert.equal(r.done,'lost');assert.equal(r.lastHit,'escaped');
    assert.equal(r.hole,null);assert.equal(r.armor,c.armor)
  });
  test(c.name+' shields block fire, mines hurt, and the exposed core takes damage',()=>{
    const r=checkpoint(c);
    r.holding=true;r.shift();advance(r,.47);
    assert.ok(r.chasing&&r.canFire);
    assert.equal(r.boss.hp,r.boss.max);
    r.shift();advance(r,2.1);
    assert.equal(r.lastHit,'mine');
    assert.equal(r.armor,c.armor-1);
    for(let i=0;i<720&&r.chasing;i++){
      r.holding=!r.laser||r.laser.fast||r.laser.age<.56;
      if(r.laneThreatened(r.lane))r.move([-1,1].find(d=>Math.abs(r.lane+d)<=1&&!r.laneThreatened(r.lane+d)));
      r.step(.01)
    }
    assert.ok(r.attacking);assert.equal(r.hazards.length,0);
    r.shift();r.holding=true;advance(r,.61);
    assert.ok(r.boss.hp<r.boss.max&&r.boss.hp>0)
  })
}

function approachBeam(c,s,speed,lane){
  const r=new Race(c);
  r.s=s-368;r.speed=speed;r.lane=lane;r.x=lane*laneWidth;
  r.nextLaser=c.lasers.indexOf(s);
  for(const [field,marks] of [['nextStunt',c.stunts],['nextWave',c.waves],['nextRival',c.rivals],['nextPad',c.pads]])
    r[field]=marks.filter(m=>(m.start??m.s)<r.s).length;
  r.charge=0;r.dry=true;
  r.step(.01);
  assert.equal(r.laser.s,s);assert.ok(r.charge>.5&&!r.dry);
  return r
}
test('Full-width pulses hit all three lanes and can be beaten by changing speed after the warning',()=>{
  for(const c of courses)for(const s of c.lasers)for(const lane of [-1,0,1])for(const fast of [true,false]){
    for(const react of [true,false]){
      const r=approachBeam(c,s,fast?143:216,lane);
      const g=r.laser;
      assert.equal(g.fast,fast);
      r.holding=!fast;advance(r,.7);
      assert.equal(g.active,!fast);
      assert.equal(r.cue().text,fast?'Hold boost!':'Release boost!');
      if(react)r.holding=fast;
      while(r.laser&&r.time<4){
        assert.ok(!r.danger&&!r.rival&&!r.stunt&&!r.drones.length);
        r.step(.01)
      }
      assert.ok(!r.laser&&r.s>=s);
      assert.equal(r.lasersCleared,react?1:0);
      assert.equal(r.lastHit,react?'':'laser');
      assert.equal(r.armor,c.armor-(react?0:1));
      assert.equal(g.active,!react)
    }
  }
});
test('A last-frame button tap cannot undo arrival during a live beam',()=>{
  const c=courses[1],s=c.lasers[0];
  for(const fast of [false,true]){
    const r=approachBeam(c,s,fast?143:216,0);
    r.holding=!fast;
    while(s-r.s>3)r.step(.01);
    r.holding=fast;r.move(1);advance(r,.05);
    assert.equal(r.lastHit,'laser');assert.equal(r.damageCount,1)
  }
});
test('Beam contact uses the crossing instant even if the pulse switches in the same step',()=>{
  for(const delta of [.002,-.002]){
    const c=courses[0],s=c.lasers[0],r=approachBeam(c,s,216,0);
    r.s=s-.7;r.laser.age=r.laser.off-.0033+delta;
    r.step(.01);
    assert.ok(!r.laser);
    assert.equal(r.lastHit,delta>0?'':'laser')
  }
});
test('Mid-fight rivals punish a mech and a timed shift counters without losing the drone wave',()=>{
  for(const c of courses)for(const counter of [true,false]){
    const r=new Race(c),act=driver();
    for(let i=0;i<11000&&!r.rushed;i++){act(r);r.step(.01)}
    assert.ok(r.rushed&&r.mech&&r.drones.length);
    assert.equal(r.cue().text,'Rival rush!');
    const targets=r.drones.slice(),armor=r.armor,kills=r.takedowns;
    r.holding=false;
    advance(r,.69);assert.ok(!r.danger&&r.needsCar);
    if(counter)r.shift();
    advance(r,counter?.24:.7);
    assert.equal(r.rushed,false);
    assert.equal(r.armor,armor-(counter?0:1));
    assert.equal(r.takedowns,kills);
    if(counter){
      assert.ok(r.rival.damaged&&r.rival.rear&&r.needsMech);
      assert.ok(targets.some(d=>r.drones.includes(d)));
      r.lane=r.rival.lane;r.holding=true;
      advance(r,1.08);
      assert.ok(r.takedowns>kills)
    }else assert.equal(r.lastHit,'rival')
  }
});
test('Boss pursuits interleave speed gates and mines. The exposed core fires sustained dodgeable barrages',()=>{
  for(const c of courses){
    const r=checkpoint(c),act=driver(),seen=new Set(),patterns=new Set(),pulses=new Set();
    let pairs=0;
    for(let i=0;i<8000&&!r.done;i++){
      act(r);r.step(.01);
      if(r.laser){
        pulses.add(r.laser.fast);
        assert.ok(r.chasing&&!r.danger&&!r.hazards.length)
      }
      const v=r.volley;
      if(!v||seen.has(v))continue;
      seen.add(v);patterns.add(v.pattern);
      assert.ok(r.attacking&&v.barrage&&!r.laser);
      assert.ok(v.duration>=.7&&v.duration<=1);
      if(v.shots.length===2){
        pairs++;
        assert.ok(v.shots.every(s=>s.id===-1));
        assert.equal(Math.abs(r.escapeLane-r.lane),1)
      }
    }
    assert.equal(r.done,'won');assert.equal(r.damageCount,0);
    assert.ok(pairs>=1&&seen.size>=3);
    assert.equal(patterns.size,3);
    assert.equal(pulses.size,2)
  }
});

test('Burst transforms retain entry velocity, then slow down for extended combat',()=>{
  for(const c of courses){
    const r=new Race(c);
    r.speed=216;r.shift();r.holding=true;
    for(let i=0;i<76;i++)r.drive(.01),r.time+=.01;
    assert.ok(Math.abs(r.speed-216)<1);
    for(let i=0;i<120;i++)r.drive(.01),r.time+=.01;
    assert.ok(r.speed>=58&&r.speed<65)
  }
});
test('Cannons miss an empty lane, hit the aligned drone, then bank a burst for Car mode',()=>{
  for(const c of courses){
    const r=attack(c,-1,2,true);r.volley=null;
    r.holding=true;r.nextShot=30;
    const target=r.drones[1],other=r.drones[0];
    assert.ok(r.drones.every(d=>d.hp===2||d.hp===4));
    for(let i=0;i<32;i++){r.reload-=.01;r.battle(.01)}
    assert.ok(!r.aim);assert.equal(target.hp,target.max);assert.equal(other.hp,other.max);
    r.lane=target.lane;r.x=target.x;
    assert.equal(r.aim,target);
    for(let i=0;i<60;i++){r.reload-=.01;r.battle(.01)}
    assert.equal(r.drones.length,1);assert.equal(r.kills,1);assert.equal(other.hp,other.max);
    r.shift();assert.ok(r.overdrive>0);assert.ok(r.padBoost>0);
  }
});
function atChoice(c,g,lane){
  const r=new Race(c);
  r.nextWave=c.waves.length;r.nextPad=c.pads.length;r.nextStunt=c.stunts.length;
  r.nextLaser=c.lasers.length;r.nextRival=c.rivals.length;r.nextRoller=c.rollers.length;
  if(g.s>c.bossEnd)r.boss={phase:'dead'};
  r.lane=lane;r.x=lane*laneWidth;
  r.s=g.s-g.range;r.speed=216;r.holding=true;r.charge=1;
  r.nextChoice=c.choices.indexOf(g);r.step(.01);
  return r
}
for(const c of courses){
  test(c.name+' lets every approach lane reach the upcoming exit, even at boost speed',()=>{
    const kinds=new Set();
    for(const g of c.choices){
      kinds.add(g.kind);
      assert.ok(g.range>=290&&g.safe.length>0);
      for(const lane of g.from){
        const r=atChoice(c,g,lane);
        assert.equal(r.choice,g);
        assert.ok(!r.laser&&!r.danger&&!r.stunt&&!r.rival);
        advance(r,.73);
        const target=nearest(g.safe,lane);
        assert.ok(Math.abs(target-lane)<=2);
        for(let j=0;j<2&&r.lane!==target;j++){r.move(Math.sign(target-r.lane));advance(r,.18)}
        while(r.s<g.s+2&&!r.done)r.step(.01);
        assert.equal(r.lines,1);assert.equal(r.damageCount,0);
        assert.equal(r.lane,target);
        if(g.kind==='connector'){
          r.move(1);r.move(-1);assert.equal(r.lane,target);
          assert.equal(r.road.width,1)
        }
      }
    }
    assert.equal(kinds.size,4);
    assert.ok(c.sections.some(g=>g.type==='table'&&g.start>c.bossEnd));
    assert.ok(c.sections.some(g=>g.type==='track'&&g.center===-1));
    assert.ok(c.sections.some(g=>g.type==='track'&&g.center===1))
  });
  test(c.name+' punishes dead ends and blocked lanes, then recovers on a real piece of track',()=>{
    for(const g of c.choices){
      const lane=g.from.find(l=>!g.safe.includes(l));
      const r=atChoice(c,g,lane);
      while(r.s<g.s&&!r.done)r.step(.01);
      const edge=g.kind!=='block';
      assert.equal(r.lastHit,edge?'edge':'block');
      assert.equal(r.armor,c.armor-(edge?2:1));
      assert.equal(r.lines,0);
      if(edge){
        assert.ok(g.safe.includes(r.lane));
        advance(r,1.18);
        assert.ok(r.stun<=0&&r.speed>0)
      }
    }
  });
  test(c.name+' has a separate finish checkpoint and a 1000 km/h roller launch',()=>{
    const r=new Race(c);
    advance(r,2.2);
    assert.ok(r.maxSpeed*3.6>1000);
    r.boss={phase:'dead'};r.s=c.bossEnd-.1;r.speed=216;
    r.nextRival=c.rivals.length;r.nextWave=c.waves.length;r.nextStunt=c.stunts.length;
    r.step(.01);assert.ok(r.checkpoint.finishRun);
    const retry=new Race(c);retry.retryBoss(r.checkpoint);
    assert.equal(retry.boss.phase,'dead');assert.ok(!retry.chasing&&!retry.attacking);
    const act=driver();
    for(let i=0;i<5000&&!retry.done;i++){act(retry);retry.step(.01)}
    assert.equal(retry.done,'won');assert.equal(retry.damageCount,0)
  })
}
