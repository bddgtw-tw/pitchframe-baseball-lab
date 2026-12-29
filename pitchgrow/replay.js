import {retarget,between,fillShortGaps,proportions,fitBody} from './rig.js?v=20261229b'
import * as T from './three.js'
let sample=null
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
import {mannequin,demo,standing} from './avatar.js?v=20261229b'
import {skeleton} from './skeleton.js?v=20261229b'
const figure=new T.Group()
body.add(figure)
const wooden=new T.Group()
figure.add(wooden)
const paint=mannequin(wooden)
import {measuredFigure,readFrames} from './measured.js?v=20261229b'
import {createBall} from './ball.js?v=20261229b'
import {lesson,stepAt} from './lesson.js?v=20261229b'
const measured=measuredFigure(figure),ball=createBall(body)
let teach
const overlay=skeleton(body)
const layers=[figure,overlay.dots,overlay.links]
const controls=[...document.querySelectorAll('#layers button')]
function applyLayers(){
 layers.forEach((layer,i)=>layer.visible=controls[i].getAttribute('aria-pressed')==='true')
 $('legend').hidden=!overlay.dots.visible
 draw()
}
controls.forEach((button,i)=>button.onclick=()=>{
 button.setAttribute('aria-pressed',String(!layers[i].visible))
 if(controls.every(b=>b.getAttribute('aria-pressed')==='false')){
  const defaults=i===0?[1,2]:[0]
  defaults.forEach(j=>controls[j].setAttribute('aria-pressed','true'))
 }
 applyLayers()
})
import {createFloor,slopeDegrees} from './floor.js?v=20261229b'
const updateFloor=createFloor(body)
let renderer
applyLayers()
function draw(){
 if(renderer&&canvas.clientWidth)renderer.render(scene,camera)
}
function resize(){
 if(!renderer||!canvas.clientWidth)return
 const ratio=canvas.clientWidth/canvas.clientHeight
 camera.right=Math.max(sample?1.73:1.02,ratio*(sample?1.19:1.02))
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
// Demo cameras: the two side views are dead level and square to the throw. The catcher looks down slightly.
const LEVEL={front:0,side:.12,rear:0}
for(const [id,angle] of [['front',0],['side',Math.PI/2],['rear',Math.PI]]){
 $(id).onclick=()=>{body.rotation.set(sample?LEVEL[id]:.27,sample&&id==="side"?-angle:angle,0);draw()}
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
function pose(points,frame){
 body.visible=!!points
 $('hint').textContent=points?'':'這一格無法辨識單人姿勢'
 if(!points)return draw()
 const recorded=!!frame?.facing
 wooden.visible=!recorded
 measured.group.visible=ball.group.visible=recorded
 if(recorded){
  measured.update(points,frame.facing,ball.released(frame))
  ball.update(frame)
 }else paint(points)
 overlay.update(points)
 const floorY=sample?-1:$('demo').hidden?-.94:Math.min(points[27].y,points[28].y)-.094
 updateFloor(points,floorY,!!sample,recorded?frame.ground:null)
 draw()
}
function setup(){
 renderer??=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
 renderer.setPixelRatio(Math.min(2,devicePixelRatio))
 resize()
}
try{
 setup()
 body.rotation.set(.27,-.12,0)
 pose(retarget(demo()))
 let pitching=true
 $('demo').onclick=()=>{
  pitching=!pitching
  pose(retarget(pitching?demo():standing()))
  $('demo').textContent=pitching?'切換至站姿':'切換至投球姿勢'
 }
}catch{
 $('status').textContent='請開啟 WebGL 或使用雙片比較。'
}
let profile=proportions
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
 pose(frame.points,frame)
 if(sample){showLesson();$('hint').textContent='棒球位置為推估'}
 if(frame.filled)$('hint').textContent='補格推估 · 請對照原片'
 else if(frame.uncertain)$('hint').textContent='部分關節可信度低，請對照原片'
 showTime()
 if(video.readyState>=1&&!video.hidden)video.currentTime=frame.time
}
function pause(){
 playing=false
 $('play').textContent='播放'
 cancelAnimationFrame(clock)
}
function showLesson(){
 const now=stepAt(sample.events,index)
 if($('lesson').dataset.step===sample.id+now)return
 $('lesson').dataset.step=sample.id+now
 $('events').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-current',String(i===now)))
 teach(sample,now)
}
let interacted=false
function step(i){interacted=true;pause();display(i)}
timeline.oninput=()=>step(+timeline.value)
let holdTimer
function stopHold(){clearTimeout(holdTimer)}
window.addEventListener('blur',stopHold)
document.addEventListener('visibilitychange',stopHold)
document.addEventListener('pointerdown',stopHold,true)
for(const [button,delta] of [[$('prev'),-1],[$('next'),1]]){
 button.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||!frames.length)return
  button.setPointerCapture(e.pointerId)
  const clip=frames
  function advance(delay){
   if(clip!==frames||button.disabled)return
   step(index+delta)
   if(index+delta>=0&&index+delta<frames.length)
    holdTimer=setTimeout(()=>advance(100),delay)
  }
  advance(350)
 }
 button.onpointerup=button.onpointercancel=button.onlostpointercapture=stopHold
 button.oncontextmenu=e=>e.preventDefault()
 // Pointer input already stepped on press. Keep keyboard and assistive clicks.
 button.onclick=e=>{if(e.detail===0)step(index+delta)}
}
$('source').onclick=()=>{
 video.hidden=!video.hidden
 $('source').textContent=video.hidden?'顯示原片':'隱藏原片'
 display(index)
}
$('play').onclick=()=>{
 interacted=true
 if(playing)return step(index)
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
  if(i===frames.length-1){
   if(!sample)return pause()
   time=0
   display(0)
  }
  const a=frames[index],b=frames[index+1]
  if(!sample&&a.points&&b.points&&b.time-a.time<=.13&&time>a.time){
   pose(between(a.points,b.points,(time-a.time)/(b.time-a.time),profile))
   $('hint').textContent=a.uncertain||b.uncertain?'補間 · 部分關節可信度低':'補間推估'
  }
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
 sample=null
 $('front').textContent='原視角'
 $('side').textContent='側面'
 $('rear').textContent='背面'
 picker.value=''
 $('events').hidden=$('lesson').hidden=$('slope').hidden=true
 profile=proportions
 $('fit').textContent=''
 frames=[]
 interacted=false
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
  setup()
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
   const raw=landmarks?.map(p=>new T.Vector3(p.x,-p.y,-p.z))
   const valid=raw&&raw.every(p=>Number.isFinite(p.lengthSq()))&&
    edges.filter(([a,b])=>landmarks[a].visibility>=.55&&landmarks[b].visibility>=.55).length>=5
   const uncertain=valid&&[11,12,13,14,15,16,23,24,25,26,27,28].some(j=>landmarks[j].visibility<.55)
   const points=valid?retarget(raw,frames.at(-1)?.points):null
   frames.push({time,points,uncertain,multiple:result.length>1,raw:valid?raw:null,visibility:landmarks?.map(p=>p.visibility)})
   timeline.max=i
   if(valid&&++found===1){
    $('panel').hidden=false
    $('transport').hidden=false
    $('source').hidden=false
    $('demo').hidden=true
    body.rotation.set(.27,0,0)
    camera.zoom=1
    resize()
    display(i)
   }
   $('progress').value=(i+1)/count
   $('status').textContent='建模中 '+(i+1)+' / '+count+(found?' · 預設比例預覽':'')
   if(found)showTime()
  }
  const fit=fitBody(frames)
  profile=fit.profile
  $('fit').textContent=fit.summary
  for(const [i,frame] of frames.entries()){
   if(frame.raw)frame.points=retarget(frame.raw,frames[i-1]?.points,profile)
   delete frame.raw
   delete frame.visibility
  }
  const filled=fillShortGaps(frames,profile)
  if(found&&!playing)display(index)
  $('status').textContent=found?'已完成 · 辨識 '+found+' 格，補 '+filled+' 格，缺 '+(count-found-filled)+' 格。':'未辨識到單人姿勢。請換一段光線充足、全身入鏡的影片。'
  if(found&&!interacted)$('play').click()
 }catch(error){
  if(!signal.aborted)$('status').textContent=error.message+' 可改用雙片比較。'
 }finally{
  reader.removeAttribute('src')
  reader.load()
 }
}

const picker=$('pitch')
let samples=[],ranked=0
async function loadPitch(){
 job?.abort()
 job=new AbortController()
 const {signal}=job
 pause()
 const selected=samples.find(item=>item.id===picker.value)
 if(!selected)return
 $('status').textContent='載入 Driveline 動捕資料…'
 try{
  const response=await fetch('./obp/'+selected.id+'.json?v=20261229b',{signal})
  const data=await response.json()
  if(signal.aborted)return
  setup()
  sample=selected
  $('front').textContent='側視'
  $('side').textContent='捕手'
  $('rear').textContent='反側'
  frames=readFrames(data)
  for(const frame of frames)frame.ground=data.ground
  measured.load(data.body,sample.hand==='右')
  ball.load(frames,sample.events[3],sample.hand==='右',data.plate,sample.speed)
  $('panel').hidden=false
  $('transport').hidden=false
  $('source').hidden=video.hidden=true
  $('demo').hidden=true
  $('events').hidden=$('lesson').hidden=false
  $('progress').value=0
  $('fit').textContent=''
  $('status').textContent=sample.hand+'投 · '+sample.age+' 歲 · '+sample.speed+' mph · 量測排名 '+sample.rank+' / '+ranked+' · '+sample.id
  $('slope').hidden=false
  $('slope').textContent='投手丘坡度約 '+slopeDegrees(data.ground).toFixed(1)+'°，藍色地面為水平'
  timeline.max=frames.length-1
  body.rotation.set(LEVEL.front,0,0)
  camera.zoom=1
  resize()
  display(0)
  $('play').click()
 }catch(error){
  if(!signal.aborted)$('status').textContent='示範載入失敗，請重新選球或匯入影片。'
 }
}
async function initSamples(){
 try{
  const list=await (await fetch('./obp/index.json?v=20261229b')).json()
  samples=list.pitches
  ranked=list.ranked
  teach=lesson($('lesson'),list.norms)
  new Set(samples.map(item=>item.group)).forEach(name=>{
   const group=document.createElement('optgroup')
   group.label=name
   for(const item of samples.filter(item=>item.group===name)){
    group.append(new Option(name+' · '+item.hand+'投 '+item.speed+' mph · 臂角 '+item.angle+'°',item.id))
   }
   picker.append(group)
  })
  picker.onchange=loadPitch
  if(!job){picker.value=samples[0].id;loadPitch()}
 }catch{
  if(!job)$('status').textContent='無法讀取示範清單，仍可匯入影片。'
 }
}
$('events').querySelectorAll('button').forEach((button,i)=>{
 button.onclick=()=>step(sample.events[i])
})
initSamples()
