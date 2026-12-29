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
 ball.load(frames,pitch.events[3],right,data.plate,pitch.speed)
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
  }else if(last){
   const mph=sphere.position.distanceTo(last.at)/(f.time-last.time)/.44704
   assert.ok(Math.abs(mph-pitch.speed)<pitch.speed*.02,`${pitch.id} ball at ${mph} mph`)
   assert.ok(sphere.position.x>last.at.x)
  }
  last={at:sphere.position.clone(),time:f.time}
 })
 // At release the palm must face the plate.
 const release=frames[pitch.events[3]]
 const palm=new T.Vector3(0,0,1).applyQuaternion(right?release.facing.handR:release.facing.handL)
 assert.ok(palm.x>.5,`${pitch.id} palm faces away at release`)
 assert.ok(place<1e-9&&limb<1e-3&&facing<1e-3,`${pitch.id} ${place} ${limb} ${facing}`)
}
assert.ok(BALL>.036&&BALL<.0375)
console.log(`OBP demo checks passed for ${list.pitches.length} pitches`)
