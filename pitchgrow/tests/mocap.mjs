// 以真實投球動作捕捉加上模擬雜訊，比較各種濾波。資料不隨儲存庫提供（CC BY-NC-SA 4.0，限非商業使用）。
// 下載 https://github.com/drivelineresearch/openbiomechanics 的 pitching_landmarks.zip 並解壓，然後執行：
// node pitchgrow/tests/mocap.mjs landmarks.csv openbiomechanics/baseball_pitching/data/poi/poi_metrics.csv
import fs from 'node:fs'
import readline from 'node:readline'
import {PoseTrack,person,N} from '../pose-filter.js'
const [,,LANDMARKS,POI]=process.argv
const table=t=>{const [h,...r]=t.trim().split(/\r?\n/).map(l=>l.split(','));return r.map(x=>Object.fromEntries(h.map((k,i)=>[k,x[i]])))}
const hand=Object.fromEntries(table(fs.readFileSync(POI,'utf8')).map(r=>[r.session_pitch,r.p_throws]))
// 固定間隔抽樣：左投 20 球、右投 40 球
const every=(side,n)=>{const l=Object.keys(hand).filter(k=>hand[k]===side).sort();return Array.from({length:n},(_,i)=>l[Math.floor(i*l.length/n)])}
const pick=new Set([...every('L',20),...every('R',40)])
const NAMES=['shoulder_jc','glove_shoulder_jc','elbow_jc','glove_elbow_jc','wrist_jc','glove_wrist_jc','rear_hip','lead_hip','rear_knee_jc','lead_knee_jc','rear_ankle_jc','lead_ankle_jc']
const D={};let head
for await(const line of readline.createInterface({input:fs.createReadStream(LANDMARKS)})){
 const c=line.split(',')
 if(!head){head=Object.fromEntries(c.map((k,i)=>[k,i]));continue}
 if(!pick.has(c[0]))continue
 const v=k=>c[head[k]]===''?null:Number(c[head[k]])
 ;(D[c[0]]??={hand:hand[c[0]],br:v('BR_time'),f:[]}).f.push([v('time'),...NAMES.map(n=>['_x','_y','_z'].map(a=>v(n+a)))])
}
let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647,gs=()=>Math.sqrt(-2*Math.log(rnd()||1e-9))*Math.cos(6.2832*rnd())
const ORDER={R:[12,11,14,13,16,15,24,23,26,25,28,27],L:[11,12,13,14,15,16,23,24,25,26,27,28]}
const JS=[11,12,13,14,15,16,23,24,25,26,27,28]
function truth(q){const m=ORDER[q.hand],full=q.f.filter(f=>f.slice(1).every(p=>p.every(v=>v!==null)));return full.map(f=>{const w=Array.from({length:N},()=>[0,0,0]);m.forEach((j,i)=>{const [x,y,z]=f[i+1];w[j]=[x,-z,y]});const c=[0,1,2].map(a=>(w[23][a]+w[24][a])/2);for(const p of w)for(let a=0;a<3;a++)p[a]-=c[a]
 const s=[0,1,2].map(a=>(w[11][a]+w[12][a])/2);for(let i=0;i<11;i++)w[i]=[s[0]+.02*(i%2?1:-1),s[1]-.2,s[2]];for(const i of[17,19,21])w[i]=[...w[15]];for(const i of[18,20,22])w[i]=[...w[16]];for(const i of[29,31])w[i]=[w[27][0],w[27][1]+.05,w[27][2]];for(const i of[30,32])w[i]=[w[28][0],w[28][1]+.05,w[28][2]];return {t:f[0],w}})}
const ang=(p,a,b,c)=>{const u=[0,1,2].map(x=>p[a][x]-p[b][x]),v=[0,1,2].map(x=>p[c][x]-p[b][x]);return Math.acos(u.reduce((s,q,i)=>s+q*v[i],0)/Math.hypot(...u)/Math.hypot(...v))*57.2958}
const A={};const push=(k,m,v)=>((A[k]??={})[m]??=[]).push(v)
for(const fps of [30,60])for(const [id,q] of Object.entries(D)){
 const T=truth(q);if(T.length<250)continue;const step=360/fps,S=T.filter((_,i)=>i%step===0).map(f=>({t:f.t,w:f.w}))
 const br=S.reduce((b,f,i)=>Math.abs(f.t-q.br)<Math.abs(S[b].t-q.br)?i:b,0),sw=br+4+Math.floor(rnd()*4)
 let gap=-1;const obs=S.map((f,i)=>{const prev=S[Math.max(0,i-1)];const w=f.w.map((p,j)=>{const v=i?Math.hypot(...p.map((x,a)=>x-prev.w[j][a]))*fps:0,n=1+v/6,o=rnd()<.01?.25:0;return {x:p[0]+gs()*(.010*n+o),y:p[1]+gs()*(.010*n+o),z:p[2]+gs()*(.022*n+o),visibility:.95}})
  if(rnd()<.03)gap=i+1+Math.floor(rnd()*2);if(i<=gap&&i>2&&Math.abs(i-br)>3)return null
  if(i>=sw&&i<sw+3)for(let j=11;j<33;j+=2)[w[j],w[j+1]]=[w[j+1],w[j]];return w})
 const tr=new PoseTrack();obs.forEach((w,i)=>{tr.add(S[i].t,w?[person(w,w.map(p=>({x:.5+p.x*.25,y:.5+p.y*.25})),1)]:[]);tr.refineTail()});tr.finish()
 const O=obs.map(w=>w&&w.map(p=>[p.x,p.y,p.z]))
 const ma=O.map((w,i)=>{const u=[-2,-1,0,1,2].map(d=>O[i+d]).filter(Boolean);return w&&w.map((_,j)=>[0,1,2].map(a=>u.reduce((s,x)=>s+x[j][a],0)/u.length))})
 let h=null,dh=null;const eu=O.map(w=>{if(!w)return null;if(!h){h=w.map(p=>[...p]);dh=w.map(()=>[0,0,0]);return h.map(p=>[...p])}w.forEach((p,j)=>p.forEach((x,a)=>{const al=c=>1/(1+fps/(6.283*c));const d=(x-h[j][a])*fps;dh[j][a]+=al(1)*(d-dh[j][a]);h[j][a]+=al(1.5+2*Math.abs(dh[j][a]))*(x-h[j][a])}));return h.map(p=>[...p])})
 const mine=tr.frames.map(f=>f.points&&Array.from({length:N},(_,j)=>f.state[j]?[f.points[j*3],-f.points[j*3+1],-f.points[j*3+2]]:null))
 const jw=q.hand==='R'?16:15,je=jw-2,js=jw-4
 for(const [m,X] of Object.entries({raw:O,'moving avg 5':ma,'One Euro':eu,ours:mine})){const k=fps+' '+m;let e=0,n=0,el=0,en=0,see=0;const cv=[]
  X.forEach((w,i)=>{if(!w)return;see++;for(const j of JS)if(w[j]){e+=w[j].reduce((s,v,a)=>s+(v-S[i].w[j][a])**2,0);n++}if(w[js]&&w[je]&&w[jw]){el+=(ang(w,js,je,jw)-ang(S[i].w,js,je,jw))**2;en++;cv.push(Math.hypot(...[0,1,2].map(a=>w[jw][a]-w[je][a])))}})
  const pk=W=>{let b=0;for(let i=Math.max(1,br-4);i<=Math.min(W.length-1,br+3);i++)if(W[i]?.[jw]&&W[i-1]?.[jw])b=Math.max(b,Math.hypot(...[0,1,2].map(a=>W[i][jw][a]-W[i-1][jw][a]))*fps);return b}
  push(k,'errMm',Math.sqrt(e/n)*1000);push(k,'elbowDeg',Math.sqrt(el/en));push(k,'peak%',100*pk(X)/pk(S.map(s=>s.w)));const mu=cv.reduce((a,b)=>a+b)/cv.length;push(k,'forearmCV%',100*Math.sqrt(cv.reduce((a,b)=>a+(b-mu)**2,0)/cv.length)/mu);push(k,'usable%',100*see/S.length)}
}
console.table(Object.fromEntries(Object.entries(A).map(([k,o])=>[k,{n:o.errMm.length,...Object.fromEntries(Object.entries(o).map(([m,v])=>[m,+(v.reduce((a,b)=>a+b)/v.length).toFixed(1)]))}])))
