import bpy,sys,json,numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
src,out=sys.argv[-2:]
d=np.load(src);l=[str(x) for x in d['labels']];V=d['v'];F=d['f'];N=d['n'];W=d['W'].astype(float);H=dict(zip(l,d['heads'].astype(float)))
base=lambda s:s.split('.')[0]
grp=lambda side,*n:sum((W[:,i] for i,x in enumerate(l) if base(x).startswith(n) and (side is None or x.endswith('.'+side))),np.zeros(len(V)))
unit=lambda v:v/np.linalg.norm(v)
names=[];cols=[]
def bone(n,w):names.append(n);cols.append(w)
def hats(t,nodes):
  t=np.clip(t,nodes[0],nodes[-1]);return [np.interp(t,nodes,np.eye(len(nodes))[i]) for i in range(len(nodes))]
rest={};width={}
# ---- limb joints: Anny's, centred between the inner and outer side as Driveline centres its joints
def section(a,p,b,w,th=.012):
  n=unit(unit(p-a)+unit(b-p));q=V[(np.abs((V-p)@n)<th)&(w>.5)];return q
for s,S in((1,'L'),(-1,'R')):
  arm=grp(S,'upperarm','lowerarm','wrist','finger','metacarpal');leg=grp(S,'upperleg','lowerleg','foot','toe')
  j=dict(shoulder=H['upperarm01.'+S],elbow=H['lowerarm01.'+S],wrist=H['wrist.'+S],hip=H['upperleg01.'+S],knee=H['lowerleg01.'+S],ankle=H['foot.'+S],hand=(H['finger3-1.'+S]))
  hinge=unit(np.cross(j['elbow']-j['shoulder'],j['wrist']-j['elbow']))
  y=unit(j['hand']-j['wrist']);x=(H['finger2-1.'+S]-H['finger5-1.'+S])*(-s);x=unit(x-x@y*y)
  toe=H['toe2-1.'+S];heel=np.array([j['ankle'][0],0,j['ankle'][2]-.06])
  fz=toe-heel;fz[1]=0;fz=unit(fz);fx=np.cross([0,1,0],fz)
  R=dict(elbow=hinge,hand=np.stack([x,y,np.cross(x,y)],1),foot=np.stack([fx,[0,1,0],fz],1))
  shank=unit(j['ankle']-j['knee']);kx=unit(fx-fx@shank*shank);R['knee']=kx
  for a,p,b,ax,w in(('shoulder','elbow','wrist',hinge,arm),('elbow','wrist','hand',x,arm),('hip','knee','ankle',kx,leg),('knee','ankle',None,fx,leg)):
    bb=j[b] if b else j['ankle']+shank*.1
    q=section(j[a],j[p],bb,w)@ax;mid=(q.max()+q.min())/2-j[p]@ax;width[p]=float(np.ptp(q))
    print(S,p,'width',np.ptp(q).round(3),'centre shift mm',(mid*1000).round(1));j[p]=j[p]+ax*mid
  R['elbow']=unit(np.cross(j['elbow']-j['shoulder'],j['wrist']-j['elbow']))
  rest[S]=dict(j={k:v.tolist() for k,v in j.items()},R={k:np.array(v).tolist() for k,v in R.items()})
# ---- torso
hipmid=(H['upperleg01.L']+H['upperleg01.R'])/2;sh=(H['upperarm01.L']+H['upperarm01.R'])/2
P0=hipmid+[0,.055,0];P1=np.array([0,1.33,-.01])
tor=grp(None,'root','pelvis','spine','breast');tt=(V[:,1]-P0[1])/(P1[1]-P0[1])
hs=hats(tt,[0,.25,.5,.75,1.])
pel=tor*hs[0];chest=tor*hs[4]
thigh={S:grp(S,'upperleg') for S in'LR'};clav={S:grp(S,'clavicle','shoulder') for S in'LR'}
def split(a,b):  # weights of two neighbours -> first, half-way bone, second
  s=a+b;r=np.divide(b,s,out=np.zeros_like(s),where=s>1e-6)
  return s*np.clip(1-2*r,0,1),s*(1-np.abs(2*r-1)),s*np.clip(2*r-1,0,1)
hipJ={};
for S in'LR':
  m=((V[:,0]>0)==(S=='L'));a,b,c=split(pel*m,thigh[S]);pel=np.where(m,a,pel);hipJ[S]=b;thigh[S]=c
bone('pelvis',pel)
for i in(1,2,3):bone(f'waist{i}',tor*hs[i])
nb=H['neck01']+[0,-.012,-.018];top=H['head']+[0,.0,-.02]
neck=grp(None,'neck');ht=grp(None,'head','eye')
tn=((V-nb)@unit(top-nb))/np.linalg.norm(top-nb);h3=hats(tn,[-.1,.35,.75,1.15])
bone('chest',chest+neck*h3[0]);bone('neck1',neck*h3[1]);bone('neck2',neck*h3[2]);bone('head',ht+neck*h3[3])
T4=[0,1/3,2/3,1]
def along(a,b,w,trim=.0):
  v=np.array(b)-a;t=((V-a)@v)/(v@v);return [w*h for h in hats(t,T4)]
for S in'LR':
  j={k:np.array(v) for k,v in rest[S]['j'].items()}
  up=grp(S,'upperarm');fo=grp(S,'lowerarm');ha=grp(S,'wrist','metacarpal');fing=grp(S,'finger')
  c,sj,up=split(clav[S],up)
  up,ej,fo=split(up,fo);fo,wj,ha=split(fo,ha)
  th=thigh[S];shk=grp(S,'lowerleg');ft=grp(S,'foot','toe')
  th,kj,shk=split(th,shk);shk,aj,ft=split(shk,ft)
  bone('clavicle'+S,c);bone('shoulder'+S,sj)
  for i,w in enumerate(along(j['shoulder'],j['elbow'],up)):bone(f'upper{i}{S}',w)
  bone('elbow'+S,ej)
  for i,w in enumerate(along(j['elbow'],j['wrist'],fo)):bone(f'fore{i}{S}',w)
  bone('wrist'+S,wj);bone('hand'+S,ha)
  for f in range(1,6):
    for k in range(1,4):bone(f'finger{f}{k}{S}',W[:,l.index(f'finger{f}-{k}.{S}')])
  bone('hip'+S,hipJ[S])
  for i,w in enumerate(along(j['hip'],j['knee'],th)):bone(f'thigh{i}{S}',w)
  bone('knee'+S,kj)
  for i,w in enumerate(along(j['knee'],j['ankle'],shk)):bone(f'shank{i}{S}',w)
  bone('ankle'+S,aj);bone('foot'+S,ft)
  tip={}
  for f in range(1,6):
    p=[H[f'finger{f}-{k}.{S}'] for k in(1,2,3)];w=W[:,l.index(f'finger{f}-3.{S}')]>.6
    dr=unit(p[2]-p[1]);e=p[2]+dr*((V[w]-p[2])@dr).max();tip[f]=[*[x.tolist() for x in p],e.tolist()]
  rest[S]['fingers']=tip
M=np.stack(cols,1);print('bones',len(names),'sum',M.sum(1).min(),M.sum(1).max())
# soften the weights a little over the surface, so creases spread
E=np.unique(np.sort(np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]),1),axis=0);deg=np.bincount(E.ravel(),minlength=len(V))[:,None]
soft=np.where(grp(None,'finger','metacarpal','wrist')>.3,.1,.55)[:,None]
for _ in range(4):
  s=np.zeros_like(M);np.add.at(s,E[:,0],M[E[:,1]]);np.add.at(s,E[:,1],M[E[:,0]]);M+=soft*(s/deg-M)
order=np.argsort(-M,1)[:,:4];w4=np.take_along_axis(M,order,1);print('dropped weight max',(1-w4.sum(1)/M.sum(1)).max());w4/=w4.sum(1,keepdims=True)
w8=np.floor(w4*255+.5).astype(int);w8[:,0]+=255-w8.sum(1)
# ---- ambient occlusion in the bind pose
tree=BVHTree.FromPolygons(V.tolist(),F.tolist());n=48;i=np.arange(n)+.5;ph=np.arccos(1-2*i/n);th=np.pi*(1+5**.5)*i
D=np.stack([np.cos(th)*np.sin(ph),np.cos(ph),np.sin(th)*np.sin(ph)],1);ao=np.zeros(len(V))
for k in range(len(V)):
  p=V[k]+N[k]*.002;c=D@N[k];t=0;
  for q,cc in zip(D,c):
    if cc>.05:
      h=tree.ray_cast(Vector(p),Vector(q),.35)[3];t+=cc*(1 if h is None else min(1,h/.35)**.7)
  ao[k]=t/c[c>.05].sum()
s=lambda:0
for _ in range(2):
  q=np.bincount(E[:,0],ao[E[:,1]],len(V))+np.bincount(E[:,1],ao[E[:,0]],len(V));ao+=.5*(q/deg[:,0]-ao)
A,B,C=V[F[:,0]],V[F[:,1]],V[F[:,2]];vol=(A*np.cross(B,C)).sum()/6;print('volume l',vol*1000)
hd=V[(np.abs(V[:,1]-1.769)<.01)];headc=[0,1.769,float((hd[:,2].max()+hd[:,2].min())/2)]
st=V[(np.abs(V[:,1]-1.36)<.012)&(np.abs(V[:,0])<.02)]
lo,hi=V.min(0),V.max(0)
# positions 16 bit in the bounding box, normals 8 bit
pos=np.rint((V-lo)/(hi-lo)*65535).astype('<u2');nor=np.rint(np.c_[N,np.zeros(len(N))]*127).astype('i1')
buf=b''.join([np.c_[pos,np.zeros(len(pos),'<u2')].astype('<u2').tobytes(),nor.tobytes(),order.astype('u1').tobytes(),w8.astype('u1').tobytes(),np.rint(np.c_[ao,ao,ao,ao]*255).astype('u1').tobytes(),F.astype('<u2').tobytes()])
open(out+'.bin','wb').write(buf)
json.dump(dict(vertices=len(V),triangles=len(F),low=lo.tolist(),size=(hi-lo).tolist(),bones=names,side=rest,width=width,height=float(hi[1]),litres=vol*1000,
 hipmid=hipmid.tolist(),shoulders=sh.tolist(),waist=[P0.tolist(),P1.tolist()],neck=[nb.tolist(),top.tolist()],headband=headc,headwidth=float(np.ptp(hd[:,0])),depth=float(np.ptp(st[:,2])),collar=[0,1.55,-.005],foot=float(np.ptp(V[(V[:,1]<.05)&(V[:,0]>0)][:,2]))),open(out+'.json','w'))
print(len(buf),width,'depth',np.ptp(st[:,2]),'headw',np.ptp(hd[:,0]))
