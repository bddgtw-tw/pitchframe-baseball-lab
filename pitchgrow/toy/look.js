// Material and light of the figure: matte plastic, one shadow map, a small baked studio.
import * as T from '../three.js'
const guides=`
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
// Cover of a line where the plane d=0 meets the surface. n is the slope of d along the normal; at least about a pixel wide.
float stroke(float d,float n){
 float g=sqrt(max(1.-n*n,.04)),px=max(length(vec2(dFdx(d),dFdy(d))),1e-6),w=max(.003*g,px*.6);
 return 1.-smoothstep(w-px*.6,w+px*.6,abs(d));
}
float guide(vec3 p,vec3 n,vec2 k){
 if(k.x<.5)return 0.;
 float a=k.x>3.5?(k.x>4.5?-twist.y:twist.x)*clamp((-p.y-.03)/.2,0.,1.):0.,c=cos(a),s=sin(a);
 float side=p.x*c-p.z*s,front=p.x*s+p.z*c,run=stroke(side,n.x*c-n.z*s);
 if(k.x>2.5&&k.x<3.5)run*=smoothstep(.1,.4,n.y);
 else if(k.x>1.5)run*=smoothstep(0.,.004,front);
 return max(run,stroke(p.y-k.y,n.y));
}`
// One colour, a fine grain and the baked shade of the seams.
export function plastic(color=0xc4c9ce){
 const m=new T.MeshPhysicalMaterial({color,roughness:.56,metalness:0,clearcoat:.08,clearcoatRoughness:.5})
 m.userData={guides:{value:1},twist:{value:new T.Vector2()}}
 m.onBeforeCompile=s=>{
  s.uniforms.guides=m.userData.guides;s.uniforms.twist=m.userData.twist
  s.vertexShader='attribute float shade;attribute vec2 guide;varying float vShade;varying vec2 vGuide;varying vec3 vOwn,vFace;\n'+s.vertexShader
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvShade=shade;vGuide=guide;vOwn=position;vFace=normal;')
  s.fragmentShader='varying float vShade;varying vec2 vGuide;varying vec3 vOwn,vFace;uniform float guides;uniform vec2 twist;\n'+guides+'\n'+s.fragmentShader
   .replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012,.014,.017),guides*guide(vOwn,normalize(vFace),vGuide));')
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor+=(h31(floor(vOwn*1400.))-.5)*.06;')
   .replace('#include <aomap_fragment>','float ao=vShade;reflectedLight.indirectDiffuse*=ao;reflectedLight.indirectSpecular*=ao*ao;reflectedLight.directDiffuse*=mix(.55,1.,ao);reflectedLight.directSpecular*=ao;')
 }
 return m
}
function room(renderer){
 const s=new T.Scene(),box=(w,h,x,y,z,c,i)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(i),side:T.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);s.add(m)}
 s.background=new T.Color(0x0b0e13)
 box(5,3,-3,5,3,0xfff9f1,5);box(2,5,5,1.5,-3,0xf0f3fa,3.4);box(2,4,-5,1,-3,0xf0f3fa,1.6);box(9,9,0,-4,0,0x4a5148,1.3);box(6,4,1,2,6,0xe8eefc,.7)
 return new T.PMREMGenerator(renderer).fromScene(s,.035).texture
}
// Everything that differs between the demos and an imported clip: light, tone mapping and a calmer ground.
// `floor` comes from floor.js and `old` are the lights of the wooden figure.
export function studio(scene,body,floor,old){
 const key=new T.DirectionalLight(0xfff6ec,2.3),rim=new T.DirectionalLight(0xdce8ff,1.8),lights=[key,key.target,rim,rim.target]
 key.castShadow=true
 key.shadow.mapSize.set(2048,2048)
 key.shadow.radius=3
 key.shadow.bias=-.0003
 key.shadow.normalBias=.004
 Object.assign(key.shadow.camera,{left:-1.25,right:1.25,top:1.25,bottom:-1.25,near:.5,far:9})
 // Clear sheets on the ground that only catch the body's shadow.
 const sheets=floor.ground.map((mesh,i)=>{
  const sheet=new T.Mesh(mesh.geometry,new T.ShadowMaterial({opacity:i?.5:.25,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}))
  sheet.receiveShadow=true
  mesh.add(sheet)
  return [sheet,mesh]
 })
 const paints=new Map()
 floor.group.traverse(o=>{
  for(const m of [o.material].flat())if(m?.color&&!m.isShadowMaterial){
   const c=m.color,l=c.r*.3+c.g*.59+c.b*.11
   paints.set(m,[c.clone(),c.clone().lerp(new T.Color(l,l,l),.35).multiplyScalar(.62)])
  }
 })
 let on=false,light
 const place=(l,at,az,el)=>{
  l.position.set(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el)).multiplyScalar(4).add(at)
  l.target.position.copy(at)
 }
 return {
  use(next,renderer){
   if(next===on)return
   on=next
   light??=room(renderer)
   scene.environment=on?light:null
   renderer.shadowMap.enabled=on
   renderer.shadowMap.type=T.PCFSoftShadowMap
   renderer.toneMapping=on?T.ACESFilmicToneMapping:T.NoToneMapping
   for(const l of old)l.visible=!on
   if(on)body.add(...lights)
   else body.remove(...lights)
   for(const [sheet] of sheets)sheet.visible=on
   for(const [m,colors] of paints)m.color.copy(colors[Number(on)])
   scene.traverse(o=>{for(const m of [o.material].flat())if(m){if(m.isMeshBasicMaterial)m.toneMapped=false;m.needsUpdate=true}})
  },
  // The key stands to the camera's left and above, the rim behind to the right; both keep their height over the ground.
  aim(at){
   if(!on)return
   for(const [sheet,mesh] of sheets)sheet.geometry=mesh.geometry // each pitch has its own mound
   place(key,at,-body.rotation.y-.75,.95)
   place(rim,at,-body.rotation.y+2.6,.5)
  }
 }
}
