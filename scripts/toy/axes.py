"""Add the measured facing of upper arms and thighs to the demo files.

  python axes.py RELEASE_C3D_DIR metadata.csv OBP_DIR

For every frame, `axis` holds the line between the two elbow markers and the two knee markers, pointing to the
pitcher's left, in thousandths and coded like xyz in that file (plain, or change from row to row). Frames whose
markers are lost or have jumped take the plane the limb folds in, or the frames around them; the report counts them.
"""
import sys,json,glob,numpy as np,pandas as pd,ezc3d,warnings
from pathlib import Path
from multiprocessing import Pool
warnings.filterwarnings('ignore')
KEYS=[('elbow','L','ELB','MELB',(11,13,15)),('elbow','R','ELB','MELB',(12,14,16)),('knee','L','KNE','MKNE',(23,25,27)),('knee','R','KNE','MKNE',(24,26,28))]
norm=lambda v:np.linalg.norm(v,axis=-1,keepdims=True)
unit=lambda v:v/norm(v)
def markers(path):
  c=ezc3d.c3d(str(path));p=c['data']['points'][:3].transpose(2,1,0);p=np.stack([p[...,0],p[...,2],-p[...,1]],-1)
  return dict(zip(c['parameters']['POINT']['LABELS']['value'],p.transpose(1,0,2)))
def job(a):
  f,path=a;d=json.load(open(f));k=markers(path);t=np.array(d['ticks']);x=np.array(d['xyz'],float)
  coded=len(x)>1 and np.abs(x[1]).mean()<np.abs(x[0]).mean()/4
  if coded:x=np.cumsum(x,0)
  at={n:i for i,n in enumerate(d['keys'])};rows=[];note={}
  for joint,S,a_,b_,(i,j,l) in KEYS:
    v=(k[S+a_]-k[S+b_])*(1 if S=='L' else -1);gap=norm(v)[:,0];ax=unit(v)
    ok=np.isfinite(ax).all(1)&(np.abs(gap/np.nanmedian(gap)-1)<.5)
    # The markers ride on skin, so their distance may change by a quarter; more than half means a lost marker.
    # A marker that jumps turns the axis back and forth within a few frames
    med=np.stack([pd.Series(ax[:,c]).rolling(9,center=True,min_periods=1).median() for c in range(3)],1)
    ok&=np.degrees(np.arccos(np.clip((ax*unit(med)).sum(1),-1,1)))<25
    u=unit(x[:,at[j]]-x[:,at[i]]);w=unit(x[:,at[l]]-x[:,at[j]]);h=np.cross(u,w)*(-1 if joint=='elbow' else 1);bend=np.degrees(np.arcsin(np.clip(norm(h)[:,0],0,1)))
    y=ax[t];off=np.degrees(np.arccos(np.clip((unit(h)*unit(y-(y*u).sum(1,keepdims=True)*u)).sum(1),-1,1)))
    good=ok[t]&~((bend>40)&(off>50))&(np.abs((y*u).sum(1))<.75)
    note[joint+S]=[int((~good).sum()),float(np.max(off[good&(bend>40)],initial=0))]
    if good.sum()<len(t)*.6:return Path(f).stem,None,note
    # where the limb is clearly bent, the plane it folds in stands in for lost markers
    y=np.where((~good&(bend>25))[:,None],unit(h),y);good|=bend>25
    y=np.stack([np.interp(t,t[good],y[good,c]) for c in range(3)],1);rows.append(unit(y))
  q=np.rint(np.stack(rows,1)*1000).astype(int)
  d['axis']=(np.concatenate([q[:1],np.diff(q,axis=0)]) if coded else q).tolist()
  Path(f).write_text(json.dumps(d,separators=(',',':'),ensure_ascii=False));return Path(f).stem,len(t),note
if __name__=='__main__':
  C,M,O=sys.argv[1:4];meta=pd.read_csv(M).set_index('session_pitch');fs=sorted(glob.glob(O+'/[0-9]*.json'))
  with Pool(4) as p:r=p.map(job,[(f,Path(C)/f'{int(meta.loc[Path(f).stem].user):06d}'/meta.loc[Path(f).stem].filename_new) for f in fs],8)
  print('files',len(r),'refused',[(a,c) for a,b,c in r if b is None])
  for k in r[0][2]:n=[c[k][0] for a,b,c in r if b];print(k,'frames filled',sum(n),'in',sum(v>0 for v in n),'pitches, most',max(n))
  print('frames',sum(b for a,b,c in r if b));print('filled most',sorted([(sum(v[0] for v in c.values()),a,{k:v[0] for k,v in c.items()}) for a,b,c in r if b])[-8:])
