// find finger bends that lay each finger on the ball
import fs from 'fs'
const T=await import(new URL('../../',import.meta.url).pathname+'pitchgrow/three.js')
const info=JSON.parse(fs.readFileSync(new URL('../../',import.meta.url).pathname+'pitchgrow/athlete/athlete.json'))
const V=a=>new T.Vector3(...a),side=info.side.R,m=side.R.hand,H=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(...[0,1,2].map(i=>V([m[0][i],m[1][i],m[2][i]])))).invert()
const palm=1.07,w=V(side.j.wrist),f=Object.values(side.fingers).map(j=>j.map(p=>V(p).sub(w).applyQuaternion(H).multiplyScalar(palm)))
f.forEach((j,i)=>console.log(i+1,j.map(p=>p.toArray().map(x=>+x.toFixed(3)).join(',')).join(' | ')))
const R=.0366,X=V([1,0,0]),Z=V([0,0,1]),Y=V([0,1,0]),about=(a,t)=>new T.Quaternion().setFromAxisAngle(a,t)
function pose(j,q0,bends,axis){let q=q0.clone(),p=j[0].clone(),o=[p.clone()];for(let k=0;k<3;k++){q=q.clone().multiply(about(axis,bends[k]));const v=j[k+1].clone().sub(j[k]).applyQuaternion(q);for(const t of[.33,.66,1])o.push(p.clone().addScaledVector(v,t));p.add(v)}return o}
const cost=(pts,c,rf,from)=>{let s=0;pts.forEach((p,i)=>{if(i<from)return;const g=p.distanceTo(c)-R-rf;s+=g<0?g*g*30:g*g});return s}
let best
for(const y of[.12,.128,.136,.144])for(const z of[.045,.05,.055,.06])for(const x of[0,.006,.012,.018]){
 const c=V([x,y,z]);let total=0;const got=[]
 // palm clearance: ball must not sink in the palm (palm surface about z=.016)
 if(z-R<.012)continue
 ;[1,2,3,4].forEach(i=>{let b=[1e9];for(let a=-.1;a<1.5;a+=.1)for(let e=0;e<1.5;e+=.1)for(const s of[-.12,0,.12]){const q0=about(Z,s),k=cost(pose(f[i],q0,[a,e,e*.7],X),c,.0085,i<3?3:2)+(e*e+a*a)*2e-6;if(k<b[0])b=[k,a,e,s]}got.push(b);total+=b[0]*(i<3?2:1)})
 let b=[1e9];for(let u=-.75;u<.76;u+=.15)for(let v=-.75;v<.76;v+=.15)for(let e=-.3;e<.7;e+=.15){const q0=about(Y,u).multiply(about(Z,v)),k=cost(pose(f[0],q0,[0,e,e],X),c,.0105,5)+(u*u+v*v+e*e)*2e-5;if(k<b[0])b=[k,u,v,e]}
 got.push(b);total+=b[0]*2
 if(!best||total<best[0])best=[total,c.toArray(),got]
}
console.log(best[0],best[1]);best[2].forEach(g=>console.log(g.map(x=>+x.toFixed(6))))
