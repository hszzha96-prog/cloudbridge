import * as T from 'three'
import {createArena,themes} from './arena.js'
import {makeHero} from './heroes.js'
import {cards} from './cards.js'
import {$,esc,I,btn,face,card,toast,timeLabel,hasPopup} from './ui.js'
const ground=23/Math.hypot(23,15),lift=15/Math.hypot(23,15),tau=Math.PI*2
const shades=['#32d6ff','#ff7664']
// Stealthed heroes render as a faint, see-through silhouette.
const veil=new T.MeshStandardMaterial({vertexColors:true,roughness:.4,transparent:true,opacity:.32,depthWrite:false,color:0xd8f4ff})
let scene,camera,renderer,field,ctx,low=false,lights,fields=[],weather=[],broken=new Set(),skin=0
let fight,send,play,W,H,P,Y,scale,narrow,sign=1,t=0,lastSeq=0,actors=new Map(),fx=[]
let chosen=null,drag=null,point=null,lock=false,skipClick=0,signature='',volume=false
const pos=(x,z,h=0)=>[W/2+x*sign*P,Y+(z*ground*sign-h*lift)*P]
const own=()=>fight.m.players[fight.seat]
const bySide=side=>side^(fight.seat%2)
const groundPoint=e=>({x:(e.clientX/scale-W/2)/P,z:(e.clientY/scale-Y)/P/ground})
const legal=r=>r&&Math.abs(r.x)<=4.85&&r.z>=1.2&&r.z<=7.65
// Spells may be cast anywhere on the board, including the enemy half.
const spellAt=r=>r&&Math.abs(r.x)<=4.85&&Math.abs(r.z)<=7.9
const chosenSpell=()=>chosen!=null&&cards[own().hand[chosen]]?.spell
const allowed=r=>chosenSpell()?spellAt(r):legal(r)
const glows={3:'#ca78ff',7:'#ff9839',8:'#bffaff',18:'#26efce',19:'#ffc94f',20:'#e0b070',22:'#c79bff',24:'#a8f6ff',25:'#ff8a3a',26:'#a6f3ff',27:'#7dff9a',28:'#ff5a4a'}
function init(){
 ctx=$('overlay').getContext('2d')
 try{
   renderer=new T.WebGLRenderer({canvas:$('field'),alpha:true,antialias:true,powerPreference:'high-performance'})
   renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
   scene=new T.Scene()
   camera=new T.OrthographicCamera(-6.75,6.75,9,-9,.1,100)
   camera.position.set(0,23,15);camera.lookAt(0,0,0)
   const hemi=new T.HemisphereLight(0xfafcff,0xffdfd5,1.94)
   scene.add(hemi)
   const sun=new T.DirectionalLight(0xfff3da,2.05)
   sun.position.set(-8,15,5);sun.castShadow=true
   Object.assign(sun.shadow.camera,{left:-13,right:13,top:13,bottom:-13,near:.5,far:48})
   sun.shadow.mapSize.set(1536,1536);sun.shadow.normalBias=.023;sun.shadow.bias=-.0002;scene.add(sun)
   const rim=new T.DirectionalLight(0xb8e9ff,1.08)
   rim.position.set(2,4,-7);scene.add(rim)
   lights={hemi,sun,rim}
   $('field').addEventListener('webglcontextlost',e=>{e.preventDefault();low=true;$('field').hidden=true})
 }catch{low=true;$('field').hidden=true}
 document.addEventListener('pointerdown',press)
 document.addEventListener('pointermove',move)
 document.addEventListener('pointerup',release)
 document.addEventListener('pointercancel',resetDrag)
 document.addEventListener('click',e=>{
   if(fight&&e.target.closest('.battlecard')&&e.detail&&performance.now()<skipClick){e.preventDefault();e.stopImmediatePropagation()}
 },true)
}
function resize(w,h,s,small){
 W=w;H=h;scale=s;narrow=small
 const top=small?106:4,bottom=small?276:0
 P=Math.min((h-top-bottom)/16.65,w/(small?13.75:26.1))
 Y=(h+top-bottom)*.5-.18*P
 const dpi=Math.min(2,Math.max(.65,devicePixelRatio*scale),2048/w)
 if(!low){
  camera.left=-W/2/P;camera.right=-camera.left
  camera.top=Y/P;camera.bottom=(Y-H)/P
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(dpi)
  renderer.setSize(W,H,false)
 }
 $('overlay').width=W*dpi;$('overlay').height=H*dpi;ctx.setTransform(dpi,0,0,dpi,0,0)
 $('fight').style.setProperty('--field',P*6.9+'px')
 $('fight').style.setProperty('--mid',Y+'px')
}
function theme(i){
 skin=themes[i]?i:0
 document.body.dataset.arena=skin
 weather=[]
 if(low)return
 for(const f of fields)if(f)f.board.visible=false
 field=fields[skin]||=createArena(scene,skin)
 field.board.visible=true
 const [sky,ground,hi,sunC,sunI,rimC,rimI]=themes[skin].light
 lights.hemi.color.setHex(sky);lights.hemi.groundColor.setHex(ground);lights.hemi.intensity=hi
 lights.sun.color.setHex(sunC);lights.sun.intensity=sunI
 lights.rim.color.setHex(rimC);lights.rim.intensity=rimI
}
function start(b,request,sound){
 if(!ctx)init()
 theme(b.theme||0);broken=new Set()
 fight=b;send=request;play=sound
 sign=b.seat%2?-1:1;lastSeq=b.m.events.at(-1)?.seq||0
 t=0;chosen=null;drag=null;point=null;lock=false;signature='';fx=[]
 for(const a of actors.values())a.obj?.removeFromParent()
 actors.clear()
 if(!low)field.towers.flat().forEach(tower=>{tower.visible=true;tower.scale.setScalar(1)})
 buildHud()
 updateHand()
}
function buildHud(){
 const roster=fight.roster,side=fight.seat%2
 const team=s=>{
  const party=roster.filter((_,k)=>k%2===s).sort((a,b)=>Number(b===roster[fight.seat])-Number(a===roster[fight.seat]))
  return `<div class="teamhead team${bySide(s)}"><div class="emblem">${face(party[0].avatar??0)}</div>
  <div class="teamnames"><b>${esc(party[0].name)}</b>${party[1]?'<small> + '+esc(party[1].name)+'</small>':''}
  <div class="alive" id="team${s}">${[0,1,2].map(()=>I('tower',24)).join('')}</div></div></div>`
 }
 $('hud').innerHTML=`<div class="scoreboard">${team(1-side)}
 <div class="clock"><span id="clock">1:30</span><small id="timing">即时对战</small></div>
 ${team(side)}</div><div class="controls">${btn('music',I(volume?'sound':'mute'),'circle','音乐与音效')}
 ${fight.network?'':btn('pause',I('pause'),'circle','暂停')}${btn('quit',I('flag'),'circle','认输')}</div>`
}
function updateHand(){
 const u=own(),sig=u.hand.join('-')+'/'+u.next
 if(sig!==signature){
  signature=sig
  $('palm').innerHTML=`<div class="handpanel"><div class="handTitle"><span>出战手牌</span><small>${fight.network?'联机':'人机'} · ${fight.m.players.length/2} 对 ${fight.m.players.length/2}</small></div>
    <div class="mana"><div class="drop">${I('bolt',19)}<b id="count"></b></div><div class="bar"><i id="meter"></i></div><span>10</span></div>
    <div class="bhand">${u.hand.map((id,i)=>card(id,u.levels[id],'play:'+i,'battlecard',i+1,'data-hand="'+i+'"')).join('')}</div>
    <div class="queued"><div>${face(u.next)}</div><div><small>下一张</small><b>${cards[u.next].name}</b></div></div></div>
    <div id="hint"></div>`
 }
 const e=Math.floor(u.energy+1e-7)
 const text=(id,str)=>{if($(id).textContent!==String(str))$(id).textContent=str}
 text('count',e)
 $('meter').style.width=(u.energy*10)+'%'
 const left=Math.max(0,Math.ceil(fight.m.duration-fight.m.time))
 text('clock',timeLabel(left))
 text('timing',fight.m.overtime?'加时 · 三倍回能':left<=30?'双倍回能':'即时对战')
 $('clock').classList.toggle('hurry',left<=30||!!fight.m.overtime)
 $('clock').parentElement.classList.toggle('overtime',!!fight.m.overtime)
 for(const a of fight.m.towers)$('team'+a.side).children[a.lane].classList.toggle('dead',a.hp<=0)
 $('palm').querySelectorAll('.battlecard').forEach((el,i)=>{
   el.classList.toggle('poor',cards[u.hand[i]].cost>e)
   el.classList.toggle('chosen',i===chosen)
 })
 text('hint',chosen==null?(fight.m.overtime?'加时赛：先拆一座塔就赢':left>=82?'选牌点下方草地，或直接拖放':'先攻破敌方主塔获胜'):cards[u.hand[chosen]].name+(chosenSpell()?' · 点击战场任意位置释放':' · 在蓝色区域放置'))
}
function pick(i){
 if(lock||!fight||fight.m.done||hasPopup())return
 if(i==null||i===chosen){chosen=null;updateHand();return}
 const me=own()
 if(me.energy+1e-7<cards[me.hand[i]].cost){toast('能量恢复中',860);return}
 chosen=i;play('select');updateHand()
}
async function summon(r){
 if(chosen==null||lock||!fight)return
 if(!allowed(r)){toast(chosenSpell()?'请在战场范围内释放':'请选择己方蓝色区域',1100);return}
 const index=chosen,b=fight
 chosen=null;point=null;lock=true
 try{await send(index,r.x*sign,r.z*sign);if(fight===b)updateHand()}
 catch(e){toast(e.message)}
 finally{if(fight===b)lock=false}
}
function press(e){
 if(e.button||!fight||lock||hasPopup()||fight.m.done)return
 const cardEl=e.target.closest('[data-hand]')
 if(cardEl){
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,i:Number(cardEl.dataset.hand)}
   return
 }
 if(e.target.closest('button')||e.target.closest('.handpanel'))return
 if(chosen!=null&&e.target.closest('#fight')){
   const r=groundPoint(e)
   summon(r)
 }
}
function resetDrag(){drag=null;point=null;$('ghost').className='';$('ghost').innerHTML=''}
function move(e){
 if(!fight||hasPopup())return
 if(drag&&drag.id===e.pointerId){
  if(!drag.started&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>6){
   drag.started=true
   if(chosen!==drag.i)pick(drag.i)
   if(chosen!==drag.i){resetDrag();return}
   $('ghost').innerHTML=face(own().hand[chosen]);$('ghost').className='floating'
  }
  if(drag.started)$('ghost').style.transform='translate('+(e.clientX/scale-34)+'px,'+(e.clientY/scale-81)+'px)'
 }
 if(chosen!=null)point=groundPoint(e)
}
function release(e){
 if(!drag||drag.id!==e.pointerId)return
 if(drag.started){
  skipClick=performance.now()+160
  const r=groundPoint(e)
  if(allowed(r))summon(r)
  else pick(null)
 }
 resetDrag()
}
function handleEvent(e){
 const {type,id,x,z}=e
 const a=actors.get(e.source),b=actors.get(e.uid)
 const spell=!!cards[id]?.spell
 if(type==='hit'){
   if(a&&!spell)a.hit=t+.225
   if(b)b.flash=t+.14
 }
 const color=type==='heal'?'#72ff8f':type==='down'?'#ffce50':type==='shield'?'#8ff4ff':type==='buff'?'#ff6a4a':glows[id]||shades[bySide(e.fromSide)]
 const ranged=type==='hit'&&!spell&&(id===-1||cards[id]?.range>2)
 const delay=ranged?.16:0
 const sound=type==='spell'?(id===26?'magic':id===27?'heal':'tower'):type==='spawn'?'place':type==='heal'||type==='shield'?'heal':type==='buff'?'select':type==='down'?'break':e.targetId===-1?'tower':ranged?'magic':'hit'
 if(!(type==='heal'&&spell&&e.n<1)&&!(type==='buff'&&fx.some(f=>f.type==='buff'&&t-f.born<.05)))play(sound,sign*x/7)
 if(type==='down'&&e.targetId===-1)broken.add(e.uid)
 fx.push({...e,color,born:t,delay,life:type==='spell'?(id===25?1.25:.9):.54})
}
function pieces(dt){
 const m=fight.m,alive=new Set()
 for(const u of m.units){
   alive.add(u.uid)
   let a=actors.get(u.uid)
   if(!a){
     const obj=low?null:makeHero(u.id,bySide(u.side))
     if(obj)scene.add(obj)
     a={obj,u,t0:t,x:u.x,z:u.z,flash:0,hit:0}
     actors.set(u.uid,a)
   }
   // Blend positions between public-room snapshots without delaying input or hits.
   if(fight.network&&m.frame!=null){
     if(a.u!==u){
       a.fromX=a.x;a.fromZ=a.z;a.moveAt=t
       a.blend=Math.min(.25,Math.max(.05,(m.frame-(a.lastFrame??m.frame-3))*.05))
       a.lastFrame=m.frame
     }
     if(a.blend){
       const k=Math.min(1,(t-a.moveAt+dt)/a.blend)
       a.x=a.fromX+(u.x-a.fromX)*k;a.z=a.fromZ+(u.z-a.fromZ)*k
     }
   }else{
     const k=Math.min(1,dt*26)
     a.x+=(u.x-a.x)*k;a.z+=(u.z-a.z)*k
   }
   a.u=u
 }
 for(const e of m.events)if(e.seq>lastSeq){handleEvent(e);lastSeq=e.seq}
 const c=ctx
 for(const [key,a] of actors){
  const {obj,u,x,z}=a,side=bySide(u.side)
  if(!alive.has(key)&&!a.out)a.out=t
  const gone=a.out?Math.min(1,(t-a.out)*4):0
  if(gone===1){obj?.removeFromParent();actors.delete(key);continue}
  const strike=Math.max(0,(a.hit-t)/.225),flash=Math.max(0,(a.flash-t)/.14)
  const jump=(1-Math.min(1,(t-a.t0)/.23))
  if(!low&&obj){
    const ghost=u.hidden>0&&!gone
    if(ghost!==!!a.ghost){
      a.ghost=ghost
      obj.traverse(o=>{if(!o.isMesh)return;o.userData.cloth??=o.material;o.material=ghost?veil:o.userData.cloth})
    }
    const scale=(.91+.044*Math.min(u.level-1,2))*(u.mini?.72:1)*(1-gone)*(1-.65*jump)
    obj.scale.set(scale,scale*(1-flash*.12),scale)
    const forward=side?1:-1
    const target=m.units.find(v=>v.uid===u.target)||m.towers.find(v=>v.uid===u.target)
    let angle=side?.25:2.73
    if(target&&Math.abs(target.z-z)<3.2)angle=Math.atan2((target.x-x)*sign,(target.z-z)*sign)
    if(side===0&&Math.abs(angle)>2.55)angle=Math.sign(angle)*2.55
    obj.rotation.y+=Math.atan2(Math.sin(angle-obj.rotation.y),Math.cos(angle-obj.rotation.y))*Math.min(1,dt*17)
    if(t===a.t0)obj.rotation.y=angle
    obj.rotation.z=-.11*strike+flash*.16+gone
    obj.rotation.x=.17*strike
    obj.position.set(x*sign,.09+jump*.86+gone*.28,z*sign+forward*(strike*.14-flash*.09))
    obj.userData.animate(t+key*.4,u.walk?1:0,strike)
  }
  const [px,py]=pos(x,z,.1)
  c.save();c.globalAlpha=(1-gone)*(u.hidden>0?.45:1)
  const r=P*.53*(u.mini?.78:1)
  // Status auras sit on the ground under the hero.
  if(u.rage>0){
    c.save();c.globalAlpha*=.55+.25*Math.sin(t*12+key);c.strokeStyle='#ff5a3a';c.lineWidth=3.5
    c.beginPath();c.ellipse(px,py,r*1.12,r*.74,0,0,tau);c.stroke()
    c.fillStyle='#ffb04a';for(let k=0;k<3;k++){const a2=t*3+k*2.1+key;c.beginPath();c.arc(px+Math.cos(a2)*r,py-((t*1.5+k/3)%1)*P*1.1,2.6,0,tau);c.fill()}
    c.restore()
  }
  if(u.slow>0){c.save();c.fillStyle='#9b5cff';c.globalAlpha*=.6;for(let k=0;k<3;k++){c.beginPath();c.arc(px+(k-1)*r*.6,py-P*.15+((t*1.6+k*.37)%1)*P*.3,2.8,0,tau);c.fill()}c.restore()}
  if(u.stun>0){c.save();c.strokeStyle='#bff6ff';c.lineWidth=2.4;c.globalAlpha*=.9
    for(let k=0;k<3;k++){const a2=t*4+k*2.09;c.beginPath();c.arc(px+Math.cos(a2)*r*.7,py-P*1.38+Math.sin(a2)*r*.18,3.2,0,tau);c.stroke()}c.restore()}
  if(u.shield>0){
    const g=c.createRadialGradient(px,py-P*.55,r*.2,px,py-P*.55,r*1.25)
    g.addColorStop(0,'#8ff4ff00');g.addColorStop(.8,'#8ff4ff33');g.addColorStop(1,'#d9fdffaa')
    c.save();c.fillStyle=g;c.beginPath();c.ellipse(px,py-P*.55,r*1.2,r*1.45,0,0,tau);c.fill()
    c.strokeStyle='#d9fdff';c.globalAlpha*=.5+.2*Math.sin(t*5);c.lineWidth=1.6;c.stroke();c.restore()
  }
  if(low&&$('faces').naturalWidth){
    c.save();c.beginPath();c.arc(px,py-r*.68,r,0,tau);c.clip()
    if(u.id<20)c.drawImage($('faces'),(u.id%5)*280.4+3,Math.floor(u.id/5)*280.5+4,273,272,px-r,py-r*1.68,2*r,2*r)
    else if($('faces2').naturalWidth)c.drawImage($('faces2'),((u.id-20)%3)*280,Math.floor((u.id-20)/3)*280,280,280,px-r,py-r*1.68,2*r,2*r)
    c.restore()
  }
  c.strokeStyle=shades[side];c.lineWidth=2.6;c.beginPath()
  if(low)c.arc(px,py-r*.68,r,0,tau)
  else c.ellipse(px,py,r,r*.66,0,.15,Math.PI-.15)
  c.stroke()
  c.fillStyle='#1d213b'
  const y=py-P*1.17
  c.beginPath();c.roundRect(px-r-1.6,y-1.4,r*2+3.2,7,3);c.fill()
  c.fillStyle=u.stun>0?'#ffda64':shades[side]
  c.fillRect(px-r,y,2*r*u.hp/u.max,4)
  if(u.shield>0){c.fillStyle='#e8fdff';c.fillRect(px-r,y-3.2,2*r*Math.min(1,u.shield/u.max),2.6)}
  c.restore()
 }
}
function mNear(m,o){return m.units.some(u=>Math.abs(o.x-u.x)<1.13 && Math.abs(o.z-u.z)<2.16)}
function towers(dt){
 const c=ctx
 for(const o of fight.m.towers){
   const s=bySide(o.side),l=sign===1||o.lane===2?o.lane:1-o.lane
   if(!low){
    const obj=field.towers[s][l]
    if(o.hp<=0&&obj.visible){obj.scale.y-=4*dt;if(obj.scale.y<.035)obj.visible=false}
   }
   const [x,y]=pos(o.x,o.z,0)
   const core=l===2
   const w=P*(core?1.83:1.56),h=P*.365
   const py=y-P*(core?1.99:1.56)
   const collide=mNear(fight.m,o)
   const cx=x+(collide&&!core?(l===0?-1:1)*P*1.15:0)
   if(o.hp<=0){
    if(!low)continue
    c.save();c.globalAlpha=.74;c.fillStyle='#372f33';c.beginPath();c.ellipse(x,y,P*.94,P*.75,0,0,tau);c.fill()
    c.fillStyle='#fff';c.font='bold '+P*.92+'px Arial';c.textAlign='center';c.fillText('×',x,y+.29*P)
    c.restore();continue
   }
   if(o.stun>0){
    c.save();c.globalAlpha=.55+.2*Math.sin(t*6);c.fillStyle='#bff6ff'
    c.beginPath();c.ellipse(x,y-P*.7,P*(core?1.1:.9),P*(core?1.3:1.05),0,0,tau);c.fill();c.restore()
   }
   c.save();c.beginPath();c.roundRect(cx-w/2,py,w,h,h/3);c.fillStyle=o.stun>0?'#3a6a8a':'#2a253d';c.fill()
   c.lineWidth=1.9;c.strokeStyle=core?'#ffcd6a':'#122030';c.stroke();c.clip()
   c.fillStyle=s?'#e43836':'#127eee';c.fillRect(cx-w/2,py,w*o.hp/o.max,h)
   c.fillStyle='#ffffff55';c.fillRect(cx-w/2,py,w*o.hp/o.max,h*.3)
   c.fillStyle='white';c.font='900 '+h*.86+'px Arial';c.textAlign='center';c.lineWidth=2.6;c.strokeStyle='#101b37'
   c.strokeText(o.hp,cx,py+h*.82);c.fillText(o.hp,cx,py+h*.82);c.restore()
 }
}
function spellFx(c,f,age){
 const k=age/f.life,[x,y]=pos(f.x,f.z,0),R=f.n*P
 c.save()
 if(f.id===25){
  // The meteor falls for 0.6 s, then a ring of fire spreads.
  const fall=Math.min(1,age/.6)
  c.globalAlpha=.35*(1-fall*.3);c.strokeStyle='#ff8a3a';c.lineWidth=3;c.setLineDash([8,6])
  c.beginPath();c.ellipse(x,y,R,R*ground,0,0,tau);c.stroke();c.setLineDash([])
  if(fall<1){
   const hx=x-P*3*(1-fall),hy=y-P*7*(1-fall)
   const g=c.createLinearGradient(hx+P*1.3,hy-P*3,hx,hy);g.addColorStop(0,'#ff6a2000');g.addColorStop(1,'#ffe9a0')
   c.globalAlpha=1;c.strokeStyle=g;c.lineCap='round';c.lineWidth=P*.38
   c.beginPath();c.moveTo(hx+P*1.3,hy-P*3);c.lineTo(hx,hy);c.stroke()
   c.fillStyle='#fff2c0';c.shadowColor='#ff7a2a';c.shadowBlur=26;c.beginPath();c.arc(hx,hy,P*.26,0,tau);c.fill()
  }else{
   const b=(age-.6)/(f.life-.6),rr=R*(.4+.8*Math.sqrt(b))
   const g=c.createRadialGradient(x,y,0,x,y,rr);g.addColorStop(0,'#fff6c8');g.addColorStop(.45,'#ffa03acc');g.addColorStop(1,'#ff3a1a00')
   c.globalAlpha=1-b;c.fillStyle=g;c.beginPath();c.ellipse(x,y,rr,rr*ground,0,0,tau);c.fill()
   for(let j=0;j<16;j++){const a=j*.4+f.seq,d=rr*(.5+j%4/5);c.fillStyle=j%2?'#ffd35a':'#ff6a2a';c.beginPath();c.arc(x+Math.cos(a)*d,y+Math.sin(a)*d*ground-b*P*1.2*(j%3),Math.max(1,4-b*3),0,tau);c.fill()}
  }
 }else{
  const col=glows[f.id]
  const grow=.6+.4*Math.min(1,k*3)
  const g=c.createRadialGradient(x,y,0,x,y,R)
  g.addColorStop(0,col+'00');g.addColorStop(.75,col+'55');g.addColorStop(1,col+'cc')
  c.globalAlpha=Math.min(1,(1-k)*1.6);c.fillStyle=g
  c.beginPath();c.ellipse(x,y,R*grow,R*ground*grow,0,0,tau);c.fill()
  c.strokeStyle='#ffffff';c.lineWidth=2.5;c.stroke()
  if(f.id===26)for(let j=0;j<12;j++){
   const a=j*tau/12,d=R*.72,sx=x+Math.cos(a)*d,sy=y+Math.sin(a)*d*ground
   c.fillStyle=j%2?'#e8feff':'#7fdcff';c.beginPath();c.moveTo(sx-5,sy);c.lineTo(sx,sy-P*.75*Math.min(1,k*4));c.lineTo(sx+5,sy);c.fill()
  }
  if(f.id===28)for(let j=0;j<3;j++){const rr=R*((k*1.6+j/3)%1);c.strokeStyle='#ffd35a';c.globalAlpha=1-rr/R;c.lineWidth=4;c.beginPath();c.ellipse(x,y,rr,rr*ground,0,0,tau);c.stroke()}
 }
 c.restore()
}
function zoneFx(){
 // Lasting zones (the healing spring) come from the match state itself.
 const c=ctx
 for(const z of fight.m.zones||[]){
  if(z.id!==27)continue
  const [x,y]=pos(z.x,z.z,0),R=z.r*P,life=Math.max(0,z.end-fight.m.frame)/80
  c.save();c.globalAlpha=.35+.35*Math.min(1,life*4)
  const g=c.createRadialGradient(x,y,0,x,y,R);g.addColorStop(0,'#c8ffd855');g.addColorStop(.85,'#4fe38a44');g.addColorStop(1,'#9dffb5cc')
  c.fillStyle=g;c.beginPath();c.ellipse(x,y,R,R*ground,0,0,tau);c.fill()
  c.strokeStyle='#d7ffe0';c.lineWidth=2;c.setLineDash([6,6]);c.lineDashOffset=-t*30;c.stroke();c.setLineDash([])
  for(let j=0;j<10;j++){const a=j*.63+z.uid,h=(t*.8+j/10)%1,d=R*.8*((j*37%10)/10)
   c.globalAlpha=(1-h)*.9;c.fillStyle=j%3?'#e9ffb0':'#7dff9a';c.beginPath();c.arc(x+Math.cos(a)*d,y+Math.sin(a)*d*ground-h*P*1.6,2.8,0,tau);c.fill()}
  c.restore()
 }
}
function sky(dt){
 const kind=themes[skin].weather
 if(!kind)return
 const c=ctx,want=kind==='snow'?70:kind==='ember'?46:38
 while(weather.length<want)weather.push({x:Math.random()*W,y:Math.random()*H,v:.5+Math.random(),r:Math.random(),p:Math.random()*tau})
 c.save()
 for(const w of weather){
  if(kind==='snow'){w.y+=dt*(34+40*w.v);w.x+=dt*14*Math.sin(t+w.p)}
  else if(kind==='ember'){w.y-=dt*(28+46*w.v);w.x+=dt*18*Math.sin(t*1.3+w.p)}
  else{w.y+=dt*(22+20*w.v);w.x+=dt*(26+20*Math.sin(t+w.p))}
  if(w.y>H+10)w.y=-10;if(w.y<-10)w.y=H+10;if(w.x>W+10)w.x=-10
  if(kind==='snow'){c.globalAlpha=.55+.4*w.r;c.fillStyle='#ffffff';c.beginPath();c.arc(w.x,w.y,1.2+2.2*w.r,0,tau);c.fill()}
  else if(kind==='ember'){c.globalAlpha=.4+.5*Math.abs(Math.sin(t*3+w.p));c.fillStyle=w.r>.5?'#ffb347':'#ff5a2a';c.beginPath();c.arc(w.x,w.y,1+2*w.r,0,tau);c.fill()}
  else if(w.r>.55){c.globalAlpha=.4+.5*Math.abs(Math.sin(t*2+w.p));c.fillStyle='#fff7a8';c.shadowColor='#fff7a8';c.shadowBlur=8;c.beginPath();c.arc(w.x,w.y,1.8,0,tau);c.fill();c.shadowBlur=0}
  else{c.globalAlpha=.8;c.fillStyle='#ffc2dc';c.save();c.translate(w.x,w.y);c.rotate(t*2+w.p);c.beginPath();c.ellipse(0,0,4.2,2.3,0,0,tau);c.fill();c.restore()}
 }
 c.restore()
}
function effects(){
 const c=ctx
 fx=fx.filter(f=>t-f.born<f.delay+(f.life||.54))
 const offsets=[]
 for(const f of fx){
  const age=t-f.born-f.delay
  if(f.type==='spell'){spellFx(c,f,age);continue}
  if(f.type==='down'&&f.targetId===-1){
   // A fallen tower leaves a puff of dust and tumbling stones.
   const [x,y]=pos(f.x,f.z,.4),k=Math.min(1,age/f.life)
   c.save();c.globalAlpha=1-k
   for(let j=0;j<14;j++){const a=j*.45+f.seq,d=P*(.4+1.6*k)*(.6+j%3/3)
    c.fillStyle=j%3?'#b9a48a':'#ffd36a';c.beginPath();c.arc(x+Math.cos(a)*d,y+Math.sin(a)*d*.6-P*1.4*k*(1-k)*4*(j%2),j%3?P*.12:3,0,tau);c.fill()}
   c.fillStyle='#e6dccb66';c.beginPath();c.ellipse(x,y,P*(.8+1.4*k),P*(.5+.9*k),0,0,tau);c.fill()
   c.restore()
  }
  const [x,y]=pos(f.x,f.z,f.type==='spawn'?.1:f.targetId===-1?1.33:.55)
  c.save()
  if(age<0){
   const [sx,sy]=pos(f.fromX,f.fromZ,f.id<0?1.72:.73),v=1+age/f.delay
   const at=q=>[sx+q*(x-sx),sy+q*(y-sy)-P*.56*Math.sin(q*Math.PI)]
   const [xx,yy]=at(v),[tx,ty]=at(Math.max(0,v-.35))
   if(Number.isFinite(tx+ty+xx+yy)&&/^#[0-9a-f]{6}$/i.test(f.color)){
    const g=c.createLinearGradient(tx,ty,xx,yy);g.addColorStop(0,f.color+'00');g.addColorStop(1,f.color)
    c.strokeStyle=g;c.lineWidth=P*.12;c.lineCap='round';c.beginPath();c.moveTo(tx,ty);c.quadraticCurveTo(...at(Math.max(0,v-.17)),xx,yy);c.stroke()
   }
   c.shadowColor=f.color;c.shadowBlur=13;c.fillStyle='white';c.strokeStyle=f.color;c.lineWidth=3
   c.beginPath();c.arc(xx,yy,P*.095,0,tau);c.fill();c.stroke()
  }else{
   c.globalAlpha=Math.max(0,1-age*2)
   c.strokeStyle=f.color;c.lineWidth=3;c.beginPath()
   const r=Math.sqrt(age)*P*(f.type==='down'||f.type==='spawn'?1.6:.74)
   c.ellipse(x,y,r,r*.72,0,0,tau);c.stroke()
   for(let j=0;j<7;j++){
    const ang=j*2.4+f.seq,rr=r*(1.1+j%3/4)
    c.fillStyle=j%2?f.color:'white';c.beginPath();c.arc(x+rr*Math.cos(ang),y+rr*Math.sin(ang),Math.max(1,3-age*4),0,tau);c.fill()
   }
   if(f.n>0&&(f.targetId<0||f.n>=35||f.type==='heal')){
    c.globalAlpha=Math.min(1,Math.max(0,2.5-age*4.9))
    c.fillStyle=f.type==='heal'?'#99ff98':f.targetId<0?'#ffe168':'#fff'
    c.font='900 '+P*.38+'px Arial';c.lineWidth=3;c.strokeStyle='#231c28';c.textAlign='center'
    let xx=x+.46*P,yy=Math.max(32,y-P*(1.1+age))
    while(offsets.some(([a,b])=>Math.abs(a-xx)<P*.82&&Math.abs(b-yy)<P*.39))xx+=P*.77
    offsets.push([xx,yy])
    const s=(f.type==='heal'?'+':'−')+f.n
    c.strokeText(s,xx,yy);c.fillText(s,xx,yy)
   }
  }
  c.restore()
 }
}
function region(){
 const c=ctx,magic=chosenSpell()
 const xx=W/2-P*4.85,yy=Y+(magic?-7.9:1.2)*P*ground,w=P*9.7,h=P*(magic?15.8:6.45)*ground
 c.save();c.beginPath();c.roundRect(xx,yy,w,h,12);c.fillStyle=magic?'rgba(178,92,255,.12)':'rgba(40,172,255,.25)';c.fill()
 c.strokeStyle=magic?'#b77bff':'#00aaff';c.lineWidth=4;c.stroke()
 c.strokeStyle='#e3fdff';c.lineWidth=2;c.setLineDash([9,7]);c.lineDashOffset=-t*35;c.stroke()
 if(allowed(point)){
  const range=magic?cards[own().hand[chosen]].range:.65
  c.beginPath();c.ellipse(W/2+point.x*P,Y+point.z*P*ground,P*range,P*range*(magic?ground:.71),0,0,tau)
  c.fillStyle=magic?'#d6a8ff55':'#73e8ff9c';c.fill();c.lineWidth=3;c.strokeStyle=magic?'#f0dcff':'#e3fdff';c.setLineDash([]);c.stroke()
 }
 c.restore()
}
function render(dt){
 t+=dt
 ctx.clearRect(0,0,W,H)
 if(low){
   if($('boardImage').naturalWidth)ctx.drawImage($('boardImage'),W/2-P*6.75,Y-P*9,13.5*P,18*P)
 }else field.update(t)
 zoneFx()
 if(chosen!=null)region()
 towers(dt);pieces(dt);effects();sky(dt)
 if(!low)renderer.render(scene,camera)
 updateHand()
}
function stop(){
 resetDrag();fight=null
 for(const a of actors.values())a.obj?.removeFromParent()
 actors.clear();$('palm').innerHTML='';$('hud').innerHTML=''
}
export const arena={start,resize,render,pick,selection:()=>chosen,stop,volume:v=>{volume=v;if(fight)buildHud()}}

