import {cards,rarity} from './cards.js'
import * as P from './profile.js'
import {createNet} from './net.js'
import {createSound} from './sound.js'
import {createMatch,deploy,tick,forfeit} from './engine.js'
import {arena} from './play.js'
import {showHero} from './preview.js'
import {$,esc,I,art,face,btn,card,coin,diffNames,timeLabel,dateLabel,logo,popup,dismiss,toast,hasPopup} from './ui.js'
let p,storage=true
try{p=P.load()}catch{p=P.fresh();storage=false}
const sound=createSound()
let page='home',filter=-1,width=0,height=0,scale=1,narrow=false,volume=false,imported=null,localRoom=null,busy=false
const net=createNet(onState,msg=>toast(msg,3500))
let battle=null,pause=false,elapsed=0,lastTick=0,doneAt=0
const play=(name,pan)=>sound.play(name,pan)
const uid=()=>Date.now()+'-'+Math.random().toString(36).slice(2)
const commit=()=>{
  try{P.save(p);storage=true}catch{storage=false;toast('浏览器未保存进度，请在存档里导出备份',4200)}
}
function updateStorage(){
 try{
  if(!storage)return
  const fresh=P.load()
  if(fresh.updated>p.updated)p=fresh
 }catch{}
}
function resize(){
  const w=innerWidth,h=innerHeight
  narrow=w/h<1.02
  scale=narrow?Math.min(w/770,h/1040):Math.min(w/1260,h/824)
  width=w/scale;height=h/scale
  document.body.classList.toggle('narrow',narrow)
  document.body.classList.toggle('tall',w/h<.67)
  Object.assign($('game').style,{width:width+'px',height:height+'px',transform:'scale('+scale+')'})
  if(battle)arena.resize(width,height,scale,narrow)
}
function top(){
 const r=P.rank(p)
 return `<header>${btn('profile',`<div class="avatar">${face(p.avatar)}</div><div class="identity"><b>${esc(p.name)}</b><small>${art(3,26)} ${p.cups} <em>${P.titles[r]}</em></small></div>`,'user','玩家档案')}
 <nav>${btn('money',art(7,51)+'<b>'+p.coins.toLocaleString('en-US')+'</b>'+I('plus',23),'fund','金币与商店')}
 ${btn('save',I('save',27),'circle','存档管理')}${btn('music',I(volume?'sound':'mute',26),'circle','音乐与音效')}${btn('settings',I('settings',27),'circle','设置与玩法')}</nav></header>`
}
const sections=[['store','商店',0],['deck','英雄',1],['home','对战',2],['box','宝箱',5],['history','战绩',11]]
function foot(){
 return `<footer><div class="dock">${sections.map(([path,label,icon])=>btn('nav:'+path,art(icon,path==='home'?91:69)+'<b>'+label+'</b>'+(path==='box'&&p.daily!==P.today()?'<sup>免费</sup>':''),'tab '+(page===path?'active':'')+' '+path)).join('')}</div></footer>`
}
function questPanel(){
 const list=P.quests(p)
 return `<aside class="quests"><h3>${art(9,40)}每日任务<small>${list.filter(q=>q.done).length} / 3</small></h3>
 ${list.map(q=>`<div class="quest ${q.done?'done':''}"><div><b>${q.text}</b><span class="qbar"><i style="width:${100*q.progress/q.goal}%"></i></span></div>
 <em>${q.done?'已完成':q.progress+' / '+q.goal}</em>${coin(q.gold)}</div>`).join('')}
 <p>结算时自动领取，次日刷新</p></aside>`
}
function home(){
 const a=P.arenas[p.arena]
 return `${logo}${questPanel()}<div class="launch">${btn('arenas','<i class="arenaDot a'+p.arena+'"></i>竞技场 · '+a.name+I('down',18),'arenaPick')}<div class="chooseDiff">${btn('prev',I('left',20),'','降低难度')}${btn('diff','人机 · '+diffNames[p.difficulty],'diff')}${btn('next',I('left',20),'reverse','提高难度')}</div>
 <div class="actions">${btn('start',I('fight',39)+'开始对战','gold quick')}${btn('rooms',art(8,58)+'对战房间','blue rooms')}</div></div>`
}
const tierFilter=()=>`<div class="filters">${['全部',...rarity,'法术'].map((s,i)=>btn('tier:'+(i-1),s,'chip '+(filter===i-1?'on':''))).join('')}</div>`
function collection(store){
 const list=cards.filter(c=>(filter<0||(filter===4?c.spell:c.rank===filter))&&(!store||!p.levels[c.id]))
 const owned=p.levels.filter(Boolean).length
 const head=store?'英雄商店':'英雄收藏'
 return `<section class="page collection"><div class="row heading"><h2>${head}</h2><span>已收集 ${owned} / ${cards.length}</span>${tierFilter()}</div>
 ${store?'':`<div class="lineup"><div class="lineTitle"><b>出战卡组</b><small>前四张为起手牌</small></div><div class="chosen">${p.deck.map((id,i)=>btn('hero:'+id,face(id)+'<small>'+(i+1)+'</small>','mini r'+cards[id].rank,cards[id].name)).join('')}</div></div>`}
 <div id="grid" class="gallery">${list.map(c=>`<div class="entry">${card(c.id,p.levels[c.id],'hero:'+c.id,store?'sale':'',p.deck.includes(c.id)?'出战':'')}
 ${store?btn('hero:'+c.id,coin(P.prices[c.rank]),'tagprice'):p.levels[c.id]?btn('hero:'+c.id,p.levels[c.id]===10?'已满级':'培养','minor small'):btn('hero:'+c.id,'去解锁','minor small')}</div>`).join('')||'<p class="empty">这里的英雄已全部收集</p>'}</div></section>`
}
function boxes(){
 const free=p.daily!==P.today()
 return `<section class="page vault"><h2>云端宝库</h2><p>重复英雄自动升一级，满级后返还一半商店售价。</p><div class="boxrow">
 ${P.chests.map((c,i)=>`<div class="coffer c${i}"><h3>${c.name}</h3>${btn('odds:'+i,art(i+4,202),'boximg','查看概率')}<strong>${i===2&&p.pity===3?'本次必得传说':c.desc}</strong>
 <span>${i===2?'传说保底进度 '+p.pity+' / 4':i===0?(free?'今日可免费开启一次':'今日免费次数已使用'):'史诗或传说概率 40%'}</span>
 ${btn('askbox:'+i,i===0&&free?'免费开启':coin(c.price)+' 开启','gold')}${btn('odds:'+i,'查看概率','textBtn')}</div>`).join('')}</div></section>`
}
function history(){
 return `<section class="page history"><div class="stats"><h2>对战记录</h2><span>${art(3,43)} ${p.cups} 奖杯</span><span>${p.games} 场</span><span>${p.wins} 胜</span><span>${p.games?Math.round(100*p.wins/p.games):0}% 胜率</span></div>
 <div class="logs">${p.history.map(h=>`<div class="log l${h.result}"><b>${['战败','平局','胜利'][h.result]}</b><div><strong>${esc(h.rival)}</strong><small>${h.size===2?'1 对 1':'2 对 2'}　·　${dateLabel(h.at)}</small></div><span>破塔 ${h.breaks}</span><span>${timeLabel(h.seconds)}</span>${coin(h.gold)}</div>`).join('')||`<div class="empty">${art(11,128)}<p>完成第一场对战后，在这里回看战绩。</p>${btn('start','开始对战','gold')}</div>`}</div></section>`
}
function render(keep=false){
 if(battle)return
 const scroll=keep?$('grid')?.scrollTop||0:0
 document.body.dataset.page=page
 let html=page==='home'?home():page==='box'?boxes():page==='history'?history():page==='waiting'?waiting():collection(page==='store')
 $('main').innerHTML=(page==='waiting'?'':top())+html+(page==='waiting'?'':foot())
 if($('grid'))$('grid').scrollTop=scroll
}
function nav(pageName){
 dismiss();page=pageName;filter=-1;render()
}
function syncView(){commit();dismiss();render(true)}
function hero(id){
 const c=cards[id],lv=p.levels[id],on=p.deck.includes(id),price=P.prices[c.rank],rate=1+.08*Math.max(0,lv-1)
 const next=lv<10&&lv>0
 const power=Math.round(c.atk*rate)
 const numbers=c.spell?`<span>范围 <b>${c.range}</b></span>${id===28?'<span>攻击 <b>+35%</b></span><span>持续 <b>6s</b></span>':
   id===27?`<span>每跳治疗 <b>${power}</b></span><span>持续 <b>4s</b></span>`:`<span>伤害 <b>${power}</b></span><span>对塔 <b>${Math.round(power*(id===25?.35:1))}</b></span>`}`:
   `<span>生命 <b>${Math.round(c.hp*rate)+(id===5?40:0)}${c.count>1?' ×'+c.count:''}</b></span><span>攻击 <b>${power}</b></span><span>间隔 <b>${c.cd}s</b></span>`
 popup('details',c.spell?'法术详情':'英雄详情',`<div class="detailsBody r${c.rank}"><div class="bighead">${face(id)}</div><div><h3>${c.name}</h3><strong>${rarity[c.rank]}　·　${c.role}　·　${c.cost} 能量</strong>
 <div class="lv">${lv?'Lv. '+lv:'未解锁'} ${on?' · 已出战':''}</div></div>${c.spell?'':'<div class="stage" id="stage" aria-hidden="true"></div>'}</div>
 <div class="numbers">${numbers}</div>
 <div class="ability"><b>${c.skill}</b>　${c.desc}</div>
 <p>${next?(c.spell?'升级可增加 8% 法术数值':'升级可增加 8% 基础攻击与生命'):!lv?(c.spell?'购买即可永久解锁这张法术':'购买即可永久解锁这名英雄'):'已达到最高等级'}</p><div class="row">${lv?btn('equip:'+id,on?'调整顺序':'加入卡组','blue')+(next?btn('up:'+id,coin(P.upgradeCost(lv))+' 升级','gold'):''):btn('buy:'+id,coin(price)+' 确认解锁','gold')}</div>`,'dismiss',c.spell?'':'wide')
 if($('stage'))showHero($('stage'),id)
}
function swap(id){
 const on=p.deck.includes(id)
 popup('swap',on?'调整起手顺序':'替换出战英雄',`<p>选择要与「${cards[id].name}」${on?'交换位置':'替换'}的卡牌，前四张为起手牌。</p><div class="pickGrid">${p.deck.map((a,i)=>card(a,p.levels[a],'slot:'+id+':'+i,a===id?'dim':'',i+1)).join('')}</div>`,'hero:'+id,'wide')
}
function chest(id){
 const free=!id&&p.daily!==P.today(),c=P.chests[id]
 const odds=id===2&&p.pity===3?[0,0,0,100]:c.odds
 popup('odds',c.name,`${art(4+id,144)}<p>每次获得 1 名英雄，同一稀有度内等概率抽取。</p>
 <div class="oddsgrid">${odds.map((n,i)=>`<span class="r${i}">${rarity[i]} <b>${n}%</b></span>`).join('')}</div>
 <p>${id===2?'连续 3 次赤焰宝箱未出传说，第 4 次必得。获得传说后重新计数。':'重复英雄升 1 级，达到 10 级后返还半价金币。'}</p>
 ${btn('draw:'+id,free?'免费开启':coin(c.price)+' 确认开启','gold')}`)
}
function reveal(r){
 const id=r.id
 const title=!r.prev?'新英雄加入':r.refund?'满级返还 '+r.refund+' 金币':'英雄提升至 Lv. '+p.levels[id]
 popup('reveal',title,`<div class="revealCard"><div class="boxburst">${art(4+r.tier,205)}</div>${card(id,p.levels[id],'hero:'+id)}</div><p>${rarity[cards[id].rank]} · ${cards[id].name}　${cards[id].skill}</p><div class="row">${btn('dismiss','收下','minor')}${btn('hero:'+id,'查看英雄','gold')}</div>`)
 play('merge')
}
function profile(){
 popup('profile','玩家档案',`<label class="fieldLabel">昵称<input id="name" maxlength="12" value="${esc(p.name)}"></label>
 <h3>选择已解锁英雄作为头像</h3><div class="avatarList">${cards.filter(c=>p.levels[c.id]&&!c.spell).map(c=>btn('avatar:'+c.id,face(c.id),'mini r'+c.rank+(p.avatar===c.id?' selected':''),c.name)).join('')}</div>
 ${btn('applyname','保存档案','gold')}`)
}
function saves(){
 popup('saves','游戏存档',`<div class="summary">${art(11,90)}<div><h3>${esc(p.name)}</h3><p>${p.coins} 金币　·　${p.levels.filter(Boolean).length} 名英雄　·　${p.games} 场</p></div></div>
 <p>${storage?'进度已自动保存在当前浏览器。':'本地保存不可用，请导出文件备份。'}每次结算、购买、升级和换卡都会更新存档。</p>
 <p>离线文件、联机地址和不同设备各有独立存档。切换前先导出，再在新页面导入。存档不含未结束的战斗。</p>
 <div class="row">${btn('import','导入存档','blue')}${btn('export','导出存档','gold')}</div>`)
}
function exportSave(){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:'application/json'}))
 link.download='云桥战纪2-存档-'+P.today()+'.json'
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000)
}
$('file').onchange=async e=>{
 const f=e.target.files[0];e.target.value=''
 if(!f)return
 try{
  if(f.size>150000)throw Error()
  imported=P.clean(JSON.parse(await f.text()))
  popup('import','载入存档？',`<h3>${esc(imported.name)}</h3><p>${imported.coins} 金币 · ${imported.levels.filter(Boolean).length} 名英雄 · ${imported.games} 场</p><p>导入将覆盖本页当前进度。需要保留当前进度，可先导出一份备份。</p><div class="row">${btn('export','先备份','blue')}${btn('confirmload','确认载入','gold')}</div>`,'save')
 }catch{toast('存档格式无效，原进度已保留')}
}
function settings(){
 popup('settings','设置与玩法',`<div class="instructions">
 <h3>守住主塔，随时出牌</h3><p>你在下方。点一张手牌，再点河流下方的草地。也可以直接拖放。英雄会自动过桥作战，每次出牌都会从 8 张卡组中补一张新牌。</p>
 <h3>争夺两座桥</h3><p>能量持续恢复，上限 10。每局 90 秒，最后 30 秒双倍回能。先击破敌方主塔获胜。时间到时塔数更多的一方获胜；塔数相同进入 60 秒加时赛，三倍回能，先拆掉一座塔就赢。</p>
 <h3>法术卡</h3><p>法术卡紫色边框，可以放在战场任意位置，包括敌方半场。流星砸塔、冰封定身、泉水回血、战鼓加速，留着关键时刻用。</p>
 <h3>竞技场与每日任务</h3><p>奖杯达到 100 / 200 / 300 解锁霜晶雪港、熔岩火港、星夜樱港，在大厅切换。每天三个任务，完成后结算时自动发金币。</p>
 <h3>获得金币，培养英雄</h3><p>击败人机可得 100 / 150 / 210 金币，每多拆一座塔另加 15。升级、解锁和抽宝箱仅消耗游戏金币。点击左上角头像可以改名。</p>
 <p>数字 1–4 选牌　·　空格暂停单机战斗　·　M 声音</p></div>
 <div class="row">${btn('music',I(volume?'sound':'mute')+(volume?'声音已开':'声音已关'),'minor')}${btn('save','存档管理','blue')}</div>`,'dismiss','wide')
}
function difficulty(){
 popup('difficulty','人机难度',`<p>胜利可获得基础赏金，每击破一座塔再加 15 金币。</p><div class="opts">${diffNames.map((name,i)=>btn('difficulty:'+i,name+coin(P.rewards[i]),'minor '+(i===p.difficulty?'on':''))).join('')}</div>`)
}
function roomMenu(){
 const mode=net.online?'在线对战':net.enabled?'局域网对战':'本机对战'
 const hint=net.online?'建房后发送邀请链接，好友点开就能加入。':net.enabled?'同一局域网的好友可以用房间号或链接加入。':'可添加电脑。邀请真人请使用联机入口。'
 popup('roomsDialog','对战房间',`<div class="roomBanner">${art(8,98)}<div><h3>${mode}</h3><p>${hint}</p></div></div>
 <div class="row">${btn('size:2','1 对 1','chip on')}${btn('size:4','2 对 2','chip')}</div>
 <h3>电脑难度</h3><div class="row">${diffNames.map((v,i)=>btn('botlevel:'+i,v,'chip '+(i===p.difficulty?'on':''))).join('')}</div>
 <div class="row roomgo">${btn('join',net.enabled?'加入房间':'如何联机','blue')}${btn('create','创建房间','gold')}</div>
 ${net.online?btn('localRoom','只和电脑玩，创建本机房间','textBtn'):''}`)
}
function join(invited=false){
 if(!net.enabled){
  popup('guide','邀请好友联机',`<div class="instructions"><p>1. 在游戏目录里双击 <b>启动联机.command</b>，保留打开的终端窗口。</p><p>2. 在新打开的游戏中创建房间，复制邀请链接。让同一局域网的好友打开链接，点「加入房间」。</p><p>3. 从离线版切换时可先导出存档，再在联机页面导入。</p></div><div class="row">${btn('rooms','返回房间','minor')}${btn('export','导出存档','gold')}</div>`,'rooms')
  return
 }
 const onlineInvite=invited&&net.online
 const size=onlineInvite?net.inviteSize:null
 const mode=size===2?'1 对 1':size===4?'2 对 2':'在线对战'
 const entry=onlineInvite?`<div class="roomBanner">${art(8,98)}<div><h3>${mode} · 房间号</h3><input aria-label="房间号" readonly id="code" value="${esc(net.invite)}"></div></div>`:
  `<label class="fieldLabel">房间号<input id="code" inputmode="numeric" autocomplete="off" placeholder="六位数字" maxlength="6" value="${invited?esc(net.invite):''}"></label>`
 const extra=size===2?'':'<option value="2">苍蓝队 · 二席（2 对 2）</option><option value="3">赤焰队 · 二席（2 对 2）</option>'
 popup('join',onlineInvite?'收到对战邀请':'加入对战房间',`${entry}
 <label class="fieldLabel">座位<select id="preferred"><option value="">自动选择空位</option><option value="1">赤焰队 · 一席</option>${extra}</select></label>
 <p>以 <b>${esc(p.name)}</b> 的身份加入，等待房主开战。</p>
 ${btn('joinNow','加入房间','gold')}`,invited?'dismiss':'rooms')
}
function invitePanel(state,host){
 if(localRoom)return net.online?'<p>本机练习房只可添加电脑。邀请好友请创建在线房间。</p>':'<p>本机模式 · 邀请真人请用「启动联机.command」打开游戏。</p>'
 const full=state.players.every(Boolean)
 const tip=!full?'为好友留出空位，把邀请链接发给他们。':host&&state.players.some(u=>u.bot)?'席位已满。还想邀请好友？移除一名电脑即可。':'席位已满，准备开战。'
 const share=net.online&&navigator.share?btn('share','分享','minor small'):''
 return `${net.online?`<p class="inviteTip">${tip}</p>`:''}
 <div class="share"><input id="inviteURL" aria-label="邀请链接" readonly value="${esc(state.url)}">${btn('copy',net.online?'复制邀请链接':'复制邀请','minor small')}${share}</div>`
}
function waiting(){
 const state=localRoom||net.state
 if(!state)return ''
 const host=state.seat===0
 const entry=i=>{
  const u=state.players[i]
  return `<div class="seat">${u?`<div class="mini">${face(u.avatar??0)}</div><div><b>${esc(u.name)}</b><small>${u.bot?'电脑 · '+diffNames[state.difficulty]:i===state.seat?'你'+(!i?' · 房主':''):i===0?'房主':'已就绪'}</small></div>${host&&u.bot?btn('remove:'+i,I('close',19),'remove','移除电脑'):''}`:`<div class="vacancy">${I('plus',29)}</div><span>${localRoom?'空位':'等待玩家'}</span>${host?btn('add:'+i,'加电脑','minor small'):''}`}</div>`
 }
 return `<section class="page waiting"><div class="heading row"><h2>${state.size/2} 对 ${state.size/2} · ${localRoom?'本机房间':'房间 '+state.code}</h2>${btn('exitroom',host?'解散房间':'退出房间','minor')}</div>
 <div class="teams">${[0,1].map(side=>`<div class="line side${side}"><h3>${side?'赤焰队':'苍蓝队'}</h3>${entry(side)}${state.size===4?entry(side+2):''}</div>`).join('')}</div>
 ${invitePanel(state,host)}
 <div class="row">${host?(!state.players.every(Boolean)?btn('fill','电脑补齐','blue'):'')+btn('startRoom','开始对战','gold'):'等待房主开始对战'}</div></section>`
}
function onState(state){
 if(!state){
  if(battle?.network&&!battle.leaving){closeBattle();toast('房间已关闭');return}
  if(page==='waiting')nav('home')
  return
 }
 if(state.status==='waiting'){
  dismiss();page='waiting';render();return
 }
 if(!battle)enterBattle(state.match,state.seat,state.id,true,state.difficulty,state.players)
 else if(battle.network&&battle.id===state.id)battle.m=state.match
 if(state.status==='done'&&battle&&!battle.leaving)credit()
}
async function setBot(i,add){
 if(localRoom){localRoom.players[i]=add?P.computer(i,localRoom.difficulty):null;render()}
 else await net.bot(i,add)
}
async function inviteFriend(share){
 const input=$('inviteURL')
 if(!input||!input.value)throw Error('房间已关闭')
 const url=input.value
 if(share&&navigator.share){
  try{
   await navigator.share({title:'云桥战纪 · 对战邀请',text:'来云桥战纪和我对战吧！',url})
   return
  }catch(e){if(e.name==='AbortError')return}
 }
 try{await navigator.clipboard.writeText(url)}
 catch{
  const current=$('inviteURL')
  if(!current||current.value!==url)return
  current.focus();current.select();current.setSelectionRange(0,url.length)
  let copied=false
  try{copied=document.execCommand('copy')}catch{}
  if(!copied){toast('请手动复制已选中的邀请链接',4000);return}
 }
 toast('已复制邀请链接')
}
async function roomAction(a,i){
 if(a==='create'||a==='localRoom'){
  const size=Number($('sheet').querySelector('[data-a^="size:"].on').dataset.a.split(':')[1])
  const d=Number($('sheet').querySelector('[data-a^="botlevel:"].on').dataset.a.split(':')[1])
  if(a==='create'&&net.enabled)await compat(()=>net.create(roomLineup(),size,d))
  else{localRoom={size,seat:0,difficulty:d,players:[P.lineup(p),...Array(size-1).fill(null)]};nav('waiting')}
 }
 if(a==='joinNow'){
  const code=$('code').value.trim()
  if(!/^\d{6}$/.test(code))throw Error('请输入六位房间号')
  await compat(()=>net.join(roomLineup(),code,$('preferred').value?Number($('preferred').value):undefined))
 }
 if(a==='exitroom'){
  if(localRoom){localRoom=null;nav('home')}else await net.leave()
 }
 if(a==='add'||a==='remove')await setBot(i,a==='add')
 if(a==='fill')for(let j=1;j<(localRoom||net.state).size;j++){
  if(!(localRoom||net.state).players[j])await setBot(j,true)
 }
 if(a==='startRoom'){
  const state=localRoom||net.state
  if(state.players.some(x=>!x))throw Error('请等玩家加入，或用电脑补齐空位')
  if(localRoom){const r=localRoom;localRoom=null;localMatch(r.players,r.difficulty)}
  else await net.start()
 }
 if(a==='copy'||a==='share')await inviteFriend(a==='share')
}

// A 2.0 room service knows only the first 20 heroes. Send a lineup it accepts and
// explain the refusal when the deck holds newer cards.
function roomLineup(){
 const l=P.lineup(p)
 if(net.online&&P.legacy(p))l.levels=l.levels.slice(0,20)
 return l
}
async function compat(go){
 try{return await go()}
 catch(e){
  if(net.online&&!P.legacy(p)&&/英雄|头像|等级/.test(e.message||''))throw Error('在线房间服务尚未升级到 2.1，暂不认识新英雄和法术。请先把它们移出卡组（头像也换成老英雄），或改用本机房间')
  throw e
 }
}
function arenaMenu(){
 popup('arenaMenu','选择竞技场',`<p>奖杯越多，解锁的竞技场越多。只改变场景外观，不影响对战规则。</p><div class="arenaGrid">${P.arenas.map((a,i)=>{
  const open=P.arenaOpen(p,i)
  return btn(open?'arena:'+i:'dismiss',`<i class="arenaArt a${i}"></i><b>${a.name}</b><small>${open?a.desc:art(3,24)+' '+a.cups+' 奖杯解锁'}</small>`,'arenaCard'+(p.arena===i?' on':'')+(open?'':' shut'))
 }).join('')}</div>`,'dismiss','wide')
}
function localMatch(players,d){
 const match=createMatch(players,d,Math.random()*4294967296>>>0)
 enterBattle(match,0,uid(),false,d,players)
}
function quick(){localMatch([P.lineup(p),P.computer(1,p.difficulty)],p.difficulty)}
function enterBattle(m,seat,id,network,d,roster){
 dismiss();$('toast').className=''
 page='battle';document.body.dataset.page=page
 $('main').innerHTML='';$('fight').hidden=false
 battle={m,seat,id,network,d,roster,theme:p.arena}
 pause=false;doneAt=0;elapsed=0;lastTick=performance.now()
 arena.volume(volume);arena.start(battle,drop,play)
 resize()
 sound.battle(true);play('start')
 battle.raf=requestAnimationFrame(frame)
}
async function drop(slot,x,z){
 const fight=battle
 if(!fight||fight.m.done||pause||hasPopup())return
 if(fight.network)await net.deploy(slot,x,z)
 else if(!deploy(fight.m,fight.seat,slot,x,z)){
   const full=fight.m.units.filter(u=>u.seat===fight.seat).length>=12
   throw Error(full?'场上已有 12 名英雄':'请选择己方草地上的空位')
 }
}
function frame(now){
 if(!battle||battle.settled)return
 const dt=Math.min(.35,(now-lastTick)/1000);lastTick=now
 const {network,m}=battle
 if(!network&&!pause&&!m.done){
   elapsed+=dt
   while(elapsed>=.05&&!m.done){elapsed-=.05;tick(m)}
 }
 if(!pause||network)arena.render(dt)
 if(m.done){
   if(!doneAt){credit();doneAt=now}
   if(now-doneAt>860){settle();return}
 }
 battle.raf=requestAnimationFrame(frame)
}
function credit(quit=false){
 if(!battle||battle.reward||(!battle.m.done&&!quit))return
 updateStorage()
 const {id,m,seat,d}=battle
 battle.reward=P.reward(p,id,m,seat,d,quit)
 commit()
}
function settle(quit=false){
 if(!battle||battle.settled)return
 battle.settled=true
 const {d,network}=battle
 credit(quit)
 const r=battle.reward
 sound.battle(false)
 const won=r.result===2
 play(won?'victory':'defeat')
 popup('result',won?'云桥大捷':r.result?'势均力敌':'惜败云桥',`${art(won?3:2,124)}
 <p>${quit?'已认输':timeLabel(r.seconds)+' · 击破 '+r.breaks+' 座塔'}　对手　${esc(r.rival)}</p>
 <div class="prize">${art(10,68)} +${r.gold} 金币 ${won?'　'+art(3,43)+' +'+[12,20,30][d]:''}</div>
 ${r.quest?`<div class="prize questPrize">${art(9,44)} 每日任务完成 +${r.quest} 金币</div>`:''}
 <p>当前金币 ${p.coins}　·　${storage?'进度已保存':'请导出存档'}</p>
 <div class="row">${btn('home','返回大厅','minor')}${btn('loot','去开宝箱','blue')}${network?'':btn('again','再来一局','gold')}</div>`,null,'wide')
}
function closeBattle(){
 cancelAnimationFrame(battle?.raf);battle=null;pause=false;arena.stop()
 $('fight').hidden=true;sound.battle(false);nav('home')
}
function pauseLocal(){
 if(!battle||battle.network||battle.settled||battle.m.done)return
 pause=true
 popup('pause','已暂停',`<div class="row">${btn('quit','认输','minor')}${btn('resume','继续战斗','gold')}</div>`,'resume')
}
async function gameAction(a,i){
 if(a==='play'){arena.pick(i);return}
 if(a==='pause'){pauseLocal();return}
 if(a==='resume'){dismiss();pause=false;lastTick=performance.now();return}
 if(a==='quit'&&battle&&!battle.m.done){
   pause=!battle.network
   popup('quit','确认认输？',`<p>${battle.network?'联机战斗仍在继续。退出将判定全队失败。':'本次对局将记为失败，无法获得金币。'}</p><div class="row">${btn('resume','继续战斗','blue')}${btn('yesquit','确认认输','minor')}</div>`,'resume')
 }
 if(a==='yesquit'&&battle&&!battle.settled){
  const current=battle
  if(!current.m.done){
   if(current.network){current.leaving=true;await net.leave()}
   else forfeit(current.m,0)
   if(current===battle)settle(true)
  }else settle()
 }
 if(['home','again','loot'].includes(a)&&battle?.settled){
  const prev=battle;const online=prev.network
  if(net.state){prev.leaving=true;await net.leave()}
  closeBattle()
  if(a==='loot')nav('box')
  if(a==='again'&&!online)localMatch(prev.roster,prev.d)
 }
}
async function action(code){
 const [a,value,second]=code.split(':'),i=Number(value)
 if(a==='music'){
  volume=sound.enable(!volume)
  if(!battle){render(true);if($('sheet').classList.contains('settings'))settings()}
  else arena.volume(volume)
  if(volume)play('open')
  return
 }
 if(battle)return gameAction(a,i)
 if(a==='dismiss'){dismiss();return}
 if(a==='nav'){play('select');nav(value);return}
 if(a==='settings'){settings();return}
 if(a==='money'){nav('store');return}
 if(a==='profile'){profile();return}
 if(a==='avatar'){
    $('sheet').querySelector('.selected')?.classList.remove('selected')
    $('sheet').querySelector('[data-a="avatar:'+i+'"]').classList.add('selected')
    return
 }
 if(a==='applyname'){
    const name=$('name').value.replace(/[<>&"'\x00-\x1f]/g,'').trim()
    if(!name)throw Error('请输入昵称')
    p.name=name;p.avatar=Number($('sheet').querySelector('.selected').dataset.a.split(':')[1])
    syncView();return
 }
 if(a==='save'){saves();return}
 if(a==='import'){$('file').click();return}
 if(a==='export'){exportSave();return}
 if(a==='confirmload'&&imported){p=imported;imported=null;commit();nav('home');toast('存档已载入');return}
 if(a==='prev'||a==='next'||a==='difficulty'){
   p.difficulty=a==='difficulty'?i:(p.difficulty+(a==='prev'?2:1))%3
   play('select');syncView();return
 }
 if(a==='diff'){difficulty();return}
 if(a==='arenas'){arenaMenu();return}
 if(a==='arena'){if(P.arenaOpen(p,i)){p.arena=i;play('select');syncView()}return}
 if(a==='start'){quick();return}
 if(a==='tier'){filter=i;render();return}
 if(a==='hero'){play('open');hero(i);return}
 if(a==='buy'){P.buy(p,i);play('merge');syncView();hero(i);toast('已解锁 '+cards[i].name);return}
 if(a==='up'){P.improve(p,i);syncView();hero(i);play('merge');toast(cards[i].name+' 已升到 '+p.levels[i]+' 级');return}
 if(a==='equip'){swap(i);return}
 if(a==='slot'){P.equip(p,i,Number(second));syncView();nav('deck');play('place');return}
 if(a==='askbox'||a==='odds'){chest(i);return}
 if(a==='draw'){const gain=P.draw(p,i,i===0&&p.daily!==P.today());syncView();reveal(gain);return}
 if(a==='rooms'){roomMenu();return}
 if(a==='join'){join();return}
 if(a==='botlevel'||a==='size'){
  $('sheet').querySelectorAll('[data-a^="'+a+':"]').forEach(el=>el.classList.toggle('on',el.dataset.a===code));return
 }
 await roomAction(a,i)
}
async function handle(code){
 if(!code||busy)return
 const a=code.split(':')[0]
 const guarded=['joinNow','create','startRoom','add','remove','fill','exitroom','yesquit','home','again','loot'].includes(a)
 const label=net.enabled&&!localRoom&&({joinNow:'正在加入…',create:'正在建房…',startRoom:'准备开战…',fill:'正在补齐…',exitroom:'正在退出…'})[a]
 const button=label&&document.querySelector('[data-a="'+a+'"]')
 const previous=button&&button.textContent
 try{
  if(guarded)busy=true
  if(button){button.textContent=label;button.disabled=true;button.setAttribute('aria-busy','true')}
  await action(code)
 }
 catch(e){toast(e.message||'请稍后再试',guarded?3900:2150)}
 finally{
  if(guarded)busy=false
  if(button&&button.isConnected){
   button.textContent=previous;button.disabled=false;button.removeAttribute('aria-busy')
  }
 }
}
function back(){
 if(hasPopup())handle($('sheet').querySelector('.x')?.dataset.a)
 else if(battle){if(arena.selection()!=null)arena.pick(null);else handle(battle.network?'quit':'pause')}
 else if(page!=='waiting')nav('home')
}
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-a]')
 if(el){handle(el.dataset.a);return}
 if(e.target===$('sheet'))back()
})
document.addEventListener('keydown',e=>{
 if(e.repeat||e.ctrlKey||e.altKey||e.metaKey)return
 if(e.key==='Escape'){back();return}
 if(e.key==='Enter'&&e.target.id==='code'&&!e.isComposing){e.preventDefault();handle('joinNow');return}
 if(e.target.matches('input,select'))return
 if(e.code==='Space'&&battle&&!battle.network&&!battle.settled){e.preventDefault();if(pause)handle('resume');else handle('pause');return}
 if(hasPopup())return
 if(e.key.toLowerCase()==='m')handle('music')
 if(battle&&/^[1-4]$/.test(e.key))arena.pick(+e.key-1)
})
window.addEventListener('resize',resize)
document.addEventListener('visibilitychange',()=>{if(document.hidden&&battle&&!battle.network&&!battle.settled&&!pause)pauseLocal()})
window.addEventListener('storage',e=>{
 if(e.key!==P.KEY||battle||page==='waiting')return
 updateStorage()
 if($('sheet').matches('.roomsDialog,.join'))return
 dismiss();render(true)
})
async function init(){
 document.documentElement.style.setProperty('--faces','url("'+$('faces').src+'")')
 document.documentElement.style.setProperty('--faces2','url("'+$('faces2').src+'")')
 if(storage)try{if(!localStorage.getItem(P.KEY))commit()}catch{storage=false}
 resize();render()
 // Reclaim only an existing seat on reload. Opening an invitation never claims one.
 busy=true
 try{await net.restore()}finally{busy=false}
 if(net.invite){
  if(!net.state)join(true)
  // Keep the code in the dialog, not in the URL used by refresh or bookmarks.
  try{
   const url=new URL(location.href)
   url.searchParams.delete('room');url.searchParams.delete('size')
   window.history.replaceState(window.history.state,'',url)
  }catch{}
 }
 if(!storage)toast('本地存储不可用，请导出存档',4000)
}
init().catch(e=>toast(e.message))

