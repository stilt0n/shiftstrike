import {course,COURSES,formatTime,clamp} from './course.js';
import {Race,laneWidth} from './race.js';
import {Graphics} from './graphics.js';
import {makeStreaks} from './streaks.js';
import {GameAudio} from './audio.js';
const $=s=>document.querySelector(s);
const [title,canvas,hud,sheet,modal,content,loading,shift,weapon,segments,cue,count,rush]=
 ['title','view','hud','sheet','modal','content','loading','shift','weapon','segments','cue','count','rush'].map(k=>$('#'+k));
const drawStreaks=makeStreaks(rush);
const audio=new GameAudio();
const svg=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
const read=(id,otherwise)=>{try{return JSON.parse(localStorage.getItem('shiftstrike-'+id))??otherwise}catch{return otherwise}};
const save=(id,v)=>{try{localStorage.setItem('shiftstrike-'+id,JSON.stringify(v))}catch{}};
const records=read('records-v6',[0,0,0]);
let enabled=read('sound',true),chosen=read('course',0);
if(!Number.isInteger(chosen)||!COURSES[chosen])chosen=0;
let mode='home',graphics,race,courseData,clock=0,started=false,frame=0,previous=0,remaining=0,screen='',backTo='home',lastWarn='',best=false;
const keys=new Set();
const touches=new Map();
const fine=matchMedia('(hover: hover) and (pointer: fine)').matches&&navigator.maxTouchPoints===0&&window.innerWidth>740;
const actionNames={boost:'Hold to boost',fire:'Hold to fire',mech:'Transform into mech',car:'Transform into car',lock:'Transformation locked during stunt'};
const soundIcon=()=>enabled?'vol':'mute';
function setSound(){
  audio.setEnabled(enabled);
  document.querySelectorAll('.sound').forEach(el=>{
    el.innerHTML=svg(soundIcon());
    el.setAttribute('aria-label',enabled?'Mute sound':'Enable sound')
  })
}
setSound();
function wake(){audio.unlock()}
function musicOff(){audio.update(0,0,0,0,false)}
function button(id,text,icon='',cls='primary'){
  return '<button class="'+cls+'" data-act="'+id+'"><span>'+(icon?svg(icon):'')+text+'</span></button>'
}
function dialog(name,html,canClose=true){
  screen=name;title.inert=hud.inert=true;
  content.innerHTML=html;modal.hidden=false;$('.close').hidden=!canClose;sheet.scrollTop=0
}
function hideDialog(){screen='';modal.hidden=true;title.inert=hud.inert=false}
function guide(){
  backTo=mode;
  const lines=[
    ['fire','Dodge the shots',(fine?'Use ← and →':'Swipe')+' out of marked lanes. Watch for a second burst.'],
    ['mech','Line up your shots',(fine?'Press X':'Tap Mech')+', hold '+(fine?'Space':'Fire')+' and steer into a drone’s lane. Switch back fast for a burst.'],
    ['flag','Follow cyan','Cross the counter in five lanes. Red lanes end. Line up for the blue connectors.'],
    ['car','Switch for stunts',(fine?'Press X':'Tap Car')+' before stunts. Hold '+(fine?'Space':'Boost')+' through takeoff.'],
    ['trophy','Wreck rivals','Pin a car for 1 second, boost into its rear or shove it into a mine.'],
    ['beam','Time the lasers','Release '+(fine?'Space':'Boost')+' until red clears. Hold it to beat gold across all lanes.'],
    ['car','Counter a rush','Rivals target your mech. '+(fine?'Press X':'Tap Car')+' to deflect, then hit back.'],
    ['boost','Chase the boss','Boost between obstacles. Fall behind and the boss blows up the track.'],
    ['fire','Beat the boss','Aim for the exposed core. Then race across the last counter.']
  ];
  dialog('guide','<h2>How to play</h2><div class="guides">'+lines.map(([icon,name,text])=>'<div class="guide">'+svg(icon)+'<div><h3>'+name+'</h3><p>'+text+'</p></div></div>').join('')+'</div>'+button(mode==='paused'?'resume':'start',mode==='paused'?'Resume':'Start race','flag'))
}
function courses(){
  dialog('courses','<h2>Courses</h2>'+COURSES.map((c,i)=>{
    const best=records[i]?'Best '+formatTime(records[i]):'No time yet';
    return '<button class="course '+(i===chosen?'chosen':'')+'" data-act="course'+i+'"><div><b>'+c.rank+'</b><br>'+c.name+'<small>'+best+'</small></div>'+svg('flag')+'</button>'
  }).join('')+'<p>Choose a course to race for a personal best.</p>')
}
function inputsOff(){
  keys.clear();touches.clear();if(race)race.holding=false;
  weapon.classList.remove('pressed');shift.classList.remove('pressed');
}
function home(){
  hideDialog();mode='home';inputsOff();musicOff();
  canvas.hidden=hud.hidden=rush.hidden=loading.hidden=true;title.hidden=false;cancelAnimationFrame(frame);
}
function close(){
  if(screen==='guide'&&backTo==='paused'){pauseSheet();return}
  if(mode==='paused'){resume();return}
  if(mode==='results'){home();return}
  hideDialog()
}
function pauseSheet(){
  dialog('pause','<h2>Paused</h2><p>'+courseData.name+' &nbsp; / &nbsp; '+formatTime(race.time)+'</p><div class="buttons">'+button('resume','Resume')+button('retry','Restart','restart','secondary')+'</div>'+
  button('guide','How to play','gamepad','mini')+button('sound',enabled?'Mute sound':'Enable sound',soundIcon(),'mini')+button('home','Main menu','','mini'))
}
function pause(){
  if(!['racing','count'].includes(mode))return;
  mode='paused';cancelAnimationFrame(frame);inputsOff();musicOff();pauseSheet()
}
function resume(){
  hideDialog();mode='count';remaining=started?1.1:2.1;lastWarn='';previous=0;
  frame=requestAnimationFrame(tick)
}
function results(){
  inputsOff();musicOff();mode='results';
  const won=race.done==='won',again=chosen===COURSES.length-1;
  const atBoss=!!race.checkpoint;
  const heading=won?(again?'Final victory!':'Finish!'):race.lastHit==='bomb'?'Track destroyed!':race.lastHit==='escaped'?'Boss escaped!':'Wrecked!';
  const stats=[
    ['Drones down',race.kills+' / '+race.course.waves.map(w=>w.units.length).reduce((a,b)=>a+b,0)],
    ['Clean stunts',race.perfect+' / '+race.course.stunts.length],
    ['Rivals wrecked',race.takedowns],
    ['Shots dodged',race.dodges],
    ['Clean lines',race.lines+' / '+race.course.choices.length],
    ['Lasers cleared',race.lasersCleared],
    ['Top speed',Math.round(race.maxSpeed*3.6)+' km/h']
  ];
  const tip={edge:'Follow cyan across the seam. Some pieces share just one lane.',block:'Use all five lanes to dodge the red X marks.',laser:'Coast until the red beam clears. Boost to beat a gold laser.',rival:'Switch to Car on a rival rush to counter the hit.',bomb:'Shift to Car and hold boost during pursuit.',escaped:'Switch to Mech as soon as the core opens and hold fire.',mine:'Leave the striped lane before the mine hits.',jump:'Hold boost through takeoff.',stunt:'Return to car mode before stunts.',shot:'Get out of the red lanes before impact.',ram:'Line up with each drone and hold fire before they ram you.'};
  dialog('result','<div class="resultLabel">'+courseData.name+'</div><h2>'+heading+'</h2>'+
    (won?'<div class="resultTime">'+formatTime(race.time)+(best?' <span class="resultLabel">New best</span>':race.retry?' <span class="resultLabel">Checkpoint run</span>':'')+'</div>':
    '<p style="margin-bottom:15px">'+Math.floor(100*race.s/courseData.length)+'% complete. '+tip[race.lastHit]+'</p>')+
    stats.map(([k,v])=>'<div class="statline">'+k+'<b>'+v+'</b></div>').join('')+
    '<div class="buttons">'+(!won&&atBoss?button('bossRetry',race.checkpoint.finishRun?'Retry sprint':'Retry boss','restart')+button('retry','Full race','flag','secondary'):
      won&&!again?button('next','Next course','flag')+button('retry','Race again','restart','secondary'):button('retry','Race again','restart'))+'</div>'+button('home','Main menu','','mini'),false)
}
function gameEvent(name,d){
  if(name==='finish'){
    best=!race.retry&&(!records[chosen]||race.time<records[chosen]);
    if(best){records[chosen]=race.time;save('records-v6',records)}
  }
  if(name==='clear'||name==='line')audio.play('select');
  else if(name==='lock')audio.play('warn');
  else if(name!=='pad')audio.play(name);
  graphics.event(race,name,d)
}
async function start(index,checkpoint=null){
  cancelAnimationFrame(frame);inputsOff();hideDialog();musicOff();
  chosen=index;save('course',chosen);mode='loading';loading.hidden=false;
  title.hidden=true;canvas.hidden=false;
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  try{
    if(!graphics)graphics=new Graphics(canvas);
    graphics.resize();
    if(!courseData||courseData.level!==index)courseData=course(index);
    graphics.load(courseData);graphics.reset();
    race=new Race(courseData,gameEvent);
    if(checkpoint)race.retryBoss(checkpoint);
    segments.innerHTML='<i></i>'.repeat(courseData.armor);
    $('#targets').innerHTML='<div hidden><i></i></div>'.repeat(3);
    count.hidden=cue.hidden=true;
    started=false;lastWarn='';remaining=2.37;previous=clock=0;
    graphics.draw(race,0,1);drawHud();drawStreaks(0,0,0,0,false);
    hud.hidden=rush.hidden=false;loading.hidden=true;
    mode='count';frame=requestAnimationFrame(tick);
  }catch(error){
    console.error(error);
    home();
    dialog('error','<h2>Race unavailable</h2><p>Open the game in Safari with WebGL enabled, then try again.</p>'+button('retry','Try again','restart'))
  }
}
function label(btn,icon,label){
  if(btn.dataset.icon===icon)return;
  btn.dataset.icon=icon;
  btn.querySelector('use').setAttribute('href','#'+icon);
  btn.querySelector('strong').textContent=label;
  btn.setAttribute('aria-label',actionNames[icon])
}
const speed=$('#speed b'),timer=$('#raceclock'),progress=$('#progress i'),dot=$('#progress em'),energy=$('.energy i'),cueText=$('#cue strong'),cueDetail=$('#cue span'),targets=$('#targets').children;
const pulse=$('#pulse'),crossing=$('#crossing'),slots=$('#crossing div').children,
  crossingDot=$('#crossing b'),crossingTime=$('#crossing em'),sight=$('#sight');
const lockOn=$('#lockOn'),lanes=$('#lanes'),laneMarker=$('#lanes b'),fuse=$('#fuse i');
function warning(r){
  const g=r.laser,v=r.rival,choice=r.choice;
  crossing.hidden=!choice;
  if(choice){
    for(let i=-2;i<=2;i++)slots[i+2].className=choice.safe.includes(i)?'good':choice.from.includes(i)?'bad':'';
    crossingDot.style.left=(50+20*r.x/laneWidth)+'%';
    crossingTime.style.transform='scaleX('+clamp((choice.s-r.s)/choice.range)+')';
  }
  const timed=g?g.age<(g.fast?g.on:g.off):r.rushed&&r.mech;
  pulse.hidden=!timed;
  if(timed){
    const left=g?1-g.age/(g.fast?g.on:g.off):1-v.rushAge/v.rush;
    pulse.firstElementChild.style.transform='scaleX('+clamp(left)+')';
    pulse.classList.toggle('fast',!!g?.fast)
  }
  lockOn.hidden=!r.danger;
  if(!r.danger)return;
  const volley=r.volley,open=r.escapeLane,mine=r.hazards[0];
  lockOn.classList.toggle('mine',!!mine);
  for(let i=0;i<3;i++){
    lanes.children[i].classList.toggle('danger',r.laneThreatened(i-1));
    lanes.children[i].classList.toggle('escape',open===i-1)
  }
  laneMarker.style.left=(50+r.x/laneWidth*33.333)+'%';
  fuse.style.transform='scaleX('+clamp(mine?(mine.s-r.s)/mine.distance:volley.timer/volley.duration)+')';
  lockOn.classList.toggle('safe',!r.inFireLane);
  lockOn.classList.toggle('launched',mine?mine.s-r.s<80:volley.launched);
}
const bossHUD=$('#bossHUD'),bossName=$('#bossName'),bossStatus=$('#bossStatus'),bossHP=$('#bossHP i'),
  bossLead=$('#bossLead'),bossExit=$('#bossExit'),routeProgress=$('#progress'),grind=$('#grind'),combo=$('#combo');
function encounterHud(r){
  const b=r.boss,active=r.chasing||r.attacking;
  bossHUD.hidden=!active;routeProgress.hidden=active;
  hud.classList.toggle('boss',active);
  if(active){
    const alarm=b.lead>=b.limit*.68;
    bossName.textContent=courseData.bossName;
    bossStatus.textContent=r.attacking?'Core '+(b.window-b.age).toFixed(1)+'s':'Shielded';
    bossHUD.classList.toggle('open',r.attacking);
    bossHUD.classList.toggle('alarm',alarm);
    bossHP.style.transform='scaleX('+b.hp/b.max+')';
    bossLead.textContent='Gap '+Math.round(b.lead)+' / '+b.limit+' m';
    bossExit.textContent='Exit '+Math.max(0,Math.ceil(courseData.bossEnd-b.s))+' m';
  }
  grind.hidden=!(r.rival?.grind>0&&!r.danger&&!r.mech);
  if(!grind.hidden)grind.firstElementChild.style.transform='scaleX('+r.rival.grind+')';
  combo.hidden=!r.combo||r.combo.until<r.time;
  if(!combo.hidden&&combo.textContent!==r.combo.text)combo.textContent=r.combo.text
}
function drawHud(){
  const r=race;
  speed.textContent=Math.round(3.6*r.speed);
  speed.style.color=r.boost>.4?'#67ffff':'white';
  timer.textContent=formatTime(r.time);
  dot.style.left=progress.style.width=(100*r.s/courseData.length)+'%';
  for(let i=0;i<courseData.armor;i++)segments.children[i].classList.toggle('empty',i>=r.armor);
  segments.classList.toggle('low',r.armor<=2);
  warning(r);encounterHud(r);
  hud.classList.toggle('damage',r.invincible>.4||r.stun>.65);
  if(r.stunt)label(shift,'lock','Car');
  else if(r.mech)label(shift,'car','Car');
  else label(shift,'mech','Mech');
  shift.classList.toggle('locked',!!r.stunt);
  shift.classList.toggle('attention',!!(r.mech&&r.needsCar||r.needsMech&&!r.mech));
  label(weapon,r.mech?'fire':'boost',r.mech?'Fire':'Boost');
  weapon.classList.toggle('fire',r.mech);
  weapon.classList.toggle('pressed',r.holding);
  const coast=r.laser&&!r.laser.fast&&r.laser.age<r.laser.off;
  weapon.classList.toggle('lift',!!coast&&!r.mech);
  const accelerate=r.laser?r.laser.fast&&r.laser.age<r.laser.on:r.jumpRun||r.chasing;
  weapon.classList.toggle('attention',!r.holding&&(r.mech?r.needsMech:accelerate));
  energy.style.width=r.charge*100+'%';
  sight.hidden=!r.canFire||!(r.drones.length||r.attacking)||!Number.isFinite(r.sightX);
  if(!sight.hidden){
    sight.classList.toggle('locked',!!r.aim);
    sight.style.transform='translate3d('+Math.round(r.sightX)+'px,'+Math.round(r.sightY)+'px,0) translate(-50%,-50%)'
  }
  for(const el of targets)el.hidden=true;
  for(const d of r.drones){
    const el=targets[d.id];
    if(d.screenY<0||d.z<4||d.z>44)continue;
    el.hidden=false;el.className=(d.charging?'charged ':'')+(r.canFire&&r.aim===d?'aim':'');
    const width=Math.round(clamp(1.79*innerHeight/(d.z+9),18,57));
    el.style.setProperty('--bar',width+'px');
    el.style.transform='translate3d('+Math.round(d.screenX-width/2)+'px,'+Math.round(d.screenY-8)+'px,0)';
    el.firstElementChild.style.width=(d.hp/d.max*100)+'%'
  }
  const msg=r.cue();
  cue.hidden=!msg||mode!=='racing'||r.time<.56;
  if(!cue.hidden){
    const adjust=text=>!fine?text:text.replace('Swipe left','Steer left').replace('Swipe right','Steer right').replace('Swipe out of red','Steer out of red').replace('Swipe to steer','←  Steer  →').replace(/Tap (Car|Mech)/,'Press X').replace(/hold fire/i,'Hold space').replace('Release boost','Release space').replace('Hold boost','Hold space').replace('Keep boosting!','Keep holding!').replace('Hold boost at','Hold space at');
    const label=adjust(msg.text),detail=adjust(msg.detail);
    if(cueText.textContent!==label)cueText.textContent=label;
    if(cueDetail.textContent!==detail)cueDetail.textContent=detail;
    cue.className=msg.color+(r.danger?' alert':r.choice?' route':'');
  }
}
function countdown(n){
  const text=n>0?n:'Go!';
  if(text===lastWarn)return;
  count.hidden=false;
  count.classList.toggle('go',n<=0);
  $('#count div').textContent=courseData.name;
  $('#count strong').textContent=text;
  lastWarn=text;audio.play(n>0?'ready':'go')
}
function tick(now){
  const dt=Math.min(mode==='count' ? .42 : .14,Math.max(0,(now-(previous||now))*.001));previous=now;
  if(mode==='count'){
    remaining-=dt;
    countdown(Math.ceil(remaining/.79));
    if(remaining<=0){
      started=true;mode='racing';clock=0;remaining=0;
      if(document.hidden){pause();return}
    }
  }else if(mode==='racing'){
    clock+=dt;if(clock>.5)count.hidden=true;
    const steps=Math.ceil(dt*100);
    for(let i=0;i<steps;i++)race.step(dt/steps);
    if(race.done){mode='ending';musicOff();clock=0;cue.hidden=true}
  }else if(mode==='ending'){
    clock+=dt;
    if(race.hole){
      race.s=Math.min(race.hole+19,race.s+dt*19);
      race.speed*=Math.exp(-4*dt);race.boost*=Math.exp(-7*dt)
    }
    if(clock>(race.hole?1.65:.77)){results();return}
  }else return;
  // Adjust only the 3D buffer. Controls and HUD keep their full resolution.
  if(graphics.rescale>.54){
    graphics.slow=clamp(graphics.slow+(dt>.078?1:-1),0,5);
    graphics.lowFrames=clamp(graphics.lowFrames+(dt>.031?1:-.65),0,24);
    if(graphics.slow>=5||graphics.lowFrames>=24){
      graphics.rescale=Math.max(.54,graphics.rescale*(graphics.slow>=5 ? .69 : .82));
      graphics.resize();graphics.lowFrames=graphics.slow=0
    }
  }
  graphics.draw(race,dt,started?0:clamp(remaining/2.37));
  drawStreaks(dt,race.boost,race.speed,race.morph,race.airborne&&!race.crashed);
  drawHud();audio.update(dt,race.speed,race.morph,race.boost,mode==='racing'&&race.stun<=0);
  frame=requestAnimationFrame(tick)
}
document.addEventListener('click',e=>{
  const act=e.target.closest('[data-act]')?.dataset.act;
  if(!act)return;
  if(act==='sound'){
    enabled=!enabled;save('sound',enabled);setSound();if(enabled){wake();audio.play('select')}
    if(mode==='paused')pauseSheet();return
  }
  wake();audio.play('select');
  if(act.startsWith('course')&&act!=='courses'){start(+act.slice(-1));return}
  switch(act){
    case 'start':case 'retry':start(chosen);break;
    case 'bossRetry':start(chosen,race.checkpoint);break;
    case 'next':start((chosen+1)%COURSES.length);break;
    case 'home':home();break;
    case 'courses':courses();break;
    case 'guide':guide();break;
    case 'pause':pause();break;
    case 'resume':resume();break;
    case 'close':close()
  }
});
function hold(){
  if(!race)return;
  race.holding=keys.has('Space')||[...touches.values()].some(t=>t.weapon);
  weapon.classList.toggle('pressed',race.holding)
}
function canPlay(){return mode==='racing'||mode==='count'}
document.addEventListener('pointerdown',e=>{
  if(!canPlay()||e.button!==0||e.target.closest('[data-act]'))return;
  e.preventDefault();
  (e.target.closest('button')||canvas).setPointerCapture?.(e.pointerId);
  const isShift=shift.contains(e.target);
  touches.set(e.pointerId,{weapon:weapon.contains(e.target),x:e.clientX,y:e.clientY});
  if(isShift&&mode==='racing'){race.shift();shift.classList.add('pressed')}
  hold();
});
document.addEventListener('pointermove',e=>{
  const t=touches.get(e.pointerId);if(!t||!canPlay())return;
  const dx=e.clientX-t.x,dy=e.clientY-t.y;
  if(Math.abs(dx)>clamp(innerWidth*.083,28,56)&&Math.abs(dx)>Math.abs(dy)*.66){
    const dir=Math.sign(dx);
    // A long swipe from either edge should stop in the open center lane.
    const warning=race.choice||race.hazards[0]||race.volley;
    const reached=race.choice?race.choice.safe.includes(race.lane)&&!race.choice.safe.includes(race.lane+dir)
      :race.escapeLane===0&&race.lane===0;
    const overshoot=reached&&t.volley===warning&&t.dir===dir;
    if(!overshoot){
      race.move(dir);
      t.volley=warning;t.dir=dir;
      // A quick swipe may traverse several tabletop lanes within one
      // pointer event. Stop on the last usable column, even at low FPS.
      if(race.choice){
        const steps=Math.min(4,Math.floor(Math.abs(dx)/clamp(innerWidth*.083,28,56)));
        for(let i=1;i<steps;i++){
          if(race.choice.safe.includes(race.lane)&&!race.choice.safe.includes(race.lane+dir))break;
          race.move(dir)
        }
      }
    }
    t.x=e.clientX;t.y=e.clientY;
  }
});
function endTouch(e){if(touches.delete(e.pointerId)){shift.classList.remove('pressed');hold()}}
for(const ev of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(ev,endTouch);
document.addEventListener('contextmenu',e=>e.preventDefault());
document.addEventListener('keydown',e=>{
  if(e.repeat)return;
  const k=e.code;
  if(['Escape','KeyP'].includes(k)){
    if(canPlay())pause();
    else if(!modal.hidden){wake();close()}
    return
  }
  if(!canPlay()){
    if((k==='Enter'||k==='Space')&&!e.target.closest('button')){
      e.preventDefault();let b=modal.hidden?$('#titleActions .primary'):$('#content .primary');
      b?.click()
    }
    return
  }
  if(['ArrowLeft','ArrowRight','KeyA','KeyD','Space','KeyX','ShiftLeft','ShiftRight'].includes(k)){
    e.preventDefault();keys.add(k);
    if(k==='ArrowLeft'||k==='KeyA')race.move(-1);
    if(k==='ArrowRight'||k==='KeyD')race.move(1);
    if(k==='Space')hold();
    if((k==='KeyX'||k.startsWith('Shift'))&&mode==='racing'){race.shift();shift.classList.add('pressed')}
  }
});
document.addEventListener('keyup',e=>{keys.delete(e.code);shift.classList.remove('pressed');hold()});
window.addEventListener('resize',()=>{
  if(graphics&&race&&!canvas.hidden){
    graphics.resize();graphics.draw(race,0);drawStreaks(0,race.boost,race.speed,race.morph,race.airborne&&!race.crashed);drawHud()
  }
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
window.addEventListener('blur',pause);
window.addEventListener('pagehide',pause);
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();pause()});
canvas.addEventListener('webglcontextrestored',()=>{if(race&&graphics)graphics.draw(race,0)});
