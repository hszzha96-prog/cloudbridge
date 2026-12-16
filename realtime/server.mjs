// 云桥战纪 · A short-lived room host. No directory listing, account database or external relay.
import {createServer} from 'node:http'
import {randomBytes,randomInt} from 'node:crypto'
import {networkInterfaces} from 'node:os'
import {readFileSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {createMatch,deploy,tick,forfeit} from './src/engine.js'
import {computer} from './src/profile.js'
import {cards} from './src/cards.js'

const GAME = new URL('../云桥战纪2.html',import.meta.url)
const LIMIT = 8192, EXPIRE = 15000, ENDED = 75000
const key=()=>randomBytes(20).toString('hex')
const check=(ok,reason,status=400)=>{
  if(!ok)throw Object.assign(new Error(reason),{status})
}
const validID=n=>Number.isInteger(n)&&n>=0&&n<cards.length
const validSeat=(n,room)=>Number.isInteger(n)&&n>=0&&n<room.seats.length

function user(profile){
  check(profile&&typeof profile.name==='string'&&profile.name.length<=64,'请填写玩家昵称')
  const name=[...profile.name.normalize('NFC').replace(/[\p{Cc}\p{Cf}<>&"'`]/gu,'').trim()].slice(0,12).join('')
  check(name&&validID(profile.avatar),'请设置有效的昵称和头像')
  const {deck,levels}=profile
  check(Array.isArray(deck)&&deck.length===8&&new Set(deck).size===8&&deck.every(validID),'出战卡组需要八名不同的英雄')
  check(Array.isArray(levels)&&levels.length>=20&&levels.length<=cards.length&&levels.every(i=>Number.isInteger(i)&&i>=1&&i<=10),'英雄等级数据无效')
  check(!cards[profile.avatar].spell,'请设置有效的昵称和头像')
  return {name,avatar:profile.avatar,deck,levels:[...levels,...Array(cards.length-levels.length).fill(1)],bot:false}
}

const localNetwork=/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/
function invitationIPs(){
  const interfaces=Object.entries(networkInterfaces()).sort(([a],[b])=>Number(/^en\d/.test(b))-Number(/^en\d/.test(a)))
  const list=new Set()
  for(const [name,entries] of interfaces){
    if(/^(utun|awdl|llw|vpn|docker|bridge|tun|tap|veth|vmnet)/i.test(name))continue
    for(const {address,family,internal} of entries||[]){
      if(!internal&&family==='IPv4'&&localNetwork.test(address))list.add(address)
    }
  }
  return [...list]
}

const publicPlayer=p=>p?{name:p.profile.name,bot:p.profile.bot,avatar:p.profile.avatar}:null

function snapshot(room,seat,addresses,port){
  const {id,code,match,difficulty,revision}=room
  const players=room.seats.map(publicPlayer)
  const urls=addresses.map(host=>'http://'+host+':'+port+'/?room='+code)
  // No queue, AI memory, random seed, profiles or tokens of other players leave the host.
  let view=null
  if(match){
    const {units,towers,events,time,duration,done,winner,overtime,zones=[]}=match
    const me=match.players[seat]
    const roster=players.map((p,i)=>({...p,side:i%2}))
    const {deck,levels}=room.seats[seat].profile
    roster[seat]={...roster[seat],deck,levels,hand:me.hand,next:me.next,energy:me.energy,played:me.played||0,cast:me.cast||0}
    view={players:roster,units,towers,zones,events,time,duration,overtime,done,winner}
  }
  return {id,code,revision,seat,size:players.length,difficulty,url:urls[0],urls,players,match:view,status:view?(view.done?'done':'battle'):'waiting'}
}

export function createRoomServer({html=readFileSync(GAME),lan=false,now=Date.now}={}){
  const rooms=new Map(),sessions=new Map()
  const peers=lan?invitationIPs():[]
  const addresses=peers.length?peers:['127.0.0.1']
  function clear(room){
    for(const member of room.seats)if(member?.token)sessions.delete(member.token)
    rooms.delete(room.code)
  }
  function connect(room,seat,profile){
    const token=key()
    room.seats[seat]={token,profile,last:now()}
    sessions.set(token,{room,seat})
    room.revision++
    return token
  }
  function disconnect(room,seat,intentional){
    const member=room.seats[seat]
    if(!member?.token)return
    sessions.delete(member.token)
    delete member.token
    room.revision++
    if(!room.match){
      if(seat===0)clear(room)
      else room.seats[seat]=null
      return
    }
    if(!room.seats.some(p=>p.token)){clear(room);return}
    if(room.match.done)return
    const side=seat%2
    if(intentional||!room.seats.some((p,i)=>i%2===side&&p.token)){
      forfeit(room.match,side)
      room.ended=now()
    }else{
      member.profile.bot=true
      member.profile.name+=' · 托管'
      Object.assign(room.match.players[seat],{bot:true,name:member.profile.name})
    }
  }
  function pump(){
    const t=now()
    for(const room of rooms.values()){
      if(room.ended!==undefined&&t-room.ended>ENDED){clear(room);continue}
      for(const [i,p] of room.seats.entries()){
        if(p?.token&&t-p.last>EXPIRE)disconnect(room,i,false)
      }
      if(!rooms.has(room.code)||!room.match||room.match.done)continue
      // Run the authoritative 20 Hz clock independently of any request rate.
      while(room.nextTick<=t&&!room.match.done){
        tick(room.match)
        room.nextTick+=50
        room.revision++
        if(room.match.done)room.ended=t
      }
    }
  }
  function command(body,auth,port){
    check(body&&typeof body==='object'&&!Array.isArray(body),'请求格式错误')
    pump()
    const {op}=body
    let token,room,seat
    if(op==='create'||op==='join'){
      const profile=user(body.profile)
      if(op==='create'){
        const {size,difficulty}=body
        check(rooms.size<32,'房间已满，请稍候再试',429)
        check([2,4].includes(size)&&[0,1,2].includes(difficulty),'请选择有效的人数和难度')
        let code
        do code=String(randomInt(100000,1000000))
        while(rooms.has(code))
        room={code,id:key(),difficulty,revision:0,seats:Array(size).fill(null),match:null}
        rooms.set(code,room)
        seat=0
      }else{
        room=rooms.get(body.code)
        check(room,'没有找到房间，请确认房间号和主机地址',404)
        check(!room.match,'该房间已开战',409)
        seat=body.seat===undefined?room.seats.indexOf(null):body.seat
        check(validSeat(seat,room)&&!room.seats[seat],'该位置已满，请房主腾出空位',409)
      }
      token=connect(room,seat,profile)
    }else{
      const record=sessions.get(auth)
      check(record,'已离开房间或房间已解散',401)
      ;({room,seat}=record)
      room.seats[seat].last=now()
      if(op==='leave'){
        disconnect(room,seat,true)
        return {}
      }else if(op==='bot'||op==='start'){
        check(seat===0,'仅房主可以操作',403)
        check(!room.match,'该房间已开战',409)
        if(op==='bot'){
          const i=body.seat
          check(validSeat(i,room)&&i!==0&&typeof body.add==='boolean','无效的位置')
          check(body.add?!room.seats[i]:room.seats[i]?.profile.bot,'无法更换该位置',409)
          room.seats[i]=body.add?{profile:computer(i,room.difficulty)}:null
        }else{
          check(room.seats.every(Boolean),'请先邀请玩家或用电脑填满空位',409)
          room.match=createMatch(room.seats.map(m=>structuredClone(m.profile)),room.difficulty,randomInt(0x100000000))
          room.nextTick=now()+50
        }
        room.revision++
      }else if(op==='deploy'){
        const {slot,x,z,card}=body
        check(room.match&&!room.match.done,'当前不在战斗中',409)
        check(Number.isInteger(slot)&&slot>=0&&slot<4&&validID(card)&&room.match.players[seat].hand[slot]===card,'手牌已刷新，请重新选择',409)
        check(Number.isFinite(x)&&Number.isFinite(z)&&Math.abs(x)<=4.85&&Math.abs(z)>=1.2&&Math.abs(z)<=7.65&&(seat%2?z<0:z>0),'请选择己方场地')
        check(deploy(room.match,seat,slot,x,z),'能量不足或当前无法放置',409)
        room.revision++
      }else{
        check(op==='poll','无效的房间操作')
        if(body.revision===room.revision)return null
      }
    }
    return {token,state:snapshot(room,seat,addresses,port)}
  }

  const host=createServer({requestTimeout:8000,headersTimeout:5000},async(req,res)=>{
    const send=(n,data)=>{
      res.statusCode=n
      res.setHeader('Content-Type','application/json; charset=utf-8')
      res.end(data==null?undefined:JSON.stringify(data))
    }
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('X-Frame-Options','DENY')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Cross-Origin-Resource-Policy','same-origin')
    try{
      const remote=req.socket.remoteAddress||''
      check(remote==='127.0.0.1'||lan&&localNetwork.test(remote),'仅限本机或局域网访问',403)
      const port=host.address()?.port
      const domains=['localhost','127.0.0.1',...peers].map(h=>h+':'+port)
      check(domains.includes(req.headers.host),'请使用启动器显示的本地地址',403)
      check(!req.headers.origin||req.headers.origin==='http://'+req.headers.host,'请从主机提供的游戏页面进入',403)
      const path=req.url.split('?')[0]
      if(path==='/'&&(req.method==='GET'||req.method==='HEAD')){
        res.setHeader('Content-Type','text/html; charset=utf-8')
        res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'")
        res.end(html)
        return
      }
      if(path==='/favicon.ico'&&req.method==='GET'){send(204);return}
      check(req.method==='POST'&&path==='/api','找不到该页面',404)
      check(/^application\/json(?:;|$)/i.test(req.headers['content-type']||''),'需要 JSON',415)
      check(!(Number(req.headers['content-length'])>LIMIT),'请求太大',413)
      const chunks=[]
      let count=0
      for await(const part of req){
        count+=part.length
        check(count<=LIMIT,'请求太大',413)
        chunks.push(part)
      }
      let data
      try{data=JSON.parse(Buffer.concat(chunks).toString())}catch{check(false,'请求格式错误')}
      const auth=/^Bearer ([a-f0-9]{40})$/.exec(req.headers.authorization||'')?.[1]
      const response=command(data,auth,port)
      send(response?200:204,response)
    }catch(e){
      if(!e.status)console.error('云桥房间处理失败',e)
      if(!res.headersSent)send(e.status||500,{error:e.status?e.message:'主机暂时无法处理请求'})
    }
  })
  const clock=setInterval(pump,25)
  clock.unref()
  host.once('close',()=>{clearInterval(clock);rooms.clear();sessions.clear()})
  return host
}

async function run(){
  const lan=process.argv.includes('--lan')
  const server=createRoomServer({lan})
  const bind=lan?'0.0.0.0':'127.0.0.1'
  for(let port=8848;port<=8868;port++){
    try{
      await new Promise((resolve,reject)=>{
        const fail=e=>{server.off('listening',ok);reject(e)}
        const ok=()=>{server.off('error',fail);resolve()}
        server.once('error',fail).listen(port,bind,ok)
      })
      break
    }catch(e){if(e.code!=='EADDRINUSE'||port===8868)throw e}
  }
  const port=server.address().port
  const url='http://localhost:'+port+'/'
  console.log('\n云桥战纪 · 即时对战主机已启动\n本机游玩  '+url)
  if(lan){
    const ips=invitationIPs()
    if(ips.length)for(const ip of ips)console.log('局域网加入  http://'+ip+':'+port+'/')
    else console.log('未检测到局域网地址，仅建议本机联机。连接 Wi-Fi 后请重新启动。')
    console.log('请只在可信网络中使用。邀请同一网络的朋友打开房间内的邀请网址。')
  }
  console.log('游玩时保持此窗口打开。按 Control+C 或关闭此窗口即可结束服务。\n')
  if(process.argv.includes('--open')&&process.platform==='darwin'){
    const opener=spawn('/usr/bin/open',[url],{stdio:'ignore'})
    opener.on('error',()=>console.log('请手动打开 '+url))
    opener.unref()
  }
  const stop=()=>{server.close();server.closeAllConnections?.()}
  process.once('SIGINT',stop)
  process.once('SIGTERM',stop)
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  run().catch(e=>{console.error('无法启动联机服务，请检查游戏文件和本地端口。',e.message);process.exitCode=1})
}
