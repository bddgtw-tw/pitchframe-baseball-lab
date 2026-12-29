// 瀏覽器實測：需要 Playwright 與一段自備的單人短片（3 秒內較快）。
// node pitchgrow/tests/browser.cjs 單人影片.mp4 [無人影片.mp4]
// ONLY=speed,view 可只跑其中幾項
const {chromium}=require('playwright'),http=require('node:http'),fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'../..'),[clip,empty]=process.argv.slice(2).map(f=>path.resolve(f))
const TYPES={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm'}
const server=http.createServer((q,a)=>{
 let f=path.join(root,decodeURIComponent(q.url.split('?')[0]))
 if(f.endsWith(path.sep))f+='index.html'
 if(!f.startsWith(root)||!fs.existsSync(f)){a.writeHead(404);return a.end()}
 a.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'})
 fs.createReadStream(f).pipe(a)
})
let failed=0
const ok=(name,pass,detail='')=>{if(!pass)failed++;console.log(pass?'PASS':'FAIL',name,detail)}
;(async()=>{
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const b=await chromium.launch({args:['--enable-precise-memory-info']}),url=`http://127.0.0.1:${server.address().port}/pitchgrow/`
const open=async()=>{const p=await b.newPage({viewport:{width:390,height:844}});p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));await p.goto(url);return p}
const st=p=>p.textContent('#status')
const done=(p,t=120000)=>p.waitForFunction(()=>/已完成|未辨識到|可改用/.test(document.getElementById('status').textContent),null,{timeout:t}).then(()=>st(p))
const hash=p=>p.locator('canvas').screenshot().then(x=>x.toString('base64'))
const seek=(p,i)=>p.evaluate(i=>{const t=document.getElementById('time');t.value=i;t.oninput()},i)
const T={
 async speed(){
  const p=await open()
  await p.evaluate(()=>{new PerformanceObserver(l=>{for(const e of l.getEntries())window.long=(window.long||0)+e.duration}).observe({type:'longtask'});const n=document.getElementById('panel'),t=document.getElementById('transport')||n;document.getElementById('file').addEventListener('change',()=>window.t0=performance.now(),true);new MutationObserver(()=>{if(!n.hidden&&!t.hidden&&window.t0)window.t1??=performance.now()}).observe(document.body,{attributes:true,subtree:true})})
  await p.setInputFiles('#file',clip)
  const s=await done(p),r=await p.evaluate(()=>({first:Math.round(t1-t0),total:Math.round(performance.now()-t0),blocked:Math.round(window.long||0)}))
  ok('完成分析',/已完成/.test(s),`${s} 首格 ${r.first} ms，全程 ${r.total} ms，主執行緒卡頓 ${r.blocked} ms`)
 },
 async swap(){
  const p=await open()
  await p.setInputFiles('#file',clip);await p.waitForSelector('#play');await p.waitForTimeout(1500)
  for(let i=0;i<3;i++){await p.setInputFiles('#file',clip);await p.waitForTimeout(40)}
  const s=await done(p),m=await p.evaluate(()=>+document.getElementById('time').max)
  ok('中途連續換片',/已完成/.test(s)&&!p.errs.length,`${s} max ${m} ${p.errs}`)
 },
 async view(){
  const p=await open();await p.setInputFiles('#file',clip);await done(p);await p.waitForTimeout(500)
  await p.click('#view-left');await seek(p,3);await p.waitForTimeout(500);const a=await hash(p)
  await p.click('#next');await p.click('#prev');await p.waitForTimeout(500)
  ok('逐格保留視角',a===await hash(p))
  await p.click('#play');await p.waitForTimeout(500);await p.click('#play');await seek(p,3);await p.waitForTimeout(500)
  ok('播放保留視角',a===await hash(p))
 },
 async context(){
  const p=await open();await p.setInputFiles('#file',clip);await done(p);await seek(p,3);await p.waitForTimeout(500)
  const lose=back=>p.evaluate(async back=>{const e=document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context');e.loseContext();if(back){await new Promise(r=>setTimeout(r,300));e.restoreContext()}},back)
  const ink=async()=>(await p.locator('canvas').screenshot()).length,a=await ink()
  await lose(true);await p.waitForTimeout(900);const c=await ink();ok('WebGL 中斷後恢復',Math.abs(a-c)<a*.02,`${a} ${c}`)
  await lose(false);await p.waitForTimeout(3200);const d=await ink();ok('WebGL 未恢復時重建',Math.abs(a-d)<a*.02&&!p.errs.length,`${a} ${d} ${p.errs}`)
 },
 async fallback(){
  const p=await open();await p.addInitScript(()=>{delete window.VideoDecoder;delete window.Worker});await p.reload()
  await p.setInputFiles('#file',clip);const s=await done(p);ok('無 Worker／WebCodecs 時退回',/已完成/.test(s),s)
 },
 async model(){
  const p=await open();await p.route('**/pose_landmarker_lite.task',r=>r.abort());await p.reload()
  await p.setInputFiles('#file',clip);const s=await done(p);ok('模型載入失敗有提示',/模型載入失敗/.test(s),s)
  await p.unroute('**/pose_landmarker_lite.task');await p.setInputFiles('#file',clip);await p.waitForTimeout(100);const r=await done(p);ok('重試後恢復',/已完成/.test(r),r)
 },
 async background(){
  const p=await open();await p.setInputFiles('#file',clip);await p.waitForTimeout(1200)
  await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>window.H});window.H=true});await p.waitForTimeout(800)
  const a=await st(p);await p.waitForTimeout(1200);const c=await st(p)
  await p.evaluate(()=>{window.H=false;document.dispatchEvent(new Event('visibilitychange'))});const d=await done(p)
  ok('背景暫停、回前景續作',a===c&&/已完成/.test(d),d)
 },
 async memory(){
  const p=await open(),c=await p.context().newCDPSession(p),r=[]
  for(let i=0;i<5;i++){await p.setInputFiles('#file',clip);await p.waitForTimeout(150);await done(p);await p.waitForTimeout(500);await c.send('HeapProfiler.collectGarbage');r.push(+((await c.send('Runtime.getHeapUsage')).usedSize/1e6).toFixed(1))}
  ok('重複載入記憶體穩定（MB）',r[4]-r[1]<3,r.join(' '))
 }
}
// 動捕示範、圖層與影片互相切換
T.demo=async()=>{
 const p=await open(),at=()=>p.evaluate(()=>+document.getElementById('time').value),max=()=>p.evaluate(()=>+document.getElementById('time').max)
 await p.waitForFunction(()=>/量測排名/.test(document.getElementById('status').textContent))
 const a=await at();await p.waitForTimeout(400);ok('動捕示範自動播放',a!==await at())
 const end=await max();await p.click('#play');await seek(p,end-2);await p.click('#play');await p.waitForTimeout(500)
 ok('動捕示範循環',await at()<end-2&&await p.textContent('#play')==='暫停')
 const spots=[];for(const n of [0,1,2,3]){await p.locator('#events button').nth(n).click();spots.push(await at())}
 ok('四個事件依序跳轉',spots.every((v,i)=>!i||v>spots[i-1]),spots.join(' '))
 const talk=await p.textContent('#lesson');ok('學習說明跟著事件',/放球/.test(talk)&&/球速/.test(talk)&&/投手丘坡度/.test(await p.textContent('#slope')))
 await seek(p,20);await p.locator('#next').hover();await p.mouse.down();await p.waitForTimeout(900);await p.mouse.up();const far=await at();await p.waitForTimeout(300)
 ok('長按連續逐格、放開即停',far>22&&far===await at(),`20 ${far}`)
 const c=await hash(p);await p.locator('#layers button').nth(1).click();const d=await hash(p);await p.locator('#layers button').nth(1).click()
 ok('關節圖層可開關',c!==d&&c===await hash(p))
 await p.setInputFiles('#file',clip);await p.waitForFunction(()=>/預設比例/.test(document.getElementById('status').textContent))
 const id=await p.evaluate(()=>{const s=document.getElementById('pitch');s.value=s.querySelectorAll('optgroup option')[4].value;s.onchange();return s.value})
 await p.waitForTimeout(2500);ok('建模中切回動捕',(await st(p)).endsWith(id)&&!p.errs.length,p.errs.join())
 await p.setInputFiles('#file',clip);const s=await done(p)
 ok('再切回影片',/已完成/.test(s)&&await p.locator('#events').isHidden()&&await p.locator('#lesson').isHidden()&&await p.locator('#slope').isHidden()&&!p.errs.length,s+p.errs)
}
// 七個標準視角：示範與匯入影片共用；播放、逐格與換片都保留所選視角
T.angles=async()=>{
 const p=await open(),ids=['iso','top','front','right','left','back','bottom'],pressed=()=>p.evaluate(()=>[...document.querySelectorAll('#views [aria-pressed=true]')].map(b=>b.id).join())
 await p.waitForFunction(()=>/量測排名/.test(document.getElementById('status').textContent))
 const round=async name=>{const seen=new Set();let marks=true;for(const id of ids){await p.click('#view-'+id);await p.waitForTimeout(80);marks&&=await pressed()==='view-'+id;seen.add(await hash(p))};ok(name+'七個視角各自不同',marks&&seen.size===7,seen.size)}
 await p.locator('#events button').nth(3).click();await round('示範')
 await p.setInputFiles('#file',clip);await done(p);ok('匯入影片預設為拍攝方向',await pressed()==='view-front')
 await seek(p,20);await round('影片')
 await p.click('#view-iso');await p.click('#next');await p.click('#play');await p.waitForTimeout(400);await p.click('#play');ok('播放與逐格不改視角',await pressed()==='view-iso')
 const q=await p.locator('canvas').boundingBox();await p.mouse.move(q.x+150,q.y+100);await p.mouse.down();await p.mouse.move(q.x+190,q.y+110,{steps:3});await p.mouse.up()
 ok('拖曳後改為自訂角度',await pressed()===''&&await p.textContent('#viewnote')==='自訂角度'&&!p.errs.length,p.errs.join())
}
if(empty)T.empty=async()=>{const p=await open();await p.setInputFiles('#file',empty);const s=await done(p);ok('無人畫面',/未辨識到/.test(s),s)}
const only=process.env.ONLY?.split(',')
for(const [name,run] of Object.entries(T))if(!only||only.includes(name))try{await run()}catch(e){ok(name,false,e.message.slice(0,200))}
await b.close();server.close();process.exit(failed?1:0)
})()
