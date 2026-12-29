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
  figure.update(f.points,f.facing,f.time-frames[pitch.events[3]].time);count++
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

// The example fastball: pads on the ball, a hand that never jumps, and backspin whichever hand throws.
const {fingers,place:ballAt,spin}=await load('release.js'),{BALL}=await load('measured.js')
for(const [name,t] of [['gripL',-1],['tipL',0]]){
 const c=ballAt(t,false),v=parts[name].v,touch={index:0,middle:0,thumb:0}
 for(let i=0;i<v.length;i+=3){
  const d=new T.Vector3(v[i],v[i+1],v[i+2]).sub(c),gap=d.length()-BALL
  assert.ok(gap>-.0005,name+' sinks into the ball')
  if(gap<.0015){if(d.y>.012)touch[d.x<0?'index':'middle']++;else if(d.z>.01)touch.thumb++}
 }
 assert.ok(touch.index>5&&touch.middle>5&&(t===0||touch.thumb>5),name+JSON.stringify(touch))
}
// Ring and little finger stay curled in at the side of the ball until it is gone, and no finger goes through it on the way.
for(const name of ['gripL','tipL','snapL']){let y=0;const v=parts[name].v;for(let i=0;i<v.length;i+=3)if(v[i]>.022)y=Math.max(y,v[i+1]);assert.ok(y<.155,name+' has a finger sticking out at '+y)}
for(let t=-.013;t<=0;t+=.0005){
 const [from,to,k]=fingers(t),a=parts[from+'L'].v,b=parts[to+'L'].v,c=ballAt(t,false)
 for(let i=0;i<a.length;i+=3)assert.ok(Math.hypot(...[0,1,2].map(j=>a[i+j]+(b[i+j]-a[i+j])*k-c.getComponent(j)))-BALL>-.001,'a finger is in the ball at '+t)
}
for(const right of [true,false]){
 let last,ball
 for(let t=-.03;t<.15;t+=.001){
  const [from,to,k]=fingers(t),a=parts[from+'L'].v,b=parts[to+'L'].v,now=Float32Array.from(a,(x,i)=>x+(b[i]-x)*k)
  if(last)assert.ok(now.every((x,i)=>Math.abs(x-last[i])<.012),'fingers jump at '+t)
  last=now
  if(t<=0){const p=ballAt(t,right);if(ball)assert.ok(p.distanceTo(ball)<.007);ball=p}
 }
 // In the hand's frame at release the fingers point up and the palm (+z) faces home: the top of the ball must come back.
 const before=spin(.01),step=spin(.011).multiply(before.clone().invert()),top=new T.Vector3(0,1,0).applyQuaternion(step)
 assert.ok(top.z<-.05&&Math.abs(top.x)<1e-6,'no backspin')
}
console.log('Fastball release checks passed')
