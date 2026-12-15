// 云桥战纪 · 七曜石圃。每座塔、每面旗与整块地形分批，棋子移动时无需重建静态网格。
import * as THREE from 'three'

const TAU = Math.PI * 2
const gold = 0xffbc48, bright = 0xffe995, brass = 0xb5723e
const cream = 0xffedbf, ivory = 0xfff3d6
const heraldry = [
  {shadow:0x194797, dark:0x215cc4, mid:0x248bff, light:0x63dfff, gem:0x99faff},
  {shadow:0x8e2747, dark:0xcc2945, mid:0xf74239, light:0xff8b58, gem:0xffd87d}
]

export function createIsland(scene) {
  const towers=[[],[]], flags=[], falls=[]
  const board = new THREE.Group()
  board.name = '七曜石圃'
  scene.add(board)
  let seed=23762
  const rnd=() => ((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const range=(a,b)=>a+(b-a)*rnd(), pick=a=>a[Math.floor(rnd()*a.length)]
  const palette=new Map()
  const col=c=>{
    if(typeof c!=='number')return c
    if(!palette.has(c))palette.set(c,new THREE.Color(c))
    return palette.get(c)
  }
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

  // Basalt shelves, soft moss rims, and the shadowed overhang under each island.
  function shelf(side) {
    const path=[[1.92,5.01],[2.9,5.48],[4.22,5.23],[5.14,5.56],[6.6,5.56],[7.8,5.26],[9.04,5.65],[10.6,5.12],[11.72,4.08],[11.55,2.66],[11.94,1.28],[11.78,-.26],[11.44,-1.83],[11.75,-3.17],[11.29,-4.48],[10.11,-5.5],[8.62,-5.36],[7.55,-5.75],[6.29,-5.42],[4.76,-5.62],[3.53,-5.39],[2.49,-5.52],[1.6,-4.82],[1.72,-3.61],[1.48,-2.28],[1.89,-1.69],[1.5,-.68],[1.81,.75],[1.56,1.95],[1.78,2.79],[1.62,4.28]]
    const top=path.map(([x,z])=>[(x+range(-.1,.1))*side,-.069,z+range(-.09,.09)])
    const rim=top.map(([x,,z])=>[x+Math.sign(x-6*side)*.06,range(-.39,-.21),z+Math.sign(z)*.06])
    const mid=top.map(([x,,z])=>[x+range(-.43,.43),range(-1.25,-.72),z+range(-.38,.22)])
    const root=mid.map(([x,,z])=>[x*.68+2.01*side,range(-3.6,-2),z*.73])
    const center=[6.8*side,-.07,0]
    for(let i=0;i<top.length;i++){
      const j=(i+1)%top.length
      const a=top[i],b=top[j]
      const turf=pick([0x94ca48,0xa0cf4a,0x94c748,0x84bc36,0x83c747])
      tri(a,b,center,turf,turf,0xbad34a)
      quad(a,b,rim[j],rim[i],turf,turf,0x518b3b,0x4f983e)
      quad(rim[i],rim[j],mid[j],mid[i],0x997857,0xb19870,0x705d70,0x685574)
      quad(mid[i],mid[j],root[j],root[i],0x625372,0x534963,0x7070a0,0x8897bc)
      tri(root[i],root[j],[6.3*side,-5,0],0x7c789e)
      if(a[2]>4.65||Math.abs(a[0])>10.8||Math.abs(a[0])<2.1) {
        const x=(a[0]+b[0])*.5
        const z=(a[2]+b[2])*.5-(Math.abs(Math.abs(x)-5.845)<1.14&&a[2]>4.65?.65:0)
        const r=range(.45,.85)
        const y=range(-2.55,-1.36)
        cone(x,y,z,r*.6,r,-.73-y,0x584e73,5,0x94817c,.37,.2)
        cone(x,y-.72,z,.028,r*.6,.72,0x8279a0,5,0x584e73,.37)
        stone(x,-1.09,z,r,range(.75,.98),r*.77,pick([0x99887c,0x87727a,0x847584]),5)
        if(rnd()<.65)for(let k=0;k<4;k++){
          const f=range(.1,.88),u=a[0]+(b[0]-a[0])*f,v=a[2]+(b[2]-a[2])*f
          const length=range(3,10)
          for(let m=0;m<length;m++)
            stone(u+Math.sin(m*.84)*.035,-.22-.1*m,v+.071,.098,.15,.108,m<3?0x73ae37:0x438644,4)
        }
      }
    }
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
  function road(side,z) {
    block(5.69*side,-.115,z,7.39,.084,2.24,0xbfa67d,.08)
    for(let row=0;row<3;row++){
      const edge=row===1?[2.16,3.86,5.52,7.14,8.8]:[2.16,3.2,4.78,6.28,7.72,8.8]
      for(let k=1;k<edge.length;k++){
        const a=edge[k-1],b=edge[k]
        const c=pick([0xf2dcae,0xe9d4ae,0xf4dfb4,0xeed6a7,0xead7b5])
        paver((a+b)*side*.5,z+(row-1)*.74,b-a-.016,.726,range(-.006,.001),c)
      }
    }
    for(let s of [-1,1]) for(let k=0;k<7;k++){
      const x=(2.64+k*.93)*side
      block(x,-.073,z+s*1.139,.903,.091,.144,0xb59b71,.043,0xf4d393)
      if(rnd()<.45)stone(x,-.05,z+s*1.23,.114,.092,.09,0xc8d657,5)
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
  function bridge(z) {
    block(0,-.31,z,4.56,.26,2.4,0x816775,.12,0xd7b789)
    block(0,-.23,z,4.69,.077,2.49,brass,.1,gold)
    for(const s of [-1,1]){
      // A continuous vaulted underside with copper reveals.
      for(let k=0;k<12;k++){
        const profile=i=>{
          const a=i*Math.PI/12
          return [Math.cos(a)*2.08,-1.77+Math.sin(a)*1.48,z+s*1.17]
        }
        const a=profile(k),b=profile(k+1)
        quad(a,b,[b[0],-.3,b[2]],[a[0],-.3,a[2]],k%2?0xb99975:0xc5a67e)
      }
      block(0,-.135,z+1.124*s,4.25,.237,.182,0xb48551,.045,0xfac867)
      block(0,.086,z+1.12*s,4.27,.051,.194,0xfee1a1,.046)
      for(let sign of [-1,1]){
        const x=1.982*sign,v=z+1.126*s
        block(x,-.08,v,.35,.39,.338,0xb9854d,.052,cream)
        block(x,.242,v,.438,.086,.409,gold,.064,bright)
        cone(x,.325,v,.182,.077,.124,0x618a97,4,0x96d1cb)
        cone(x,.441,v,.096,0,.074,gold,4,bright)
      }
    }
    for(let i=-3;i<=3;i++){
      const c=pick([0xdec6a0,0xe8d5af,0xe8cfa5])
      paver(i*.614,z,.593,2.09,.017,c)
    }
    for(const s of [-1,1]){
      block(0,.023,z+s*.89,4.28,.009,.078,0xad824b)
      block(0,.034,z+s*.88,4.28,.006,.031,0xffdf84)
      for(let i=1;i<=3;i++) {
        star(s*(.62+i*.274),.031,z,.145-i*.018,0xb68849,.68)
        star(s*(.62+i*.274),.038,z,.09-i*.012,0xffed99,.68)
      }
    }
    ;[ [.86,0x8f693f],[.796,0xffd969],[.665,0x487c89],[.504,0xfac85b],[.422,0x2c6374] ].forEach(([r,c],i)=>{
      cap(ring(0,.026+i*.008,z,r,4),c)
    })
    star(0,.064,z,.562,bright,.303)
    star(0,.083,z,.252,0x18b9c4,.73)
    star(0,.105,z,.127,0xc3fff5,.69)
  }
  // Build a cotton pennant in local space. Only this small position buffer animates.
  function pennant(parent,side,h,p){
    const cloth=batch()
    const old=out
    out=cloth
    function v(f,q){
      return [side*(f*.967+.025),h-.04-.157*f-q*(.491-.068*f)-.068*Math.sin(f*Math.PI),-.108*f]
    }
    for(let i=0;i<10;i++){
      const u=i/10,t=(i+1)/10
      const split=f=>Math.max(0,1-5*Math.abs(.4-f))*.346
      const du=split(u),dt=split(t)
      for(const [a,b,c] of [[0,.065,bright],[.065,.485,p.mid],[.485,.91,p.mid],[.91,1,gold]]){
        const v0=(f,d)=>v(f,a===.485?a+d:a)
        const v1=(f,d)=>v(f,b===.485?b-d:b)
        quad(v0(u,du),v0(t,dt),v1(t,dt),v1(u,du),c,c,tint(c,.93),tint(c,.93))
      }
      if(du>0||dt>0)quad(v(u,.485-du),v(t,.485-dt),v(t,.485+dt),v(u,.485+du),bright)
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
  function tower(i,lane){
    const side=i===0?-1:1,x=8.6*side,z=(lane-1)*3.4,p=heraldry[i],center=lane===1
    const body=batch(),g=new THREE.Group()
    const h=center?3.085:2.88
    g.name=(i===0?'靛蓝':'朱红')+'哨塔'+(lane+1)
    g.position.set(x,0,z)
    board.add(g)
    towers[i][lane]=g
    shadow(x,.009,z,1.57,1.37,.53)
    cone(x,-.123,z,1.196,1.137,.125,0x927064,10,0xd2b280)
    cone(x,.002,z,1.126,1.069,.031,0xae8558,10,0xe4c998)
    cone(x,.033,z,1.033,1,.009,0x745567,10,p.shadow)
    out=body
    const drum=(y0,y1,r0,r1,c,d=c,n=10)=>cone(0,y0,0,r0,r1,y1-y0,c,n,d,Math.PI/n,.04)
    drum(.04,.135,.986,.986,0x675062,0xb27b4d)
    drum(.134,.224,.974,.93,brass,gold)
    drum(.223,.43,.923,.776,0xc8a071,0xf2d9a8)
    drum(.424,1.17,.778,.738,0xe4c08f,ivory)
    drum(1.154,1.228,.793,.819,brass,gold)
    drum(1.223,1.383,.819,.94,p.shadow,p.mid)
    drum(1.37,1.441,.952,.95,gold,bright)
    drum(1.438,1.546,.866,.86,0xb18c69,0xf2d4a5)
    // Arched portcullis faces the lane but remains visible from above.
    local(0,0,0,-side*.384,()=>{
      gate()
      for(let k=1;k<10;k++){
        local(0,0,0,k*TAU/10,()=>{
          block(.225,.353,.679,.093,.826,.127,0xcc955e,.013,0xffe9b0)
          if(k===2||k===8){
            block(0,.315,.746,.387,.882,.072,p.dark,.016,p.mid)
            tri([-.193,.326,.781],[.193,.326,.781],[0,.184,.834],gold)
            quad([-.136,.74,.792],[0,.935,.794],[.136,.74,.792],[0,.536,.804],bright)
          } else {
            block(0,.702,.701,.132,.314,.082,0x5f3d4d,.018,0x42354e)
            block(0,.631,.732,.202,.084,.103,0xb89057,.025,ivory)
          }
          block(0,1.232,.844,.176,.116,.082,brass,.018,gold)
        })
      }
    })
    // Glazed ceramic eaves with copper seams and a crystalline finial.
    const roof=(y,r,t,dh)=>{
      drum(y-.062,y,r*.994,r,0x834949,gold)
      drum(y,y+dh,r,t,p.dark,p.mid)
      for(let k=0;k<10;k++)local(0,0,0,k*TAU/10,()=>{
        const a=Math.PI/10
        const v=(b,h,R)=>[Math.sin(b)*R,h,Math.cos(b)*R]
        quad(v(a-.072,y+.007,r),v(a+.073,y+.007,r),v(a+.056,y+dh+.009,t),v(a-.056,y+dh+.009,t),p.mid,p.mid,p.light,p.light)
      })
    }
    roof(1.556,1.015,.631,.281)
    roof(1.822,.739,.421,.285)
    roof(2.087,.49,.139,.35)
    drum(2.431,2.532,.173,.132,gold,bright,8)
    drum(2.512,h,.041,.038,brass,gold,6)
    drum(h-.056,h+.014,.065,.098,brass,gold,6)
    drum(h+.014,h+.131,.098,0,gold,bright,6)
    for(let k=0;k<5;k++){
      const a=TAU*k/5
      local(Math.sin(a)*.82,1.675,Math.cos(a)*.82,a,()=>{
        const w=k===0||center?.143:.081
        const corner=(u,v,d=0)=>[u,v,.08-v*1.306+d]
        const q=(w,d,c)=>quad(corner(-w,0,d),corner(0,w*.81,d),corner(w,0,d),corner(0,-w*.81,d),c)
        q(w,0,gold)
        if(center||k===0)q(w*.57,.009,p.gem)
      })
    }
    if(center)for(let sign of [-1,1]){
      local(sign*.899,0,-.126,0,()=>{
        drum(.061,.206,.341,.318,brass,gold,8)
        drum(.204,1.266,.319,.25,0xdfbf94,ivory,8)
        drum(1.244,1.334,.311,.345,brass,gold,8)
        drum(1.33,1.896,.356,.034,p.dark,p.light,8)
        drum(1.87,2.012,.081,0,gold,bright,6)
        block(0,.696,.252,.114,.292,.02,0x67444b)
      })
    }
    build(body,g,'琉璃瓦楼')
    pennant(g,side,h,p)
    out=land
  }

  const leaf=[0x82bb3c,0x7faf32,0xa5d13f,0x59af48,0x51a150]
  function pine(x,z,h){
    const t=pick([0x38a976,0x4fab57,0x268e69,0x58b950,0x229c78])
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
  function crystal(x,z,r,theme) {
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
  function waterfall(x,z,w) {
    const shades=[0x57cede,0x53dbda,0x7be6f3,0x9ceff7,0x46c1e8,0x5dd7ea]
    const basin=ring(x,.014,z-.237,w*.58,12,.09,.498)
    cap(basin,0x87f3d9,[x,.023,z-.237],0x20c4ca)
    for(const s of [-1,1]){
      for(let i=0;i<3;i++) {
        const r=range(.18,.351)
        stone(x+s*w*.493,range(-.226,-.108),z-.548+i*.258,r,r*1.36,r*.934,pick([0x999881,0xb0a083,0x788780]))
      }
      bush(x+s*w*.687,z-.375,.303,pick(leaf))
    }
    const count=12
    const ribbon=(u,k)=>{
      const [z0,h,m]=[[0,.021,1],[.221,-.043,1],[.387,-.27,1.035],[.573,-1.16,1.024],[.732,-2.83,1.097],[.903,-5.49,1.23]][k]
      return [x+(u-.5)*w*m,h,z+z0+Math.sin(44*u)*.037]
    }
    for(let i=0;i<count;i++){
      const u=i/count,v=(i+1)/count,c=pick(shades)
      const cs=[0x66f7ef,0xd5ffff,c,tint(c,.94),0x7eb9ef,0xd2f1ff]
      for(let n=0;n<5;n++)quad(ribbon(u,n),ribbon(v,n),ribbon(v,n+1),ribbon(u,n+1),cs[n],cs[n],cs[n+1],cs[n+1])
    }
    for(let i=0;i<14;i++){
      const d=range(.035,.098)
      stone(x+range(-.46,.46)*w,.002,z+range(-.174,.076),d,d*1.32,d,0xb3ffff,5)
    }
    out=water
    for(let i=0;i<18;i++){
      const a=range(-.416,.416)*w,wx=range(.009,.043),h=range(.133,.713)
      const start=water.p.length
      quad([x+a,0,z],[x+a+wx,0,z],[x+a+wx,-h,z],[x+a,-h,z],0xd1ffff)
      falls.push({start,z,vel:range(.49,.86),phase:rnd()})
    }
    out=land
  }
  function grove(side){
    const theme=heraldry[side===-1?0:1]
    // Rows of wildflowers break the edges of the paths while staying below the pieces.
    for(const z of [-1.707,1.706]){
      for(let x=2.05;x<7.66;x+=.334){
        const a=x*side,b=z+range(-.255,.212)
        tuft(a,b,range(.091,.206),pick(leaf))
        if(rnd()<.32)stone(a,-.081,b,range(.1,.201),.165,.131,pick([0xb5bb86,0xd0cf8a,0x8ab93e]))
      }
      for(const x of [2.782,5.45,7.106])patch(x*side,z,.432,x===5.45)
      bush(1.932*side,z,.258,0x71ad47)
    }
    for(const x of [2.24,3.36,4.32,7.25,8.52,9.17]){
      patch(x*side,4.943,.43,true)
      patch(x*side,-4.911,.47)
    }
    for(const [x,z,h] of [[2.92,-5.08,1.12],[3.67,-5.2,.78],[5.61,-5.03,1.413],[6.18,-5.077,.967],[9.94,-4.68,1.91],[10.819,-4.173,2.73],[11.19,-3.224,1.55],[10.614,-1.709,1.36],[11.34,-.777,2.135],[10.504,.272,1.235],[11.45,1.751,1.671],[10.85,2.528,2.215],[10.055,3.568,1.261],[10.71,4.184,1.574],[9.778,4.821,.92],[2.347,4.915,.89],[3.121,5.126,.649]]){
      pine(x*side,z,h*range(.93,1.07))
    }
    for(const [x,z,s] of [[10.51,-2.49,.584],[10.06,-1.208,.347],[11.169,.907,.448],[10.718,1.583,.45],[10.113,2.14,.32],[11.197,3.742,.335],[10.174,4.441,.413],[7.478,4.977,.282],[8.902,5.233,.358],[4.071,5.074,.292],[2.076,-4.864,.346],[4.71,-5.044,.348],[7.483,-5.187,.428],[9.466,-4.839,.416]]){
      bush(side*x,z,s,pick(leaf))
    }
    for(const [x,z,r] of [[11.132,-2.413,.436],[10.43,.773,.347],[10.113,-4.002,.414],[11.138,3.121,.469],[2.662,-4.847,.264],[3.5,5.103,.223]]){
      stone(side*x,-.161,z,r,r*1.727,r*.897,pick([0x92a28d,0x928983,0xb1ac93]),6)
    }
    for(const z of [-3.391,-1.584,-.324,1.171,2.695,4.406])patch(side*10.231,z,.382,true)
    crystal(10.317*side,1.537,.935,theme)
    crystal(10.155*side,-2.981,.737,theme)
    crystal(4.418*side,-5.031,.766,theme)
    crystal(7.955*side,5.069,.543,theme)
    waterfall(5.845*side,5.509,1.242)
  }

  for(let s of [-1,1]){
    shelf(s)
    for(let z of [-3.4,0,3.4])road(s,z)
    grove(s)
  }
  for(let lane=0;lane<3;lane++){
    bridge((lane-1)*3.4)
    for(let team=0;team<2;team++)tower(team,lane)
  }
  build(land,board,'云海石窟')
  build(shades,board,'草木投影',shadeMat)
  const foam=build(water,board,'云瀑',new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}))
  foam.frustumCulled=false
  const flow=foam.geometry.getAttribute('position')
  function update(t=0){
    for(const {attr,start,phase} of flags){
      for(let i=0;i<start.length;i+=3){
        const u=Math.abs(start[i]),a=t*4.373+phase-u*7.87
        attr.array[i+2]=start[i+2]+.1*u*Math.sin(a)
        attr.array[i+1]=start[i+1]+.044*u*Math.sin(a*.781)
      }
      attr.needsUpdate=true
    }
    for(const f of falls){
      const h=((f.phase+t*f.vel)%1)*4.95+.26
      for(let j=f.start;j<f.start+18;j+=3){
        const d=h-water.p[j+1]
        flow.array[j+1]=-d
        flow.array[j+2]=f.z+.485+.195*Math.sqrt(d)
      }
    }
    flow.needsUpdate=true
  }
  update(0)
  return {towers,update}
}
