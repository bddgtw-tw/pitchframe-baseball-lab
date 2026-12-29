// Material and light of the body: one skinned mesh, one shadow map, a small baked studio.
import * as T from '../three.js'
const noise=`
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float grain(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}`
// Signed distance to the shorts in the bind pose, in metres: negative inside. From the waist to mid-thigh, cut on a slant.
const shorts=`float zone(vec3 p){
  float leg=.70+.10*smoothstep(.06,.24,abs(p.x))-.02*p.z;
  float waist=1.075+.02*cos(p.x*9.)-.10*p.z;
  float arm=smoothstep(.27,.28,abs(p.x));
  return max(max(leg-p.y,p.y-waist),arm*.2-.01);}`
// Light grey body, dark shorts, thin lime piping.
export function twoTone(){
 const m=new T.MeshStandardMaterial({color:0xb9bec1,roughness:.74,metalness:0})
 m.onBeforeCompile=s=>{
  s.uniforms.second={value:new T.Color(0x23282f)};s.uniforms.line={value:new T.Color(0xb4e86f)}
  s.vertexShader='attribute vec4 shade;varying float vShade;varying vec3 vRest;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvShade=shade.x;vRest=position;')
  s.fragmentShader='varying float vShade;varying vec3 vRest;uniform vec3 second,line;\n'+noise+shorts+'\n'+s.fragmentShader
   .replace('#include <color_fragment>',`#include <color_fragment>
    float g=grain(vRest*900.)*.6+grain(vRest*260.)*.4-.5;
    float z=zone(vRest),aa=max(fwidth(z),.0004);
    float inside=1.-smoothstep(-aa,aa,z),edge=1.-smoothstep(.0022-aa,.0022+aa,abs(z-.006));
    diffuseColor.rgb=mix(diffuseColor.rgb,second,inside);
    diffuseColor.rgb=mix(diffuseColor.rgb,line,edge);
    diffuseColor.rgb*=1.+g*.05;`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=clamp(roughnessFactor+(grain(vRest*38.)-.5)*.16+g*.14,.25,1.);`)
   .replace('#include <aomap_fragment>',`float ao=mix(.3,1.,smoothstep(.12,.95,vShade));
    reflectedLight.indirectDiffuse*=ao;reflectedLight.indirectSpecular*=ao*ao;reflectedLight.directDiffuse*=mix(.72,1.,ao);`)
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
 key.shadow.mapSize.set(1024,1024)
 key.shadow.radius=5
 key.shadow.bias=-.0006
 key.shadow.normalBias=.012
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
