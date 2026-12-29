// 姿勢後處理：選人、左右互換修正、離群點剔除、適應性平滑、短缺格補值、固定骨長。
// 純運算，沒有 DOM 或 Three.js 相依，可直接在 Node 測試。
// 輸出座標沿用重播畫面：x 向右、y 向上、z 朝向鏡頭，單位公尺，原點在髖部中點。
export const HIDDEN=0,MEASURED=1,ESTIMATED=2
export const EDGES=[[11,12],[11,13],[13,15],[15,19],[12,14],[14,16],[16,20],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28],[27,31],[28,32],[27,29],[28,30],[29,31],[30,32]]
export const N=33
export const settings={
 enter:.55,       // 關節出現門檻
 stay:.35,        // 前後格都清楚時，關節維持顯示的門檻
 slowGap:.2,      // 慢動作最長補值秒數
 fastGap:.075,    // 快速動作最長補值秒數
 fastSpeed:2.5,   // 公尺／秒，超過即視為快速動作
 swapRun:.25,     // 左右互換預期最長秒數，也是即時修正回看範圍
 swapCost:.02,    // 每一格左右對調的代價（公尺）
 lost:.4,         // 換人確認秒數
 windows:[.036,.07,.12], // 平滑視窗半徑（秒），由窄到寬
 accel:200,       // 公尺／秒平方，關節可能的最大加速度；超出的抖動視為辨識雜訊
 rank:.8,         // 取附近抖動的第幾百分位當作雜訊
 speed:1,         // 速度上限倍率，1 為成人投手等級
 k:2.5            // 視窗擴大的容許誤差（標準差倍數）
}
const PAIRS=[[23,24],[25,26],[27,28],[29,30],[31,32],[11,12],[13,14],[15,16],[17,18],[19,20],[21,22]]
const LEGS=PAIRS.slice(0,5),ARMS=PAIRS.slice(5)
// 骨長限制的父子順序；軀幹另外處理
const LIMBS=[[11,13],[13,15],[15,17],[15,19],[15,21],[12,14],[14,16],[16,18],[16,20],[16,22],[23,25],[25,27],[27,29],[27,31],[24,26],[26,28],[28,30],[28,32]]
// 各關節相對髖部的速度上限（公尺／秒）：軀幹、手肘、手腕、手掌、膝、踝足
const LIMIT=Array.from({length:N},(_,i)=>i<11?8:i<13?7:i<15?13:i<17?20:i<23?25:i<25?4:i<27?10:14)
const median=a=>{
 if(!a.length)return 0
 const s=Float64Array.from(a).sort(),m=s.length>>1
 return s.length%2?s[m]:(s[m-1]+s[m])/2
}
const dist3=(p,a,b)=>Math.hypot(p[a*3]-p[b*3],p[a*3+1]-p[b*3+1],p[a*3+2]-p[b*3+2])

// MediaPipe：x 右、y 下、z 遠離鏡頭。繞 x 軸轉 180 度成為 Three.js 座標，左右不會鏡射。
export function person(world,image,aspect=1){
 const p={world:new Float32Array(N*3),image:new Float32Array(N*2),vis:new Float32Array(N)}
 for(let i=0;i<N;i++){
  const w=world[i],m=image[i]
  p.world.set([w.x,-w.y,-w.z],i*3)
  p.image.set([m.x*aspect,m.y],i*2)
  p.vis[i]=w.visibility??m.visibility??0
 }
 const hip=[0,1,2].map(a=>(p.world[69+a]+p.world[72+a])/2)
 for(let i=0;i<N*3;i++)p.world[i]-=hip[i%3]
 let x=0,y=0,left=1e9,right=-1e9,top=1e9,bottom=-1e9
 for(const i of [11,12,23,24]){x+=p.image[i*2]/4;y+=p.image[i*2+1]/4}
 for(let i=0;i<N;i++){
  left=Math.min(left,p.image[i*2]);right=Math.max(right,p.image[i*2])
  top=Math.min(top,p.image[i*2+1]);bottom=Math.max(bottom,p.image[i*2+1])
 }
 p.x=x;p.y=y
 p.size=Math.max(.01,Math.hypot(right-left,bottom-top))
 p.edges=EDGES.filter(([a,b])=>p.vis[a]>=settings.enter&&p.vis[b]>=settings.enter).length
 return p
}
function distance(a,b){
 const scale=Math.max(a.size,b.size)
 return Math.hypot(a.x-b.x,a.y-b.y)/scale+Math.abs(Math.log(a.size/b.size))*.35
}
const same=(a,b,dt)=>distance(a,b)<.15+1.2*dt

export class PoseTrack{
 constructor(){
  this.frames=[]
  this.segment=0
  this.last=null
  this.pending=[]
  this.noise=null
  this.lengths=new Map()
 }
 // 每格依時間順序加入；people 為 person() 的結果陣列
 add(time,people){
  const usable=people.filter(p=>p.edges>=5)
  const frame={time,raw:null,segment:-1,swap:0,points:null,state:null,estimated:false,people:usable.length}
  this.frames.push(frame)
  const pick=this.choose(time,usable)
  if(pick)this.accept(frame,pick,this.segment)
  else if(usable.length)this.wait(frame,usable)
  return frame
 }
 accept(frame,p,segment){
  frame.raw=p
  frame.segment=segment
  this.last={p,time:frame.time}
  this.pending=[]
 }
 choose(time,people){
  if(!people.length)return null
  if(!this.last)return people.reduce((a,b)=>b.size*b.edges>a.size*a.edges?b:a)
  const best=people.reduce((a,b)=>distance(b,this.last.p)<distance(a,this.last.p)?b:a)
  // 另一個人已連續出現時，容許範圍停止擴大，避免時間一久就誤接成同一人
  const until=this.pending.length>1?this.pending[0].frame.time:time
  return same(best,this.last.p,Math.min(.3,until-this.last.time))?best:null
 }
 // 出現的人接不上原本的球員：先擱置，持續夠久才當成新的一段，避免閃跳到旁人
 wait(frame,people){
  const before=this.pending.at(-1)
  const best=people.reduce((a,b)=>before?(distance(b,before.p)<distance(a,before.p)?b:a):(b.size>a.size?b:a))
  if(before&&!same(best,before.p,Math.min(.3,frame.time-before.frame.time)))this.pending=[]
  this.pending.push({frame,p:best})
  if(frame.time-this.pending[0].frame.time<settings.lost)return
  const list=this.pending
  this.segment++
  for(const item of list)this.accept(item.frame,item.p,this.segment)
 }
 // 即時更新尾端；每一格會在後續畫面進來後再精修一次
 refineTail(){
  const n=this.frames.length
  if(!this.noise||n%24===0)this.calibrate()
  let from=n-1
  const end=this.frames[n-1].time
  while(from>0&&end-this.frames[from].time<settings.lost+settings.slowGap)from--
  this.refine(from,n)
  return from
 }
 finish(){
  this.calibrate()
  this.refine(0,this.frames.length)
 }
 calibrate(){
  const good=this.frames.filter(f=>f.raw)
  const diffs=Array.from({length:N*3},()=>[])
  for(let i=1;i<good.length-1;i++){
   const a=good[i-1],b=good[i],c=good[i+1]
   if(a.segment!==c.segment||c.time-a.time>.15)continue
   const u=(b.time-a.time)/(c.time-a.time),norm=Math.sqrt(1+u*u+(1-u)*(1-u))
   for(let j=0;j<N*3;j++)diffs[j].push(Math.abs(b.raw.world[j]-a.raw.world[j]*(1-u)-c.raw.world[j]*u)/norm)
  }
  this.noise=diffs.map(d=>Math.min(.05,Math.max(.0015,median(d)*1.4826)))
  this.lengths.clear()
  for(const id of new Set(good.map(f=>f.segment))){
   const list=good.filter(f=>f.segment===id)
   const bone=(a,b)=>{
    const seen=list.filter(f=>f.raw.vis[a]>=settings.enter&&f.raw.vis[b]>=settings.enter)
    return median((seen.length>4?seen:list).map(f=>dist3(f.raw.world,a,b)))
   }
   const mid=f=>{const w=f.raw.world;return Math.hypot((w[33]+w[36])/2,(w[34]+w[37])/2,(w[35]+w[38])/2)}
   this.lengths.set(id,{hip:bone(23,24),shoulder:bone(11,12),trunk:median(list.map(mid)),limbs:LIMBS.map(([a,b])=>bone(a,b))})
  }
 }
 // 左右互換：比較「照原標記」與「左右對調」兩種走法，取全段移動量最小的一條。
 // 對調的每一格都要付出代價，所以持續存在的標記與真正的轉身不會被改動。
 fixSwaps(from,to){
  const f=this.frames
  let start=Math.max(0,from)
  while(start>0&&f[to-1].time-f[start].time<settings.swapRun*3)start--
  for(const [bit,pairs] of [[1,LEGS],[2,ARMS]]){
   const list=[]
   for(let i=start;i<to;i++)if(f[i].raw)list.push(i)
   let cost=[0,settings.swapCost]
   const back=[]
   for(let n=1;n<list.length;n++){
    const a=f[list[n-1]],b=f[list[n]]
    // 間隔過久或換人就重新開始
    if(a.segment!==b.segment||b.time-a.time>.12){
     const s=cost[1]<cost[0]?1:0
     back.push([s,s])
     cost=[cost[s],cost[s]+settings.swapCost]
     continue
    }
    const [keep,cross]=travel(a.raw,b.raw,pairs)
    const stay=[cost[0]+keep,cost[1]+cross],flip=[cost[0]+cross,cost[1]+keep]
    back.push([stay[0]<=stay[1]?0:1,flip[1]<=flip[0]?1:0])
    cost=[Math.min(...stay),Math.min(...flip)+settings.swapCost]
   }
   let state=cost[1]<cost[0]?1:0
   for(let n=list.length-1;n>=0;n--){
    f[list[n]].swap=f[list[n]].swap&~bit|(state?bit:0)
    if(n)state=back[n-1][state]
   }
  }
 }
 refine(from,to){
  const f=this.frames
  this.fixSwaps(from,to)
  let a=from
  // 尾端更新時沿用較早的左右標記與狀態，運算向前多取一段作為上下文
  while(a>0&&f[from].time-f[a].time<.3)a--
  const n=to-a,time=new Float64Array(n),pos=new Float32Array(n*N*3),state=new Uint8Array(n*N),vis=new Float32Array(n*N)
  for(let i=0;i<n;i++){
   const frame=f[a+i]
   time[i]=frame.time
   if(!frame.raw)continue
   for(let j=0;j<N;j++){
    const s=source(frame,j)
    pos.set(frame.raw.world.subarray(s*3,s*3+3),(i*N+j)*3)
    vis[i*N+j]=frame.raw.vis[s]
    state[i*N+j]=frame.raw.vis[s]>=settings.enter?MEASURED:frame.raw.vis[s]>=settings.stay?3:HIDDEN
   }
  }
  // 整格缺失時先放入前後格的線性內插座標，讓隱藏關節也有合理位置；是否顯示仍由 state 決定
  for(let i=0,l=-1;i<n;i++)if(f[a+i].raw){
   if(l>=0&&f[a+l].segment===f[a+i].segment)for(let q=l+1;q<i;q++){
    const u=(time[q]-time[l])/(time[i]-time[l])
    for(let x=0;x<N*3;x++)pos[q*N*3+x]=pos[l*N*3+x]*(1-u)+pos[i*N*3+x]*u
   }
   l=i
  }
  const segment=i=>f[a+i].segment
  for(let j=0;j<N;j++){
   // 門檻遲滯：中等可信度只在前後都清楚時保留
   for(let i=0;i<n;i++)if(state[i*N+j]===3){
    let l=i,r=i
    while(l>=0&&state[l*N+j]===3)l--
    while(r<n&&state[r*N+j]===3)r++
    const ok=l>=0&&state[l*N+j]===MEASURED&&(r===n||state[r*N+j]===MEASURED)
    for(let q=l+1;q<r;q++)state[q*N+j]=ok?MEASURED:HIDDEN
    i=r-1
   }
   this.outliers(time,pos,state,segment,n,j)
   this.plausible(time,pos,state,segment,n,j,vis)
   fill(time,pos,state,segment,n,j)
  }
  const out=new Float32Array(pos)
  for(let j=0;j<N;j++)for(let i=from-a;i<n;i++)this.smooth(time,pos,state,segment,n,i,j,out,vis)
  for(let i=from-a;i<n;i++){
   const frame=f[a+i]
   const near=frame.raw?frame.segment:between(f,a+i)
   frame.part=near // 補值格也記錄屬於哪一段
   const flags=state.slice(i*N,i*N+N)
   const edges=EDGES.filter(([p,q])=>flags[p]&&flags[q])
   if(near<0||edges.length<5){frame.points=frame.state=null;frame.estimated=false;continue}
   const points=out.slice(i*N*3,(i+1)*N*3)
   constrain(points,this.lengths.get(near))
   frame.points=points
   frame.state=flags
   frame.estimated=!frame.raw
  }
 }
 // 速度檢查：找出可信度總和最高、且相鄰兩點速度不超過人體極限的一串，其餘視為誤判。
 // 被剔除的點改用前後內插，只有短缺口會標成推估，長缺口維持低可信度。
 plausible(time,pos,state,segment,n,j,vis){
  const at=i=>(i*N+j)*3,limit=settings.speed*LIMIT[j]
  const score=new Float64Array(n),from=new Int32Array(n).fill(-1),list=[]
  let end=-1
  for(let i=0;i<n;i++){
   if(!vis[i*N+j])continue // 沒有辨識結果
   const own=Math.max(.05,vis[i*N+j])
   score[i]=own
   for(let q=list.length-1;q>=0;q--){
    const k=list[q],dt=time[i]-time[k]
    const linked=segment(k)===segment(i)
    if(dt>.4||!linked){if(score[k]+own>score[i]){score[i]=score[k]+own;from[i]=k}if(dt>.8||!linked)break;continue}
    const d=Math.hypot(pos[at(i)]-pos[at(k)],pos[at(i)+1]-pos[at(k)+1],pos[at(i)+2]-pos[at(k)+2])
    if(d<=.04+limit*dt&&score[k]+own>score[i]){score[i]=score[k]+own;from[i]=k}
   }
   list.push(i)
   if(end<0||score[i]>=score[end])end=i
  }
  const keep=new Uint8Array(n)
  for(let i=end;i>=0;i=from[i])keep[i]=1
  let l=-1
  for(let i=0;i<n;i++){
   if(state[i*N+j]===MEASURED&&!keep[i])state[i*N+j]=HIDDEN
   if(!keep[i])continue
   if(l>=0&&segment(l)===segment(i)&&time[i]-time[l]<=.25)for(let q=l+1;q<i;q++){
    const u=(time[q]-time[l])/(time[i]-time[l])
    for(let x=0;x<3;x++)pos[at(q)+x]=pos[at(l)+x]*(1-u)+pos[at(i)+x]*u
   }
   l=i
  }
 }
 // 單格跳點：前後格彼此接近、只有這格遠離時剔除。前後格距離大代表真的在快速移動，保留。
 outliers(time,pos,state,segment,n,j){
  const s=Math.hypot(this.noise[j*3],this.noise[j*3+1],this.noise[j*3+2])
  for(let i=1;i<n-1;i++){
   const a=(i-1)*N+j,b=i*N+j,c=(i+1)*N+j
   if(state[a]!==MEASURED||state[b]!==MEASURED||state[c]!==MEASURED||segment(i-1)!==segment(i+1)||time[i+1]-time[i-1]>.15)continue
   let off=0,span=0
   const u=(time[i]-time[i-1])/(time[i+1]-time[i-1])
   for(let x=0;x<3;x++){
    off+=(pos[b*3+x]-pos[a*3+x]*(1-u)-pos[c*3+x]*u)**2
    span+=(pos[c*3+x]-pos[a*3+x])**2
   }
   off=Math.sqrt(off);span=Math.sqrt(span)
   if(off>Math.max(.12,7*s)&&off>2.5*span)state[b]=HIDDEN
  }
 }
 // 前後 0.12 秒內的抖動若超過人體可能的加速度，代表這段辨識本身不穩，提高雜訊估計
 unrest(time,pos,state,segment,n,i,j){
  const list=[]
  for(let q=Math.max(1,i-12);q<Math.min(n-1,i+13);q++){
   if(Math.abs(time[q]-time[i])>.12||!state[(q-1)*N+j]||!state[q*N+j]||!state[(q+1)*N+j]||segment(q-1)!==segment(q+1))continue
   const a=time[q]-time[q-1],b=time[q+1]-time[q],u=a/(a+b)
   if(a+b>.15)continue
   let d=0
   for(let x=0;x<3;x++)d+=(pos[(q*N+j)*3+x]-pos[((q-1)*N+j)*3+x]*(1-u)-pos[((q+1)*N+j)*3+x]*u)**2
   list.push(Math.max(0,Math.sqrt(d)-settings.accel*a*b/2)/Math.sqrt(3*(1+u*u+(1-u)*(1-u))))
  }
  if(list.length<3)return 0
  list.sort((a,b)=>a-b)
  return list[Math.floor(list.length*settings.rank)]
 }
 // 局部二次迴歸，前後對稱所以沒有延遲。視窗由窄放寬，估計值超出雜訊範圍就停，峰值因此保留。
 smooth(time,pos,state,segment,n,i,j,out,vis){
  const id=segmentNear(segment,i,n)
  const local=this.unrest(time,pos,state,segment,n,i,j)
  for(let axis=0;axis<3;axis++){
   const sigma=Math.max(this.noise[j*3+axis],local)
   let low=-Infinity,high=Infinity,best=pos[(i*N+j)*3+axis]
   if(state[i*N+j]===MEASURED){low=best-settings.k*sigma;high=best+settings.k*sigma}
   for(const h of settings.windows){
    let s0=0,s1=0,s2=0,s3=0,s4=0,y0=0,y1=0,y2=0,count=0
    const ws=[]
    for(let dir=-1;dir<=1;dir+=2)for(let q=dir<0?i:i+1;q>=0&&q<n;q+=dir){
     const t=(time[q]-time[i])/h
     if(Math.abs(t)>=1)break
     const other=segment(q)
     if(other>=0&&id>=0&&other!==id)break
     if(!state[q*N+j]&&!vis[q*N+j])break
     const w=(1-t*t)*(state[q*N+j]===MEASURED?1:.25),y=pos[(q*N+j)*3+axis]
     s0+=w;s1+=w*t;s2+=w*t*t;s3+=w*t*t*t;s4+=w*t*t*t*t
     y0+=w*y;y1+=w*t*y;y2+=w*t*t*y
     ws.push(w,t);count++
    }
    if(count<4)continue
    const det=s0*(s2*s4-s3*s3)-s1*(s1*s4-s2*s3)+s2*(s1*s3-s2*s2)
    if(Math.abs(det)<1e-9)continue
    const c0=(s2*s4-s3*s3)/det,c1=(s2*s3-s1*s4)/det,c2=(s1*s3-s2*s2)/det
    const value=c0*y0+c1*y1+c2*y2
    let gain=0
    for(let q=0;q<ws.length;q+=2)gain+=(ws[q]*(c0+c1*ws[q+1]+c2*ws[q+1]**2))**2
    const range=settings.k*sigma*Math.sqrt(gain)
    if(value-range>high||value+range<low)break
    low=Math.max(low,value-range);high=Math.min(high,value+range)
    best=value
   }
   out[(i*N+j)*3+axis]=best
  }
 }
 summary(){
  const total=this.frames.length
  let measured=0,estimated=0,multi=0
  for(const f of this.frames){
   if(f.points)f.estimated?estimated++:measured++
   if(f.people>1)multi++
  }
  return {total,measured,estimated,multi,segments:new Set(this.frames.filter(f=>f.points&&f.segment>=0).map(f=>f.segment)).size}
 }
}
const mirror=new Int8Array(N).map((_,i)=>i)
for(const [a,b] of PAIRS){mirror[a]=b;mirror[b]=a}
function source(frame,j){
 if(j<11)return j
 return frame.swap&(j>=23?1:2)?mirror[j]:j
}
// 兩格之間各關節平均移動距離（公尺）：照原標記、左右對調。深度較不可靠，權重減半。
function travel(a,b,pairs){
 let same=0,cross=0,total=0
 const d=(p,q)=>Math.min(.6,Math.hypot(a.world[p*3]-b.world[q*3],a.world[p*3+1]-b.world[q*3+1],(a.world[p*3+2]-b.world[q*3+2])/2))
 for(const [l,r] of pairs){
  const w=Math.max(.05,Math.min(a.vis[l],a.vis[r],b.vis[l],b.vis[r]))
  same+=w*(d(l,l)+d(r,r))
  cross+=w*(d(l,r)+d(r,l))
  total+=2*w
 }
 return [same/total,cross/total]
}
function segmentNear(segment,i,n){
 if(segment(i)>=0)return segment(i)
 for(let q=i-1;q>=0;q--)if(segment(q)>=0)return segment(q)
 return -1
}
function between(f,i){
 let l=i,r=i
 while(l>=0&&!f[l].raw)l--
 while(r<f.length&&!f[r].raw)r++
 return l>=0&&r<f.length&&f[l].segment===f[r].segment?f[l].segment:-1
}
// 只補同一人、前後都有實測的短缺口；動作越快，可補時間越短
function fill(time,pos,state,segment,n,j){
 const at=(i,x)=>pos[(i*N+j)*3+x]
 let l=-1
 for(let i=0;i<n;i++){
  if(state[i*N+j]!==MEASURED)continue
  if(l>=0&&i-l>1&&segment(l)===segment(i)){
   const gap=time[i]-time[l]
   const before=l>0&&state[(l-1)*N+j]===MEASURED&&segment(l-1)===segment(l)
   const after=i<n-1&&state[(i+1)*N+j]===MEASURED&&segment(i+1)===segment(i)
   const v0=[0,1,2].map(x=>before?(at(l,x)-at(l-1,x))/(time[l]-time[l-1]):(at(i,x)-at(l,x))/gap)
   const v1=[0,1,2].map(x=>after?(at(i+1,x)-at(i,x))/(time[i+1]-time[i]):(at(i,x)-at(l,x))/gap)
   const travel=Math.hypot(at(i,0)-at(l,0),at(i,1)-at(l,1),at(i,2)-at(l,2))/gap
   const speed=Math.max(travel,Math.hypot(...v0),Math.hypot(...v1))
   if(gap<=(speed>settings.fastSpeed?settings.fastGap:settings.slowGap)+1e-6){
    for(let q=l+1;q<i;q++){
     const u=(time[q]-time[l])/gap,u2=u*u,u3=u2*u
     for(let x=0;x<3;x++){
      const line=at(l,x)*(1-u)+at(i,x)*u
      const curve=(2*u3-3*u2+1)*at(l,x)+(u3-2*u2+u)*gap*v0[x]+(3*u2-2*u3)*at(i,x)+(u3-u2)*gap*v1[x]
      pos[(q*N+j)*3+x]=(line+curve)/2
     }
     state[q*N+j]=ESTIMATED
    }
   }
  }
  l=i
 }
}
// 固定骨長但不改變任何骨段方向，關節角度與角速度因此不變
export function constrain(p,lengths){
 if(!lengths)return p
 const src=Float32Array.from(p)
 const get=(i,x)=>src[i*3+x]
 const place=(i,base,dir,length)=>{
  const d=Math.hypot(...dir)
  if(d<1e-5)return
  for(let x=0;x<3;x++)p[i*3+x]=base[x]+dir[x]*length/d
 }
 const axis=[0,1,2]
 const hip=axis.map(x=>(get(23,x)+get(24,x))/2),top=axis.map(x=>(get(11,x)+get(12,x))/2)
 const spine=axis.map(x=>top[x]-hip[x]),long=Math.hypot(...spine)
 if(long<1e-5)return p
 const neck=axis.map(x=>spine[x]*lengths.trunk/long)
 for(const [i,center,from,half] of [[23,[0,0,0],hip,lengths.hip/2],[24,[0,0,0],hip,lengths.hip/2],[11,neck,top,lengths.shoulder/2],[12,neck,top,lengths.shoulder/2]])
  place(i,center,axis.map(x=>get(i,x)-from[x]),half)
 for(let i=0;i<11;i++)for(let x=0;x<3;x++)p[i*3+x]=get(i,x)-top[x]+neck[x]
 LIMBS.forEach(([a,b],i)=>{
  place(b,axis.map(x=>p[a*3+x]),axis.map(x=>get(b,x)-get(a,x)),lengths.limbs[i])
 })
 return p
}
// 重播時兩個取樣格之間的過場。只在同一段、間隔夠短時內插，否則回傳較早的那格。
export function tween(a,b,time,lengths){
 if(!a?.points||!b?.points||a.part!==b.part||b.time-a.time>.15)return a
 const u=Math.min(1,Math.max(0,(time-a.time)/(b.time-a.time)))
 if(!u)return a
 const points=new Float32Array(N*3),state=new Uint8Array(N)
 for(let i=0;i<N;i++){
  state[i]=a.state[i]&&b.state[i]?Math.max(a.state[i],b.state[i]):HIDDEN
  for(let x=0;x<3;x++)points[i*3+x]=a.points[i*3+x]*(1-u)+b.points[i*3+x]*u
 }
 constrain(points,lengths)
 return {time,points,state,part:a.part,estimated:a.estimated||b.estimated}
}
