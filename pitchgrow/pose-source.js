// 辨識器的統一介面：優先用 worker，不支援時退回主執行緒（ai.js 的 initialize）。
export function createDetector({mode='VIDEO',people=1,fallback}={}){
 let worker,plain,serial=0
 const waiting=new Map()
 const stop=error=>{
  worker?.terminate()
  worker=null
  for(const {reject} of waiting.values())reject(error)
  waiting.clear()
 }
 const ask=(message,transfer=[],limit=60000)=>new Promise((resolve,reject)=>{
  if(!worker)return reject(Error('worker stopped'))
  const id=++serial
  const timer=setTimeout(()=>stop(Error('worker timeout')),limit)
  const done=f=>value=>{clearTimeout(timer);waiting.delete(id);f(value)}
  waiting.set(id,{resolve:done(resolve),reject:done(reject)})
  worker.postMessage({id,...message},transfer)
 })
 async function start(){
  if(typeof Worker!=='undefined'&&typeof OffscreenCanvas!=='undefined'&&typeof createImageBitmap!=='undefined'){
   try{
    worker=new Worker(new URL('pose-worker.js?v=20261229b',import.meta.url))
    worker.onmessage=({data})=>{
     const w=waiting.get(data.id)
     data.error?w?.reject(Error(data.error)):w?.resolve(data)
    }
    worker.onerror=e=>{e.preventDefault();stop(Error('worker failed'))}
    await ask({type:'init',mode,people},[],45000)
    return
   }catch(error){console.warn('改用主執行緒辨識',error);stop(error)}
  }
  if(!fallback)throw Error('no detector')
  plain=await fallback()
 }
 const api={
  ready:start(),
  get threaded(){return !!worker},
  // 換新影片前呼叫，清掉上一段的追蹤狀態
  async reset(){
   await api.ready
   if(worker)await ask({type:'reset'},[],20000)
  },
  // source 為 canvas；回傳 {world,image}
  async detect(source,time){
   await api.ready
   if(worker){
    const frame=await createImageBitmap(source)
    try{return await ask({type:'detect',frame,time},[frame],20000)}
    catch(error){
     if(worker||!fallback)throw error
     plain??=await fallback() // worker 中途失效，改由主執行緒接手
    }
   }
   if(!plain)throw Error('no detector')
   const r=plain.detect(source)
   return {world:r.worldLandmarks,image:r.landmarks}
  },
  close(){stop(Error('closed'))}
 }
 api.ready.catch(()=>{})
 return api
}
