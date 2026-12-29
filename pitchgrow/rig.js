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
 return p
}
