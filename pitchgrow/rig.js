// Retarget directions to a fixed display mannequin. Units are illustrative.
export const proportions=Object.freeze({
 torso:.49, shoulderWidth:.372, hipWidth:.224, headOffset:.212,
 upperArm:.29, forearm:.255, hand:.105, thigh:.395, shin:.39, foot:.165
})
const segments=[
 [11,13,'upperArm'],[13,15,'forearm'],[15,19,'hand'],
 [23,25,'thigh'],[25,27,'shin'],[27,31,'foot']
]
export function retarget(raw,previous,profile=proportions){
 const p=raw.map(point=>point.clone())
 const middle=(a,b)=>a.clone().lerp(b,.5)
 const hips=middle(raw[23],raw[24])
 const shoulders=middle(raw[11],raw[12])
 const spine=shoulders.clone().sub(hips).setLength(profile.torso)
 const hipAxis=raw[23].clone().sub(raw[24]).setLength(profile.hipWidth/2)
 const shoulderAxis=raw[11].clone().sub(raw[12]).setLength(profile.shoulderWidth/2)
 const ears=middle(raw[7],raw[8])
 const head=ears.clone().sub(shoulders).setLength(profile.headOffset).add(spine)
 for(const i of [0,7,8])p[i].sub(ears).add(head)
 for(const s of [0,1]){
  p[23+s].copy(hipAxis).multiplyScalar(s?-1:1)
  p[11+s].copy(shoulderAxis).multiplyScalar(s?-1:1).add(spine)
  for(const [start,end,segment] of segments){
   const a=start+s,b=end+s
   const direction=raw[b].clone().sub(raw[a])
   if(previous&&direction.lengthSq()>.0001){
    const last=previous[b].clone().sub(previous[a])
    if(direction.clone().normalize().dot(last.normalize())>.98)direction.normalize().lerp(last,.35)
   }
   p[b].copy(p[a]).add(direction.setLength(profile[segment]))
  }
 }
 // Pinky, thumb and heel only set hand and foot facing, so carry them along unscaled.
 for(const [i,anchor] of [[17,15],[21,15],[29,27]])for(const s of [0,1])if(raw[i+s])p[i+s].sub(raw[anchor+s]).add(p[anchor+s])
 return p
}

// Constrain the interpolated directions to the same limb lengths as a sampled pose.
export function between(a,b,fraction,profile=proportions){
 const blended=a.map((point,i)=>point.clone().lerp(b[i],fraction))
 return retarget(blended,null,profile)
}

export function fillShortGaps(frames,profile=proportions){
 let count=0
 let start=null
 for(const [index,frame] of frames.entries()){
  if(frame.multiple){start=null;continue}
  if(!frame.points)continue
  if(start!==null){
   const first=frames[start]
   const span=frame.time-first.time
   if(span<=.13&&span>0){
    for(let i=start+1;i<index;i++){
     const gap=frames[i]
     gap.points=between(first.points,frame.points,(gap.time-first.time)/span,profile)
     gap.filled=true
     gap.uncertain=first.uncertain||frame.uncertain
     count++
    }
   }
  }
  start=index
 }
 return count
}

// Measure ratios in the same frame so camera scale and player height cancel out.
export function fitBody(frames){
 const labels={shoulderWidth:'肩寬',hipWidth:'髖寬',upperArm:'上臂',forearm:'前臂',thigh:'大腿',shin:'小腿'}
 const samples=Object.fromEntries(Object.keys(labels).map(key=>[key,[]]))
 const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)]
 for(const {raw,visibility} of frames){
  if(!raw)continue
  const clear=i=>visibility[i]>=.75
  if(![11,12,23,24].every(clear))continue
  const top=raw[11].clone().lerp(raw[12],.5)
  const hips=raw[23].clone().lerp(raw[24],.5)
  const length=top.distanceTo(hips)
  if(length<.2||length>.9)continue
  const measure=(i,j)=>raw[i].distanceTo(raw[j])*proportions.torso/length
  samples.shoulderWidth.push(measure(11,12))
  samples.hipWidth.push(measure(23,24))
  for(const [i,j,key] of segments){
   if(!samples[key])continue
   const sides=[0,1].filter(s=>clear(i+s)&&clear(j+s)).map(s=>measure(i+s,j+s))
   if(sides.length)samples[key].push(sides.reduce((a,b)=>a+b,0)/sides.length)
  }
 }
 const profile={...proportions}
 const estimated=[],fallback=[]
 for(const [key,values] of Object.entries(samples)){
  const base=proportions[key]
  const plausible=values.filter(v=>v>=base*.65&&v<=base*1.35)
  const center=median(plausible)
  const stable=plausible.filter(v=>Math.abs(v-center)<=.15*center)
  if(stable.length>=6&&stable.length>=values.length*.6){
   profile[key]=median(stable)
   estimated.push(labels[key])
  }else fallback.push(labels[key])
 }
 const summary=[estimated.length?'依影片估算：'+estimated.join('、'):'',fallback.length?'採預設比例：'+fallback.join('、'):''].filter(Boolean).join('。')
 return {profile,summary}
}
