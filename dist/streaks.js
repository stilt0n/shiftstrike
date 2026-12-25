// Screen-space slipstream. Reuse the same rays and batch the wedges by paint.
export function makeStreaks(canvas){
  const ctx=canvas.getContext('2d',{alpha:true});
  if(!ctx)return ()=>{};
  const motion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let w=0,h=0,dirty=true,painted=false,glow,unit;
  const resize=()=>{dirty=true};
  if(globalThis.ResizeObserver)new ResizeObserver(resize).observe(canvas);
  else globalThis.addEventListener?.('resize',resize);

  // Strata keep each side populated, even when several streaks exit together.
  // A second, narrower white ribbon runs along the bright cyan streaks.
  const rays=[];
  const count=40;
  for(let side=-1;side<=1;side+=2){
    for(let i=0;i<count;i++){
      const tier=i%4;
      rays.push({
        side,tier,row:i,phase:Math.random(),rate:.74+.49*Math.random(),
        y:(i+Math.random())/count,span:.75+.45*Math.random(),
        width:(tier===0?3.7:tier===1?1.85:1.08)*(.62+Math.random()*.68)
      });
    }
  }
  function fit(){
    const cw=canvas.clientWidth,ch=canvas.clientHeight;
    if(!cw||!ch)return false;
    // Keep the overlay well below native 3x resolution on high-density phones.
    const dpr=Math.min(globalThis.devicePixelRatio||1,1.5,Math.sqrt(820000/(cw*ch)));
    w=Math.round(cw*dpr);h=Math.round(ch*dpr);
    canvas.width=w;canvas.height=h;
    unit=Math.min(w,h)/500;
    glow=ctx.createLinearGradient(0,0,w,0);
    glow.addColorStop(0,'#12dfff');
    glow.addColorStop(.135,'#00dbff00');
    glow.addColorStop(.865,'#00dbff00');
    glow.addColorStop(1,'#12dfff');
    dirty=false;
    return true;
  }
  function wedge(r,k){
    const u=r.dx*k,v=r.dy*k;
    ctx.moveTo(r.x0,r.y0);
    ctx.lineTo(r.x1+u,r.y1+v);
    ctx.lineTo(r.x2,r.y2);
    ctx.lineTo(r.x1-u,r.y1-v);
    ctx.closePath();
  }
  return function draw(dt,boost,speed,morph,airborne){
    const power=Math.min(1,boost+(airborne ? .34 : 0))*(1-morph);
    const wind=Math.min(1,Math.max(0,(speed-75)/111))*(1-.38*morph);
    const strength=Math.max(power,wind*.65);
    if(strength<.015 || motion?.matches){
      if(painted)ctx.clearRect(0,0,w,h);
      painted=false;
      return;
    }
    if(dirty&&!fit())return;
    ctx.clearRect(0,0,w,h);
    painted=true;
    if(power>.01){
      ctx.globalAlpha=power*.32;
      ctx.fillStyle=glow;
      ctx.fillRect(0,0,w*.136,h);
      ctx.fillRect(.864*w,0,w*.136,h);
    }
    const cx=w*.5,cy=h*((w<h ? .411 : .365)+power*.018);
    const advance=Math.min(dt,.06)*(1.18+speed*.017+power*1.2);
    // Distant needles accelerate toward the viewer. Keep the middle clear, and
    // leave longer diagonals for the area beside the track, away from the car.
    for(const r of rays){
      r.phase+=advance*r.rate;
      if(r.phase>=1){
        r.phase%=1;
        r.y=(r.row+Math.random())/count;
      }
      const p=r.phase;
      const x=cx*r.side,y=h*(.056+.886*r.y)-cy;
      const start=.753-Math.max(0,speed-216)*.0014-power*(r.y>.648 ? .143 : .282)*r.span;
      const len=(.22+power*.285)*r.span;
      const t=start+(1.07-start)*(.35*p+.65*p*p);
      const head=t+len*Math.min(1,p*3.2);
      const base=head-.212*(head-t);
      const width=unit*r.width*(.53+power*.55)*Math.min(1,p*4)*(.92+p*.37)/Math.sqrt(x*x+y*y);
      r.x0=cx+x*t;r.y0=cy+y*t;
      r.x1=cx+x*base;r.y1=cy+y*base;
      r.x2=cx+x*head;r.y2=cy+y*head;
      r.dx=-y*width;r.dy=x*width;
    }
    ctx.fillStyle='#30efff';
    ctx.globalAlpha=power*.62;
    if(power>.01){
      ctx.beginPath();
      for(const r of rays)if(r.tier===0)wedge(r,1.46);
      ctx.fill();
    }
    ctx.fillStyle='#f9ffff';
    ctx.globalAlpha=.93*strength;
    ctx.beginPath();
    for(const r of rays)if(r.tier<2)wedge(r,r.tier===0 ? .64 : 1);
    ctx.fill();
    ctx.globalAlpha=.51*strength;
    ctx.beginPath();
    for(const r of rays)if(r.tier>=2)wedge(r,1);
    ctx.fill();
  };
}
