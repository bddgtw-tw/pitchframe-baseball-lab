// 背景執行的姿勢辨識，讓旋轉與播放不被推論卡住。使用傳統 worker，因為 MediaPipe 需要 importScripts。
let task,mode
onmessage=async({data})=>{
 const {id,type}=data
 try{
  if(type==='init'){
   const {PoseLandmarker}=await import('./vision_bundle.mjs')
   mode=data.mode
   task=await PoseLandmarker.createFromOptions({
    wasmLoaderPath:new URL('wasm/vision_wasm_internal.js',location.href).href,
    wasmBinaryPath:new URL('wasm/vision_wasm_internal.wasm',location.href).href
   },{baseOptions:{modelAssetPath:new URL('pose_landmarker_lite.task',location.href).href},numPoses:data.people,runningMode:mode})
   // 空白畫面先跑一次，把首次編譯成本移到使用者選片時
   const blank=new OffscreenCanvas(64,64)
   blank.getContext('2d').fillRect(0,0,64,64)
   mode==='VIDEO'?task.detectForVideo(blank,0):task.detect(blank)
   return postMessage({id})
  }
  const start=performance.now()
  const r=mode==='VIDEO'?task.detectForVideo(data.frame,data.time+100):task.detect(data.frame)
  postMessage({id,world:r.worldLandmarks,image:r.landmarks,ms:performance.now()-start})
 }catch(error){
  postMessage({id,error:String(error?.message||error)})
 }finally{data.frame?.close()}
}
