import * as R from './rules.js'
import * as V from './view.js'
import {icon as I,crest} from './icons.js'
import {createSound} from './sound.js'
const $=id=>document.getElementById(id)
const read=(p,fallback)=>{try{return JSON.parse(localStorage.getItem('cloudbridge1.'+p))??fallback}catch{return fallback}}
const write=(p,v)=>{try{localStorage.setItem('cloudbridge1.'+p,JSON.stringify(v));return true}catch{return false}}
let brain=read('ai',{}),record=read('record',[0,0,0])
let storageOK=true
let g=read('run',null),b=null,choice=null,screen='',sounding=false,speed=1,freeze=false,finished=0,acc=0
let needsFrame=true,noteTimer,scale,W,H,drag=null,hoverTimer,lastTick
if(!g||g.v!==1||!g.teams||g.phase==='over')g=R.newGame('solo',1,undefined,brain)
if(g.mode==='duel'&&['plan','boon'].includes(g.phase)){
  g.pending=g.phase;g.phase='pass'
}
const sound=createSound(),play=(...args)=>sound.play(...args)
const camp=s=>g.mode==='solo'?(s?'赤焰军':'我方'):(s?'红方':'蓝方')
const difficulty=['初试','标准','挑战']
const active=()=>g.teams[g.turn], canPlan=()=>!screen&&g.phase==='plan'
const save=()=>{storageOK=write('run',g)}
const el=(cls,text='')=>`<span class="${cls}">${text}</span>`
const btn=(act,txt,cls='',title='')=>`<button data-a="${act}" class="${cls}" ${title?'title="'+title+'" aria-label="'+title+'"':''}>${txt}</button>`
const portrait=id=>`<div class="portrait" style="background-position:${id%5*25}% ${Math.floor(id/5)*100/3}%"></div>`
const towerHealth=()=>g.towers.map((t,s)=>t.map((hp,l)=>b?.towers.find(u=>u.side===s&&u.lane===l)?.hp??hp))
function notify(text){
  const e=$('message');e.innerHTML=text;e.className='show'
  clearTimeout(noteTimer);noteTimer=setTimeout(()=>e.className='',1800)
}
function resize(){
  needsFrame=true
  let w=innerWidth,h=innerHeight
  const small=w/h<1.1
  scale=small?Math.min(w/785,h/1030):Math.min(w/1280,h/830)
  W=w/scale;H=h/scale
  Object.assign($('game').style,{width:W+'px',height:H+'px',transform:'scale('+scale+')'})
  document.body.classList.toggle('vertical',small)
  V.size(W,H,scale,small)
  $('targets').innerHTML=''
  board();hideTip()
}
function scoreboard(){
  const team=(s)=>`<div class="team s${s}"><b>${camp(s)}</b><span class="tally" id="tally${s}">${towerHealth()[s].map(v=>el(v?'lit':'dim',I('tower',27))).join('')}</span></div>`
  return `${team(0)}<div id="round"><div>第 <strong>${g.round}</strong> <i>/ ${R.LIMIT}</i> 回合</div><small>${b?'交 战 中':g.phase==='over'?'终 局':g.phase==='boon'?'选 择 祝 福':g.mode==='duel'?camp(g.turn)+'布阵':'布 阵 中'}</small></div>${team(1)}`
}
function header(){
  $('head').innerHTML=`<div class="identity">${crest}<div><h1>云桥战纪</h1>${btn('mode',(g.mode==='solo'?'单人冒险 · '+difficulty[g.difficulty]:'同屏双人')+I('down',16),'mode')}</div></div>
   <div class="score">${scoreboard()}</div>
   <nav>${btn('book',I('book',27),'tool','英雄图鉴')}${btn('sound',I(sounding?'sound':'mute',27),'tool','声音开关')}${btn('help',I('help',26),'tool','玩法说明')}${btn('settings',I('settings',27),'tool','游戏设置')}</nav>`
}
function board(){
  const target=$('targets');target.innerHTML=''
  const pos=(className,x,z,child,attrs={},y=0)=>{
    const e=document.createElement(attrs.action?'button':'div')
    e.className=className;e.innerHTML=child
    if(attrs.id)e.id=attrs.id
    if(attrs.action)e.dataset.a=attrs.action
    if(attrs.slot!=null)e.dataset.slot=attrs.slot
    if(attrs.label)e.setAttribute('aria-label',attrs.label)
    if(attrs.hero!=null)e.dataset.hero=attrs.hero
    if(attrs.side!=null)e.dataset.side=attrs.side
    V.pin(e,x,z,y);target.appendChild(e)
    return e
  }
  const open=R.lanes(g)
  towerHealth().forEach((ts,s)=>ts.forEach((hp,l)=>{
    const x=R.towerX(s),z=R.zOf(l)
    pos('towerbar s'+s+(hp?'':' gone'),x+(s?1:-1)*1.36,z-.32,`<i style="width:${hp}%"></i><b>${hp||'破'}</b>`,{id:'tower'+(s*3+l)},.36)
    if(s===0&&!open.includes(l))pos('closed',0,z,'已破')
    if(b||g.phase==='pass'||g.phase==='over')return
    if(g.mode==='duel'&&g.turn!==s)return
    if(!open.includes(l))return
    for(const k of [0,1]){
      const i=l*2+k,x=R.xOf(s,i),item=g.teams[s].slots[i]
      const here=s===g.turn
      if(!item&&!here)continue
      const spotlight=here&&choice!=null&&(!item||choice.from!=null)
      const marker=here&&choice?.from===i
      const desc=camp(s)+R.names[l]+(k?'后排':'前排')
      const content=item?`<span class="foot"></span>${R.level(g,s,item.id)>1?'<span class="lv">'+I('star',15)+R.level(g,s,item.id)+'</span>':''}`:`<span class="ring">${I('plus',26)}</span>`
      pos('slot s'+s+(item?' taken':' empty')+(spotlight?' ready':'')+(marker?' marker':''),x,z,content,
        {action:here?'spot-'+i:'inspect-'+item?.id,slot:here?i:undefined,label:desc+(item?R.cards[item.id].name:'空位'),hero:item?.id,side:s})
    }
  }))
}
const badge=(id,s=g.turn)=>`<span class="cost">${R.cards[id].cost}</span>${R.level(g,s,id)>1?el('clv',I('star',15)+R.level(g,s,id)):''}`
function card(id,i,detail=false){
  const v=R.cards[id],t=active(),used=!detail&&R.used(t,i)
  const disabled=!detail&&!used&&v.cost>R.energy(g)
  return `<button class="card r${v.rank} ${choice?.idx===i&&!detail?'picked':''} ${used?'played':''} ${disabled?'poor':''}" data-a="${detail?'inspect-'+id:'card-'+i}" ${detail?'':'data-index="'+i+'"'} data-hero="${id}" aria-label="${v.name} · ${v.cost} 能量 · ${v.role}">
  <div class="frame">${portrait(id)}<div class="caption"><b>${v.name}</b><span>${v.role}</span></div></div>${badge(id)}${used?el('deployed','已上阵'):''}</button>`
}
function hint(){
  if(choice?.from!=null){
    const item=active().slots[choice.from]
    return `${I('cursor',19)} ${R.cards[item.id].name} · 点阵位移动或交换 ${item.idx>=0?btn('recall','撤回','tiny'):''}${btn('cancel',I('close',16),'tiny')}`
  }
  if(choice?.idx!=null){
    const c=R.cards[active().hand[choice.idx]]
    return `${I('cursor',19)} <b>${c.name}</b> ${c.skill} · ${c.desc} ${btn('cancel',I('close',16),'tiny')}`
  }
  if(R.energy(g)===0||!active().slots.some((u,i)=>!u&&R.lanes(g).includes(i>>1)))return '阵容就绪 · 可以开战，也可点棋偶调整站位'
  if(g.round>1)return '点选或拖动手牌上阵 · 点棋偶调整站位'
  return `${I('cursor',21)} 选牌放入${g.turn?'红':'蓝'}色阵位，先破两塔获胜`
}
function tray(){
  const t=active(),swap=R.swapsLeft(g),on=g.turn
  if(b){battleTray();return}
  if(g.phase!=='plan'){$('tray').innerHTML='';return}
  let mana=R.energy(g),max=R.budget(g,on)
  $('tray').innerHTML=`<div class="bed"></div><div class="deck">
    <div class="reserve">
      <div class="energy"><i>${I('bolt',32)}</i><span>能量</span><strong>${mana}</strong><small>/ ${max}</small></div>
      <div class="pips">${Array.from({length:max},(_,i)=>el(i<mana?'active':'')).join('')}</div>
      ${btn('reroll',I('refresh',21)+' 换牌 <small>×'+swap+'</small>','minor '+(swap===0?'faint':''),'免费替换未上阵的手牌')}
    </div>
    <div class="hand">${t.hand.map((id,i)=>card(id,i)).join('')}</div>
    <div class="actions">${btn('auto',I('auto',22)+'自动布阵','minor')}${btn('go',I('fight',28)+(g.mode==='duel'&&!on?'锁定阵容':'开始战斗'),'gold go')}</div>
    <div class="hint">${hint()}</div>
    ${g.buffs[on].length?btn('boost',I('star',20)+' 祝福 ×'+g.buffs[on].length,'blessBtn'):''}</div>`
}
function battleTray(){
  $('tray').innerHTML=`<div class="bed"></div><div class="live">
   <div class="clock">${I('clock',34)} <b id="timer">${Math.max(0,Math.ceil(R.DURATION-b.time))}</b><span>秒</span></div>
   <div class="laneStats">${[0,1,2].map((l)=>`<div><small>${R.names[l]} · 塔耐久</small><div><b id="blue${l}"></b> ${I('tower',24)} <b id="red${l}"></b></div></div>`).join('')}</div>
   <div class="speeds">${btn('pause',I(freeze?'play':'pause',20)+(freeze?'继续':'暂停'),'minor')}${btn('speed','×'+speed+' 倍速','minor')}</div>
   </div>`
  refreshLive()
}
function refreshLive(){
  if(!$('timer'))return
  const update=(id,x)=>{if($(id).textContent!==String(x))$(id).textContent=x}
  update('timer',Math.max(0,Math.ceil(R.DURATION-b.time)))
  towerHealth().forEach((ts,s)=>ts.forEach((hp,l)=>{
    update((s?'red':'blue')+l,hp)
    $('tally'+s).children[l].className=hp?'lit':'dim'
  }))
}
function repaint(reset=false){
  needsFrame=true
  hideTip()
  header();board();tray();V.sync(g,b,reset)
  save()
}
function hideTip(){
  clearTimeout(hoverTimer);$('tips').innerHTML=''
}
function profile(id,s=g.turn){
  const i=g.teams[s].slots.findIndex(u=>u?.id===id)
  const paired=i>=0&&!!g.teams[s].slots[i^1]
  const c=R.cards[id],l=R.level(g,s,id),stats=R.stats(g,s,id,paired)
  const ally=paired?g.teams[s].slots[i^1]?.id:undefined
  if(ally===9)stats.hp=Math.round(stats.hp*1.25)
  if(ally===14||id===14)stats.atk=Math.round(stats.atk*1.18)
  return `<div class="profile r${c.rank}"><div class="thumb">${portrait(id)}</div><div class="heroTitle"><h3>${c.name} ${el('level','Lv.'+l)}</h3><div>${R.rarity[c.rank]}　${c.role}　${c.range>2?'远程':'近战'}</div></div>
  <div class="props"><span>生命 <b>${stats.hp}</b></span><span>攻击 <b>${stats.atk}</b></span><span>间隔 <b>${Number(stats.cd.toFixed(2))}s</b></span></div>
  <p><b>${c.skill}</b>　${c.desc}</p></div>`
}
function showTip(btn){
  if(!btn.isConnected||drag||screen||b||g.phase!=='plan')return
  const c=btn.dataset.hero;if(!c)return
  const t=$('tips')
  t.innerHTML=profile(+c,+(btn.dataset.side??g.turn))
  const r=btn.getBoundingClientRect(),pos=r.left/scale+r.width/scale/2
  let top=r.top/scale-t.offsetHeight-14
  if(top<110)top=r.bottom/scale+12
  Object.assign(t.style,{top:top+'px',left:Math.max(12,Math.min(W-t.offsetWidth-12,pos-t.offsetWidth/2))+'px'})
}

function close(){
  $('modal').innerHTML='';screen='';$('modal').className=''
  for(let id of ['head','tray','targets'])$(id).inert=false
}
function dialog(tag,title,html,back='close',cls=''){
  hideTip();$('message').className='';screen=tag
  for(let id of ['head','tray','targets'])$(id).inert=true
  $('modal').className='open '+tag
  $('modal').innerHTML=`<section role="dialog" aria-modal="true" aria-label="${title}" class="panel ${cls}">
   ${back?btn(back,I(back==='close'?'close':'left',23),'x','返回'):''}
   <h2>${title}</h2>${html}</section>`
  $('modal').scrollTop=0
  $('modal').querySelector('.panel').scrollTop=0
}
function summary(){
  const loss=g.history.at(-1)
  if(!loss)return ''
  return `<p class="recap">上回合　${camp(0)}塔损 <b>${R.total(loss[0])}</b>　·　${camp(1)}塔损 <b>${R.total(loss[1])}</b></p>`
}
function required(){
  if(g.phase==='boon'){
    const list=active().offers||g.offers
    dialog('boon','第 '+g.round+' 回合 · '+(g.mode==='duel'?camp(g.turn):'云端')+'祝福',summary()+`<div class="boons">${list.map(i=>btn('boon-'+i,`<i>${I(R.buffs[i][2],46)}</i><b>${R.buffs[i][0]}</b><span>${R.buffs[i][1]}</span>`,'gift')).join('')}</div><p>选择一项强化，效果持续至本局结束</p>`,null,'wide')
  }else if(g.phase==='pass'){
    dialog('pass','请交给'+camp(g.turn)+'玩家',`<div class="passicon s${g.turn}">${I('shield',72)}</div><p>第 ${g.round} 回合　·　双方阵容已隐藏</p>${summary()}${btn('accept','我已准备好','gold')}`,null)
  }else if(g.phase==='over'){
    const a=g.towers[0],c=g.towers[1]
    const title=g.winner<0?'平分秋色':g.mode==='solo'?(g.winner===0?'远征胜利':'惜败云桥'):camp(g.winner)+'获胜'
    dialog('over',title,`<div class="passicon s${g.winner}">${I(g.winner===1&&g.mode==='solo'?'shield':'star',62)}</div>
    <p>共 ${g.round} 回合 · ${R.down(a)>=2||R.down(c)>=2?'两座塔被攻破':'回合用尽，按存塔数和剩余耐久结算'}</p>
    <div class="results">${[a,c].map((t,s)=>`<div class="s${s}"><b>${camp(s)}</b> <p>${3-R.down(t)} 座塔 · ${R.total(t)} 耐久</p></div>`).join('')}</div>
    <div class="row">${btn('mode','切换模式','minor')}${btn('restart','再来一局','gold')}</div>`,null)
  }
}
function changeMode(){
  const choose=d=>btn('solo-'+d,`<b>${difficulty[d]}</b><small>${['熟悉三路','常规对局','强敌来袭'][d]}</small>`,'diff '+(g.mode==='solo'&&d===g.difficulty?'on':''))
  dialog('mode','选择对战模式',`<h3>单人冒险</h3><div class="row">${[0,1,2].map(choose).join('')}</div>
   <h3>同屏双人</h3>${btn('duel',I('fight')+' 轮流布阵 · 同屏对战','minor')}
   <p>选择模式将开始新的一局，替换当前对局。</p>`,g.phase==='over'?'end':'close')
}
function book(filter=4){
  dialog('book','英雄图鉴',`<div class="filters">${['全部',...R.rarity].map((v,i)=>btn('filter-'+(i===0?4:i-1),v,'filter '+(filter===(i===0?4:i-1)?'on':''))).join('')}</div>
   <div class="library">${R.cards.filter(c=>filter===4||c.rank===filter).map(c=>card(c.id,c.id,true)).join('')}</div>
   <p>点击卡牌查看技能 · 同一英雄每出战 2 次升 1 级，本局最高 3 级</p>`,'close','atlas')
}
function help(){
  dialog('help','守住云桥',`<div class="manual">
    <h3>01　先攻破对方两座塔</h3><p>蓝方在左，红方在右。上、中、下三路各有一座塔，耐久跨回合保留。破塔后该路封闭。第 7 回合结束时，先比存塔数，再比总耐久，都相同则平局。</p>
    <h3>02　用能量召唤英雄</h3><p>选一张手牌再点阵位，或直接拖放。卡左上角是费用。每路靠桥的位置是前排，适合守卫。把射手、法师或辅助藏在后排。点棋偶可移动、交换或撤回。免费橘骑士只能移动。</p>
    <h3>03　看准对手，再开战</h3><p>每回合可免费换一次未上阵的牌。开战后英雄自动前进、交战和推塔，塔会反击。每波最长 16 秒。下一回合重抽手牌、重置阵容，再选一项祝福。</p>
    <h3>04　培养主力</h3><p>英雄每出战两次升一级，基础生命和攻击各加 16%，最高 3 级。单人对手逐轮加强，根据本机过往对局调整选牌和分路。双人模式双方首手相同，轮流秘密布阵。</p>
    <p class="keys">数字 1–5 选牌　空格 开战或暂停　M 声音　Esc 返回</p></div>`,'close','wide')
}
function settings(){
  dialog('settings','游戏设置',`<div class="stack">
   ${btn('sound',I(sounding?'sound':'mute')+(sounding?'音乐与音效　开':'音乐与音效　关'),'minor')}
   ${btn('mode',I('fight')+'切换模式与难度','minor')}
   ${btn('ask',I('refresh')+'重开本局','minor')}
   ${btn('close',I('play')+'返回游戏','gold')}</div>
   <p>单人战绩　${record[1]} 胜　${record[2]} 负　${record[0]} 平</p>
   <small>本机学习了 ${brain.rounds||0} 回合 · ${storageOK?'布阵自动保存':'当前浏览器不允许本地保存'}</small>`)
}
function start(mode,d){
  close();sound.battle(false)
  g=R.newGame(mode,d,undefined,brain);b=choice=null;freeze=false;finished=0
  repaint(true);required();play('round')
}
function pick(idx){
  if(!canPlan())return
  const t=active(),on=t.slots.findIndex(u=>u?.idx===idx)
  if(on>=0){spot(on);return}
  if(R.energy(g)<R.cards[t.hand[idx]].cost){notify('能量不足 · 可先撤回其他英雄');return}
  choice=choice?.idx===idx?null:{idx}
  hideTip();board();tray();play('select')
}
function spot(i){
  if(!canPlan())return
  let u=active().slots[i]
  if(choice?.idx!=null){
    if(u){notify('此处已有英雄，请选择空位');return}
    if(R.place(g,choice.idx,i)){play('place',g.turn?.4:-.4);choice=null;repaint()}
    return
  }
  if(choice?.from!=null){
    R.move(g,choice.from,i);choice=null;repaint();play('place');return
  }
  if(!u){notify('先选择一张手牌');return}
  choice={from:i}
  hideTip();tray();board();play('select')
}
function begin(){
  if(!canPlan())return
  R.commit(g);choice=null;hideTip();save()
  if(g.phase==='pass'){repaint(true);required();return}
  launch()
}
function launch(){
  b=R.battle(g);acc=0;freeze=false;finished=0
  sound.battle(true);play('start');repaint(true)
}
function endBattle(){
  brain=R.learn(g,b,brain);write('ai',brain)
  R.finish(g,b,brain);b=null;choice=null;freeze=false
  sound.battle(false)
  if(g.phase==='over'){
    if(g.mode==='solo'){record[g.winner+1]++;write('record',record)}
    play(g.winner===1&&g.mode==='solo'?'defeat':'victory')
  }else play('round')
  repaint(true);required()
}
function onHit(type,a,t,n){
  V.event(type,a,t,n)
  const pan=t.x/12
  if(type==='hit')play(t.tower?'tower':a.range>2?'magic':'hit',pan)
  if(type==='heal')play('heal',pan)
  if(type==='down'&&t.tower){play('break',pan);notify(R.names[t.lane]+' · '+camp(t.side)+'塔被攻破')}
}
function update(now){
  const dt=Math.min(.15,Math.max(0,(now-(lastTick||now))/1000))
  lastTick=now
  const stop=!!screen||freeze||document.hidden
  if(b&&!stop){
    acc+=dt*speed
    while(acc>=R.DT&&!b.done){R.step(g,b,onHit);acc-=R.DT}
    if(b.done){
      finished+=dt
      if(finished>.98)endBattle()
    }
    if(b)refreshLive()
  }
  if(!stop||needsFrame){V.render(stop?0:dt,b);needsFrame=false}
  requestAnimationFrame(update)
}
function act(action){
  let [a,v]=action.split('-'),i=Number(v)
  if(a==='sound'){
    sounding=sound.enable(!sounding);header();if(screen==='settings')settings()
    if(sounding)play('open')
    return
  }
  if(a==='close'){close();return}
  if(a==='end'){close();required();return}
  if(a==='accept'){
    if(g.pending){g.phase=g.pending;delete g.pending}else R.accept(g)
    close();repaint(true);required();play('open');return
  }
  if(a==='help'){play('open');help();return}
  if(a==='mode'){changeMode();return}
  if(a==='settings'){settings();return}
  if(a==='ask'){
    dialog('confirm','重新开始本局？','<p>现有对局会被替换，历史战绩保留。</p><div class="row">'+btn('close','取消','minor')+btn('restart','重新开始','gold')+'</div>');return
  }
  if(a==='solo'){start('solo',i);return}
  if(a==='duel'){start('duel',1);return}
  if(a==='restart'){start(g.mode,g.difficulty);return}
  if(a==='book'||a==='filter'){play('open');book(a==='filter'?i:4);return}
  if(a==='inspect'){
    const lib=screen==='book'
    const s=lib?g.turn:1
    const back=lib?$('modal').querySelector('.filter.on')?.dataset.a:'close'
    dialog('inspect','英雄档案',profile(i,s)+'<p>本局出战 '+g.xp[s][i]+' 次 · 召唤需要 '+R.cards[i].cost+' 能量</p>',back,'inspectHero')
    return
  }
  if(a==='boost'){
    dialog('boost','已获祝福','<div class="manual">'+g.buffs[g.turn].map(id=>'<h3>'+R.buffs[id][0]+'</h3><p>'+R.buffs[id][1]+'</p>').join('')+'</div>');return
  }
  if(a==='boon'&&R.blessing(g,i)){close();repaint(true);play('merge');return}
  if(a==='pause'&&b){freeze=!freeze;needsFrame=true;battleTray();return}
  if(a==='speed'&&b){speed=speed===1?2:speed===2?3:1;battleTray();return}
  if(!canPlan())return
  if(a==='auto'){
    const old=R.energy(g)
    R.auto(g);choice=null;repaint();play('place')
    if(old===R.energy(g))notify('当前没有能补上的手牌')
  }
  if(a==='reroll'){
    if(!R.reroll(g)){notify(R.swapsLeft(g)?'没有可换的手牌':'本回合换牌次数已用完');return}
    choice=null;play('reroll');repaint()
  }
  if(a==='cancel'){choice=null;hideTip();tray();board()}
  if(a==='recall'&&choice?.from!=null){R.recall(g,choice.from);choice=null;play('undo');repaint()}
  if(a==='card')pick(i)
  if(a==='spot')spot(i)
  if(a==='go')begin()
}
document.addEventListener('click',e=>{
  if(performance.now()<suppress&&e.detail)return
  const bt=e.target.closest('[data-a]')
  if(bt){act(bt.dataset.a);return}
  if(e.target===$('modal'))back()
  if(!screen&&choice&&!e.target.closest('#tray'))act('cancel')
})
function back(){
  if(screen){const x=$('modal').querySelector('.x');if(x)act(x.dataset.a)}
  else if(choice)act('cancel')
  else if(b)act('pause')
  else settings()
}
document.addEventListener('keydown',e=>{
  if(e.repeat||e.ctrlKey||e.metaKey||e.altKey)return
  if(e.key==='Escape'){back();return}
  if(screen)return
  if(e.code==='Space'){e.preventDefault();act(b?'pause':'go')}
  if(e.key.toLowerCase()==='m')act('sound')
  if(e.key>='1'&&e.key<='5'&&e.key.length===1)pick(Number(e.key)-1)
})
document.addEventListener('pointerover',e=>{
  if(e.pointerType==='touch')return
  const slot=e.target.closest('[data-hero]')
  if(!slot||slot.contains(e.relatedTarget))return
  hideTip();hoverTimer=setTimeout(()=>showTip(slot),320)
})
document.addEventListener('pointerout',e=>{
  const slot=e.target.closest('[data-hero]')
  if(slot&&!slot.contains(e.relatedTarget))hideTip()
})
let suppress=0
document.addEventListener('pointerdown',e=>{
  if(e.button||!canPlan())return
  const target=e.target.closest('[data-index],[data-slot]')
  if(!target)return
  let idx=target.dataset.index,from=target.dataset.slot
  hideTip()
  if(idx!=null&&R.used(active(),+idx))return
  if(from!=null&&!active().slots[from])return
  drag={x:e.clientX,y:e.clientY,idx:idx==null?null:+idx,from:from==null?null:+from,started:false,ptr:e.pointerId}
})
document.addEventListener('pointermove',e=>{
  if(!drag||drag.ptr!==e.pointerId||!canPlan())return
  if(!drag.started&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>7){
    const id=drag.idx==null?active().slots[drag.from].id:active().hand[drag.idx]
    if(drag.idx!=null&&R.cards[id].cost>R.energy(g)){drag=null;notify('能量不足');return}
    choice=drag.idx==null?{from:drag.from}:{idx:drag.idx}
    drag.started=true;board();tray()
    $('float').innerHTML=portrait(id);$('float').className='floating';play('select')
  }
  if(drag.started){
    const over=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-slot]')
    document.querySelectorAll('.over').forEach(t=>t.classList.remove('over'))
    if(over)over.classList.add('over')
    $('float').style.transform='translate('+(e.clientX/scale-48)+'px,'+(e.clientY/scale-76)+'px)'
  }
})
function stopDrag(e){
  if(!drag)return
  if(drag.started){
    suppress=performance.now()+260
    const over=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-slot]')
    if(e.type==='pointerup'&&over)spot(+over.dataset.slot)
    else if(drag.from!=null&&e.clientY/scale>H-208&&active().slots[drag.from]?.idx>=0)act('recall')
    else act('cancel')
    $('float').innerHTML='';$('float').className=''
  }
  drag=null
}
document.addEventListener('pointerup',stopDrag)
document.addEventListener('pointercancel',stopDrag)
window.addEventListener('resize',resize)
document.addEventListener('visibilitychange',()=>{lastTick=null})
async function init(){
  document.documentElement.style.setProperty('--art','url("'+$('faces').src+'")')
  V.init()
  await Promise.allSettled([$('faces').decode(),$('boardImage').decode()])
  resize()
  if(g.phase==='battle')launch()
  else{repaint(true);required()}
  update(performance.now())
  $('boot').remove()
}
init().catch(err=>{$('boot').textContent='加载失败 · '+err.message;console.error(err)})
