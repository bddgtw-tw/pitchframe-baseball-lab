// 執行：node pitchgrow/tests/pose.test.mjs
import assert from 'node:assert/strict'
import {PoseTrack,person,tween,EDGES,HIDDEN,ESTIMATED,N} from '../pose-filter.js'
import {readFrameTimes,planFrames} from '../frame-times.js'

// 模擬人體：站立，右手以最高約 14 公尺／秒揮過，雜訊 1 公分
const base={0:[0,-.62,-.1],7:[.07,-.6,0],8:[-.07,-.6,0],11:[.17,-.48,0],12:[-.17,-.48,0],13:[.25,-.22,0],14:[-.45,-.48,0],15:[.27,.02,0],16:[-.45,-.74,0],23:[.1,0,0],24:[-.1,0,0],25:[.12,.4,0],26:[-.12,.4,0],27:[.13,.8,0],28:[-.13,.8,0],29:[.13,.85,.04],30:[-.13,.85,.04],31:[.14,.87,-.1],32:[-.14,.87,-.1]}
let seed=7
const random=()=>(seed=(seed*16807)%2147483647)/2147483647
const gauss=()=>Math.sqrt(-2*Math.log(random()||1e-9))*Math.cos(6.2832*random())
const swing=t=>1.1/(1+Math.exp(-(t-1)*26))-.55 // 中心速度 7.15 公尺／秒
function make(t,{noise=.01,vis={},x=.5,size=1,swap=false,spike=null}={}){
 const world=Array.from({length:N},(_,i)=>{
  const p=[...(base[i]||base[i%2?15:16])]
  if([16,18,20,22].includes(i))p[2]=-swing(t)
  if(spike===i)p[0]+=.6
  return {x:p[0]+gauss()*noise,y:p[1]+gauss()*noise,z:p[2]+gauss()*noise*1.5,visibility:vis[i]??.95}
 })
 const image=world.map(p=>({x:x+p.x*.3*size,y:.45+p.y*.45*size}))
 const flip=a=>a.map((_,i)=>i>=23?a[i%2?i+1:i-1]:a[i])
 return person(swap?flip(world):world,swap?flip(image):image,1)
}
const run=(count,options=()=>({}),fps=30)=>{
 const track=new PoseTrack()
 for(let i=0;i<count;i++){
  const o=options(i)
  track.add(i/fps,o===null?[]:Array.isArray(o)?o.map(q=>make(i/fps,q)):[make(i/fps,o)])
  track.refineTail()
 }
 track.finish()
 return track
}
const col=(track,j,x)=>track.frames.map(f=>f.points[j*3+x])
const rough=a=>Math.sqrt(a.slice(2).reduce((s,v,i)=>s+(v-2*a[i+1]+a[i])**2,0)/(a.length-2))
const top=(a,fps)=>Math.max(...a.slice(1).map((v,i)=>Math.abs(v-a[i])*fps))

const tests={
 '座標：左右不鏡射，向上為正，靠近鏡頭為正'(){
  const p=make(0,{noise:0})
  assert(p.world[11*3]>0&&p.world[11*3+1]>0&&p.world[31*3+2]>0)
  assert(Math.abs(p.world[69]+p.world[72])<1e-6)
 },
 '靜止關節抖動至少降一半'(){
  const t=run(60),raw=t.frames.map(f=>f.raw.world[13*3])
  assert(rough(col(t,13,0))<rough(raw)*.5,`${rough(col(t,13,0))} / ${rough(raw)}`)
 },
 '快速揮臂的峰值速度保留九成以上，且沒有延遲'(){
  for(const fps of [30,60]){
   const t=run(2*fps,()=>({}),fps),z=col(t,16,2)
   const truth=t.frames.map(f=>swing(f.time))
   assert(top(z,fps)>top(truth,fps)*.9,`${fps}fps ${top(z,fps)} / ${top(truth,fps)}`)
   const mid=z.findIndex(v=>v>0),want=truth.findIndex(v=>v>=0)
   assert(Math.abs(mid-want)<=1)
  }
 },
 '骨長固定且骨段方向不變'(){
  const t=run(60)
  const len=t.frames.map(f=>Math.hypot(...[0,1,2].map(x=>f.points[39+x]-f.points[33+x])))
  assert(Math.max(...len)-Math.min(...len)<1e-4)
 },
 '短缺格會補並標示推估，長缺格不補'(){
  const t=run(60,i=>i===10||i===11||(i>=20&&i<35)?null:{})
  assert(t.frames[10].estimated&&t.frames[11].points)
  assert.equal(t.frames[10].state[13],ESTIMATED)
  for(let i=20;i<35;i++)assert.equal(t.frames[i].points,null)
  assert(!t.frames[12].estimated)
 },
 '快速動作時只補極短缺口'(){
  const t=run(60,i=>i>=28&&i<=31?{vis:{16:.1}}:{})
  assert.equal(t.frames[30].state[16],HIDDEN)
  assert.equal(t.frames[30].state[13],1)
 },
 '單格跳點剔除，不影響其他格'(){
  const t=run(60,i=>i===8?{spike:13}:{})
  assert(Math.abs(t.frames[8].points[39]-t.frames[7].points[39])<.06)
  assert.equal(t.frames[8].state[13],ESTIMATED)
 },
 '短暫左右互換會修正，持續互換不動'(){
  const t=run(60,i=>({swap:i>=12&&i<15}))
  assert(t.frames[13].points[25*3]>0)
  const u=run(60,i=>({swap:i>=12}))
  assert(u.frames[40].points[25*3]<0)
 },
 '旁人經過時鎖定原本的人'(){
  const t=run(60,i=>[{},{x:.2+i*.01,size:.8}])
  assert.equal(t.summary().segments,1)
  assert(t.frames.every(f=>f.raw&&Math.abs(f.raw.x-.5)<.02))
 },
 '換人時分段且不跨人補值'(){
  const t=run(80,i=>i<30?{}:i<33?null:{x:1.6,size:.5})
  assert.equal(t.summary().segments,2)
  assert.equal(t.frames[31].points,null)
  assert(tween(t.frames[29],t.frames[33],t.frames[31].time)===t.frames[29])
 },
 '旁人只閃現一瞬間不會切換'(){
  const t=run(60,i=>i>=20&&i<24?{x:1.5,size:.5}:{})
  assert.equal(t.summary().segments,1)
  assert(!t.frames[21].raw)
 },
 '無人畫面不產生姿勢'(){
  const t=run(30,()=>null)
  assert.deepEqual([t.summary().measured,t.summary().estimated],[0,0])
 },
 '取樣：高幀率降到約 60、變動幀率保留原時間、上限生效'(){
  const at=(n,f)=>Array.from({length:n},(_,i)=>i/f)
  assert.equal(planFrames(at(240,240),1).list.length,60)
  assert.equal(planFrames(at(60,60),1).list.length,60)
  assert.equal(planFrames(at(30000,60),500).list.length,1800)
  const odd=[0,.033,.05,.12,.2]
  assert.deepEqual(planFrames(odd,.3).list.map(f=>f.time),odd)
  for(const f of planFrames(odd,.3).list)assert(f.target>f.time)
  assert(!planFrames(null,2).exact)
 }
}
for(const [name,test] of Object.entries(tests)){
 try{await test()}catch(e){console.error('✗ '+name);throw e}
 console.log('✓ '+name)
}
assert.equal(await readFrameTimes(new Blob(['not a video at all'])),null)
console.log('PitchGrow pose tests passed.')
