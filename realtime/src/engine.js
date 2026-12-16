// Fixed 20 Hz simulation. No browser or clock dependencies; a serialized match is resumable.
import {cards} from './cards.js'

export const HZ = 20
const STEP = 1/HZ, END = 90, OVERTIME = 60, BRIDGE = 2.75, BANK = 1.1, EDGE = .91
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
const hiddenFrom = u => u.hidden>0
// Spell pulses: first frame offset, last frame offset.
const SPELL = {25:[12,13],26:[0,1],27:[0,80],28:[0,1]}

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
    units:[],towers:[],zones:[],time:0,duration:END,overtime:false,frame:0,done:false,winner:null,events:[],seq:0,serial:0}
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
function spawn(m,seat,id,pos,lane) {
  const p=m.players[seat],side=seat%2,c=cards[id]
  const lv=p.levels[id],scale=1+.08*(lv-1)
  const hp=Math.round(c.hp*scale)+(id===5?40:0)
  const u={uid:++m.serial,id,seat,side,lane,level:lv,x:round(pos.x),z:round(pos.z),hp,max:hp,
    atk:Math.round(c.atk*scale),cd:c.cd,range:c.range,speed:c.speed,hit:0,wait:.23,stun:0,
    target:0,walk:false,revived:false,shield:0,hidden:id===24?2.5:0,slow:0,rage:0}
  if(c.count>1)u.mini=true
  m.units.push(u)
  event(m,'spawn',u,u,0)
  return u
}
// Spells land anywhere on the board. Their effects run from m.zones inside tick().
function cast(m,seat,id,x,z) {
  const p=m.players[seat],c=cards[id],scale=1+.08*(p.levels[id]-1)
  const [first,last]=SPELL[id]
  const zone={uid:++m.serial,id,seat,side:seat%2,x:round(x),z:round(z),r:c.range,
    power:Math.round(c.atk*scale),next:m.frame+first,end:m.frame+last}
  m.zones.push(zone)
  event(m,'spell',zone,zone,c.range)
}
export function deploy(m,seat,slot,x,z) {
  if(m.done||!Number.isInteger(seat)||!m.players[seat]||!Number.isInteger(slot)||slot<0||slot>3||
    !Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x)>4.85)return false
  const p=m.players[seat],side=seat%2,depth=z*sign(side)
  const id=p.hand[slot],c=cards[id]
  if(!c||p.energy+1e-7<c.cost)return false
  m.zones??=[]
  if(c.spell){
    if(Math.abs(z)>7.9)return false
    cast(m,seat,id,x,z)
    p.cast=(p.cast||0)+1
  }else{
    if(depth<1.2||depth>7.65)return false
    const mine=m.units.filter(u=>u.seat===seat).length,lane=x<0?0:1
    if(mine>=12)return false
    // Squads fan out behind the drop point and never cross into the other lane.
    const spots=c.count>1?[[0,0],[-.48,.42],[.48,.42]]:[[0,0]]
    const placed=[]
    for(let k=0;k<c.count&&mine+k<12;k++){
      const [ox,oz]=spots[k].map((v,i)=>i?v:v*sign(side))
      const px=lane?clamp(x+ox,.06,4.85):clamp(x+ox,-4.85,-.06)
      const pz=sign(side)*clamp(depth+oz,1.2,7.65)
      const pos=landing(m,side,lane,px,pz)
      if(!pos)break
      placed.push(pos)
      // Reserve the spot so the next squad member lands beside it.
      m.units.push({x:pos.x,z:pos.z,hp:1,side,lane,seat:-1,reserved:true})
    }
    m.units=m.units.filter(u=>!u.reserved)
    if(!placed.length)return false
    const fresh=placed.map(pos=>spawn(m,seat,id,pos,lane))
    for(const ally of m.units)if(ally.side===side&&ally.lane===lane&&ally.id===9)beeGift(m,ally)
    if(id===23){
      const amount=Math.round(85*(1+.08*(fresh[0].level-1)))
      for(const u of m.units)if(u.side===side&&u.lane===lane&&alive(u)){
        u.shield=Math.max(u.shield||0,amount)
        event(m,'shield',fresh[0],u,amount)
      }
    }
  }
  p.energy=Math.max(0,p.energy-c.cost)
  p.hand[slot]=p.queue.shift()
  p.queue.push(id)
  p.next=p.queue[0]
  p.played=(p.played||0)+1
  return true
}

function nearest(a,list,range,allow) {
  let best=null,bestD=Infinity
  for(const other of list){
    if(!alive(other)||other.side===a.side||hiddenFrom(other)||!allow(other))continue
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
  a.wait=round(a.cd*(a.rage>0?.8:1));a.hit++
  let amount=a.atk
  if(a.rage>0)amount*=1.35
  if(m.units.some(u=>u.id===14&&u.side===a.side&&a.lane===u.lane)&&!isTower(a))amount*=1.18
  if(a.id===6&&a.hit===1)amount*=2
  if(a.id===15&&a.hit===1)amount+=35
  if(a.id===1&&a.hit%3===0)amount*=1.6
  if(a.id===7&&t.hp<t.max*.5)amount*=1.5
  if(a.id===18&&a.hp<a.max*.5)amount*=1.5
  if(a.id===13&&!isTower(t)&&a.hit%3===1)amount+=t.max*.15
  if(isTower(t))amount*=.85*(a.id===12?1.8:1)
  const hit={a,t,amount}
  if(a.id===24&&a.hit===1)hit.freeze=1.2
  if(a.id===22&&!isTower(t))hit.slow=1.5
  batch.push(hit)
  if(a.id===22&&!isTower(t)){
    const near=m.units.filter(u=>u!==t&&u.side===t.side&&alive(u)&&distance(t,u)<1.8)
      .sort((p,q)=>distance(t,p)-distance(t,q)||p.uid-q.uid).slice(0,2)
    for(const u of near)batch.push({a,t:u,amount:amount*.45,splash:true,slow:1.5})
  }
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
// Shields soak damage first. Returns the total absorbed by shield and health.
function harm(t,amount) {
  const n=Math.min(t.hp+(t.shield||0),amount)
  if(n<=0)return 0
  const soak=Math.min(t.shield||0,n)
  if(soak)t.shield=round(t.shield-soak)
  t.hp-=n-soak
  return n
}
function zones(m,batch) {
  for(const z of m.zones){
    if(z.spent||m.frame<z.next)continue
    const src={uid:z.uid,id:z.id,x:z.x,z:z.z,side:z.side}
    const inside=(u,extra=0)=>distance(z,u)<=z.r+extra
    if(z.id===25||z.id===26){
      for(const u of m.units)if(u.side!==z.side&&alive(u)&&inside(u))
        batch.push({a:src,t:u,amount:z.power,spell:true,freeze:z.id===26?2.4:0})
      for(const t of m.towers)if(t.side!==z.side&&alive(t)&&inside(t,radius(t)*.6))
        batch.push({a:src,t,amount:z.power*(z.id===25?.35:1),spell:true,freeze:z.id===26?2.4:0})
    }
    if(z.id===27){
      for(const u of m.units)if(u.side===z.side&&alive(u)&&inside(u)&&u.hp<u.max){
        const n=Math.min(z.power,u.max-u.hp)
        u.hp+=n;event(m,'heal',src,u,n)
      }
      z.next+=10
    }
    if(z.id===28)for(const u of m.units)if(u.side===z.side&&alive(u)&&inside(u)){
      u.rage=6;event(m,'buff',src,u,0)
    }
    if(z.id!==27)z.spent=true
  }
  m.zones=m.zones.filter(z=>m.frame<z.end)
}
function resolve(m,batch) {
  // All attacks were chosen from one time slice. Apply damage to both teams
  // before resolving any healing, including lifesteal and revival.
  const lastHit=new Map()
  // Attacking breaks stealth, but only after every unit has chosen its target.
  for(const h of batch)if(!h.spell&&h.a.hidden>0)h.a.hidden=0
  for(const h of batch){
    const {a,t}=h
    if(!alive(t))continue
    const n=harm(t,Math.round(h.amount*(t.id===0 ? .85 : 1)))
    if(!n)continue
    h.damage=n
    if(!h.spell){
      if(a.id===8&&!isTower(t))t.wait=round(t.wait+.18)
      if(a.id===2&&a.hit%3===0&&!isTower(t)){
        t.stun=.8;t.wait=round(t.wait+.8)
      }
    }
    if(h.freeze&&alive(t))t.stun=Math.max(t.stun||0,h.freeze)
    if(h.slow&&alive(t))t.slow=Math.max(t.slow||0,h.slow)
    event(m,'hit',a,t,n)
    if(t.hp<=0)lastHit.set(t,a)
  }
  // Thorns answer melee blows after every blow of the time slice has landed.
  for(const h of batch){
    const {a,t}=h
    if(t.id!==20||!h.damage||h.spell||h.splash||isTower(a)||a.range>=2||!alive(a))continue
    const n=harm(a,Math.round(h.damage*.3))
    if(!n)continue
    event(m,'hit',t,a,n)
    if(a.hp<=0)lastHit.set(a,t)
  }
  for(const [t,a] of lastHit){
    if(t.id===19&&!t.revived){
      t.revived=true;t.hp=Math.round(t.max*.55)
      event(m,'heal',t,t,t.hp)
    }else{
      event(m,'down',a,t,0)
      if(a.id===24&&alive(a))a.hidden=1.5
    }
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
      if(c.spell||c.cost>p.energy+1e-7)continue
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
  // Spells: value every unit (and enemy tower) as an aiming point.
  for(let slot=0;slot<4;slot++){
    const id=p.hand[slot],c=cards[id]
    if(!c.spell||c.cost>p.energy+1e-7)continue
    const hostile=id===25||id===26
    const points=m.units.filter(u=>alive(u)&&(u.side!==side)===hostile)
    if(hostile)points.push(...m.towers.filter(t=>t.side!==side&&alive(t)))
    for(const q of points){
      let value=0
      for(const u of m.units){
        if(!alive(u)||(u.side!==side)!==hostile||distance(q,u)>c.range)continue
        if(id===25)value+=Math.min(u.hp,c.atk)/55
        if(id===26)value+=cards[u.id].cost*.55
        if(id===27)value+=(u.max-u.hp)/70
        if(id===28)value+=(u.target&&u.z*sign(side)<2.6)?cards[u.id].cost*.45:.2
      }
      if(hostile)for(const t of m.towers)if(t.side!==side&&alive(t)&&distance(q,t)<=c.range+radius(t)*.6)value+=id===25?1.3:.8
      const need=[3.2,3.4,2.2,3][id-25]
      if(value<need)continue
      const score=rand(m)*[7,3,1.55][diff]+(value*1.25+c.cost*.38)*[0,.68,1][diff]
      if(score>best){
        best=score
        choice=[seat,slot,clamp(q.x,-4.85,4.85),clamp(q.z,-7.9,7.9)]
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
    const factor=m.overtime?.45:m.time>=END-30 ? .57 : 1
    p.think=m.frame+Math.round(([69,54,21][d]+rand(m)*[30,32,28][d])*factor)
  }
  for(const command of commands)deploy(m,...command)
}
const standing=(m,s)=>m.towers.filter(t=>t.side===s&&alive(t)).length
function compare(m) {
  const blue=alive(tower(m,0,2)),red=alive(tower(m,1,2))
  if(!blue||!red){m.done=true;m.winner=blue===red?-1:blue?0:1;return}
  // Sudden death: during overtime the first tower to fall decides the match.
  const a=standing(m,0),b=standing(m,1)
  if(m.overtime&&a!==b){m.done=true;m.winner=a>b?0:1;return}
  if(m.time<m.duration)return
  if(!m.overtime&&a===b){m.overtime=true;m.duration=END+OVERTIME;return}
  m.done=true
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
  const regen=m.overtime?3:m.time>END-30?2:1
  for(const p of m.players)p.energy=Math.min(10,(Math.round(p.energy*27)+regen)/27)
  bots(m)
  m.zones??=[]
  const batch=[],moves=[]
  zones(m,batch)
  for(const u of m.units)for(const k of ['hidden','slow','rage'])if(u[k]>0)u[k]=Math.max(0,round(u[k]-STEP))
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
      const pace=a.speed*(a.slow>0?.7:1)*(a.rage>0?1.3:1)
      const step=Math.min(d-reach,pace*STEP)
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
