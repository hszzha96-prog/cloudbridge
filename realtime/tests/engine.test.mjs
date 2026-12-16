import test from 'node:test'
import assert from 'node:assert/strict'
import {cards} from '../src/cards.js'
import {HZ,createMatch,deploy,tick,forfeit} from '../src/engine.js'

const starter=[0,1,2,3,4,5,6,8]
const player=(first=[],bot=false)=>({
  name:'旅人',avatar:first[0]??0,bot,deck:[...new Set([...first,...starter])].slice(0,8),levels:cards.map(()=>1)
})
const game=(blue=[],red=[])=>createMatch([player(blue),player(red)])
function run(m,ticks) {
  for(let i=0;i<ticks&&!m.done;i++)tick(m)
}
const eventHits=(m,a,t)=>m.events.filter(e=>e.type==='hit'&&e.source===a.uid&&e.uid===t.uid)
const sum=a=>a.reduce((n,u)=>n+u.hp,0)

test('2/4席位初始化，独立四张手牌，阵营、塔与玩家资料完整',()=>{
  for(const n of [2,4]){
    const ps=Array.from({length:n},()=>player())
    const m=createMatch(ps)
    assert.equal(m.towers.length,6)
    assert.equal(new Set(m.towers.map(t=>t.uid)).size,6)
    m.players.forEach((p,seat)=>{
      assert.equal(p.side,seat%2)
      assert.deepEqual(p.hand,starter.slice(0,4))
      assert.equal(p.energy,6)
      assert.equal(p.next,starter[4])
      assert.notEqual(p.deck,ps[seat].deck)
      assert.notEqual(p.levels,ps[seat].levels)
    })
    for(const t of m.towers){
      assert.equal(t.x,[-2.75,2.75,0][t.lane])
      assert.equal(t.z,(t.side?-1:1)*(t.lane===2?7:4.65))
      assert.equal(t.hp,t.max)
    }
  }
  assert.throws(()=>createMatch([player()]),RangeError)
})

test('对非法坐标、席位、卡槽、能量不足的操作无副作用',()=>{
  const m=game(),before=structuredClone(m)
  for(const input of [[-1,0,1,2],[2,0,1,2],[0,4,1,2],[0,-1,1,2],[0,.3,1,2],[0,0,null,2],[0,0,NaN,1.5],[0,0,2,Infinity],[0,0,4.86,2],[0,0,2,7.66],[0,0,0,1.19],[1,0,2,1.21],[0,0,2,-2]]){
    assert.equal(deploy(m,...input),false)
  }
  assert.deepEqual(m,before)
  m.players[0].energy=0
  assert.equal(deploy(m,0,0,2,2),false)
  assert.equal(m.events.length,0)
  assert.deepEqual(m.players[0].hand,before.players[0].hand)
})

test('持续部署扣费、自动补位、整套牌循环、同一英雄可重复出场',()=>{
  const m=game(),p=m.players[0]
  for(let i=0;i<6;i++){
    const id=p.hand[0],next=p.next
    p.energy=10
    assert.ok(deploy(m,0,0,2.75,3))
    assert.equal(p.hand[0],next)
    assert.equal(p.energy,10-cards[id].cost)
    assert.equal(m.units.at(-1).id,id)
    assert.equal(new Set([...p.hand,...p.queue]).size,8)
  }
  assert.equal(m.units[0].id,m.units[5].id)
  assert.equal(new Set(m.units.map(u=>u.uid)).size,6)
  assert.equal(m.events.filter(e=>e.type==='spawn').length,6)
  assert.equal(m.time,0)
})

test('20 Hz 固定时步，正常 1.35 秒回一点、末 30 秒双倍、回能封顶',()=>{
  const m=game(),p=m.players[0]
  assert.equal(HZ,20)
  run(m,27);assert.equal(p.energy,7)
  run(m,60*HZ-27);assert.equal(m.time,60);assert.equal(p.energy,10)
  p.energy=0;run(m,27);assert.equal(p.energy,2)
  run(m,573);assert.equal(m.time,90);assert.equal(m.done,false);assert.ok(m.overtime)
  p.energy=0;run(m,9);assert.equal(p.energy,1)
  run(m,60*HZ);assert.equal(m.time,150);assert.equal(m.winner,-1)
})

test('所有兵种可穿越各自桥面，绕开塔体并攻击正确的外塔',()=>{
  for(const c of cards.filter(c=>!c.spell))for(const side of [0,1])for(const lane of [0,1]){
    const m=game([c.id],[c.id])
    const x=lane?2.75:-2.75,z=side?-7.65:7.65
    assert.ok(deploy(m,side,0,x,z))
    const u=m.units[0],goal=m.towers[(1-side)*3+lane]
    for(let i=0;i<10*HZ&&!u.hit;i++){
      tick(m)
      if(Math.abs(u.z)<1.1)assert.ok(Math.abs(u.x-x)<=1.175)
      for(const t of m.towers)if(t.hp>0)assert.ok(Math.hypot(u.x-t.x,u.z-t.z)>.99)
    }
    assert.ok(eventHits(m,u,goal).length>0,c.name)
    assert.equal(m.towers[(1-side)*3+2].hit,0)
  }
})

test('落点压塔时寻找己方最近的空地，战士不会跨越河面',()=>{
  for(const side of [0,1])for(const x of [-4.85,-2.75,-.1,0,2.75,4.85])for(const z of [1.2,4.65,7,7.65]){
    const m=game()
    assert.ok(deploy(m,side,0,x,z*(side?-1:1)))
    const u=m.units[0]
    assert.ok(Math.abs(u.z)>=1.2&&Math.abs(u.z)<=7.65)
    assert.ok(u.z*(side?-1:1)>0)
    assert.ok(Math.abs(u.x)<=4.85)
    let crossed=false
    for(let i=0;i<HZ*10&&!u.hit;i++){
      tick(m)
      if(Math.abs(u.z)<1.1){
        assert.ok(Math.abs(u.x-(x<0?-2.75:2.75))<=1.175)
        crossed=true
      }
    }
    assert.ok(crossed&&u.hit>0)
  }
})

test('英雄等级强化，出场生命、蜜露和号令不无限叠加',()=>{
  const base=player([9,5,14]);base.levels[5]=10
  const m=createMatch([base,player()])
  assert.ok(deploy(m,0,0,2,2));assert.ok(deploy(m,0,1,2.8,2.4))
  const bear=m.units[1],hp=Math.round(cards[5].hp*1.72)+40
  assert.equal(bear.atk,Math.round(cards[5].atk*1.72))
  assert.equal(bear.max,hp+Math.round(hp*.25))
  assert.ok(m.units[0].gifted)
  assert.ok(bear.honey)
  m.players[0].energy=10
  assert.ok(deploy(m,0,2,3,3))
  bear.z=-3.35;bear.wait=0
  tick(m)
  assert.equal(eventHits(m,bear,m.towers[4])[0].n,Math.round(bear.atk*1.18*.85))
})

function clash(attacker,target=5,hits=0) {
  const m=game([attacker],[target])
  assert.ok(deploy(m,0,0,2.75,1.2))
  assert.ok(deploy(m,1,0,2.75,-1.2))
  const [a,t]=m.units
  a.z=.5;t.z=-.5
  a.wait=0;t.wait=5;a.hit=hits
  return {m,a,t}
}
function one(id,modifier=()=>{},hits=0,target=5){
  const {m,a,t}=clash(id,target,hits)
  modifier(m,a,t)
  tick(m)
  return {n:eventHits(m,a,t)[0].n,m,a,t}
}

test('首击、周期伤害、低血反击、斩杀、减伤、控制持续时间与吸血',()=>{
  assert.equal(one(6).n,cards[6].atk*2)
  assert.equal(one(15).n,cards[15].atk+35)
  assert.equal(one(1,undefined,2).n,Math.round(cards[1].atk*1.6))
  assert.equal(one(2,undefined,2).t.stun,.8)
  assert.equal(one(7,(_m,_a,t)=>t.hp=100).n,Math.round(cards[7].atk*1.5))
  assert.equal(one(8).t.wait,5-.05+.18)
  assert.equal(one(18,(_m,a)=>a.hp=50).n,Math.round(cards[18].atk*1.5))
  assert.equal(one(18,undefined,0,0).n,Math.round(cards[18].atk*.85))
  const raven=one(13)
  assert.equal(raven.n,Math.round(cards[13].atk+raven.t.max*.15))
  const wolf=one(10,(_m,a)=>a.hp=55)
  assert.equal(wolf.a.hp,55+Math.round(wolf.n*.25))
})

test('范围法术只波及附近同路目标，凤凰每次召唤只复生一次',()=>{
  for(const id of [3,17]){
    const {m,a,t}=clash(id)
    m.players[1].energy=10
    assert.ok(deploy(m,1,1,2,-1.6));assert.ok(deploy(m,1,2,-2,-1.6))
    const [,,near,far]=m.units
    tick(m)
    assert.ok(t.hp<t.max)
    assert.equal(eventHits(m,a,near)[0].n,Math.round(a.atk*(id===3 ? .55 : .8)*.85))
    assert.equal(far.hp,far.max)
  }
  const {m,a,t}=one(1,(_m,_a,u)=>u.hp=1,0,19)
  assert.equal(t.hp,Math.round(t.max*.55))
  assert.ok(t.revived)
  t.hp=1;a.wait=0;tick(m)
  assert.ok(!m.units.includes(t))
  assert.equal(m.events.filter(e=>e.uid===t.uid&&e.type==='down').length,1)
})

test('治愈的目标和范围符合鹿、羊、天马的英雄技能',()=>{
  for(const id of [4,11,16]){
    const {m,a}=clash(id,5,1)
    m.players[0].energy=10
    assert.ok(deploy(m,0,1,3,2));assert.ok(deploy(m,0,2,-3,2))
    const [,,near,far]=m.units
    a.hp-=21;near.hp-=40;far.hp-=46
    tick(m)
    assert.equal(a.max-a.hp,id===16?7:21)
    assert.equal(near.max-near.hp,id===11?25:26)
    assert.equal(far.max-far.hp,id===11?31:46)
  }
})

test('破浪鲨击破一路后继续推进主塔，主塔激活，结束后不可重复结算',()=>{
  const m=game([12])
  m.towers[4].hp=m.towers[5].hp=1
  assert.ok(deploy(m,0,0,2.75,1.2))
  run(m,HZ*12)
  assert.ok(m.done)
  assert.equal(m.winner,0)
  assert.equal(m.towers[4].hp,0);assert.equal(m.towers[5].hp,0)
  assert.ok(m.towers[5].hit>0)
  const copy=structuredClone(m)
  assert.equal(forfeit(m,0),false)
  assert.equal(deploy(m,0,0,2,2),false)
  tick(m)
  assert.deepEqual(m,copy)
  const n=game([12])
  assert.ok(deploy(n,0,0,-2.75,1.2))
  const shark=n.units[0]
  run(n,HZ*4)
  assert.equal(eventHits(n,shark,n.towers[3])[0].n,Math.round(shark.atk*.85*1.8))
})

test('超时先比存塔数、再比耐久，同帧双主塔倒下则平局，认输按阵营处理',()=>{
  for(const [hps,winner,overtime] of [
    [[0,420,680,1,1,1],1,false],[[400,400,680,380,410,680],0,true],
    [[420,420,670,415,415,680],-1,true],[[0,410,0,400,410,0],-1,false],[[0,420,680,0,410,680],0,true]
  ]){
    const m=game()
    m.frame=HZ*90-1
    hps.forEach((hp,i)=>m.towers[i].hp=hp)
    tick(m)
    assert.equal(m.overtime,overtime)
    if(overtime){
      assert.equal(m.done,false)
      m.frame=HZ*150-1;tick(m)
    }
    assert.equal(m.winner,winner)
  }
  // In overtime the first tower to fall ends the match at once.
  const sudden=game()
  sudden.frame=HZ*90-1;tick(sudden)
  assert.ok(sudden.overtime&&!sudden.done)
  sudden.towers[1].hp=0;tick(sudden)
  assert.ok(sudden.done);assert.equal(sudden.winner,1)
  const m=createMatch(Array.from({length:4},()=>player()))
  assert.equal(forfeit(m,2),false)
  assert.ok(forfeit(m,1));assert.equal(m.winner,0)
})

test('20×20 组双方同时召唤的镜像组合，无阵营先手优势',()=>{
  for(const c of cards)for(const d of cards){
    const p=player([c.id,d.id])
    const m=createMatch([p,p])
    for(let side=0;side<2;side++){
      m.players[side].energy=10
      assert.ok(deploy(m,side,0,2.75,(side?-1:1)*1.2))
      assert.ok(deploy(m,side,1,2.75,(side?-1:1)*2.5))
    }
    run(m,HZ*20)
    assert.equal(sum(m.units.filter(u=>u.side===0)),sum(m.units.filter(u=>u.side===1)),c.name+d.name)
    assert.equal(m.towers[1].hp,m.towers[4].hp)
  }
})

test('多档机器人 1v1/2v2 可重放，事件递增、有界，断线切换后可继续投入英雄',()=>{
  for(const n of [2,4])for(const difficulty of [0,1,2]){
    const m=createMatch(Array.from({length:n},()=>player(starter,true)),difficulty,997)
    m.players[0].bot=false;run(m,HZ*3)
    assert.equal(m.units.some(u=>u.seat===0),false)
    m.players[0].bot=true;run(m,HZ*5)
    assert.ok(m.events.some(e=>e.type==='spawn'&&e.side===0))
    const copy=JSON.parse(JSON.stringify(m))
    run(m,HZ*150);run(copy,HZ*150)
    assert.deepEqual(m,copy)
    assert.ok(m.done&&m.time<=150)
    assert.ok(m.events.length<=55)
    assert.ok(m.events.every((e,i,es)=>!i||es[i-1].seq+1===e.seq))
    for(const u of [...m.units,...m.towers]){
      assert.ok(Number.isFinite(u.x)&&Number.isFinite(u.z))
      assert.ok(Math.abs(u.z)<8.4&&Math.abs(u.x)<5.4)
      assert.ok(u.hp>=0&&u.hp<=u.max)
    }
    for(const p of m.players){
      assert.ok(p.energy>=0&&p.energy<=10)
      assert.equal(p.hand.length,4)
      assert.equal(new Set([...p.hand,...p.queue]).size,8)
    }
  }
})

test('2.1 新英雄：荆棘反弹、鼠群三连、玄甲护盾、墨潮弹射减速、雪豹隐身与冻结',()=>{
  // Hedgehog thorns return 30% of a melee blow.
  const thorn=one(0,undefined,0,20)
  const back=eventHits(thorn.m,thorn.t,thorn.a)[0]
  assert.equal(back.n,Math.round(thorn.n*.3))
  // Hamsters arrive three at a time and stay in the chosen lane.
  const m=game([21])
  assert.ok(deploy(m,0,0,-2.75,3))
  assert.equal(m.units.length,3)
  assert.ok(m.units.every(u=>u.id===21&&u.lane===0&&u.x<0&&u.mini))
  assert.equal(m.players[0].energy,6-cards[21].cost)
  // Tortoise shields the lane, and shields soak damage before health.
  const g=game([23,0])
  g.players[0].energy=10
  assert.ok(deploy(g,0,1,2.5,2));assert.ok(deploy(g,0,0,2.8,3))
  assert.ok(g.units.every(u=>u.shield===85))
  const knight=g.units[0],before=knight.hp
  assert.equal(knight.shield,85)
  // Octopus ink bounces to up to two neighbours and slows them.
  const {m:o,a,t}=clash(22)
  o.players[1].energy=10
  assert.ok(deploy(o,1,1,2.4,-1.3));assert.ok(deploy(o,1,2,3.1,-1.3))
  tick(o)
  const splashed=o.units.filter(u=>u.side===1&&u!==t&&u.slow>0)
  assert.equal(splashed.length,2)
  assert.ok(t.slow>0)
  // Snow leopard cannot be targeted while hidden and freezes its first target.
  const s=clash(24)
  assert.ok(s.a.hidden>0)
  s.t.wait=0;s.a.wait=5
  tick(s.m)
  assert.equal(eventHits(s.m,s.t,s.a).length,0)
  s.a.hidden=0;s.a.wait=0;s.a.hit=0
  tick(s.m)
  assert.equal(s.t.stun,1.2)
  assert.equal(knight.hp,before)
})

test('2.1 法术：全场可放，流星延迟落地且对塔减伤，冰封冻结塔，泉水持续治疗，战鼓加速',()=>{
  const m=game([25,26,27,28])
  m.players[0].energy=10
  assert.equal(deploy(m,0,0,2.75,-8.5),false)
  assert.ok(deploy(m,0,0,2.75,-4.65))
  const tower=m.towers[4],hp=tower.hp
  run(m,11);assert.equal(tower.hp,hp)
  run(m,2);assert.equal(hp-tower.hp,Math.round(cards[25].atk*.35))
  assert.equal(m.zones.length,0)
  // Zones survive a JSON round trip, as room checkpoints do.
  m.players[0].energy=10
  assert.ok(deploy(m,0,1,-2.75,-4.65))
  assert.equal(m.towers[3].stun,undefined)
  tick(m)
  assert.equal(m.towers[3].stun,2.4)
  const copy=JSON.parse(JSON.stringify(m))
  run(m,40);run(copy,40);assert.deepEqual(m,copy)
  const h=game([0,27,28])
  h.players[0].energy=10
  assert.ok(deploy(h,0,0,2.75,3))
  const u=h.units[0];u.hp-=100;u.speed=0
  assert.ok(deploy(h,0,1,2.75,3))
  run(h,15)
  assert.equal(u.max-u.hp,100-18*2)
  run(h,HZ*4)
  assert.equal(u.hp,u.max)
  h.players[0].energy=10
  assert.ok(deploy(h,0,2,2.75,3))
  tick(h)
  assert.ok(u.rage>5)
  assert.equal(h.players[0].cast,2)
})
