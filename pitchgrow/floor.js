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
 return (points,height,obp,ground)=>{
  const slope=ground?(ground[3]-ground[1])/(ground[2]-ground[0]):0
  const level=x=>ground?ground[1]+slope*(x-ground[0]):height
  floor.position.y=level(0)
  floor.rotation.set(-Math.PI/2,0,0).order='ZYX'
  floor.rotation.z=Math.atan(slope)
  floor.material.map=mats[Number(obp)]
  shadows.forEach((shadow,i)=>{
   const ankle=points[27+i],toe=points[31+i]
   shadow.position.copy(ankle).lerp(toe,.4)
   const under=level(shadow.position.x)
   const gap=Math.max(0,ankle.y-under-.09)
   shadow.position.y=under+.004
   shadow.rotation.set(-Math.PI/2,0,Math.atan2(ankle.z-toe.z,toe.x-ankle.x),'YXZ')
   shadow.scale.set(.27+gap*.13,.145+gap*.1,1)
   shadow.material.uniforms.strength.value=.92/(1+gap*8)
  })
 }
}
