// The demos must show the recorded pose: checks the drawn figure and ball against the stored motion capture.
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
const dir=path.resolve(import.meta.dirname,'../pitchgrow')
const load=name=>import(pathToFileURL(path.join(dir,name)))
const T=await load('three.js'),{measuredFigure,readFrames,BALL}=await load('measured.js'),{createBall}=await load('ball.js')
const read=name=>JSON.parse(fs.readFileSync(path.join(dir,'obp',name)))
const list=read('index.json'),deg=180/Math.PI
assert.equal(new Set(list.pitches.map(p=>p.id)).size,list.pitches.length)
for(const pitch of list.pitches){
 const data=read(pitch.id+'.json'),frames=readFrames(data),right=pitch.hand==='右'
 assert.ok(data.ticks.every((t,i)=>!i||t>data.ticks[i-1]))
 assert.ok(pitch.events.every((e,i)=>e<frames.length&&(!i||e>pitch.events[i-1])))
 const root=new T.Group(),figure=measuredFigure(root),ball=createBall(root)
 figure.load(data.body,right)
 ball.load(frames,pitch.events[0],pitch.events[3],right,data.plate,pitch.speed)
 const [skull,chest,pelvis]=figure.group.children,sphere=ball.group.children[0]
 const hands=figure.group.children.slice(-5,-2),feet=figure.group.children.slice(-2)
 // Joint spheres and limbs in the order build() adds them.
 const parts=figure.group.children.filter(o=>o.isMesh).slice(-20)
 let place=0,facing=0,limb=0,last
 frames.forEach((f,i)=>{
  figure.update(f.points,f.facing,ball.released(f));ball.update(f)
  for(const s of [0,1]){
   const own=parts.slice(s*10,s*10+10)
   for(const [k,j] of [[0,11],[2,13],[4,15],[5,23],[7,25],[9,27]])place=Math.max(place,own[k].position.distanceTo(f.points[j+s]))
   for(const [k,a,b] of [[1,11,13],[3,13,15],[6,23,25],[8,25,27]]){
    const axis=new T.Vector3(0,1,0).applyQuaternion(own[k].quaternion)
    limb=Math.max(limb,axis.angleTo(f.points[b+s].clone().sub(f.points[a+s]))*deg)
   }
   place=Math.max(place,hands[s].position.distanceTo(f.points[15+s]),feet[s].position.distanceTo(f.points[27+s]))
  }
  for(const [o,q] of [[skull,'head'],[chest,'chest'],[pelvis,'pelvis'],[hands[0],'handL'],[hands[1],'handR'],[feet[0],'footL'],[feet[1],'footR']])
   facing=Math.max(facing,o.quaternion.angleTo(f.facing[q])*deg)
  const wrist=f.points[right?16:15],other=f.points[right?15:16]
  if(i<=pitch.events[3]){
   assert.ok(sphere.position.distanceTo(wrist)<.15,'ball left the hand early')
   if(i>pitch.events[1])assert.ok(sphere.position.distanceTo(wrist)<sphere.position.distanceTo(other),'ball in the wrong hand')
  }else if(last&&ball.group.visible){ // until it reaches the plate; gravity adds a little speed on the way
   const mph=sphere.position.distanceTo(last.at)/(f.time-last.time)/.44704
   assert.ok(Math.abs(mph-pitch.speed)<pitch.speed*.025,`${pitch.id} ball at ${mph} mph`)
   assert.ok(sphere.position.x>last.at.x)
  }
  last={at:sphere.position.clone(),time:f.time}
 })
 // At release the palm must face the plate.
 const release=frames[pitch.events[3]]
 const palm=new T.Vector3(0,0,1).applyQuaternion(right?release.facing.handR:release.facing.handL)
 assert.ok(palm.x>.2,`${pitch.id} palm faces away at release`)
 assert.ok(place<1e-9&&limb<1e-3&&facing<1e-3,`${pitch.id} ${place} ${limb} ${facing}`)
}
assert.ok(BALL>.036&&BALL<.0375)
console.log(`OBP demo checks passed for ${list.pitches.length} pitches`)
// Standard views: which side of the pitcher faces the camera (+z), and level or plumb to the throw (+x).
const {views,rotation}=await load('views.js')
const seen=(id,kind,x,y,z)=>new T.Vector3(x,y,z).applyEuler(new T.Euler(...rotation(id,kind),0))
for(const [id,...side] of [['front',1,0,0],['back',-1,0,0],['right',0,0,1],['left',0,0,-1],['top',0,1,0],['bottom',0,-1,0]])
 assert.ok(seen(id,'pitch',...side).z>1-1e-9,id)
for(const id of ['front','back','right','left'])assert.ok(seen(id,'pitch',0,1,0).y>1-1e-9,id+' is not level')
assert.ok(['x','y','z'].every((axis,i)=>Math.abs(seen('iso','pitch',...[0,1,2].map(k=>+(k===i))).z-1/Math.sqrt(3))<1e-9))
assert.ok(seen('front','clip',0,0,1).z>1-1e-9&&seen('right','clip',-1,0,0).z>1-1e-9)
assert.equal(views.length,7)
console.log('Standard view checks passed')

// Mound: both planted soles rest on the measured ramp.
const {heightAt,groundLevel}=await load('mound.js')
const {subject}=await load('views.js'),{createLens,FOCAL}=await load('lens.js')
let gap=0,fastest=0,jerk=0
for(const pitch of list.pitches){
 const data=read(pitch.id+'.json'),frames=readFrames(data),m=data.mound
 assert.ok(m.slope>2&&m.slope<6&&m.line[0][1]===m.line[1][1]&&m.line[2][1]<m.line[1][1])
 const right=pitch.hand==='右',at=(f,left)=>{const p=f.points[left?27:28];return p.y-(left?data.body.soleL:data.body.soleR)-heightAt(m,p.x)}
 // Median over the time each foot is planted: rear before the leg lift, lead from landing to release.
 const middle=(a,b,left)=>{const v=frames.slice(a,b).map(f=>at(f,left)).sort((x,y)=>x-y);return Math.abs(v[v.length>>1])}
 const e=pitch.events,g=[middle(0,Math.max(2,e[0]>>1),!right),middle(e[2],e[3]+1,right)]
 gap=Math.max(gap,...g);if(process.argv[2])console.log(pitch.id,g)
 // Every frame stays inside the picture in every view, on a phone, a tall and a wide screen.
 const s=subject(frames,groundLevel(m)-.05),lens=createLens()
 // The camera glides: its speed along the ground changes gently and never faster than the pitcher moves.
 for(let i=1;i<frames.length-1;i++){
  const a=s.track[i].clone().sub(s.track[i-1]).divideScalar(frames[i].time-frames[i-1].time),b=s.track[i+1].clone().sub(s.track[i]).divideScalar(frames[i+1].time-frames[i].time)
  fastest=Math.max(fastest,a.length());jerk=Math.max(jerk,b.distanceTo(a)/(frames[i+1].time-frames[i-1].time)*2)
 }
 if(!pitch.group&&pitch.rank%8)continue // the slow part: the short list and every eighth pitch
 for(const {id} of views)for(const [w,h] of [[358,235],[358,600],[930,510]])for(const mm of [0,FOCAL]){
  const e=new T.Euler(...rotation(id,'pitch'),0)
  lens.fit(s,e,mm);lens.layout(w,h);lens.camera.updateMatrixWorld()
  const away=lens.camera.position.z
  frames.forEach((f,i)=>f.points.forEach(p=>{const q=p.clone().sub(s.track[i]).applyEuler(e).project(lens.camera);assert.ok(Math.abs(q.x)<1&&Math.abs(q.y)<1&&Math.abs(q.z)<1,id)}))
  if(mm&&process.argv[2]&&w===930)console.log(mm+'mm from '+away.toFixed(1)+' m')
 }
}
assert.ok(gap<.025,'sole off the mound by '+gap)
console.log('Mound checks passed, soles within '+(gap*1000).toFixed(0)+' mm')

console.log('Camera: at most '+fastest.toFixed(1)+' m/s and '+jerk.toFixed(1)+' m/s²')
assert.ok(fastest<4&&jerk<25)

// The number drawn on the body must fit the pose it is drawn on.
{
 const off={elbow:[],trunk:[]}
 for(const pitch of list.pitches){
  const frames=readFrames(read(pitch.id+'.json')),right=pitch.hand==='右'
  let p=frames[pitch.events[2]].points
  const s=p[right?12:11],e=p[right?14:13],w=p[right?16:15]
  off.elbow.push(Math.abs(e.clone().sub(s).angleTo(w.clone().sub(e))*deg-pitch.metrics.elbow))
  p=frames[pitch.events[3]].points
  const lean=p[11].clone().lerp(p[12],.5).sub(p[23].clone().lerp(p[24],.5))
  off.trunk.push(Math.abs(Math.atan2(lean.x,lean.y)*deg-pitch.metrics.trunk))
 }
 for(const [name,v] of Object.entries(off)){v.sort((a,b)=>a-b);console.log(name+' drawn vs dataset: median '+v[v.length>>1].toFixed(1)+'°, max '+v.at(-1).toFixed(1)+'°')}
 assert.ok(off.elbow.at(-1)<6&&off.trunk.at(-1)<.5)
}

await import('./toy.test.mjs')

// Key moments: each arc spans exactly the number written beside it. Motion files match their pitch.
const {measure}=await load('marks.js')
let checked=0
for(const pitch of list.pitches){
 const frames=readFrames(read(pitch.id+'.json')),motion=read('motion/'+pitch.id+'.json')
 for(const k of ['mass','pace','spin'])assert.ok(motion[k].length===frames.length&&motion[k].flat().every(Number.isFinite),pitch.id+' '+k)
 frames.forEach((f,i)=>{ // the centre of mass stays inside the trunk or close to it
  const mid=f.points[23].clone().lerp(f.points[24],.5),mass=new T.Vector3(...motion.mass[i]).multiplyScalar(.001)
  assert.ok(mass.distanceTo(mid)<.4,pitch.id+' centre of mass')
 })
 for(const step of [0,1,2,3])for(const {text,rods,spot} of measure(step,frames,pitch)){
  assert.ok(Number.isFinite(spot.lengthSq())&&rods.flat().every(p=>Number.isFinite(p.lengthSq())),pitch.id+text)
  if(text.startsWith('步幅')){assert.ok(Math.abs(rods[0][0].distanceTo(rods[0][1])-pitch.metrics.stride*pitch.cm/1e4)<1e-6);continue}
  const wide=text.startsWith('髖肩'),centre=wide?rods[0][0].clone().lerp(rods[0][1],.5):rods[0][0]
  const arc=rods.slice(wide?2:2).filter(([a,b])=>Math.abs(a.distanceTo(centre)-b.distanceTo(centre))<1e-6&&!(wide&&a.distanceTo(b)>.5))
  const sum=arc.reduce((s,[a,b])=>s+a.clone().sub(centre).angleTo(b.clone().sub(centre))*deg,0)
  assert.ok(Math.abs(sum-parseFloat(text.match(/[\d.]+/)[0]))<.51,pitch.id+' '+text+' drawn '+sum)
  checked++
 }
}
console.log('Key moment checks passed for '+checked+' arcs')
// The short list on the page: every pitch is in the full data, unchanged, with its picture and movement data.
const picks=read('picks.json').pitches
assert.equal(new Set(picks.map(p=>p.user)).size,picks.length)
for(const hand of ['左','右']){
 const own=picks.filter(p=>p.hand===hand&&!p.finish)
 assert.equal(own.length,10)
 assert.ok(own.every((p,i)=>p.pr>=0&&p.pr<=99&&(!i||p.pr<=own[i-1].pr)))
}
for(const pick of picks){
 const full=list.pitches.find(p=>p.id===pick.id)
 for(const key of ['user','hand','speed','angle','rank','events','metrics'])assert.deepEqual(pick[key],full[key])
 assert.ok(pick.why)
 assert.ok(Number.isFinite(pick.tilt),pick.id+' has no chest-frame trunk tilt') // shown beside the drawn hip-to-shoulder lean
 for(const file of ['thumbs/'+pick.id+'.webp','motion/'+pick.id+'.json'])assert.ok(fs.existsSync(path.join(dir,'obp',file)),file)
}
console.log('short list: '+picks.length+' pitches')
// Slowing the finish: leaves release at the chosen speed, never runs back, and ends on the last recorded pose.
const {finish,when}=await load('pace.js')
for(const {after} of picks)for(const speed of [.1,.25,.5,1]){
 const f=finish(after,speed),steps=Array.from({length:1001},(_,i)=>f.from+f.at(f.long*i/1000))
 assert.ok(f.from>=0&&steps.every((v,i)=>!i||v>=steps[i-1]-1e-9))
 assert.ok(Math.abs(f.at(1e-5)/1e-5-speed)<.01)
 assert.ok(Math.abs(steps[1000]-after)<1e-9)
 for(const x of [.02,.08,.11])assert.ok(Math.abs(f.at(when(f,x))-x)<1e-6||x>after-f.from)
}
console.log('finish checks passed')
