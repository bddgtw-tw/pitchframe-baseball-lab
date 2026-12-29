import {retarget,between,fillShortGaps,proportions,fitBody} from './rig.js?v=20261229s'
import * as T from './three.js'
let sample=null
const $=id=>document.getElementById(id)
window.asset=name=>new URL(name,location.href).href
const video=document.querySelector('video')
const canvas=document.querySelector('canvas')
const scene=new T.Scene()
import {finish,when,REST} from './pace.js?v=20261229s'
import {createLens} from './lens.js?v=20261229s'
const lens=createLens()
const body=new T.Group()
const sky=new T.HemisphereLight(0xffffff,0x648392,2)
scene.add(body,sky)
const sun=new T.DirectionalLight(0xffffff,2)
sun.position.set(3,4,5)
scene.add(sun)
const edges=[[11,12],[11,13],[13,15],[15,19],[12,14],[14,16],[16,20],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28],[27,31],[28,32],[27,29],[28,30],[29,31],[30,32]]
import {mannequin,demo,standing} from './avatar.js?v=20261229s'
import {skeleton} from './skeleton.js?v=20261229s'
const figure=new T.Group()
body.add(figure)
const wooden=new T.Group()
figure.add(wooden)
const paint=mannequin(wooden)
import {BALL,measuredFigure,readFrames} from './measured.js?v=20261229s'
import {createBall} from './ball.js?v=20261229s'
import {place} from './release.js?v=20261229s'
import {createCloseup} from './closeup.js?v=20261229s'
import {createMarks} from './marks.js?v=20261229s'
import {createPicker,picture,slot} from './picker.js?v=20261229s'
import {createMotion,createCharts} from './motion.js?v=20261229s'
import {createLayers} from './layers.js?v=20261229s'
import {lesson,stepAt} from './lesson.js?v=20261229s'
import {toyFigure,loadToy,readAxes} from './toy/toy.js?v=20261229s'
import {plastic,studio} from './toy/look.js?v=20261229s'
const measured=measuredFigure(figure),ball=createBall(body)
let toy,arriving
// Always on screen, so a screenshot keeps it: what the replay is and is not.
const CAVEAT={pitch:'成人示範・不是兒童標準、不是診斷｜手指與球是示意',clip:'手機影片是單鏡頭 AI 推估・不代表實際控球、轉速或精準角度'}
// The body is one download for all pitches. If it fails the simple figure stands in, and the next pitch tries again.
const fetchToy=()=>arriving??=loadToy().catch(()=>{arriving=null})
let teach
const overlay=skeleton(body)
const marks=createMarks(body,$('stage')),closeup=createCloseup($('stage'),body,()=>slowly())
let posed=null // the pose on screen: points and time
const motion=createMotion(body,$('stage')),charts=createCharts($('charts'),i=>step(i))
let moving=null // centre of mass and speeds of the pitch shown
const still=()=>!playing&&sample.events.indexOf(index)>0
const layers=createLayers($('layers'),$('tune'),on=>{
 figure.visible=on.body
 toy?.guides(on.guide)
 overlay.dots.visible=on.dots
 overlay.links.visible=on.links
 ball.carried.visible=on.hand
 ball.flown.visible=on.fly
 $('legend').hidden=!on.dots
 marks.group.visible=on.angle
 $('stage').classList.toggle('plain',!on.angle)
 closeup.show(on.near)
 motion.show(on)
 charts.show(on)
 if(on.mass||on.speed||on.order)fetchMotion()
 draw()
})
import {groundLevel} from './mound.js?v=20261229s'
import {createViews,subject} from './views.js?v=20261229s'
import {createFloor} from './floor.js?v=20261229s'
const updateFloor=createFloor(body)
const light=studio(scene,body,updateFloor,[sky,sun])
let renderer
// Zoomed in this far the ball is easy to see: no rim round it then, and no line over the grip.
const A=new T.Vector3(),B=new T.Vector3()
function large(){
 A.setFromMatrixPosition(ball.group.children[0].matrixWorld)
 B.setFromMatrixColumn(lens.camera.matrixWorld,1).multiplyScalar(BALL*2).add(A)
 return (B.project(lens.camera).y-A.project(lens.camera).y)/2*canvas.clientHeight>32
}
function draw(){
 updateFloor.group.visible=body.rotation.x>-.01 // the ground must not hide a view from below
 if(!renderer||!canvas.clientWidth)return
 body.position.copy(shown.track[index]??shown.track[0])
 if(part&&shown.track[index+1])body.position.lerp(shown.track[index+1],part)
 light.aim(body.position)
 body.position.applyEuler(body.rotation).negate() // the camera travels with the pitcher
 body.updateMatrixWorld()
 lens.camera.updateMatrixWorld()
 const near=posed&&closeup.place(posed.time,!playing)
 marks.place(lens.camera,canvas.clientWidth,canvas.clientHeight,[[canvas.clientWidth-96,0,canvas.clientWidth,58],[0,0,180,42],[0,canvas.clientHeight-26,320,canvas.clientHeight],...(near?[near]:[])])
 motion.place(lens.camera,canvas.clientWidth,canvas.clientHeight)
 const big=large()
 motion.close(big)
 ball.rim.visible=!big
 renderer.render(scene,lens.camera)
 if(near)closeup.render(renderer,scene,posed.points,near,canvas.clientHeight,[marks.group,motion.mass,motion.joint,ball.trail,ball.rim,updateFloor.group])
}
// One size for the whole motion, so nothing leaves the picture or changes scale while it plays.
let index=0,part=0 // frame shown, and how far on to the next
let shown=subject([{points:retarget(demo())}])
function resize(){
 if(!renderer||!canvas.clientWidth)return
 lens.layout(canvas.clientWidth,canvas.clientHeight)
 renderer.setSize(canvas.clientWidth,canvas.clientHeight,false)
 draw()
}
new ResizeObserver(resize).observe(canvas)
function zoom(factor){
 lens.zoom(factor)
 resize()
}
$('zoom').onclick=()=>zoom(1.2)
$('out').onclick=()=>zoom(1/1.2)
const angles=createViews($('views'),$('viewnote'),$('lenses'),(angle,focal)=>{
 if(angle)body.rotation.set(...angle,0)
 lens.fit(shown,body.rotation,focal,!angle)
 resize()
})
let lastPointer
const fingers=new Map() // two of them pinch
const spread=()=>{const [a,b]=[...fingers.values()];return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)}
let tap=null // a press that has not moved yet
canvas.onpointerdown=e=>{tap=fingers.size?null:e;canvas.setPointerCapture(e.pointerId);fingers.set(e.pointerId,e);lastPointer=e}
canvas.onpointerup=canvas.onpointercancel=e=>{
 if(e.type==='pointerup'&&tap&&sample&&!playing){
  const chosen=motion.pick(e.offsetX,e.offsetY,index,lens.camera,canvas.clientWidth,canvas.clientHeight)
  if(chosen!==null){motion.update(index,still());layers.set('joint',chosen)}
 }
 tap=null
 fingers.delete(e.pointerId);lastPointer=[...fingers.values()][0]}
canvas.onpointermove=e=>{
 if(!lastPointer||!fingers.has(e.pointerId))return
 if(tap&&Math.hypot(e.clientX-tap.clientX,e.clientY-tap.clientY)<6)return
 tap=null
 if(fingers.size===2){
  const before=spread()
  fingers.set(e.pointerId,e)
  if(before)zoom(spread()/before)
  return
 }
 fingers.set(e.pointerId,e)
 body.rotation.y+=(e.clientX-lastPointer.clientX)*.014
 body.rotation.x=T.MathUtils.clamp(body.rotation.x+(e.clientY-lastPointer.clientY)*.012,-1.55,1.55)
 lastPointer=e
 angles.free()
 draw()
}
canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.001))}
function pose(points,frame){
 body.visible=!!points
 posed=points&&sample?{points,time:frame.time}:null
 $('hint').textContent=points?'':'這一格無法辨識單人姿勢'
 if(!points)return draw()
 const recorded=!!frame?.facing
 wooden.visible=!recorded
 measured.group.visible=recorded&&!toy
 if(toy)toy.group.visible=recorded
 if(renderer)light.use(recorded&&!!toy,renderer)
 if(!recorded)ball.group.visible=false
 if(recorded){
  const since=ball.since(frame)
  toy?toy.update(points,frame.facing,since):measured.update(points,frame.facing,since>0)
  ball.update(frame)
 }else paint(points)
 overlay.update(points)
 const floorY=sample?-1:$('demo').hidden?-.94:Math.min(points[27].y,points[28].y)-.094
 updateFloor(points,floorY,recorded?frame.mound:null)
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
let frames=[],playing=false,clock=0,job,model
const timeline=$('time')
function showTime(){
 document.querySelector('output').textContent=frames[index].time.toFixed(2)+' / '+frames.at(-1).time.toFixed(2)
}
// The pose between two recorded frames. The recordings hold 360 frames a second round release but only 90 at the end,
// where slow playing would show single steps.
const mid=[]
function tween(a,b,t){
 if(!t||!b)return a
 a.points.forEach((p,i)=>{mid[i]=(mid[i]??p.clone()).lerpVectors(p,b.points[i],t)})
 toy?.blend(mid,a.points,b.points,t)
 return {...a,points:mid,facing:Object.fromEntries(Object.entries(a.facing).map(([k,q])=>[k,q.clone().slerp(b.facing[k],t)])),time:a.time+(b.time-a.time)*t}
}
function display(i,on=0){
 index=Math.max(0,Math.min(frames.length-1,i))
 const frame=frames[index]
 if(!frame)return
 timeline.value=index
 part=index<frames.length-1?on:0
 const now=part?tween(frame,frames[index+1],part):frame
 pose(now.points,now)
 if(sample)showLesson()
 if(sample){motion.update(index,still(),part);charts.place(index,part)}
 marks.show(sample&&!playing?sample.events.indexOf(index):-1,frames,sample)
 if(!playing)draw()
 if(frame.filled)$('hint').textContent='補格推估 · 請對照原片'
 else if(frame.uncertain)$('hint').textContent='部分關節可信度低，請對照原片'
 showTime()
 if(video.readyState>=1&&!video.hidden)video.currentTime=frame.time
}
const HOLD=.8 // seconds
let resting=false // a demo opens still, at the top of the leg lift; the first play then runs the whole pitch
function mark(on){
 playing=on
 $('play').textContent=on?'❚❚':'▶'
 $('play').setAttribute('aria-label',on?'暫停':'播放')
}
$('about').onclick=()=>$('info').showModal()
$('info').onclick=e=>{if(e.target===$('info')||e.target.id==='close')$('info').close()}
function pause(){
 mark(false)
 $('slow').hidden=true
 cancelAnimationFrame(clock)
}
let steps=[] // where each of the five phases starts
function showLesson(){
 const now=stepAt(steps,index)
 if($('lesson').dataset.step===sample.id+now)return
 $('lesson').dataset.step=sample.id+now
 $('events').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-current',String(i===now)))
 teach(sample,now)
}
let interacted=false
function step(i){interacted=true;resting=false;pause();display(i)}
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
 if(resting||index===frames.length-1)display(0)
 resting=false
 mark(true)
 motion.update(index,false)
 marks.show(-1) // numbers only on a key moment that stands still
 // The recordings start and stop close to the pitch, so hold the first pose for a moment; the last one stays.
 let time=frames[index].time-(sample&&index===0?HOLD*Number($('speed').value):0)
 let last=performance.now(),ending=null // set once the finish slows down
 function tick(now){
  // Most recordings stop while the body still moves, so the finish slows down and comes to rest, see pace.js.
  const speed=Number($('speed').value),end=frames.at(-1).time,release=sample?frames[sample.events[3]].time:Infinity
  if(ending)time=ending.start+ending.at((now-ending.since)*.001)
  else{
   time+=(now-last)*.001*speed
   if(sample){
    const plan=finish(end-release,speed),start=release+plan.from
    if(time>=start){
     ending={...plan,start,since:now-when(plan,time-start)*1000}
     $('slow').hidden=plan.pace>speed*.6
    }
   }
  }
  last=now
  let i=index
  while(frames[i+1]?.time<=time+1e-6)i++
  if(sample){
   const a=frames[i],b=frames[i+1]
   if(i!==index||b&&time>a.time)display(i,b?T.MathUtils.clamp((time-a.time)/(b.time-a.time),0,1):0)
  }else if(i!==index)display(i)
  if(i===frames.length-1&&!(ending&&now-ending.since<(ending.long+REST)*1000))return pause()
  const a=frames[index],b=frames[index+1]
  if(!sample&&a.points&&b.points&&b.time-a.time<=.13&&time>a.time){
   part=(time-a.time)/(b.time-a.time)
   pose(between(a.points,b.points,(time-a.time)/(b.time-a.time),profile))
   $('hint').textContent=a.uncertain||b.uncertain?'補間 · 部分關節可信度低':'補間推估'
  }
  clock=requestAnimationFrame(tick)
 }
 clock=requestAnimationFrame(tick)
}
// The hand round release, .18 s of recording shown in 5 s; then it stands still again.
function slowly(){
 if(!sample)return
 interacted=true
 resting=false
 pause()
 const release=frames[sample.events[3]].time,from=release-.08,to=Math.min(release+.1,frames.at(-1).time),since=performance.now()
 mark(true)
 motion.update(index,false)
 marks.show(-1)
 $('slow').hidden=false
 function tick(now){
  const time=Math.min(to,from+Math.max(0,(now-since)/1000-.4)*.036)
  let i=0
  while(frames[i+1]?.time<=time+1e-6)i++
  const a=frames[i],b=frames[i+1]
  display(i,b?T.MathUtils.clamp((time-a.time)/(b.time-a.time),0,1):0)
  if(time>=to){const at=index;pause();return display(at)}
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
 resting=false
 $('events').hidden=$('lesson').hidden=true
 $('pitch').innerHTML='<b>影片</b>'
 $('stage').removeAttribute('aria-busy')
 layers.recorded(false)
 moving=null
 motion.clear()
 closeup.clear()
 charts.clear()
 marks.show(-1)
 ball.clear()
 $('facts').textContent=''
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
    shown=subject([{points}])
    angles.use('clip')
    $('caveat').textContent=CAVEAT.clip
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
  if(found){shown=subject(frames);angles.use('clip')}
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

// A small second file, only read when a layer needs it.
async function fetchMotion(){
 const pitch=sample
 if(!pitch||moving===pitch.id)return
 moving=pitch.id
 try{
  const data=await (await fetch('./obp/motion/'+pitch.id+'.json?v=20261229s')).json()
  if(sample!==pitch)return
  motion.load(frames,data,pitch,frames[0].mound)
  charts.load(frames,data,pitch)
  motion.update(index,still())
  charts.place(index)
  motion.show(layers.on)
  draw()
 }catch{if(moving===pitch.id)moving=null}
}
let samples=[],ranked=0,picker
async function loadPitch(selected){
 job?.abort()
 job=new AbortController()
 const {signal}=job
 pause()
 $('stage').setAttribute('aria-busy','true')
 $('status').textContent=''
 try{
  const waiting=fetchToy()
  const response=await fetch('./obp/'+selected.id+'.json?v=20261229s',{signal})
  const data=await response.json()
  const asset=await waiting
  if(signal.aborted)return
  setup()
  if(asset)toy??=toyFigure(figure,asset,plastic())
  sample=selected
  frames=readFrames(data)
  for(const frame of frames)frame.mound=data.mound
  steps=[...sample.events,frames.findIndex(f=>f.time>=frames[sample.events[3]].time+.06)]
  const right=sample.hand==='右'
  if(toy)toy.load(data.body,right,frames,readAxes(data))
  else measured.load(data.body,right)
  ball.load(frames,sample.events[0],sample.events[3],right,data.plate,sample.speed,toy?place:undefined)
  $('panel').hidden=false
  $('transport').hidden=false
  $('source').hidden=video.hidden=true
  $('demo').hidden=true
  $('events').hidden=$('lesson').hidden=false
  $('pitch').innerHTML=picture(sample)+'<b>'+(sample.finish?'看收尾':'PR '+sample.pr)+'</b><b>'+slot(sample)+' '+sample.speed+'<small> mph</small></b>'
  $('pitch').setAttribute('aria-label','選球，現在是'+(sample.finish?'':'PR '+sample.pr+'，')+sample.hand+'投，'+slot(sample)+'，'+sample.speed+' mph')
  $('pitchname').textContent='投手 '+sample.user
  $('progress').value=0
  $('fit').textContent=''
  $('status').textContent=''
  $('facts').textContent=sample.hand+'投 · '+sample.age+' 歲 · '+sample.speed+' mph · 放球後 '+sample.after.toFixed(2)+' 秒 · 量測 '+sample.rank+'/'+ranked
  $('slope').textContent='投手丘坡度 '+data.mound.slope.toFixed(1)+'°（實測）'
  moving=null
  motion.load(frames,null,sample,data.mound)
  charts.clear()
  closeup.load(frames,sample)
  layers.recorded(true)
  timeline.max=frames.length-1
  shown=subject(frames,groundLevel(data.mound)-.05)
  angles.use('pitch')
  $('caveat').textContent=CAVEAT.pitch
  resize()
  resting=true
  display(sample.events[0])
  layers.show()
 }catch(error){
  if(!signal.aborted){
   $('status').textContent='示範載入失敗，請重新選球或匯入影片。'
   if(!frames.length)wooden.visible=true
   draw()
  }
 }finally{
  if(job.signal===signal)$('stage').removeAttribute('aria-busy')
 }
}
async function initSamples(){
 wooden.visible=false // the pitcher is on the way: no stand-in unless that fails
 draw()
 try{
  const list=await (await fetch('./obp/picks.json?v=20261229s')).json()
  samples=list.pitches
  ranked=list.ranked
  teach=lesson($('lesson'),list.norms)
  picker=createPicker($('picker'),samples,loadPitch)
  $('pitch').onclick=()=>picker.open(sample?.id)
  if(!job)loadPitch(samples[0])
 }catch{
  if(!job){
   $('status').textContent='無法讀取示範清單，仍可匯入影片。'
   wooden.visible=true
   draw()
  }
 }
}
$('events').querySelectorAll('button').forEach((button,i)=>{
 button.onclick=()=>step(sample.events[i]??frames.length-1) // the finish is where the recording ends
})
layers.show()
initSamples()
