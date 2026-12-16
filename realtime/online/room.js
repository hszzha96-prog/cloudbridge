// A request operates on a private, JSON-serializable copy of the last checkpoint.
// Commit dirty copies via CAS, retry on a newer copy, and discard any failed command.
import {HZ, createMatch, deploy, tick, forfeit} from '../src/engine.js'
import {computer} from '../src/profile.js'
import {cards} from '../src/cards.js'

const FRAME_MS = 1000 / HZ
const HEARTBEAT = 4000, CHECKPOINT = 1500, IN_BATTLE = 22000
const HOST_WAIT = 180000, GUEST_WAIT = 60000

function check(ok,message,status=400) {
  if(!ok) throw Object.assign(new Error(message),{status})
}
const randomKey = () => [...crypto.getRandomValues(new Uint8Array(20))]
  .map(n=>n.toString(16).padStart(2,'0')).join('')
const validID = i => Number.isInteger(i) && i>=0 && i<cards.length
const validSeat = (room,i) => Number.isInteger(i) && i>=0 && i<room.seats.length

function profile(p) {
  check(p && typeof p.name==='string' && p.name.length<=64,'请填写玩家昵称')
  const name = [...p.name.normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Cs}<>&"'`]/gu,'').trim()].slice(0,12).join('')
  check(name && validID(p.avatar),'请设置有效的昵称和头像')
  check(Array.isArray(p.deck) && p.deck.length===8 && new Set(p.deck).size===8 &&
    [...p.deck].every(validID),'出战卡组需要八名不同的英雄')
  // 2.0.0 clients send 20 levels; later heroes then default to level 1.
  check(Array.isArray(p.levels) && p.levels.length>=20 && p.levels.length<=cards.length &&
    [...p.levels].every(n=>Number.isInteger(n) && n>=1 && n<=10),'英雄等级数据无效')
  check(!cards[p.avatar].spell,'请设置有效的昵称和头像')
  const levels=[...p.levels,...Array(cards.length-p.levels.length).fill(1)]
  return {name,avatar:p.avatar,deck:[...p.deck],levels,bot:false}
}

function occupy(room,i,p,now) {
  const token = randomKey()
  room.seats[i] = {token,profile:profile(p),last:now}
  room.revision++
  return token
}

export function createRoom(body,code,now) {
  check(typeof code==='string' && /^\d{6}$/.test(code),'请输入六位房间号')
  check([2,4].includes(body?.size) && [0,1,2].includes(body.difficulty),'请选择有效的人数和难度')
  const room = {id:randomKey(),code,created:now,started:null,ended:null,closed:false,
    revision:0,difficulty:body.difficulty,seats:Array(body.size).fill(null),match:null,checkpoint:now}
  return {room,token:occupy(room,0,body.profile,now)}
}

function disconnect(room,i,at,intentional) {
  const member = room.seats[i]
  delete member.token
  room.revision++
  if(!room.match) {
    if(i===0) room.closed=true
    else room.seats[i]=null
    return
  }
  if(!room.seats.some(p=>p?.token)) room.closed=true
  if(room.match.done) return
  const side = i%2
  if(intentional || !room.seats.some((p,j)=>j%2===side && p.token)) {
    forfeit(room.match,side)
    room.ended=at
  } else {
    member.profile.bot=true
    member.profile.name+=' · 托管'
    Object.assign(room.match.players[i],{bot:true,name:member.profile.name})
  }
}

function simulate(room,until) {
  const m = room.match
  const frame = Math.floor((until-room.started)/FRAME_MS)
  while(m.frame<frame && !m.done) tick(m)
  if(m.done) room.ended=room.started+m.frame*FRAME_MS
}

// A timeout takes effect on its own clock, not the next poll. Simulate through
// each deadline in order so varying poll rates produce the same result.
function advance(room,now) {
  let changed=false
  if(!room.match) {
    for(const [i,p] of room.seats.entries()) {
      if(p?.token && now-p.last>=(i===0?HOST_WAIT:GUEST_WAIT)) {
        disconnect(room,i,now,false)
        changed=true
      }
    }
    return changed
  }
  const m=room.match
  if(m.done) return false
  const before=m.frame
  const expired=room.seats.flatMap((p,i)=>p.token && now-p.last>=IN_BATTLE ?
    [{i,at:p.last+IN_BATTLE}] : []).sort((a,b)=>a.at-b.at)
  if(expired.length && expired.length===room.seats.filter(p=>p.token).length) {
    // If the match finished before the first timeout, its result is still valid.
    // Otherwise do not award a win based on seat order in an abandoned room.
    simulate(room,expired[0].at)
    room.revision+=m.frame-before
    room.closed=!m.done
    return true
  }
  for(const {i,at} of expired) {
    simulate(room,at)
    if(m.done) break
    disconnect(room,i,at,false)
    changed=true
    if(m.done || room.closed) break
  }
  if(!m.done) simulate(room,now)
  room.revision+=m.frame-before
  return changed || m.done || now-room.checkpoint>=CHECKPOINT
}

function manage(room,body,now) {
  check(!room.match,'该房间已开战',409)
  if(body.op==='bot') {
    const {seat,add}=body
    check(validSeat(room,seat) && seat!==0 && typeof add==='boolean','无效的位置')
    check(add ? !room.seats[seat] : room.seats[seat]?.profile.bot,'无法更换该位置',409)
    room.seats[seat]=add ? {profile:computer(seat,room.difficulty)} : null
  } else {
    check(room.seats.every(Boolean),'请先邀请玩家或用电脑填满空位',409)
    room.match=createMatch(room.seats.map(p=>p.profile),room.difficulty,crypto.getRandomValues(new Uint32Array(1))[0])
    room.started=now
    for(const p of room.seats) if(p.token) p.last=now
  }
  room.revision++
}

function place(room,seat,body) {
  const {slot,x,z,card}=body
  const m=room.match
  check(m && !m.done,'当前不在战斗中',409)
  check(Number.isInteger(slot) && slot>=0 && slot<4 && validID(card) &&
    m.players[seat].hand[slot]===card,'手牌已刷新，请重新选择',409)
  check(Number.isFinite(x) && Number.isFinite(z) && Math.abs(x)<=4.85 && Math.abs(z)>=1.2 &&
    Math.abs(z)<=7.65 && (seat%2 ? z<0 : z>0),'请选择己方场地')
  check(deploy(m,seat,slot,x,z),'能量不足或当前无法放置',409)
  room.revision++
}

export function transact(room,body,token,now) {
  check(body && typeof body==='object' && !Array.isArray(body),'请求格式错误')
  const {op}=body
  const joining=op==='join'
  const valid=()=>check(room && !room.closed, joining?'房间已解散或邀请已失效':'已离开房间或房间已解散',joining?404:401)
  valid()
  let seat
  if(joining) {
    check(body.code===room.code,'没有找到房间，请确认房间号',404)
    check(!room.match,'该房间已开战',409)
  } else {
    seat=room.seats.findIndex(p=>p?.token && p.token===token)
    check(seat>=0,'已离开房间或房间已解散',401)
  }
  // A retried command must not move the simulation or a heartbeat backwards.
  now=Math.max(now,room.checkpoint)
  let dirty=advance(room,now)
  valid()
  if(joining) {
    seat=body.seat===undefined ? room.seats.indexOf(null) : body.seat
    check(validSeat(room,seat) && !room.seats[seat],'该位置已满，请房主腾出空位',409)
    const key=occupy(room,seat,body.profile,now)
    room.checkpoint=now
    return {seat,token:key,dirty:true}
  }
  const player=room.seats[seat]
  check(player?.token===token,'席位已过期，请重新加入',401)
  if(op==='leave') disconnect(room,seat,now,true)
  else if(op==='bot' || op==='start') {
    check(seat===0,'仅房主可以操作',403)
    manage(room,body,now)
  } else if(op==='deploy') place(room,seat,body)
  else check(op==='poll','无效的房间操作')
  if(op!=='poll') dirty=true
  if(op!=='leave' && !room.match?.done && (dirty || now-player.last>=HEARTBEAT)) {
    player.last=now
    dirty=true
  }
  if(dirty) room.checkpoint=now
  return {seat,dirty}
}

export function snapshot(room,seat,url) {
  check(validSeat(room,seat) && room.seats[seat]?.token && !room.closed,'无效的房间席位',401)
  const {id,code,revision,difficulty,seats,match:m}=room
  const players=seats.map(p=>p ? {name:p.profile.name,avatar:p.profile.avatar,bot:p.profile.bot} : null)
  let match=null
  if(m) {
    const roster=players.map((p,i)=>({...p,side:i%2}))
    const me=m.players[seat]
    Object.assign(roster[seat],{deck:[...me.deck],levels:[...me.levels],hand:[...me.hand],next:me.next,energy:me.energy,played:me.played||0,cast:me.cast||0})
    match={players:roster,units:m.units.map(u=>({...u})),towers:m.towers.map(t=>({...t})),
      zones:(m.zones||[]).map(z=>({...z})),overtime:!!m.overtime,
      events:m.events.slice(-18).map(e=>({...e})),time:m.time,frame:m.frame,duration:m.duration,
      done:m.done,winner:m.winner}
  }
  return {id,code,revision,seat,size:players.length,difficulty,url,urls:[url],players,match,
    status:match ? (match.done?'done':'battle') : 'waiting'}
}
