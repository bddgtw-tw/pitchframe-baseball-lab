// Choosing one of the recorded pitches: narrow down by pictures, then pick a pitcher, then one of their pitches.
// Every option counts what is left with the other choices applied; options with nothing left are not shown.
const LIMBS=[[1,2],[7,8],[1,7],[2,8],[1,3],[3,5],[2,4],[4,6],[7,9],[9,11],[8,10],[10,12]] // positions in LOOK, see build.py
const svg=(box,inner)=>'<svg viewBox="'+box+'" aria-hidden="true">'+inner+'</svg>'
// A stick figure from flat [x, y] points, y up. The throwing arm stands out.
export function outline(points,right){
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),arm=right?[6,7]:[4,5]
 const w=Math.max(...xs)-Math.min(...xs),h=Math.max(...ys)-Math.min(...ys)+22,side=Math.max(w,h)+14
 const x=(Math.max(...xs)+Math.min(...xs)-side)/2,y=-(Math.max(...ys)+22+Math.min(...ys)+side)/2
 const line=([a,b],i)=>'<path'+(arm.includes(i)?' class="arm"':'')+' d="M'+points[a][0]+' '+-points[a][1]+'L'+points[b][0]+' '+-points[b][1]+'"/>'
 const neck=[(points[1][0]+points[2][0])/2,(points[1][1]+points[2][1])/2],head=[(points[0][0]+neck[0])/2*1.0+(points[0][0]-neck[0])*.25,(points[0][1]+neck[1])/2+(points[0][1]-neck[1])*.35]
 return svg([x,y,side,side].map(v=>v.toFixed(0)).join(' '),'<circle cx="'+head[0]+'" cy="'+-head[1]+'" r="11"/>'+LIMBS.map(line).join(''))
}
const face=p=>outline(Array.from({length:13},(_,i)=>p.look.slice(i*2,i*2+2)),p.hand==='右')
const turned=(x,y,long,deg)=>'L'+(x+long*Math.sin(deg*Math.PI/180)).toFixed(1)+' '+(y-long*Math.cos(deg*Math.PI/180)).toFixed(1)
// Little pictures for low, middle and high.
const draw={
 stride:i=>{const w=[5,9,14][i];return '<circle cx="16" cy="5" r="3"/><path d="M16 8v8"/><path class="arm" d="M'+(16-w)+' 28L16 16L'+(16+w)+' 28"/>'},
 sep:i=>'<path d="M4 16h24"/><path class="arm" d="M16 16'+turned(16,16,12,90-[14,32,55][i])+'M16 16'+turned(16,16,12,-90-[14,32,55][i])+'"/>',
 layback:i=>'<path d="M4 22h12"/><path class="arm" d="M16 22'+turned(16,22,16,[-20,-48,-75][i])+'"/>',
 trunk:i=>'<path d="M12 18v11M12 18l9 11"/><path class="arm" d="M12 18'+turned(12,18,13,[12,35,60][i])+'"/>',
 knee:i=>'<path class="arm" d="M8 6L'+[21,18,15][i]+' '+[15,16,17][i]+'L22 28"/>',
 after:i=>'<circle cx="16" cy="16" r="11" opacity=".3"/><path class="arm" d="'+['M16 5A11 11 0 0 1 27 16','M16 5A11 11 0 0 1 16 27','M16 5A11 11 0 1 1 8 8.5'][i]+'"/>'
}
const range=(name,get,cuts,unit)=>({name,options:[...cuts,null].map((high,i)=>{
 const low=i?cuts[i-1]:null
 return {test:p=>(low===null||get(p)>=low)&&(high===null||get(p)<high),text:(low===null?'<'+high:high===null?'≥'+low:low+'–'+high)+unit}
})})
const level=(name,key,cuts)=>({name,options:range(name,key==='after'?p=>p.after:p=>p.metrics[key],cuts,'').options.map((o,i)=>({...o,icon:svg('0 0 32 32',draw[key](i)),text:'',say:['小','中','大'][i]}))})
// Cuts follow the spread of the data: thirds for the movement ones.
const main=[
 {name:'投球手',figure:true,options:['右','左'].map(h=>({test:p=>p.hand===h,text:h+'投'}))},
 {...range('臂角',p=>p.angle,[35,50],'°'),figure:true},
 range('球速 mph',p=>p.speed,[80,85,90],'')
]
const more=[
 {name:'程度',options:[['high_school','高中'],['college','大學'],['independent','獨立'],['milb','小聯盟']].map(([v,text])=>({test:p=>p.level===v,text}))},
 range('年齡',p=>p.age,[20,22],''),range('身高 cm',p=>p.cm,[183,189],''),range('體重 kg',p=>p.kg,[85,95],''),
 level('收尾長度','after',[.2,.4]),level('跨步','stride',[81,86.5]),level('髖肩分離','sep',[27.5,33.5]),
 level('手臂後仰','layback',[166,174]),level('軀幹前傾','trunk',[27,35]),level('前膝伸直','knee',[4,15])
]
const sorts=[['量測最穩',(a,b)=>a.rank-b.rank],['收尾最長',(a,b)=>b.after-a.after],['球速最快',(a,b)=>b.speed-a.speed]]
export function createPicker(dialog,pitches,choose){
 const facets=[...main,...more],picked=new Map()
 let user=null,sort=0,open=false,now
 const left=(skip)=>pitches.filter(p=>facets.every(f=>f===skip||!picked.has(f)||picked.get(f).test(p)))
 const el=(tag,cls,html='')=>{const e=document.createElement(tag);e.className=cls;e.innerHTML=html;return e}
 const button=(cls,html,label,click)=>{const b=el('button',cls,html);b.setAttribute('aria-label',label);b.onclick=click;return b}
 function row(f){
  const line=el('div','facet','<small>'+f.name+'</small>'),pool=left(f)
  for(const o of f.options){
   const some=pool.filter(o.test)
   if(!some.length)continue
   const b=button('option','',f.name+' '+(o.text||o.say)+'，'+some.length+' 球',()=>{picked.get(f)===o?picked.delete(f):picked.set(f,o);user=null;render()})
   b.innerHTML=(f.figure?face(some.reduce((a,p)=>p.rank<a.rank?p:a)):o.icon??'')+(o.text?'<b>'+o.text+'</b>':'')+'<i>'+some.length+'</i>'
   b.setAttribute('aria-pressed',String(picked.get(f)===o))
   line.append(b)
  }
  return line
 }
 const card=(p,count,click)=>{
  const b=button('card',face(p)+'<b>'+p.speed+'</b><i>'+p.angle+'°</i>'+(count>1?'<u>'+count+'</u>':''),p.hand+'投，'+p.speed+' mph，臂角 '+p.angle+'°'+(count>1?'，這位投手有 '+count+' 球':''),click)
  b.setAttribute('aria-pressed',String(p.id===now))
  return b
 }
 function take(p){now=p.id;dialog.close();choose(p)}
 function render(){
  const top=dialog.scrollTop,found=left().sort(sorts[sort][1]),people=new Map()
  for(const p of found)people.set(p.user,[...(people.get(p.user)??[]),p])
  const head=el('header','','<strong>'+found.length+'<small> 球</small> '+people.size+'<small> 位投手</small></strong>')
  const extra=button('',svg('0 0 24 24','<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/>'),'更多條件',()=>{open=!open;render()})
  extra.id='extra'
  extra.setAttribute('aria-expanded',String(open))
  head.append(extra)
  if(picked.size)head.append(button('','↺','清除條件',()=>{picked.clear();user=null;render()}))
  head.append(button('','✕','關閉',()=>dialog.close()))
  const filters=el('section','filters')
  filters.append(...main.map(row))
  if(open)filters.append(...more.map(row))
  const list=el('section','results'),bar=el('div','sorts'),grid=el('div','grid')
  if(user!==null){
   bar.append(button('','‹ '+people.get(user).length+' 球','回到投手',()=>{user=null;render()}))
   grid.append(...people.get(user).map(p=>card(p,1,()=>take(p))))
  }else{
   bar.append(...sorts.map(([name],i)=>{const b=button('',name,'排序：'+name,()=>{sort=i;render()});b.setAttribute('aria-pressed',String(i===sort));return b}))
   const star=pitches.find(p=>p.group==='學習示範')
   if(star&&!picked.size){const b=card(star,1,()=>take(star));b.classList.add('star');grid.append(b)}
   grid.append(...[...people].map(([id,own])=>card(own[0],own.length,()=>{if(own.length===1)take(own[0]);else{user=id;render()}})))
  }
  list.append(bar,grid)
  dialog.replaceChildren(head,filters,list)
  dialog.scrollTop=top
 }
 dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
 return {face,open(id){now=id;user=null;render();dialog.showModal();dialog.scrollTop=0}}
}
