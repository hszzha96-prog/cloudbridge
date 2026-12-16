import * as T from 'three'

// Sculpt small pieces in the local coordinates of each joint, bake to a
// single vertex-coloured mesh per joint, and share the result across copies.
const forms = new Map(), library = new Map()
const cloth = new T.MeshStandardMaterial({vertexColors:true, roughness:.71,metalness:.02})
const V = (x,y,z) => new T.Vector3(x,y,z)
const Y = V(0,1,0)
const gold=0xffb23d, sun=0xffe98b, brass=0xbe6826, milk=0xfff1d4, ivory=0xfffdf1,
  ink=0x231933, umber=0x692e26, rose=0xff8a8a, aqua=0x47f6f8, jade=0x35c471,
  leaf=0xbded4d, spruce=0x107064, ruby=0xed2942, lava=0xff6b20, purple=0x6637b4,
  night=0x312460, lilac=0xc688ff, azure=0x1464d7, steel=0x53658c, mint=0xabffde
const pair = [-1,1]
function shape(key,create){
  if(!forms.has(key)) forms.set(key,create())
  return forms.get(key)
}
function gemShape(points,ratio){
  return shape('gem'+points+'/'+ratio,()=>{
    const s=new T.Shape()
    for(let j=0;j<points*2;j++){
      const a=j*Math.PI/points, r=j%2?ratio:1
      s[j?'lineTo':'moveTo'](Math.sin(a)*r,Math.cos(a)*r)
    }
    s.closePath()
    const g=new T.ExtrudeGeometry(s,{depth:.32,bevelSize:.08,bevelThickness:.12,bevelSegments:1})
    g.translate(0,0,-.16)
    return g
  })
}
class Parts {
  p=[]; n=[]; c=[]; ix=[]
  add(g,color,loc,size,rot){
    const q=rot?.isQuaternion?rot:new T.Quaternion().setFromEuler(new T.Euler(...(rot||[])))
    const m=new T.Matrix4().compose(V(...loc),q,V(...size))
    const norm=new T.Matrix3().getNormalMatrix(m)
    const p=g.attributes.position, n=g.attributes.normal, v=V(0,0,0), col=new T.Color(color)
    const base=this.p.length/3
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).applyMatrix4(m)
      this.p.push(v.x,v.y,v.z)
      v.fromBufferAttribute(n,i).applyNormalMatrix(norm)
      this.n.push(v.x,v.y,v.z)
      // Warm skylight on the crown and cooler, slightly shaded undersides.
      const light=color===0xffffff?2.3:1+v.y*.17+v.z*.06
      this.c.push(col.r*light,col.g*light,col.b*(light+.055))
    }
    if(g.index)for(const i of g.index.array)this.ix.push(base+i)
    else for(let i=0;i<p.count;i++) this.ix.push(base+i)
  }
  ball(c,x,y,z,w,h=w,d=w,rz=0,rx=0,ry=0){
    const f=Math.max(w,h,d)>.38?20:Math.max(w,h,d)>.12?12:8
    this.add(shape('o'+f,()=>new T.SphereGeometry(1,f,Math.floor(f*.66))),c,[x,y,z],[w,h,d],[rx,ry,rz])
  }
  rod(c,a,b,r,R=r,sides=10){
    const p=V(...a), end=V(...b), d=end.clone().sub(p)
    if(d.lengthSq()<1e-8)return
    const ratio=+(R/r).toFixed(4)
    const q=new T.Quaternion().setFromUnitVectors(Y,d.clone().normalize())
    this.add(shape('rod'+ratio+'/'+sides,()=>new T.CylinderGeometry(ratio,1,1,sides)),c,p.lerp(end,.5).toArray(),[r,d.length(),r],q)
  }
  // Smooth pointed ears, tufts and petals. Local tip leans along the bend.
  petal(c,x,y,z,w,h,d,rz=0,rx=0,bend=0){
    const g=shape('petal'+bend,()=>{
      const g=new T.SphereGeometry(1,12,9), p=g.attributes.position
      for(let i=0;i<p.count;i++){
        const u=(p.getY(i)+1)*.5
        const f=1.45-Math.pow(u,.87)*1.1
        p.setXYZ(i,p.getX(i)*f+bend*u*u,u,p.getZ(i)*f)
      }
      g.computeVertexNormals()
      return g
    })
    this.add(g,c,[x,y,z],[w,h,d],[rx,0,rz])
  }
  ring(c,x,y,z,r,t,rx=0,rz=0,s=1){
    const ratio=+(t/r).toFixed(4)
    this.add(shape('ring'+ratio,()=>new T.TorusGeometry(1,ratio,6,20)),c,[x,y,z],[r,r*s,r],[rx,0,rz])
  }
  jewel(c,x,y,z,r,points=4,ratio=.42,ry=0,rz=0,s=1){
    this.add(gemShape(points,ratio),c,[x,y,z],[r,r*s,r],[0,ry,rz])
  }
  mesh(name){
    const g=new T.BufferGeometry()
    for(const [key,arr] of [['position',this.p],['normal',this.n],['color',this.c]])g.setAttribute(key,new T.Float32BufferAttribute(arr,3))
    g.setIndex(this.ix)
    const mesh=new T.Mesh(g,cloth)
    mesh.name=name;mesh.castShadow=true
    return mesh
  }
}

// Head, paws, tunic, trim, muzzle, iris. Keep the species readable on both teams.
const palette=[
  [0xff9227,0xffad4b,0x3c7abe,azure,milk,0x663223],
  [ivory,ivory,spruce,0x3ac477,ivory,0x075447],
  [ivory,ink,0x332641,ruby,ivory,0x271e35],
  [0x9291b8,0xd2d2e4,night,purple,0xeae7ff,0x5831a1],
  [0xe89f5e,0x733727,0x1a9e6e,leaf,milk,0x423339],
  [0xa25a33,0x753621,0x3e5478,gold,0xffc68b,0x3d2222],
  [0x85db40,0xbde846,0x233469,spruce,0xf0ffb0,0x132838],
  [0xfa511e,0x672329,0xb12238,lava,milk,0xc12026],
  [0x2365c7,0x124ab5,0x2277d1,aqua,ivory,0x163c89],
  [0xffc927,0x59342d,0xffb423,0xffe888,milk,0x462538],
  [0x8596b6,0x495478,0x354a66,0x339bd4,0xe3f4fd,0x122344],
  [ivory,0x7d4548,0xe35484,0xff9aa9,milk,0x7e3e59],
  [0x22bbe9,0x1a85bd,0x2c567c,aqua,ivory,0x102342],
  [0x282442,0x2f2258,0x311855,0x8d48e1,0xa7a2dc,0xbf4cfe],
  [0xffb221,0xffc553,0xb02a24,gold,milk,0x693122],
  [0xc67329,0x55303b,0x703424,0xffce62,milk,0x15fbe7],
  [ivory,ivory,0x739de4,0xb56bef,0xffdce6,0x512889],
  [0xff3f31,0xe52536,0x992040,0xffb233,0xffbb58,0x7e0927],
  [0x21d5a2,0x129d8b,0x15597e,0x6df7cc,milk,0x024751],
  [0xff8422,0xff4c16,0xd42c26,0xffd127,milk,0xc4200d],
  // 2.1 · hedgehog, hamster, octopus, tortoise, snow leopard
  [0xe9c49a,0x8a5a3a,0x2f8a4e,gold,0xfff0d8,0x5a2c0c],
  [0xf2a24c,0xffe1b8,0x8c5a32,0xd8342a,0xfff3dd,0x2a1a14],
  [0x9b63e0,0xb989f0,0x23305e,gold,0xc9a3f5,0x12a8a2],
  [0x9cc46a,0x86b25a,0x217a55,gold,0xeef3cf,0x2e5a2a],
  [0xeef1f6,0xffffff,0x8f9fbf,0x23b6b0,ivory,0x2b95e6]
]
function flower(h,x,y,z,r,c=ivory){
  for(let i=0;i<5;i++){
    const a=i*2*Math.PI/5
    h.ball(c,x+r*.64*Math.sin(a),y+r*.64*Math.cos(a),z,r*.4,r*.54,r*.24,-a)
  }
  h.ball(gold,x,y,z+.025,r*.43,r*.43,r*.32)
}
function horn(h,s,base,top,x=.25,y=.25){
  const a=[s*x,y,-.045], b=[s*(x+.105),y+.23,-.12], d=[s*(x+.085),y+.4,-.225]
  h.rod(base,a,b,.107,.078);h.rod(top,b,d,.079,.004)
  h.ball(base,...b,.077)
}
function ears(h,id,c){
  for(const s of pair){
    if([0,3,7,10,16,24].includes(id)){
      const fox=id===7
      const tip=[7,10].includes(id)?id===7?0x6f2029:0x414469:c
      const tilt=fox?.51:.39
      h.petal(tip,s*.262,.123,-.007,.174,fox?.60:.54,.142,-s*tilt,-.09,-s*.34)
      h.petal(fox?milk:id===3?0xf587c5:rose,s*.282,.223,.092,.101,fox?.394:.322,.058,-s*tilt,-.18,-s*.28)
    }
    if(id===1){
      h.ball(spruce,s*.216,.398,-.075,.163,.514,.14,-s*.31,-.13)
      h.ball(ivory,s*.22,.441,-.033,.15,.47,.138,-s*.31,-.13)
      h.ball(0xff939a,s*.243,.502,.041,.088,.328,.077,-s*.31,-.15)
    }
    if([2,5,14,20,21].includes(id)){
      const t=id===2?ink:id===14?gold:id===20?0x8a5a3a:c
      const k=id===21?1.12:id===20?.8:1
      h.ball(t,s*.359,.339,-.036,.174*k,.185*k,.105)
      h.ball(id===2?0x574254:id>=20?0xffa3a8:0x9f4226,s*.368,.35,.031,.107*k,.115*k,.064)
    }
    if([4,11,17,18].includes(id)){
      const tilt=id===11?2:1.13
      h.petal(c,s*.312,.131,.016,.128,.39,.113,-s*tilt,-.13,-s*.27)
      h.petal(id<=11?rose:sun,s*.335,.139,.107,.072,.284,.047,-s*tilt,-.12,-s*.27)
    }
    if([4,18].includes(id)){
      const t=id===4?0x994824:gold
      const a=[s*.22,.306,-.072], b=[s*.345,.519,-.095], e=[s*.314,.701,-.064], f=[s*.478,.615,-.093]
      h.rod(t,a,b,.073,.055)
      for(const p of [e,f]){
        h.rod(t,b,p,.056,.04)
        h.ball(t,...p,.041)
      }
      h.ball(t,...b,.056)
      h.ball(leaf,s*.435,.472,-.054,.109,.048,.061,s*.38)
    }
  }
}
function face(h,eyes,id){
  const [fur,,,,muzzle,iris]=palette[id]
  const beak=[8,13,15,19].includes(id), round=[1,2,5,9,11,15].includes(id)
  const radius=round?.47:.433
  if(id===22)h.ball(fur,0,.05,-.02,.52,.52,.47)
  else h.ball(fur,0,0,0,id===21?.56:.515,radius,.444)
  if(id===22){
    for(let i=0;i<9;i++)h.ball(0xc596ff,Math.sin(i*2.1)*.32,.28+Math.cos(i*1.7)*.16,.25+Math.cos(i*2.1)*.12,.045)
    h.ball(ink,0,-.205,.43,.07,.025,.02)
  }
  if(id===20){
    h.ball(muzzle,0,-.17,.3,.24,.17,.22)
    h.ball(muzzle,0,-.16,.44,.13,.1,.12)
    h.ball(ink,0,-.12,.55,.065,.055,.05)
    h.ball(umber,0,-.235,.45,.05,.014,.012)
  }
  if(id===24)for(const [x,y,z] of [[-.2,.3,.28],[.2,.3,.28],[0,.36,.27],[-.34,.12,.24],[.34,.12,.24],[-.1,.25,.36],[.1,.25,.36]])
    h.ball(0x5b6378,x,y,z,.045,.035,.02)
  if([0,1,2,3,4,5,7,10,14,16,21,24].includes(id)){
    h.ball(muzzle,0,-.206,.317,.263,.166,.136)
    for(const s of pair) h.ball(muzzle,s*.075,-.152,.407,.122,.09,.073)
    h.ball(id===1||id===16?rose:ink,0,-.092,.488,id===2?.071:.053,.039,.035)
    for(const s of pair)h.ball(id===1?0xda6471:umber,s*.034,-.184,.48,.037,.014,.013,s*.29)
    if(id===1)h.ball(ivory,0,-.216,.472,.035,.025,.014)
  }
  if(beak){
    if(id===8)for(const s of pair)h.ball(ivory,s*.145,-.069,.254,.294,.345,.185,-s*.32)
    if(id===19)for(const s of pair)h.ball(sun,s*.142,-.109,.244,.263,.263,.184,-s*.35)
    const c=id===13?0x9182c4:id===8?0xff8b15:gold
    h.ball(id===13?night:brass,0,-.161,.433,.087,.064,.073)
    h.rod(c,[0,-.093,.393],[0,-.15,.604],.118,.01,6)
  }
  if([6,9,11,12,17,18,23].includes(id)){
    const dragon=[17,18].includes(id)
    const w=id===12||id===6?.41:dragon?.273:.343
    h.ball(muzzle,0,-.161,.269,w,.216,dragon?.283:.181)
    if(dragon)for(const s of pair) h.ball(umber,s*.084,-.098,.535,.027,.021,.012)
    if(id===11)h.ball(rose,0,-.114,.45,.046,.032,.024)
    h.ball(id===11?0xb23c63:ink,0,-.201,dragon?.55:.448,.073,id===12?.041:.017,.009)
    if(id===12)for(const s of pair)h.rod(ivory,[s*.049,-.17,.458],[s*.035,-.224,.467],.023,.001,5)
  }
  for(const s of pair){
    let x=.217,y=.017,z=.402,r=.088
    if(id===2){
      x=.221;y=.019
      h.ball(ink,s*.237,-.004,.355,.146,.182,.081,s*.62,.01,s*.47)
      z=.443;r=.084
    }
    if(id===6){
      x=.26;y=.242;z=.325;r=.096
      h.ball(fur,s*x,.257,.17,.222,.222,.178)
      h.ball(ivory,s*x,.26,.264,.164,.163,.107)
      z=.363
    }
    if(id===15){
      x=.222;y=.035;z=.48;r=.127
      h.ball(0x492332,s*x,y,.342,.229,.229,.126)
      h.ring(gold,s*x,y,.43,.195,.033)
      h.ring(brass,s*x,y,.441,.151,.012)
    }
    if([0,3,4,11,16,21,22].includes(id))r=.094
    if(id===22){y=.07;r=.112}
    if(id===23){y=.06;r=.08}
    if([8,19].includes(id))z=.426
    if([11,17,18].includes(id))y=.046
    const a=s*.35
    if([2,13,15].includes(id))eyes.ball(id===2?ivory:iris,s*x,y,z-.013,r*1.28,r*1.49,.051,0,0,a)
    eyes.ball(ink,s*x,y,z,r,r*1.25,.058,0,0,a)
    eyes.ball(iris,s*x-s*.005,y-r*.38,z+.021,r*.836,r*.8,.043,0,0,a)
    eyes.ball(ink,s*x+s*.004,y+r*.12,z+.019,r*.738,r*.924,.048,0,0,a)
    eyes.ball(0xffffff,s*x-r*.212,y+r*.566,z+.062+s*.006,r*.33,r*.33,r*.019+.012)
    eyes.ball(0xffffff,s*x+r*.367,y-r*.58,z+.061-s*.012,r*.148,r*.148,.009)
    if([0,2,5,7,10,12,13,14,17,18,19,23,24].includes(id)){
      const c=[12,13,14,17,18,19].includes(id)?sun:id===2?ink:id===23?ivory:id===24?0x5b6378:umber
      h.ball(c,s*.22,y+.153,id===2 ? .396 : .369,.093,.029,.038,s*.36,-.26,a)
    }
    if([0,1,3,4,6,7,8,9,11,16,20,21,22].includes(id)){
      h.ball(id===6?0xff8a66:rose,s*.326,-.098,id===8?.403:.332,.068,.039,.026,s*.04,.13,s*.57)
    }
    if([0,7,10,14].includes(id)){
      const fluff=id===10?muzzle:fur
      h.petal(fluff,s*.321,-.017,.056,.113,.269,.102,-s*2.12)
      h.petal(fluff,s*.296,-.062,.092,.113,.243,.111,-s*2.45)
      if(id===0)for(let i=0;i<2;i++)h.ball(0xb24521,s*.432,-.029-i*.064,.219,.085,.022,.031,s*.17,0,s*.98)
    }
  }
}
function crown(h,id,team){
  const [fur]=palette[id]
  switch(id){
    case 0:
      for(const s of [-1,0,1]) h.ball(0xb94719,s*.128,.303,.298,.041,s?.092:.123,.028,s*.26,-.747,s*.28)
      h.ring(gold,-.434,.347,.067,.073,.019,0,.12)
      h.jewel(sun,-.44,.266,.091,.052)
      break
    case 1:
      h.ball(spruce,0,.017,-.091,.574,.534,.47)
      h.ball(0x48be60,0,.045,.053,.55,.493,.331)
      h.petal(leaf,-.298,.293,.205,.102,.369,.063,1.033,.142,-.5)
      h.petal(0x59e381,-.297,.282,.198,.102,.313,.085,.2,.019,-.47)
      flower(h,-.334,.298,.284,.119)
      break
    case 2:
      h.ball(ruby,0,.225,.007,.453,.148,.397)
      h.jewel(gold,0,.27,.377,.091,4,.64)
      h.jewel(ruby,0,.27,.402,.044)
      for(const a of [.82,1.42])h.petal(ruby,-.391,.194,-.108,.077,.351,.055,a,-.29,-.27)
      break
    case 3:
      h.ball(night,0,.352,-.06,.615,.069,.566,-.117,.036)
      h.ball(purple,0,.382,-.057,.557,.056,.517,-.117,.036)
      h.rod(purple,[0,.365,-.02],[.028,.686,-.156],.418,.229,16)
      h.rod(purple,[.025,.662,-.146],[.29,.838,-.178],.232,.048,16)
      h.ball(purple,.028,.667,-.148,.221,.204,.222)
      h.rod(night,[.002,.402,-.039],[.009,.524,-.077],.407,.34,16)
      h.rod(gold,[.008,.504,-.069],[.012,.53,-.08],.366,.35,16)
      h.jewel(sun,.006,.481,.344,.149,5,.52)
      h.jewel(0xe74996,.006,.478,.389,.061)
      h.jewel(lilac,.167,.673,.058,.067)
      h.ball(gold,.314,.82,-.174,.077)
      break
    case 4:
      for(let i=-1;i<=1;i++)h.petal(i?jade:leaf,i*.034,.247,.22,.108,i?.336:.397,.074,i*.89,-.466,i*.28)
      for(const s of pair)for(let j=0;j<2;j++) h.ball(milk,s*(.1+j*.067),.204+j*.069,.38-j*.084,.034,.04,.027)
      flower(h,.185,.352,.249,.111,0xffb549)
      break
    case 5:
      h.ball(steel,0,.283,-.076,.512,.257,.458)
      h.ball(gold,0,.194,0,.519,.088,.432)
      h.ball(steel,0,.215,.03,.503,.079,.424)
      h.jewel(gold,0,.214,.455,.123,4,.68)
      h.jewel(team,0,.214,.491,.077,4,.65)
      for(const s of pair)horn(h,s,milk,ivory,.361,.252)
      h.petal(team,.004,.404,-.043,.122,.353,.117,-.15,-.856)
      break
    case 6:
      h.ball(night,0,.054,.019,.525,.091,.438)
      h.ball(0x219b81,0,.072,.019,.524,.081,.444)
      h.jewel(gold,0,.064,.472,.078)
      h.petal(leaf,.013,.312,-.04,.104,.377,.102,-.33,-.426,.63)
      break
    case 7:
      for(const s of pair)h.petal(milk,s*.164,-.242,.261,.096,.311,.072,-s*.939,.222)
      h.petal(sun,.005,.218,.216,.102,.424,.085,.21,-.564,-.65)
      h.jewel(ruby,0,.263,.389,.089,4,.46,0,0,1.3)
      break
    case 8:
      for(let i=-1;i<=1;i++){
        const a=[i*.197,.243,.124],b=[i*.264,.41,.041]
        h.rod(0x45defe,a,b,.062,.115,5)
        h.rod(0xb8fcfe,b,[i*.373,i?.589:.69,-.041],.115,.002,5)
      }
      h.jewel(0xffffff,0,.289,.333,.131,6,.42)
      break
    case 9:
      for(const s of pair){
        h.rod(ink,[s*.15,.342,.017],[s*.298,.617,.027],.026)
        h.ball(ink,s*.303,.609,.025,.081)
        h.ball(gold,s*.303,.629,.036,.069)
      }
      h.ball(ink,0,.184,-.086,.515,.257,.39)
      flower(h,-.294,.305,.3,.14)
      break
    case 10:
      h.petal(steel,0,.201,.211,.152,.432,.096,.31,-.736,.72)
      h.petal(0xc0d5ec,.141,.255,.169,.091,.339,.104,-.34,-.45,.44)
      for(const s of pair) h.ball(steel,s*.355,.071,.259,.122,.036,.034,s*.45,0,s*.77)
      h.jewel(milk,0,.263,.353,.073)
      break
    case 11:
      for(let i=-3;i<=3;i++){
        const a=i*.413
        h.ball(ivory,Math.sin(a)*.414,.426*Math.cos(a),.091,.176,.174,.166)
      }
      h.ball(ivory,0,.315,.277,.216,.16,.14)
      for(const s of pair)h.ring(gold,s*.421,.192,.157,.123,.046)
      flower(h,-.264,.293,.36,.152,0xff739c)
      break
    case 12:
      h.petal(0x1275d8,0,.305,.027,.067,.466,.187,-.043,-.351)
      for(const s of pair){
        h.petal(fur,s*.281,-.025,-.018,.131,.49,.124,-s*1.991,-.56)
        for(let i=-1;i<=1;i++)h.ball(0x105586,s*(.447+i*.026),-.064,.225-i*.047,.016,.073,.023,s*.132,.012,s*.94)
      }
      break
    case 13:
      h.ball(night,0,.014,-.09,.583,.519,.476)
      for(let i=-1;i<=1;i++)h.petal(i?purple:night,0,.208,.067,.134,i?.461:.624,.129,i*.64,-.48,i*.18)
      h.jewel(lilac,0,.247,.386,.141,4,.55,0,0,1.12)
      h.jewel(purple,0,.247,.43,.071)
      break
    case 14:
      for(let i=0;i<14;i++){
        const a=i*Math.PI/7
        h.petal(i%2?0xe44319:0xf36c12,.298*Math.sin(a),.259*Math.cos(a),-.101,.187,.459,.241,-a,0,.68)
      }
      h.rod(gold,[0,.326,.072],[0,.451,.059],.252,.275,12)
      for(let i=0;i<5;i++){
        const a=i*Math.PI*.4
        h.rod(gold,[.203*Math.sin(a),.394,.203*Math.cos(a)+.065],[.285*Math.sin(a),i?.621:.683,.264*Math.cos(a)+.048],.108,.006,6)
      }
      h.jewel(ruby,0,.462,.352,.087,4,.62)
      break
    case 15:
      h.ball(0x68323e,0,.302,-.072,.458,.234,.416)
      h.ring(gold,0,.401,-.049,.326,.044,Math.PI/2)
      h.ball(aqua,0,.513,-.06,.116,.126,.108)
      for(const s of pair){
        h.petal(gold,s*.059,.218,.415,.077,.494,.062,-s*1.26,-.38,-s*.28)
        h.ball(gold,s*.467,.041,-.02,.107,.197,.132)
        h.rod(brass,[s*.417,.15,-.06],[s*.552,.473,-.164],.079,.018)
        h.ball(aqua,s*.552,.466,-.161,.056)
      }
      break
    case 16:
      h.rod(gold,[0,.267,.19],[0,.778,.169],.116,.003,10)
      for(let i=0;i<3;i++)h.ring(sun,0,.323+i*.124,.19-i*.005,.099-i*.028,.018,Math.PI/2)
      for(let i=0;i<3;i++)h.petal([0xff82c4,0xb162ed,0x57b7ff][i],-.36+.135*i,.142,.284-.089*i,.144,.476,.144,-.565,-.641,.31)
      h.jewel(0xf25aba,0,.201,.41,.084,4,.52)
      break
    case 17:
      for(const s of pair)horn(h,s,gold,sun)
      for(let i=-1;i<=1;i++)h.petal(i?lava:gold,.026*i,.24,.091,.117,.423,.104,.51*i,-.53)
      h.jewel(sun,0,.274,.353,.073)
      break
    case 18:
      for(const s of pair){
        for(let i=0;i<3;i++)h.petal(i===1?spruce:jade,s*.273,.18-i*.134,-.081,.136,.442,.105,-s*(.627+i*.588),-.388,-s*.3)
        const a=[s*.139,-.186,.503],b=[s*.394,-.232,.446],e=[s*.581,-.143,.374]
        h.rod(sun,a,b,.024,.021);h.rod(sun,b,e,.021,.006)
      }
      h.petal(mint,.007,.26,.199,.139,.456,.086,0,-.815,-.74)
      h.jewel(sun,0,.25,.381,.097)
      break
    case 20:
      // Rows of quills sweep back from the brow.
      for(let row=0;row<4;row++)for(let i=-3;i<=3;i++){
        const a=i*.36,y=.32-row*.13,z=.12-row*.17
        h.petal(row%2?0x6b4128:0x8f5a34,Math.sin(a)*(.36+row*.03),y+Math.cos(a)*.08,z,.085,.42,.085,-a*.9,-1.05-row*.25)
      }
      for(let i=-2;i<=2;i++)h.ball(sun,Math.sin(i*.4)*.4,.62-Math.abs(i)*.06,-.05,.03)
      break
    case 21:
      h.ball(0xc9d3e6,0,.2,-.02,.53,.33,.47)
      h.ball(gold,0,.17,.02,.54,.06,.47)
      h.jewel(ruby,0,.2,.44,.07,4,.6)
      for(let i=0;i<4;i++)h.petal(i%2?0xff5a45:0xd8342a,0,.47+i*.02,.05-i*.1,.11,.4,.08,0,-.9-i*.3,.4)
      break
    case 22:
      h.ball(night,0,.5,-.05,.38,.06,.34,0,-.2)
      h.rod(night,[0,.5,-.05],[0,.72,-.14],.26,.16,12)
      h.ring(gold,0,.54,-.06,.3,.035,Math.PI/2-.2)
      h.jewel(aqua,0,.6,.22,.09,6,.5)
      for(const s of pair)h.ball(0xc596ff,s*.47,.0,.05,.12,.09,.09)
      break
    case 23:
      for(let i=-2;i<=2;i++)h.petal(ivory,i*.08,-.28,.33-Math.abs(i)*.04,.1,.38,.07,Math.PI+i*.18,.35)
      for(const s of pair)h.ball(ivory,s*.22,.16,.38,.09,.03,.03,s*.3)
      h.ball(jade,0,.22,.02,.52,.08,.46)
      h.jewel(mint,0,.25,.45,.085,6,.55)
      break
    case 24:
      h.jewel(aqua,0,.31,.38,.075,6,.5)
      h.ring(gold,0,.31,.36,.09,.016)
      break
    case 19:
      for(const s of pair)for(let i=0;i<3;i++)h.petal([ruby,lava,gold][i],s*.167,.011+i*.027,-.113,.127,.61,.147,-s*(1.494-i*.36),-.218,-s*.68)
      for(let i=-1;i<=1;i++)h.petal(i?ruby:sun,0,.242,.158,.14,i?.498:.583,.096,i*.441,-.649,.72)
      h.jewel(0xf82f32,0,.261,.374,.111,4,.46,0,0,1.25)
      h.jewel(sun,0,.266,.405,.061)
      break
  }
}
function outfit(b,id,team){
  const [fur,,coat,trim]=palette[id]
  b.ball(coat,0,.388,0,.308,.309,.269)
  b.ball(id===9?umber:trim,0,.318,.028,.31,.085,.266)
  b.ball(team,0,.56,.031,.382,.118,.313)
  if(id!==0)b.ball(trim,0,.581,.069,.353,.081,.31)
  b.petal(team,-.098,.553,.268,.128,.267,.062,2.961,.368)
  b.jewel(gold,.001,.519,.356,.105,4,.63)
  b.jewel(team,.001,.519,.381,.066,4,.65)
  b.jewel(sun,.001,.52,.401,.029)
  // Cape with a fine gold edge and team-coloured ribbons behind the neck.
  b.rod(gold,[0,.15,-.19],[0,.192,-.18],.366,.355,16)
  b.rod(id===1?spruce:coat,[0,.184,-.183],[0,.62,-.077],.366,.211,16)
  for(const s of pair)b.petal(team,s*.076,.544,-.193,.126,.53,.071,-s*2.37,.635,-s*.47)
  if([0,10,14,17,18].includes(id)){
    const r=[10,17,18].includes(id) ? .15 : .111
    b.petal(id===10?steel:fur,-.152,.273,-.295,r,.642,.119,1.017,-.37,.176/r)
    if(id===17)b.petal(gold,-.604,.631,-.464,.104,.28,.088,-.32,-.136,.17)
    else b.ball(id===14?lava:milk,-.606,.706,-.468,.096,.132,.094,.03,-.18)
    if(id===0)for(let i=0;i<2;i++)b.ball(0xc94b13,-.43-.091*i,.461+.111*i,-.363-.035*i,.105,.043,.115,-.707,-.181)
  }
  if(id===7){
    for(const s of pair){
      b.petal(lava,s*.178,.236,-.321,.204,.642,.196,-s*1.015,-.317,-s)
      b.petal(milk,s*.535,.553,-.435,.133,.396,.131,0,-.245,s*.72)
      b.petal(0xe53212,s*.19,.255,-.341,.164,.604,.16,-s*1.66,-.43,-s*.69)
      b.petal(sun,s*.647,.268,-.363,.091,.241,.094,-s*1.245,-.239,-s*.39)
    }
  }
  if(id===9)for(const s of pair){
    b.ball(mint,s*.483,.554,-.284,.139,.352,.066,-s*.984,-.243)
    b.ball(ivory,s*.48,.342,-.215,.115,.241,.057,-s*1.848,-.197)
  }
  if(id===20)for(let i=-3;i<=3;i++)for(let row=0;row<2;row++)
    b.petal(row?0x6b4128:0x8f5a34,i*.09,.5-row*.16,-.24-row*.04,.07,.36,.07,i*.25,-2.3+row*.2)
  if(id===22)for(let i=0;i<6;i++){
    const a=i*Math.PI/3+.5
    b.petal(i%2?fur:palette[id][1],Math.sin(a)*.27,.17,Math.cos(a)*.24,.1,.34,.09,Math.sin(a)*1.6,Math.cos(a)*1.6,.5)
  }
  if(id===23){
    b.ball(0x1d5a3a,0,.43,-.24,.43,.43,.3)
    b.ball(jade,0,.45,-.26,.4,.4,.29)
    for(const [x,y] of [[0,.45],[-.2,.58],[.2,.58],[-.2,.32],[.2,.32],[0,.7],[0,.2]])b.jewel(gold,x,y,-.5-.15*(1-Math.hypot(x,y-.45)*2),.09,6,.86)
  }
  if(id===24){
    for(const s of pair)b.petal(trim,s*.08,.56,-.2,.12,.5,.07,-s*2.6,.5,-s*.3)
    b.petal(fur,0,.2,-.32,.1,.75,.1,.4,-2.2,.5)
    for(let i=0;i<3;i++)b.ball(0x5b6378,.0,.32-i*.03,-.52-i*.18,.035)
  }
  if([13,15,16,17,19].includes(id)){
    for(const s of pair)for(let i=0;i<3;i++){
      const c=({13:[purple,night,lilac],15:[brass,gold,sun],16:[0x77d1f4,ivory,milk],17:[0x8d1526,ruby,lava],19:[ruby,lava,gold]})[id]
      b.petal(c[i],s*.166,.362,-.27+i*.053,.131-i*.013,.739-i*.061,.086,-s*(.87+i*.463),-.326,-s*.45)
    }
  }
}
function paw(a,id,s,team){
  const [,paws,coat,trim]=palette[id]
  const wing=[8,9,13,15,16,19].includes(id)
  a.ball(coat,s*.051,-.078,.056,.124,.169,.123,s*.391,-.436)
  if([0,5,10,12,14,15,17,24].includes(id)){
    a.ball(gold,s*.064,-.016,.037,.154,.116,.164)
    a.ball(id===5?steel:trim,s*.064,.017,.039,.139,.117,.149)
    a.ball(sun,s*.178,.038,.087,.036)
  }
  if(wing){
    for(let i=0;i<3;i++)a.petal(i===2?trim:paws,s*.044,-.038,.082+i*.028,.087,.376-i*.049,.071,-s*(1.935+i*.343),-.286)
  }
  const angry=id===2||id===6||id===14||id===24
  const x=s*.131, z=angry?.317:.235
  a.rod(angry?ruby:gold,[s*.083,-.136,.13],[x,-.14,z-.012],.117,.105)
  a.ball(paws,x,-.147,z,angry?.16:.124,angry?.171:.118,angry?.157:.122)
  if(angry) {
    for(const k of [-1,0,1])a.ball(trim,x+.071*k,-.085,z+.111,.037,.041,.027)
    a.ball(id===2?rose:gold,x,-.159,z+.137,.061,.059,.032)
  }
  if(id===21&&s===1){
    a.rod(brass,[.13,-.13,.25],[.13,-.07,.35],.03)
    a.rod(0xdfe8f5,[.13,-.07,.35],[.13,.25,.47],.04,.012,4)
  }
  if([0,5,10,12,20].includes(id)&&s===1){
    const r=id===5?.293:.242
    const c=id===0?team:id===5?steel:id===20?0x8a5a2a:trim
    a.ball(gold,.164,-.063,.338,r*.874,r,r*.461)
    a.ball(c,.164,-.061,.375,r*.792,r*.916,r*.398)
    a.jewel(sun,.164,-.061,.469,r*.557,4,.527,0,0,1.16)
    a.jewel(c,.164,-.061,.505,r*.27,4,.55)
  }
  if([1,3,4,7,8,11,13,16,18,22,23].includes(id)&&s===-1){
    const c=({1:leaf,3:lilac,4:leaf,7:lava,8:aqua,11:rose,13:purple,16:0xeeaaff,18:mint,22:aqua,23:mint})[id]
    a.rod(brass,[-.092,-.361,.312],[-.35,.297,.362],.029,.041)
    a.rod(gold,[-.258,.077,.353],[-.377,.365,.366],.048,.059)
    a.ball(gold,-.092,-.361,.312,.055)
    if(id===7){
      a.petal(lava,-.375,.247,.384,.158,.413,.107,-.098,0,.623)
      a.petal(sun,-.375,.256,.439,.086,.277,.071,.028)
    }else if([1,4,11].includes(id)){
      for(const sign of pair)a.petal(jade,-.34,.183,.356,.074,.235,.055,-sign*1.174)
      if(id===1)a.petal(leaf,-.39,.223,.377,.126,.316,.061,.24,.031,.236)
      else flower(a,-.379,.367,.378,.142,id===4?ivory:rose)
    }else{
      a.ring(gold,-.374,.342,.373,.137,.026)
      a.jewel(c,-.374,.342,.387,.159,id===3?5:id===8?6:4,.53)
      a.jewel(ivory,-.374,.342,.43,.062,4,.35)
    }
  }
}
function craft(id,side){
  const team=side===0?0x137cff:0xf3304c, [fur,paws]=palette[id]
  const h=new Parts(),eyes=new Parts(),b=new Parts()
  face(h,eyes,id);ears(h,id,fur);crown(h,id,team)
  outfit(b,id,team)
  const body=b.mesh('coat'),head=h.mesh('head'),gaze=eyes.mesh('eyes')
  body.add(head);head.add(gaze)
  const feet=[]
  for(const s of pair){
    const f=new Parts(),a=new Parts()
    paw(a,id,s,team)
    f.ball(paws,0,-.081,.027,.109,.161,.118)
    f.ball(id===0||id===5?steel:paws,0,-.162,.069,.142,.111,.177)
    f.ball(palette[id][3],0,-.097,.033,.143,.054,.138)
    const arm=a.mesh('paw'+s),foot=f.mesh('foot'+s)
    arm.position.set(s*.261,.475,.044);foot.position.set(s*.159,.271,.019)
    body.add(arm);feet.push(foot)
  }
  return {body,feet}
}
export function makeHero(id,side=0){
  id=Number(id)
  if(!Number.isInteger(id)||!palette[id])throw new RangeError('英雄编号无效')
  side=Number(side)===1?1:0
  const key=id*2+side
  if(!library.has(key))library.set(key,craft(id,side))
  const model=library.get(key), root=new T.Group()
  const body=model.body.clone(), feet=model.feet.map(f=>f.clone())
  const [head,...arms]=body.children, gaze=head.children[0]
  root.add(body,...feet)
  root.name='hero-'+id
  const phase=id*2.387+side*1.057
  root.userData.animate=(t,walk=0,hit=0)=>{
    const breath=Math.sin(t*3.08+phase),swing=Math.sin(t*14+phase)
    const step=walk*swing, raised=walk*Math.abs(swing)
    const blink=(t+phase)%3.93
    body.position.y=.014+breath*.014+raised*.048+hit*.042
    body.rotation.x=.075*walk+.081*hit
    body.rotation.y=step*.075-hit*.149
    head.position.set(0,.994+breath*.013,.031)
    head.rotation.set(-.461-.022*breath+.054*hit,.05*Math.sin(t*1.72+phase),.023*breath-.047*step)
    gaze.scale.y=blink>3.8?Math.max(.09,Math.abs(blink-3.865)/.065):1
    gaze.position.y=(1-gaze.scale.y)*(id===6 ? .242 : .024)
    for(let i=0;i<2;i++){
      const stroke=step*pair[i],a=arms[i],f=feet[i]
      a.rotation.x=.39*stroke+.046*breath-(i===0?.94:.67)*hit
      a.rotation.z=pair[i]*(.047*breath+.14*walk+.233*hit)
      a.position.z=.044+hit*(i===0?.178:.11)
      f.rotation.x=-stroke*.678
      f.position.y=.273+Math.max(.105*stroke,-.061*stroke)
      f.position.z=.019+stroke*.058
    }
  }
  root.userData.animate(0)
  return root
}
