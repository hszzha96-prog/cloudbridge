// 云桥战纪 · 翼泉双港。每座塔、每面旗与整块地形分批，棋子移动时无需重建静态网格。
import * as THREE from 'three'

const TAU = Math.PI * 2
const gold = 0xffbc48, bright = 0xffe995, brass = 0xb5723e
const cream = 0xffedbf, ivory = 0xfff3d6
const heraldry = [
  {shadow:0x194797, dark:0x215cc4, mid:0x248bff, light:0x63dfff, gem:0x99faff},
  {shadow:0x8e2747, dark:0xcc2945, mid:0xf74239, light:0xff8b58, gem:0xffd87d}
]

// Arena skins recolour the same procedural island. Team colours stay untouched.
const H=new THREE.Color()
function hsl(c){const o={};c.getHSL(o);return o}
export const themes=[
  {name:'翼泉双港',light:[0xfafcff,0xffdfd5,1.94,0xfff3da,2.05,0xb8e9ff,1.08]},
  {name:'霜晶雪港',light:[0xeef6ff,0xd5e6ff,2.05,0xf2f8ff,1.9,0xbfe6ff,1.25],weather:'snow',
    map({h,s,l}){
      const d=h*360
      if(d>=60&&d<172)return l<.45?{h:.53,s:.38,l:.22+l*.35}:{h:.57,s:.28,l:.84+l*.14}
      if(d>=172&&d<205)return {h:.54,s:s*.55,l:Math.min(.95,l*1.12+.06)}
      if(d>=22&&d<58&&s<.75)return {h:.6,s:s*.28,l:Math.min(.95,l*1.05)}
      if(d>=230&&d<330&&s<.4)return {h:.6,s:.22,l}
      return {h,s,l}
    },
    tree:c=>H.setHex(c).clone().setHSL(.5,.42,.24+hsl(H.setHex(c)).l*.2)},
  {name:'熔岩火港',light:[0xffd9c2,0x5a2a26,1.55,0xffb27a,2.3,0xff6a3a,1.4],weather:'ember',
    map({h,s,l}){
      const d=h*360
      if(d>=60&&d<172)return {h:.03,s:.12,l:.07+l*.2}
      if(d>=172&&d<205)return {h:.03+l*.09,s:1,l:.42+l*.3}
      if(d>=22&&d<58&&s<.75)return {h:.05,s:s*.7,l:l*.72}
      if(d>=230&&d<330&&s<.4)return {h:.02,s:.28,l:l*.62}
      return {h,s,l}
    },
    tree:c=>H.setHex(c).clone().setHSL(.07,.35,.16+hsl(H.setHex(c)).l*.18)},
  {name:'星夜樱港',light:[0xa9b8ff,0x3a2a5a,1.45,0xd6dcff,1.25,0xff9be0,1.3],weather:'petal',
    map({h,s,l}){
      const d=h*360
      if(d>=60&&d<172)return {h:.42,s:s*.7,l:l*.62}
      if(d>=172&&d<205)return {h:.66,s:.75,l:l*.75}
      if(d>=22&&d<58&&s<.75)return {h:.74,s:.22,l:l*.86}
      if(d>=230&&d<330&&s<.4)return {h:.7,s:.3,l:l*.8}
      if(s>.5&&l>.55)return {h:.92,s:.75,l:.8}
      return {h,s,l}
    },
    tree:c=>H.setHex(c).clone().setHSL(.93,.62,.62+hsl(H.setHex(c)).l*.2)}
]
export function createArena(scene,skin=0) {
  const theme=themes[skin]||themes[0]
  const towers=[[],[]], flags=[], mills=[], drops=[], streams=[], sparks=[]
  const board = new THREE.Group()
  board.name = theme.name
  scene.add(board)
  let seed=23762
  const rnd=() => ((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const range=(a,b)=>a+(b-a)*rnd(), pick=a=>a[Math.floor(rnd()*a.length)]
  const palette=new Map()
  let raw=false
  const col=c=>{
    if(typeof c!=='number')return c
    const key=raw||!theme.map?c:c+'~'
    if(!palette.has(key)){
      const v=new THREE.Color(c)
      if(key!==c){const {h,s,l}=theme.map(hsl(v));v.setHSL(h,s,l)}
      palette.set(key,v)
    }
    return palette.get(key)
  }
  const leafTone=c=>theme.tree?theme.tree(c):c
  const tint=(c,s)=>col(c).clone().multiplyScalar(s)
  const mix=(a,b,k)=>col(a).clone().lerp(col(b),k)
  const mat=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide})
  const shadeMat=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide})
  // Positions and linear colours for a single draw call. Temporary frames are baked into vertices.
  const batch=()=>({p:[],c:[]})
  const land=batch(), shades=batch(), water=batch()
  let out=land, frame=new THREE.Matrix4()
  const tmp=new THREE.Vector3()
  function point(v,c) {
    tmp.set(...v).applyMatrix4(frame)
    out.p.push(tmp.x,tmp.y,tmp.z)
    if(Array.isArray(c))out.c.push(...c)
    else { const {r,g,b}=col(c);out.c.push(r,g,b) }
  }
  function tri(a,b,c,c1,c2=c1,c3=c1){point(a,c1);point(b,c2);point(c,c3)}
  function quad(a,b,c,d,c1,c2=c1,c3=c1,c4=c1){
    tri(a,b,c,c1,c2,c3);tri(a,c,d,c1,c3,c4)
  }
  function build(b,parent,name,material=mat) {
    const g=new THREE.BufferGeometry()
    g.setAttribute('position',new THREE.Float32BufferAttribute(b.p,3))
    g.setAttribute('color',new THREE.Float32BufferAttribute(b.c,b.c.length===b.p.length?3:4))
    if(material===mat)g.computeVertexNormals()
    const m=new THREE.Mesh(g,material)
    m.name=name
    m.castShadow=m.receiveShadow=material===mat
    parent.add(m)
    return m
  }
  function local(x,y,z,ry,fn,scale=1,rx=0,rz=0){
    const old=frame
    const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz,'YXZ'))
    frame=old.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),q,new THREE.Vector3(scale,scale,scale)))
    fn()
    frame=old
  }
  const ring=(x,y,z,r,n,angle=0,depth=r)=>Array.from({length:n},(_,i)=>{
    const a=i*TAU/n+angle
    return [x+r*Math.sin(a),y,z+depth*Math.cos(a)]
  })
  function connect(lo,hi,c,d=c,jitter=0){
    for(let i=0;i<lo.length;i++){
      const j=(i+1)%lo.length,l=jitter?range(1-jitter,1+jitter):1
      const a=jitter?tint(c,l):c,b=jitter?tint(d,l):d
      quad(lo[i],lo[j],hi[j],hi[i],a,a,b,b)
    }
  }
  function cap(r,c,center,cc=c) {
    if(center)for(let i=0;i<r.length;i++)tri(center,r[i],r[(i+1)%r.length],cc,c,c)
    else for(let i=2;i<r.length;i++)tri(r[0],r[i-1],r[i],c)
  }
  function cone(x,y,z,r,rt,h,c,n=8,d=c,a=Math.PI/n,jitter=0){
    const lo=ring(x,y,z,r,n,a),hi=ring(x,y+h,z,rt,n,a)
    if(rt>0) {connect(lo,hi,c,d,jitter);cap(hi,d)}
    else for(let i=0;i<n;i++)tri(lo[i],lo[(i+1)%n],hi[0],c,c,d)
  }
  function block(x,y,z,w,h,l,c,b=0,d=c) {
    const a=w/2,s=l/2
    const loop=b>0?[[a-b,s],[a,s-b],[a,b-s],[a-b,-s],[b-a,-s],[-a,b-s],[-a,s-b],[b-a,s]]:[[a,s],[a,-s],[-a,-s],[-a,s]]
    const low=loop.map(([i,j])=>[x+i,y,z+j])
    const high=low.map(([i,,j])=>[i,y+h,j])
    connect(low,high,c,d)
    cap(high,d)
  }
  function stone(x,y,z,w,h,l,c,n=6){
    const a=range(0,6),off=range(-.25,.25)
    const l0=ring(x,y-h*.11,z,w*.86,n,a,l*.86)
    const l1=ring(x,y+h*.32,z,w,n,a+.1,l)
    const l2=ring(x+w*off,y+h*.85,z,l===0?0:w*.68,n,a-.15,l*.68)
    connect(l0,l1,tint(c,.45),tint(c,.89))
    connect(l1,l2,tint(c,.86),c,.09)
    cap(l2,c,[x+w*off,y+h,z],tint(c,1.14))
  }
  function shadow(x,y,z,w,l=w,a=.26) {
    const old=out;out=shades
    const edge=ring(x,y,z,w,12,0,l)
    for(let i=0;i<12;i++)tri([x,y,z],edge[i],edge[(i+1)%12],[.045,.018,.07,a],[.045,.02,.09,0],[.045,.02,.09,0])
    out=old
  }

  // Sandstone pavements. Each stone has a chipped outline and a narrow raised bevel.
  function paver(x,z,w,l,y,c) {
    const a=w*.5,d=l*.5
    const b=()=>range(.024,.096)
    const shape=[[a-b(),d],[a,d-b()],[a,b()-d],[a-b(),-d],[b()-a,-d],[-a,b()-d],[-a,d-b()],[b()-a,d]]
    const lo=shape.map(([u,v])=>[x+u,y-.084,z+v])
    const edge=shape.map(([u,v])=>[x+u,y-.022,z+v])
    const top=shape.map(([u,v])=>[x+u*.963,y,z+v*.94])
    connect(lo,edge,0xb19670,0xddc7a4)
    connect(edge,top,tint(c,.9),tint(c,1.13))
    cap(top,c,[x,y+.002,z],tint(c,1.035))
    if(rnd()<.28){
      const u=x+range(-a*.65,a*.65),v=z+range(-d*.55,d*.55)
      for(let i=0;i<3;i++)
        cap(ring(u+range(-.1,.1),y+.003,v+range(-.06,.06),range(.014,.056),5,1,.022),tint(c,range(.81,.93)))
    }
  }
  function star(x,y,z,r,c,scale=.57) {
    const p=ring(x,y,z,r,8)
    for(let i=1;i<8;i+=2){
      p[i][0]=x+(p[i][0]-x)*scale
      p[i][2]=z+(p[i][2]-z)*scale
    }
    cap(p,c,[x,y+.018,z],tint(c,1.17))
  }
  // Build a cotton pennant in local space. Only this small position buffer animates.
  function pennant(parent,side,h,p){
    const cloth=batch()
    const old=out
    out=cloth
    function v(f,q){
      return [side*(f*1.29+.025),h-.035-.042*f-q*(.611-.037*f)-.036*Math.sin(f*Math.PI),-.09*f]
    }
    for(let i=0;i<10;i++){
      const u=i/10,t=(i+1)/10
      const split=f=>Math.max(0,Math.round((1-5*Math.abs(.4-f))*2)/2)*.346
      const du=split(u),dt=split(t)
      for(const [a,b,c] of [[0,.065,bright],[.065,.485,p.mid],[.485,.91,p.mid],[.91,1,gold]]){
        const v0=(f,d)=>v(f,a===.485?a+d:a)
        const v1=(f,d)=>v(f,b===.485?b-d:b)
        quad(v0(u,du),v0(t,dt),v1(t,dt),v1(u,du),c,c,tint(c,.93),tint(c,.93))
      }
      if(dt>0)tri(v(u,.485-du),v(t,.485-dt),v(t,.485+dt),bright)
      if(du>0)tri(v(u,.485-du),v(t,.485+dt),v(u,.485+du),bright)
    }
    const flag=build(cloth,parent,'风向旗')
    flag.castShadow=flag.receiveShadow=false
    const attr=flag.geometry.getAttribute('position')
    flags.push({attr,start:attr.array.slice(),phase:range(0,6.28)})
    out=old
  }
  function gate(){
    const archPoint=(i,r,z)=>[Math.cos(i*Math.PI/8)*r,.648+Math.sin(i*Math.PI/8)*r,z]
    for(let i=0;i<8;i++){
      const a=archPoint(i,.31,.778),b=archPoint(i+1,.31,.778)
      quad(a,b,archPoint(i+1,.44,.778),archPoint(i,.44,.778),i%2?0xeccc8e:ivory)
      tri(a,b,[0,.65,.779],0x673242)
    }
    block(0,.155,.714,.625,.5,.142,0x6d3b36)
    for(const s of [-1,1]){
      block(.375*s,.14,.706,.123,.51,.141,0xd8b477,.022,cream)
      block(.375*s,.59,.706,.176,.091,.179,0xab713b,.035,gold)
    }
    for(let i=-2;i<=2;i++)block(.111*i,.158,.759,.101,.727-i*i*.025,.064,i%2?0xa94e25:0x914222,.009,0xc77b34)
    for(let i=0;i<=1;i++)block(0,.307+i*.34,.78,.56,.058,.053,0x673744,.012)
    block(0,.521,.818,.065,.122,.031,gold)
    block(0,1.005,.781,.148,.126,.068,gold,.025,bright)
    for(let i=0;i<=1;i++)block(0,.017,.878+i*.16,.81+.075*i,.139-.055*i,.217,0xba976e,.051,0xe4ca9b)
  }
  const leaf=[0x82bb3c,0x7faf32,0xa5d13f,0x59af48,0x51a150]
  function pine(x,z,h){
    const t=leafTone(pick([0x38a976,0x4fab57,0x268e69,0x58b950,0x229c78]))
    shadow(x,-.043,z,.46*h,.33*h,.6)
    cone(x,-.13,z,h*.065,h*.038,.6*h,0x744743,6,0x966442)
    const rot=range(0,1)
    for(let i=0;i<3;i++){
      const rad=h*(.283-i*.056),y=h*(i*.179+.161)
      const r=ring(x,y,z,rad,8,rot+i*.254)
      const l=ring(x,y+h*.054,z,rad*.891,8,rot+.12+i*.254)
      for(let j=0;j<8;j++)r[j][1]+=h*(j%2?.041:-.045)
      const c=mix(t,0xbded4b,i*.13)
      connect(r,l,tint(c,.54),c,.14)
      for(let j=0;j<8;j++)tri(l[j],l[(j+1)%8],[x+.012,y+.443*h,z],c,tint(c,.92),tint(c,i===2?1.42:.6))
    }
  }
  function bush(x,z,s,p){
    shadow(x,-.051,z,s*1.5,s*1.23,.4)
    stone(x,-.132,z,s,s*1.26,s*.85,p,7)
    for(let i=0;i<3;i++){
      const a=i*TAU/3+range(-.48,.48)
      stone(x+Math.cos(a)*s*.7,-.108,z+Math.sin(a)*s*.6,s*.6,s*range(.56,1.06),s*.53,tint(p,range(.79,1.28)),5)
    }
  }
  function crystal(x,z,r,team) {
    const was=raw;raw=true
    crystalBody(x,z,r,team)
    raw=was
  }
  function crystalBody(x,z,r,theme) {
    shadow(x,-.044,z,r*1.13,r,.39)
    stone(x,-.102,z,.66*r,.297*r,.57*r,0x6d7771,6)
    for(const [off,h,a] of [[-.175,1,.22],[.23,.63,-.421],[-.383,.43,.64]]){
      local(x+off*r,.029,z+range(-.073,.073),.075,()=>{
        cone(0,0,0,.136,.228,.726,theme.shadow,5,theme.light)
        cone(0,.722,0,.228,0,.333,theme.mid,5,theme.gem,.628)
      },r*h,0,a)
    }
  }
  function flower(x,z,s,c) {
    const center=[x,s*.5,z]
    for(let k=0;k<5;k++) {
      const a=k*TAU/5
      const end=t=>[x+s*Math.sin(t)*.513,s*.85,z+s*Math.cos(t)*.513]
      tri(center,end(a-.52),end(a+.52),0xffbb17,c,c)
    }
    cap(ring(x,s*.743,z,s*.188,5),0xffdf36)
  }
  function tuft(x,z,r,shade) {
    const y=-.056
    for(let j=0;j<5;j++){
      const a=j*TAU/5,b=Math.cos(a)*r,d=Math.sin(a)*r
      tri([x+b*.3+d*.3,y,z+d*.3-b*.3],[x+b*.3-d*.3,y,z+d*.3+b*.3],[x+b,y+r*range(.7,1.9),z+d],0x418339,0x729b27,shade)
    }
  }
  function patch(x,z,r,rich=false) {
    const c=pick([0xfffbcb,0xfff7d9,0xffc710,0xfe8665,0xffbc34,0xfffbbe])
    for(let i=0;i<7;i++){
      const a=x+r*range(-1,1),b=z+r*range(-.37,.37)
      tuft(a,b,range(.077,.175),pick([0xc1ec52,0xc5d841,0x91d74c,0xafd127]))
      if(rich||rnd()<.42)flower(a,b,range(.122,.234),c)
    }
  }

  // Both halves use the same foundation outline, but separate nature and ornament seeds.
  function island(direction) {
    const rimPath=[
      [-5.73,1.51],[-5.11,1.06],[-4.28,.99],[-3.85,1.1],[-2.75,1.09],[-1.45,1.07],
      [-.68,.99],[.19,1.09],[.92,.99],[1.56,1.1],[2.75,1.09],[4.12,1.04],[5.21,1.1],[5.74,1.6],
      [5.78,2.36],[5.64,3.05],[5.9,3.79],[5.8,4.6],[5.94,5.72],[5.8,6.37],[5.9,7.41],
      [5.53,8.03],[4.8,8.47],[3.55,8.54],[2.65,8.4],[1.77,8.61],[.89,8.54],
      [-.3,8.41],[-1.34,8.53],[-2.27,8.46],[-3.42,8.58],[-4.4,8.34],[-5.32,8.36],
      [-5.99,7.48],[-5.76,6.5],[-5.91,5.73],[-5.77,4.88],[-5.93,4.05],[-5.69,3.24],[-5.92,2.2]
    ]
    const top=rimPath.map(([x,z])=>[x,-.065,direction*z])
    const lip=top.map(([x,,z])=>[x*1.01,range(-.31,-.25),z+Math.sign(z-4*direction)*.04])
    const edge=lip.map(([x,,z])=>[x+range(-.12,.12),range(-.84,-.69),z+range(-.06,.08)])
    const root=edge.map(([x,,z])=>[x*.89,range(-2.2,-1.5),z*.83+.77*direction])
    const stoneColours=[0x716a7d,0x786b7d,0x877578,0x907770,0x756d86]
    for(let i=0;i<top.length;i++){
      const j=(i+1)%top.length
      const grass=pick([0x60af54,0x76bf51,0x6cbc4a,0x71b848])
      tri(top[i],top[j],[0,-.065,direction*4.67],grass,grass,0x9ccf5b)
      quad(top[i],top[j],lip[j],lip[i],grass,grass,0x388445,0x418741)
      quad(lip[i],lip[j],edge[j],edge[i],0x968360,0xa58963,0x716579,0x746575)
      quad(edge[i],edge[j],root[j],root[i],0x716279,0x776778,0x696095,0x6f6394)
      tri(root[i],root[j],[0,-3.15,4.5*direction],0x726490,0x6c6096,0x7f8cc7)
      if(i<=12)continue
      const x=(top[i][0]+top[j][0])*.5,z=(top[i][2]+top[j][2])*.5
      const w=range(.33,.65),h=range(.93,1.93)
      const c=pick(stoneColours),a=range(0,1)
      if(Math.abs(z)>2) {
        cone(x,-h,z,w*.55,w,-.55+h,tint(c,.48),6,c,a,.17)
        cone(x,-h-.72,z,.046,w*.56,.72,0x8682bd,6,tint(c,.53),a,.12)
        stone(x,-.92,z,w,.78,w*.8,c,6)
      }
      if(rnd()>.37){
        const len=range(3,10)
        for(let k=0;k<len;k++){
          stone(x+Math.sign(x)*.12+Math.sin(k*1.5)*.05,-.25-k*.098,z+.17*direction,.09,.149,.089,k<3?0x7ec444:0x438b52,4)
        }
      }
    }
    // Subtle turf checks are deliberately shallower than the lane stones.
    for(let row=0;row<7;row++)for(let column=0;column<10;column++){
      const x=column-4.5,z=direction*(1.63+.975*row)
      const fade=(column===0||column===9||row===6)?.32:0
      const grass=mix((row+column)%2?0x91ce58:0xa0d65d,0x6cba56,fade)
      const tone=tint(grass,range(.973,1.026))
      const x0=x-.5,x1=x+.5,z0=z-.4875,z1=z+.4875
      const y=-.052
      quad([x0,y,z0],[x0,y,z1],[x1,y,z1],[x1,y,z0],tone,tint(tone,1.05),tint(tone,.97),tone)
      for(let j=0;j<3;j++){
        const a=x+range(-.39,.39),b=z+range(-.39,.39)
        cap(ring(a,-.048,b,range(.025,.065),4,rnd(),.025),tint(tone,range(.84,1.23)))
      }
      if(rnd()<.17)tuft(x+range(-.38,.38),z,.049,0xcfe66a)
    }
    const tiles=[0xead49f,0xeed9a6,0xe7d6a6,0xe8d2a0,0xe8d5a6]
    const crest=heraldry[direction>0?0:1]
    for(let s of [-1,1]){
      const x=s*2.75
      block(x,-.08,2.96*direction,1.8,.048,3.7,0xb3ac6e,.1)
      for(let k=0;k<6;k++){
        const z=(1.43+.613*k)*direction
        const div=k%2===0?[-.898,-.407,.414,.898]:[-.898,-.038,.898]
        for(let j=1;j<div.length;j++){
          const a=div[j-1],b=div[j]
          paver(x+(a+b)*.5,z,b-a-.024,.598,range(-.012,-.006),pick(tiles))
        }
        for(let e of [-1,1]){
          const xx=x+e*.97
          block(xx,-.053,z,.134,.055,.588,0xb09e63,.026,0xd9ce8c)
          if(rnd()<.52)tuft(xx+.116*e,z,.086,0xcfdf55)
        }
      }
      // Inner branch bends towards the keep after either sentry has fallen.
      const angle=Math.atan2(-x,2.35*direction)
      local(x,0,direction*4.65,angle,()=>{
        for(let k=0;k<4;k++){
          paver(0,1.06+k*.423,1.17,.402,-.012,pick(tiles))
          if(k===1||k===3)star(0,-.003,1.06+k*.423,.116,0xca9d67,.74)
        }
      })
      // Low team-coloured markers punctuate the otherwise open deployment field.
      for(let k=0;k<6;k++){
        const u=s*4.96,v=direction*(1.93+k*.99)
        raw=true;cap(ring(u,-.033,v,.083,4),tint(crest.light,.77));raw=false
      }
      // Paved retaining wall along the cliff edge.
      for(let k=0;k<8;k++){
        const xx=s*(.315+.625*k),zz=8.035*direction
        block(xx,-.065,zz,.594,.153,.232,0xcaa473,.049,cream)
        if(k%3===1)block(xx,.088,zz,.337,.122,.249,0xcd9442,.055,0xffdb83)
      }
    }
    // A plaited grass sigil, kept in the turf palette to read behind the troops.
    for(const [r,c,y] of [[1.23,0x8ac251,-.041],[1.169,0xafd65c,-.038],[1.09,0x91cb5c,-.034]]){
      cap(ring(0,y,direction*3.83,r,8),c)
    }
    star(0,-.032,direction*3.83,1,0x82bf55,.415)
    star(0,-.027,direction*3.83,.804,0xc1dc69,.368)
    cap(ring(0,-.004,direction*3.83,.23,4),0x8cc452)
  }

  function bridge(x){
    block(x,-.265,0,2.39,.244,2.46,0xb88452,.143,0xdcb485)
    block(x,-.26,0,2.475,.078,2.343,0xc28b51,.12,0xffcb66)
    for(let k=-2;k<=2;k++){
      const c=pick([0xd5b886,0xe0c498,0xdbbc89])
      paver(x,k*.465,2.23,.45,.018,c)
    }
    for(let side of [-1,1]){
      const u=x+side*1.132
      block(u,-.11,0,.14,.195,2.4,0xbc7845,.026,0xffc550)
      block(u,.08,0,.156,.051,2.36,0xe6a14b,.023,bright)
      block(x+side*.942,.023,0,.069,.01,2.208,0xad7340)
      block(x+side*.94,.033,0,.032,.005,2.222,bright)
      for(let s of [-1,1]){
        const v=s*.989
        block(u,-.092,v,.284,.36,.3,0xa78266,.048,cream)
        block(u,.262,v,.363,.088,.342,brass,.049,gold)
        cone(u,.342,v,.157,.105,.09,0x2f8189,4,0x78eee4)
        cone(u,.431,v,.105,0,.093,0x78eee4,4,0xfeffe2)
      }
    }
    for(const [k,r,c] of [[0,.76,0x96633f],[1,.69,0xffdb65],[2,.568,0x376e7d],[3,.432,0x204d71]]){
      cap(ring(x,.026+.006*k,0,r,4),c)
    }
    star(x,.047,0,.501,0xffe576,.33)
    star(x,.063,0,.211,0x24d7df,.71)
    cap(ring(x,.084,0,.082,4),0xedffff)
  }

  // The channel opens into twin waterfalls, so both camera orientations see falling water.
  function river(){
    const y=-.308
    const cols=[0x43dacf,0x28c9dc,0x29c8d6,0x31d5df,0x55e3d6]
    // Shared river vertices blend the shaded and foamy margins into a deeper centreline.
    const shade=k=>[0x387a81,0x42cdd4,0x36c2d4,0x21adce,0x22b5d3,0x42d7d5,0x429894][k]
    const rows=Array.from({length:7},(_,k)=>Array.from({length:25},(_,j)=>{
      const edge=k===0||k===6
      const x=(j-12)*.466+Math.sin(k*17+j*33)*.105
      const z=(k-3)*.401+(edge?0:Math.cos(k*8-j*4)*.097)
      return {v:[x,y,z],c:tint(shade(k),1+.069*Math.cos(j*9-k*12))}
    }))
    for(let k=0;k<6;k++)for(let j=0;j<24;j++){
      const a=rows[k][j],b=rows[k+1][j],c=rows[k+1][j+1],d=rows[k][j+1]
      quad(a.v,b.v,c.v,d.v,a.c,b.c,c.c,d.c)
    }
    for(let s of [-1,1]){
      const side=s>0?0:1
      const waterLine=(u,j)=>{
        const [x,h,w]=[[5.48,.001,.994],[5.832,-.045,.955],[6.055,-.212,.94],[6.223,-.94,.946],[6.457,-2.42,.992],[6.617,-4.46,1.12]][j]
        return [(x+Math.sin(u*26)*.022)*s,y+h,u*w*1.124]
      }
      for(let k=0;k<18;k++){
        const u=k/9-1,v=u+1/9
        const c=pick(cols)
        const colours=[c,0xe2ffff,0x93f8fc,tint(c,.89),0x68cef0,0xb4ecfc]
        for(let j=0;j<5;j++)quad(waterLine(u,j),waterLine(v,j),waterLine(v,j+1),waterLine(u,j+1),colours[j],colours[j],colours[j+1],colours[j+1])
      }
      for(let k=0;k<26;k++){
        const r=range(.031,.133)
        stone(s*range(5.57,5.89),y-.024,range(-.99,.99),r,r*.914,r*.84,0xb9ffff,5)
      }
      for(let k=0;k<17;k++){
        const a=range(-4.89,4.89),b=s*range(.922,1.036),w=range(.095,.263)
        if(Math.abs(Math.abs(a)-2.75)<1.294)continue
        stone(a,-.396,b,w,range(.191,.332),w*.69,pick([0xb9bb8d,0x86a277,0xa8ae79,0x80998c]),5)
        tuft(a,b+s*.232,.118,0xbfd263)
      }
      for(const x of [-4.55,-1.04,1.09,4.55]){
        const z=s*.737
        cap(ring(x,y+.022,z,.198,7,.3,.166),0x56aa68)
        cap(ring(x+.197,y+.027,z-.143*s,.12,6,.62,.115),0x81c755)
        local(x,y+.038,z,0,()=>flower(0,0,.012,.21,side?0xff92cb:ivory))
      }
      out=water
      for(let i=0;i<19;i++){
        const h=range(.22,.65),z=range(-.939,.912),w=range(.012,.054)
        drops.push({i:water.p.length,s,phase:rnd(),v:range(.55,.79)})
        quad([0,0,z],[0,0,z+w],[0,-h,z+w],[0,-h,z],0xc3faff)
      }
      out=land
    }
    out=water
    for(let k=0;k<61;k++){
      const z=range(-.859,.859),r=range(.032,.277)
      streams.push({i:water.p.length,v:range(.061,.084),phase:rnd()})
      cap(ring(0,y+.009,z,r,4,0,.021),pick([0x95f3ff,0x63eaea,0xa6fff5]))
    }
    out=land
  }

  function turret(x,z,p,scale,keep=false){
    local(x,0,z,0,()=>{
      const drum=(a,b,r,t,c,d=c,n=10)=>cone(0,a,0,r,t,b-a,c,n,d,Math.PI/n,.04)
      drum(.027,.108,1,1,0x7e6769,0xb07c49)
      drum(.107,.189,1.008,.949,brass,0xffd55c)
      drum(.188,.389,.951,.796,0xc19c6b,0xf1cb90)
      drum(.388,1.143,.799,.744,0xe2bb80,ivory)
      drum(1.142,1.21,.82,.8,brass,gold)
      drum(1.209,1.39,.8,.93,p.shadow,p.mid)
      drum(1.386,1.455,.977,.98,gold,bright)
      drum(1.449,1.532,.895,.887,0xc8a26c,0xf4d4a1)
      for(let k=0;k<10;k++){
        local(0,0,0,k*TAU/10,()=>{
          if(k===0||k===5)gate()
          else {
            block(.206,.344,.685,.091,.817,.148,0xd6ac6e,.014,0xfdeab9)
            if(k%5===2||k%5===3){
              block(0,.344,.751,.315,.824,.056,p.dark,.014,p.mid)
              tri([-.156,.35,.781],[.156,.35,.781],[0,.215,.838],gold)
              quad([-.107,.714,.783],[0,.9,.795],[.107,.714,.783],[0,.519,.807],ivory)
            }else{
              block(0,.631,.714,.144,.349,.072,0x513248,.012)
              block(0,.595,.744,.219,.088,.105,0xb68c5a,.024,ivory)
            }
          }
          block(0,1.23,.839,.169,.103,.104,brass,.022,gold)
        })
      }
      const roof=(h,r,t,delta)=>{
        drum(h-.057,h,r,r*.998,0x8f592b,gold)
        drum(h,h+delta,r,t,p.dark,p.mid)
        for(let i=0;i<10;i++)local(0,0,0,i*TAU/10,()=>{
          const a=Math.PI/10
          const pt=(f,h,r)=>[Math.sin(f)*r,h,Math.cos(f)*r]
          quad(pt(a-.064,h+.002,r),pt(a+.064,h+.002,r),pt(a+.036,h+delta+.012,t),pt(a-.036,h+delta+.012,t),p.mid,p.mid,p.light,p.light)
        })
      }
      roof(1.541,1.065,.647,.286)
      roof(1.799,.782,.42,.318)
      roof(2.047,.516,.154,.338)
      drum(2.366,2.467,.193,.155,gold,bright,8)
      const h=keep?2.969:2.764
      drum(2.445,h,.046,.037,brass,gold,7)
      drum(h-.049,h+.032,.058,.094,brass,gold,7)
      drum(h+.032,h+.137,.094,0,gold,bright,7)
      // Painted copper feathers on the roof, on both flanks for the reversed view.
      for(let i=0;i<10;i++)local(0,0,0,TAU*i/10,()=>{
        const w=keep?.148:.111
        const pos=(x,y,d)=>[x,1.674+y,.847-y*1.432+d]
        const diamond=(v,d,c)=>quad(pos(-v,0,d),pos(0,v*.722,d),pos(v,0,d),pos(0,-v*.722,d),c)
        diamond(w,0,gold)
        diamond(w*.56,.012,p.gem)
      })
      if(keep)for(let side of [-1,1]){
        // Pair of watchtowers flanking the central hall.
        local(side*.988,0,0,0,()=>{
          drum(0,.212,.436,.423,brass,gold,8)
          drum(.21,1.22,.419,.343,0xdca76a,ivory,8)
          drum(1.215,1.328,.389,.411,p.dark,p.mid,8)
          drum(1.32,1.405,.466,.452,brass,gold,8)
          drum(1.398,2.042,.468,.051,p.dark,p.light,8)
          drum(2.024,2.176,.091,0,gold,bright,7)
          for(let s of [-1,1]){
            block(0,.691,s*.344,.162,.33,.071,0x503453,.02)
            block(0,.611,s*.349,.206,.09,.114,0xad824c,.016,ivory)
          }
        })
        local(0,0,0,side>0?0:Math.PI,()=>{
          const center=[0,1.496,1.153]
          for(let e of [-1,1])for(let k=0;k<3;k++){
            const off=.241*k
            const a=[e*.169,1.212+off,1.047],b=[e*.2,1.419+off,1.063]
            const tip=[e*(.782+.107*k),1.52+off,1.089],tail=[e*(.616+.089*k),1.263+off,1.091]
            quad(a,b,tip,tail,brass,bright,ivory,gold)
          }
          cap([[0,1.973,.989],[.362,1.507,1.07],[0,1.102,1.041],[-.362,1.507,1.07]],gold,center,bright)
          const stoneFace=[[0,1.856,1.163],[.242,1.502,1.168],[0,1.228,1.138],[-.242,1.502,1.168]]
          cap(stoneFace,p.mid,[0,1.556,1.206],p.gem)
        })
      }
    },scale)
  }
  function tower(side,lane){
    const direction=side?-1:1,keep=lane===2,p=heraldry[side]
    const x=keep?0:lane?2.75:-2.75,z=direction*(keep?7:4.65)
    const scale=keep?.784:.65,group=new THREE.Group()
    towers[side][lane]=group
    group.position.set(x,0,z)
    group.name=(side?'霞光':'翡翠')+(keep?'翼星城堡':lane?'东哨塔':'西哨塔')
    board.add(group)
    const base=keep?1.131:.823
    shadow(x,.008,z,base*1.39,base*1.3,.45)
    cone(x,-.091,z,base,base*.952,.094,0x917261,10,0xddbb89)
    cone(x,.003,z,base*.925,base*.9,.018,0xa77f57,10,p.dark)
    out=batch()
    raw=true
    turret(0,0,p,scale,keep)
    raw=false
    build(out,group,'琉璃金翎')
    raw=true
    local(0,0,0,0,()=>pennant(group,keep?direction:Math.sign(x),keep?2.969:2.764,p),scale)
    raw=false
    out=land
  }

  function windmill(...args){
    raw=true;mill(...args);raw=false
  }
  function mill(x,z,p,orientation,face){
    const bearing=1.34
    shadow(x,-.025,z,.956,.714,.38)
    local(x,0,z,orientation,()=>{
      cone(0,-.082,0,.525,.456,.252,0xb89566,8,cream)
      cone(0,.136,0,.474,.312,1.177,0xd2ad76,8,ivory)
      cone(0,1.213,0,.415,.416,.139,0x795046,8,gold)
      cone(0,1.33,0,.479,.094,.534,p.dark,8,p.mid)
      cone(0,1.825,0,.106,0,.231,gold,6,bright)
      for(const s of [-1,1]){
        block(0,.153,.414*s,.235,.411,.123,0x815040,.045,0xa65a33)
        block(0,.687,.382*s,.149,.22,.097,0x503841,.024)
        block(0,.66,.376*s,.238,.075,.146,gold,.022,ivory)
      }
    })
    {
      // Opposing ridge mills catch the same wind from opposite flanks.
      const rotor=new THREE.Group()
      board.add(rotor)
      rotor.position.set(x+Math.sin(orientation)*face*.566,bearing,z+Math.cos(orientation)*face*.566)
      rotor.rotation.order='YXZ'
      rotor.rotation.x=-.312
      rotor.rotation.y=orientation+(face===1?0:Math.PI)
      out=batch()
      for(let i=0;i<4;i++)local(0,0,0,0,()=>{
        block(0,0,0,.064,.74,.041,0x754a33,.009,0xbd8b53)
        quad([-.246,.188,.018],[-.303,.742,.018],[.008,.741,.018],[.022,.199,.018],0xffde93,ivory,ivory,0xffdc91)
        block(-.125,.627,.022,.297,.049,.017,p.mid)
        for(let k=0;k<2;k++)block(-.098,.36+.126*k,.025,.23,.023,.016,0xe2b66f)
      },1,0,i*Math.PI/2)
      local(0,0,0,0,()=>cone(0,-.368,0,.149,.092,.487,brass,8,bright),1,Math.PI/2)
      build(out,rotor,'风车木叶')
      mills.push({rotor,face})
      out=land
    }
  }
  function border(side){
    const d=side?-1:1,p=heraldry[side]
    windmill(-d*5.416,d*7.074,p,d*.168,d)
    for(const sideX of [-1,1]){
      const at=(z,x=5.417)=>[x*sideX,z*d]
      const mill=sideX===-d
      for(let i=0;i<18;i++){
        const [x,z]=at(1.51+i*.357,range(5.146,5.445))
        tuft(x,z,range(.099,.191),pick([0x89c84f,0xcbe865,0xc0dd55]))
        if(i%3===0)patch(x,z,.232,i%2===0)
      }
      for(const v of [1.47,2.61,3.23,4.43,5.17,6.33,7.7]){
        const [x,z]=at(v,range(5.326,5.647))
        bush(x,z,range(.21,.392),pick(leaf))
      }
      for(const v of [1.91,2.76,3.86,4.92,5.9,6.96,7.52]){
        if(mill&&v>6.4)continue
        const [x,z]=at(v+range(-.23,.23),range(5.46,5.72))
        pine(x,z,range(1.19,1.93))
      }
      for(const v of [1.38,3.38,5.67]){
        const [x,z]=at(v,5.41)
        crystal(x,z,range(.545,.852),p)
      }
      for(const q of [1.32,2,2.77,3.5,4.25]){
        const x=sideX*q,z=d*8.185
        patch(x,z,.335,true)
        if(q>2)bush(x,z,.301,pick(leaf))
        if(q>2.8&&(!mill||q<4))pine(x,z,range(.89,1.361))
      }
      for(const v of [1.91,4.97,6.24]){
        const [x,z]=at(v,5.633)
        stone(x,-.162,z,.341,.51,.366,pick([0x9c8b79,0x899581,0x8b9285]),6)
      }
    }
  }

  for(let s=0;s<2;s++){
    island(s?-1:1)
    border(s)
    for(let i=0;i<3;i++)tower(s,i)
  }
  river()
  for(let x of [-2.75,2.75])bridge(x)
  build(land,board,'翼泉浮岛')
  build(shades,board,'草木投影',shadeMat)
  out=water
  for(let i=0;i<34;i++){
    const x=(i%2?1:-1)*range(4.85,5.947),z=range(-7.61,7.61)
    sparks.push({i:water.p.length,x,z,phase:rnd()*TAU})
    quad([-.026,0,0],[0,.068,0],[.026,0,0],[0,-.068,0],0xfffac8)
  }
  const foam=build(water,board,'水流光点',new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}))
  foam.frustumCulled=false
  const flow=foam.geometry.attributes.position
  function update(t=0){
    for(const {attr,start,phase} of flags){
      for(let i=0;i<start.length;i+=3){
        const u=Math.abs(start[i]),a=t*4.37+phase-u*6
        attr.array[i+2]=start[i+2]+.076*u*Math.sin(a)
        attr.array[i+1]=start[i+1]+.042*u*Math.sin(a*.78)
      }
      attr.needsUpdate=true
    }
    for(const {rotor,face} of mills)rotor.rotation.z=face*(.95*t+.36)
    for(const f of drops){
      const h=((f.phase+t*f.v)%1)*3.39+.26
      for(let j=f.i;j<f.i+18;j+=3){
        const d=h-water.p[j+1]
        flow.array[j]=f.s*(6.02+.287*Math.sqrt(d))
        flow.array[j+1]=-.314-d
      }
    }
    for(const f of streams){
      const p=(f.phase+t*f.v)%1
      for(let j=f.i;j<f.i+18;j+=3)flow.array[j]=water.p[j]+(p-.5)*10.98
    }
    for(const f of sparks){
      const a=f.phase+t*1.76,k=Math.pow(.5+.5*Math.sin(a),2)
      for(let j=f.i;j<f.i+18;j+=3){
        flow.array[j]=f.x+water.p[j]*k+.185*Math.cos(a*.52)
        flow.array[j+1]=.87+water.p[j+1]*k+.28*Math.sin(a*.46)
        flow.array[j+2]=f.z+.22*Math.sin(a*.8)
      }
    }
    flow.needsUpdate=true
  }
  update(0)
  return {towers,update,board,theme}
}
