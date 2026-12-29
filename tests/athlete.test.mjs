// The body must follow the recorded pose: joints, facings and twist of every frame, and finite skin.
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
const dir=path.resolve(import.meta.dirname,'../pitchgrow'),load=name=>import(pathToFileURL(path.join(dir,name)))
const T=await load('three.js'),{readFrames}=await load('measured.js'),{unpack,createRig,readAxes,skin}=await load('athlete/athlete.js')
const read=name=>JSON.parse(fs.readFileSync(path.join(dir,name))),bin=fs.readFileSync(path.join(dir,'athlete/athlete.bin'))
const asset=unpack(read('athlete/athlete.json'),bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.length)),deg=180/Math.PI
const flat=(v,u)=>v.clone().addScaledVector(u,-v.dot(u)).normalize()
let place=0,facing=0,twist=0,count=0
for(const pitch of read('obp/index.json').pitches){
 const data=read('obp/'+pitch.id+'.json'),frames=readFrames(data),axes=readAxes(data),rig=createRig(asset,data.body,pitch.hand==='右')
 assert.equal(axes.length,frames.length)
 rig.study(frames,axes)
 const at=(name,v)=>v.clone().applyMatrix4(rig.matrices[rig.id[name]])
 frames.forEach((f,i)=>{
  rig.solve(f.points,f.facing,i>pitch.events[3])
  count++
  assert.ok(rig.matrices.every(m=>m.elements.every(Number.isFinite)))
  const turned=(name,q,rest=new T.Quaternion())=>{ // scaling runs along the part's own axes, so those keep their direction
   for(const axis of [[1,0,0],[0,1,0],[0,0,1]]){
    const v=new T.Vector3(...axis)
    facing=Math.max(facing,v.clone().applyQuaternion(rest).transformDirection(rig.matrices[rig.id[name]]).angleTo(v.applyQuaternion(q))*deg)
   }
  }
  for(const name of ['head','chest','pelvis'])turned(name,f.facing[name])
  for(const s of [0,1]){
   const {p,S,...r}=rig.rest[s],P=j=>f.points[j+s]
   for(const [name,joint,j] of [['upper0','shoulder',11],['upper3','elbow',13],['fore0','elbow',13],['fore3','wrist',15],['hand','wrist',15],
    ['thigh0','hip',23],['thigh3','knee',25],['shank0','knee',25],['shank3','ankle',27],['foot','ankle',27]])place=Math.max(place,at(name+S,p[joint]).distanceTo(P(j)))
   turned('hand'+S,f.facing['hand'+S],r.hand)
   turned('foot'+S,f.facing['foot'+S],r.foot)
   for(const [name,own,a,b,k,sign] of [['upper3',r.elbow,11,13,0,-1],['thigh3',r.knee,23,25,2,1]]){
    const u=P(b).clone().sub(P(a)).normalize()
    twist=Math.max(twist,flat(own.clone().transformDirection(rig.matrices[rig.id[name+S]]),u).angleTo(flat(axes[i][k+s].clone().multiplyScalar(sign),u))*deg)
   }
  }
 })
 // The skin stays round the pitcher.
 const f=frames[pitch.events[3]],box=new T.Box3().setFromPoints(f.points.filter(Boolean)).expandByScalar(.3)
 rig.solve(f.points,f.facing)
 for(let v=0;v<asset.rig.vertices;v+=50)assert.ok(box.containsPoint(skin(asset.geometry,rig.matrices,v)),pitch.id)
}
assert.ok(place<1e-6&&facing<.01&&twist<.01,`${place} m, facing ${facing}, twist ${twist}`)
console.log('Body checks passed for '+count+' frames')
