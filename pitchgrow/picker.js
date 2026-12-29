// The short list of recorded pitches, see scripts/obp/pick.py: right- and left-handers on two pages, best posture score first.
export const slot=p=>p.angle<35?'低臂位':p.angle<50?'中臂位':'高臂位'
const V='20261229n',SHORT=.2 // seconds recorded after release
export const picture=p=>'<img src="./obp/thumbs/'+p.id+'.webp?v='+V+'" alt="" width="360" height="360">'
export function createPicker(dialog,pitches,choose){
 const el=(tag,cls,html='')=>{const e=document.createElement(tag);e.className=cls;e.innerHTML=html;return e}
 let now,hand='右'
 const card=p=>{
  const why=p.why.split('・').map(w=>'<span>'+w+'</span>').join('')
  const b=el('button','card'+(p.hand==='左'?' left':''),picture(p)+(p.finish?'':'<strong><small>PR</small> '+p.pr+'</strong>')+'<b>'+slot(p)+'</b><i>'+p.speed+' mph</i><em>'+why+'</em>'+(p.after<SHORT?'<u>收尾短</u>':''))
  b.setAttribute('aria-label',(p.finish?'':'PR '+p.pr+'，')+p.hand+'投，'+slot(p)+'，'+p.speed+' mph，'+p.why+(p.after<SHORT?'，收尾短':''))
  b.setAttribute('aria-pressed',String(p.id===now))
  b.onclick=()=>{now=p.id;dialog.close();choose(p)}
  return b
 }
 function render(){
  const head=el('header'),tabs=el('div','tabs'),close=el('button','','✕'),grid=el('div','grid'),rest=el('div','grid')
  for(const h of ['左','右']){
   const b=el('button','',h+'投')
   b.setAttribute('aria-pressed',String(h===hand))
   b.onclick=()=>{hand=h;render();dialog.scrollTop=0}
   tabs.append(b)
  }
  close.setAttribute('aria-label','關閉');close.onclick=()=>dialog.close()
  head.append(tabs,close)
  grid.append(...pitches.filter(p=>!p.finish&&p.hand===hand).map(card))
  dialog.replaceChildren(head,el('p','rules','PR 是自訂的選球指數，只和其他'+hand+'投比，不是姿勢優劣或安全分數。示範投手是 17 到 28 歲的成人，不是兒童標準。'),grid)
  const last=pitches.filter(p=>p.finish&&p.hand===hand)
  if(last.length){
   rest.append(...last.map(card),el('p','','只有這球錄到投完後身體放鬆，適合看收尾。<br>校正後手臂力矩偏高，所以不顯示排名。'))
   dialog.append(el('h3','','看收尾'),rest)
  }
 }
 dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
 return {open(id){now=id;hand=pitches.find(p=>p.id===id)?.hand??hand;render();dialog.showModal();dialog.scrollTop=0}}
}
