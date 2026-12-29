import torch,anny,numpy as np
m=anny.Anny(topology='anny-quads',local_changes='default').to(dtype=torch.float32)
best=None
L={'torso-vshape-incr':.7,'torso-muscle-dorsi-incr':.8,'torso-muscle-pectoral-incr':.45,'measure-shoulder-dist-incr':.5,'buttocks-volume-incr':-1.0,'hip-scale-horiz-incr':-.35,'measure-neck-circ-incr':.35,'torso-scale-depth-incr':.1}
for q in 'lr':L.update({q+'-upperarm-shoulder-muscle-incr':.7,q+'-upperarm-muscle-incr':.6,q+'-lowerarm-muscle-incr':.6,q+'-lowerleg-muscle-incr':.5,q+'-upperleg-muscle-incr':.3})
for h in np.linspace(.3,.8,26):
  ph=dict(gender=0.0,age=0.67,muscle=1.0,weight=0.5,height=float(h),proportions=0.8)
  o=m(phenotype_kwargs=ph,local_changes_kwargs=L); v=o['rest_vertices'][0].numpy(); H=np.ptp(v[:,2])
  if best is None or abs(H-1.86)<best[0]: best=(abs(H-1.86),h,H,o)
_,h,H,o=best; print(h,H)
v=o['rest_vertices'][0].numpy()
c=m.get_rest_model(m.get_phenotype_blendshape_coefficients(**ph|{'height':float(h)})) if 0 else None
heads=o['rest_bone_heads'][0].numpy()
ax=lambda p:np.stack([p[:,0],p[:,2],-p[:,1]],1)
v=ax(v);heads=ax(heads);lo=v[:,1].min();v[:,1]-=lo;heads[:,1]-=lo
W=np.zeros((len(v),m.bone_count),np.float32)
np.add.at(W,(np.arange(len(v))[:,None],m.vertex_bone_indices.numpy()),m.vertex_bone_weights.numpy())
np.savez('body.npz',v=v,f=m.faces.numpy(),heads=heads,W=W,labels=np.array(m.bone_labels))
for n,p in zip(m.bone_labels,heads):
  if n.endswith('.L') or '.' not in n: print(n,p.round(3))
from trimesh.graph import connected_component_labels as cl
f=m.faces.numpy();e=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,3]]]);l=cl(e,node_count=len(v));u,n=np.unique(l,return_counts=True)
for a,b in sorted(zip(n,u))[::-1][:12]: print(a,v[l==b].mean(0).round(3),np.ptp(v[l==b],0).round(3))
np.save('comp.npy',l)
