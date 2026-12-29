import * as T from './three.js'

function matTexture(showDirection){
 const canvas=document.createElement('canvas')
 canvas.width=1600
 canvas.height=1000
 const ctx=canvas.getContext('2d')
 ctx.beginPath()
 ctx.roundRect(8,8,1584,984,72)
 ctx.clip()
 const base=ctx.createRadialGradient(800,500,50,800,500,870)
 base.addColorStop(0,'#346071')
 base.addColorStop(1,'#19364a')
 ctx.fillStyle=base
 ctx.fillRect(0,0,1600,1000)
 ctx.lineWidth=24
 ctx.strokeStyle='#78b5c5'
 ctx.stroke()
 function line(x,y,u,v,width,color){
  ctx.strokeStyle=color
  ctx.lineWidth=width
  ctx.beginPath()
  ctx.moveTo(x,y)
  ctx.lineTo(u,v)
  ctx.stroke()
 }
 // 25 cm subdivisions in OBP coordinates. Uploaded clips use model units.
 for(let x=100;x<1600;x+=100){
  line(x,0,x,1000,x%200?2:4,'#92d8e16e')
  for(const z of [0,1000])line(x,z,x,z+(z? -1:1)*(x%200?44:78),7,'#d6f5fd')
 }
 for(let y=100;y<1000;y+=100)line(0,y,1600,y,y%200?2:4,'#92d8e16e')
 if(showDirection){
  ctx.setLineDash([48,25])
  line(26,500,1400,500,12,'#cefd90')
  ctx.setLineDash([])
  for(const x of [1400,1480]){
   line(x,418,x+56,500,20,'#cefd90')
   line(x,582,x+56,500,20,'#cefd90')
  }
 }
 const texture=new T.CanvasTexture(canvas)
 texture.colorSpace=T.SRGBColorSpace
 texture.anisotropy=4
 return texture
}

const slopeOf=([x,y,u,v])=>(v-y)/(u-x)
export const slopeDegrees=ground=>Math.atan(-slopeOf(ground))*180/Math.PI
function paintTexture(width,height,draw){
 const canvas=document.createElement('canvas')
 canvas.width=width
 canvas.height=height
 draw(canvas.getContext('2d'))
 const texture=new T.CanvasTexture(canvas)
 texture.colorSpace=T.SRGBColorSpace
 texture.anisotropy=4
 return texture
}
// Edge of the level ground, readable when the camera is level too: 25 cm ticks and arrows to home plate.
const edgeTexture=side=>paintTexture(1600,28,ctx=>{
 ctx.fillStyle='#24495a'
 ctx.fillRect(0,0,1600,28)
 ctx.fillStyle='#78b5c5'
 ctx.fillRect(0,0,1600,4)
 for(let x=0;x<=1600;x+=100)ctx.fillRect(x-2,0,4,x%200?12:20)
 ctx.strokeStyle='#cefd90'
 ctx.lineWidth=4
 for(let x=350;x<1600;x+=400){
  ctx.beginPath()
  ctx.moveTo(x-6*side,8)
  ctx.lineTo(x+6*side,15)
  ctx.lineTo(x-6*side,22)
  ctx.stroke()
 }
})
const moundTexture=()=>paintTexture(1024,512,ctx=>{
 ctx.fillStyle='#a5805d'
 ctx.fillRect(0,0,1024,512)
 ctx.strokeStyle='#d8fba6'
 ctx.lineWidth=9
 ctx.setLineDash([36,22])
 ctx.beginPath()
 ctx.moveTo(0,256)
 ctx.lineTo(1024,256)
 ctx.stroke()
})

export function createFloor(parent){
 const mats=[matTexture(false),matTexture(true)]
 const floor=new T.Mesh(new T.PlaneGeometry(4,2.5),new T.MeshBasicMaterial({
  map:mats[0],transparent:true,depthWrite:false
 }))
 floor.rotation.x=-Math.PI/2
 floor.renderOrder=-2
 parent.add(floor)
 const shadows=[0,1].map(()=>{
  const shadow=new T.Mesh(new T.CircleGeometry(1,32),new T.ShaderMaterial({
   transparent:true,depthWrite:false,
   vertexShader:'varying vec2 v;void main(){v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'varying vec2 v;uniform float strength;void main(){gl_FragColor=vec4(.01,.04,.08,strength*(1.-smoothstep(.08,1.,length(v))));}',
   uniforms:{strength:{value:1}}
  }))
  shadow.renderOrder=-1
  parent.add(shadow)
  return shadow
 })
 // OBP was thrown off a mound: ground is [rear x, rear y, lead x, lead y] under the two planted feet.
 // The mound is one straight slope through both feet, standing on level ground that starts past the landing foot.
 const stage=new T.Group()
 stage.visible=false
 parent.add(stage)
 const edges=[1,-1].map(side=>new T.MeshBasicMaterial({map:edgeTexture(side)}))
 const plain=new T.MeshBasicMaterial({color:0x19364a})
 const slab=new T.Mesh(new T.BoxGeometry(4,.07,2.5),[plain,plain,plain,plain,...edges])
 const top=new T.MeshBasicMaterial({map:moundTexture()}),flank=new T.MeshBasicMaterial({color:0x8a6a4c})
 const mound=new T.Mesh(new T.BufferGeometry(),[top,flank])
 stage.add(slab,mound)
 let shown
 function shape(ground){
  shown=ground
  const back=ground[0]-.4,front=ground[2]+.27,level=x=>ground[1]+slopeOf(ground)*(x-ground[0]),low=level(front)
  const a=[back,level(back)],b=[front,low],c=[back-.3,low],w=.6
  const quad=(p,q,r,s)=>[p,q,r,p,r,s]
  const at=([x,y],z)=>[x,y,z]
  const faces=[quad(at(a,w),at(b,w),at(b,-w),at(a,-w)),quad(at(c,w),at(a,w),at(a,-w),at(c,-w)),[at(c,w),at(b,w),at(a,w)],[at(c,-w),at(a,-w),at(b,-w)]]
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(faces.flat(2),3))
  const uv=new Float32Array(faces.flat().length*2)
  uv.set([0,0,1,0,1,1,0,0,1,1,0,1])
  g.setAttribute('uv',new T.BufferAttribute(uv,2))
  g.addGroup(0,6,0)
  g.addGroup(6,12,1)
  mound.geometry.dispose()
  mound.geometry=g
  slab.position.y=low-.036
 }
 return (points,height,obp,ground)=>{
  stage.visible=!!ground
  if(ground&&shown!==ground)shape(ground)
  const front=ground?ground[2]+.27:0
  const level=x=>ground?ground[1]+slopeOf(ground)*(Math.min(x,front)-ground[0]):height
  floor.position.y=ground?level(front):height
  floor.material.map=mats[Number(obp)]
  shadows.forEach((shadow,i)=>{
   const ankle=points[27+i],toe=points[31+i]
   shadow.position.copy(ankle).lerp(toe,.4)
   const under=level(shadow.position.x)
   const gap=Math.max(0,ankle.y-under-.09)
   shadow.position.y=under+.006
   shadow.rotation.set(-Math.PI/2,0,Math.atan2(ankle.z-toe.z,toe.x-ankle.x),'YXZ')
   shadow.scale.set(.27+gap*.13,.145+gap*.1,1)
   shadow.material.uniforms.strength.value=.92/(1+gap*8)
  })
 }
}
