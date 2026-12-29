// Driveline's mound: a turf ramp with a rubber. Slope, level part and force plates are measured, see scripts/obp/build.py.
import * as T from './three.js'
export const WIDTH=2.1,LIP=.03
const RUBBER={long:.61,deep:.152,high:.02}
export const heightAt=({line:[a,b,c]},x)=>x<=b[0]?b[1]:b[1]+(c[1]-b[1])*(Math.min(x,c[0])-b[0])/(c[0]-b[0])
export const groundLevel=mound=>mound.line[2][1]-LIP
// What the camera must keep in view besides the pitcher: the rubber and the ground line. The ramp runs on past the
// landing foot, and fitting all of it would make the pitcher small.
export function moundCorners(mound){
 const low=groundLevel(mound)-.07,x=mound.rubber
 return [-1,1].flatMap(s=>[new T.Vector3(x-RUBBER.deep,mound.line[0][1],mound.middle+s*RUBBER.long/2),new T.Vector3(x+.8,low,mound.middle+s*.3)])
}
function turf(mound){
 const canvas=document.createElement('canvas'),x0=mound.line[0][0],long=mound.line[2][0]-x0
 canvas.width=1536
 canvas.height=1024
 const ctx=canvas.getContext('2d'),X=x=>(x-x0)/long*1536,Z=z=>(z-mound.middle+WIDTH/2)/WIDTH*1024
 ctx.fillStyle='#5f7a4b'
 ctx.fillRect(0,0,1536,1024)
 // Short blades, so the slope reads as turf.
 for(let i=0,r=7;i<9000;i++){
  r=r*16807%2147483647
  const x=r%1536
  r=r*16807%2147483647
  ctx.fillStyle=i%2?'#6d8a5755':'#4f683f55'
  ctx.fillRect(x,r%1024,7,2)
 }
 ctx.strokeStyle='#33472b'
 ctx.lineWidth=5
 for(const [a,b,c,d] of mound.plates)ctx.strokeRect(X(a),Z(c),X(b)-X(a),Z(d)-Z(c))
 ctx.strokeStyle='#d8fba6'
 ctx.lineWidth=7
 ctx.setLineDash([32,22])
 ctx.beginPath()
 ctx.moveTo(X(mound.rubber),512)
 ctx.lineTo(1536,512)
 ctx.stroke()
 const texture=new T.CanvasTexture(canvas)
 texture.colorSpace=T.SRGBColorSpace
 texture.anisotropy=8
 return texture
}
export function createMound(parent){
 const top=new T.MeshBasicMaterial(),sides=new T.MeshBasicMaterial({color:0x465c39}),ends=new T.MeshBasicMaterial({color:0x52693f})
 const ramp=new T.Mesh(new T.BufferGeometry(),[top,sides,ends])
 const white=['#f6f4ea','#f6f4ea','#ffffff','#ffffff','#d9d6c8','#d9d6c8'].map(color=>new T.MeshBasicMaterial({color}))
 const rubber=new T.Mesh(new T.BoxGeometry(RUBBER.deep,RUBBER.high+.02,RUBBER.long),white)
 parent.add(ramp,rubber)
 let shown
 return mound=>{
  if(shown===mound)return
  shown=mound
  const [a,b,c]=mound.line,low=groundLevel(mound),w=WIDTH/2,z=mound.middle
  const at=([x,y],s)=>[x,y,z+s*w],quad=(p,q,r,s)=>[p,q,r,p,r,s]
  const A=[a[0],low],C=[c[0],low],B=[b[0],low]
  const faces=[
   quad(at(a,1),at(b,1),at(b,-1),at(a,-1)),quad(at(b,1),at(c,1),at(c,-1),at(b,-1)),
   quad(at(A,1),at(B,1),at(b,1),at(a,1)),quad(at(B,1),at(C,1),at(c,1),at(b,1)),
   quad(at(B,-1),at(A,-1),at(a,-1),at(b,-1)),quad(at(C,-1),at(B,-1),at(b,-1),at(c,-1)),
   quad(at(A,-1),at(A,1),at(a,1),at(a,-1)),quad(at(C,1),at(C,-1),at(c,-1),at(c,1))
  ].flat()
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(faces.flat(),3))
  g.setAttribute('uv',new T.Float32BufferAttribute(faces.flatMap(p=>[(p[0]-a[0])/(c[0]-a[0]),.5-(p[2]-z)/WIDTH]),2))
  g.addGroup(0,12,0)
  g.addGroup(12,24,1)
  g.addGroup(36,12,2)
  ramp.geometry.dispose()
  ramp.geometry=g
  top.map?.dispose()
  top.map=turf(mound)
  top.needsUpdate=true
  rubber.position.set(mound.rubber-RUBBER.deep/2,b[1]+RUBBER.high-(RUBBER.high+.02)/2,z)
 }
}
