"""Implicit solid modelling: shapes are fields, negative inside, in metres. Cuts are rounded by a small radius."""
import numpy as np, fast_simplification
from skimage.measure import marching_cubes
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import map_coordinates,gaussian_filter,gaussian_filter1d
norm=lambda v:np.sqrt((v**2).sum(-1))
def join(a,b,k=.01):
    h=np.clip(.5+.5*(b-a)/k,0,1);return b*(1-h)+a*h-k*h*(1-h)
def both(a,b,k=.004):return -join(-a,-b,k)      # intersection
def cut(a,b,k=.004):return -join(-a,b,k)        # a without b
def ball(p,c,r):return norm(p-np.array(c))-r
def oval(p,c,r):
    q=(p-np.array(c))/np.array(r);l=norm(q);return (l-1)*l/np.maximum(norm(q/np.array(r)),1e-6)
def rod(p,a,b,ra,rb=None):
    a,b=np.array(a,float),np.array(b,float);rb=ra if rb is None else rb
    d=b-a;t=np.clip(((p-a)@d)/(d@d),0,1);return norm(p-a-t[...,None]*d)-(ra+(rb-ra)*t)
def disc(p,c,axis,r,h,e=.0015): # flat cylinder with rounded edge
    q=p-np.array(c);n=np.array(axis,float);n/=np.linalg.norm(n);u=q@n;v=norm(q-u[...,None]*n)
    x,y=v-r+e,np.abs(u)-h+e;return np.minimum(np.maximum(x,y),0)+np.hypot(np.maximum(x,0),np.maximum(y,0))-e
def box(p,c,s,e=.003,M=None):
    q=p-np.array(c)
    if M is not None:q=q@np.array(M).T
    d=np.abs(q)-np.array(s)+e;return np.minimum(d.max(-1),0)+norm(np.maximum(d,0))-e
def loft(rows,p,n=2.2,ease=.011):
    """rows: y, half width, front, back[, centre z[, centre x]]. The outline is eased so no row shows as a line."""
    r=np.array([list(x)+[0]*(6-len(x)) for x in sorted(rows)],float);d=.001;ys=np.arange(r[0,0]-.06,r[-1,0]+.06,d)
    c=[gaussian_filter1d(PchipInterpolator(r[:,0],r[:,i])(np.clip(ys,r[0,0],r[-1,0])),ease/d,mode='nearest') for i in range(1,6)]
    w,f,b,z,x=[np.interp(p[...,1],ys,q) for q in c]
    X,Z=np.abs(p[...,0]-x),p[...,2]-z;t=np.clip(.5+.5*Z/np.maximum(b,1e-3)/.5,0,1);t=t*t*(3-2*t);D=b+(f-b)*t;Z=np.abs(Z)
    m=(X/w)**n+(Z/D)**n;l=m**(1/n);R=np.hypot(X,Z);return R-R/np.maximum(l,1e-6)
def bump(p,c,s,a):
    q=(p-np.array(c))/np.array(s);return a*np.exp(-(q**2).sum(-1)/2)
step=lambda x,a,b:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
class Part:
    def __init__(s,name,lo,hi,f,tris,h=.0022,soft=0):
        s.name=name;lo,hi=np.array(lo,float),np.array(hi,float);n=np.ceil((hi-lo)/h).astype(int)+1
        ax=[lo[i]+h*np.arange(n[i]) for i in range(3)];p=np.stack(np.meshgrid(*ax,indexing='ij'),-1)
        F=f(p).astype(np.float32)
        if soft:F=gaussian_filter(F,soft/h)
        for i in range(3): # closed at the edge of the grid
            F[tuple([slice(None)]*i+[[0,-1]])]=np.maximum(F[tuple([slice(None)]*i+[[0,-1]])],h)
        v,t,_,_=marching_cubes(F,0,allow_degenerate=False)
        v2,t2=fast_simplification.simplify(v.astype(np.float32),t.astype(np.int32)[:,::-1],target_count=tris,agg=8) if len(t)>tris else (v,t[:,::-1])
        G=np.stack(np.gradient(gaussian_filter(F,.6)),0)
        for _ in range(3): # back onto the surface after thinning
            c=v2.T;val=map_coordinates(F,c,order=1,mode='nearest');g=np.stack([map_coordinates(G[i],c,order=1,mode='nearest') for i in range(3)],1)
            v2=v2-np.clip(val[:,None]*g/np.maximum((g**2).sum(1),1e-9)[:,None],-.4,.4)
        g=np.stack([map_coordinates(G[i],v2.T,order=1,mode='nearest') for i in range(3)],1)
        s.v=lo+v2*h;s.n=g/np.maximum(norm(g),1e-9)[:,None];s.t=t2
        a,b,c=(s.v[s.t[:,i]] for i in range(3));fn=np.cross(b-a,c-a)
        if (fn*s.n[s.t[:,0]]).sum()<0:s.t=s.t[:,::-1]
    def mirror(s,name):
        q=object.__new__(Part);q.name=name;q.v=s.v*[-1,1,1];q.n=s.n*[-1,1,1];q.t=s.t[:,::-1];return q
