import * as T from './three.js'
const $=id=>document.getElementById(id)
window.asset=name=>new URL(name,location.href).href
const video=document.querySelector('video')
const canvas=document.querySelector('canvas')
const scene=new T.Scene()
const camera=new T.OrthographicCamera(-1,1,1,-1,.01,20)
camera.position.z=5
const body=new T.Group()
scene.add(body,new T.HemisphereLight(0xffffff,0x648392,2))
const sun=new T.DirectionalLight(0xffffff,2)
sun.position.set(3,4,5)
scene.add(sun)
const edges=[[11,12],[11,13],[13,15],[15,19],[12,14],[14,16],[16,20],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28],[27,31],[28,32],[27,29],[28,30],[29,31],[30,32]]
function mesh(shape,color){
 const m=new T.Mesh(shape,new T.MeshStandardMaterial({color}))
 m.visible=false
 body.add(m)
 return m
}
const joints=new Map([...new Set(edges.flat())].map(i=>[i,mesh(new T.SphereGeometry(.034),i%2?0x53ceff:0xffad43)]))
const bones=edges.map(()=>mesh(new T.CylinderGeometry(.017,.023,1),0xd7f7f0))
const head=mesh(new T.SphereGeometry(.105),0xc9e1df)
const nose=mesh(new T.SphereGeometry(.03),0xbbff80)
const up=new T.Vector3(0,1,0)
let renderer
function draw(){
 if(renderer&&canvas.clientWidth)renderer.render(scene,camera)
}
function resize(){
 if(!renderer||!canvas.clientWidth)return
 const ratio=canvas.clientWidth/canvas.clientHeight
 camera.right=Math.max(1.15,ratio*1.15)
 camera.left=-camera.right
 camera.top=camera.right/ratio
 camera.bottom=-camera.top
 camera.updateProjectionMatrix()
 renderer.setSize(canvas.clientWidth,canvas.clientHeight,false)
 draw()
}
new ResizeObserver(resize).observe(canvas)
function zoom(factor){
 camera.zoom=T.MathUtils.clamp(camera.zoom*factor,.5,4)
 resize()
}
$('zoom').onclick=()=>zoom(1.2)
$('out').onclick=()=>zoom(1/1.2)
for(const [id,angle] of [['front',0],['side',Math.PI/2],['rear',Math.PI]]){
 $(id).onclick=()=>{body.rotation.set(0,angle,0);draw()}
}
let lastPointer
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);lastPointer=e}
canvas.onpointermove=e=>{
 if(!lastPointer||!canvas.hasPointerCapture(e.pointerId))return
 body.rotation.y+=(e.clientX-lastPointer.clientX)*.014
 body.rotation.x=T.MathUtils.clamp(body.rotation.x+(e.clientY-lastPointer.clientY)*.012,-1.55,1.55)
 lastPointer=e
 draw()
}
canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.001))}
function pose(points){
 body.visible=!!points
 $('hint').textContent=points?'':'這一格無法辨識單人姿勢'
 if(!points)return draw()
 for(const [i,m] of joints){
  m.visible=!!points[i]
  if(m.visible)m.position.copy(points[i])
 }
 edges.forEach(([a,b],i)=>{
  const m=bones[i]
  m.visible=!!(points[a]&&points[b])
  if(!m.visible)return
  const delta=points[b].clone().sub(points[a])
  m.position.copy(points[a]).lerp(points[b],.5)
  m.scale.y=delta.length()
  m.quaternion.setFromUnitVectors(up,delta.normalize())
 })
 head.visible=!!(points[7]&&points[8])
 if(head.visible)head.position.copy(points[7]).lerp(points[8],.5)
 nose.visible=!!points[0]
 if(nose.visible)nose.position.copy(points[0])
 draw()
}
let frames=[],index=0,playing=false,clock=0,job,model
const timeline=$('time')
function showTime(){
 document.querySelector('output').textContent=frames[index].time.toFixed(2)+' / '+frames.at(-1).time.toFixed(2)+' 秒'
}
function display(i){
 index=Math.max(0,Math.min(frames.length-1,i))
 const frame=frames[index]
 if(!frame)return
 timeline.value=index
 pose(frame.points)
 showTime()
 if(video.readyState>=1&&!video.hidden)video.currentTime=frame.time
}
function pause(){
 playing=false
 $('play').textContent='播放'
 cancelAnimationFrame(clock)
}
function step(i){pause();display(i)}
timeline.oninput=()=>step(+timeline.value)
$('prev').onclick=()=>step(index-1)
$('next').onclick=()=>step(index+1)
$('source').onclick=()=>{
 video.hidden=!video.hidden
 $('source').textContent=video.hidden?'顯示原片':'隱藏原片'
 display(index)
}
$('play').onclick=()=>{
 if(playing)return pause()
 if(frames.length<2)return
 if(index===frames.length-1)display(0)
 playing=true
 $('play').textContent='暫停'
 let time=frames[index].time
 let last=performance.now()
 function tick(now){
  time+=(now-last)*.001*Number($('speed').value)
  last=now
  let i=index
  while(frames[i+1]?.time<=time)i++
  if(i!==index)display(i)
  if(i===frames.length-1)return pause()
  clock=requestAnimationFrame(tick)
 }
 clock=requestAnimationFrame(tick)
}
function wait(v,event,signal){
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(fail,15000)
  function finish(){
   clearTimeout(timer)
   v.removeEventListener(event,success)
   v.removeEventListener('error',fail)
   signal.removeEventListener('abort',fail)
  }
  function success(){finish();resolve()}
  function fail(){finish();reject(Error('讀取影片失敗，請改用 H.264 MP4。'))}
  v.addEventListener(event,success)
  v.addEventListener('error',fail)
  signal.addEventListener('abort',fail)
 })
}
$('file').onchange=async e=>{
 const file=e.target.files[0]
 if(!file)return
 e.target.value=''
 job?.abort()
 job=new AbortController()
 const {signal}=job
 pause()
 frames=[]
 timeline.max=0
 $('progress').value=0
 $('panel').hidden=true
 $('status').textContent='正在讀取影片與本機模型…'
 const reader=document.createElement('video')
 reader.muted=reader.playsInline=true
 reader.preload='auto'
 URL.revokeObjectURL(video.src)
 video.src=reader.src=URL.createObjectURL(file)
 video.hidden=false
 $('source').textContent='隱藏原片'
 try{
  await wait(reader,'loadeddata',signal)
  if(!Number.isFinite(reader.duration)||!reader.duration)throw Error('無法取得片長，請重新匯出影片。')
  renderer??=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
  renderer.setPixelRatio(Math.min(2,devicePixelRatio))
  model??=initialize().catch(()=>{model=null;throw Error('模型載入失敗，請確認連線並重試。')})
  const detector=await model
  const count=Math.min(3600,Math.max(2,Math.ceil(reader.duration*24)))
  let found=0
  for(let i=0;i<count;i++){
   if(signal.aborted)return
   const time=i*reader.duration/count
   if(i){
    const ready=wait(reader,'seeked',signal)
    reader.currentTime=time
    await ready
   }
   if(signal.aborted)return
   const result=detector.detect(reader).worldLandmarks
   const landmarks=result.length===1?result[0]:null
   const points=landmarks?.map(p=>p.visibility>=.55?new T.Vector3(p.x,-p.y,-p.z):null)
   const valid=points&&edges.filter(([a,b])=>points[a]&&points[b]).length>=5
   frames.push({time,points:valid?points:null})
   timeline.max=i
   if(valid&&++found===1){
    $('panel').hidden=false
    resize()
    display(i)
   }
   $('progress').value=(i+1)/count
   $('status').textContent='建模中 '+(i+1)+' / '+count+(found?' · 可先旋轉或播放':'')
   if(found)showTime()
  }
  $('status').textContent=found?'已完成 · '+found+' / '+count+' 格可辨識，拖曳人體切換視角。':'未辨識到單人姿勢。請換一段光線充足、全身入鏡的影片。'
 }catch(error){
  if(!signal.aborted)$('status').textContent=error.message+' 可改用雙片比較。'
 }finally{
  reader.removeAttribute('src')
  reader.load()
 }
}
