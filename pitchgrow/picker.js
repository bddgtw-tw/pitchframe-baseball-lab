// The short list of recorded pitches, see scripts/obp/pick.py. Each card says what sets that pitch apart.
export const slot=p=>p.angle<35?'低臂位':p.angle<50?'中臂位':'高臂位'
const V='20261229k'
export const picture=p=>'<img src="./obp/thumbs/'+p.id+'.webp?v='+V+'" alt="" width="360" height="360">'
export function createPicker(dialog,pitches,choose){
 const el=(tag,cls,html='')=>{const e=document.createElement(tag);e.className=cls;e.innerHTML=html;return e}
 let now
 const card=(p,first)=>{
  const b=el('button','card',picture(p)+'<b>'+slot(p)+'</b><span>'+p.speed+'<small> mph</small>'+(p.hand==='左'?'・左投':'')+'</span><em>'+(first?'★ ':'')+p.why+'</em>')
  b.setAttribute('aria-label',(first?'最推薦，':'')+p.hand+'投，'+slot(p)+'，'+p.speed+' mph，'+p.why)
  b.setAttribute('aria-pressed',String(p.id===now))
  b.onclick=()=>{now=p.id;dialog.close();choose(p)}
  return b
 }
 function render(){
  const head=el('header','','<strong>推薦 '+pitches.filter(p=>!p.finish).length+' 球</strong>'),close=el('button','','✕')
  close.setAttribute('aria-label','關閉');close.onclick=()=>dialog.close();head.append(close)
  const rules=el('p','rules','<b>✓ 出力順序對</b><b>✓ 姿勢在常見範圍</b><b>✓ 手臂負擔較低</b>'),grid=el('div','grid'),rest=el('div','grid')
  grid.append(...pitches.filter(p=>!p.finish).map((p,i)=>card(p,!i)))
  rest.append(...pitches.filter(p=>p.finish).map(p=>card(p)))
  rest.append(el('p','','只有這球錄到投完後身體放鬆，適合看收尾。<br>手臂負擔偏高，所以不在推薦裡。'))
  dialog.replaceChildren(head,rules,grid,el('h3','','看收尾'),rest)
 }
 dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
 return {open(id){now=id;render();dialog.showModal();dialog.scrollTop=0}}
}
