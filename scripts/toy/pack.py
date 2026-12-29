"""parts.pkl -> toy.bin: a JSON header, then per part int16 positions, int8 normals, uint8 shade, uint16 triangles."""
import json,pickle,struct,sys
import numpy as np
def pack(parts,out):
    head,body={},b''
    def put(a):
        nonlocal body
        body+=b'\0'*(-len(body)%4);at=len(body);body+=a.tobytes();return at
    for p in parts:
        n=len(p.v);lo,hi=p.v.min(0),p.v.max(0);size=np.maximum(hi-lo,1e-6)
        assert n<65536
        head[p.name]=dict(vertices=n,triangles=len(p.t),low=np.round(lo,6).tolist(),size=np.round(size,6).tolist(),
            position=put(np.round((p.v-lo)/size*65535).astype('<u2')),normal=put(np.round(p.n*127).astype('i1')),
            shade=put(np.round(np.clip(p.a,0,1)*255).astype('u1')),index=put(p.t.astype('<u2')))
    h=json.dumps(head,separators=(',',':')).encode();h+=b' '*(-len(h)%4)
    open(out,'wb').write(struct.pack('<I',len(h))+h+body)
