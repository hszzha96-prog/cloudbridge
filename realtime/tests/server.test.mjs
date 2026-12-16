import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {createRoomServer} from '../server.mjs'
import {createNet} from '../src/net.js'
import {fresh,lineup} from '../src/profile.js'

const host='127.0.0.1'
const html='<title>云桥战纪</title>'
const profile=(name='蓝猫')=>({...lineup(fresh()),name})
async function setup(t){
  let at=10000
  const server=createRoomServer({html,now:()=>at})
  server.listen(0,host)
  await once(server,'listening')
  t.after(()=>{server.close();server.closeAllConnections?.()})
  const base='http://'+host+':'+server.address().port
  async function api(op,token='',extra={},status=200){
    const res=await fetch(base+'/api',{method:'POST',headers:{
      Authorization:'Bearer '+token,Origin:base,'Content-Type':'application/json'
    },body:JSON.stringify({op,...extra})})
    const reply=res.status===204?null:await res.json()
    assert.equal(res.status,status,reply?.error)
    return reply
  }
  const create=(size=2)=>api('create','',{size,difficulty:1,profile:profile()})
  const join=(code,seat=1,status=200)=>api('join','',{code,profile:profile('伙伴'+seat),seat},status)
  return {base,api,create,join,advance:ms=>{at+=ms}}
}

test('主机仅提供游戏和同源接口，拒绝非法参数及不存在的会话',async t=>{
  const {api,base}=await setup(t)
  const game=await fetch(base+'/?room=000111')
  assert.equal(await game.text(),html)
  assert.equal((await fetch(base+'/server.mjs')).status,404)
  assert.equal((await fetch(base+'/api',{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json'},body:'{}'})).status,403)
  assert.equal((await fetch(base+'/api',{method:'POST',body:'{}'})).status,415)
  assert.equal((await fetch(base+'/api',{method:'POST',headers:{'Content-Type':'application/json'},body:' '.repeat(8300)})).status,413)
  const opt={size:2,difficulty:1,profile:profile()}
  for(const bad of [{size:3},{difficulty:3},{profile:null},{profile:{...profile(),deck:Array(8).fill(1)}},
    {profile:{...profile(),levels:Array(20).fill(11)}},{profile:profile('   ')},{profile:{...profile(),avatar:99}}]){
    await api('create','',{...opt,...bad},400)
  }
  await api('poll','wrong',{},401)
})

test('房号、席位、机器人管理、房主权限与手牌隔离',async t=>{
  const {api,base,create,join}=await setup(t)
  const a=await create(4)
  const {id,code,url,revision}=a.state
  assert.match(code,/^\d{6}$/)
  assert.equal(url,base+'/?room='+code)
  await api('poll',a.token,{revision},204)
  const b=await join(code,1)
  assert.equal(b.state.id,id)
  assert.notEqual(b.token,a.token)
  assert.ok(!JSON.stringify(b).includes(a.token))
  await join(code,1,409)
  await api('start',a.token,{},409)
  await api('bot',b.token,{seat:2,add:true},403)
  await api('bot',a.token,{seat:1,add:false},409)
  await api('bot',a.token,{seat:3,add:true})
  await api('bot',a.token,{seat:3,add:false})
  const c=await join(code,2)
  await api('bot',a.token,{seat:3,add:true})
  await api('start',c.token,{},403)
  const s=(await api('start',a.token)).state
  assert.equal(s.status,'battle')
  assert.equal(s.players[3].bot,true)
  assert.equal(s.match.players[0].hand.length,4)
  for(const p of s.match.players.slice(1)){
    for(const prop of ['deck','queue','energy','hand','levels','next'])assert.equal(prop in p,false)
  }
  assert.equal('seed' in s.match,false)
  const peer=(await api('poll',b.token)).state
  assert.equal(peer.match.players[1].hand.length,4)
  assert.equal('hand' in peer.match.players[0],false)
  await join(code,3,409)
  await api('bot',a.token,{seat:3,add:false},409)
})

test('服务端验证实时落点与换牌，同步单位，双方认输结算',async t=>{
  const {create,api,join,advance}=await setup(t)
  const a=await create(),b=await join(a.state.code)
  await api('start',a.token)
  const play={slot:0,x:-2.8,z:2,card:0}
  await api('deploy',b.token,play,400)
  await api('deploy',a.token,{...play,x:30},400)
  await api('deploy',a.token,{...play,z:'2'},400)
  const first=(await api('deploy',a.token,play)).state.match
  assert.equal(first.units.length,1)
  assert.ok(first.players[0].energy<6)
  assert.equal(first.players[0].hand[0],4)
  await api('deploy',a.token,play,409)
  await api('deploy',b.token,{...play,z:-2})
  advance(500)
  const next=(await api('poll',b.token)).state.match
  assert.equal(next.time,.5)
  assert.equal(next.units.length,2)
  assert.ok(next.units[0].z<first.units[0].z)
  await api('leave',b.token)
  const end=(await api('poll',a.token)).state
  assert.equal(end.match.done,true)
  assert.equal(end.match.winner,0)
  assert.equal(end.status,'done')
  await api('poll',b.token,{},401)
  await api('deploy',a.token,play,409)
  advance(76000)
  await api('poll',a.token,{},401)
})

test('等待时断线腾出位置，房主离开解散，战斗中断线先由队友和电脑接管',async t=>{
  const {create,api,advance,join}=await setup(t)
  let a=await create(),b=await join(a.state.code)
  advance(10000);await api('poll',a.token)
  advance(5100)
  assert.equal((await api('poll',a.token)).state.players[1],null)
  await api('poll',b.token,{},401)
  b=await join(a.state.code)
  await api('leave',a.token)
  await api('poll',b.token,{},401)
  await join(a.state.code,1,404)
  a=await create(4)
  b=await join(a.state.code)
  const c=await join(a.state.code,2)
  await api('bot',a.token,{add:true,seat:3})
  await api('start',a.token)
  advance(10000);await api('poll',b.token);await api('poll',c.token)
  advance(5100)
  const state=(await api('poll',b.token)).state
  assert.equal(state.players[0].bot,true)
  assert.equal(state.match.players[0].bot,true)
  await api('poll',a.token,{},401)
  advance(10000)
  const finished=(await api('poll',b.token)).state
  assert.equal(finished.status,'done')
  assert.equal(finished.match.winner,1)
})

test('真人对局持续自动计时，平局按时间上限结算一次',async t=>{
  const {create,api,advance,join}=await setup(t)
  const a=await create(),b=await join(a.state.code)
  await api('start',a.token)
  for(let i=0;i<15;i++){
    advance(10000)
    await api('poll',a.token)
    await api('poll',b.token)
  }
  const end=(await api('poll',a.token)).state
  assert.equal(end.status,'done')
  assert.equal(end.match.overtime,true)
  assert.equal(end.match.time,150)
  assert.equal(end.match.winner,-1)
  await api('poll',b.token,{revision:end.revision},204)
})

test('客户端状态更新和重载恢复经过真实回环 HTTP 通信',async t=>{
  const {base,api,join}=await setup(t)
  const actual=globalThis.fetch
  const storage=new Map()
  const globals=['location','sessionStorage','fetch'].map(k=>[k,globalThis[k]])
  t.after(()=>{
    for(const [k,v] of globals)if(v===undefined)delete globalThis[k];else globalThis[k]=v
  })
  globalThis.location=new URL('file:///offline.html')
  assert.equal(createNet().enabled,false)
  await assert.rejects(createNet().create(profile()),/启动联机/)
  globalThis.location=new URL(base+'?room=123456')
  globalThis.sessionStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}
  globalThis.fetch=(path,init)=>actual(new URL(path,base),init)
  const states=[]
  const client=createNet(s=>states.push(s))
  assert.equal(client.enabled,true)
  assert.equal(client.invite,'123456')
  const room=await client.create(profile())
  const restore=createNet()
  try{
    assert.equal((await restore.restore()).id,room.id)
    const peer=await join(room.code)
    await client.start()
    await client.deploy(0,2,3)
    await assert.rejects(client.deploy(1,-2,-3),/己方场地/)
    const snapshot=await api('poll',peer.token)
    assert.equal(snapshot.state.match.units.length,1)
    await api('leave',peer.token)
    for(let i=0;i<50&&client.state.status!=='done';i++)await new Promise(r=>setTimeout(r,30))
    assert.equal(client.state.status,'done')
    assert.equal(client.state.match.winner,0)
  }finally{await client.leave();await restore.leave()}
  assert.equal(states.at(-1),null)
  assert.equal(storage.size,0)
})
