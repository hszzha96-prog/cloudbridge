import * as T from 'three'
import {createIsland} from './island.js'
import {makeHero} from './heroes.js'
import {xOf,zOf,towerX,level} from './rules.js'

const $=id=>document.getElementById(id)
const team=['#45dcff','#ff7663']
const tau=Math.PI*2
const ground=20/Math.hypot(20,16), height=16/Math.hypot(20,16)
let scene,camera,renderer,isle,actors=new Map(),W,H,P,Y,dpi,headerFloor
let fx=[],clock=0,towerKeys=[],towerValues=[],low=false
let ctx
export const xy=(x,z,y=0)=>[W/2+x*P,Y+(z*ground-y*height)*P]
export const pin=(el,x,z,y=0)=>{
  let [a,b]=xy(x,z,y)
  el.style.left=a+'px';el.style.top=b+'px'
}
export function init(){
  ctx=$('fx').getContext('2d')
  try{
    renderer=new T.WebGLRenderer({canvas:$('arena'),alpha:true,antialias:true,powerPreference:'high-performance'})
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFSoftShadowMap
    scene=new T.Scene()
    camera=new T.OrthographicCamera(-13,13,9,-9,.1,100)
    camera.position.set(0,20,16)
    camera.lookAt(0,0,0)
    scene.add(new T.HemisphereLight(0xfafcff,0xffdfd5,1.94))
    const sun=new T.DirectionalLight(0xfff3da,2.05)
    sun.position.set(-8,15,5)
    sun.castShadow=true
    Object.assign(sun.shadow.camera,{left:-14,right:14,top:14,bottom:-14,near:.5,far:48})
    sun.shadow.mapSize.set(2048,2048)
    sun.shadow.normalBias=.022
    sun.shadow.bias=-.00019
    scene.add(sun)
    const rim=new T.DirectionalLight(0xb8e9ff,1.08)
    rim.position.set(2,4,-7)
    scene.add(rim)
    isle=createIsland(scene)
    $('arena').addEventListener('webglcontextlost',e=>{
      e.preventDefault()
      low=true;document.body.classList.add('lite')
    },{once:true})
  }catch(e){
    console.warn('切换为兼容画面',e.message);low=true
    document.body.classList.add('lite')
  }
}
export function size(w,h,scale,portrait){
  W=w;H=h
  const top=portrait?220:99,bottom=portrait?380:206
  headerFloor=portrait?260:123
  P=Math.min(W/25.4,(H-top-bottom)/10.15,portrait?32:82)
  Y=(H-bottom+top)/2+.26*P
  const cv=$('fx')
  dpi=Math.max(.6,Math.min(1.75,devicePixelRatio*scale,2150/w))
  if(!low){
    camera.left=-W/(P*2);camera.right=-camera.left
    camera.top=Y/P;camera.bottom=(Y-H)/P
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(dpi)
    renderer.setSize(W,H,false)
  }
  cv.width=W*dpi;cv.height=H*dpi;ctx.setTransform(dpi,0,0,dpi,0,0)
  document.documentElement.style.setProperty('--tile',P+'px')
  document.documentElement.style.setProperty('--cy',Y+'px')
}
export function sync(g,b,reset=false){
  if(reset){fx=[];actors.forEach(a=>a.o?.removeFromParent());actors.clear()}
  const wanted=new Set()
  if(g.phase!=='pass'&&g.phase!=='over')for(let side=0;side<2;side++){
    if(!b&&g.mode==='duel'&&side!==g.turn)continue
    g.teams[side].slots.forEach((v,i)=>{
      if(!v)return
      const id=v.id,key=side+'-'+id
      wanted.add(key)
      if(!actors.has(key)){
        const o=low?null:makeHero(id,side)
        if(o)scene.add(o)
        actors.set(key,{o,id,side,t:reset?1:0})
      }
      const a=actors.get(key)
      a.unit=b?.heroes.find(u=>u.i===i&&u.side===side)
      a.i=i;a.home=xOf(side,i);a.z=zOf(i>>1)
      a.x=a.home;a.lv=level(g,side,id)
    })
  }
  for(const [k,a] of actors)if(!wanted.has(k)){a.o?.removeFromParent();actors.delete(k)}
  towerKeys=g.towers.flatMap((ts,s)=>ts.map((hp,l)=>({s,l,hp})))
  towerValues=towerKeys.map(t=>t.hp)
  if(!low)for(const {s,l,hp} of towerKeys){
    const obj=isle.towers[s][l]
    obj.scale.setScalar(hp?1:.001)
    obj.visible=hp>0
  }
}
function drawActors(dt,t,b){
  const c=ctx
  for(let a of actors.values()){
    const u=a.unit,o=a.o
    const old=a.x
    a.t+=dt
    a.x=u?.x??a.home
    if(u)a.z=u.z
    const down=u&&u.hp<=0
    if(down&&a.died==null)a.died=t
    const falling=down?Math.min(1,(t-a.died)*3.5):0
    if(falling>=1){if(o)o.visible=false;continue}
    const hit=Math.max(0,(a.hit||0)-t)*4
    const flash=Math.max(0,(a.flash||0)-t)*6
    const run=b&&u?.walk&&Math.abs(a.x-old)>0
    const dir=a.side?-1:1
    if(!low){
      const k=1.18*(1-falling)*(a.t>.28?1:.2+.8*Math.sin(a.t*7.3)+.18*a.t/.28)
      o.scale.set(k*(1+flash*.065),k*(1-flash*.12),k*(1+flash*.065))
      o.rotation.y=dir*((b?.time>0?.99:.68)+hit*.09)
      o.rotation.x=hit*.25
      o.rotation.z=dir*(-hit*.16+flash*.08+falling*1.5)
      o.position.set(a.x+dir*(hit*.22-flash*.14),.085+Math.sin(falling*Math.PI)*.43,a.z)
      o.userData.animate(t,run?1:0,hit)
    }
    const [x,y]=xy(a.x,a.z,.12),s=P*.78
    c.save()
    c.globalAlpha=1-falling
    if(low&&$('faces').naturalWidth){
      const w=P*1.44
      c.save()
      c.beginPath();c.arc(x,y-w*.41,w*.5,0,tau);c.clip()
      c.drawImage($('faces'),(a.id%5)*280.4+4,Math.floor(a.id/5)*280.5+3,272,273,x-w/2,y-w*.91,w,w);c.restore()
      c.beginPath();c.arc(x,y-w*.41,w*.5,0,tau);c.lineWidth=3;c.strokeStyle=team[a.side];c.stroke()
    }
    if(b&&!down){
      const yy=y-1.51*P
      c.fillStyle='#0d2039';c.beginPath();c.roundRect(x-s*.67-2,yy-2,s*1.34+4,P*.095+4,4);c.fill()
      c.fillStyle=team[a.side];c.fillRect(x-s*.67,yy,s*1.34*u.hp/u.max,P*.095)
    }
    c.restore()
  }
}
export function event(type,a,target,n){
  const key=u=>actors.get(u.side+'-'+u.id)
  if(type==='hit'&&!a.tower)key(a).hit=clock+.25
  if(type!=='heal'&&!target.tower)key(target).flash=clock+.16
  const heal=type==='heal',down=type==='down'
  const ranged=a.range>2&&!heal&&!down
  const tint=({1:'#8aff6e',3:'#d079ff',7:'#ff9333',8:'#83f9ff',11:'#ffb5da',13:'#b080ff',15:'#ffb33c',17:'#ff6636',19:'#ffb23d'})[a.id]
  // Combine near-simultaneous hits without losing their separate trails.
  const prior=fx.find(f=>f.target===target&&f.n&&f.heal===heal&&clock-f.t<.42)
  if(n&&prior){n+=prior.n;prior.n=0}
  fx.push({x:a.x,z:a.z,y:a.tower?2:.94,b:target.x,k:target.z,h:target.tower?1.65:.95,
    t:clock,delay:ranged?.19:0,c:heal?'#7affb4':down?'#ffcd63':tint||team[a.side],target,
    n,down,heal,angle:Math.random()*tau,big:!!target.tower})
}
function effects(t){
  let c=ctx
  const labels=[]
  fx=fx.filter(f=>t-f.t<f.delay+.73)
  for(const f of fx){
    const [x,y]=xy(f.x,f.z,f.y),[tx,ty]=xy(f.b,f.k,f.h)
    const u=(t-f.t)-f.delay
    c.save()
    if(u<0){
      const v=1+u/f.delay
      const bx=x+(tx-x)*v,by=y+(ty-y)*v-Math.sin(v*Math.PI)*P*.52
      c.shadowColor=f.c;c.shadowBlur=14;c.fillStyle='#fffbd9'
      c.strokeStyle=f.c;c.lineWidth=4;c.beginPath();c.arc(bx,by,6,0,tau);c.fill();c.stroke()
      c.beginPath();c.moveTo(bx,by);c.lineTo(bx-(tx-x)*.13,by-(ty-y)*.15+Math.cos(v*Math.PI)*P*.16);c.stroke()
    }else{
      if(u<.44){
        c.globalAlpha=1-u/.44
        const r=Math.sqrt(u)*P*(f.down?2.9:1.3)
        c.strokeStyle=f.c;c.lineWidth=4*(1-u/.46)
        c.beginPath();c.arc(tx,ty,r*.73,0,tau);c.stroke()
        for(let i=0;i<(f.down?20:7);i++){
          c.fillStyle=i%2?f.c:'#fff6c3'
          const a=f.angle+i*2.4,d=r*(1+(i%3)*.28)
          c.beginPath();c.arc(tx+Math.sin(a)*d,ty+Math.cos(a)*d+u*u*112,Math.max(1,4-6*u),0,tau);c.fill()
        }
      }
      if(f.n){
        const yy=Math.max(headerFloor,ty-P*((f.heal?.1:1.14)+.65*u))
        const dir=f.target.side?1:-1
        let xx=tx+P*dir*(f.heal?.54:.15)
        for(let attempt=0;attempt<5&&labels.some(([x,y])=>Math.abs(y-yy)<.49*P&&Math.abs(x-xx)<.98*P);attempt++)xx+=dir*P
        labels.push([xx,yy])
        c.globalAlpha=Math.min(1,Math.max(0,2.9-3.8*u))
        c.font='1000 '+(P*(f.big?.51:.425)+3*Math.max(0,1-6*u))+'px Arial';c.textAlign='center'
        c.lineJoin='round';c.lineWidth=4;c.strokeStyle='#261c2f'
        c.fillStyle=f.heal?'#7dff98':f.big?'#ffd75e':'white'
        const text=(f.heal?'+':'−')+f.n
        c.strokeText(text,xx,yy);c.fillText(text,xx,yy)
      }
    }
    c.restore()
  }
}
export function render(dt,b){
  clock+=dt
  const c=ctx,t=clock
  c.clearRect(0,0,W,H)
  if(low){
    if($('boardImage').naturalWidth)c.drawImage($('boardImage'),W/2-P*13,Y-P*7,P*26,P*14)
  } else isle.update(t)
  drawActors(dt,t,b)
  for(let [i,item] of towerKeys.entries()){
    const {s,l}=item
    const hp=b?.towers.find(u=>u.side===s&&u.lane===l)?.hp??item.hp
    if(towerValues[i]!==hp){
      towerValues[i]=hp
      const el=$('tower'+i)
      if(el){el.querySelector('i').style.width=hp+'%';el.querySelector('b').textContent=hp||'破';el.classList.toggle('gone',hp<=0)}
    }
    if(low&&hp<=0){
      const [x,y]=xy(towerX(s),zOf(l),.9)
      c.save();c.fillStyle='#172a46bd';c.beginPath();c.arc(x,y,P,0,tau);c.fill()
      c.font='bold '+P+'px Arial';c.textAlign='center';c.fillStyle='white';c.fillText('×',x,y+P*.32);c.restore()
    }
    if(!low&&hp<=0){
      const o=isle.towers[s][l]
      if(o.visible){o.scale.y-=dt*2.65;if(o.scale.y<.02)o.visible=false}
    }
  }
  effects(t)
  if(!low)renderer.render(scene,camera)
}
