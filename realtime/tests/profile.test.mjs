import test from 'node:test'
import assert from 'node:assert/strict'
import { cards } from '../src/cards.js'
import {
  KEY, starter, rank, titles, fresh, today, clean, load, save, lineup, prices, upgradeCost,
  buy, equip, improve, draw, chests, rewards, reward, computer
} from '../src/profile.js'
import { createMatch, deploy, forfeit } from '../src/engine.js'

function funded(coins=10000) {
  return {...fresh(), coins}
}

function rejectsWithoutChange(p,run,reason) {
  const before=structuredClone(p)
  assert.throws(run,reason)
  assert.deepEqual(p,before)
}

// Pick the middle of a percentile, then the specified card within that rarity.
function roll(percentile,within=0){
  const values=[(percentile+.5)/100,within]
  return ()=>values.shift()
}

function finished(winner=0,size=2){
  const m=createMatch(Array.from({length:size},(_,i)=>({...lineup(fresh()),name:'玩家'+i})))
  m.time=63.15
  m.done=true
  m.winner=winner
  return m
}

function storage(t){
  const before=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const items=new Map()
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>items.get(key)??null,
    setItem:(key,value)=>items.set(key,String(value))
  }})
  t.after(()=>{
    if(before)Object.defineProperty(globalThis,'localStorage',before)
    else delete globalThis.localStorage
  })
  return items
}

test('新档的八名英雄、出战顺序、等级与阵容副本互相独立',()=>{
  const p=fresh(),q=fresh()
  assert.equal(p.coins,420)
  assert.equal(p.levels.length,cards.length)
  assert.deepEqual(p.deck,starter)
  assert.equal(p.levels.filter(Boolean).length,8)
  assert.ok(p.deck.every(id=>p.levels[id]===1))
  assert.notEqual(p.deck,q.deck)
  assert.notEqual(p.levels,q.levels)
  assert.notEqual(p.history,q.history)
  const team=lineup(p)
  team.deck.reverse()
  team.levels[0]=10
  assert.deepEqual(p.deck,q.deck)
  assert.deepEqual(p.levels,q.levels)
  assert.equal(rank(p),0)
  p.cups=100;assert.equal(rank(p),1)
  p.cups=10000;assert.equal(rank(p),titles.length-1)
})

test('购买只扣对应稀有度售价，金币不足或重复购买时保持原进度',()=>{
  for(const c of cards){
    const p=fresh(),price=prices[c.rank]
    if(!p.levels[c.id]){
      p.coins=price-1
      rejectsWithoutChange(p,()=>buy(p,c.id),/金币不足/)
      p.coins++
      buy(p,c.id)
      assert.equal(p.levels[c.id],1)
      assert.equal(p.coins,0)
    }
    rejectsWithoutChange(p,()=>buy(p,c.id),/已经拥有/)
    assert.deepEqual(p.deck,starter)
  }
})

test('购买后可换入和调整起手顺序，未拥有和非法卡位操作不生效',()=>{
  const p=funded()
  rejectsWithoutChange(p,()=>equip(p,19,0),/无法装备/)
  rejectsWithoutChange(p,()=>equip(p,0,8),/无法装备/)
  buy(p,19)
  equip(p,19,7)
  equip(p,19,0)
  assert.equal(p.deck[0],19)
  assert.equal(p.deck[7],starter[0])
  assert.equal(new Set(p.deck).size,8)
  assert.equal(p.levels[starter[7]],1)
  assert.deepEqual(clean(p).deck,p.deck)
})

test('每次按当前等级收费，无法超出十级，升级属性会被下一场战斗读取',()=>{
  const p=funded()
  rejectsWithoutChange(p,()=>improve(p,19),/无法升级/)
  p.coins=upgradeCost(1)-1
  rejectsWithoutChange(p,()=>improve(p,0),/金币不足/)
  p.coins=10000
  for(let i=1;i<10;i++){
    const balance=p.coins
    improve(p,0)
    assert.equal(balance-p.coins,80+55*(i-1))
    assert.equal(p.levels[0],i+1)
  }
  rejectsWithoutChange(p,()=>improve(p,0),/无法升级/)
  const m=createMatch([lineup(p),computer(1,1)])
  assert.ok(deploy(m,0,0,-2.75,2))
  assert.equal(m.units[0].level,10)
  assert.equal(m.units[0].atk,Math.round(cards[0].atk*1.72))
  assert.equal(m.units[0].max,Math.round(cards[0].hp*1.72))
})

test('三个宝箱的百分位区间与展示概率相符，稀有度内每位英雄均可抽到',()=>{
  for(const [tier,c] of chests.entries()){
    const counts=[0,0,0,0]
    for(let n=0;n<100;n++){
      const p=funded(c.price)
      const result=draw(p,tier,false,roll(n))
      counts[cards[result.id].rank]++
      assert.equal(p.coins,0)
    }
    assert.deepEqual(counts,c.odds)
  }
  for(let r=0;r<4;r++){
    const pool=cards.filter(c=>c.rank===r)
    const percentile=[0,60,92,99][r]
    pool.forEach((c,i)=>{
      const result=draw(funded(),0,false,roll(percentile,(i+.5)/pool.length))
      assert.equal(result.id,c.id)
    })
  }
})

test('赤焰宝箱连续三次未出传说则第四次必出，中途抽到传说重新计数',()=>{
  const p=funded()
  for(let n=1;n<=3;n++){
    const a=draw(p,2,false,roll(0))
    assert.equal(cards[a.id].rank,2)
    assert.equal(p.pity,n)
  }
  draw(p,1,false,roll(99))
  draw(p,0,true,roll(0))
  assert.equal(p.pity,3)
  const b=draw(p,2,false,roll(0))
  assert.equal(cards[b.id].rank,3)
  assert.equal(p.pity,0)
  draw(p,2,false,roll(0))
  assert.equal(p.pity,1)
  draw(p,2,false,roll(75))
  assert.equal(p.pity,0)
})

test('只有青木宝箱可每日免费开启，付费抽取不消耗免费资格，跨日重置',()=>{
  const p=funded()
  rejectsWithoutChange(p,()=>draw(p,1,true),/宝箱类型/)
  rejectsWithoutChange(p,()=>draw(p,2,true),/宝箱类型/)
  draw(p,0,false,roll(0))
  assert.equal(p.daily,'')
  const balance=p.coins
  draw(p,0,true,roll(0))
  assert.equal(p.coins,balance)
  assert.equal(p.daily,today())
  rejectsWithoutChange(p,()=>draw(p,0,true),/已经领取/)
  p.daily='2000-1-1'
  draw(p,0,true,roll(0))
  assert.equal(p.daily,today())
  assert.equal(p.coins,balance)
})

test('新英雄直接解锁，重复英雄自动升级，已满级按对应商店半价返还金币',()=>{
  const p=funded()
  const opened=draw(p,2,false,roll(99))
  assert.equal(opened.prev,0)
  assert.equal(p.levels[opened.id],1)
  const again=draw(p,2,false,roll(99))
  assert.equal(again.id,opened.id)
  assert.equal(again.prev,1)
  assert.equal(p.levels[again.id],2)
  assert.equal(again.refund,0)
  for(const [r,n] of [0,60,92,99].entries()){
    p.levels.fill(10)
    const balance=p.coins
    const result=draw(p,0,false,roll(n))
    assert.equal(p.levels[result.id],10)
    assert.equal(result.refund,Math.round(prices[r]/2))
    assert.equal(p.coins,balance-chests[0].price+result.refund)
  }
})

test('余额不足时不抽取、不消耗保底，开箱类型错误不会修改状态',()=>{
  for(let i=0;i<3;i++){
    const p=funded(chests[i].price-1)
    p.pity=3
    rejectsWithoutChange(p,()=>draw(p,i,false,()=>assert.fail('不应消耗随机数')),/金币不足/)
  }
  const p=fresh()
  rejectsWithoutChange(p,()=>draw(p,-1),/宝箱类型/)
})

test('不同难度按胜利赏金加敌塔奖励，蓝红双方及 2v2 队友使用正确阵营',()=>{
  for(const d of [0,1,2])for(const size of [2,4])for(let seat=0;seat<size;seat++){
    const side=seat%2,p=fresh(),balance=p.coins,m=finished(side,size)
    m.towers[side*3].hp=0
    m.towers[(1-side)*3].hp=0
    m.towers[(1-side)*3+2].hp=0
    const item=reward(p,'match',m,seat,d)
    assert.equal(item.breaks,2)
    assert.equal(item.gold,rewards[d]+30)
    assert.equal(item.seconds,64)
    assert.equal(item.rival,m.players.filter((_,i)=>i%2!==side).map(pl=>pl.name).join('、'))
    assert.equal(p.coins,balance+item.gold)
    assert.equal(p.cups,[12,20,30][d])
    assert.deepEqual([p.games,p.wins,p.draws],[1,1,0])
    assert.equal(item.result,2)
    assert.deepEqual(clean(p).history,p.history)
  }
})

test('未结束不能领奖，主动退出和战败不发奖，平局固定给 30 枚',()=>{
  const p=fresh(),balance=p.coins,m=createMatch([lineup(p),computer(1,1)])
  rejectsWithoutChange(p,()=>reward(p,'notyet',m,0,1),/尚未结束/)
  const quit=reward(p,'quit',m,0,1,true)
  assert.equal(quit.gold,0)
  assert.ok(forfeit(m,0))
  assert.equal(reward(p,'loss',m,0,1).gold,0)
  assert.equal(reward(p,'tie',finished(-1),0,1).gold,30)
  assert.equal(p.coins,balance+30)
  assert.equal(p.cups,0)
  assert.deepEqual([p.games,p.wins,p.draws],[3,0,1])
  assert.deepEqual(p.history.map(h=>h.result),[1,0,0])
})

test('相同对局标识重复结算或存档重载后重试只记一次，战绩保留最近 30 条',t=>{
  storage(t)
  const p=fresh(),m=finished()
  const a=reward(p,'repeat',m,0,1)
  const before=structuredClone(p)
  assert.deepEqual(reward(p,'repeat',m,0,2),a)
  assert.deepEqual(p,before)
  save(p)
  const q=load()
  assert.deepEqual(reward(q,'repeat',m,0,2),a)
  assert.deepEqual(q,p)
  for(let i=0;i<32;i++)reward(q,'match-'+i,m,0,0)
  assert.equal(q.history.length,30)
  assert.equal(q.history[0].id,'match-31')
  assert.equal(q.history.at(-1).id,'match-2')
  assert.equal(q.games,33)
  assert.equal(q.wins,33)
})

test('存档导出、校验、重载保留金币、宝箱、头像、等级、顺序和战绩',t=>{
  const items=storage(t)
  const p=load()
  assert.equal(items.size,0)
  p.name='蓝桥玩家'
  p.difficulty=2
  for(let i=0;i<8;i++)reward(p,'victory-'+i,finished(),0,2)
  buy(p,18)
  improve(p,18)
  equip(p,18,0)
  p.avatar=18
  draw(p,0,true,roll(0))
  draw(p,2,false,roll(0))
  save(p)
  assert.equal(items.size,1)
  const exported=items.get(KEY)
  assert.deepEqual(clean(JSON.parse(exported)),p)
  const q=load()
  assert.deepEqual(q,p)
  assert.equal(q.avatar,18)
  assert.equal(q.levels[18],2)
  assert.equal(q.pity,1)
  assert.equal(q.daily,today())
  assert.equal(q.history.length,8)
  rejectsWithoutChange(q,()=>draw(q,0,true),/已经领取/)
  q.coins=0
  q.deck.reverse()
  assert.deepEqual(load(),p)
})

test('拒绝非法存档、重复卡牌、未拥有的头像和异常战绩，移除额外属性',t=>{
  const p=fresh()
  reward(p,'match',finished(),0,1)
  for(const patch of [
    {version:1},{levels:[]},{levels:Array(20).fill(11)},{deck:p.deck.slice(1)},
    {deck:Array(8).fill(0)},{deck:[19,...p.deck.slice(1)]},{avatar:19},
    {coins:-1},{cups:1.5},{pity:4},{difficulty:3},{wins:3},{daily:null},
    {name:' '},{history:null},{history:[null]}
  ])assert.throws(()=>clean({...p,...patch}),/存档|战绩/)
  for(const invalid of [{gold:-1},{d:3},{result:4},{breaks:5},{size:3},{rival:0}]){
    assert.throws(()=>clean({...p,history:[{...p.history[0],...invalid}]}),/战绩/)
  }
  const q=clean({...p,unexpected:true,history:[{...p.history[0],unexpected:true}]})
  assert.deepEqual(q,p)
  const items=storage(t)
  items.set(KEY,'{')
  assert.throws(()=>load(),SyntaxError)
  items.set(KEY,'{"coins":9}')
  assert.throws(()=>load(),/存档/)
})

test('2.1 读取 2.0 旧存档：20 名英雄补齐为全部卡牌，新卡未解锁，竞技场与任务取默认值',()=>{
  const old={...fresh(),levels:fresh().levels.slice(0,20)}
  delete old.arena;delete old.quests
  old.levels[18]=4
  const q=clean(JSON.parse(JSON.stringify(old)))
  assert.equal(q.levels.length,cards.length)
  assert.equal(q.levels[18],4)
  assert.ok(q.levels.slice(20).every(n=>n===0))
  assert.equal(q.arena,0)
  assert.deepEqual(q.quests.progress,[0,0,0])
  // A spell can never be an avatar.
  assert.throws(()=>clean({...q,levels:q.levels.map(()=>1),avatar:25}))
})

test('2.1 每日任务按日期固定三项，结算推进进度，完成时一次性发放金币',async ()=>{
  const {quests,questsFor,questPool}=await import('../src/profile.js')
  assert.deepEqual(questsFor('2026-12-16'),questsFor('2026-12-16'))
  assert.equal(new Set(questsFor('2026-12-17')).size,3)
  const p=funded(0)
  p.quests={day:today(),progress:[0,0,0],done:[false,false,false]}
  const list=quests(p)
  // Force a set with the "games" quest at a goal of 3.
  const games=list.findIndex(q=>q.key==='games')
  const m=finished(1)
  let earned=0
  for(let i=0;i<3;i++){
    const r=reward(p,'q'+i,m,0,0)
    earned+=r.quest
  }
  if(games>=0){
    assert.ok(p.quests.done[games])
    assert.equal(p.quests.progress[games],3)
  }
  const expected=quests(p).filter(q=>q.done).reduce((n,q)=>n+q.gold,0)
  assert.equal(earned,expected)
  assert.equal(p.coins,expected)
  assert.ok(questPool.length>=3)
  // Re-settling the same match never pays twice.
  assert.equal(reward(p,'q0',m,0,0).quest,earned&&reward(p,'q0',m,0,0).quest)
  assert.equal(p.coins,expected)
})

test('2.1 旧版在线服务兼容：老卡组可发送 20 级数组，含新卡时识别为不兼容',async ()=>{
  const {legacy}=await import('../src/profile.js')
  const p=fresh()
  assert.ok(legacy(p))
  p.levels[24]=1;p.deck[0]=24
  assert.equal(legacy(p),false)
})
