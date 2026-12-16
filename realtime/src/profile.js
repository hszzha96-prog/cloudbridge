import {cards} from './cards.js'
export const KEY='cloudbridge.rush.v2'
export const starter=[0,1,2,3,4,5,6,8]
export const titles=['青空新兵','云桥守卫','星辉骑士','浮岛领主','天空传奇']
export const rank=p=>Math.min(4,Math.floor(p.cups/100))
export const prices=[120,240,480,980]
export const upgradeCost=lv=>80+(lv-1)*55
export const chests=[
  {name:'青木宝箱',price:100,odds:[60,32,7,1],desc:'随机获得一名英雄'},
  {name:'星辉宝箱',price:280,odds:[0,60,33,7],desc:'必得稀有或更高'},
  {name:'赤焰宝箱',price:620,odds:[0,0,75,25],desc:'必得史诗或传说'}
]
export const rewards=[100,150,210]
// Arenas are cosmetic themes unlocked by trophies. Every client renders its own choice.
export const arenas=[
  {name:'翼泉双港',cups:0,desc:'晴空草地与双子瀑布'},
  {name:'霜晶雪港',cups:100,desc:'积雪浮岛，冰河缓缓流动'},
  {name:'熔岩火港',cups:200,desc:'玄武岩台地，熔岩奔涌'},
  {name:'星夜樱港',cups:300,desc:'星空下的樱花与萤火'}
]
export const arenaOpen=(p,i)=>p.cups>=arenas[i].cups
// Three daily quests are chosen from the date, so every device shows the same set.
export const questPool=[
  {key:'win',goal:2,gold:60,text:'赢得 2 场对战'},
  {key:'games',goal:3,gold:40,text:'完成 3 场对战'},
  {key:'tower',goal:4,gold:50,text:'击破 4 座敌塔'},
  {key:'play',goal:30,gold:40,text:'打出 30 张卡牌'},
  {key:'spell',goal:6,gold:45,text:'释放 6 次法术'},
  {key:'hard',goal:1,gold:80,text:'战胜一次挑战人机'}
]
export function questsFor(day){
  let h=0
  for(const ch of day)h=(Math.imul(h,31)+ch.charCodeAt(0))>>>0
  const order=questPool.map((_,i)=>i)
  for(let i=order.length-1;i>0;i--){
    h=(Math.imul(h,1664525)+1013904223)>>>0
    const j=h%(i+1);[order[i],order[j]]=[order[j],order[i]]
  }
  return order.slice(0,3).sort((a,b)=>a-b)
}
export function quests(p,day=today()){
  if(p.quests?.day!==day)p.quests={day,progress:[0,0,0],done:[false,false,false]}
  return questsFor(day).map((q,i)=>({...questPool[q],index:q,progress:p.quests.progress[i],done:p.quests.done[i]}))
}
function advance(p,gain){
  let bonus=0
  quests(p).forEach((q,i)=>{
    if(q.done)return
    p.quests.progress[i]=Math.min(q.goal,q.progress+(gain[q.key]||0))
    if(p.quests.progress[i]>=q.goal){p.quests.done[i]=true;bonus+=q.gold}
  })
  return bonus
}
export function fresh(){
  return {version:2,name:'云端旅人',avatar:0,coins:420,cups:0,wins:0,games:0,draws:0,pity:0,
    levels:cards.map(c=>starter.includes(c.id)?1:0),deck:[...starter],daily:'',difficulty:0,arena:0,
    quests:{day:'',progress:[0,0,0],done:[false,false,false]},history:[],updated:Date.now()}
}
export const today=()=>{
  const d=new Date()
  return [d.getFullYear(),d.getMonth()+1,d.getDate()].join('-')
}
const int=(n,max=1e9)=>Number.isSafeInteger(n)&&n>=0&&n<=max
export function clean(p){
  // 2.0.0 saves list 20 heroes. Newer cards start locked.
  if(p&&Array.isArray(p.levels)&&p.levels.length>=20&&p.levels.length<cards.length)p={...p,levels:[...p.levels,...Array(cards.length-p.levels.length).fill(0)]}
  const top=cards.length-1
  if(!p||p.version!==2||!Array.isArray(p.levels)||p.levels.length!==cards.length||!p.levels.every(n=>int(n,10))||
    !Array.isArray(p.deck)||p.deck.length!==8||new Set(p.deck).size!==8||!p.deck.every(n=>int(n,top)&&p.levels[n])||
    !int(p.avatar,top)||!p.levels[p.avatar]||cards[p.avatar].spell||typeof p.name!=='string'||!p.name.trim()||p.name.length>24||
    !['coins','cups','wins','games','draws'].every(k=>int(p[k]))||!int(p.difficulty,2)||!int(p.pity,3)||!Array.isArray(p.history)||
    typeof p.daily!=='string'||p.daily.length>16||p.wins+p.draws>p.games)throw Error('无法识别存档，请选择云桥战纪 2 导出的文件')
  let q=fresh()
  for(const k of Object.keys(q))if(!['history','updated','arena','quests'].includes(k))q[k]=p[k]
  if(int(p.arena,arenas.length-1))q.arena=p.arena
  const qs=p.quests
  if(qs&&typeof qs.day==='string'&&qs.day.length<=16&&Array.isArray(qs.progress)&&qs.progress.length===3&&
    qs.progress.every(n=>int(n,999))&&Array.isArray(qs.done)&&qs.done.length===3&&qs.done.every(b=>typeof b==='boolean'))
    q.quests={day:qs.day,progress:[...qs.progress],done:[...qs.done]}
  q.updated=int(p.updated,1e14)?p.updated:Date.now()
  q.history=p.history.slice(0,30).map(h=>{
    if(!h||typeof h.id!=='string'||h.id.length>100||typeof h.rival!=='string'||h.rival.length>64||
      !int(h.gold,5000)||!int(h.at,1e14)||!int(h.d,2)||!int(h.result,2)||!int(h.breaks,3)||
      ![2,4].includes(h.size)||!int(h.seconds,999)||h.quest!=null&&!int(h.quest,999))throw Error('战绩数据异常')
    return {id:h.id,rival:h.rival,result:h.result,gold:h.gold,at:h.at,d:h.d,breaks:h.breaks,size:h.size,seconds:h.seconds,quest:h.quest||0}
  })
  return q
}
export function load(){
  const data=localStorage.getItem(KEY)
  return data?clean(JSON.parse(data)):fresh()
}
export function save(p){
  p.updated=Date.now()
  localStorage.setItem(KEY,JSON.stringify(p))
}
export const lineup=p=>({name:p.name,avatar:p.avatar,deck:[...p.deck],levels:p.levels.map(n=>n||1),bot:false})
// The 2.0.0 room service accepts only the first 20 heroes. Older decks still play there.
export const legacy=p=>p.deck.every(i=>i<20)&&p.avatar<20
export const botNames=['星砂','流火','远岚','赤羽']
export function computer(seat,difficulty){
  const list=[
    [0,1,6,8,9,2,21,27],
    [10,8,7,12,20,3,25,22],
    [18,15,24,23,19,26,12,28]
  ][difficulty]
  let start=seat===1?0:(seat*2+1)%8
  const deck=[...list.slice(start),...list.slice(0,start)]
  return {name:botNames[seat],avatar:seat===1?[17,10,18][difficulty]:deck[0],deck,bot:true,levels:Array(cards.length).fill([1,2,4][difficulty])}
}
export function buy(p,id){
  const price=prices[cards[id].rank]
  if(p.levels[id])throw Error('已经拥有该英雄')
  if(p.coins<price)throw Error('金币不足，还差 '+(price-p.coins)+' 枚')
  p.coins-=price;p.levels[id]=1
}
export function improve(p,id){
  const level=p.levels[id],cost=upgradeCost(level)
  if(!level||level>=10)throw Error('当前无法升级')
  if(p.coins<cost)throw Error('金币不足，还差 '+(cost-p.coins)+' 枚')
  p.coins-=cost;p.levels[id]++
}
export function equip(p,id,position){
  if(!p.levels[id]||!int(position,7))throw Error('无法装备')
  const old=p.deck.indexOf(id)
  if(old>=0)p.deck[old]=p.deck[position]
  p.deck[position]=id
}
export function draw(p,tier,free=false,rng=Math.random){
  const c=chests[tier]
  if(!c||free&&tier!==0)throw Error('宝箱类型错误')
  if(free&&p.daily===today())throw Error('今天已经领取')
  if(!free&&p.coins<c.price)throw Error('金币不足，还差 '+(c.price-p.coins)+' 枚')
  let chance=Math.floor(rng()*100),r=c.odds.findIndex(n=>(chance-=n)<0)
  if(tier===2&&p.pity>=3)r=3
  const pool=cards.filter(c=>c.rank===r)
  const id=pool[Math.floor(rng()*pool.length)].id
  const prev=p.levels[id],refund=prev>=10?Math.round(prices[r]*.5):0
  if(free)p.daily=today()
  else p.coins-=c.price
  if(tier===2)p.pity=r===3?0:p.pity+1
  if(prev<10)p.levels[id]++
  p.coins+=refund
  return {id,prev,refund,tier}
}
export function reward(p,id,m,seat,d,quit=false){
  const previous=p.history.find(h=>h.id===id)
  if(previous)return previous
  if(!m.done&&!quit)throw Error('对局尚未结束')
  const side=seat%2,win=!quit&&m.winner===side,tie=!quit&&m.winner===-1
  const destroyed=m.towers.filter(t=>t.side!==side&&t.hp<=0).length
  const gold=win?rewards[d]+destroyed*15:tie?30:0
  const item={id,at:Date.now(),rival:m.players.filter((_,i)=>i%2!==side).map(a=>a.name).join('、').slice(0,64),
    result:win?2:tie?1:0,seconds:Math.ceil(m.time),gold,d,size:m.players.length,breaks:destroyed}
  p.coins+=gold;p.games++;p.wins+=Number(win);p.draws+=Number(tie)
  if(win)p.cups+=[12,20,30][d]
  const me=m.players[seat]||{}
  if(!quit){
    item.quest=advance(p,{win:Number(win),games:1,tower:destroyed,play:me.played||0,spell:me.cast||0,hard:Number(win&&d===2)})
    p.coins+=item.quest
  }else item.quest=0
  p.history.unshift(item);p.history.length=Math.min(30,p.history.length)
  return item
}
