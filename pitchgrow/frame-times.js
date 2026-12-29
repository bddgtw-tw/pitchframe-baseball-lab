// 讀取 MP4／MOV 內每一格的真實顯示時間（支援變動幀率、B 影格、編輯清單）。
// 只讀檔頭，不載入整段影片；讀不到時回傳 null，由呼叫端改用均勻取樣。
// 回傳 {times, track}；track 供 WebCodecs 循序解碼使用，格式不支援時為 null。
export async function readFrameTimes(file){
 try{
  let at=0
  for(let guard=0;at+8<=file.size&&guard<200;guard++){
   const head=new DataView(await file.slice(at,at+16).arrayBuffer())
   let size=head.getUint32(0),skip=8
   if(size===1){size=Number(head.getBigUint64(8));skip=16}
   if(size===0)size=file.size-at
   if(size<skip)return null
   if(name(head,4)==='moov'){
    if(size>64e6)return null
    return parse(new DataView(await file.slice(at+skip,at+size).arrayBuffer()))
   }
   at+=size
  }
 }catch{}
 return null
}
const name=(v,at)=>String.fromCharCode(v.getUint8(at),v.getUint8(at+1),v.getUint8(at+2),v.getUint8(at+3))
function boxes(view){
 const out={}
 for(let at=0;at+8<=view.byteLength;){
  let size=view.getUint32(at),skip=8
  if(size===1){size=Number(view.getBigUint64(at+8));skip=16}
  if(size<skip||at+size>view.byteLength)break
  ;(out[name(view,at+4)]??=[]).push(new DataView(view.buffer,view.byteOffset+at+skip,size-skip))
  at+=size
 }
 return out
}
function parse(moov){
 const root=boxes(moov)
 if(root.mvex)return null
 const mvhd=root.mvhd[0],movieScale=mvhd.getUint32(mvhd.getUint8(0)?20:12)
 for(const trak of root.trak||[]){
  const t=boxes(trak),mdia=boxes(t.mdia[0])
  if(name(mdia.hdlr[0],8)!=='vide')continue
  const mdhd=mdia.mdhd[0],scale=mdhd.getUint32(mdhd.getUint8(0)?20:12)
  const stbl=boxes(boxes(mdia.minf[0]).stbl[0])
  const stts=stbl.stts[0],times=[]
  let dts=0
  for(let i=0,n=stts.getUint32(4);i<n;i++){
   const delta=stts.getUint32(12+i*8)
   for(let c=stts.getUint32(8+i*8);c--;dts+=delta){
    if(times.length>=500000)return null
    times.push(dts)
   }
  }
  const ctts=stbl.ctts?.[0]
  if(ctts)for(let i=0,k=0,n=ctts.getUint32(4);i<n;i++){
   const offset=ctts.getInt32(12+i*8)
   for(let c=ctts.getUint32(8+i*8);c--;k++)times[k]+=offset
  }
  // 編輯清單：空白段把影片往後推，media_time 是第一個可見時間
  let shift=0,start=0,parts=0
  const elst=t.edts&&boxes(t.edts[0]).elst?.[0]
  if(elst){
   const wide=elst.getUint8(0)
   for(let i=0,n=elst.getUint32(4);i<n;i++){
    const p=8+i*(wide?20:12)
    const length=wide?Number(elst.getBigUint64(p)):elst.getUint32(p)
    const media=wide?Number(elst.getBigInt64(p+8)):elst.getInt32(p+4)
    if(media<0)shift+=length/movieScale
    else{parts++;start=media}
   }
  }
  if(parts>1)return null // 剪接過的時間軸，改用均勻取樣較安全
  const shown=times.map(x=>(x-start)/scale+shift)
  const list=shown.filter(x=>x>-1e-4).map(x=>Math.max(0,x)).sort((a,b)=>a-b)
  if(list.length<2)return null
  let track=null
  try{track=samples(stbl,shown,t.tkhd[0])}catch{}
  return {times:list,track}
 }
 return null
}
// 每個壓縮影格在檔案中的位置，以及解碼器設定
function samples(stbl,shown,tkhd){
 const stsd=stbl.stsd[0],entry=new DataView(stsd.buffer,stsd.byteOffset+8,stsd.byteLength-8)
 const kind=name(entry,4)
 const inner=boxes(new DataView(entry.buffer,entry.byteOffset+86,entry.getUint32(0)-86))
 const config=inner.avcC?.[0]||inner.hvcC?.[0]
 if(!config)return null
 const description=new Uint8Array(config.buffer.slice(config.byteOffset,config.byteOffset+config.byteLength))
 const hex=n=>n.toString(16).toUpperCase()
 let codec
 if(inner.avcC)codec=kind+'.'+[1,2,3].map(i=>hex(description[i]).padStart(2,'0')).join('')
 else{
  let flags=config.getUint32(2),reversed=0
  for(let i=0;i<32;i++){reversed=(reversed<<1|flags&1)>>>0;flags>>>=1}
  const limits=[...description.slice(6,12)]
  while(limits.length&&!limits.at(-1))limits.pop()
  codec=[kind,['','A','B','C'][description[1]>>6]+(description[1]&31),hex(reversed),(description[1]&32?'H':'L')+description[12],...limits.map(hex)].join('.')
 }
 const v=stbl.stsz[0],fixed=v.getUint32(4),count=v.getUint32(8)
 const chunk=stbl.stco?.[0]||stbl.co64[0],wide=!stbl.stco,stsc=stbl.stsc[0]
 const keys=stbl.stss&&new Set(Array.from({length:stbl.stss[0].getUint32(4)},(_,i)=>stbl.stss[0].getUint32(8+i*4)-1))
 const list=[]
 for(let c=0,r=0,k=0,chunks=chunk.getUint32(4),runs=stsc.getUint32(4);c<chunks&&k<count;c++){
  while(r+1<runs&&stsc.getUint32(8+(r+1)*12)<=c+1)r++
  let offset=wide?Number(chunk.getBigUint64(8+c*8)):chunk.getUint32(8+c*4)
  for(let q=stsc.getUint32(12+r*12);q--&&k<count;k++){
   const size=fixed||v.getUint32(12+k*4)
   list.push({offset,size,key:!keys||keys.has(k),time:shown[k]})
   offset+=size
  }
 }
 // 手機直拍通常以旋轉標記儲存；video 元素會自動處理，自行解碼時要手動轉正
 const m=tkhd.getUint8(0)?52:40,a=tkhd.getInt32(m)/65536,b=tkhd.getInt32(m+4)/65536
 const d=tkhd.getInt32(m+16)/65536
 const rotation=(Math.round(Math.atan2(b,a)/Math.PI*2)*90+360)%360
 const flipped=a*d-b*(tkhd.getInt32(m+12)/65536)<0
 return list.length===shown.length&&!flipped?{codec,description,samples:list,rotation}:null
}
// 決定要分析哪些格。target 是跳轉位置，取在該格顯示區間中央，避免落到前一格。
export function planFrames(times,duration,{maxRate=60,maxFrames=1800,fallbackRate=30}={}){
 const exact=!!times
 if(!exact){
  const n=Math.max(2,Math.ceil(duration*fallbackRate))
  times=Array.from({length:n},(_,i)=>i*duration/n)
 }
 times=times.filter(t=>t<duration)
 const all=times.map((time,i)=>{
  const end=times[i+1]??Math.max(time,duration)
  return {time,target:Math.min(time+Math.min((end-time)/2,.02),Math.max(0,duration-.001))}
 })
 let list=[],last=-1
 for(const f of all)if(f.time-last>=1/maxRate-.004){list.push(f);last=f.time}
 if(list.length>maxFrames){
  const step=list.length/maxFrames
  list=Array.from({length:maxFrames},(_,i)=>list[Math.floor(i*step)])
 }
 return {list,exact,source:all.length}
}
