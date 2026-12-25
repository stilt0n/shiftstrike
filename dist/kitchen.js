// Everything, including the printed graphics on the packages, is baked into
// the existing road chunks. The tabletop adds no textures or draw calls.
import {Vector3,Color} from './three.module.js';
import {laneWidth} from './course.js';

const tau=2*Math.PI;
const ivory=0xfff9e8,ink=0x172248,blue=0x184cc0,cyan=0x14cdff,red=0xf72341;
const chrome=0xb1cee5,glint=0xfaffff,gold=0xffcf16;
const tone=(hex,k)=>new Color(hex).multiplyScalar(k);

// Local +Z faces the player, +Y is up from the counter.
function pose(c,s,x,yaw=0){
  const {p,q}=c.frame(s);
  const co=Math.cos(yaw),si=Math.sin(yaw);
  return (a,y,z=0)=>new Vector3(x+a*co+z*si,y,z*co-a*si).applyQuaternion(q).add(p)
}
function offset(p,x,y,z){
  return (a,h,b=0)=>p(a+x,h+y,b+z)
}
function box(b,p,x,y,z,w,h,d,col){
  const a=x-w/2,e=x+w/2,l=z-d/2,r=z+d/2,u=y+h;
  const A=p(a,y,r),B=p(e,y,r),C=p(e,y,l),D=p(a,y,l);
  const E=p(a,u,r),F=p(e,u,r),G=p(e,u,l),H=p(a,u,l);
  b.quad(A,B,F,E,tone(col,.75),tone(col,.88),col,tone(col,1.1));
  b.quad(C,D,H,G,tone(col,.6));b.quad(E,F,G,H,tone(col,1.2));
  b.quad(A,D,H,E,tone(col,.65));b.quad(B,C,G,F,tone(col,.49));
  if(y>.05)b.quad(A,B,C,D,tone(col,.41))
}
function face(b,p,z,coords,color){
  const pt=coords.map(([x,y])=>p(x,y,z));
  for(let i=2;i<pt.length;i++)b.tri(pt[0],pt[i-1],pt[i],color)
}
function circ(b,p,x,y,z,w,h,col,n=12){
  face(b,p,z,Array.from({length:n},(_,i)=>[x+w*Math.cos(tau*i/n),y+h*Math.sin(tau*i/n)]),col)
}
function bolt(b,p,z,w,h,y,col){
  const a=p(0,y+h,z),d=p(-w,y-h,z),e=p(-.22*w,y-.16*h,z),f=p(.18*w,y+.2*h,z);
  b.quad(a,p(-w,y-.16*h,z),e,f,col);
  b.quad(f,e,d,p(w,y+.2*h,z),col);
  b.tri(a,f,p(.78*w,y+h,z),col)
}

// Rings are [height, radius, paint on the band below]. The baked lighting
// gives a curved silhouette and a sharp white glint on ceramic and tin.
function turn(b,p,profile,n=14){
  const angles=Array.from({length:n},(_,j)=>{
    const a=tau*j/n;
    return [Math.sin(a),Math.cos(a),.47+.59*Math.max(0,Math.cos(a+.64))]
  });
  let last;
  for(const [h,r,col] of profile){
    const ring=angles.map(([dx,dz])=>p(r*dx,h,r*dz));
    if(last){
      const flat=Math.abs(h-last.h)<.001;
      const colors=angles.map(([,,k])=>flat?col:tone(col,k));
      for(let i=0;i<n;i++){
        const j=(i+1)%n;
        if(!r)b.tri(last.ring[i],last.ring[j],ring[i],col);
        else b.quad(last.ring[i],last.ring[j],ring[j],ring[i],colors[i],colors[j],colors[j],colors[i])
      }
    }
    last={h,ring}
  }
}
function shadow(b,p,w,d){
  const v=(a,r)=>p(w*r*Math.sin(a),.047,d*r*Math.cos(a));
  for(let i=0;i<12;i++){
    const a=i*tau/12,n=a+tau/12;
    b.tri(p(0,.047),v(a,1),v(n,1),0x653124,0xb56336,0xb56336)
  }
}
function mug(b,p,side,tint){
  shadow(b,p,7.7,7);
  turn(b,p,[[0,4.6],[.5,5.3,ivory],[1,5.55,tint],[10.25,5.94,tint],
    [10.7,6,ivory],[12.15,6,tint],[12.65,5.93,ivory],[12.65,5.45,ivory],
    [11.43,5.41,0xcab6ac],[11.43,5.19,0xdf974d],[11.43,0,0x542720]],18);
  const at=a=>p(side*(5.28+4.68*Math.sin(a)),6.9+3.81*Math.cos(a),0);
  for(let i=0;i<8;i++)b.beam(at(i*Math.PI/8),at((i+1)*Math.PI/8),1.47,tint,1.74);
  circ(b,p,0,5.99,5.92,3.17,3.38,ivory);
  circ(b,p,0,5.99,5.95,2.8,2.97,ink);
  bolt(b,p,5.99,1.81,2.66,6,gold);
  b.quad(p(-4.07,2.9,4.03),p(-3.56,2.9,4.51),p(-3.82,9.7,4.62),p(-4.27,9.7,4.14),0xffd8b9)
}
function carton(b,p){
  shadow(b,p,8.1,7.5);
  box(b,p,0,0,0,11,15,10,ivory);
  box(b,p,0,.12,0,11.14,3.9,10.18,blue);
  box(b,p,0,4,0,11.16,.63,10.2,cyan);
  box(b,p,0,13.9,0,11.1,1.2,10.06,blue);
  for(const side of [-1,1]){
    const x=5.5*side;
    b.tri(p(x,15,5),p(x,15,-5),p(x,19.6),0x729ad3);
    b.tri(p(x,15,5),p(x,15,-5),p(x*.98,17.7),0x2c6ad3);
    b.quad(p(-5.5,15,5*side),p(5.5,15,5*side),p(5.5,19.6),p(-5.5,19.6),side===1?0x2295ff:blue)
  }
  box(b,p,0,19.6,0,11.12,1.47,.36,ivory);
  box(b,p,0,20.6,0,11.13,.34,.46,0x30aeff);
  const cap=(x,y,z)=>p(x+2,17.47+y*.71+z*.7,2.55-y*.7+z*.71);
  turn(b,cap,[[0,1.73],[.54,1.73,ivory],[.59,1.58,blue],[1.32,1.58,blue],[1.32,0,cyan]],10);
  face(b,p,5.07,[[-5.51,4.6],[-4.55,6.3],[-3.6,5.52],[-2.86,4.6]],0x78dcff);
  face(b,p,5.07,[[5.51,4.6],[5.51,7.4],[2.35,4.6]],0x78dcff);
  circ(b,p,0,9.1,5.07,3.88,3.88,blue);
  circ(b,p,0,9.1,5.1,3.36,3.36,cyan);
  circ(b,p,0,8.17,5.13,1.84,1.72,glint);
  face(b,p,5.15,[[-1.57,9],[0,12.08],[1.57,9]],glint);
  for(let i=0;i<3;i++)box(b,p,0,1.03+i*.63,5.12,6-i,.29,.04,glint)
}
function cereal(b,p,sideSign){
  shadow(b,p,10.3,5.3);
  const print=sideSign>0?0xbc1671:0xf02826,highlight=sideSign>0?0xff5392:0xff7117;
  box(b,p,0,0,0,15.3,20.7,6.4,print);
  box(b,p,0,20.63,0,15.36,.28,6.43,gold);
  for(const s of [-1,1]){
    const side=(z,y,d=7.68)=>p(s*d,y,z);
    b.quad(side(-2.46,7),side(2.46,7),side(2.46,17),side(-2.46,17),ivory);
    for(let i=0;i<9;i++){
      const y=8+i*.93;
      b.quad(side(-2,y),side(2,y),side(2,y+.35),side(-2,y+.35),ink)
    }
  }
  for(let j=0;j<12;j++){
    const at=a=>p(7.5*Math.cos(a),10+9.75*Math.sin(a),3.235);
    b.tri(p(0,10,3.235),at(j*tau/12),at((j+.5)*tau/12),gold,highlight,highlight)
  }
  circ(b,p,0,14,3.25,5.6,5.6,ivory);
  circ(b,p,0,14,3.27,5.04,5.04,blue);
  bolt(b,p,3.31,3.2,4.63,14,gold);
  face(b,p,3.35,[[-6.3,7.2],[6.3,7.2],[5.1,4],[2.3,1.57],[-2.3,1.57],[-5.1,4]],glint);
  face(b,p,3.37,[[-5.95,6.4],[5.95,6.4],[5.58,5.62],[-5.58,5.62]],cyan);
  for(const [x,y,t] of [[-5,9,cyan],[5,10,gold],[-2.75,8.1,gold],[2.9,8.32,0xb1f032],[0,7.7,0xff5f30]]){
    circ(b,p,x,y,3.4,1.23,1.22,t,9);circ(b,p,x,y,3.42,.53,.52,print,9)
  }
  box(b,p,0,.15,3.22,15.33,.76,.06,blue)
}
function toaster(b,p){
  shadow(b,p,11.4,8);
  box(b,p,0,.24,0,15.44,1.48,9.38,ink);
  box(b,p,0,1.62,0,16.58,6.6,10.83,0x09bdd6);
  box(b,p,0,2.2,0,16.64,.48,10.91,0xc1ffff);
  box(b,p,0,8.18,0,16.62,.84,10.86,chrome);
  for(const [x,d] of [[-2.03,-2.2],[1.98,2.21]]){
    box(b,p,0,9,d,13.4,.08,2.67,ink);
    box(b,p,x,9.06,d,7.9,4.15,1.87,0xca5b12);
    for(const side of [-1,1]){
      const z=d+.93*side;
      circ(b,p,x,13.31,z,4.54,2.42,0xcb640c,14);
      box(b,p,x,9.08,z,6.86,4.07,.1,0xffd463);
      circ(b,p,x,13.31,z+.07*side,3.97,1.89,0xffd463,14)
    }
  }
  box(b,p,-3.75,3.74,5.49,1,3.81,.4,ink);
  box(b,p,-3.75,6.35,6.34,3.27,.8,2,red);
  circ(b,p,3,5.6,5.53,2,2,chrome);
  circ(b,p,3,5.6,5.56,1.61,1.61,ink);
  face(b,p,5.61,[[3,5.43],[2.8,5.79],[3.72,7],[4.09,6.75]],glint);
  circ(b,p,0,6.89,5.5,.48,.48,red,8)
}
function apple(b,p){
  shadow(b,p,6,5);
  turn(b,p,[[0,2.2],[2.4,4.34,0xb3042f],[6,5.42,0xff122e],[8.74,4.87,0xff230d],
    [10,3.16,0xff4922],[9.03,1.1,0xda1a2d],[8.91,0,0x7b1821]],12);
  b.beam(p(0,8.5),p(-.59,12.6),.6,0x703514);
  const a=p(-.46,11.81),d=p(4.4,13.6);
  b.quad(a,p(3.2,11.75,1.1),d,p(1.08,13.67),0x53ad13,0x319113,0x82ce12,0xc3f32f);
  b.tri(a,p(3.2,11.75,1.1),d,0x408e00,0x76be09,0xb7e731);
  circ(b,p,-2.25,7.5,4.72,.44,.92,0xffbfa2,8)
}
function pancakes(b,p){
  shadow(b,p,9.35,9.35);
  turn(b,p,[[0,6.3],[1.11,8.86,chrome],[1.43,8.81,ivory],[1.48,8.27,blue],[.64,6.71,ivory],[.69,0,ivory]]);
  for(let i=0;i<4;i++){
    const h=.68+1.04*i;
    turn(b,offset(p,.17*Math.sin(i*3),0,.21*Math.cos(i)),[[h,5.62],[h+.14,5.9,0xa03c0c],
      [h+.8,5.97,0xffb23a],[h+1,5.71,0xffd471],[h+1,0,0xb6520d]],12)
  }
  turn(b,p,[[4.84,4.35],[4.85,0,0x822802]],11);
  box(b,p,0,4.87,0,3.42,.86,2.87,0xffeb55)
}

// Tin, preserve jar or cookies, each kept within its own lane. A common
// enamel cross on the near face reads even between adjacent piles.
function obstacle(b,p,kind){
  shadow(b,p,1.73,2.15);
  if(kind===0){
    turn(b,p,[[0,1.21],[.13,1.28,chrome],[.28,1.36,ink],[.48,1.48,red],
      [1.12,1.48,red],[1.35,1.48,gold],[4.55,1.48,red],[4.78,1.48,ivory],
      [5.09,1.48,red],[5.32,1.31,red],[5.51,1.35,chrome],[5.51,1.22,glint],
      [5.46,0,chrome]],12);
    box(b,p,0,5.51,0,.59,.08,1.49,0x557087)
  }else if(kind===1){
    turn(b,p,[[0,1.41],[.19,1.55,chrome],[.57,1.57,0x661454],[1,1.57,0xb50c68],
      [1.31,1.57,0xff5591],[3.5,1.57,ivory],[4,1.57,0xe42a7e],[4.44,1.29,0xa6005a],
      [4.61,1.24,0xff72b2],[4.62,1.54,chrome],[5.28,1.54,blue],[5.34,1.45,cyan],[5.34,0,blue]],12);
    for(let j=1;j<10;j++){
      const a=j*Math.PI/10;
      b.beam(p(1.52*Math.cos(a),4.72,1.52*Math.sin(a)),p(1.52*Math.cos(a),5.14,1.52*Math.sin(a)),.09,cyan)
    }
  }else{
    for(let i=0;i<7;i++){
      const h=i*.73,off=.105*Math.sin(i*2);
      turn(b,offset(p,off,0,0),[[h,1.34],[h+.12,1.51,0xbc5214],[h+.57,1.51,0xf68d27],
        [h+.76,1.39,0xffcd63],[h+.76,0,0xffae3c]],10)
    }
    for(let j=0;j<6;j++){
      const a=j*2.4,r=j===0?.1:1.01;
      box(b,p,r*Math.cos(a),5.14,r*Math.sin(a),.38,.12,.33,0x58221b)
    }
  }
  circ(b,p,0,2.86,1.59,1.68,1.87,ink,8);
  for(const [w,z,t] of [[.35,1.61,ivory],[.235,1.64,0xff1232]]){
    for(let sign of [-1,1]){
      const v=(x,y)=>p(sign*x,2.86+y,z);
      b.quad(v(-.91-w,-1.03+w),v(.91-w,1.03+w),v(.91+w,1.03-w),v(-.91+w,-1.03-w),t)
    }
  }
}

// Long maple planks are offset independently, so their joints never look
// like a change of lane. The physical end of the slab has a rounded lip.
function maple(b,c,t,lo,hi){
  const p=(x,s,h=0)=>c.point(s,x,h);
  const xs=[-38,-30,-23,-16,-10.7,-6,-1.4,3.3,8,12.7,18,25,32,38];
  const tones=[0xe4a45c,0xffc578,0xeeb067,0xffce86,0xfcb76b,0xffbe74,0xffc37a];
  for(let i=0;i<xs.length-1;i++){
    const l=xs[i],r=xs[i+1],w=r-l;
    const h=(s,u)=>p(l+w*u,s,.012);
    const joint=lo-((lo-t.start+i*13)%48);
    for(let j=joint;j<hi;j+=48){
      const a=Math.max(lo,j),e=Math.min(hi,j+48),n=(j-t.start+i*13)/48;
      const col=tones[(i*3+n*4)%tones.length];
      b.quad(p(l,a),p(r,a),p(r,e),p(l,e),tone(col,.91),col,col,tone(col,.91));
      // The narrow join and wood fibres pick up the speed of the car.
      b.quad(h(a,0),h(a,.012),h(e,.012),h(e,0),tone(col,.74));
      if(a===j)b.quad(h(a,0),h(a,1),h(a+.085,1),h(a+.085,0),tone(col,.73));
      const m=.22+.14*((i+n)%4);
      b.tri(h(a,m),h(e,m+.045),h(e,m-.042),col,tone(col,1.072),tone(col,1.085));
      b.tri(h(a,.77),h(a,.84),h(e,.78),tone(col,.87),tone(col,.91),col)
    }
    for(const s of [t.start,t.end])if(s===lo||s===hi){
      b.quad(p(l,s),p(r,s),p(r,s,-.42),p(l,s,-.42),0xffc877);
      b.quad(p(l,s,-.42),p(r,s,-.42),p(r,s,-3.61),p(l,s,-3.61),0xb45521,0xcf6c2c,0x813518,0x723319)
    }
  }
  for(const x of [-38,38]){
    b.quad(p(x,lo),p(x,hi),p(x,hi,-3.61),p(x,lo,-3.61),0xab4520);
    if(lo===t.start||hi===t.end){
      const s=lo===t.start?lo+18:hi-18;
      b.beam(p(x*.78,s,-2.7),p(x*.78,s,-130),6.5,0xac5024)
    }
  }
  b.quad(p(-38,lo,-3.61),p(38,lo,-3.61),p(38,hi,-3.61),p(-38,hi,-3.61),0x824021)
}
function gingham(b,p){
  const cloth=[0xfff8e1,0xff9098,0xe83445];
  for(let i=0;i<6;i++)for(let j=0;j<8;j++){
    const x=(i-3)*3,z=(j-4)*3;
    b.quad(p(x,.024,z),p(x+3,.024,z),p(x+3,.024,z+3),p(x,.024,z+3),cloth[(i%2)+(j%2)])
  }
}
export function addKitchen(b,c,start,end){
  for(const t of c.sections){
    const lo=Math.max(start,t.start),hi=Math.min(end,t.end);
    if(t.type!=='table'||hi<=lo)continue;
    maple(b,c,t,lo,hi);
    const dishes=[mug,cereal,pancakes,carton,toaster,apple];
    for(const side of [-1,1]){
      for(let i=0,s=t.start+(side===1?54:35);s<t.end-24;i++,s+=53){
        if(s<lo||s>=hi)continue;
        const k=(i*5+(side===1?3:0)+c.level+t.start%5)%6;
        const distance=[17.8,19.3,19.5,17.75,20.4,17.2][k];
        const p=pose(c,s,side*distance,-side*(.3+.14*Math.sin(s*.44)));
        if(k===2||k===0)gingham(b,pose(c,s,20.2*side));
        dishes[k](b,p,side,(i+c.level)%2?red:blue);
        if(k===3||k===2)apple(b,pose(c,s+10,31*side));
      }
    }
  }
  for(const h of c.blocks)if(h.s>=start&&h.s<end)obstacle(b,pose(c,h.s,h.lane*laneWidth),h.kind)
}
