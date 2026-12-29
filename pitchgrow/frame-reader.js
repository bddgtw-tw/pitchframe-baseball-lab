// 依時間順序取出影格並畫到畫布。
// 優先用 WebCodecs 循序解碼：每格只解一次。無法使用時退回 video 元素逐格跳轉。
// 用法：const reader=await openFrames(...); await reader.draw(i,brush,w,h); reader.close()
export async function openFrames({track,list,seek}){
 let fast=await openDecoder(track,list).catch(()=>null)
 return {
  get decoder(){return !!fast},
  async draw(i,brush,w,h){
   if(fast){
    try{return await fast.draw(i,brush,w,h)}
    catch(error){console.warn('改用逐格跳轉',error);fast.close();fast=null}
   }
   const video=await seek(list[i].target)
   brush.drawImage(video,0,0,w,h)
  },
  close(){fast?.close();fast=null}
 }
}
async function openDecoder(track,list){
 if(!track||typeof VideoDecoder==='undefined')return null
 const config={codec:track.codec,description:track.description,optimizeForLatency:false}
 if(!(await VideoDecoder.isConfigSupported(config)).supported)return null
 const stamp=t=>Math.round(t*1e6)
 const wanted=new Map(list.map((f,i)=>[stamp(f.time),i]))
 const {samples,rotation,file}=track
 const ready=new Map()
 let fed=0,flushed=false,failure=null,wake=()=>{},buffer=null,base=0
 const decoder=new VideoDecoder({
  output(frame){
   const i=wanted.get(frame.timestamp)
   if(i===undefined||ready.has(i))frame.close()
   else ready.set(i,frame)
   wake()
  },
  error(e){failure=e;wake()}
 })
 decoder.configure(config)
 async function bytes(s){
  if(!buffer||s.offset<base||s.offset+s.size>base+buffer.byteLength){
   base=s.offset
   buffer=await file.slice(base,base+Math.max(s.size,2e6)).arrayBuffer()
  }
  return new Uint8Array(buffer,s.offset-base,s.size)
 }
 function close(){
  for(const f of ready.values())f.close()
  ready.clear()
  if(decoder.state!=='closed')decoder.close()
  buffer=null
 }
 return {
  close,
  async draw(i,brush,w,h){
   for(;;){
    if(failure)throw failure
    for(const [k,f] of ready)if(k<i){f.close();ready.delete(k)}
    if(ready.has(i))break
    if(flushed)throw Error('frame missing')
    // 每次多送幾格，讓解碼與辨識重疊；保留的畫面很少，記憶體不會隨片長增加
    if(fed<samples.length&&decoder.decodeQueueSize<6){
     const s=samples[fed++]
     const data=await bytes(s)
     if(decoder.state!=='configured')throw failure||Error('decoder closed')
     decoder.decode(new EncodedVideoChunk({type:s.key?'key':'delta',timestamp:stamp(Math.max(0,s.time)),data}))
    }else if(fed>=samples.length){await decoder.flush();flushed=!ready.has(i)}
    else await new Promise((resolve,reject)=>{
     const timer=setTimeout(()=>reject(Error('decoder timeout')),8000)
     wake=()=>{clearTimeout(timer);resolve()}
     decoder.addEventListener?.('dequeue',()=>wake(),{once:true})
    })
   }
   const frame=ready.get(i)
   ready.delete(i)
   const turned=rotation%180
   brush.save()
   brush.translate(w/2,h/2)
   brush.rotate(rotation*Math.PI/180)
   brush.drawImage(frame,-(turned?h:w)/2,-(turned?w:h)/2,turned?h:w,turned?w:h)
   brush.restore()
   frame.close()
  }
 }
}
