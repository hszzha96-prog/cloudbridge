import {createRoom,transact,snapshot} from './room.js'

const PLAY = 'https://hszzha96-prog.github.io/cloudbridge/2.0.0/'
const CLIENT = new URL(PLAY).origin
const SIX = /^[1-9][0-9]{5}$/
const SESSION = /^([1-9][0-9]{5})\.([a-f0-9]{40})$/
const MAX_BYTES = 4096
const ops = new Set(['create','join','poll','start','bot','deploy','leave'])
const check=(ok,status,message)=>{if(!ok) throw Object.assign(new Error(message),{status})}
const record=room=>JSON.stringify(room)
const expires=(room,now)=>room.ended!=null ? room.ended+90000 :
  Math.min(room.created+1800000,now+(room.match?140000:190000))
const invite=room=>PLAY+'?room='+room.code+'&size='+room.seats.length
const randomCode=()=>String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000)

async function parse(req){
  check(/^(text\/plain|application\/json)(;|$)/i.test(req.headers.get('content-type')||''),415,'需要有效的游戏请求')
  check(!(Number(req.headers.get('content-length'))>MAX_BYTES),413,'数据过大')
  const reader=req.body?.getReader()
  check(reader,400,'请求为空')
  const buf=new Uint8Array(MAX_BYTES)
  let length=0
  while(true){
    const {value,done}=await reader.read()
    if(done)break
    if(value.length+length>MAX_BYTES){
      await reader.cancel().catch(()=>{})
      check(false,413,'数据过大')
    }
    buf.set(value,length);length+=value.length
  }
  let body
  try{body=JSON.parse(new TextDecoder().decode(buf.subarray(0,length)))}catch{}
  check(body&&typeof body==='object'&&!Array.isArray(body)&&ops.has(body.op),400,'无效的房间操作')
  return body
}

// Keep only a short-lived digest per entry window. No browser storage or account is sent.
async function throttle(req,db,op,now){
  const minute=Math.floor(now/60000)
  const ip=req.headers.get('CF-Connecting-IP')
  const key=new TextEncoder().encode([op,minute,ip||'site'].join('/'))
  const digest=await crypto.subtle.digest('SHA-256',key)
  const scope=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
  const limit=ip?(op==='create'?18:48):240
  const hit=db.prepare('INSERT INTO entry_buckets(scope,until_ms,count) VALUES (?,?,1) ON CONFLICT(scope) DO UPDATE SET count=count+1 WHERE count < ? RETURNING count').bind(scope,(minute+1)*60000,limit)
  const [count]=await db.batch([hit,
    db.prepare('DELETE FROM entry_buckets WHERE scope IN (SELECT scope FROM entry_buckets WHERE until_ms<=? LIMIT 64)').bind(now),
    db.prepare('DELETE FROM online_rooms WHERE code IN (SELECT code FROM online_rooms WHERE expires<=? LIMIT 32)').bind(now)])
  check(count.results.length>0,429,'操作太频繁，请稍后再试')
}
async function command(req,db,body){
  const {op}=body
  const t=Date.now()
  if(op==='create'||op==='join')await throttle(req,db,op,t)
  if(op==='create'){
    for(let n=0;n<5;n++){
      const code=randomCode()
      const {room,token}=createRoom(body,code,t)
      const inserted=await db.prepare('INSERT OR IGNORE INTO online_rooms(code,version,expires,data) SELECT ?,1,?,? WHERE (SELECT COUNT(*) FROM online_rooms)<256')
        .bind(code,expires(room,t),record(room)).run()
      if(inserted.meta.changes===1)return {state:snapshot(room,0,invite(room)),token:code+'.'+token}
    }
    check(false,429,'房间暂时已满，请稍后再试')
  }

  const joining=op==='join'
  const auth=typeof body.session==='string'&&SESSION.exec(body.session)
  if(joining)check(typeof body.code==='string'&&SIX.test(body.code),400,'请输入六位房间号')
  else check(auth,401,'请重新加入房间')
  const code=joining?body.code:auth[1]
  // Every operation starts with a primary read. A losing writer retries against
  // the latest snapshot, so two concurrent joins cannot take the same seat.
  for(let attempt=0;attempt<6;attempt++){
    const row=await db.prepare('SELECT version, data, expires FROM online_rooms WHERE code=?').bind(code).first()
    const now=Date.now()
    check(row&&row.expires>now,joining?404:401,'房间已结束或不存在，请向房主索取新链接')
    const room=JSON.parse(row.data)
    if(!room.match)check(now-room.created<1680000,joining?404:401,'房间等待时间已到，请重新创建')
    const {seat,token,dirty}=transact(room,body,joining?'':auth[2],now)
    if(dirty||room.closed||op==='leave'){
      const statement=room.closed ?
        db.prepare('DELETE FROM online_rooms WHERE code=? AND version=?').bind(code,row.version) :
        db.prepare('UPDATE online_rooms SET data=?,expires=?,version=version+1 WHERE code=? AND version=?').bind(record(room),expires(room,now),code,row.version)
      const saved=await statement.run()
      if(saved.meta.changes!==1)continue
    }
    if(op==='leave'||(op==='poll'&&body.revision===room.revision))return null
    return {state:snapshot(room,seat,invite(room)),...(token?{token:code+'.'+token}:{})}
  }
  check(false,503,'房间正在同步，请重试')
}

export default {
  async fetch(req,env){
    const url=new URL(req.url)
    const origin=req.headers.get('origin')
    const headers=new Headers({'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',
      'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Vary':'Origin'})
    const ok=origin===CLIENT||origin===url.origin
    if(ok){
      headers.set('Access-Control-Allow-Origin',origin)
      headers.set('Access-Control-Allow-Methods','POST, OPTIONS')
      headers.set('Access-Control-Allow-Headers','Content-Type')
      headers.set('Access-Control-Max-Age','3600')
    }
    const send=(status,value)=>new Response(value==null?null:JSON.stringify(value),{status,headers})
    try{
      if(req.method==='GET'&&url.pathname==='/')return Response.redirect(PLAY,302)
      if(req.method==='GET'&&url.pathname==='/health'){
        await env.DB.prepare('SELECT 1 FROM online_rooms LIMIT 1').first()
        return send(200,{ready:true})
      }
      check(url.pathname==='/api',404,'未知地址')
      check(!origin||ok,403,'请从云桥战纪游戏页面进入')
      if(req.method==='OPTIONS')return send(204)
      check(req.method==='POST',405,'请使用游戏内的房间入口')
      const result=await command(req,env.DB,await parse(req))
      return send(result?200:204,result)
    }catch(e){
      if(Number.isInteger(e.status)&&e.status>=400&&e.status<600)return send(e.status,{error:e.message})
      console.error('Room storage or simulation error',e.name,String(e.message).slice(0,100))
      return send(503,{error:'在线服务繁忙，请稍后再试'})
    }
  }
}
