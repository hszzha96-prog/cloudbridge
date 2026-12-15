// Online rooms are explicitly enabled by the Pages build. LAN requests stay on
// the current origin. Room invitations never control the service destination.
const ONLINE_API='https://cloudbridge-rooms.hszzha96.chatgpt.site/api'
const rafError=e=>setTimeout(()=>{throw e},0)
function announce(callback,value){
  try{callback(value)}catch(error){rafError(error)}
}

export function createNet(onState=()=>{},onNotice=()=>{}){
  const enabled=/^https?:$/.test(location.protocol)
  const online=enabled&&globalThis.document?.querySelector?.('meta[name="cloudbridge-rooms"]')?.content==='online'
  const STORAGE=online?'cloudbridge.v2.online':'cloudbridge.v2.room'
  const query=new URLSearchParams(location.search)
  const raw=query.get('room')||''
  const inviteSize=['2','4'].includes(query.get('size'))?Number(query.get('size')):undefined
  const invite=/^\d{6}$/.test(raw)?raw:''
  let token='',state=null,serial=0,timer,connecting=false,offlineAt=0,leaving=false
  function remember(value){
    try{
      if(value)sessionStorage.setItem(STORAGE,value)
      else sessionStorage.removeItem(STORAGE)
    }catch{}
  }
  function end(){
    clearTimeout(timer)
    const had=!!state
    serial++
    token='';state=null;offlineAt=0;leaving=false
    remember('')
    if(had)announce(onState,null)
  }
  async function request(op,params={},key=token){
    if(!enabled)throw Error('请双击“启动联机.command”，在新窗口创建或加入房间')
    const controller=new AbortController()
    const timeout=setTimeout(()=>controller.abort(),online?7000:3600)
    try{
      const headers={'Content-Type':online?'text/plain;charset=UTF-8':'application/json'}
      const body={op,...params}
      if(key){
        if(online)body.session=key
        else headers.Authorization='Bearer '+key
      }
      const r=await fetch(online?ONLINE_API:'/api',{method:'POST',headers,body:JSON.stringify(body),
        signal:controller.signal,mode:online?'cors':'same-origin',cache:'no-store',
        referrerPolicy:'no-referrer',credentials:'omit',redirect:'error'})
      if(r.status===204)return null
      const data=await r.json()
      if(!r.ok||data.error)throw Object.assign(Error(data.error||'房间请求失败'),{status:r.status})
      return data
    }catch(e){
      if(e.status)throw e
      throw Error(online?'暂时连不上在线房间，请检查网络或稍后重试':'无法连接主机，请检查局域网和联机窗口')
    }finally{clearTimeout(timeout)}
  }

  function schedule(ms){
    clearTimeout(timer)
    if(token&&!leaving&&state?.status!=='done')timer=setTimeout(poll,ms)
  }

  function update(data){
    if(offlineAt){offlineAt=0;announce(onNotice,'已重新连接房间')}
    if(!data?.state||state&&data.state.revision<=state.revision)return
    state=data.state
    if(state.status==='done'){
      clearTimeout(timer)
      remember('')
    }
    announce(onState,state)
  }
  async function poll(){
    const active=serial
    if(!token||leaving||state?.status==='done')return
    const begin=Date.now()
    try{
      const data=await request('poll',{revision:state?.revision})
      if(active!==serial||leaving)return
      update(data)
      const interval=state?.status==='battle'?(online?145:60):(online?850:500)
      schedule(Math.max(online?20:5,interval-(Date.now()-begin)))
    }catch(e){
      if(active!==serial||leaving||state?.status==='done')return
      if(e.status===401){end();announce(onNotice,e.message);return}
      if(!offlineAt){
        offlineAt=begin
        announce(onNotice,'连接中断，正在重连…')
      }
      const grace=online?(state?.status==='waiting'?45000:22000):15000
      if(Date.now()-offlineAt>=grace){
        end()
        announce(onNotice,'连接中断，请检查网络后重新加入')
      }else schedule(800)
    }
  }
  async function enter(op,params,resumeToken=''){
    if(connecting||token)throw Error('请先退出当前房间')
    const active=++serial
    connecting=true
    try{
      const data=await request(op,params,resumeToken)
      if(active!==serial)return null
      if(!data?.state||!(data.token||resumeToken))throw Error('房间已失效')
      token=data.token||resumeToken
      remember(token)
      update(data)
      schedule(50)
      return state
    }finally{connecting=false}
  }
  async function restore(){
    if(!enabled||state||token||connecting)return state
    // A newly opened invitation can inherit a copy of its opener's sessionStorage.
    // Only a reload or back/forward navigation should reclaim that tab's seat.
    let value
    try{value=sessionStorage.getItem(STORAGE)}catch{return null}
    if(!value)return null
    const mode=globalThis.performance?.getEntriesByType?.('navigation')?.[0]?.type
    if(mode==='navigate'){remember('');return null}
    for(let retry=0;retry<2;retry++){
      try{return await enter('poll',{},value)}
      catch(e){
        if(online&&!retry&&!e.status){await new Promise(resolve=>setTimeout(resolve,500));continue}
        remember('')
        announce(onNotice,e.message)
        return null
      }
    }
  }
  async function perform(op,params){
    if(!token||leaving)throw Error('请先加入房间')
    const active=serial
    try{
      const data=await request(op,params)
      if(active!==serial||leaving)return state
      update(data)
      return state
    }catch(e){
      if(e.status===401&&active===serial&&state?.status!=='done')end()
      throw e
    }
  }
  async function leave(){
    if(leaving)return null
    const old=token
    leaving=true
    clearTimeout(timer)
    try{
      if(old)await request('leave',{},old)
    }catch(e){
      // A disconnected client must still be able to return to the lobby.
      if(e.status!==401&&state?.status!=='done')announce(onNotice,'已退出房间，断开连接后席位会自动释放')
    }finally{end()}
    return null
  }
  return {
    enabled,online,invite,inviteSize,get state(){return state},
    create:(profile,size=2,difficulty=1)=>enter('create',{size,difficulty,profile}),
    join:(profile,code,seat)=>enter('join',{profile,code:String(code).trim(),seat}),
    bot:(seat,add=true)=>perform('bot',{seat,add}),
    deploy:(slot,x,z)=>perform('deploy',{slot,x,z,card:state?.match?.players[state.seat]?.hand?.[slot]}),
    start:()=>perform('start'),restore,leave
  }
}
