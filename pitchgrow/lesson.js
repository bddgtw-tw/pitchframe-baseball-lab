// What to look at in each phase, with this pitch's measured numbers beside the middle half of the dataset.
const steps=[
 {name:'抬腿最高',look:'看身體有沒有穩穩站在後腳上，再開始往本壘移動。',
  facts:[['cog','抬腿最高時的重心速度（往本壘）','公尺/秒']]},
 {name:'前腳落地',look:'看骨盆先轉向本壘，肩膀還留在後面。',
  facts:[['stride','步幅','% 身高'],['sep','髖肩分離（前腳剛落地時）','°']]},
 {name:'最大外旋',look:'看身體已經往前轉，前臂還往後躺。這是手臂後仰最多的一刻。',
  facts:[['layback','肩外旋（手臂後仰）','°'],['elbow','手肘彎曲','°']]},
 {name:'放球',look:'看上半身往前傾，前腳撐住，球從手上離開。',
  facts:[['trunk','軀幹前傾（畫面上的髖到肩連線）','°'],['tilt','胸廓前傾（Driveline，計分用）','°'],['knee','前膝落地後蹬直幅度','°'],['mph','球速','mph']]},
 {name:'收尾',look:'看手臂順著身體慢下來，後腳跟著跨出，身體放鬆。',facts:[]}
]
export function lesson(box,norms){
 return (pitch,step)=>{
  const {name,look,facts}=steps[step]
  box.replaceChildren()
  const add=(tag,text,parent=box)=>{const e=document.createElement(tag);e.textContent=text;parent.append(e);return e}
  add('strong',step+1+'　'+name)
  add('p',look)
  const list=add('dl','')
  add('small',facts.length?'小字是這批球中間一半的範圍（第 25 到 75 百分位），不是標準值。'+(facts.some(f=>f[0]==='tilt')?'軀幹前傾和胸廓前傾是兩種量法，可差 10 到 20°，不能直接對照。':''):'這球的錄影在放球後 '+pitch.after.toFixed(2)+' 秒結束。'+(pitch.after<1?'收尾沒有錄完整。':''))
  for(const [key,label,unit] of facts){
   const row=add('div','',list)
   add('dt',label,row)
   add('dd',(pitch.metrics[key]??pitch[key])+' '+unit,row)
   add('small',norms[key][0]+'–'+norms[key][1],row)
  }
 }
}
export const stepAt=(events,index)=>Math.max(0,events.findLastIndex(e=>index>=e))
