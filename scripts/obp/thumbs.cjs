// Pictures for the short list: the figure at release, seen from home plate, all at one size and in one frame.
//   node scripts/obp/thumbs.cjs      writes pitchgrow/obp/thumbs/<id>.webp
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path')
const root=path.join(__dirname,'../..'),out=path.join(root,'pitchgrow/obp/thumbs'),ids=JSON.parse(fs.readFileSync(path.join(root,'pitchgrow/obp/picks.json'))).pitches.map(p=>p.id)
const types={'.html':'text/html','.js':'text/javascript','.json':'application/json'}
const page=`<canvas width=360 height=360></canvas><script type="module">
import * as T from '/pitchgrow/three.js'
import {loadToy,toyFigure,readAxes} from '/pitchgrow/toy/toy.js'
import {plastic,studio} from '/pitchgrow/toy/look.js'
import {place} from '/pitchgrow/release.js'
import {readFrames} from '/pitchgrow/measured.js'
const canvas=document.querySelector('canvas'),r=new T.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true})
r.setPixelRatio(1);r.setSize(360,360)
const scene=new T.Scene(),body=new T.Group();scene.add(body)
const light=studio(scene,body,{ground:[],group:new T.Group()},[]),asset=await loadToy()
const S=.92,cam=new T.OrthographicCamera(-S,S,S,-S,.1,20)
const ball=new T.Mesh(new T.SphereGeometry(.0366,24,16),new T.MeshStandardMaterial({color:0xff9a4d,roughness:.6}));body.add(ball)
const toy=toyFigure(body,asset,plastic());toy.group.visible=true
window.shoot=async(id,right,at)=>{
 const data=await (await fetch('/pitchgrow/obp/'+id+'.json')).json(),frames=readFrames(data),f=frames[at]
 toy.load(data.body,right,frames,readAxes(data));light.use(true,r)
 toy.update(f.points,f.facing,0)
 const s=right?1:0;ball.position.copy(place(0,right)).applyQuaternion(right?f.facing.handR:f.facing.handL).add(f.points[15+s])
 const hip=f.points[23].clone().lerp(f.points[24],.5),mid=new T.Vector3(hip.x,hip.y+.28,hip.z-(right?1:-1)*WHERE)
 light.aim(mid);cam.position.copy(mid).add(new T.Vector3(8,0,0));cam.lookAt(mid);r.render(scene,cam)
 return canvas.toDataURL('image/webp',.86)
}
window.ready=true
</script>`.replace('WHERE','.43')
const server=http.createServer((q,a)=>{
 if(q.url==='/'){a.writeHead(200,{'content-type':'text/html'});return a.end(page)}
 const f=path.join(root,q.url.split('?')[0]);if(!fs.existsSync(f)){a.writeHead(404);return a.end()}
 a.writeHead(200,{'content-type':types[path.extname(f)]??'application/octet-stream'});a.end(fs.readFileSync(f))
}).listen(0,async()=>{
 const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist']}),p=await b.newPage()
 p.on('pageerror',e=>console.log(e.message));p.on('console',m=>m.type()==='error'&&console.log(m.text()))
 await p.goto('http://localhost:'+server.address().port+'/');await p.waitForFunction(()=>window.ready,null,{timeout:20000})
 fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true})
 const all=JSON.parse(fs.readFileSync(path.join(root,'pitchgrow/obp/index.json'))).pitches
 for(const id of ids){const q=all.find(q=>q.id===id);fs.writeFileSync(path.join(out,id+'.webp'),Buffer.from((await p.evaluate(a=>shoot(...a),[id,q.hand==='右',q.events[3]])).split(',')[1],'base64'))}
 await b.close();server.close()
})
