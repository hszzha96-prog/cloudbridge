import {icon} from './icons.js'
import {cards} from './cards.js'
export const $=id=>document.getElementById(id)
export const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
export const I=(name,size=24)=>name==='save'?`<svg width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" fill="none"><path d="M3 3h14l4 4v14H3zM7 3v6h9V3M7 21v-8h10v8"/></svg>`:icon(name,size)
export const art=(id,n=58)=>`<i aria-hidden="true" class="obj o${id}" style="--iw:${n}px;background-position:${(id%4)*100/3}% ${Math.floor(id/4)*50}%"></i>`
export const face=(id)=>id<20?`<i class="face" style="background-position:${(id%5)*25}% ${Math.floor(id/5)*100/3}%"></i>`:
  `<i class="face f2" style="background-position:${((id-20)%3)*50}% ${Math.floor((id-20)/3)*50}%"></i>`
export const btn=(act,inside,cls='',label='',more='')=>`<button type="button" class="${cls}" data-a="${act}" ${label?'aria-label="'+esc(label)+'" title="'+esc(label)+'"':''} ${more}>${inside}</button>`
export const coin=(n)=>`<span class="price">${art(7,28)}${n.toLocaleString('en-US')}</span>`
export const card=(id,level,act,css='',tag='',additional='')=>{
  const c=cards[id]
  return btn(act,`<div class="picture">${face(id)}<div class="cardName">${c.name}</div></div><i class="cost">${c.cost}</i>${c.spell?'<em class="ribbon">法术</em>':''}${tag?'<em class="cardtag">'+tag+'</em>':''}<div class="cardlevel">${level?'Lv. '+level:'未解锁'}</div>`,'card r'+c.rank+' '+css+(c.spell?' spell':'')+(level?'':' locked'),c.name+' · '+c.cost+' 能量 · '+c.role,additional)
}
export const diffNames=['新手','标准','挑战']
export const timeLabel=secs=>Math.floor(secs/60)+':'+String(secs%60).padStart(2,'0')
export function dateLabel(ms){const d=new Date(ms);return (d.getMonth()+1)+'月'+d.getDate()+'日 '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')}
export const logo=`<div class="logo" aria-label="云桥战纪">
  <div class="title"><b>云桥战纪</b><span aria-hidden="true">云桥战纪</span></div>
  <div class="subtitle"><i></i>浮 空 竞 技 场<i></i></div>
</div>`
export function popup(tag,title,inside,back='dismiss',cls=''){
 const s=$('sheet');s.className='visible '+tag
 s.innerHTML=`<section role="dialog" aria-modal="true" aria-label="${esc(title)}" class="panel ${cls}">
 ${back?btn(back,I('close'),'circle x','关闭'):''}
 ${title?'<h2>'+title+'</h2>':''}${inside}</section>`
 $('main').inert=true; $('fight').inert=true
}
export function dismiss(){
 $('sheet').innerHTML='';$('sheet').className=''
 $('main').inert=false; $('fight').inert=false
}
let timer
export function toast(msg,n=2150){
 clearTimeout(timer);$('toast').textContent=msg;$('toast').classList.add('show')
 timer=setTimeout(()=>$('toast').className='',n)
}
export const hasPopup=()=>$('sheet').classList.contains('visible')
