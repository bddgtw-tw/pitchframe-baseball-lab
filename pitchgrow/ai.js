// MediaPipe Tasks Vision 0.10.22-rc.20250304, Pose Landmarker Lite (ptmaker-vision-models 1.1.0)
let detector
async function initialize(){
 const {PoseLandmarker}=await import(asset('vision_bundle.mjs'))
 const stem='wasm/vision_wasm_internal'
 return PoseLandmarker.createFromOptions({
  wasmLoaderPath:asset(stem+'.js'),
  wasmBinaryPath:asset(stem+'.wasm')
 },{
  baseOptions:{modelAssetPath:asset('pose_landmarker_lite.task')},
  numPoses:2
 })
}
function drawPose(canvas,model,view){
 const ctx=canvas.getContext('2d')
 const {landmarks:people,worldLandmarks}=model.detect(canvas)
 if(people.length!==1)return people.length?'畫面有多人，請選只有投手的片段。':'未辨識到全身，請換畫面或手動量角。'
 if(worldLandmarks?.[0]){
  view.hidden=false
  import('./view.js').then(module=>module.show(view,worldLandmarks[0])).catch(()=>{
   view.innerHTML='<small>此裝置無法顯示 3D，請查看上方平面骨架。</small>'
  })
 }
 const points=people[0].map(p=>p.visibility>=.65&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1?[p.x*canvas.width,p.y*canvas.height]:null)
 const width=Math.max(2,canvas.width/160)
 ctx.lineWidth=width
 ctx.strokeStyle='#aaff55'
 ctx.fillStyle='#ffbd43'
 for(const [i,j] of [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28],[27,31],[28,32]]){
  if(!points[i]||!points[j])continue
  ctx.beginPath()
  ctx.moveTo(...points[i])
  ctx.lineTo(...points[j])
  ctx.stroke()
  for(const point of [points[i],points[j]]){
   ctx.beginPath()
   ctx.arc(...point,width*1.35,0,Math.PI*2)
   ctx.fill()
  }
 }
 const result=[]
 for(const i of [23,24]){
  if(!points[i]||!points[i+2]||!points[i+4])continue
  const [[a,b],[c,d],[f,g]]=[points[i],points[i+2],points[i+4]]
  if(Math.min(Math.hypot(a-c,b-d),Math.hypot(f-c,g-d))<Math.max(canvas.width,canvas.height)*.055)continue
  const rad=Math.atan2(b-d,a-c)-Math.atan2(g-d,f-c)
  result.push((i===23?'左':'右')+'膝 '+Math.round(Math.acos(Math.cos(rad))*180/Math.PI)+'°')
 }
 return result.length?'AI 平面估計 · '+result.join(' ／ ')+'。請核對點位。':'腿部辨識不足，請改用清楚的側面畫面。'
}
