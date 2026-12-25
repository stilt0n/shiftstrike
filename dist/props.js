// All the little panels are baked once into vertex-coloured meshes. Only the
// articulating parts and the unlit cores need additional draw calls.
import * as THREE from './three.module.js';

const tau = Math.PI * 2;
const vector = a => new THREE.Vector3(...a);
const palette = new Map();
function rgb(hex) {
  if (!palette.has(hex)) palette.set(hex, new THREE.Color(hex).toArray());
  return palette.get(hex);
}

class Parts {
  pos = [];
  colors = [];
  side = 1;

  both(build) {
    for (const s of [1, -1]) {
      this.side = s;
      build(s);
    }
    this.side = 1;
  }
  face(a, b, c, color) {
    const k = this.side;
    if (k < 0) [b, c] = [c, b];
    this.pos.push(k*a[0],a[1],a[2], k*b[0],b[1],b[2], k*c[0],c[1],c[2]);
    const value = rgb(color);
    this.colors.push(...value, ...value, ...value);
  }
  loft(rings, color, caps = true) {
    // Counterclockwise outlines, rear to front.
    const n = rings[0].length;
    const paint = typeof color === 'function' ? color : () => color;
    for (let i = 1; i < rings.length; i++) {
      const a = rings[i-1], b = rings[i];
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n, shade = paint(i-1, j);
        this.face(a[j],a[k],b[k],shade);
        this.face(a[j],b[k],b[j],shade);
      }
    }
    if (caps) {
      const a = rings[0], b = rings[rings.length-1];
      for (let j = 2; j < n; j++) {
        this.face(a[0],a[j],a[j-1],paint(-1,j));
        this.face(b[0],b[j-1],b[j],paint(rings.length-1,j));
      }
    }
  }
  // Convex panel, with an inset bevel at its forward edge.
  plate(outline, z, front, color, bevel = 0, edge = color) {
    const cx = outline.reduce((v,p)=>v+p[0],0) / outline.length;
    const cy = outline.reduce((v,p)=>v+p[1],0) / outline.length;
    const ring = (depth, scale=1) => outline.map(([x,y])=>[cx+(x-cx)*scale,cy+(y-cy)*scale,depth]);
    const rings = [ring(z),ring(front - Math.min(.25,bevel)*(front-z))];
    if (bevel) rings.push(ring(front, 1-bevel));
    this.loft(rings, i => i===0 ? edge : color);
  }
  // Section entries [z, radius, side colour for next section].
  turned(origin, profile, n, color, axis=[0,0,1], stretch=1, roll=0) {
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),vector(axis).normalize());
    const base = vector(origin);
    const rings = profile.map(([z,r])=>Array.from({length:n},(_,i)=>{
      const angle = tau*(i+.5)/n;
      const x = r*Math.cos(angle), y = r*stretch*Math.sin(angle);
      return new THREE.Vector3(x*Math.cos(roll)-y*Math.sin(roll),y*Math.cos(roll)+x*Math.sin(roll),z).applyQuaternion(q).add(base).toArray();
    }));
    this.loft(rings, i => profile[Math.max(0,i)][2] ?? color);
  }
  oval(center, rx, ry, depth, color, roll=0, n=10, axis) {
    this.turned(center,[[-depth,.28*rx],[-.65*depth,.8*rx],[0,rx],[.59*depth,.84*rx],[.88*depth,.53*rx],[depth,.16*rx]],n,color,axis,ry/rx,roll);
  }
  bake() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.pos,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.colors,3));
    g.computeVertexNormals();
    return g;
  }
}
const bodyPaint = () => new THREE.MeshPhongMaterial({ vertexColors:true, specular:0x1b2128, shininess:25, side:THREE.DoubleSide });
const glowPaint = () => new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
function part(root, geometry, mat) {
  const mesh = new THREE.Mesh(geometry, mat);
  root.add(mesh);
  return mesh;
}

const drones = [];
function buildDrone(heavy) {
  const body = new Parts(), light = new Parts(), plume = new Parts();
  const ink=0x101327, dark=0x282c45, rim=0x536079, red=0xf42538, rust=0xab1131;
  const white=0xf5f7ff, amber=0xff9a08, orange=0xff5804, gold=0xffcc18, hot=0xfff696;
  body.turned([0,0,0],[[-.56,.26,dark],[-.26,.61,rim],[.31,.65,dark],[.56,.52,ink],[.59,.3]],10,ink,undefined,.91);
  body.plate([[-.39,-.53],[0,-.73],[.39,-.53],[.53,-.2],[0,.05],[-.53,-.2]],-.29,.53,red,.14,rust);
  body.both(s=>{
    light.side = plume.side = s;
    // Wing root and swept, split outer armour.
    body.plate([[.34,-.16],[1.28,-.06],[1.62,.46],[1.43,.5],[.42,.28]],-.45,.19,dark,.15,ink);
    body.plate([[.45,.07],[1.47,.24],[1.66,.49],[1.24,.53],[.5,.39]],-.56,.23,red,.13,rust);
    body.plate([[1.22,.205],[1.34,.23],[1.53,.5],[1.39,.52]],.22,.235,white);
    body.plate([[.78,.07],[1.32,.16],[1.51,.79],[1.29,.73],[.85,.42]],-.47,-.26,red,.16,rust);
    body.plate([[1.145,.419],[1.346,.465],[1.396,.635],[1.265,.594]],-.26,-.24,heavy?gold:white);
    // Ducted lift engine and a flaring jet.
    const down=[.23,-1,0];
    body.turned([1.16,-.12,0],[[-.42,.22,rust],[-.33,.31,red],[-.08,.315,dark],[.12,.25,rim],[.16,.275,ink],[.31,.24]],8,ink,down);
    light.turned([1.16,-.12,0],[[.17,.264],[.22,.26]],8,orange,down);
    plume.turned([1.23,-.43,0],[[0,.17,hot],[.12,.145,gold],[.21,.1,orange],[.43,.006]],8,orange,down);
    // Guns.
    function cannon(x,y,scale) {
      const p=[x,y,0];
      body.turned(p,[[-.25,.19*scale,dark],[.2,.22*scale,rim],[.27,.19*scale,ink],[.58,.175*scale,rim],[.65,.204*scale,dark],[.79,.2*scale,ink],[.815,.15*scale]],8,ink);
      light.turned(p,[[.816,.099*scale],[.821,.082*scale]],8,orange);
      light.turned(p,[[.38,.19*scale],[.45,.191*scale]],8,heavy?orange:amber);
    }
    cannon(.718,-.238,1);
    if (heavy) {
      cannon(.947,.033,.86);
      body.plate([[.48,.06],[1.11,.106],[1.28,.45],[.83,.69],[.51,.58]],-.27,.55,red,.18,rust);
      body.plate([[.64,.43],[.972,.484],[.833,.59],[.667,.542]],.54,.56,gold);
      body.plate([[.27,.33],[.59,.35],[.829,1.02],[.667,.99],[.303,.58]],-.43,.2,dark,.13,ink);
      body.plate([[.531,.719],[.645,.735],[.727,.922],[.665,.904]],.19,.22,amber);
    }
    // Armoured cowl framing the eye.
    body.plate([[.014,.276],[.34,.211],[.56,.08],[.72,.365],[.41,.61],[.17,.626],[.014,.5]],-.41,.676,red,.12,rust);
    body.plate([[.29,.353],[.529,.251],[.619,.323],[.38,.42]],.673,.68,heavy?gold:white);
    body.plate([[.298,-.338],[.555,-.23],[.622,-.102],[.525,.129],[.374,.156]],.435,.638,dark,.15,ink);
    light.plate([[.379,-.243],[.529,-.152],[.537,-.095],[.38,-.172]],.638,.65,orange);
  });
  light.side = 1;
  body.turned([0,0,0],[[.48,.44,dark],[.669,.461,rim],[.724,.427,ink],[.745,.36]],12,ink);
  light.turned([0,0,0],[[.746,.355,orange],[.793,.31,amber],[.815,.232,gold],[.848,.158,hot],[.865,.098]],12,hot);
  body.plate([[-.136,-.454],[.136,-.454],[0,-.603]],.528,.549,heavy?gold:white);
  return [body,light,plume].map(p=>p.bake());
}

export function makeDrone(heavy=false) {
  const [shell,lens,jet] = drones[heavy ? 1 : 0] ??= buildDrone(heavy);
  const root = new THREE.Group(), mat = bodyPaint(), glow = glowPaint();
  part(root,shell,mat);
  part(root,lens,glow);
  const plume = part(root,jet,glow);
  const phase = root.id*2.39996;
  if (heavy) root.scale.setScalar(1.25);
  return {root,update(t,hit=0) {
    mat.emissive.setRGB(1.8*hit,hit*.84,hit*.67);
    const pulse = .2*Math.sin(37*t+phase) + .12*Math.sin(62*t+2*phase);
    plume.scale.y = 1+pulse;
    plume.position.y = .43*pulse;
    glow.color.setScalar(1+.32*pulse+hit);
  }};
}

let dinoParts;
const hingeY=9, hingeZ=-8, eyeY=17.8;
function buildDino() {
  const head = new Parts(), chin = new Parts(), eyes = new Parts();
  const hide=0x78ce22, green=0x4cb51c, lime=0xb1ed2e, bright=0xd5fb4e;
  const shade=0x308632, stripe=0x167448, crease=0x104a35, deep=0x08332b;
  const cream=0xffef91, jaw=0xffd971, gum=0xec4452, coral=0xff7580, wine=0x851d43;
  const ivory=0xfff8db, white=0xffffff, orange=0xff6a13, roast=0xc33118, amber=0xffab12;
  const dark=0x121326, charcoal=0x293446;
  // Broad snout blending into the raised orbital ridges at the rear.
  function dome(z,w,base,top) {
    const h=top-base;
    return [[0,base],[w*.7,base-.16],[w*.94,base+.23],[w,base+.27*h],
      [w,.47*h+base],[w*.88,base+.72*h],[w*.64,base+.9*h],[w*.35,base+.99*h],
      [0,top],[-w*.35,base+.99*h],[-w*.64,base+.9*h],[-w*.88,base+.72*h],
      [-w,.47*h+base],[-w,base+.27*h],[-w*.94,base+.23],[-w*.7,base-.16]].map(([x,y])=>[x,y,z]);
  }
  const skull = [
    [-10.3,9.4,9.1,17.8],[-8,11.7,8.9,20.3],[-4,12.1,8.85,21.7],[-1.25,11.8,8.9,21.4],
    [.42,11,9.1,19.4],[1.8,10.2,9.2,15.4],[4.15,10.6,9.55,14.95],
    [6.65,10.3,9.55,14.91],[8.1,9.42,9.67,14.48],[8.96,7.89,9.86,13.75],
    [9.24,5.63,10.01,13.07]
  ];
  head.loft(skull.map(args=>dome(...args)),(i,j)=>{
    if(i===skull.length-1) return hide;
    const side = Math.min(j,15-j);
    return [wine,gum,shade,green,hide,hide,lime,lime][side];
  });
  // Mouth lining and curved lip where the upper teeth attach.
  const topLip=[[-10,8.55,8.8],[-7.4,10.6,8.68],[-3.4,11.05,8.63],[1,9.62,8.8],[5.8,10.36,8.92],[8,9.67,9.11],[8.99,8.69,9.36],[9.46,6.08,9.62],[9.56,4.14,9.75]];
  head.loft(topLip.map(([z,w,y])=>[
    [-w*.73,y-.4,z],[0,y,z],[w*.73,y-.4,z],[w,y-.23,z],[w,y+.79,z],[w*.68,y+1.24,z],
    [0,y+1.3,z],[-w*.68,y+1.24,z],[-w,y+.79,z],[-w,y-.23,z]
  ]),(i,j)=>i>=topLip.length-1?gum:[wine,wine,coral,gum,green,green,green,green,gum,coral][j]);
  // A soft curve and a little gap between the crowns keep the fangs distinct.
  function fang(model,x,y,z,w,length,dx,dz,up=false) {
    const d=up?1:-1;
    const rings = [[-.12,.87],[.08,1],[.4,.83],[.78,.39],[1,.065]].map(([f,r])=>
      Array.from({length:8},(_,i)=>{
        const a=(i+.5)*tau/8;
        return [x+dx*f*f+w*r*Math.cos(a),y+length*f*d,z+dz*f*f-w*r*.85*d*Math.sin(a)];
      }));
    model.loft(rings, i=>i===0?ivory:white);
  }
  fang(head,0,10.1,9.24,.89,2.53,0,-.38);
  head.both(()=>{
    fang(head,1.91,9.98,9.16,.92,2.75,-.16,-.49);
    fang(head,3.85,9.88,9.12,.92,2.44,-.24,-.5);
    fang(head,5.67,9.71,8.98,.89,2.55,-.18,-.55);
    fang(head,7.71,9.68,8.18,1.26,5.32,-.55,-1.1);
    fang(head,9.45,9.48,6.53,1.02,3.46,-.74,-.6);
    for(let i=0;i<7;i++) fang(head,9.47+.3*Math.cos(i),9.28-i*.082,4.38-2*i,.98,3.37+.61*(i%2),-.97,-.3);
  });
  // Eye sockets are part of the skull. The yellow eyes can blink independently
  // of the brow thanks to a shared pivot through their centre line.
  head.both(s=>{
    eyes.side = s;
    head.oval([5.56,17.57,.93],4.34,3.71,1.83,green,.24,13);
    head.oval([5.28,17.4,2.16],3.69,3.02,1.39,deep,.27,14);
    eyes.oval([5.2,17.49,2.96],3.17,2.66,1.13,0xffac0b,.24,16);
    eyes.oval([5.13,17.59,3.38],2.89,2.23,.98,0xffe817,.24,16);
    eyes.oval([4.64,17.85,4.11],1.2,1.86,.46,dark,.06,14);
    eyes.oval([4.24,17.45,4.56],.37,.38,.114,white,0,8);
    eyes.oval([5.21,16.84,4.47],.16,.16,.09,0xffeb80,0,7);
    head.plate([[1.11,16.91],[3.18,18.9],[9.56,21.87],[8.73,19.51],[3.63,17.41],[1.92,16.73]],1.63,4.79,deep,.04);
    head.plate([[.54,17.1],[1.49,19.51],[4.18,21.15],[10.58,22.12],[9.54,20.13],[2.06,16.89]],-.79,4.9,hide,.16,green);
    head.plate([[1.64,19.42],[4.16,20.78],[9.64,21.66],[8.36,20.81],[3.33,19.12]],4.897,4.94,lime,.14);
    // Cheeks and tapered cheek stripes.
    head.plate([[8.04,13.92],[8.76,17.13],[12.99,18.85],[12.01,13.77],[10.74,11.39]],-4.76,2.67,green,.17,shade);
    head.plate([[9.42,15.88],[9.49,16.76],[12.28,18.11],[12.08,17.04]],2.59,2.71,stripe);
    head.plate([[9.76,14.29],[10.02,15.1],[11.91,15.96],[11.66,14.99]],2.61,2.72,stripe);
    // Sculpted nostril rim with a dark, recessed centre.
    head.oval([5.31,13.22,8.04],2.26,1.79,1.28,lime,.34,12);
    const nose=[5.23,13.28,8.76],axis=[.12,.22,1];
    head.turned(nose,[[.1,1.69,green],[.64,1.49,shade],[.74,1.24,crease],[.67,.98,deep]],12,deep,axis,.67,.38);
    head.turned(nose,[[.671,.93],[.68,.85]],12,dark,axis,.65,.38);
    head.oval([2.4,11.83,9.218],.26,.21,.07,shade);
    head.oval([3.37,11.71,9.214],.19,.16,.07,shade);
    head.oval([3.02,12.36,9.21],.14,.13,.065,shade);
    head.oval([7.71,11.63,8.916],.32,.28,.11,shade);
    // Plated brow horns.
    head.turned([6.57,20.28,.64],[[0,2.03,roast],[1.17,1.73,orange],[2.82,1.29,amber],[5.41,.05]],7,amber,[.34,1,-.4],.92);
  });
  head.turned([0,20.89,-2.6],[[-1,3.31,roast],[.55,2.9,orange],[2.96,1.75,amber],[6.18,.09]],8,amber,[0,1,-.4],.87);
  head.turned([0,20.32,-6.1],[[-1,2.87,roast],[.58,2.3,orange],[2.2,1.27,amber],[4.14,.08]],8,amber,[0,1,-.79],.88);
  // Lower jaw and the two thick hinged supports leave the throat open.
  const lower=[[-11.75,8.2,-6.91],[-8.1,11.89,-7.99],[-4.33,12.36,-7.29],[.81,11.89,-6.51],
    [5.3,11.23,-5.89],[8.14,10.24,-5.66],[9.03,9.12,-4.8],[9.7,7.09,-3.36]];
  chin.loft(lower.map(([z,w,y])=>[
    [-w*.56,y,z],[w*.56,y,z],[w*.89,y+1,z],[w,-2.41,z],[w*.98,-.79,z],
    [w*.87,-.2,z],[w*.66,-.87,z],[0,-1.26,z],[-w*.66,-.87,z],[-w*.87,-.2,z],[-w*.98,-.79,z],[-w,-2.41,z],[-w*.89,y+1,z]
  ]),(i,j)=> i===lower.length-1 ? cream:[jaw,cream,hide,green,gum,coral,wine,wine,coral,gum,green,hide,cream][j]);
  chin.both(()=>{
    chin.loft([[-11.54,7.49,11.46,14.41],[-8.1,7.42,13.39,14.97],[-4.67,7.88,13.71,14.89],[-1.86,8.22,13.07,12.62],[.73,8.96,11.82,8.38],[2.42,9.53,10.68,4.93]].map(([z,x,w,y])=>[
      [x,-3.81,z],[w-.38,-4.66,z],[w,-1.49,z],[w,y-.88,z],[w-1.19,y,z],[x,y-1.62,z],[x-.76,6.19,z],[x-.82,2.37,z]
    ]),(i,j)=>i===5?green:[shade,green,hide,green,shade,wine,gum,coral][j]);
    for(let i=0;i<6;i++) fang(chin,10.38-.34*(i/6),-.52,6.56-i*1.95,.95,3.59+.61*(i%2),-.78,.28,true);
    fang(chin,8.45,-.61,8.35,1.06,3.45,-.46,-.64,true);
    fang(chin,6.88,-.71,8.61,.79,2.17,-.08,-.43,true);
    const axis=[1,0,0], hub=[12,7.1,-5.31];
    chin.turned(hub,[[.25,4.16,crease],[1.76,4.04,charcoal],[2.41,3.67,dark],[2.62,3.11,orange],[2.79,2.45,amber],[2.86,1.7,charcoal]],12,charcoal,axis);
    chin.turned(hub,[[2.79,1.42],[3.04,1.3]],6,0x9cbbbf,axis);
    for(let i=0;i<6;i++) {
      const a=tau*i/6;
      chin.turned([14.38,7.1+3.4*Math.sin(a),-5.31+3.4*Math.cos(a)],[[0,.24],[.17,.2]],6,0x96b1bb,axis);
    }
  });
  return [chin.bake(),head.bake().translate(0,-hingeY,-hingeZ),eyes.bake().translate(0,-eyeY,0)];
}

export function makeDino() {
  const [lower,upper,orb] = dinoParts ??= buildDino();
  const root = new THREE.Group(), mat = bodyPaint();
  part(root,lower,mat);
  const skull = part(root,upper,mat);
  skull.position.set(0,hingeY,hingeZ);
  const eyes = part(skull,orb,mat);
  eyes.position.set(0,eyeY-hingeY,-hingeZ);
  return {root,update(t,open=1) {
    skull.rotation.x = (.326-.326*THREE.MathUtils.clamp(open,0,1)) - .01*(1+Math.sin(4.7*t));
    const blink = t%3.7;
    eyes.scale.y = blink<.16 ? Math.max(.02, Math.abs(blink-.08)*12.5) : 1;
  }};
}
