// Measures the finished skin, not the inputs: every number comes from the deformed vertices of every frame.
import fs from 'fs'
const R=new URL('../../',import.meta.url).pathname+'pitchgrow/'
const T=await import(R+'three.js')
const {unpack,createRig}=await import(R+'athlete/athlete.js')
const read=f=>JSON.parse(fs.readFileSync(f))
const b=fs.readFileSync(R+'athlete/athlete.bin'),asset=unpack(read(R+'athlete/athlete.json'),b.buffer.slice(b.byteOffset,b.byteOffset+b.length))
const {rig:info,geometry:g}=asset,P=g.attributes.position.array,SI=g.attributes.skinIndex.array,SW=g.attributes.skinWeight.array,n=info.vertices
const deg=180/Math.PI,names=info.bones
const wt=(i,test)=>{let s=0;for(let k=0;k<4;k++)if(test(names[SI[i*4+k]]))s+=SW[i*4+k]/255;return s}
const pick=(test,min=.995)=>Array.from({length:n},(_,i)=>i).filter(i=>wt(i,test)>=min)
const is=(...a)=>x=>a.includes(x)
// small linear algebra: least-squares affine map rest->posed
function affine(ids,out){
 const A=Array.from({length:4},()=>[0,0,0,0]),B=Array.from({length:4},()=>[0,0,0])
 for(const i of ids){const r=[P[i*3],P[i*3+1],P[i*3+2],1];for(let a=0;a<4;a++){for(let c=0;c<4;c++)A[a][c]+=r[a]*r[c];for(let c=0;c<3;c++)B[a][c]+=r[a]*out[i*3+c]}}
 for(let p=0;p<4;p++){let m=p;for(let r=p+1;r<4;r++)if(Math.abs(A[r][p])>Math.abs(A[m][p]))m=r;[A[p],A[m]]=[A[m],A[p]];[B[p],B[m]]=[B[m],B[p]]
  for(let r=0;r<4;r++)if(r!==p){const f=A[r][p]/A[p][p];for(let c=p;c<4;c++)A[r][c]-=f*A[p][c];for(let c=0;c<3;c++)B[r][c]-=f*B[p][c]}}
 const X=B.map((r,i)=>r.map(v=>v/A[i][i]));return v=>new T.Vector3(...[0,1,2].map(c=>X[0][c]*v.x+X[1][c]*v.y+X[2][c]*v.z+X[3][c])) }
const V=a=>new T.Vector3(...a)
const rows=[],worst={joint:0,dir:{},pos:{},twist:0}
const stats={};const add=(k,v)=>{(stats[k]??=[]).push(v)}
const index=read(R+'obp/index.json').pitches
const limb=(a,S)=>[0,1,2,3].map(i=>a+i+S)
const sets={head:pick(is('head')),chest:pick(is('chest'),.93),pelvis:pick(is('pelvis'),.9)}
for(const S of 'LR'){sets['hand'+S]=pick(is('hand'+S));sets['foot'+S]=pick(is('foot'+S))
 for(const a of['upper','fore','thigh','shank'])for(const e of[0,3])sets[a+e+S]=pick(is(...(e?[a+2+S,a+3+S]:[a+0+S,a+1+S])),.98)}
// surface rings round each joint: is the skin centred on the joint?
const ring={}
info.side.L&&['L','R'].forEach((S,s)=>{const j=info.side[S].j;for(const [k,a,b] of[['elbow','shoulder','wrist'],['wrist','elbow','hand'],['knee','hip','ankle'],['ankle','knee',null]]){
 const p=V(j[k]),d=p.clone().sub(V(j[a])).normalize();if(b)d.add(V(j[b]).sub(p).normalize()).normalize()
 const fam=k==='elbow'?/^(upper|elbow|fore)/:k==='wrist'?/^(fore|wrist|hand)/:k==='knee'?/^(thigh|knee|shank)/:/^(shank|ankle|foot)/
 ring[k+S]=Array.from({length:n},(_,i)=>i).filter(i=>Math.abs(V([P[i*3],P[i*3+1],P[i*3+2]]).sub(p).dot(d))<.012&&wt(i,x=>fam.test(x)&&x.endsWith(S))>.9)}})
console.log(Object.entries(sets).map(([k,v])=>k+':'+v.length).join(' '));
let frames=0;const t0=performance.now();let solveTime=0
const out=new Float32Array(n*3),only=process.argv[2]?+process.argv[2]:1
for(const it of index){
 const d=read(R+'obp/'+it.id+'.json')
 const fr=d.ticks.map((t,i)=>{const points=[],facing={};d.keys.forEach((k,j)=>points[k]=new T.Vector3(...d.xyz[i][j]).multiplyScalar(.001));d.parts.forEach((q,j)=>facing[q]=new T.Quaternion(...d.turn[i][j]).normalize());return {points,facing,time:t/360}})
 const rig=createRig(asset,d.body,it.hand==='右');rig.study(fr)
 for(const f of fr){
  const a=performance.now();rig.solve(f.points,f.facing);solveTime+=performance.now()-a;frames++
  const E=rig.matrices.map(m=>m.elements)
  for(let i=0;i<n;i++){let x=0,y=0,z=0;const u=P[i*3],v=P[i*3+1],w=P[i*3+2];for(let k=0;k<4;k++){const q=SW[i*4+k]/255;if(!q)continue;const e=E[SI[i*4+k]];x+=q*(e[0]*u+e[4]*v+e[8]*w+e[12]);y+=q*(e[1]*u+e[5]*v+e[9]*w+e[13]);z+=q*(e[2]*u+e[6]*v+e[10]*w+e[14])}out[i*3]=x;out[i*3+1]=y;out[i*3+2]=z}
  if(out.some(v=>!isFinite(v)))throw Error('nan '+it.id)
  const facing=(k,q,restFrame)=>{const m=affine(sets[k],out),o=m(new T.Vector3());const ax=[[1,0,0],[0,1,0],[0,0,1]].map(V)
   // scaled axes stay parallel to the part's own axes
   const e=Math.max(...ax.map(x=>{const r=x.clone().applyQuaternion(restFrame),got=m(r).sub(o).normalize();return got.angleTo(x.clone().applyQuaternion(q))*deg}));add('dir '+k,e)}
  const I=new T.Quaternion();for(const k of['head','chest','pelvis'])add('dir rig '+k,new T.Quaternion().setFromRotationMatrix(new T.Matrix4().extractRotation(rig.matrices[rig.id[k]])).angleTo(f.facing[k])*deg);facing('head',f.facing.head,I);facing('chest',f.facing.chest,I);facing('pelvis',f.facing.pelvis,I)
  ;['L','R'].forEach((S,s)=>{const r=rig.rest[s],p=f.points
   facing('hand'+S,s?f.facing.handR:f.facing.handL,r.hand);facing('foot'+S,s?f.facing.footR:f.facing.footL,r.foot)
   // joints, read off the skin on both sides of each joint
   const near=(k,restJ,i)=>add('joint '+k,affine(sets[k],out)(restJ).distanceTo(p[i+s])*1000)
   near('hand'+S,r.p.wrist,15);near('foot'+S,r.p.ankle,27)
   for(const [k,i,j] of[['elbow',11,15],['wrist',13,15],['knee',23,27],['ankle',25,27]]){
    const c=new T.Vector3(),lo=V([1e9,1e9,1e9]),hi=lo.clone().negate(),at=k==='elbow'?13:k==='wrist'?15:k==='knee'?25:27
    const ids=ring[k+S];let x0=1e9,x1=-1e9
    // midpoint between the inner and outer side, as Driveline centres its joints
    const m=rig.matrices[rig.id[k+S]],ax=(k==='elbow'?r.elbow:k==='knee'?r.knee:new T.Vector3(1,0,0).applyQuaternion(k==='wrist'?r.hand:r.foot)).clone().transformDirection(m)
    for(const i of ids){const v=V([out[i*3],out[i*3+1],out[i*3+2]]).sub(p[at+s]).dot(ax);x0=Math.min(x0,v);x1=Math.max(x1,v)}
    add('skin centre '+k,Math.abs(x0+x1)/2*1000);add('skin width '+k,((x1-x0)-d.body[k])*1000)}
   const bone=(a,b,k)=>{const L=p[a+s].distanceTo(p[b+s]);const m=rig.matrices[rig.id[k+'0'+S]],m2=rig.matrices[rig.id[k+'3'+S]];const [ja,jb]={upper:['shoulder','elbow'],fore:['elbow','wrist'],thigh:['hip','knee'],shank:['knee','ankle']}[k]
    const A=r.p[ja].clone().applyMatrix4(m),B=r.p[jb].clone().applyMatrix4(m2);add('bone '+k,Math.abs(A.distanceTo(B)-L)*1000);add('joint rig '+ja,A.distanceTo(p[a+s])*1000);add('joint rig '+jb,B.distanceTo(p[b+s])*1000)
    add('axis '+k,B.sub(A).angleTo(p[b+s].clone().sub(p[a+s]))*deg)}
   bone(11,13,'upper');bone(13,15,'fore');bone(23,25,'thigh');bone(25,27,'shank')
   // hinge: the elbow and knee must fold in the plane the three joints make
   for(const [k,a,b,c,seg,rx] of[['elbow',11,13,15,'upper',r.elbow],['knee',23,25,27,'thigh',r.knee]]){const u=p[b+s].clone().sub(p[a+s]).normalize(),w=p[c+s].clone().sub(p[b+s]).normalize(),h=u.clone().cross(w),bend=Math.asin(Math.min(1,h.length()))*deg
    if(bend<30)continue;const seg0=V(info.side[S].j[k]).sub(V(info.side[S].j[k==='elbow'?'shoulder':'hip'])).normalize();const got=rx.clone().addScaledVector(seg0,-rx.dot(seg0)).normalize().transformDirection(rig.matrices[rig.id[seg+'3'+S]]);add('hinge '+k,got.angleTo(h.normalize())*deg)}
   for(const [k,v] of Object.entries(rig.report[S]))add('step '+k,Math.abs(v)*deg/3)
  })
 }
}
console.log('frames',frames,'solve ms/frame',(solveTime/frames).toFixed(3),'total s',((performance.now()-t0)/1000).toFixed(1))
const csv=['項目,平均,最大']
for(const k of Object.keys(stats).sort()){const v=stats[k];let s=0,m=-1e9;for(const x of v){s+=x;m=Math.max(m,x)};console.log(k.padEnd(22),(s/v.length).toFixed(3),m.toFixed(3));csv.push([k,(s/v.length).toFixed(3),m.toFixed(3)])}
fs.writeFileSync(process.env.OUT||'/dev/null',csv.join('\n'))
