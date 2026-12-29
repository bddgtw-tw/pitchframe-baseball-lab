// Retarget directions to a fixed display mannequin. Units are illustrative.
export function retarget(raw,previous){
 const p=raw.map(point=>point.clone())
 const middle=(a,b)=>a.clone().lerp(b,.5)
 const hips=middle(raw[23],raw[24])
 const shoulders=middle(raw[11],raw[12])
 const spine=shoulders.clone().sub(hips).setLength(.49)
 const hipAxis=raw[23].clone().sub(raw[24]).setLength(.112)
 const shoulderAxis=raw[11].clone().sub(raw[12]).setLength(.186)
 const ears=middle(raw[7],raw[8])
 const head=ears.clone().sub(shoulders).setLength(.212).add(spine)
 for(const i of [0,7,8])p[i].sub(ears).add(head)
 for(const s of [0,1]){
  p[23+s].copy(hipAxis).multiplyScalar(s?-1:1)
  p[11+s].copy(shoulderAxis).multiplyScalar(s?-1:1).add(spine)
  for(const [start,end,length] of [[11,13,.29],[13,15,.255],[15,19,.105],[23,25,.395],[25,27,.39],[27,31,.165]]){
   const a=start+s,b=end+s
   const direction=raw[b].clone().sub(raw[a])
   if(previous&&direction.lengthSq()>.0001){
    const last=previous[b].clone().sub(previous[a])
    if(direction.clone().normalize().dot(last.normalize())>.98)direction.normalize().lerp(last,.35)
   }
   p[b].copy(p[a]).add(direction.setLength(length))
  }
 }
 // Pinky, thumb and heel only set hand and foot facing, so carry them along unscaled.
 for(const [i,anchor] of [[17,15],[21,15],[29,27]])for(const s of [0,1])if(raw[i+s])p[i+s].sub(raw[anchor+s]).add(p[anchor+s])
 return p
}

// Constrain the interpolated directions to the same limb lengths as a sampled pose.
export function between(a,b,fraction){
 const blended=a.map((point,i)=>point.clone().lerp(b[i],fraction))
 return retarget(blended)
}

export function fillShortGaps(frames){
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
     gap.points=between(first.points,frame.points,(gap.time-first.time)/span)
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
