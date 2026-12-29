import * as T from './three.js'
const edges=[[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28],[27,31],[28,32]]
function setup(view){
 const renderer=new T.WebGLRenderer({antialias:true})
 renderer.setPixelRatio(Math.min(devicePixelRatio,2))
 renderer.setClearColor(0x092c29)
 const scene=new T.Scene()
 const camera=new T.OrthographicCamera(-1,1,1,-1,.01,20)
 camera.position.z=5
 const body=new T.Group()
 scene.add(body,new T.HemisphereLight(0xffffff,0x627781,2))
 const sun=new T.DirectionalLight(0xffffff,2)
 sun.position.set(3,4,5)
 scene.add(sun)
 const canvas=renderer.domElement
 view.innerHTML='<small>單鏡頭推估 · 拖曳旋轉 ｜ 藍左、黃右</small><div class="row"><button>原視角</button><button>側視</button><button>−</button><button>＋</button></div>'
 view.firstChild.after(canvas)
 function draw(){
  if(!canvas.clientWidth)return
  const ratio=canvas.clientWidth/canvas.clientHeight
  camera.left=-ratio
  camera.right=ratio
  camera.updateProjectionMatrix()
  renderer.setSize(canvas.clientWidth,canvas.clientHeight,false)
  renderer.render(scene,camera)
 }
 new ResizeObserver(draw).observe(canvas)
 let last
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);last=e}
 canvas.onpointermove=e=>{
  if(!last||!canvas.hasPointerCapture(e.pointerId))return
  body.rotation.y+=(e.clientX-last.clientX)*.015
  body.rotation.x=T.MathUtils.clamp(body.rotation.x+(e.clientY-last.clientY)*.01,-1,1)
  last=e
  draw()
 }
 view.querySelectorAll('button').forEach((btn,i)=>btn.onclick=()=>{
  if(i<2){body.rotation.set(0,i*Math.PI/2,0);camera.zoom=1}
  else camera.zoom=T.MathUtils.clamp(camera.zoom+(i===2?-.2:.2),.5,3)
  draw()
 })
 return {body,draw,camera}
}
export function show(view,landmarks){
 const {body,draw,camera}=view.viewer??=setup(view)
 for(const item of body.children){item.geometry.dispose();item.material.dispose()}
 body.clear()
 const points=landmarks.map(p=>p.visibility>=.65?new T.Vector3(p.x,-p.y,-p.z):null)
 function add(shape,pos,color){
  const mesh=new T.Mesh(shape,new T.MeshStandardMaterial({color}))
  mesh.position.copy(pos)
  body.add(mesh)
  return mesh
 }
 for(const i of new Set(edges.flat()))if(points[i])add(new T.SphereGeometry(.033),points[i],i%2?0x55cfff:0xffc854)
 for(const [i,j] of edges){
  if(!points[i]||!points[j])continue
  const delta=points[j].clone().sub(points[i])
  const bone=add(new T.CylinderGeometry(.014,.014,delta.length),points[i].clone().lerp(points[j],.5),0xd7ffe1)
  bone.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize())
 }
 if(!body.children.length)throw Error('No visible joints')
 body.rotation.set(0,0,0)
 camera.zoom=1
 const bounds=new T.Box3().setFromObject(body)
 const center=bounds.getCenter(new T.Vector3())
 for(const item of body.children)item.position.sub(center)
 draw()
}
