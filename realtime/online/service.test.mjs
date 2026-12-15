import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import worker from './service.js'
import {fresh,lineup} from '../src/profile.js'
const origin='https://hszzha96-prog.github.io'
function setup(t){
  const sqlite=new DatabaseSync(':memory:')
  t.after(()=>sqlite.close())
  sqlite.exec(readFileSync(new URL('./0000_rooms.sql',import.meta.url),'utf8'))
  function prepare(sql,params=[]){
    const s=sqlite.prepare(sql)
    return {
      bind:(...p)=>prepare(sql,p),first:async()=>s.get(...params),
      all:async()=>({results:s.all(...params)}),run:async()=>({meta:s.run(...params)})
    }
  }
  const db={prepare,batch:statements=>Promise.all(statements.map(s=>s.all()))}
  async function api(op,session,args={},status=200,source=origin){
    const req=new Request('https://example.org/api',{method:'POST',headers:{Origin:source,'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({op,session,...args})})
    const res=await worker.fetch(req,{DB:db})
    if(origin===source)assert.equal(res.headers.get('access-control-allow-origin'),source)
    else assert.equal(res.headers.get('access-control-allow-origin'),null)
    const data=res.status===204?null:await res.json()
    assert.equal(res.status,status,data?.error||'response status')
    return data
  }
  const profile=lineup(fresh())
  return {api,profile,sqlite,create:()=>api('create','',{size:2,difficulty:0,profile})}
}

test('两人抢同一席位只会有一个成功，真实房间 URL 与席位身份分离',async t=>{
  const {api,create,profile}=setup(t)
  const host=await create(),{code,url}=host.state
  assert.equal(url,origin+'/cloudbridge/2.0.0/?room='+code+'&size=2')
  assert(!url.includes(host.token))
  const join=()=>api('join','',{code,profile})
  const [one,two]=await Promise.allSettled([join(),join()])
  const success=[one,two].filter(v=>v.status==='fulfilled')
  assert.equal(success.length,1)
  const friend=success[0].value
  const next=await api('poll',host.token)
  await api('poll',host.token,{revision:next.state.revision},204)
  assert.equal(next.state.players.length,2)
  await api('start',friend.token,{},403)
  await api('start',host.token)
  const drop=(id,z)=>api('deploy',id,{slot:0,card:profile.deck[0],x:2.4,z})
  await Promise.all([drop(host.token,3),drop(friend.token,-3)])
  const seen=(await api('poll',host.token)).state
  assert.equal(seen.match.units.length,2)
  assert(!seen.match.players[1].hand)
  assert(!JSON.stringify(seen).includes(friend.token.split('.')[1]))
  await api('leave',friend.token,{},204)
  const result=(await api('poll',host.token)).state
  assert.equal(result.match.winner,0)
  await api('leave',host.token,{},204)
  await api('poll',host.token,{},401)
})
test('失效或伪造的席位不能执行操作，过期对局在下一次进入时清理',async t=>{
  const {api,profile,create,sqlite}=setup(t)
  const host=await create()
  await api('join','',{profile,code:host.state.code},403,'https://invalid.example')
  await api('bot',host.state.code+'.'+'0'.repeat(40),{seat:1,add:true},401)
  await api('create','',{profile:{...profile,name:'x'.repeat(6100)}},413)
  sqlite.exec('UPDATE online_rooms SET expires=0')
  await api('join','',{profile,code:host.state.code},404)
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM online_rooms').get().n,0)
})
