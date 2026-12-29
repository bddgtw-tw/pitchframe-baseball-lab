from kit import *
import sys
S,H=.140,.144
P=[]
def add(name,lo,hi,f,tris,**k):
    if len(ONLY) and not any(name.startswith(o) for o in ONLY):return
    P.append(Part(name,lo,hi,f,tris,**k))
ONLY=[]
X=lambda p:p[...,0]; Y=lambda p:p[...,1]; Z=lambda p:p[...,2]
two=lambda p:np.stack([np.abs(p[...,0]),p[...,1],p[...,2]],-1) # left half stands for both
# ---------------------------------------------------------------- trunk. Chest: origin on the shoulder line.
RS,RH=.0645,.0795 # shoulder and hip balls
def torso(p):
    q=two(p)
    f=loft([[.13,.054,.049,.056,-.016],[.092,.08,.056,.071,-.014],[.056,.113,.073,.088,-.01],[.01,.142,.1,.102,-.006],[-.05,.168,.12,.11,-.002],[-.1,.174,.124,.108,0],[-.15,.166,.116,.1,.002],[-.2,.151,.107,.091,.004],[-.27,.136,.099,.083,.004]],p,2.45)
    front=step(Z(p),0,.05);back=step(-Z(p),0,.05)
    pec=.0125*step(-Y(p),-.06,.05)*(1-step(-(Y(p)+.098-.22*np.maximum(q[...,0]-.035,0)),-.03,.024))*(1-step(q[...,0],.09,.155))
    f=f-pec*front
    f=f+front*.0065*np.exp(-(X(p)/.017)**2)*step(-Y(p),-.03,.0)*(1-step(-Y(p),.1,.15))      # breastbone
    f=f-front*bump(q,(.07,.04,.07),(.05,.008,.06),.004)                                      # collarbone plane
    f=f-back*bump(q,(.075,-.045,-.1),(.036,.05,.06),.009)+back*.007*np.exp(-(X(p)/.011)**2)*step(-Y(p),-.05,.02)
    return f
def abdomen(p): # origin half way between chest and pelvis
    q=two(p)
    f=loft([[.108,.1,.066,.06,.0],[.07,.118,.085,.072,.003],[.03,.1175,.088,.075,.004],[-.03,.1085,.086,.074,.003],[-.08,.1055,.087,.077,.001],[-.13,.108,.089,.081,0]],p,2.3)
    front=step(Z(p),.02,.06);x=q[...,0]
    row=np.sqrt(.5+.5*np.cos(2*np.pi*(Y(p)-.03+.12*np.maximum(x-.02,0))/.05)+.02)
    pad=.0058*step(x,-.004,.02)*(1-step(x,.036,.066))*row*step(-Y(p),-.075,-.04)*(1-step(-Y(p),.03,.075))
    low=.004*np.exp(-(x/.045)**2)*step(-Y(p),.035,.08)
    return f+front*(.0035-pad-low+.003*np.exp(-((x-.076-.2*Y(p))/.016)**2))
def chest(p):
    q=two(p);f=torso(p)
    x=q[...,0]/.15
    low=-.212-.052*x**2+.0*Z(p)-.03*step(-Z(p),-.02,.06)
    f=both(f,(low-Y(p))*.95,.006)
    f=both(f,Y(p)-.1-.012*np.exp(-((X(p))/.05)**2)*step(-Z(p),-.0,.05),.008)
    f=cut(f,ball(q,(S+.02,-.002,0),RS-.001),.006)
    # sleeve hole: a slanted flat so the ball stands clear of the chest
    f=cut(f,(.124-q[...,0]+1.5*np.sqrt(np.maximum(0,-(Y(p)+.03))**2+.0001)-.015)*.6,.012)
    f=cut(f,rod(p,(0,.03,-.012),(0,.2,.004),.0605),.004)
    inner=p-np.array([0,-.272,0]);f=cut(f,np.maximum(oval(p,(0,-.29,.002),(.137,.115,.099)),-1),.006)
    return f
add('chest',(-.2,-.31,-.135),(.2,.125,.16),chest,11000,h=.0017)
add('belly',(-.14,-.145,-.1),(.14,.12,.12),lambda p:cut(both(both(abdomen(p),Y(p)-.108,.012),-(Y(p)+.122+.012*np.exp(-(X(p)/.05)**2)*step(Z(p),-.02,.05)),.006),oval(p,(0,-.146,-.003),(.0985,.08,.0735)),.004),7000,h=.0019)
# the piece the belly turns on
def core(p):
    f=loft([[-.09,.099,.073,.069,-.004],[-.02,.099,.072,.069,-.004],[.012,.095,.066,.064,-.006],[.03,.09,.052,.057,-.009],[.075,.07,.036,.042,-.009]],p,2.4);return both(f,np.abs(Y(p))-.075,.03)
add('core',(-.13,-.09,-.1),(.13,.09,.1),core,2400)
def pelvis(p): # origin on the hip line
    q=two(p)
    f=loft([[.135,.121,.098,.09,0],[.1,.127,.101,.096,-.002],[.05,.14,.103,.112,-.005],[0,.137,.098,.124,-.007],[-.04,.1,.082,.106,-.006],[-.08,.052,.062,.074,-.004],[-.105,.034,.045,.05,-.002]],p,2.3)
    f=f-step(-Z(p),0,.05)*bump(q,(.055,-.005,-.12),(.05,.05,.05),.0065)
    f=f-step(Z(p),0,.05)*bump(p,(0,-.035,.09),(.05,.04,.06),.004)
    top=.122-.022*np.exp(-(X(p)/.075)**2)*step(Z(p),0,.05)
    edge=.03+.42*np.maximum(Y(p)+.055,0)+3.2*np.maximum(Y(p)-.0,0)**2
    f=f+.0045*step(Z(p),.02,.045)*step((q[...,0]-edge)/np.sqrt(1+.42**2),-.0005,.0045)
    f=both(f,Y(p)-top,.005);f=both(f,-(Y(p)+.098),.01)
    f=cut(f,ball(q,(H,0,0),RH+.0028),.004)
    f=cut(f,oval(q,(H+.022,-.03,.03),(.093,.09,.125)),.004)
    f=cut(f,oval(q,(H+.03,-.05,-.03),(.09,.088,.128)),.005)
    f=cut(f,oval(p,(0,.158,0),(.112,.1,.09)),.004)
    return f
add('pelvis',(-.17,-.115,-.15),(.17,.135,.13),pelvis,10000,h=.0014)
# ---------------------------------------------------------------- head, origin between the ears
def head(p):
    q=two(p)
    f=oval(p,(0,.034,-.014),(.0735,.09,.095))
    f=join(f,oval(p,(0,-.03,.022),(.057,.074,.066)),.035)
    f=join(f,oval(p,(0,-.078,.05),(.026,.022,.026)),.045)                                   # chin
    f=join(f,rod(q,(.042,-.05,-.008),(.018,-.086,.042),.01),.04)                            # jaw line
    f=f-bump(q,(.03,.024,.08),(.034,.009,.04),.0028)                                         # brow
    f=f+bump(q,(.03,-.002,.09),(.02,.017,.05),.0042)                                        # hollow below it
    f=join(f,rod(p,(0,.012,.074),(0,-.03,.0845),.007,.0095),.028)                           # nose ridge
    f=f+bump(q,(.05,-.045,.06),(.018,.026,.05),.003)
    return f
add('head',(-.09,-.12,-.125),(.09,.14,.12),head,5000,h=.0019,soft=.006)
def neck(p): # y 0..1 is stretched later: 0.12 long, origin at its foot
    q=two(p)
    f=loft([[-.03,.0635,.057,.061,0],[.03,.0585,.054,.058,.0],[.07,.054,.05,.055,.002],[.14,.054,.049,.055,.004]],p,2.1)
    f=f-bump(q,(.022,.03,.05),(.012,.05,.03),.003)
    return both(f,np.abs(Y(p)-.055)-.075,.012)
add('neck',(-.07,-.03,-.07),(.07,.14,.07),neck,1500)
# ---------------------------------------------------------------- arm, left. y up along the bone, joint at the origin, z front, x outward
def delt(p):
    f=ball(p,(0,0,0),RS)
    f=join(f,oval(p,(.012,-.032,.002),(.0625,.1,.064)),.03)
    f=join(f,rod(p,(.002,-.09,0),(0,-.17,0),.046,.043),.05)
    f=f+.0022*np.exp(-((Z(p)-.018-.12*Y(p))/.007)**2)*step(X(p),.01,.04)*step(-Y(p),.01,.05)  # between front and side head
    seam=-.118
    f=both(f,seam-Y(p),.005)
    # over the top of the chest the cap ends in a slanted edge, the ball goes on
    return f
add('deltL',(-.08,-.17,-.09),(.1,.08,.09),delt,5000,h=.0018)
LA,LF,LT,LC=.353,.252,.457,.477
def bend(p,up,side,ang,r): # room for a deep bend: the part lies above (+1) or below (-1) the joint and folds toward `side`
    a=np.radians(ang);return np.sin(a)*up*Y(p)-np.cos(a)*side*Z(p)+r
def upper(p):
    e=p-np.array([0,-LA,0])
    f=loft([[0,.047,.047,.049],[-.11,.0475,.0495,.05],[-.16,.0455,.0515,.0495,.002],[-.21,.041,.049,.046,.002],[-.27,.0385,.041,.041],[-LA,.037,.036,.038]],p,2.15)
    f=f+.0025*np.exp(-((Z(p)-.002)/.007)**2)*step(-Y(p),.13,.17)*(1-step(-Y(p),.24,.29))      # biceps | triceps
    f=both(f,Y(p)+.1205,.0045)
    f=both(f,-(Y(e)-.0125+.0*Z(p)),.005)
    f=cut(f,disc(e,(0,0,0),(1,0,0),.0385,.0302,.006),.0055)
    f=cut(f,bend(e,1,1,24,.011),.008)
    return f
add('upperL',(-.06,-LA-.01,-.065),(.06,-.09,.065),upper,6000,h=.0018)
def elbow(p): # turned half way between the two segments
    f=join(disc(p,(0,.013,0),(1,0,0),.0325,.029,.007),disc(p,(0,-.013,0),(1,0,0),.0325,.029,.007),.012)
    f=join(f,oval(p,(0,0,-.012),(.027,.044,.029)),.012)
    for y in (.0155,-.0155):
        for x in (-1,1):f=join(cut(f,disc(p,(x*.0303,y,0),(1,0,0),.0098,.0035),.001),disc(p,(x*.0273,y,0),(1,0,0),.0082,.003,.001),.0005)
    return f
add('elbowL',(-.035,-.055,-.05),(.035,.055,.045),elbow,3200,h=.0013)
def fore(p):
    e=p-np.array([0,-LF,0])
    f=loft([[0,.038,.036,.04],[-.04,.0425,.041,.042],[-.08,.044,.0425,.0415],[-.14,.0385,.037,.0365],[-.2,.0305,.0275,.0285],[-LF,.0275,.0235,.0245]],p,2.15)
    f=f-bump(p,(.03,-.06,.02),(.022,.035,.03),.004)
    f=both(f,Y(p)+.0125,.005);f=both(f,-(Y(e)-.017),.0045)
    f=cut(f,disc(p,(0,0,0),(1,0,0),.0385,.0302,.006),.0055)
    f=cut(f,bend(p,-1,1,24,.011),.008)
    f=cut(f,ball(e,(0,0,0),.0215),.002)
    return f
add('foreL',(-.06,-LF,-.055),(.06,0,.06),fore,5600,h=.0018)
def wrist(p):
    f=join(ball(p,(0,0,0),.0195),rod(p,(0,.025,0),(0,-.02,0),.0155),.006)
    for x in(-1,1):f=join(f,disc(p,(x*.018,0,0),(1,0,0),.0075,.003,.001),.001)
    return f
add('wristL',(-.026,-.04,-.026),(.026,.045,.026),wrist,700,h=.0013)
# ---------------------------------------------------------------- leg, left
def hip(p):
    R=RH-.001
    f=np.where(Y(p)>0,ball(p,(0,0,0),R),loft([[.02,R,R,R],[0,R,R,R],[-.05,.0825,.087,.09,0,-.002],[-.12,.0855,.0945,.0945,.001,-.004],[-.2,.084,.093,.09,.002,-.004]],p,2.0))
    return both(f,-.142-Y(p),.0045)
add('hipL',(-.11,-.19,-.115),(.11,.09,.11),hip,5000)
def thigh(p):
    e=p-np.array([0,-LT,0]);q=p
    f=loft([[-.08,.0855,.0945,.0945,.001,-.004],[-.142,.0862,.0955,.0945,.001,-.004],[-.18,.086,.0955,.092,.002,-.004],[-.24,.0795,.0895,.0835,.003,-.003],[-.32,.066,.0735,.068,.002,0],[-.39,.0575,.059,.055,0,0],[-LT,.056,.054,.053]],p,2.2)
    f=f-bump(p,(-.036,-.345,.045),(.017,.036,.03),.0065)-bump(p,(.034,-.32,.045),(.018,.045,.03),.004)
    f=f+.0026*np.exp(-((X(p)-.036+.05*Y(p))/.008)**2)*step(Z(p),.02,.05)*step(-Y(p),.17,.22)*(1-step(-Y(p),.3,.36))
    f=both(f,Y(p)+.1448,.0045)
    f=both(f,-(Y(e)-.018-.012*np.cos(np.clip(X(p)/.05,-1,1)*np.pi/2)*step(Z(p),0,.03)),.005)
    f=cut(f,disc(e,(0,0,0),(1,0,0),.0565,.0462,.008),.007)
    f=cut(f,bend(e,1,-1,29,.017),.01)
    return f
add('thighL',(-.11,-LT-.02,-.115),(.11,-.08,.11),thigh,6500,h=.0019)
def knee(p):
    f=join(disc(p,(0,.02,-.004),(1,0,0),.0455,.0445,.012),disc(p,(0,-.02,-.004),(1,0,0),.0455,.0445,.012),.02)
    f=join(f,oval(p,(0,.004,.016),(.0445,.06,.041)),.016)
    f=f-bump(p,(0,.006,.05),(.018,.022,.03),.004)
    for y in (.0235,-.0235):
        for x in (-1,1):f=join(cut(f,disc(p,(x*.0462,y,-.006),(1,0,0),.0135,.0045),.001),disc(p,(x*.0424,y,-.006),(1,0,0),.0115,.004,.0012),.0005)
    return f
add('kneeL',(-.055,-.078,-.06),(.055,.078,.068),knee,4400,h=.0015)
def shank(p):
    e=p-np.array([0,-LC,0])
    f=loft([[0,.056,.052,.051],[-.06,.0565,.052,.058,-.002],[-.13,.0565,.049,.068,-.004],[-.2,.0525,.046,.064,-.004],[-.28,.0435,.041,.05,-.003],[-.36,.0355,.0365,.038,-.001],[-LC,.034,.034,.036]],p,2.15)
    f=f+.003*np.exp(-(X(p)/.007)**2)*step(-Z(p),.02,.05)*step(-Y(p),.09,.14)*(1-step(-Y(p),.2,.27))
    f=f+.0028*np.exp(-((np.abs(X(p))-.022)/.009)**2)*step(Z(p),.01,.035)*step(-Y(p),.08,.14)*(1-step(-Y(p),.3,.38))
    f=both(f,Y(p)+.018+.02*np.cos(np.clip(X(p)/.05,-1,1)*np.pi/2)*step(Z(p),0,.03),.005)
    f=both(f,-(Y(e)-.042),.005)
    f=cut(f,disc(p,(0,0,0),(1,0,0),.0565,.0462,.008),.007)
    f=cut(f,bend(p,-1,-1,29,.017),.01)
    return f
add('shankL',(-.075,-LC,-.09),(.075,0,.075),shank,6000,h=.0019)
def ankle(p):
    f=join(ball(p,(0,0,0),.0265),rod(p,(0,0,0),(0,.07,0),.022),.012)
    for x in(-1,1):f=join(f,disc(p,(x*.0245,0,0),(1,0,0),.0105,.004,.001),.001)
    return f
add('ankleL',(-.035,-.035,-.035),(.035,.085,.035),ankle,900,h=.0016)
# foot: ankle at the origin, sole at -0.087, x outward
SO=-.087
def shoe(p):
    z=np.clip(Z(p),-.09,.215)
    t=lambda *a:PchipInterpolator([x for x,_ in a],[y for _,y in a])(z)
    w=t((-.09,.036),(-.06,.041),(0,.0425),(.06,.047),(.12,.054),(.17,.051),(.215,.035));top=t((-.09,.07),(-.05,.085),(0,.085),(.045,.079),(.09,.066),(.14,.056),(.18,.048),(.215,.037));cx=t((-.09,0),(.06,.001),(.13,.004),(.215,-.004))
    x=X(p)-cx;y=(Y(p)-SO)
    # cross-section: flat sole, sides leaning in toward the top
    lean=1-.42*np.clip(y/np.maximum(top,.001),0,1)**2
    a=np.abs(x)/(w*lean);b=np.where(y>top*.4,(y-top*.4)/(top*.6),(top*.4-y)/(top*.4))
    l=(a**2.6+np.abs(b)**2.6)**(1/2.6);f=(l-1)*np.minimum(w,top*.55)
    ends=np.hypot(np.maximum(np.abs(x)-.012,0),(Z(p)-.14)*(Z(p)>.14))-.0715
    f=both(f,np.where(Z(p)>.14,ends*.9,-1),.012)
    f=both(f,np.hypot(np.minimum(Z(p)+.025,0),x*1.0)-.0575,.012)
    f=both(f,-(y-.0005),.004)
    f=f+.0016*np.exp(-((y-.0135)/.0013)**2)                                                  # sole line
    f=join(f,rod(p,(0,-.03,-.004),(0,-.006,-.004),.041,.039),.016)                           # collar
    f=both(f,Y(p)+.004-.18*Z(p)*0,.004)
    return cut(f,rod(p,(0,0,0),(0,.05,0),.0275,.034),.003)
toe=lambda p:Z(p)-.118+.012*np.cos(np.clip(X(p)/.05,-1,1)*np.pi)
add('footL',(-.066,SO-.004,-.09),(.07,.004,.2),lambda p:cut(both(shoe(p),toe(p),.003),disc(p,(0,SO+.022,.118),(1,0,0),.009,.08),.002),3600,h=.002)
add('toeL',(-.066,SO-.004,.09),(.07,-.01,.225),lambda p:join(both(shoe(p),-(toe(p)-.0022),.003),np.maximum(disc(p,(.0,SO+.022,.118),(1,0,0),.0078,.06),np.abs(X(p)-.003)-.049),.0008),1900,h=.0018)
# ---------------------------------------------------------------- hands: the simplified hands of the earlier body, in the wrist's frame
import igl
from pathlib import Path
HANDS=np.load(Path(__file__).parent/'hands.npz') # v,t: open hand; w: share of the palm and of the three bones of each finger; j: finger joints
# Bends in radians: knuckle, middle joint, tip joint, spread, and a lean that brings a curled finger in toward the thumb;
# for the thumb: across, middle, tip, roll, lift. No finger is measured.
# `grip`: a four-seam grip as in photographs of one: pads of index and middle finger close together on top of a ball of 36.6 mm at
# (-.012,.15,.057), thumb under it, ring and little finger curled in at its side. `tip`: the ball leaves the pads of index and middle
# finger at (-.012,.182,.068), the other two stay curled. `snap`: the two fingers follow through. `loose`: at rest, half closed.
BENDS=dict(grip=[[-.71,.64,-.1,-1.696,-.646],[-.3,.494,.268,.211],[-.222,.595,.549,-.219],[.175,1.811,.948,.4,.9],[.498,1.392,.834,.4,.9]],
    tip=[[-.71,.384,-.05,-1.546,-.496],[-.288,.166,.306,.219],[-.3,.386,.266,-.183],[.175,1.811,.948,.4,.9],[.498,1.392,.834,.4,.9]],
    snap=[[-.71,.64,.2,-1.546,-.646],[.6,.55,.35,.02,-.12],[.68,.6,.38,-.02,.08],[.175,1.811,.948,.4,.9],[.498,1.392,.834,.4,.9]],
    loose=[[-.25,.3,.1,-.6,-.2],[.3,.45,.28,.06],[.38,.52,.32,-.04],[.5,.68,.42,-.05,.15],[.6,.78,.46,-.05,.25]])
HELD=dict(grip=np.array((-.012,.15,.057)),tip=np.array((-.012,.182,.068))) # ball centre, as in pitchgrow/release.js
def turn(k,a):
    m=np.eye(3);i,j=[(1,2),(2,0),(0,1)][k];m[i,i]=m[j,j]=np.cos(a);m[i,j]=-np.sin(a);m[j,i]=np.sin(a);return m
THUMB=np.array((.04803,.59799,-.80006)) # the thumb's last two joints fold about this line
def about(n,a):
    k=np.array([[0,-n[2],n[1]],[n[2],0,-n[0]],[-n[1],n[0],0]]);return np.eye(3)+np.sin(a)*k+(1-np.cos(a))*k@k
def bones(key): # turn and shift of the palm and of the 15 finger bones
    out=[(np.eye(3),np.zeros(3))]
    for f,bend_ in enumerate(BENDS[key]):
        a,b,c,o,l=(*bend_,0)[:5]
        j=HANDS['j'][f].astype(float);q=turn(2,-o)@turn(1,-l) if f else turn(1,-o)@turn(2,-a)@turn(0,l);at=j[0]
        for k,fold in enumerate((a if f else 0,b,c)):
            q=q@(turn(0,fold) if f else about(THUMB,fold));out.append((q,at-q@j[k]));at=at+q@(j[k+1]-j[k])
    return np.array([m for m,_ in out]),np.array([d for _,d in out])
def bent(v,w,key):
    m,d=bones(key);return np.einsum('ni,ijk,nk->nj',w,m,v)+w@d
def hand(p):
    v,t=bent(HANDS['v'].astype(float),HANDS['w'].astype(float),'loose'),HANDS['t'].astype(np.int32)
    q=p.reshape(-1,3);d=np.asarray(igl.signed_distance(q.astype(float),v,t,sign_type=igl.SIGNED_DISTANCE_TYPE_FAST_WINDING_NUMBER)[0]).reshape(p.shape[:-1])
    d=join(d,rod(p,(0,.018,0),(0,.05,.001),.0205,.022),.012)-.0008
    d=both(d,-(Y(p)-.0125),.003)
    return cut(d,ball(p,(0,0,0),.0215),.002)
add('handL',(-.1,.005,-.045),(.08,.225,.1),hand,4200,h=.0013,soft=.0011)
def poses(part): # the same hand with its fingers bent for every other pose: same triangles, so the page can move from one to the next
    v,t,w=bent(HANDS['v'].astype(float),HANDS['w'].astype(float),'loose'),HANDS['t'].astype(np.int32),HANDS['w'].astype(float)
    _,face,on=igl.point_mesh_squared_distance(part.v.astype(float),v,t);a,b,c=(v[t[face,i]] for i in range(3))
    n=np.cross(b-a,c-a);l=(n**2).sum(1);g=np.clip(np.stack([(np.cross(c-b,on-b)*n).sum(1)/l,(np.cross(a-c,on-c)*n).sum(1)/l],1),0,1);g=np.c_[g,1-g.sum(1)]
    mine=np.einsum('nk,nkj->nj',g,w[t[face]]);m,d=bones('loose')
    flat=np.einsum('nij,nj->ni',np.linalg.inv(np.einsum('ni,ijk->njk',mine,m)),part.v-mine@d)
    for key in('grip','tip','snap'):
        q=object.__new__(Part);q.name=key+'L';q.t=part.t;q.v=bent(flat,mine,key)
        if key in HELD: # skin gives way where it presses on the ball
            r=q.v-HELD[key];l=norm(r);q.v=np.where((l<.0368)[:,None],HELD[key]+r*(.0368/l)[:,None],q.v)
        e=np.zeros_like(q.v);a,b,c=(q.v[q.t[:,i]] for i in range(3));f=np.cross(b-a,c-a)
        for i in range(3):np.add.at(e,q.t[:,i],f)
        q.n=e/np.maximum(norm(e),1e-12)[:,None];yield q
for part in [p for p in P if p.name=='handL']:P.extend(poses(part))
# ---------------------------------------------------------------- glove for the left hand: thumb toward -x, pocket toward +z
def path(p,pts,ra,rb,k=.006):
    n=len(pts)-1;f=None
    for i in range(n):
        g=rod(p,pts[i],pts[i+1],ra+(rb-ra)*i/n,ra+(rb-ra)*(i+1)/n);f=g if f is None else np.minimum(f,g)
    return f
def curve(pts,n=9):
    pts=np.array(pts,float);t=np.linspace(0,1,len(pts));return PchipInterpolator(t,pts,axis=0)(np.linspace(0,1,n))
FING=[(-.043,-.05,.204,0),(-.009,-.014,.214,0),(.025,.022,.208,0),(.056,.055,.19,0)]
tipz=.066
def glove(p):
    body=oval(p,(.002,.078,-.004),(.074,.082,.034))
    body=join(body,rod(p,(-.045,.016,.012),(.05,.012,.012),.0225,.021),.014)
    f=body
    for x0,x1,yt,_ in FING:f=join(f,path(p,curve([(x0,.05,-.008),(x0+(x1-x0)*.4,.11,-.016),(x0+(x1-x0)*.8,.165,.004),(x1,yt,tipz)],14),.0235,.0215),.009)
    thumb=path(p,curve([(-.04,.022,.014),(-.086,.055,.022),(-.12,.108,.046),(-.124,.16,.08)]),.0245,.0205)
    f=join(f,thumb,.006)
    f=join(f,path(p,curve([(.055,.03,.012),(.072,.085,.016),(.074,.13,.03)]),.018,.012),.008)
    f=cut(f,oval(p,(-.016,.108,.076),(.076,.096,.072)),.012)
    # web: four bars across, two down, a lace along the top
    A=lambda t:np.array([-.118-.006*t,.092+.074*t,.034+.046*t]);B=lambda t:np.array([-.052-.002*t,.118+.09*t,-.004+.068*t]);w=None
    web=lambda a,b,r:rod(p,a,b,r)
    bars=[web(A(t)-[0,0,.004],B(t)-[0,0,.004],.0068) for t in(.0,.34,.67,1.)]
    down=[path(p,[A(t)*(1-s)+B(t)*s-[0,0,.004] for t in np.linspace(0,1,6)],.006,.006) for s in(.33,.67)]
    w=bars[0]
    for b in bars[1:]+down:w=join(w,b,.003)
    f=join(f,w,.004)
    # laces: tip to tip, and the heel
    tips=[np.array((x1,yt-.012,tipz-.006)) for _,x1,yt,_ in FING]
    lace=path(p,[B(1)-[0,.01,0]]+tips,.0032,.0032);f=join(f,lace,.002)
    for i,t in enumerate(tips):
        f=join(f,rod(p,t+[-.006,.006,.012],t+[.006,-.006,.013],.0026),.0015)
    for x in(-.036,-.012,.012,.036):f=join(f,rod(p,(x-.006,.005,.032),(x+.006,.018,.034),.0026),.0015)
    f=join(f,path(p,curve([(-.052,.04,-.03),(0,.044,-.043),(.05,.038,-.032)]),.0105,.0105),.003)                        # strap on the back
    f=cut(f,rod(p,(0,-.08,-.004),(0,.008,-.004),.031,.027),.004)
    return f
add('gloveL',(-.155,-.018,-.06),(.1,.255,.115),glove,9000,h=.0015)
if True:
    import json
    print([(p.name,len(p.v),len(p.t)) for p in P],sum(len(p.t) for p in P))
    
def shade(p):
    a=1-np.asarray(igl.ambient_occlusion(p.v.astype(float),p.t.astype(np.int32),(p.v+p.n*.0006).astype(float),p.n.astype(float),420)).ravel()
    e=np.unique(np.sort(np.concatenate([p.t[:,[0,1]],p.t[:,[1,2]],p.t[:,[2,0]]]),1),axis=0);d=np.bincount(e.ravel(),minlength=len(a))
    for _ in range(4):a=.5*a+.5*(np.bincount(e[:,0],a[e[:,1]],len(a))+np.bincount(e[:,1],a[e[:,0]],len(a)))/np.maximum(d,1)
    return np.clip(a,0,1)
for p in P:p.a=shade(p)
from pack import pack;pack(P,Path(__file__).parents[2]/'pitchgrow/toy/toy.bin')
