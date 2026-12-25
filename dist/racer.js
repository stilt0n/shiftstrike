import * as THREE from './three.module.js';

// All surfaces belonging to one rigid part share a paint mesh and a light mesh.
// Coordinates in the bodywork drawings are in the car's frame. On transformation
// the same parts fold around their pivots into the suit.
export function makeRacer(){
  const blue=0x154bfa, sky=0x287aff, edge=0x61baff, navy=0x0927b6, shadow=0x071467,
    black=0x060a1a, tread=0x161b2b, iron=0x303c54, steel=0x70849d, ice=0xe5f8ff,
    white=0xfafbff, gold=0xffc600, lemon=0xffec42, ocher=0xd97400,
    cyan='#00fbff', mint='#d1ffff', hot='#ff2444', red='#ae0022';
  const PI=Math.PI, sin=Math.sin, cos=Math.cos, mix=THREE.MathUtils.lerp;
  const paint=new THREE.MeshPhongMaterial({vertexColors:true,side:THREE.DoubleSide,shininess:52,specular:0x434960});
  const bright=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
  const sheets=[],color=new THREE.Color();
  function joint(parent,x=0,y=0,z=0){
    const g=new THREE.Group(); if(parent)parent.add(g);g.position.set(x,y,z);return g;
  }
  function part(parent,x=0,y=0,z=0){
    const g=joint(parent);
    const e={g,o:[x,y,z],p:[[],[]],c:[[],[]]}; sheets.push(e); return e;
  }
  function face(e,c,...v){
    if(!c)return;
    const k=typeof c==='string'?1:0, p=e.p[k], colors=e.c[k],o=e.o;
    color.set(c);
    for(let i=2;i<v.length;i++){
      for(const point of [v[0],v[i-1],v[i]]){
        p.push(point[0]-o[0],point[1]-o[1],point[2]-o[2]);
        colors.push(color.r,color.g,color.b);
      }
    }
  }
  function link(e,ring1,ring2,colors,close=true){
    const n=ring1.length;
    for(let i=0;i<n-(close?0:1);i++){
      const j=(i+1)%n;
      face(e,Array.isArray(colors)?colors[i%colors.length]:colors,ring1[i],ring1[j],ring2[j],ring2[i]);
    }
  }
  function sweep(e,rings,colors,close=true){
    for(let i=1;i<rings.length;i++)link(e,rings[i-1],rings[i],colors,close);
  }
  function bevel(x,y,z,w,d,b=.05){
    const r=w/2,h=d/2;b=Math.min(b,r*.95,h*.95);
    return [[-r+b,-h],[r-b,-h],[r,-h+b],[r,h-b],[r-b,h],[-r+b,h],[-r,h-b],[-r,-h+b]].map(([u,v])=>[x+u,y,z+v]);
  }
  function block(e,col,x,y,z,w,h,d,b=.04){
    const low=bevel(x,y-h/2,z,w,d,b), high=bevel(x,y+h/2,z,w,d,b);
    link(e,low,high,col); face(e,col,...high);face(e,col,...low);
  }
  function plate(e,c,x0,x1,...yz){
    const a=yz.map(([y,z])=>[x0,y,z]),b=yz.map(([y,z])=>[x1,y,z]);
    link(e,a,b,c);face(e,c,...a);face(e,c,...b);
  }
  // Port, nozzle or axle with a turned profile
  function lathe(e,ax,x,y,z,profile,n=12,stretch=1){
    let last;
    for(const [u,r,c] of profile){
      const ring=[];
      for(let j=0;j<n;j++){
        const a=(j+.5)*PI*2/n, h=r*cos(a),v=r*sin(a)*stretch;
        ring.push(ax==='x'?[x+u,y+v,z+h]:[x+h,y+v,z+u]);
      }
      if(last)link(e,last,ring,c);
      last=ring;
    }
  }
  const root=joint(null), rig=joint(root), body=part(rig,0,.72,0), suit=joint(rig), core=part(suit), head=part(suit);
  const sides=[],muzzles=[],exhausts=[];
  const line=.051,line2=.279;
  for(const s of [-1,1]){
    const mirror=joint(rig);mirror.scale.x=s;
    const chest=part(suit);chest.g.scale.x=s;
    const hood=part(mirror,.79,.57,-1.53),rear=part(mirror,.91,.59,1.53),flank=part(mirror,.94,.59,0),wing=part(mirror,.26,1.42,1.98);
    const hand=part(mirror),cannon=part(mirror),leg=part(mirror),boot=part(mirror),jet=part(mirror),fire=part(jet.g);
    const muzzle=joint(cannon.g,0,0,-1.44),vent=joint(jet.g,0,0,.08);
    muzzles.push(muzzle);exhausts.push(vent);
    // Cast rims, yellow rim tape, vented rotors and soft bevels on tire shoulders
    function tire(parent,x,y,z){
      const wheel=part(parent);wheel.g.position.set(x,y,z);
      lathe(wheel,'x',0,0,0,[
        [-.194,0],[-.194,.365,black],[-.173,.456,tread],[-.131,.488,black],
        [.13,.488,tread],[.18,.464,black],[.201,.425,tread],[.205,.386,black],
        [.209,.366,steel],[.213,.351,black],[.214,.327,lemon],[.213,.308,iron],
        [.177,.305,black],[.173,.01,iron]],24);
      lathe(wheel,'x',0,0,0,[[.18,.281],[.181,.121,tread],[.22,.096,black],[.228,.078,steel],[.232,.048,black],[.24,0,gold]],16);
      for(let i=0;i<6;i++){
        const a=i*PI/3;
        const pt=(r,b,x)=>[x,r*sin(a+b),r*cos(a+b)];
        face(wheel,black,pt(.075,-.42,.225),pt(.307,-.13,.21),pt(.307,.13,.21),pt(.075,.35,.224));
        face(wheel,steel,pt(.1,.28,.225),pt(.31,.12,.212),pt(.31,.16,.212),pt(.1,.4,.225));
      }
      return wheel;
    }
    const wf=tire(hood.g,.275,-.082,0),wr=tire(rear.g,.155,-.102,0);

    // The roof and glass fold onto the suit's back. The windows share the same
    // ruled surface as the roof stripes so they join without steps.
    const cabin=part(body.g,0,.72,0);cabin.g.scale.x=s;
    const windshield=[
      [-1.015,.839,.818,.79,.99,.69],[-.48,1.256,.69,1.208,.969,.77],
      [-.30,1.344,.644,1.294,.97,.782],[.32,1.358,.63,1.304,.969,.819],
      [.5,1.302,.65,1.258,.97,.84],[1.024,1.021,.827,.969,.98,.895]
    ];
    const cp=([z,y,w,yy],k=0)=>[k,mix(y,yy,k/w),z];
    for(let j=1;j<windshield.length;j++){
      const a=windshield[j-1],b=windshield[j];
      const stripe=j>1&&j<5, end=j===1||j===5;
      function pane(x1,x2,c){face(cabin,c,cp(a,x1),cp(b,x1),cp(b,x2),cp(a,x2))}
      function pillar(i,k,c){
        face(cabin,c,cp(a,a[2]-i),cp(a,a[2]-k),cp(b,b[2]-k),cp(b,b[2]-i));
      }
      if(stripe){
        pane(0,line,blue);pane(line,line2,white);
        face(cabin,blue,cp(a,line2),cp(b,line2),cp(b,b[2]-.09),cp(a,a[2]-.09));
      } else {
        face(cabin,0x0a1a3d,cp(a),cp(b),cp(b,b[2]-.09),cp(a,a[2]-.09));
        // Broken streaks are painted on the smoked rear glass
        if(j===5){
          face(cabin,0x284578,[.289,1.026,1.027],[.454,1.025,1.027],[.64,1.25,.528],[.514,1.26,.518]);
          face(cabin,0x4770a2,[.477,1.017,1.029],[.52,1.009,1.03],[.663,1.239,.566],[.641,1.246,.557]);
        }
      }
      pillar(.09,.065,end?black:sky);pillar(.065,.011,blue);pillar(.011,0,edge);
      face(cabin,(j===5||j===1)?navy:0x102750,cp(a,a[2]),cp(b,b[2]),[b[4],b[5],b[0]],[a[4],a[5],a[0]]);
    }
    face(cabin,0x49709c,[.703,1.18,-.42],[.777,1.07,.2],[.95,.81,.04],[.95,.8,-.4]);
    const cabinLow=[[0,.218,-1.02],[.811,.218,-1.02],[.937,.76,-1.02],[0,.839,-1.02]];
    const cabinHigh=[[0,.218,1.02],[.811,.218,1.02],[.937,.895,1.02],[0,1.021,1.02]];
    link(cabin,cabinLow,cabinHigh, [black,navy,0,0]);
    face(cabin,shadow,...cabinLow);face(cabin,shadow,...cabinHigh);

    // Broad fender arches follow the tire envelope with a raised crease.
    function arch(e,sign){
      const path=[];
      for(let j=0;j<=10;j++){
        const a=(.023+.954*j/10)*PI;
        const z=sign*(1.53+.532*cos(a)),y=.488+.532*sin(a);
        const belt=sign===1?.937-.16*Math.max(0,z-1.82):.789+.206*(z+1.1);
        const h=Math.max(y+.07,belt);
        path.push([[.71,belt,z],[.901,h-.03,z],[1.09,h+.018,z],[1.235,h-.002,z],[1.277,h-.062,z],[1.277,y,z],[1.241,y-.025,z],[.88,y-.025,z]]);
      }
      sweep(e,path,[blue,navy,sky,blue,navy,shadow,black],false); 
      for(const j of [0,10])face(e,navy,...path[j].slice(0,6));
    }
    arch(hood,-1);arch(rear,1);
    // Split bonnet
    const frontLine=[
      [-2.40,.586,.56,.565],[-2.148,.673,.655,.684],
      [-1.69,.792,.743,.793],[-1.019,.84,.82,.799]
    ];
    for(let i=1;i<frontLine.length;i++){
      const a=frontLine[i-1],b=frontLine[i];
      for(const [u,v,c] of [[0,line,blue],[line,line2,white],[line2,.47,blue]]){
        face(hood,c,cp(a,u),cp(b,u),cp(b,v),cp(a,v));
      }
      face(hood,blue,cp(a,.47),cp(b,.47),cp(b,b[2]),cp(a,a[2]));
      face(hood,navy,cp(a,a[2]),cp(b,b[2]),[.93,b[1]-.068,b[0]],[.93,a[1]-.05,a[0]]);
    }
    face(hood,black,[.351,.804,-1.55],[.59,.805,-1.62],[.624,.844,-1.138],[.452,.844,-1.168]);
    const nose=[
      [[0,.159,-2.45],[.57,.159,-2.45],[.62,.23,-2.425],[.64,.46,-2.404],[.56,.565,-2.40],[0,.586,-2.40]],
      [[.84,.145,-2.35],[1.19,.162,-2.351],[1.185,.234,-2.32],[1.2,.508,-2.29],[1.194,.702,-2.217],[.913,.74,-2.19]],
      [[1.21,.178,-2.15],[1.26,.18,-2.14],[1.269,.245,-2.136],[1.27,.522,-2.07],[1.237,.658,-2.063],[.92,.679,-2.061]]
    ];
    sweep(hood,nose,[black,gold,shadow,blue,blue,blue]);
    face(hood,black,...nose[0]);face(hood,black,...nose[2]);
    face(hood,blue,[0,.576,-2.415],[.54,.556,-2.411],[.45,.452,-2.423],[0,.456,-2.423]);
    face(hood,white,[line,.587,-2.419],[line2,.58,-2.419],[line2,.46,-2.425],[line,.46,-2.425]);
    face(hood,blue,[.55,.574,-2.402],[.65,.684,-2.148],[.932,.704,-2.065],[1.23,.656,-2.065],[1.18,.701,-2.217]);
    face(hood,black,[.535,.52,-2.445],[1.181,.713,-2.257],[1.135,.477,-2.38],[.651,.449,-2.452]);
    face(hood,cyan,[.601,.509,-2.461],[1.14,.675,-2.309],[1.095,.518,-2.399],[.676,.479,-2.456]);
    face(hood,mint,[.677,.507,-2.46],[1.093,.625,-2.354],[1.045,.545,-2.409]);
    face(hood,black,[.629,.409,-2.434],[1.115,.419,-2.362],[1.012,.238,-2.373],[.792,.239,-2.414]);
    block(hood,black,.59,.155,-2.338,1.18,.069,.232);
    face(hood,gold,[.68,.236,-2.444],[1.06,.237,-2.395],[1.239,.42,-2.31],[1.173,.174,-2.425],[.681,.18,-2.458]);
    block(hood,black,.412,.427,-1.69,.819,.376,1.245);

    // Lower door and scoop assembly
    const door=[
      [[.716,.165,-1.016],[1.248,.165,-1.016],[1.246,.344,-1.016],[1.194,.718,-1.016],[1.087,.79,-1.016],[.725,.778,-1.016]],
      [[.716,.165,.539],[1.21,.177,.539],[1.211,.352,.539],[1.199,.798,.539],[1.126,.856,.539],[.727,.793,.539]],
      [[.719,.165,1.013],[1.25,.165,1.013],[1.246,.344,1.013],[1.218,.84,1.013],[1.118,.936,1.013],[.726,.92,1.013]]
    ];
    sweep(flank,door,[black,shadow,navy,blue,sky,shadow]);
    face(flank,blue,...door[0]);face(flank,navy,...door[2]);
    plate(flank,black,1.209,1.262,[.29,-.198],[.751,.286],[.809,.969],[.306,.682]);
    plate(flank,gold,1.224,1.275,[.546,-.013],[.817,.753],[.811,.978],[.694,.941],[.481,.022]);
    plate(flank,gold,1.248,1.28,[.758,.942],[.84,.987],[.338,.784],[.326,.708]);
    plate(flank,black,1.221,1.296,[.134,-1.029],[.222,-1.024],[.302,.983],[.147,.983]);
    plate(flank,steel,1.284,1.298,[.144,-1.02],[.161,-1.02],[.235,.998],[.209,.998]);
    block(flank,black,1.061,.852,-.609,.243,.072,.102);
    block(flank,gold,1.209,.932,-.599,.27,.141,.236,.074);
    block(flank,0x668bc6,1.21,.93,-.478,.188,.083,.012,.005);

    // Rear clamshell. Shoulder pods carry the wheel, tail lamps and vented deck.
    const deck=[
      [1.019,1.023,.82,.974],[1.67,.977,.75,.948],[2.039,1.018,.786,.991],[2.333,.972,.87,.951]
    ];
    const rim=[[1.228,.937,1.021],[1.133,1.047,1.67],[1.213,1.024,2.039],[1.212,.983,2.195]];
    for(let j=1;j<deck.length;j++){
      const a=deck[j-1],b=deck[j];
      for(const [u,v,c] of [[0,line,blue],[line,line2,white],[line2,.39,blue]]){
        face(rear,c,cp(a,u),cp(a,v),cp(b,v),cp(b,u));
      }
      face(rear,blue,cp(a,.39),cp(a,a[2]-.042),cp(b,b[2]-.042),cp(b,.39));
      face(rear,blue,cp(a,a[2]),rim[j-1],rim[j],cp(b,b[2]));
      face(rear,sky,cp(a,a[2]),cp(b,b[2]),cp(b,b[2]-.042),cp(a,a[2]-.042));
    }
    for(let j=0;j<3;j++){
      const z=1.16+j*.176,h=1.029-.011*j,x=.672+j*.042;
      face(rear,shadow,[.359,h,z],[x,h-.014,z],[x+.029,h-.025,z+.109],[.378,h-.011,z+.109]);
      face(rear,edge,[.359,h+.002,z],[x,h-.012,z],[x+.005,h-.016,z+.021],[.366,h-.001,z+.021]);
    }
    const fascia=[
      [[0,.16,2.276],[0,.448,2.338],[0,.578,2.374],[0,.838,2.356],[0,.972,2.333]],
      [[.419,.16,2.276],[.526,.448,2.338],[.475,.572,2.369],[.349,.84,2.351],[.34,.966,2.333]],
      [[1.116,.17,2.154],[1.185,.439,2.239],[1.18,.605,2.237],[1.203,.898,2.226],[1.212,.983,2.195]],
      [[1.259,.189,2.069],[1.275,.456,2.069],[1.277,.64,2.065],[1.232,.818,2.061],rim[2]]
    ];
    sweep(rear,fascia,[black,blue,black,blue],false);
    face(rear,blue,...fascia[3]);
    face(rear,blue,fascia[2][4],fascia[1][4],cp(deck[3],.87));
    block(rear,black,.538,.49,1.63,.427,.421,.882);
    for(const [u,v,c] of [[0,line,blue],[line,line2,white],[line2,.34,blue]]){
      face(rear,c,[u,.977-u*.016,2.341],[v,.977-v*.016,2.341],[v,.831,2.36],[u,.832,2.362]);
    }
    const tail=(x,y,z=.0)=>[x,y,2.437-.148*x+z];
    // Four swept, independently inset tail lamps
    face(rear,black,tail(.307,.821),tail(1.206,.927),tail(1.162,.589),tail(.397,.578));
    for(const [u,v] of [[.395,.721],[.763,1.142]]){
      const a=.644+.061*u,b=.644+.061*v,h=.093+.056*v;
      face(rear,red,tail(u-.021,a-.034,.008),tail(v-.038,b-.034,.008),tail(v+.038,b+h+.022,.008),tail(u-.083,a+h-.002,.008));
      face(rear,hot,tail(u+.015,a-.002,.012),tail(v-.035,b,.012),tail(v,b+h,.012),tail(u-.058,a+h-.018,.012));
      face(rear,'#ffad94',tail(u+.018,a+.041,.016),tail(v-.046,b+.043,.016),tail(v-.03,b+.082,.016),tail(u-.013,a+.078,.016));
    }
    face(rear,black,[0,.84,2.377],[.367,.833,2.389],[.449,.6,2.39],[0,.589,2.389]);
    face(rear,gold,[0,.732,2.403],[.224,.797,2.403],[.139,.692,2.403],[0,.633,2.403]);
    face(rear,lemon,[0,.734,2.408],[.224,.799,2.408],[.103,.727,2.408],[0,.702,2.408]);
    face(rear,blue,[0,.57,2.393],[.468,.561,2.39],[.481,.527,2.383],[0,.497,2.379]);
    face(rear,gold,[.415,.55,2.397],[1.074,.584,2.298],[1.236,.696,2.22],[1.165,.509,2.27],[.471,.486,2.394]);
    face(rear,navy,[1.073,.165,2.201],[1.173,.481,2.285],[1.257,.674,2.167],[1.254,.248,2.152]);
    block(rear,black,.598,.175,2.223,1.192,.109,.157);
    for(const x of [.16,.345]){
      plate(rear,iron,x,x+.037,[.106,2.136],[.128,2.397],[.362,2.377],[.392,2.168]);
    }
    face(rear,steel,[0,.415,2.366],[.405,.429,2.357],[.34,.369,2.357],[0,.366,2.366]);

    // Carbon wing, bright yellow vertical endplates, blue inset and stripe band
    plate(wing,black,.709,.773,[.982,1.813],[.972,2.043],[1.39,2.149],[1.38,2.049]);
    plate(wing,steel,.72,.759,[.992,2.058],[1.39,2.149],[1.39,2.162],[.992,2.074]);
    const wingRows=[[0,blue],[line,white],[line2,blue],[1.168,black],[1.361,black]];
    function blade(x){
      const z=-Math.max(0,x-.38)*.171;
      return [[x,1.331,1.902+z],[x,1.389,1.918+z],[x,1.464,2.221+z],[x,1.464,2.273+z],[x,1.38,2.273+z]];
    }
    for(let i=0;i<wingRows.length-1;i++){
      const [x,c]=wingRows[i],r=blade(x),q=blade(wingRows[i+1][0]);
      link(wing,r,q,[black,c,c,black,black]);
    }
    plate(wing,gold,1.307,1.391,[1.313,1.764],[1.432,1.672],[1.548,2.179],[1.201,2.159]);
    plate(wing,lemon,1.314,1.397,[1.407,1.683],[1.448,1.693],[1.564,2.177],[1.524,2.188]);
    face(wing,lemon,[1.311,1.327,2.175],[1.394,1.366,2.176],[1.394,1.557,2.186],[1.311,1.552,2.186]);

    // Exhaust pulse. A tight white core, two faceted luminous shells and
    // alternating tongues keep a readable silhouette on a bright orange track.
    lathe(jet,'z',0,0,0,[[-.29,.292],[-.077,.302,black],[-.018,.263,iron],[.04,.242,steel],[.047,.196,black],[.036,.166,cyan],[.01,.02,mint]],10,.74);
    lathe(fire,'z',0,0,0,[[.023,.12],[.08,.17,mint],[.25,.15,cyan],[.68,.071,'#14bfff'],[1,0,'#307bff']],8,.73);
    for(let i=0;i<8;i+=2){
      const v=(j,r,z)=>[cos(j*.25*PI)*r,sin(j*.25*PI)*r*.73,z];
      face(fire,mint,v(i-.62,.18,.078),v(i+.62,.18,.078),v(i,.154,.262));
    }

    // Breathing space around the neck, chamfered collar and tapered torso
    const torso=[
      [[0,2.38,-.279],[.436,2.38,-.232],[.459,2.38,.182],[0,2.38,.278]],
      [[0,2.99,-.532],[.784,3.01,-.379],[.794,3.017,.239],[0,2.997,.423]],
      [[0,3.41,-.435],[.828,3.438,-.341],[.803,3.442,.196],[0,3.403,.338]],
      [[0,3.55,-.27],[.612,3.557,-.232],[.65,3.558,.122],[0,3.549,.266]]
    ];
    sweep(chest,torso,[navy,shadow,iron],false);face(chest,iron,...torso[3]);
    face(chest,white,[line,2.709,-.461],[line2,2.759,-.433],[line2,3.009,-.515],[line,3.013,-.531]);
    face(chest,white,[line,3.011,-.543],[line2,3.009,-.52],[line2,3.453,-.437],[line,3.462,-.456]);
    face(chest,gold,[.38,3.03,-.504],[.945,3.246,-.42],[.933,3.427,-.405],[.406,3.208,-.476]);
    // Chevron across the backpack; segmented shock covers below
    face(chest,blue,[.088,3.103,.573],[.595,3.301,.557],[.721,3.57,.433],[.415,3.541,.422]);
    face(chest,sky,[.456,3.501,.49],[.741,3.601,.46],[.608,3.47,.519],[.424,3.431,.539]);
    face(chest,shadow,[0,3.117,.636],[.536,3.33,.527],[.491,3.051,.553],[0,2.857,.618]);
    face(chest,gold,[0,3.124,.649],[.52,3.328,.548],[.439,3.152,.583],[0,2.967,.651]);
    face(chest,lemon,[0,3.128,.655],[.543,3.35,.55],[.359,3.214,.621],[0,3.067,.665]);
    face(chest,shadow,[0,3.293,.616],[.154,3.209,.636],[.275,3.604,.376],[0,3.641,.351]);
    face(chest,navy,[.154,3.209,.638],[.243,3.233,.621],[.289,3.591,.396],[.269,3.61,.385]);
    for(let j=0;j<3;j++){
      const y=3.349+j*.085,z=.595-j*.057,w=.109+j*.021;
      face(chest,j===0?cyan:steel,[0,y,z],[w,y+.015,z-.002],[w,y+.046,z-.024],[0,y+.031,z-.022]);
    }
    face(chest,black,[0,3.33,.592],[.18,3.205,.628],[0,3.077,.679]);
    face(chest,cyan,[0,3.275,.614],[.111,3.202,.648],[0,3.129,.682]);
    face(chest,ice,[0,3.248,.625],[.066,3.197,.661],[0,3.16,.676]);
    for(let j=0;j<3;j++){
      const y=2.282+j*.138,z=.426+j*.023;
      face(chest,iron,[0,y,z],[.411,y+.083,z-.086],[.462,y+.21,z-.071],[0,y+.113,z+.028]);
      face(chest,steel,[0,y+.113,z+.028],[.462,y+.21,z-.071],[.383,y+.157,z-.022],[0,y+.072,z+.044]);
    }
    block(chest,black,.412,2.227,0,.336,.44,.57,.082);
    block(chest,blue,.51,2.196,.031,.281,.313,.651,.064);
    block(chest,gold,.524,2.284,.353,.201,.103,.079,.027);
    // Servo legs, knee guards, folding front wheels and hover skates
    // Shoulder plates close over the underside of the clamshell
    const guard=[
      [[.565,3.121,-.486],[.726,3.329,-.497],[.575,3.54,-.385],[.658,3.711,-.282]],
      [[1.178,3.017,-.563],[1.331,3.279,-.653],[1.182,3.551,-.674],[1.141,3.782,-.324]],
      [[1.647,3.178,-.29],[1.67,3.381,-.352],[1.589,3.62,-.381],[1.437,3.684,-.202]]
    ];
    for(const row of guard)for(const v of row)v[2]-=.157;
    sweep(chest,guard,[navy,blue,sky],false);
    face(chest,gold,[.66,3.115,-.71],[1.357,3.273,-.86],[1.351,3.39,-.88],[.698,3.201,-.73]);
    face(chest,white,[.842,3.66,-.656],[1.016,3.748,-.606],[1.119,3.528,-.855],[.897,3.542,-.78]);
    face(chest,black,[.631,3.724,-.293],[1.134,3.794,-.324],[1.433,3.705,-.21],[1.546,3.62,.214],[.63,3.62,.19]);
    const thigh=[
      bevel(0,-.876,0,.407,.439,.07),bevel(0,-.788,0,.578,.612,.135),
      bevel(0,-.315,0,.668,.696,.131),bevel(0,-.134,0,.493,.463,.073)
    ];
    sweep(leg,thigh,[blue,navy,white,steel,iron,steel,sky,navy]);
    face(leg,white,[-.161,-.787,.317],[.127,-.787,.317],[.202,-.345,.358],[-.224,-.345,.358]);
    face(leg,steel,[-.194,-.738,.343],[.131,-.738,.343],[.138,-.639,.344],[-.197,-.634,.344]);
    block(leg,black,0,-.098,0,.38,.32,.41,.075);
    lathe(leg,'x',0,-.834,0,[[-.301,0],[-.302,.232,black],[.289,.232,tread],[.309,.185,steel],[.313,.105,shadow],[.316,.005,cyan]],10);
    block(leg,shadow,.037,-.791,-.269,.559,.37,.288,.096);
    block(leg,lemon,.072,-.788,-.426,.363,.085,.065,.011);
    block(boot,black,0,.051,0,.695,.24,1.238,.134);
    block(boot,navy,0,.202,-.105,.701,.328,1.132,.158);
    block(boot,blue,.009,.341,-.291,.632,.275,.729,.103);
    block(boot,steel,0,.144,.542,.627,.079,.245,.04);
    face(boot,gold,[-.273,.393,.493],[0,.573,.498],[0,.674,.489],[-.21,.609,.49]);
    face(boot,lemon,[.273,.393,.493],[0,.573,.498],[0,.674,.489],[.21,.609,.49]);
    block(boot,gold,0,.127,-.671,.508,.095,.065,.017);
    const shin=[bevel(0,.258,.144,.614,.683,.144),bevel(0,.652,.105,.709,.719,.102),bevel(0,1.096,.021,.482,.442,.086)];
    sweep(boot,shin,[iron,blue,navy,blue,shadow,navy,blue,sky]);
    face(boot,sky,[.279,.268,.467],[.263,.685,.467],[.001,.924,.352],[-.278,.643,.467],[-.28,.245,.473]);
    face(boot,white,[-.143,.773,.461],[.002,.901,.371],[.149,.779,.465],[.002,.716,.502]);

    // Elbows and forearm cannons, with pulse ports on both ends
    block(hand,black,0,-.402,.035,.36,.889,.388,.09);
    block(hand,white,0,-.56,.03,.481,.438,.52,.056);
    block(hand,steel,0,-.767,.034,.495,.098,.492,.07);
    block(hand,shadow,0,-.283,0,.551,.194,.533,.044);
    lathe(hand,'x',0,-.043,0,[[-.401,0],[-.401,.263,black],[.301,.263,tread],[.315,0,shadow]],10);
    lathe(cannon,'z',0,0,0,[[-1.425,.001],[-1.42,.143,mint],[-1.434,.189,cyan],[-1.439,.241,black],[-1.354,.262,steel],[-1.255,.254,tread],[-1.239,.253,cyan],[-1.12,.253,black],[-.94,.313,blue],[-.389,.28,iron],[-.21,.291,shadow]],10);
    lathe(cannon,'z',0,0,0,[[-.992,.308],[-.911,.366,blue],[-.779,.368,navy],[-.73,.393,gold],[-.669,.409,lemon],[-.541,.396,blue],[.081,.345,navy],[.19,.319,sky],[.245,.254,blue],[.247,.223,black],[.235,.201,steel],[.23,.162,iron],[.244,.131,cyan],[.244,.055,black],[.244,0,mint]],8);
    sides.push({s,hood,rear,flank,wing,wf,wr,hand,cannon,leg,boot,jet,fire});
  }
  // Compression spine
  block(core,black,0,2.255,0,.855,.516,.588,.126);
  block(core,steel,0,2.54,0,.735,.274,.658,.128);
  block(core,shadow,0,2.112,.083,.677,.235,.612,.066);
  block(core,black,0,3.574,0,.455,.301,.494,.064);
  // Helmet with a wraparound luminous visor and gold lightning-bolt fins
  const helmet=[
    bevel(0,-.304,-.017,.512,.534,.106),bevel(0,-.081,0,.749,.737,.133),
    bevel(0,.164,0,.784,.741,.162),bevel(0,.334,0,.539,.603,.112),bevel(0,.405,0,.272,.361,.072)
  ];
  sweep(head,helmet.slice(0,2),[black,iron,shadow,navy,shadow,navy,shadow,iron]);
  sweep(head,helmet.slice(1,3),[black,black,navy,sky,blue,sky,navy,black]);
  sweep(head,helmet.slice(2),[blue,sky,blue,navy,blue,navy,blue,sky]);face(head,blue,...helmet[4]);
  plate(head,shadow,-.053,.053,[.393,-.163],[.538,.124],[.486,.241],[.269,.25]);
  for(const s of [-1,1]){
    const helmetHalf=part(head.g);helmetHalf.g.scale.x=s;
    face(helmetHalf,cyan,[0,.076,-.409],[.312,.143,-.355],[.269,.006,-.374],[0,-.073,-.421]);
    face(helmetHalf,ice,[0,-.097,-.427],[.137,-.063,-.387],[.117,-.244,-.357],[0,-.305,-.342]);
    face(helmetHalf,shadow,[0,.067,.378],[.272,.141,.359],[.26,-.123,.367],[0,-.176,.358]);
    face(helmetHalf,navy,[0,.101,.384],[.322,.172,.314],[.219,.021,.386],[0,-.034,.39]);
    face(helmetHalf,white,[.027,.176,.381],[.123,.176,.381],[.123,.106,.382],[.027,.081,.389]);
    face(helmetHalf,steel,[.035,-.119,.382],[.131,-.095,.382],[.131,-.059,.381],[.035,-.084,.382]);
    face(helmetHalf,lemon,[.302,.001,.29],[.375,.165,.254],[.381,-.042,.249],[.29,-.149,.22]);
    plate(helmetHalf,white,.027,.123,[.176,-.379],[.345,-.313],[.412,-.184],[.412,.181],[.34,.309],[.168,.381]);
    face(helmetHalf,white,[.027,.177,.38],[.124,.18,.38],[.124,.34,.307],[.027,.34,.307]);
    face(helmetHalf,white,[.027,.339,.307],[.124,.34,.307],[.124,.411,.183],[.027,.411,.183]);
    face(helmetHalf,white,[.027,.412,.183],[.124,.412,.183],[.124,.412,-.183],[.027,.412,-.183]);
    lathe(helmetHalf,'x',.386,-.036,0,[[-.032,.173],[.018,.173,black],[.043,.133,steel],[.051,.003,navy]],8);
    const bolt=[[.27,-.05,-.111],[.492,.124,-.115],[.601,.515,-.124],[.354,.181,-.173]];
    face(helmetHalf,gold,...bolt);
    face(helmetHalf,lemon,bolt[1],bolt[2],[.432,.153,-.196],bolt[0]);
    face(helmetHalf,ocher,bolt[0],bolt[1],[.49,.115,-.203],[.303,-.099,-.246]);
  }
  for(const e of sheets){
    for(let k=0;k<2;k++){
      if(!e.p[k].length)continue;
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(e.p[k],3));
      geometry.setAttribute('color',new THREE.Float32BufferAttribute(e.c[k],3));
      if(!k)geometry.computeVertexNormals();
      e.g.add(new THREE.Mesh(geometry,k?bright:paint));
    }
    delete e.p;delete e.c;
  }
  function pose(part,x,y,z,rx=0,ry=0,rz=0,scale=1){
    const g=part.g;
    g.position.set(x,y,z);
    g.rotation.set(rx,ry,rz,'YXZ');
    g.scale.setScalar(scale);
  }
  let spin=0;
  function update(dt,t,morph=0,speed=0,steer=0,boost=0,firePower=0){
    const m=THREE.MathUtils.smoothstep(morph,0,1), flare=sin(m*PI), extend=THREE.MathUtils.smoothstep(morph,.135,.822);
    const fold=THREE.MathUtils.smoothstep(morph,.29,.7);
    const deploy=THREE.MathUtils.smoothstep(morph,.19,.64);
    const drive=Math.min(1,speed/37),pulse=sin(t*7.12),hover=.056*pulse*m;
    rig.rotation.set(.089*flare,-steer*(.069+.115*m),-steer*(.046+.066*m));
    rig.position.y=.009*drive*(1-m)*sin(t*29)+.163*flare;
    suit.visible=extend>0;
    suit.scale.set(.25+.75*extend,.133+.867*extend,.4+.6*extend);
    suit.position.y=hover+.3*flare;
    pose(head,0,3.919,-.095,-.066,-steer*.176,.042*steer);
    pose(body,0,mix(.72,2.934+hover,m)+.26*flare,mix(0,.135,m),1.576*m,0,0,1-.313*m);
    spin=(spin-dt*speed/.488)%(2*PI);
    for(const {s,hood,rear,flank,wing,wf,wr,hand,cannon,leg,boot,jet,fire} of sides){
      const stride=s*(.237*drive*sin(t*3.56)+steer*.25),kick=Math.max(0,-stride)*.232;
      const fx=.685+s*steer*.132,fy=.151+kick+.022*pulse,fz=.104+stride;
      const recoil=m*firePower*.122;
      const handX=1.365+s*steer*.077,handY=2.357+hover+.061*s*cos(t*3.56),handZ=.067-stride*.32+recoil;
      pose(hood,mix(.79,fx+.066,m)+.356*flare,mix(.57,fy+.753,m)+.287*flare,mix(-1.53,fz,m),-1.568*m,.151*m+.22*flare,.071*m,1-.348*m);
      pose(rear,mix(.91,1.037,m)+.24*flare,mix(.59,3.339+hover,m)+.429*flare,mix(1.53,.119,m),-.101*m,-1.114*m,.117*m,1-.047*m);
      pose(wing,mix(.26,.71,m)+.198*flare,mix(1.42,3.562+hover,m)+.581*flare,mix(1.98,.197,m),-.401*m,-.184*m,.505*m,1+.037*m);
      wing.g.scale.z+=.459*m;
      pose(flank,mix(.94,handX,m)+.429*flare,mix(.59,handY,m)+.277*flare,mix(0,handZ-.411,m),-.083*m,0,.056*m,1-.429*m);
      wf.g.rotation.x=spin;wr.g.rotation.x=spin;
      hand.g.visible=cannon.g.visible=leg.g.visible=extend>0;
      boot.g.visible=deploy>0;
      pose(hand,flank.g.position.x-.11*extend,flank.g.position.y+.782*extend,mix(flank.g.position.z,handZ-.271,m),-.172,0,.144,extend);
      pose(cannon,flank.g.position.x,flank.g.position.y,mix(flank.g.position.z,handZ,extend),.014+.069*firePower,0,0,extend);
      pose(leg,.469*extend,suit.position.y+2.112*suit.scale.y,.036,-stride*.81,0,.168+s*steer*.17,extend);
      pose(boot,mix(.788,fx,m)+.242*flare,mix(rear.g.position.y-.25-.26*deploy,fy,fold),mix(1.673,fz,fold),-kick,.094,.035*s*steer,deploy);
      pose(jet,boot.g.position.x,mix(rear.g.position.y-.242,boot.g.position.y+.286,deploy),mix(2.322,fz+.572,fold),.113+.289*m,0,0,1-.12*m);
      fire.g.visible=speed>1 || m>.12;
      const size=.756+boost*.509+.069*sin(55*t+.9*s);
      fire.g.scale.set(size,size,(.193+.566*drive+boost*1.376+.146*flare)*(.9+.127*sin(t*63+s)+.075*cos(t*87)));
    }
  }
  update(0,0);
  return {root,update,muzzles,exhausts};
}
