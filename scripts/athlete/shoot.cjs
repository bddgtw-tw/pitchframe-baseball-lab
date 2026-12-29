// node shoot.cjs out.png cols '<json list of shots>'
const {chromium}=require('playwright'),fs=require('fs'),http=require('http'),path=require('path')
const root=require('path').resolve(__dirname,'../..');const types={'.js':'text/javascript','.html':'text/html','.json':'application/json','.mjs':'text/javascript'}
;(async()=>{
 const srv=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(b)})}).listen(0)
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 const [,,out,cols,list,dpr]=process.argv,shots=JSON.parse(list.startsWith('@')?fs.readFileSync(list.slice(1)):list)
 const p=await b.newPage({deviceScaleFactor:+(dpr||1)});p.on('console',m=>console.log('>',m.text()));p.on('pageerror',e=>console.log('ERR',e.message))
 await p.goto(`http://localhost:${srv.address().port}/pitchgrow/athlete/mock.html`);await p.waitForFunction('window.ready',null,{timeout:20000})
 const uris=await p.evaluate(async shots=>{const o=[];for(const s of shots){const i=await shot(s);const c=document.querySelector('canvas');const k=document.createElement('canvas');k.width=c.width;k.height=c.height;const x=k.getContext('2d');const g=x.createRadialGradient(k.width/2,k.height*.47,0,k.width/2,k.height*.47,k.width*.75);g.addColorStop(0,'#303f58');g.addColorStop(.76,'#161e2e');x.fillStyle=g;x.fillRect(0,0,k.width,k.height);x.drawImage(c,0,0);o.push([k.toDataURL(),k.width,k.height,i])}return o},shots)
 console.log(JSON.stringify(uris.map(u=>u[3])).slice(0,300))
 if(fs.existsSync(out)&&!out.endsWith('.png')){uris.forEach((u,i)=>fs.writeFileSync(path.join(out,(shots[i].name||i)+'.png'),Buffer.from(u[0].split(',')[1],'base64')))}
 else{const q=await b.newPage({viewport:{width:cols*uris[0][1],height:Math.ceil(uris.length/cols)*uris[0][2]}});await q.setContent('<body style="margin:0;font-size:0;width:'+cols*uris[0][1]+'px">'+uris.map(u=>`<img src="${u[0]}">`).join(''));await q.screenshot({path:out})}
 await b.close();srv.close()
})()
