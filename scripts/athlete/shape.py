# run in blender: closed faceless body from the Anny surface
import bpy,bmesh,sys,numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
src,out,tris=sys.argv[-3:]
d=np.load(src);l=list(d['labels']);v=d['v'];f=d['f'];W=d['W'];H=dict(zip(l,d['heads']))
comp=np.load('comp.npy');body=comp==np.bincount(comp).argmax()
face=[list(dict.fromkeys(q)) for q in f.tolist() if body[q].all()]
wt=lambda *n:sum(W[:,i] for i,x in enumerate(l) if x.split('.')[0].startswith(n))
headw=wt('head','eye')
def obj(name,v,f):
  me=bpy.data.meshes.new(name);me.from_pydata([tuple(map(float,p)) for p in v],[],f);me.update();o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o);return o
def hull(pts,name):
  bm=bmesh.new();[bm.verts.new(tuple(map(float,p))) for p in pts]
  r=bmesh.ops.convex_hull(bm,input=bm.verts);bmesh.ops.delete(bm,geom=[g for g in set(r['geom_interior']+r['geom_unused']) if isinstance(g,bmesh.types.BMVert)],context='VERTS')
  bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
  me=bpy.data.meshes.new(name);bm.to_mesh(me);o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o);return o
bpy.ops.wm.read_factory_settings(use_empty=True)
# --- head: outermost radius per direction, low-order spherical harmonics (keeps skull and jaw, drops the face)
c=np.array([0,H['eye.L'][1]+.015,H['eye.L'][2]-.075])
tree=BVHTree.FromPolygons([tuple(map(float,p)) for p in v],face)
n=6000;i=np.arange(n)+.5;ph=np.arccos(1-2*i/n);th=np.pi*(1+5**.5)*i
D=np.stack([np.cos(th)*np.sin(ph),np.cos(ph),np.sin(th)*np.sin(ph)],1)
R=np.full(n,np.nan)
for k,q in enumerate(D):
  p=Vector(c+q*.4);hit=tree.ray_cast(p,Vector(-q),.4)
  if hit[0] is not None:R[k]=.4-hit[3]
P=c+D*R[:,None]
ear=(np.abs(P[:,0])>.066)&(np.abs(P[:,1]-c[1]+.02)<.06)&(P[:,2]<c[2]+.03)&(P[:,2]>c[2]-.06)
chin=H['head'][1]-.045
neck=(D[:,1]<-.35)&(D[:,2]<.25*(-D[:,1]))|(P[:,1]<chin-.03)
ok=~ear&~neck&np.isfinite(R)
def basis(D,L=6):  # monomials up to degree L span the harmonics
  x,y,z=D.T;return np.stack([np.abs(x)**a*y**b*z**g for a in range(0,L+1,2) for b in range(L+1-a) for g in range(L+1-a-b) if a+b+g in(L,L-1)],1)
B=basis(D);w=ok.astype(float)
# where there is neck, aim for a closed rounded base
rt=np.where(ok,np.nan_to_num(R),.088);w=np.where(ok,1.,.12)
face_dir=(D[:,2]>.35)&(D[:,1]<.35);w[ok&face_dir]*=.6
# prior: the best ellipsoid, so the harmonics only add skull and jaw
A=D**2;el=np.linalg.lstsq(np.c_[A,D]*w[:,None],w/rt**2,rcond=None)[0]
prior=lambda D:np.clip(np.c_[D**2,D]@el,20,400)**-.5
co=np.linalg.solve((B*w[:,None]).T@B+6*np.eye(B.shape[1]),(B*w[:,None]).T@(rt-prior(D)))
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=6,radius=1);hd=bpy.context.object
q=np.array([p.co for p in hd.data.vertices]);q/=np.linalg.norm(q,axis=1)[:,None];r=basis(q)@co+prior(q)
hv=c+q*r[:,None]
for p,x in zip(hd.data.vertices,hv):p.co=x
print('head',hv.min(0),hv.max(0),'fit rms mm',1000*np.sqrt(np.mean((B@co+prior(D)-R)[ok]**2)))
# --- body without the head, neck closed inside the skull
keep=[q for q in face if not (headw[q]>.6).any()]
bo=obj('body',v,keep);bm=bmesh.new();bm.from_mesh(bo.data)
bmesh.ops.delete(bm,geom=[x for x in bm.verts if not x.link_faces],context='VERTS')
e=[x for x in bm.edges if x.is_boundary];print('boundary',len(e));bmesh.ops.holes_fill(bm,edges=e,sides=0);bmesh.ops.triangulate(bm,faces=bm.faces);bm.to_mesh(bo.data)
parts=[bo,hd]
bpy.ops.mesh.primitive_uv_sphere_add(radius=1,location=(0,0,0));nk=bpy.context.object
nk.location=(0,H['neck03'][1]+.02,H['neck03'][2]-.012);nk.scale=(.052,.085,.055);parts.append(nk)
# --- closed toe box and a plain pelvis
for s in(1,-1):
  a=v[(v[:,1]<.085)&(v[:,0]*s>0)]
  z=a[:,2]
  for lo,hi in((.05,.35),(.0,.12)):parts.append(hull(a[(z>lo)&(z<hi)],'foot'))
torso=(wt('spine','root','pelvis','upperleg')>.6)&body
hip=H['upperleg01.L'][1]
for y in np.arange(hip-.1,hip+.17,.008):
  half=np.interp(y,[hip-.1,hip-.06,hip-.02,hip+.02],[.022,.05,.11,.3])
  a=v[torso&(np.abs(v[:,1]-y)<.016)&(np.abs(v[:,0])<half)]
  parts.append(hull(a,'band'))
bpy.ops.object.select_all(action='DESELECT')
for o in parts:o.select_set(True)
bpy.context.view_layer.objects.active=bo;bpy.ops.object.transform_apply() if 0 else None
bpy.context.view_layer.update();bpy.ops.object.join()
bo.data.remesh_voxel_size=.0032;bpy.ops.object.voxel_remesh()
bm=bmesh.new();bm.from_mesh(bo.data);bm.verts.ensure_lookup_table()
# largest shell only
seen=set();best=[]
for s in bm.verts:
  if s in seen:continue
  st=[s];seen.add(s);g=[]
  while st:
    x=st.pop();g.append(x)
    for e in x.link_edges:
      y=e.other_vert(x)
      if y not in seen:seen.add(y);st.append(y)
  if len(g)>len(best):best=g
b=set(best);bmesh.ops.delete(bm,geom=[x for x in bm.verts if x not in b],context='VERTS');bm.to_mesh(bo.data)
co=np.array([p.co for p in bo.data.vertices]);E=np.array([e.vertices for e in bo.data.edges]);print('remesh',co.shape)
# --- smoothing, by region (Taubin, keeps volume)
sm=lambda x,a,b:np.clip((x-a)/(b-a),0,1)**2*(3-2*np.clip((x-a)/(b-a),0,1))
k=np.full(len(co),.22)
y,z,x=co[:,1],co[:,2],np.abs(co[:,0])
bump=lambda y,a,b,s:sm(y,a-s,a)*(1-sm(y,b,b+s))
k=np.maximum(k,1.*bump(y,hip-.1,hip+.17,.04)*(x<.27))                   # pelvis
k=np.maximum(k,.8*np.exp(-(((co[:,0])/.03)**2+((y-1.12)/.05)**2))*(z>0))   # navel
k=np.maximum(k,1.*bump(y,chin-.06,chin+.03,.03)*(x<.1))                    # jaw to neck
k=np.maximum(k,.8*(1-sm(y,.05,.1)))                                        # feet
hand=np.linalg.norm(np.stack([x,y,z],1)-H['finger3-1.L'],axis=1)<.13;k[hand]=.12
deg=np.bincount(E.ravel(),minlength=len(co))[:,None]
def lap(p):
  s=np.zeros_like(p)
  for a in range(3):s[:,a]=np.bincount(E[:,0],p[E[:,1],a],len(p))+np.bincount(E[:,1],p[E[:,0],a],len(p))
  return s/deg-p
for it in range(140):
  co+=.6*k[:,None]*lap(co)
  if it%2:co-=.55*k[:,None]*lap(co)
nb=bump(y,chin-.075,chin-.01,.025)*(x<.09)*np.where(z>H['neck02'][2]-.02,1,.5)
for it in range(260):co+=.7*nb[:,None]*lap(co)
bk=bump(y,hip+.02,H['spine01'][1]+.03,.05)*(1-sm(x,.02,.06))*(z<0)
for it in range(160):co+=.6*bk[:,None]*lap(co)
bo.data.vertices.foreach_set('co',co.ravel());bo.data.update()
md=bo.modifiers.new('d','DECIMATE');md.ratio=int(tris)/(2*len(bo.data.polygons));md.use_collapse_triangulate=True
dg=bpy.context.evaluated_depsgraph_get();me=bpy.data.meshes.new_from_object(bo.evaluated_get(dg));me.calc_loop_triangles()
V=np.array([p.co for p in me.vertices]);F=np.array([t.vertices for t in me.loop_triangles])
# normals from the dense surface
bo.data.calc_loop_triangles();dt=np.array([t.vertices for t in bo.data.loop_triangles]);
vn=np.zeros_like(co);fn=np.cross(co[dt[:,1]]-co[dt[:,0]],co[dt[:,2]]-co[dt[:,0]])
for a in range(3):np.add.at(vn,dt[:,a],fn)
vn/=np.linalg.norm(vn,axis=1)[:,None]
for _ in range(3):vn+=lap(vn);vn/=np.linalg.norm(vn,axis=1)[:,None]
from mathutils.kdtree import KDTree
t=KDTree(len(co));[t.insert(Vector(p),i) for i,p in enumerate(co)];t.balance()
N=np.array([vn[[a[1] for a in t.find_n(Vector(p),4)]].mean(0) for p in V]);N/=np.linalg.norm(N,axis=1)[:,None]
fc=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]])
if (fc*N[F[:,0]]).sum(1).mean()<0:F=F[:,::-1]
# skin weights from the nearest point of the original
faces=[(q[0],q[i],q[i+1]) for q in face for i in range(1,len(q)-1)]
tree=BVHTree.FromPolygons([tuple(map(float,p)) for p in v],faces)
from mathutils.geometry import barycentric_transform
nw=np.zeros((len(V),W.shape[1]),np.float32)
for i,p in enumerate(V):
  loc,_,j,_=tree.find_nearest(Vector(p));a=np.array(faces[j]);A,Bv,C=v[a]
  T=np.stack([Bv-A,C-A],1);uv=np.linalg.lstsq(T,np.array(loc)-A,rcond=None)[0];b3=np.clip([1-uv.sum(),*uv],0,1);nw[i]=(W[a]*(b3/b3.sum())[:,None]).sum(0)
np.savez(out,v=V,f=F,n=N,W=nw,labels=d['labels'],heads=d['heads'],dense=co[::7])
print('out',V.shape,F.shape,V.min(0),V.max(0))
