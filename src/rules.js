// Card and encounter data. All distances are in units of the board, time is in seconds.
export const rarity = ['普通','稀有','史诗','传说']
export const names = ['上路','中路','下路']
export const cards = [
  // name, job, rarity, cost, health, damage, reach, interval, speed, trait
  ['橘骑士','守卫',0,2,190,22,1.19,1,1.82,'格挡','受到的伤害降低 15%'],
  ['风弦兔','射手',0,2,94,21,3.55,.79,1.95,'疾射','每第 3 击追加 60% 伤害'],
  ['铁掌熊猫','斗士',1,3,188,31,1.17,.98,1.91,'震掌','每第 3 击眩晕敌人 0.8 秒'],
  ['星咒猫','法师',2,3,109,36,3.18,1.24,1.79,'星落','每击溅射同路另一名敌人，造成 55% 伤害'],
  ['芽角鹿','辅助',1,2,119,17,2.92,1.09,1.82,'新芽','攻击时为同路受伤最重的己方英雄回复 14 点生命'],
  ['棕岩熊','守卫',0,3,264,23,1.22,1.18,1.56,'磐石','开场获得 40 点额外生命'],
  ['飞叶蛙','刺客',0,1,83,15,1.05,.75,2.81,'突袭','首次攻击造成双倍伤害'],
  ['烁焰狐','法师',1,3,119,32,3.1,1.07,1.76,'引燃','对生命低于一半的目标造成 50% 额外伤害'],
  ['冰球企鹅','法师',0,2,113,22,3.2,1.05,1.8,'霜冻','击中英雄后使其本轮攻击推迟 0.18 秒'],
  ['蜜糖蜂','辅助',0,1,68,13,2.6,.86,2.28,'蜜露','开场使同路另一名友军生命提高 25%'],
  ['霜牙狼','斗士',1,2,141,24,1.14,.92,2.16,'汲取','攻击英雄时回复伤害的 25%'],
  ['花铃羊','辅助',1,2,112,18,2.89,1.04,1.8,'花环','每第 2 击为己方各路受伤最重的英雄各回复 15 点生命'],
  ['破浪鲨','守卫',1,3,218,24,1.21,1.03,1.75,'破城','攻击塔时伤害增加 80%'],
  ['暮影鸦','法师',2,3,107,28,3.49,1.04,1.9,'夜幕','第 1 击与之后每第 3 击额外造成敌方英雄最大生命 15% 的伤害'],
  ['金鬃王','斗士',2,4,224,34,1.22,.96,1.92,'号令','同路己方英雄攻击力提高 18%'],
  ['铜羽鸮','射手',2,3,112,33,3.92,1.16,1.72,'瞄准','首次攻击额外造成 35 点伤害'],
  ['星辉天马','辅助',2,3,141,24,2.9,.98,2.04,'星佑','攻击时为同路所有己方英雄各回复 12 点生命'],
  ['炽焰幼龙','法师',3,4,161,41,3.32,1.15,1.88,'龙息','每击波及同路另一名敌人，造成 80% 伤害'],
  ['碧霄龙','斗士',3,4,237,35,1.42,.92,2.12,'逆鳞','生命低于一半时攻击力提高 50%'],
  ['曦羽凤凰','射手',3,4,132,35,3.43,.99,2.15,'涅槃','每场战斗首次倒下时立即回复 55% 生命']
].map(([name,role,rank,cost,hp,atk,range,cd,speed,skill,desc],id)=>({id,name,role,rank,cost,hp,atk,range,cd,speed,skill,desc}))
export const buffs=[
  ['丰盈','每回合多获得 1 点能量','bolt'],
  ['晨曦','全体英雄生命提高 16%','heart'],
  ['破阵','全体英雄攻击提高 12%','burst'],
  ['长风','远程英雄的攻击间隔缩短 18%','wing'],
  ['城垒','存活的己方塔立即恢复 25 点耐久','castle'],
  ['锋线','近战英雄的攻击与生命各提高 15%','shield'],
  ['摧城','对塔造成的伤害提高 35%','flag'],
  ['双星','同路有两名英雄时，双方攻击提高 18%','star'],
  ['流光','所有英雄移动速度提高 25%，首次攻击伤害提高 45%','swift'],
  ['回响','每回合额外获得一次免费换牌','refresh'],
  ['坚守','己方塔的攻击提高 40%','tower'],
  ['独行','单独一路的英雄生命与攻击各提高 24%','gem']
]
export const LIMIT=7, DURATION=16, DT=1/30
export const xOf=(side,i)=>(side?1:-1)*[3.4,5.85][i%2]
export const zOf=l=>(l-1)*3.4
export const towerX=s=>s?8.6:-8.6
export const lanes=g=>[0,1,2].filter(l=>g.towers.every(t=>t[l]>0))
export const has=(g,s,i)=>g.buffs[s].includes(i)
export const budget=(g,s)=>Math.min(10,5+g.round)+Number(has(g,s,0))
export const level=(g,s,id)=>Math.min(3,1+Math.floor(g.xp[s][id]/2))
export function random(g){
  let t=g.seed=(g.seed+0x6D2B79F5)>>>0
  t=Math.imul(t^t>>>15,t|1)
  t^=t+Math.imul(t^t>>>7,t|61)
  return ((t^t>>>14)>>>0)/4294967296
}
function choose(g,xs,weights) {
  let w=random(g)*weights.reduce((a,b)=>a+b,0)
  return xs.find((_,i)=>(w-=weights[i])<0)??xs.at(-1)
}
function draw(g,exclude,maxCost=4){
  let list=cards.filter(c=>!exclude.includes(c.id)&&c.cost<=maxCost)
  if(!list.length&&maxCost<4)return draw(g,exclude,4)
  const odds=[1,.87,.35+.065*g.round,.08+.057*g.round]
  return choose(g,list.map(c=>c.id),list.map(c=>odds[c.rank]))
}
export function newGame(mode='solo',difficulty=1,seed=Math.random()*4294967296>>>0,brain={}){
  let g={v:1,mode,difficulty,seed,round:1,towers:[[100,100,100],[100,100,100]],buffs:[[],[]],xp:[Array(20).fill(0),Array(20).fill(0)],history:[],phase:'plan',turn:0}
  prepare(g,brain)
  return g
}
function prepare(g,brain){
  const active=lanes(g),middle=active.includes(1)?1:active[0]
  const team=()=>({hand:[],slots:Array(6).fill(null),swaps:0})
  g.teams=[team(),team()]
  g.turn=0
  g.phase=g.round===1?'plan':'boon'
  g.offers=[]
  while(g.offers.length<3){
    const pool=buffs.map((_,i)=>i).filter(i=>!g.offers.includes(i)&&!g.buffs[0].includes(i)&&!g.buffs[1].includes(i))
    if(!pool.length) break
    g.offers.push(pool[Math.floor(random(g)*pool.length)])
  }
  const a=g.teams[0]
  a.slots[middle*2]={id:0,idx:-1}
  if(g.round===1) a.hand=[1,2,3,4,7]
  else while(a.hand.length<5) a.hand.push(draw(g,[0,...a.hand],a.hand.length===0?2:4))
  if(g.mode==='duel'){
    g.teams[1]=JSON.parse(JSON.stringify(a))
    // Draw from a shared pool with per-side repeat protection, even late in a duel.
    for(let s=0;s<2;s++){
      const extra=buffs.map((_,i)=>i).filter(i=>!g.buffs[s].includes(i)&&!g.offers.includes(i))
      g.teams[s].offers=[...g.offers,...extra].slice(0,3)
    }
    g.phase='pass'
  } else aiPlan(g,brain)
}
export function blessing(g,id){
  const s=g.turn
  if(g.phase!=='boon'||!(g.teams[s].offers||g.offers).includes(id))return false
  g.buffs[s].push(id)
  if(id===4)g.towers[s]=g.towers[s].map(v=>v>0?Math.min(v+25,100):0)
  g.phase='plan'
  return true
}
export const used=(t,idx)=>t.slots.some(u=>u?.idx===idx)
export const energy=(g,s=g.turn)=>budget(g,s)-g.teams[s].slots.reduce((n,v)=>n+(v&&v.idx>=0?cards[v.id].cost:0),0)
export const swapsLeft=(g,s=g.turn)=>1+Number(has(g,s,9))-g.teams[s].swaps
export function reroll(g){
  if(g.phase!=='plan'||swapsLeft(g)<=0)return false
  const t=g.teams[g.turn],spare=t.hand.map((_,i)=>i).filter(i=>!used(t,i))
  if(!spare.length)return false
  const skip=[0,...t.hand]
  for(const i of spare){
    const id=draw(g,skip,i===spare[0]?Math.max(1,Math.min(energy(g),2)):4)
    skip.push(id);t.hand[i]=id
  }
  t.swaps++
  return true
}
export function place(g,idx,spot){
  const s=g.turn,t=g.teams[s],id=t.hand[idx]
  if(g.phase!=='plan'||id==null||used(t,idx)||t.slots[spot]!==null||!lanes(g).includes(spot>>1)||energy(g)<cards[id].cost)return false
  t.slots[spot]={id,idx}
  return true
}
export function move(g,from,to){
  let t=g.teams[g.turn]
  if(g.phase!=='plan'||!t.slots[from]||!Number.isInteger(to)||to<0||to>5||!lanes(g).includes(to>>1))return false
  ;[t.slots[from],t.slots[to]]=[t.slots[to],t.slots[from]]
  return true
}
export function recall(g,i){
  let t=g.teams[g.turn]
  if(g.phase!=='plan'||!t.slots[i]||t.slots[i].idx<0)return false
  t.slots[i]=null
  return true
}
export function auto(g){
  if(g.phase!=='plan')return
  const t=g.teams[g.turn],enemy=g.teams[1].slots
  for(let n=0;n<5;n++){
    let best=-1,choice=null
    t.hand.forEach((id,idx)=>{
      const c=cards[id]
      if(used(t,idx)||c.cost>energy(g))return
      for(const l of lanes(g)) for(const k of [0,1]){
        let i=2*l+k
        if(t.slots[i])continue
        const present=!!t.slots[i^1],opp=g.mode==='solo'&&enemy.slice(l*2,l*2+2).filter(Boolean).length
        let score=c.cost*3+c.rank+level(g,g.turn,id)+(k===Number(c.range>2)?4:0)+(!present?7:0)+Number(opp||0)*3
        if(c.role==='辅助') score+=present?3:-6
        if(score>best){best=score;choice=[idx,i]}
      }
    })
    if(!choice)break
    place(g,...choice)
  }
}
function aiPlan(g,brain){
  const t=g.teams[1],r=g.round,active=lanes(g),diff=g.difficulty
  if(r===1&&diff!==2){
    t.slots=[{id:6,idx:0},null,{id:10,idx:1},null,null,{id:8,idx:2}]
    t.hand=[6,10,8]
    if(diff===0)t.slots[5]=null
    return
  }
  let mana=budget(g,1)+[-1,2,3][diff], picks=[]
  const order=active.map(l=>({l,w:random(g)+.45*(brain.lanes?.[l]??0)})).sort((a,b)=>b.w-a.w).map(o=>o.l)
  for(let l of [...order,...order]){
    if(mana<1)break
    const pool=cards.filter(c=>!picks.includes(c.id)&&c.cost<=mana&&c.rank<=(r===1?2:3))
    if(!pool.length)break
    let mate=t.slots[l*2]||t.slots[l*2+1]
    // Online estimates reweight the draw, while retaining exploration and legal costs.
    const weights=pool.map(c=>{
      const win=brain.heroes?.[c.id]||0
      return (1+c.rank*.18)*(c.cost===1?.45:1)*(c.role==='辅助'&&!mate?.18:1)*(mate&&((c.range>2)===(cards[mate.id].range>2))?.28:1)*Math.exp(win*1.35)
    })
    const c=choose(g,pool,weights),i=l*2+(c.range>2?1:0)
    t.slots[t.slots[i]?i^1:i]={id:c.id,idx:picks.length}
    picks.push(c.id);mana-=c.cost
  }
  t.hand=picks
}
export function learn(g,b,prev={}){
  if(g.mode!=='solo')return prev
  const heroes=[...(prev.heroes||Array(20).fill(0))],freq=[...(prev.lanes||[0,0,0])]
  for(let l of b.active){
    const n=b.heroes.filter(u=>u.side===0&&u.lane===l).length
    freq[l]=freq[l]*.78+n*.22
    const result=Math.tanh((b.loss[0][l]-b.loss[1][l])/35)
    for(let u of b.heroes.filter(u=>u.side===1&&u.lane===l)) heroes[u.id]=heroes[u.id]*.8+result*.2
  }
  return {heroes,lanes:freq,rounds:(prev.rounds||0)+1}
}
export function commit(g){
  if(g.phase!=='plan')return
  if(g.mode==='duel'&&g.turn===0){g.turn=1;g.phase='pass';return}
  g.phase='battle'
}
export function accept(g){
  if(g.phase==='pass')g.phase=g.round===1?'plan':'boon'
}
export function stats(g,s,id,paired=false){
  let c=cards[id],hr=c.range>2,skill=i=>has(g,s,i)
  const scale=(1+(level(g,s,id)-1)*.16)*(s===1&&g.mode==='solo'?1+(.034+g.difficulty*.015)*(g.round-1):1)
  const base=scale*(1+(skill(5)&&!hr?.15:0)+(skill(11)&&!paired?.24:0))
  return {
    hp:Math.round(c.hp*base*(skill(1)?1.16:1))+(id===5?40:0),
    atk:Math.round(c.atk*base*(skill(2)?1.12:1)*(skill(7)&&paired?1.18:1)),
    cd:c.cd*(hr&&skill(3)?.82:1),speed:c.speed*(skill(8)?1.25:1)
  }
}
export function battle(g){
  let units=[],towers=[],active=lanes(g)
  for(let side=0;side<2;side++){
    g.teams[side].slots.forEach((u,i)=>{
      if(!u)return
      const mate=g.teams[side].slots[i^1],id=u.id
      let st=stats(g,side,id,!!mate)
      if(mate?.id===9)st.hp=Math.round(st.hp*1.25)
      if(mate?.id===14||id===14)st.atk=Math.round(st.atk*1.18)
      units.push({...st,id,i,side,lane:i>>1,x:xOf(side,i),z:zOf(i>>1),dir:side?-1:1,max:st.hp,range:cards[id].range,wait:0,walk:false,hit:0,revived:false})
    })
    for(let l of active)towers.push({tower:true,lane:l,side,x:towerX(side),z:zOf(l),hp:g.towers[side][l],max:100,range:4.2,cd:1.08,atk:has(g,side,10)?32:23,wait:.4})
  }
  return {heroes:units,towers,active,time:0,done:false,loss:[[0,0,0],[0,0,0]]}
}
function attack(g,a,target,batch){
  const id=a.id
  a.wait=a.cd;a.hit=(a.hit||0)+1
  let amount=a.atk
  if(a.hit===1)amount*=(has(g,a.side,8)&&!a.tower?1.45:1)*(id===6?2:1)
  if(id===1&&a.hit%3===0)amount*=1.6
  if(id===7&&target.hp<target.max*.5||id===18&&a.hp<a.max*.5)amount*=1.5
  if(id===15&&a.hit===1)amount+=35
  if(id===13&&!target.tower&&a.hit%3===1)amount+=target.max*.15
  if(target.tower)amount*=.43*(id===12?1.8:1)*(has(g,a.side,6)?1.35:1)
  batch.push({a,target,amount})
}
export function step(g,b,emit=()=>{}){
  if(b.done)return
  b.time+=DT
  const hits=[],support=[],alive=b.heroes.filter(h=>h.hp>0)
  for(let l of b.active){
    const ts=b.towers.filter(u=>u.lane===l)
    if(ts.some(t=>t.hp<=0))continue
    const teams=[0,1].map(s=>alive.filter(u=>u.lane===l&&u.side===s).sort((a,b)=>(b.x-a.x)*a.dir))
    // Acquire targets on a time slice shared by both sides, then resolve all hits.
    const dest=new Map()
    for(let s=0;s<2;s++){
      const foe=teams[1-s][0],target=foe||ts[1-s]
      for(let [i,a] of teams[s].entries()){
        a.wait-=DT
        if(a.stun>0){a.stun-=DT;continue}
        // Two close fighters converge on separate shoulders of their lane.
        const duo=teams[s].length===2&&teams[s].every(h=>h.range<2)
        const wanted=zOf(l)+(duo?(i?.64:-.64):0)
        a.z+=Math.max(-DT*1.6,Math.min(DT*1.6,wanted-a.z))
        const d=(target.x-a.x)*a.dir-(target.tower?.78:0)
        if(d>a.range+.01+(duo&&i?.72:0)){
          const gap=i?(teams[s][0].x-a.x)*a.dir-(duo?.46:1.36):99
          dest.set(a,Math.max(0,Math.min(gap,d-a.range,a.speed*DT)))
        }else if(a.wait<=0)attack(g,a,target,hits)
      }
      const t=ts[s]
      t.wait-=DT
      if(foe&&Math.abs(foe.x-t.x)<t.range&&t.wait<=0)attack(g,t,foe,hits)
    }
    for(const u of teams.flat()){const d=dest.get(u)||0;u.walk=d>0;u.x+=u.dir*d}
  }
  const heal=(a,t,value)=>{
    if(!t||t.hp<=0||t.hp>=t.max)return
    const n=Math.min(t.max-t.hp,Math.round(value));t.hp+=n;emit('heal',a,t,n)
  }
  for(const {a,target:t,amount} of hits){
    const id=a.id
    const damage=(to,hp,secondary=false)=>{
      if(!to||to.hp<=0)return
      const n=Math.min(to.hp,Math.round(hp*(to.id===0?.85:1)))
      to.hp-=n
      if(to.tower)b.loss[to.side][to.lane]+=n
      else if(id===8||id===2&&a.hit%3===0){
        to.wait=Math.max(0,to.wait)+(id===8?.18:.8)
        if(id===2)to.stun=.8
      }
      if(!secondary&&id===10&&!to.tower)support.push(()=>heal(a,a,n*.25))
      emit(secondary?'splash':'hit',a,to,n)
      if(to.hp===0){
        if(to.id===19&&!to.revived){to.revived=true;to.hp=Math.round(to.max*.55);emit('heal',to,to,to.hp)}
        else emit('down',a,to,0)
      }
    }
    damage(t,amount)
    if(!t.tower){
      if(id===3||id===17)damage(alive.find(u=>u!==t&&u.side===t.side&&u.lane===a.lane),amount*(id===3?.55:.8),true)
    }
  }
  for(const f of support)f()
  for(const {a} of hits){
    if(a.hp<=0||![4,11,16].includes(a.id))continue
    const id=a.id
    const own=l=>alive.filter(u=>u.side===a.side&&u.lane===l&&u.hp>0).sort((a,b)=>(b.max-b.hp)-(a.max-a.hp))
    if(id===4)heal(a,own(a.lane)[0],14)
    if(id===16)own(a.lane).forEach(t=>heal(a,t,12))
    if(id===11&&a.hit%2===0)for(let l of b.active)heal(a,own(l)[0],15)
  }
  b.done=b.time>=DURATION-1e-6||!b.active.some(l=>b.towers.every(t=>t.lane!==l||t.hp>0)&&b.heroes.some(u=>u.lane===l&&u.hp>0))
}
export const total=a=>a.reduce((n,x)=>n+x,0)
export const down=a=>a.filter(v=>v<=0).length
export function finish(g,b,brain={}){
  if(g.phase!=='battle'||!b.done)return
  for(const t of b.towers)g.towers[t.side][t.lane]=t.hp
  for(const u of b.heroes)g.xp[u.side][u.id]++
  g.history.push(b.loss)
  const [a,c]=g.towers
  if(down(a)>=2||down(c)>=2||g.round>=LIMIT){
    g.phase='over'
    const value=t=>total(t)-down(t)*1000
    g.winner=value(a)===value(c)?-1:value(a)>value(c)?0:1
  }else{g.round++;prepare(g,brain)}
}
