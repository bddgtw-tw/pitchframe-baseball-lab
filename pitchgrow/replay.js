import {retarget,proportions,fitBody} from './rig.js'
import * as T from './three.js'
import {HIDDEN,PoseTrack,person,tween} from './pose-filter.js'
import {readFrameTimes,planFrames} from './frame-times.js'
import {openFrames} from './frame-reader.js'
import {createDetector} from './pose-source.js'
const $=id=>document.getElementById(id)
window.asset=name=>new URL(name,location.href).href
const video=document.querySelector('video')
let canvas=document.querySelector('canvas')
const scene=new T.Scene()
const camera=new T.OrthographicCamera(-1,1,1,-1,.01,20)
camera.position.z=5
const body=new T.Group()
scene.add(body,new T.HemisphereLight(0xffffff,0x648392,2))
const sun=new T.DirectionalLight(0xffffff,2)
sun.position.set(3,4,5)
scene.add(sun)
const edges=[[11,12],[11,13],[13,15],[15,19],[12,14],[14,16],[16,20],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28],[27,31],[28,32],[27,29],[28,30],[29,31],[30,32]]
import {mannequin,demo,standing} from './avatar.js'
const paint=mannequin(body)
const grid=new T.GridHelper(4,20,0x527184,0x395263)
grid.material.transparent=true
grid.material.opacity=.35
grid.position.y=-.8
body.add(grid)
let renderer
function draw(){
 if(renderer&&canvas.clientWidth)renderer.render(scene,camera)
}
function resize(){
 if(!renderer||!canvas.clientWidth)return
 const ratio=canvas.clientWidth/canvas.clientHeight
 camera.right=Math.max(1.02,ratio*1.02)
 camera.left=-camera.right
 camera.top=camera.right/ratio
 camera.bottom=-camera.top
 camera.updateProjectionMatrix()
 renderer.setSize(canvas.clientWidth,canvas.clientHeight,false)
 draw()
}
const watcher=new ResizeObserver(resize)
function zoom(factor){
 camera.zoom=T.MathUtils.clamp(camera.zoom*factor,.5,4)
 resize()
}
$('zoom').onclick=()=>zoom(1.2)
$('out').onclick=()=>zoom(1/1.2)
for(const [id,angle] of [['front',0],['side',Math.PI/2],['rear',Math.PI]]){
 $(id).onclick=()=>{body.rotation.set(0,angle,0);draw()}
}
// 單指旋轉，雙指縮放
const pointers=new Map()
function release(e){pointers.delete(e.pointerId)}
function move(e){
 const last=pointers.get(e.pointerId)
 if(!last)return
 const now={x:e.clientX,y:e.clientY}
 if(pointers.size===1){
  body.rotation.y+=(now.x-last.x)*.014
  body.rotation.x=T.MathUtils.clamp(body.rotation.x+(now.y-last.y)*.012,-1.55,1.55)
  draw()
 }else if(pointers.size===2){
  const other=[...pointers].find(([id])=>id!==e.pointerId)[1]
  zoom(Math.hypot(now.x-other.x,now.y-other.y)/Math.max(1,Math.hypot(last.x-other.x,last.y-other.y)))
 }
 pointers.set(e.pointerId,now)
}
let lost=0
function bind(){
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})}
 canvas.onpointermove=move
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=release
 canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.001))}
 canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault()
  $('hint').textContent='3D 畫面中斷，正在恢復…'
  // 瀏覽器通常會自行恢復；兩秒內沒有恢復就換一塊新畫布
  clearTimeout(lost)
  lost=setTimeout(rebuild,2000)
 })
 canvas.addEventListener('webglcontextrestored',()=>{
  clearTimeout(lost)
  setTimeout(()=>{resize();refresh()})
 })
 watcher.observe(canvas)
}
bind()
function rebuild(){
 watcher.disconnect()
 pointers.clear()
 renderer?.dispose()
 renderer=null
 const fresh=canvas.cloneNode()
 canvas.replaceWith(fresh)
 canvas=fresh
 bind()
 try{setup();refresh()}
 catch{$('hint').textContent='此裝置的 3D 暫時無法使用，請重新整理頁面。'}
}
function pose(points){
 body.visible=!!points
 $('hint').textContent=points?'':'這一格無法辨識單人姿勢'
 if(!points)return draw()
 paint(points)
 grid.position.y=-.94
 draw()
}
function setup(){
 renderer??=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
 renderer.setPixelRatio(Math.min(2,devicePixelRatio))
 resize()
}
let pitching=false
try{
 setup()
 body.rotation.set(.17,-.34,0)
 pose(retarget(standing()))
 $('demo').onclick=()=>{
  pitching=!pitching
  pose(retarget(pitching?demo():standing()))
  $('demo').textContent=pitching?'切換至站姿':'切換至投球姿勢'
 }
}catch{
 $('status').textContent='請開啟 WebGL 或使用雙片比較。'
}
let profile=proportions
let track=new PoseTrack(),frames=track.frames,index=0,playing=false,clock=0,job,detector
const timeline=$('time')
function showTime(){
 document.querySelector('output').textContent=frames[index].time.toFixed(2)+' / '+frames.at(-1).time.toFixed(2)+' 秒'
}
function select(i){
 index=Math.max(0,Math.min(frames.length-1,i))
 timeline.value=index
 showTime()
}
const CORE=[11,12,13,14,15,16,23,24,25,26,27,28]
const vectors=points=>Array.from({length:33},(_,i)=>new T.Vector3().fromArray(points,i*3))
// 濾波後的姿勢套到人偶比例，並標示推估或低可信度
function show(frame,moving=false){
 if(!frame.points)return pose(null)
 pose(retarget(vectors(frame.points),null,profile))
 const unsure=CORE.some(j=>frame.state[j]===HIDDEN)
 $('hint').textContent=moving?(unsure?'補間 · 部分關節可信度低':'補間推估'):frame.estimated?'補格推估 · 請對照原片':unsure?'部分關節可信度低，請對照原片':''
}
function refresh(){frames[index]?show(frames[index]):pose(retarget(pitching?demo():standing()))}
// 連續拖曳時只保留最後一次跳轉，避免手機排隊解碼
let wanted=null
function seekSource(t){
 if(video.readyState<1||video.hidden)return
 wanted=t
 if(video.seeking)return
 video.currentTime=wanted
 wanted=null
}
video.addEventListener('seeked',()=>{if(wanted!==null&&!playing)seekSource(wanted)})
function display(i){
 if(!frames.length)return
 select(i)
 refresh()
 seekSource(frames[index].target)
}
function pause(){
 playing=false
 $('play').textContent='播放'
 cancelAnimationFrame(clock)
 video.pause()
}
let interacted=false
function step(i){interacted=true;pause();display(i)}
timeline.oninput=()=>step(+timeline.value)
$('prev').onclick=()=>step(index-1)
$('next').onclick=()=>step(index+1)
$('source').onclick=()=>{
 video.hidden=!video.hidden
 $('source').textContent=video.hidden?'顯示原片':'隱藏原片'
 if(playing)return play()
 display(index)
}
$('speed').onchange=()=>{if(playing)play()}
// 播放：原片可見時以原片時間為準，骨架跟著原片走；原片隱藏或無法播放時改用計時器
function play(){
 pause()
 if(frames.length<2)return
 if(index===frames.length-1&&!building)display(0)
 playing=true
 $('play').textContent='暫停'
 const speed=Number($('speed').value)
 let time=frames[index].time,last=performance.now(),follow=false,moved=last,seen=-1
 if(!video.hidden&&video.readyState>=1){
  wanted=null
  if(Math.abs(video.currentTime-frames[index].target)>.02)video.currentTime=frames[index].target
  try{video.playbackRate=speed;follow=true;video.play().catch(()=>{follow=false})}catch{follow=false}
 }
 // 能取得「螢幕上這一格原片」的時間時，以它為準，骨架與原片才會落在同一格
 let anchor=null
 const watch=(at,info)=>{
  anchor={media:info.mediaTime,at:info.expectedDisplayTime||at}
  if(playing&&follow&&run===serial)video.requestVideoFrameCallback(watch)
 }
 const run=++serial
 if(follow)video.requestVideoFrameCallback?.(watch)
 let held=false
 function tick(now){
  if(!playing)return
  const end=frames.at(-1).time
  if(follow){
   const t=video.currentTime
   if(t!==seen){
    seen=t
    moved=now
    time=anchor?Math.min(t,anchor.media+Math.min(.05,Math.max(0,now-anchor.at)*.001)*speed):t
   }
   else if(video.ended)time=Math.max(time,end)
   else if(!held&&now-moved>1500/Math.min(1,speed*4)){follow=false;video.pause()}
  }else if(!held)time+=(now-last)*.001*speed
  last=now
  // 播放追上建模進度時稍候，不當成播完
  if(building&&time>=end-(held?.5:0)){
   if(!held&&follow)video.pause()
   held=true
   time=Math.min(time,end)
  }else if(held){
   held=false
   moved=now
   if(follow)video.play().catch(()=>{follow=false})
  }
  let i=index
  if(frames[i].time>time)i=0
  while(frames[i+1]?.time<=time)i++
  if(i!==index)select(i)
  if(i===frames.length-1&&!building){refresh();return pause()}
  const between=tween(frames[i],frames[i+1],time,track.lengths.get(frames[i].part))
  show(between,between!==frames[i])
  if(!follow&&!video.hidden&&!video.seeking)seekSource(frames[i].target)
  clock=requestAnimationFrame(tick)
 }
 clock=requestAnimationFrame(tick)
}
$('play').onclick=()=>{interacted=true;playing?step(index):play()}
let building=false,serial=0
class Stopped extends Error{}
const visible=signal=>new Promise((resolve,reject)=>{
 const check=()=>{
  if(!signal.aborted&&document.hidden)return
  document.removeEventListener('visibilitychange',check)
  signal.removeEventListener('abort',check)
  signal.aborted?reject(new Stopped()):resolve()
 }
 document.addEventListener('visibilitychange',check)
 signal.addEventListener('abort',check)
 check()
})
function wait(v,event,signal,limit=15000){
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(fail,limit)
  function finish(){
   clearTimeout(timer)
   v.removeEventListener(event,success)
   v.removeEventListener('error',fail)
   signal.removeEventListener('abort',stop)
  }
  function success(){finish();resolve()}
  function stop(){finish();reject(new Stopped())}
  function fail(){finish();reject(Error('讀取影片失敗，請改用 H.264 MP4。'))}
  if(signal.aborted)return stop()
  v.addEventListener(event,success)
  v.addEventListener('error',fail)
  signal.addEventListener('abort',stop)
 })
}
// 打開選片視窗時就開始載入模型，選好影片時多半已就緒
function warm(){
 detector??=createDetector({mode:'IMAGE',people:2,fallback:()=>initialize()})
 detector.ready.catch(()=>{detector=null})
 return detector
}
$('file').addEventListener('click',warm)
if(!navigator.connection?.saveData)(window.requestIdleCallback||setTimeout)(warm)
const sample=document.createElement('canvas'),brush=sample.getContext('2d',{alpha:false})
$('file').onchange=async e=>{
 const file=e.target.files[0]
 if(!file)return
 e.target.value=''
 job?.abort()
 const mine=job=new AbortController()
 const {signal}=mine
 pause()
 track=new PoseTrack()
 frames=track.frames
 index=0
 profile=proportions
 $('fit').textContent=''
 interacted=false
 building=true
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
 const model=warm()
 let source
 try{
  const [info]=await Promise.all([readFrameTimes(file),wait(reader,'loadeddata',signal)])
  if(!Number.isFinite(reader.duration)||!reader.duration)throw Error('無法取得片長，請重新匯出影片。')
  if(!reader.videoWidth)throw Error('這台裝置無法解碼這段影片，請改用 H.264 MP4。')
  try{setup()}catch{throw Error('此裝置無法顯示 3D。')}
  const {list}=planFrames(info?.times,reader.duration)
  const scale=Math.min(1,960/Math.max(reader.videoWidth,reader.videoHeight))
  sample.width=Math.round(reader.videoWidth*scale)
  sample.height=Math.round(reader.videoHeight*scale)
  try{await model.ready}catch{throw Error('模型載入失敗，請確認連線並重試。')}
  source=await openFrames({track:info?.track&&{...info.track,file},list,async seek(target){
   if(Math.abs(reader.currentTime-target)>1e-4){
    const ready=wait(reader,'seeked',signal,8000)
    reader.currentTime=target
    await ready
   }
   return reader
  }})
  let found=0,failed=0
  for(let i=0;i<list.length;i++){
   if(document.hidden)await visible(signal)
   if(signal.aborted)return
   const {time,target}=list[i]
   let people=[]
   try{
    await source.draw(i,brush,sample.width,sample.height)
    const {world,image}=await model.detect(sample,time*1000)
    people=world.map((w,n)=>person(w,image[n],sample.width/sample.height))
    failed=0
   }catch(error){
    if(signal.aborted)return
    // 進入背景造成的逾時重做；單格失敗略過，連續失敗才停止
    if(document.hidden){i--;continue}
    if(reader.error||++failed>=5)throw reader.error?Error('讀取影片失敗，請改用 H.264 MP4。'):error
   }
   if(signal.aborted)return
   const frame=track.add(time,people)
   frame.target=target
   const changed=track.refineTail()
   timeline.max=i
   if(!found){
    found=frames.findIndex(f=>f.points)+1
    if(found){
     $('panel').hidden=false
     $('transport').hidden=false
     $('source').hidden=false
     $('demo').hidden=true
     body.rotation.set(.13,0,0)
     camera.zoom=1
     resize()
     display(found-1)
    }
   }else if(!playing&&index>=changed)refresh()
   $('progress').value=(i+1)/list.length
   $('status').textContent='建模中 '+(i+1)+' / '+list.length+(found?' · 預設比例預覽':'')
   if(found)showTime()
  }
  track.finish()
  const fit=fitBody(frames.map(f=>({raw:f.raw&&f.points?vectors(f.points):null,visibility:f.raw?.vis})))
  profile=fit.profile
  $('fit').textContent=found?fit.summary:''
  building=false
  if(found&&!playing)refresh()
  const s=track.summary()
  $('status').textContent=found?'已完成 · '+s.measured+' / '+s.total+' 格可辨識'+(s.estimated?'，另有 '+s.estimated+' 格推估':'')+(s.segments>1?'，中途換人或中斷 '+(s.segments-1)+' 次':'')+'。':'未辨識到單人姿勢。請換一段光線充足、全身入鏡的影片。'
  if(found&&!interacted&&!playing)$('play').click()
 }catch(error){
  if(!signal.aborted)$('status').textContent=error.message+' 可改用雙片比較。'
 }finally{
  if(job===mine)building=false
  source?.close()
  reader.removeAttribute('src')
  reader.load()
 }
}
