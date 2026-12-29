// The figure must follow the recorded pose: every part on its joint and turned the measured way, in every frame.
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
const dir=path.resolve(import.meta.dirname,'../pitchgrow'),load=name=>import(pathToFileURL(path.join(dir,name)))
const T=await load('three.js'),{readFrames}=await load('measured.js'),{unpack,readAxes,toyFigure,wristTurn}=await load('toy/toy.js'),{plastic}=await load('toy/look.js')
const read=name=>JSON.parse(fs.readFileSync(path.join(dir,name))),bin=fs.readFileSync(path.join(dir,'toy/toy.bin')),deg=180/Math.PI
const parts=unpack(bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.length))
for(const [name,p] of Object.entries(parts)){
 assert.ok(p.f.every(i=>i<p.vertices),name+' triangles')
 for(let i=0;i<p.n.length;i+=3)assert.ok(Math.abs(Math.hypot(p.n[i],p.n[i+1],p.n[i+2])-1)<.03,name+' normals')
}
const material=plastic(),figure=toyFigure(new T.Group(),parts,material),flat=(v,u)=>v.clone().addScaledVector(u,-v.dot(u)).normalize()
let place=0,facing=0,twist=0,count=0,jump=0
for(const pitch of read('obp/index.json').pitches){
 const data=read('obp/'+pitch.id+'.json'),frames=readFrames(data),axes=readAxes(data),right=pitch.hand==='右'
 assert.equal(axes.length,frames.length)
 figure.load(data.body,right,frames,axes)
 const {chest,pelvis,head,sides}=figure.parts
 assert.deepEqual(sides.map(o=>o.glove),right?[true,false]:[false,true],pitch.id+' glove hand')
 let before
 frames.forEach((f,i)=>{
  figure.update(f.points,f.facing,i>pitch.events[3]);count++
  const turned=(m,q)=>facing=Math.max(facing,m.quaternion.angleTo(q)*deg),at=(m,v)=>place=Math.max(place,m.position.distanceTo(v))
  for(const m of figure.group.children)assert.ok([...m.position.toArray(),...m.quaternion.toArray(),...m.scale.toArray()].every(Number.isFinite))
  turned(chest,f.facing.chest);turned(pelvis,f.facing.pelvis);turned(head,f.facing.head)
  for(const [s,o] of sides.entries()){
   const P=j=>f.points[j+s]
   for(const [m,j] of [[o.delt,11],[o.upper,11],[o.elbow,13],[o.fore,13],[o.wrist,15],[o.hand,15],[o.hip,23],[o.thigh,23],[o.knee,25],[o.shank,25],[o.ankle,27],[o.foot,27],[o.toe,27]])at(m,P(j))
   turned(o.hand,s?f.facing.handR:f.facing.handL);turned(o.foot,s?f.facing.footR:f.facing.footL)
   for(const [m,a,b,line] of [[o.upper,11,13,axes[i][s]],[o.fore,13,15,axes[i][s]],[o.thigh,23,25,axes[i][2+s]],[o.shank,25,27,axes[i][2+s]]]){
    const u=P(b).clone().sub(P(a)).normalize()
    facing=Math.max(facing,new T.Vector3(0,-1,0).applyQuaternion(m.quaternion).angleTo(u)*deg)
    twist=Math.max(twist,new T.Vector3(1,0,0).applyQuaternion(m.quaternion).angleTo(flat(line,u))*deg)
   }
  }
  const now=material.userData.twist.value.clone()
  if(before)jump=Math.max(jump,Math.abs(now.x-before.x),Math.abs(now.y-before.y))
  before=now
 })
}
assert.ok(place<1e-6&&facing<.01&&twist<.01,`${place} m, facing ${facing}, twist ${twist}`)
console.log('Figure checks passed for '+count+' frames; forearm line moves at most '+(jump*deg).toFixed(0)+'° a frame')
