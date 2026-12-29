// Materials and light for the body. Everything runs live: one skinned mesh, one shadow map, a small baked studio.
import * as T from '../three.js'
const noise=`
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float grain(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}`
// Signed distances in the bind pose, in metres: negative inside the darker zone.
const zones={
 none:'float zone(vec3 p){return 1.;}',
 // shorts-like block from the waist to mid-thigh, cut on a slant
 suit:`float zone(vec3 p){
  float leg=.70+.10*smoothstep(.06,.24,abs(p.x))-.02*p.z;
  float waist=1.075+.02*cos(p.x*9.)-.10*p.z;
  float arm=smoothstep(.27,.28,abs(p.x));
  return max(max(leg-p.y,p.y-waist),arm*.2-.01);}`
}
function material({color,rough,zone='none',second=0,line=0,grainy=.05,opacity=1}){
 const m=new T.MeshStandardMaterial({color,roughness:rough,metalness:0,transparent:opacity<1,opacity})
 m.onBeforeCompile=s=>{
  s.uniforms.second={value:new T.Color(second)};s.uniforms.line={value:new T.Color(line)}
  s.vertexShader='attribute vec4 shade;varying float vShade;varying vec3 vRest;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvShade=shade.x;vRest=position;')
  s.fragmentShader='varying float vShade;varying vec3 vRest;uniform vec3 second,line;\n'+noise+zones[zone]+'\n'+s.fragmentShader
   .replace('#include <color_fragment>',`#include <color_fragment>
    float g=grain(vRest*900.)*.6+grain(vRest*260.)*.4-.5;
    float z=zone(vRest),aa=max(fwidth(z),.0004);
    float inside=1.-smoothstep(-aa,aa,z),edge=1.-smoothstep(.0022-aa,.0022+aa,abs(z-.006));
    diffuseColor.rgb=mix(diffuseColor.rgb,second,inside);
    ${line?'diffuseColor.rgb=mix(diffuseColor.rgb,line,edge);':''}
    diffuseColor.rgb*=1.+g*${grainy.toFixed(3)};`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=clamp(roughnessFactor+(grain(vRest*38.)-.5)*.16+g*.14,.25,1.);`)
   .replace('#include <aomap_fragment>',`float ao=mix(.3,1.,smoothstep(.12,.95,vShade));
    reflectedLight.indirectDiffuse*=ao;reflectedLight.indirectSpecular*=ao*ao;reflectedLight.directDiffuse*=mix(.72,1.,ao);`)
 }
 m.customProgramCacheKey=()=>zone+line+grainy
 return m
}
export const looks={
 stone:o=>material({color:0xb4b7b8,rough:.78,zone:'suit',second:0xa6a9aa,line:0x5d6163,opacity:o}),
 graphite:o=>material({color:0x6b737d,rough:.5,grainy:.1,zone:'suit',second:0x4a5159,line:0x2c3137,opacity:o}),
 duo:o=>material({color:0xb9bec1,rough:.74,zone:'suit',second:0x23282f,line:0xb4e86f,opacity:o})
}
let room
function studioLight(renderer){
 if(room)return room
 const s=new T.Scene(),box=(w,h,x,y,z,c,i)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(i),side:T.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);s.add(m)}
 s.background=new T.Color(0x0b0e13)
 box(5,3,-3,5,3,0xfff9f1,5);box(2,5,5,1.5,-3,0xf0f3fa,3.4);box(2,4,-5,1,-3,0xf0f3fa,1.6);box(9,9,0,-4,0,0x4a5148,1.3);box(6,4,1,2,6,0xe8eefc,.7)
 return room=new T.PMREMGenerator(renderer).fromScene(s,.035).texture
}
const power={stone:[2.3,1.6,.62],graphite:[3.4,4.2,1.25],duo:[2.3,1.8,.62]}
export function studio(scene,body,renderer,look){
 const [k,r,e]=power[look]
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1
 scene.environment=studioLight(renderer)
 const key=new T.DirectionalLight(0xfff6ec,k),rim=new T.DirectionalLight(0xdce8ff,r)
 key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.radius=5;key.shadow.bias=-.0006;key.shadow.normalBias=.012
 Object.assign(key.shadow.camera,{left:-1.25,right:1.25,top:1.25,bottom:-1.25,near:.5,far:9})
 body.add(key,key.target,rim,rim.target)
 return (floor,frame,mound)=>{
  const seen=new Set()
  floor.traverse(o=>{
   if(!o.isMesh)return
   for(const m of [o.material].flat())if(seen.has(m))continue;else if(m.color&&!m.isShaderMaterial){const c=m.color,l=c.r*.3+c.g*.59+c.b*.11;c.lerp(new T.Color(l,l,l),.35).multiplyScalar(.62);m.toneMapped=false;seen.add(m)}
  })
  const covers=[];floor.traverse(o=>{if(o.isMesh&&o.visible&&o.geometry.type!=='BoxGeometry'&&!o.material.isShaderMaterial)covers.push(o)})
  for(const o of covers){const g=o.geometry.clone();g.computeVertexNormals();const c=new T.Mesh(g,new T.ShadowMaterial({opacity:o.geometry.type==='PlaneGeometry'?.25:.5,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));c.receiveShadow=true;c.renderOrder=0;o.add(c)}
  // The key stands to the camera's left and above, the rim behind to the right; both keep their height over the ground.
  const turn=-body.rotation.y,low=frame.points[23].clone().lerp(frame.points[24],.5)
  const place=(l,az,el,d)=>{const a=turn+az;l.position.set(Math.sin(a)*Math.cos(el),Math.sin(el),Math.cos(a)*Math.cos(el)).multiplyScalar(d).add(low);l.target.position.copy(low)}
  place(key,-.75,.95,4);place(rim,2.6,.5,4)
  if(body.rotation.x>.5)key.shadow.radius=5
 }
}
