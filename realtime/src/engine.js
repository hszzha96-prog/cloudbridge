// Fixed 20 Hz simulation. No browser or clock dependencies; a serialized match is resumable.
import {cards} from './cards.js'

export const HZ = 20
const STEP = 1/HZ, END = 90, BRIDGE = 2.75, BANK = 1.1, EDGE = .91
const STARTER = [0,1,2,3,4,5,6,8]
const clamp = (x,lo,hi) => Math.max(lo,Math.min(x,hi))
const sign = side => side===0 ? 1 : -1
const bridge = lane => lane===0 ? -BRIDGE : BRIDGE
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z)
const alive = u => u.hp>0
const isTower = u => u.id===-1
const radius = t => t.lane===2 ? 1.23 : 1
const level = n => Number.isInteger(n) ? clamp(n,1,10) : 1
const round = n => Math.round(n*10000)/10000

function rand(m) {
  m.seed=(Math.imul(m.seed,1664525)+1013904223)>>>0
  return m.seed/4294967296
}
function player(input,seat) {
  const valid = Array.isArray(input.deck) && input.deck.length===8 &&
    new Set(input.deck).size===8 && input.deck.every(i=>Number.isInteger(i)&&cards[i])
  const deck=[...(valid ? input.deck : STARTER)]
  const levels=cards.map(c=>level(input.levels?.[c.id]))
  return {name:String(input.name??'旅人'),avatar:input.avatar??deck[0],bot:!!input.bot,deck,levels,side:seat%2,
    hand:deck.slice(0,4),next:deck[4],queue:deck.slice(4),energy:6,think:0}
}
export function createMatch(players,difficulty=1,seed=123) {
  if(!Array.isArray(players)||![2,4].includes(players.length))throw new RangeError('请使用 2 个或 4 个对战席位')
  const m={players:players.map(player),difficulty:[0,1,2].includes(difficulty)?difficulty:1,seed:seed>>>0,
    units:[],towers:[],time:0,duration:END,frame:0,done:false,winner:null,events:[],seq:0,serial:0}
  const squad=players.length===4
  for(let side=0;side<2;side++)for(let lane=0;lane<3;lane++){
    const core=lane===2
    const hp=core?(squad?1100:680):(squad?680:420)
    m.towers.push({uid:++m.serial,id:-1,side,lane,x:core?0:bridge(lane),z:(core?7:4.65)*sign(side),
      hp,max:hp,atk:Math.round((core?26:21)*(squad?1.32:1)),range:4.6,cd:1,wait:0,hit:0,target:0})
  }
  for(let i=0;i<m.players.length;i++)m.players[i].think=12+Math.floor(rand(m)*16)+(i>=2?14:0)
  return m
}
function event(m,type,a,t,n) {
  m.events.push({seq:++m.seq,type,x:t.x,z:t.z,side:t.side,uid:t.uid,n,
    fromX:a.x,fromZ:a.z,fromSide:a.side,source:a.uid,id:a.id,targetId:t.id})
  if(m.events.length>55)m.events.shift()
}
function tower(m,side,lane){return m.towers[side*3+lane]}

// Search concentric rings when a drop would intersect a tower or an existing unit.
function landing(m,side,lane,x,z) {
  const p={x,z}
  const clear=()=>m.towers.every(t=>!alive(t)||distance(p,t)>=radius(t)+.06) &&
    m.units.every(u=>distance(p,u)>=.85)
  if(clear())return p
  let best=null,score=Infinity
  for(let ring=1;ring<=6;ring++){
    for(let k=0;k<16;k++){
      const angle=k*Math.PI/8
      p.x=clamp(x+Math.cos(angle)*ring*.51,-4.85,4.85)
      p.z=sign(side)*clamp(Math.abs(z)+Math.sin(angle)*ring*.51,1.2,7.65)
      if((p.x<0?0:1)!==lane||!clear())continue
      const penalty=Math.hypot(p.x-x,p.z-z)+.02*Math.abs(p.x-bridge(lane))
      if(penalty<score){score=penalty;best={...p}}
    }
    if(best)return best
  }
  return null
}
function beeGift(m,bee) {
  if(bee.gifted)return
  let ally=null,d=Infinity
  for(const u of m.units){
    if(u===bee||u.side!==bee.side||u.lane!==bee.lane||u.honey||!alive(u))continue
    const r=distance(bee,u)
    if(r<d){d=r;ally=u}
  }
  if(ally){
    const plus=Math.round(ally.max*.25)
    ally.hp+=plus;ally.max+=plus;ally.honey=true;bee.gifted=true
    event(m,'heal',bee,ally,plus)
  }
}
export function deploy(m,seat,slot,x,z) {
  if(m.done||!Number.isInteger(seat)||!m.players[seat]||!Number.isInteger(slot)||slot<0||slot>3||
    !Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x)>4.85)return false
  const p=m.players[seat],side=seat%2,depth=z*sign(side)
  if(depth<1.2||depth>7.65)return false
  const id=p.hand[slot],c=cards[id],lane=x<0?0:1
  if(!c||p.energy+1e-7<c.cost||m.units.filter(u=>u.seat===seat).length>=12)return false
  const pos=landing(m,side,lane,x,z)
  if(!pos)return false
  const lv=p.levels[id],scale=1+.08*(lv-1)
  const hp=Math.round(c.hp*scale)+(id===5?40:0)
  const u={uid:++m.serial,id,seat,side,lane,level:lv,x:round(pos.x),z:round(pos.z),hp,max:hp,
    atk:Math.round(c.atk*scale),cd:c.cd,range:c.range,speed:c.speed,hit:0,wait:.23,stun:0,
    target:0,walk:false,revived:false}
  m.units.push(u)
  p.energy=Math.max(0,p.energy-c.cost)
  p.hand[slot]=p.queue.shift()
  p.queue.push(id)
  p.next=p.queue[0]
  event(m,'spawn',u,u,0)
  for(const ally of m.units)if(ally.side===side&&ally.lane===lane&&ally.id===9)beeGift(m,ally)
  return true
}

function nearest(a,list,range,allow) {
  let best=null,bestD=Infinity
  for(const other of list){
    if(!alive(other)||other.side===a.side||!allow(other))continue
    const d=distance(a,other)
    if(d>range)continue
    const score=d-(a.target===other.uid ? .32 : 0)
    if(score<bestD){bestD=score;best=other}
  }
  return best
}
function targetFor(m,a) {
  if(isTower(a)){
    if(a.lane===2&&alive(tower(m,a.side,0))&&alive(tower(m,a.side,1)))return null
    return nearest(a,m.units,a.range,()=>true)
  }
  const flank=tower(m,1-a.side,a.lane)
  const goal=alive(flank)?flank:tower(m,1-a.side,2)
  // A brawler already striking a building is committed; ranged units can be distracted.
  if(a.target===goal.uid&&a.range<2&&distance(a,goal)<=a.range+.62)return goal
  const rival=nearest(a,m.units,Math.max(a.range,3.35),u=>{
    if(u.lane!==a.lane&&Math.abs(a.z)<3.9)return false
    if(u.lane!==a.lane&&u.z*a.z<0)return false
    // Do not chase defenders behind an intact lane tower while it is in reach.
    return !(distance(a,goal)<a.range+.55&&distance(a,u)>distance(a,goal)+.1)
  })
  return rival||goal
}

// Crossing the river is only legal on a bridge. A unit approaching from either bank
// first aims at its bridge entrance and then heads to the far bank.
function direction(m,u,t) {
  const bx=bridge(u.lane)
  let x=t.x,z=t.z
  const bank=Math.sign(u.z)
  if(Math.abs(u.z)<BANK+.02){
    if(Math.abs(t.z)>BANK+.02){
      x=clamp(t.x,bx-.6,bx+.6)
      z=Math.sign(t.z)*(BANK+.1)
    }
  }else if(t.z*bank<BANK){
    if(Math.abs(u.x-bx)>.77){
      x=bx;z=bank*(BANK+.15)
    }else{
      x=clamp(t.x,bx-.64,bx+.64)
      z=clamp(t.z,-BANK-.15,BANK+.15)
    }
  }
  let dx=x-u.x,dz=z-u.z,d=Math.hypot(dx,dz)
  if(d<.0001)return [0,0]
  dx/=d;dz/=d
  // Move around the shoulders of a friendly tower instead of pushing into its base.
  let nearest=Infinity,detour=null
  for(const obstacle of m.towers){
    if(!alive(obstacle)||obstacle===t)continue
    const ox=obstacle.x-u.x,oz=obstacle.z-u.z
    const along=ox*dx+oz*dz,cross=ox*dz-oz*dx,r=radius(obstacle)+.06
    if(along<0||along>d||along>nearest||Math.abs(cross)>=r)continue
    nearest=along
    const turn=Math.abs(cross)<.001?(u.lane?1:-1)*sign(u.side):Math.sign(cross)
    const px=ox-dz*turn*(r+.31),pz=oz+dx*turn*(r+.31),mag=Math.hypot(px,pz)
    if(mag>.0001)detour=[px/mag,pz/mag]
  }
  return detour||[dx,dz]
}
function clampPosition(m,u) {
  u.x=clamp(u.x,-5.04,5.04)
  u.z=clamp(u.z,-7.89,7.89)
  for(const t of m.towers){
    if(!alive(t))continue
    const d=distance(t,u),r=radius(t)
    if(d>=r)continue
    if(d<1e-5){u.x+=r;continue}
    u.x=t.x+(u.x-t.x)*r/d;u.z=t.z+(u.z-t.z)*r/d
  }
  if(Math.abs(u.z)<BANK&&Math.abs(u.x-bridge(u.lane))>EDGE){
    if(Math.abs(u.x-bridge(u.lane))<EDGE+.17)u.x=clamp(u.x,bridge(u.lane)-EDGE,bridge(u.lane)+EDGE)
    else u.z=Math.sign(u.z||1)*BANK
  }
  u.x=round(u.x);u.z=round(clamp(u.z,-7.89,7.89))
}
function separate(m) {
  const us=m.units,offsets=us.map(()=>[0,0])
  for(let i=0;i<us.length;i++)for(let j=i+1;j<us.length;j++){
    const a=us[i],b=us[j],d=distance(a,b)
    if(d>.91)continue
    const gap=(.91-d)*.45
    const dx=d>1e-5?(a.x-b.x)*gap/d:gap
    const dz=d>1e-5?(a.z-b.z)*gap/d:0
    offsets[i][0]+=dx;offsets[i][1]+=dz
    offsets[j][0]-=dx;offsets[j][1]-=dz
  }
  us.forEach((u,i)=>{
    u.x+=offsets[i][0];u.z+=offsets[i][1];clampPosition(m,u)
  })
}
function strike(m,a,t,batch) {
  a.wait=a.cd;a.hit++
  let amount=a.atk
  if(m.units.some(u=>u.id===14&&u.side===a.side&&a.lane===u.lane)&&!isTower(a))amount*=1.18
  if(a.id===6&&a.hit===1)amount*=2
  if(a.id===15&&a.hit===1)amount+=35
  if(a.id===1&&a.hit%3===0)amount*=1.6
  if(a.id===7&&t.hp<t.max*.5)amount*=1.5
  if(a.id===18&&a.hp<a.max*.5)amount*=1.5
  if(a.id===13&&!isTower(t)&&a.hit%3===1)amount+=t.max*.15
  if(isTower(t))amount*=.85*(a.id===12?1.8:1)
  batch.push({a,t,amount})
  if(!isTower(t)&&(a.id===3||a.id===17)){
    let other=null,best=2.65
    for(const u of m.units){
      if(u.side!==t.side||u.lane!==t.lane||u===t)continue
      const dist=distance(t,u)
      if(dist<best){best=dist;other=u}
    }
    if(other)batch.push({a,t:other,amount:amount*(a.id===3 ? .55 : .8),splash:true})
  }
}

function heal(m,a,t,n) {
  if(!t||!alive(t)||!alive(a)||t.hp===t.max)return
  const amount=Math.min(Math.round(n),t.max-t.hp)
  if(amount<=0)return
  t.hp+=amount;event(m,'heal',a,t,amount)
}
function resolve(m,batch) {
  // All attacks were chosen from one time slice. Apply damage to both teams
  // before resolving any healing, including lifesteal and revival.
  const lastHit=new Map()
  for(const h of batch){
    const {a,t}=h
    const n=Math.min(t.hp,Math.round(h.amount*(t.id===0 ? .85 : 1)))
    if(!n)continue
    t.hp-=n;h.damage=n
    if(a.id===8&&!isTower(t))t.wait=round(t.wait+.18)
    if(a.id===2&&a.hit%3===0&&!isTower(t)){
      t.stun=.8;t.wait=round(t.wait+.8)
    }
    event(m,'hit',a,t,n)
    if(t.hp<=0)lastHit.set(t,a)
  }
  for(const [t,a] of lastHit){
    if(t.id===19&&!t.revived){
      t.revived=true;t.hp=Math.round(t.max*.55)
      event(m,'heal',t,t,t.hp)
    }else event(m,'down',a,t,0)
  }
  for(const {a,t,damage,splash} of batch){
    if(!alive(a)||splash)continue
    if(a.id===10&&!isTower(t)&&damage)heal(m,a,a,damage*.25)
    if(![4,11,16].includes(a.id))continue
    const mostHurt=lane=>{
      let best=null,loss=0
      for(const u of m.units){
        if(u.side!==a.side||u.lane!==lane||!alive(u))continue
        if(u.max-u.hp>loss){loss=u.max-u.hp;best=u}
      }
      return best
    }
    if(a.id===4)heal(m,a,mostHurt(a.lane),14)
    if(a.id===11&&a.hit%2===0)for(const lane of [0,1])heal(m,a,mostHurt(lane),15)
    if(a.id===16)for(const u of m.units)if(u.side===a.side&&u.lane===a.lane)heal(m,a,u,14)
  }
  if(lastHit.size)m.units=m.units.filter(alive)
}

function botAction(m,seat) {
  const p=m.players[seat],side=p.side,diff=m.difficulty
  const focus=seat>=2?1:0
  let best=-Infinity,choice=null
  for(const lane of [0,1]){
    const friend=m.units.filter(u=>u.lane===lane&&u.side===side)
    const foe=m.units.filter(u=>u.lane===lane&&u.side!==side)
    const risk=foe.reduce((v,u)=>v+Math.max(0,1+u.z*sign(side)/3),0)
    const enemy=tower(m,1-side,lane)
    const needTank=!friend.some(u=>u.range<2&&u.hp>=80)
    const defend=risk>1.4
    for(let slot=0;slot<4;slot++){
      const id=p.hand[slot],c=cards[id]
      if(c.cost>p.energy+1e-7)continue
      const ranged=c.range>2
      let tactical=(1-enemy.hp/enemy.max)*1.7+Math.min(risk,4)*1.25
      tactical+=needTank?(ranged?-.4:1.5):(ranged?1.3:-.5)
      if(!friend.length&&c.role==='辅助')tactical-=1.5
      if(friend.length>=3)tactical-=friend.length
      if(foe.length>=2&&(id===3||id===17))tactical+=1.8
      if(m.players.length===4&&lane===focus)tactical+=1
      tactical+=c.cost*.38+c.rank*.21
      const score=rand(m)*[7,3,1.55][diff]+tactical*[0,.68,1][diff]
      if(score>best){
        best=score
        const depth=diff===0?1.45+rand(m)*5.2 :
          defend?(ranged?5.95:3.15):(ranged?3.5:1.72)+rand(m)*(diff===2 ? .5 : 1)
        choice=[seat,slot,bridge(lane)+(rand(m)-.5)*1.5,sign(side)*depth]
      }
    }
  }
  return choice
}
function bots(m) {
  const commands=[]
  for(let seat=0;seat<m.players.length;seat++){
    const p=m.players[seat]
    if(!p.bot||m.frame<p.think)continue
    const choice=botAction(m,seat)
    if(!choice){p.think=m.frame+6;continue}
    commands.push(choice)
    const d=m.difficulty
    const factor=m.time>=m.duration-30 ? .57 : 1
    p.think=m.frame+Math.round(([69,54,21][d]+rand(m)*[30,32,28][d])*factor)
  }
  for(const command of commands)deploy(m,...command)
}
function compare(m) {
  const blue=alive(tower(m,0,2)),red=alive(tower(m,1,2))
  if(blue&&red&&m.time<m.duration)return
  m.done=true
  if(!blue||!red){m.winner=blue===red?-1:blue?0:1;return}
  const score=s=>m.towers.filter(t=>t.side===s&&alive(t)).reduce((n,t)=>n+100000+t.hp,0)
  const delta=score(0)-score(1)
  m.winner=delta===0?-1:delta>0?0:1
}
export function forfeit(m,side) {
  if(m.done||![0,1].includes(side))return false
  m.done=true;m.winner=1-side
  return true
}
export function tick(m) {
  if(m.done)return
  m.frame++;m.time=m.frame/HZ
  const regen=m.time>m.duration-30?2:1
  for(const p of m.players)p.energy=Math.min(10,(Math.round(p.energy*27)+regen)/27)
  bots(m)
  const batch=[],moves=[]
  for(const a of [...m.towers,...m.units]){
    if(!alive(a))continue
    a.wait=Math.max(0,round(a.wait-STEP))
    if(!isTower(a))a.walk=false
    if(a.stun>0){a.stun=round(a.stun-STEP);continue}
    const t=targetFor(m,a)
    a.target=t?.uid??0
    if(!t)continue
    const d=distance(a,t),reach=a.range+(isTower(t) ? .58 : 0)
    if(d<=reach+.008){
      if(a.wait<=0)strike(m,a,t,batch)
    }else if(!isTower(a)){
      const [dx,dz]=direction(m,a,t)
      const step=Math.min(d-reach,a.speed*STEP)
      moves.push({a,dx:dx*step,dz:dz*step})
    }
  }
  resolve(m,batch)
  for(const {a,dx,dz} of moves){
    if(!alive(a)||a.stun>0)continue
    a.x+=dx;a.z+=dz;a.walk=true
  }
  separate(m)
  compare(m)
}
