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
export function fresh(){
  return {version:2,name:'云端旅人',avatar:0,coins:420,cups:0,wins:0,games:0,draws:0,pity:0,
    levels:cards.map(c=>starter.includes(c.id)?1:0),deck:[...starter],daily:'',difficulty:0,history:[],updated:Date.now()}
}
export const today=()=>{
  const d=new Date()
  return [d.getFullYear(),d.getMonth()+1,d.getDate()].join('-')
}
const int=(n,max=1e9)=>Number.isSafeInteger(n)&&n>=0&&n<=max
export function clean(p){
  if(!p||p.version!==2||!Array.isArray(p.levels)||p.levels.length!==20||!p.levels.every(n=>int(n,10))||
    !Array.isArray(p.deck)||p.deck.length!==8||new Set(p.deck).size!==8||!p.deck.every(n=>int(n,19)&&p.levels[n])||
    !int(p.avatar,19)||!p.levels[p.avatar]||typeof p.name!=='string'||!p.name.trim()||p.name.length>24||
    !['coins','cups','wins','games','draws'].every(k=>int(p[k]))||!int(p.difficulty,2)||!int(p.pity,3)||!Array.isArray(p.history)||
    typeof p.daily!=='string'||p.daily.length>16||p.wins+p.draws>p.games)throw Error('无法识别存档，请选择云桥战纪 2 导出的文件')
  let q=fresh()
  for(const k of Object.keys(q))if(k!=='history'&&k!=='updated')q[k]=p[k]
  q.updated=int(p.updated,1e14)?p.updated:Date.now()
  q.history=p.history.slice(0,30).map(h=>{
    if(!h||typeof h.id!=='string'||h.id.length>100||typeof h.rival!=='string'||h.rival.length>64||
      !int(h.gold,5000)||!int(h.at,1e14)||!int(h.d,2)||!int(h.result,2)||!int(h.breaks,3)||
      ![2,4].includes(h.size)||!int(h.seconds,999))throw Error('战绩数据异常')
    return {id:h.id,rival:h.rival,result:h.result,gold:h.gold,at:h.at,d:h.d,breaks:h.breaks,size:h.size,seconds:h.seconds}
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
export const botNames=['星砂','流火','远岚','赤羽']
export function computer(seat,difficulty){
  const list=[
    [0,1,6,8,9,2,4,5],
    [10,8,7,12,14,3,1,6],
    [18,15,6,7,19,9,12,16]
  ][difficulty]
  let start=seat===1?0:(seat*2+1)%8
  const deck=[...list.slice(start),...list.slice(0,start)]
  return {name:botNames[seat],avatar:seat===1?[17,10,18][difficulty]:deck[0],deck,bot:true,levels:Array(20).fill([1,2,4][difficulty])}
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
  p.history.unshift(item);p.history.length=Math.min(30,p.history.length)
  return item
}
