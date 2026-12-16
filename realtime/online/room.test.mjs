import {test} from 'node:test'
import assert from 'node:assert/strict'
import {webcrypto} from 'node:crypto'
import {createRoom,transact,snapshot} from './room.js'
import {fresh,lineup} from '../src/profile.js'

globalThis.crypto ??= webcrypto
const profile = (name='旅人') => ({...lineup(fresh()),name})
const code='012345',url='https://example.com/play/?room='+code
const asJSON=x=>JSON.parse(JSON.stringify(x))
const prepare=(size=2)=>createRoom({profile:profile(),size,difficulty:1},code,0)
const join=(seat)=>({op:'join',code,seat,profile:profile('好友')})
const poll={op:'poll'},start={op:'start'},leave={op:'leave'}
const play={op:'deploy',slot:0,card:0,x:-2.8,z:2.1}
const bot=(seat,add=true)=>({op:'bot',seat,add})

// Emulate a stateless worker that reads a fresh copy for each request.
function session(size=2) {
  const {room,token}=prepare(size)
  let stored=asJSON(room)
  function send(body,actor=token,at=0) {
    const working=asJSON(stored)
    const result=transact(working,body,actor,at)
    if(result.dirty) stored=asJSON(working)
    return {...result,state:body.op==='leave'?null:snapshot(working,result.seat,url)}
  }
  return {host:token,send,room:()=>asJSON(stored),enter:(i,t)=>send(join(i),'',t).token}
}

test('建房仅保存必要阵容，拒绝非法房号、阵容、参数和凭证',()=>{
  const good={size:2,difficulty:0,profile:profile()}
  for(const invalid of [null,123456,'12345','1234567','00000x']) {
    assert.throws(()=>createRoom(good,invalid,0),{status:400})
  }
  for(const invalid of [null,{size:3},{difficulty:3},{profile:null},{profile:profile('  ')},
    {profile:{...profile(),avatar:99}},{profile:{...profile(),avatar:25}},{profile:{...profile(),deck:Array(8).fill(1)}},
    {profile:{...profile(),levels:Array(20).fill(11)}}]) {
    assert.throws(()=>createRoom(invalid===null?null:{...good,...invalid},code,0),{status:400})
  }
  const {room,token}=createRoom({...good,profile:{...profile(' <猫> '),bot:true,coins:12345}},code,0)
  assert.equal(room.seats[0].profile.name,'猫')
  assert.equal(room.seats[0].profile.bot,false)
  assert.equal(room.seats[0].profile.coins,undefined)
  assert.match(token,/^[a-f0-9]{40}$/)
  assert.notEqual(token,room.id)
  for(const bad of [null,undefined,'',room.id,'0'.repeat(40)]) {
    assert.throws(()=>transact(room,poll,bad,0),{status:401})
  }
  assert.throws(()=>transact(room,{},token,0),{status:400})
  assert.throws(()=>transact(room,{...join(),code:'123456'},'',0),{status:404})
})

test('房主管理 2 对 2 席位，任何人只能看到自己的手牌与等级',()=>{
  const {send,host,enter,room}=session(4)
  const initial=send(poll).state
  assert.equal(initial.url,url)
  assert.equal(initial.status,'waiting')
  const guest=enter(1)
  assert.notEqual(host,guest)
  assert.throws(()=>enter(1),{status:409})
  assert.throws(()=>send(bot(2),guest),{status:403})
  assert.throws(()=>send(start,guest),{status:403})
  assert.throws(()=>send(bot(1,false)),{status:409})
  assert.throws(()=>send(bot(0)),{status:400})
  assert.throws(()=>send(start),{status:409})
  send(bot(2))
  send(bot(2,false))
  enter()
  send(bot(3))
  const a=send(start).state
  const b=send(poll,guest).state
  assert.equal(a.id,initial.id)
  assert.equal(a.id,b.id)
  assert.equal(a.status,'battle')
  assert.equal(a.players[3].bot,true)
  for(const snap of [a,b]) {
    assert.equal(snap.match.players[snap.seat].hand.length,4)
    assert.equal(snap.match.seed,undefined)
    assert.equal(snap.match.players[snap.seat].queue,undefined)
    for(const [i,player] of snap.match.players.entries()) {
      if(i===snap.seat) continue
      for(const field of ['deck','levels','queue','hand','next','energy']) assert.ok(!(field in player))
    }
    for(const p of room().seats) if(p.token) assert.ok(!JSON.stringify(snap).includes(p.token))
  }
  assert.throws(()=>enter(3),{status:409})
  assert.throws(()=>send(bot(3,false)),{status:409})
  const checkpoint=room()
  checkpoint.match.events=Array.from({length:55},(_,seq)=>({seq}))
  const events=snapshot(checkpoint,0,url).match.events
  assert.equal(events.length,18)
  assert.equal(events[0].seq,37)
})

test('待机心跳每四秒落库，访客一分钟掉线释放座位，房主三分钟掉线关房',()=>{
  const {send,enter,host,room}=session()
  const b=enter()
  assert.equal(send(poll,b,3999).dirty,false)
  assert.equal(send(poll,b,4000).dirty,true)
  assert.equal(room().seats[1].last,4000)
  assert.ok(send(poll,host,63999).state.players[1])
  assert.equal(send(poll,host,64000).state.players[1],null)
  assert.throws(()=>send(poll,b,64001),{status:401})
  const replacement=enter(1,65000)
  assert.notEqual(replacement,b)
  assert.throws(()=>send(poll,host,244000),{status:401})
  assert.throws(()=>enter(1,244001),{status:404})
  const room2=session()
  const guest=room2.enter(1)
  room2.send(leave)
  assert.equal(room2.room().closed,true)
  assert.throws(()=>room2.send(poll,guest),{status:401})
})

test('任意频率轮询都按 20 Hz 推演，短轮询无写入，检查点可重复载入',()=>{
  const {send,host,enter,room}=session()
  const guest=enter(1)
  const initial=send(start)
  assert.equal(initial.dirty,true)
  assert.equal(initial.state.match.frame,0)
  assert.equal(send(poll,host,49).state.revision,initial.state.revision)
  const one=send(poll,host,50)
  assert.equal(one.state.revision,initial.state.revision+1)
  assert.equal(one.dirty,false)
  const p=send(poll,guest,1499)
  assert.equal(p.dirty,false)
  assert.equal(p.state.match.frame,29)
  assert.equal(room().match.frame,0)
  const saved=send(poll,host,1500)
  assert.equal(saved.dirty,true)
  assert.equal(room().match.frame,30)
  assert.equal(send(poll,host,1501).dirty,false)
  assert.equal(send(poll,host,1300).state.revision,saved.state.revision)
  const a=send(poll,host,2350).state,b=send(poll,guest,2350).state
  assert.equal(a.revision,b.revision)
  assert.equal(a.match.frame,47)
  assert.deepEqual(a.match.towers,b.match.towers)
})

test('出牌校验、手牌轮换和投降结果在两端同步，退出后凭证失效',()=>{
  const {send,enter,host,room}=session()
  const guest=enter(1)
  send(start)
  assert.throws(()=>send(play,guest),{status:400})
  for(const extra of [{x:99},{x:Infinity},{z:'2'},{slot:99},{card:1}]) {
    assert.throws(()=>send({...play,...extra}),e=>[400,409].includes(e.status))
  }
  const first=send(play,host,100).state
  assert.equal(first.match.players[0].hand[0],4)
  assert.throws(()=>send(play,host,110),{status:409})
  const second=send({...play,z:-2},guest,100).state
  assert.ok(second.revision>first.revision)
  assert.equal(second.match.units.length,2)
  const partial=send(poll,host,600).state
  assert.deepEqual(partial.match.units,send(poll,guest,600).state.match.units)
  assert.ok(partial.match.units[0].z<first.match.units[0].z)
  send(leave,guest,640)
  assert.equal(room().ended,640)
  assert.throws(()=>send(poll,guest,650),{status:401})
  const result=send(poll,host,700)
  assert.equal(result.state.match.winner,0)
  assert.equal(result.state.status,'done')
  assert.equal(result.dirty,false)
  assert.deepEqual(send(poll,host,9999),result)
  send(leave,host,10000)
  assert.ok(room().closed)
})

test('按实际超时点托管 2 对 2 掉线玩家，最后一位真人离线时该队判负',()=>{
  const {send,host,enter,room}=session(4)
  const b=enter(1),c=enter(2),d=enter(3)
  send(start)
  for(const t of [10000,20000]) for(const key of [b,c,d]) send(poll,key,t)
  assert.equal(send(poll,b,21999).state.players[0].bot,false)
  const takeover=send(poll,b,22000)
  assert.equal(takeover.dirty,true)
  assert.equal(takeover.state.match.players[0].bot,true)
  assert.equal(takeover.state.status,'battle')
  assert.throws(()=>send(poll,host,22001),{status:401})
  for(const key of [b,d]) send(poll,key,36900)
  const end=send(poll,b,46111)
  assert.equal(end.state.match.winner,1)
  assert.equal(room().ended,42000)
  assert.equal(end.state.match.time,42)
  assert.deepEqual(send(poll,b,47000).state,end.state)
})

test('无真人在线的失效房间无法复用，正常对局 90 秒时只结算一次',()=>{
  const abandoned=session()
  const last=abandoned.enter()
  abandoned.send(start)
  assert.throws(()=>abandoned.send(poll,last,23000),{status:401})
  const {send,enter,host,room}=session()
  const guest=enter()
  send(start)
  for(let t=10000;t<=140000;t+=10000) for(const key of [host,guest]) send(poll,key,t)
  // Equal towers at 90 seconds lead to a 60-second sudden-death overtime.
  assert.equal(room().match.overtime,true)
  const end=send(poll,guest,152000)
  assert.equal(end.dirty,true)
  assert.equal(end.state.match.time,150)
  assert.equal(end.state.match.frame,3000)
  assert.equal(end.state.match.winner,-1)
  assert.equal(room().ended,150000)
  assert.equal(send(poll,host,156000).dirty,false)
  assert.deepEqual(end.state,send(poll,guest,156000).state)
})

test('2.1 房间同时接受 2.0 客户端的 20 级数组，并把新卡默认为 1 级',()=>{
  const old={...profile('老玩家'),levels:Array(20).fill(3)}
  const {room}=createRoom({profile:old,size:2,difficulty:1},code,0)
  const levels=room.seats[0].profile.levels
  assert.equal(levels.length,29)
  assert.equal(levels[19],3)
  assert.equal(levels[24],1)
  assert.throws(()=>createRoom({profile:{...profile(),deck:[40,26,27,28,0,1,2,3]},size:2,difficulty:1},code,0),{status:400})
})
