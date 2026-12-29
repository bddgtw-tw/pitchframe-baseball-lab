"""Build PitchGrow's faceless youth mannequin (GLB) from signed distance fields.

  pip install numpy scipy scikit-image fast-simplification
  python3 scripts/mannequin/build.py pitchgrow/

Every part is rigid and lives in its own joint frame: origin at the joint,
+x = athlete's left, +y = up, +z = forward, limbs hang along -y. Units: metres.
Right-side parts are exact mirrors of the left. No external art is used.
"""
import json, struct, sys
import numpy as np
from scipy.interpolate import PchipInterpolator
from skimage.measure import marching_cubes
import fast_simplification

# Joint offsets for a ~1.45 m, 6.8-heads youth body. Parents come first.
UPPER, FORE, THIGH, SHANK = .262, .222, .352, .350
JOINTS = {
    'pelvis': (None, (0, .775, 0)),
    'abdomen': ('pelvis', (0, .100, .002)),
    'chest': ('abdomen', (0, .105, -.002)),
    'neck': ('chest', (0, .240, -.012)),
    'head': ('neck', (0, .068, .010)),
    'upperArm': ('chest', (.152, .205, -.004)),
    'foreArm': ('upperArm', (0, -UPPER, 0)),
    'hand': ('foreArm', (0, -FORE, 0)),
    'thigh': ('pelvis', (.083, 0, 0)),
    'shank': ('thigh', (0, -THIGH, 0)),
    'foot': ('shank', (0, -SHANK, 0)),
}
PAIRED = {'upperArm', 'foreArm', 'hand', 'thigh', 'shank', 'foot'}


def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def ball(p, c, r):
    return np.linalg.norm(p - np.array(c), axis=-1) - r


def egg(p, c, r, rot=None):
    q = p - np.array(c)
    if rot is not None:
        q = q @ rot
    r = np.array(r)
    k0 = np.linalg.norm(q / r, axis=-1)
    k1 = np.linalg.norm(q / r ** 2, axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-9)


def cone(p, a, b, ra, rb, flat=1):
    """Capsule with changing radius; flat < 1 thins it front to back."""
    p = p.copy(); a = np.array(a, float); b = np.array(b, float)
    for v in (p, a, b):
        v[..., 2] /= flat
    d = b - a
    h = np.clip(((p - a) @ d) / (d @ d), 0, 1)
    return (np.linalg.norm(p - a - h[..., None] * d, axis=-1) - (ra + (rb - ra) * h)) * flat


def loft(p, rows, n=2.0, cap=.012):
    """Sweep a superellipse along y. rows: y, half width, half depth, cx, cz."""
    rows = np.array(sorted(rows), float)
    f = PchipInterpolator(rows[:, 0], rows[:, 1:], axis=0)
    y = np.clip(p[..., 1], rows[0, 0], rows[-1, 0])
    w, d, cx, cz = np.moveaxis(f(y), -1, 0)
    u, v = np.abs(p[..., 0] - cx) / w, np.abs(p[..., 2] - cz) / d
    side = ((u ** n + v ** n) ** (1 / n) - 1) * np.minimum(w, d)
    side = smax(side, p[..., 1] - rows[-1, 0], cap)
    return smax(side, rows[0, 0] - p[..., 1], cap)


def tilt(x=0, y=0, z=0):
    x, y, z = np.radians([x, y, z])
    X = np.array([[1, 0, 0], [0, np.cos(x), -np.sin(x)], [0, np.sin(x), np.cos(x)]])
    Y = np.array([[np.cos(y), 0, np.sin(y)], [0, 1, 0], [-np.sin(y), 0, np.cos(y)]])
    Z = np.array([[np.cos(z), -np.sin(z), 0], [np.sin(z), np.cos(z), 0], [0, 0, 1]])
    return Z @ Y @ X


def socket(s, p, c, r):
    return smax(s, -ball(p, c, r + .0025), .005)


def sides(p):
    q = p.copy(); q[..., 0] = np.abs(q[..., 0])
    return q


def groove(s, p, line, face, depth=.004, width=.006):
    """Press a soft line (x, y points) into the front (face=1) or back (face=-1)."""
    q, best = p[..., :2], np.inf
    for a, b in zip(line, line[1:]):
        a, b = np.array(a, float), np.array(b, float); d = b - a
        h = np.clip(((q - a) @ d) / (d @ d), 0, 1)
        best = np.minimum(best, np.linalg.norm(q - a - h[..., None] * d, axis=-1))
    return s + depth * np.exp(-(best / width) ** 2) * np.clip(p[..., 2] * face / .025, 0, 1)


# ---- parts: each returns the shell SDF; `m` turns on muscle relief ---------
def pelvis(p, m):
    q = sides(p)
    s = loft(p, [(-.066, .056, .056, 0, -.006), (-.038, .096, .076, 0, -.008), (0, .124, .087, 0, -.010),
                 (.045, .119, .080, 0, -.006), (.092, .104, .069, 0, 0)], 2.3, .024)
    if m:
        s = groove(s, q, [(.112, .060), (.075, .020), (.045, -.030)], 1)
        s = groove(s, q, [(.0, .092), (.0, .045)], -1)
    return smax(s, -ball(q, (.083, -.004, 0), .0625), .010)


def abdomen(p, m):
    q = sides(p)
    s = loft(p, [(-.045, .088, .058, 0, 0), (0, .099, .067, 0, 0), (.05, .097, .066, 0, 0),
                 (.10, .102, .068, 0, 0), (.135, .09, .058, 0, 0)], 2.2, .03)
    if m:
        s = groove(s, q, [(0, -.05), (0, .14)], 1)
        s = groove(s, q, [(.040, -.05), (.049, .04), (.052, .14)], 1, .005, .007)
        for y in (.022, .064):
            s = groove(s, q, [(0, y), (.047, y + .004)], 1, .003)
        s = groove(s, q, [(0, -.05), (0, .14)], -1, .006, .009)
        s = groove(s, q, [(.042, -.05), (.046, .14)], -1, .003, .008)
    return s


def chest(p, m):
    q = sides(p)
    s = loft(p, [(-.022, .086, .058, 0, 0), (.02, .108, .073, 0, 0), (.08, .124, .083, 0, .001),
                 (.14, .131, .083, 0, 0), (.19, .118, .066, 0, -.006), (.232, .07, .043, 0, -.012)], 2.3, .03)
    s = smin(s, cone(q, (.0, .205, -.008), (.128, .203, -.006), .044, .036), .035)     # shoulder girdle
    s = smin(s, cone(q, (.030, .245, -.016), (.105, .214, -.012), .022, .024), .03)    # trapezius slope
    s = smin(s, egg(p, (0, .125, .034), (.108, .085, .053)), .035)                 # one flat rib plane
    s = smin(s, egg(q, (.066, .150, -.050), (.056, .072, .035)), .035)                 # shoulder blades
    if m:
        s = groove(s, q, [(0, .205), (0, .03)], 1, .004, .007)
        s = groove(s, q, [(0, .108), (.045, .100), (.088, .112), (.122, .150)], 1, .005, .007)
        s = groove(s, q, [(.012, .205), (.070, .204), (.120, .212)], 1, .004)
        s = groove(s, q, [(0, .070), (.040, .055), (.066, .010), (.070, -.02)], 1, .004)
        s = groove(s, q, [(0, .235), (0, -.03)], -1, .007, .010)
        s = groove(s, q, [(.034, .205), (.030, .150), (.060, .105), (.112, .125)], -1, .005, .008)
        s = groove(s, q, [(.020, -.02), (.060, .040), (.100, .070)], -1, .004, .008)
    return socket(s, q, (.152, .205, -.004), .042)


def neck(p, m):
    s = loft(p, [(-.03, .050, .044, 0, 0), (0, .043, .041, 0, 0), (.04, .039, .040, 0, .006), (.085, .040, .041, 0, .010)], 2, .012)
    if m:
        q = sides(p)
        s = smin(s, cone(q, (.008, -.018, .038), (.030, .050, .004), .009, .009), .008)
    return s


def head(p, m):
    """Plain egg with a jaw and ears: enough to read the facing, no facial features."""
    q = sides(p)
    s = egg(p, (0, .100, -.012), (.073, .083, .090))
    s = smin(s, loft(p, [(-.010, .033, .024, 0, .040), (.010, .046, .044, 0, .029), (.045, .058, .062, 0, .017),
                         (.090, .066, .073, 0, .006), (.130, .058, .066, 0, .000)], 2.25, .024), .045)
    return smin(s, egg(q, (.071, .066, -.012), (.008, .023, .015)), .009)


def upperArm(p, m):
    s = loft(p, [(-.238, .029, .031, 0, 0), (-.205, .033, .034, 0, 0), (-.14, .036, .040, 0, .002),
                 (-.08, .037, .041, 0, 0), (-.030, .037, .040, 0, 0)], 2, .012)
    s = smin(s, egg(p, (.005, -.014, 0), (.047, .064, .050)), .02)                     # deltoid cap
    if m:
        s = smin(s, egg(p, (.012, -.030, .022), (.028, .062, .026), tilt(x=8)), .005)
        s = smin(s, egg(p, (.012, -.030, -.023), (.028, .060, .026), tilt(x=-8)), .005)
        s = smin(s, egg(p, (.022, -.034, 0), (.026, .066, .024)), .005)
        s = smin(s, egg(p, (-.002, -.145, .021), (.026, .066, .025)), .006)
        s = smin(s, egg(p, (.013, -.125, -.020), (.021, .070, .024)), .006)
        s = smin(s, egg(p, (-.013, -.130, -.021), (.020, .072, .023)), .006)
    s = smax(s, -egg(p, (-.082, -.03, 0), (.052, .075, .09)), .012)
    return socket(s, p, (0, -UPPER, 0), .032)


def foreArm(p, m):
    s = loft(p, [(-.204, .0225, .0185, 0, 0), (-.165, .0245, .021, 0, 0), (-.10, .032, .029, .001, 0),
                 (-.055, .037, .034, .002, 0), (-.022, .034, .033, 0, 0)], 2.1, .010)
    if m:
        s = smin(s, egg(p, (.019, -.066, .010), (.019, .062, .023), tilt(z=5)), .005)
        s = smin(s, egg(p, (-.015, -.075, .013), (.020, .066, .020), tilt(z=-4)), .005)
        s = smin(s, egg(p, (.004, -.080, -.018), (.020, .066, .016)), .005)
    return socket(s, p, (0, 0, 0), .032)


def hand(p, m):
    """Relaxed mitten: palm faces -x (toward the thigh), thumb forward."""
    s = loft(p, [(-.076, .0115, .034, -.002, .001), (-.050, .0135, .035, 0, .001), (-.018, .0135, .026, 0, 0)], 2.6, .010)
    for z, l in ((.0265, .054), (.0095, .062), (-.0075, .058), (-.0235, .046)):
        k = np.array([-.003, -.072, z]); mid = k + [-.005, -l * .5, 0]; tip = k + [-.016, -l * .93, 0]
        s = smin(s, smin(cone(p, k, mid, .0088, .0082), cone(p, mid, tip, .0082, .0070), .003), .0035)
    s = smin(s, smin(cone(p, (-.003, -.026, .020), (-.010, -.056, .043), .0125, .0100),
                     cone(p, (-.010, -.056, .043), (-.014, -.080, .049), .0100, .0080), .004), .008)
    return socket(s, p, (0, 0, 0), .0205)


def thigh(p, m):
    s = loft(p, [(-.322, .043, .044, 0, .003), (-.28, .046, .048, 0, .003), (-.19, .057, .062, -.001, .002),
                 (-.09, .067, .073, -.002, -.001), (-.03, .066, .072, 0, -.002), (.012, .056, .062, .006, -.002)], 2.1, .03)
    if m:
        s = smin(s, egg(p, (.004, -.170, .042), (.028, .130, .026)), .006)
        s = smin(s, egg(p, (.036, -.195, .020), (.026, .120, .034)), .006)
        s = smin(s, egg(p, (-.031, -.265, .025), (.021, .052, .026), tilt(z=8)), .006)
        s = smin(s, egg(p, (.022, -.190, -.036), (.025, .125, .028)), .006)
        s = smin(s, egg(p, (-.022, -.185, -.036), (.025, .125, .028)), .006)
        s = smin(s, cone(p, (.040, .0, .046), (-.036, -.23, .022), .010, .009), .007)
    return socket(s, p, (0, -THIGH, 0), .043)


def shank(p, m):
    s = loft(p, [(-.322, .0265, .029, 0, -.004), (-.27, .028, .031, 0, -.005), (-.18, .038, .042, 0, -.009),
                 (-.105, .047, .052, 0, -.012), (-.05, .044, .047, 0, -.005), (-.026, .041, .043, 0, 0)], 2.05, .012)
    if m:
        s = smin(s, egg(p, (-.020, -.110, -.036), (.024, .076, .028)), .005)
        s = smin(s, egg(p, (.020, -.100, -.035), (.023, .068, .027)), .005)
        s = smin(s, egg(p, (.016, -.140, .018), (.018, .100, .020)), .006)
        s = smin(s, cone(p, (0, -.19, -.036), (0, -.32, -.030), .010, .008), .008)
    s = smin(s, egg(p, (0, -.036, .034), (.024, .024, .013)), .012)                    # shin plate below the knee
    return socket(s, p, (0, 0, 0), .043)


def foot(p, m):
    s = cone(p, (0, -.040, -.030), (.002, -.050, .080), .029, .022)
    s = smin(s, egg(p, (0, -.018, .012), (.030, .038, .044)), .02)
    s = smin(s, egg(p, (.003, -.056, .098), (.041, .019, .052)), .025)                 # forefoot
    s = smin(s, egg(p, (0, -.045, -.038), (.029, .028, .028)), .015)                   # heel
    s = smax(s, -.068 - p[..., 1], .008)
    return socket(s, p, (0, 0, 0), .029)


# joint spheres: part that carries it, centre, radius
BALLS = {'upperArm': ((-.008, 0, 0), .039), 'foreArm': ((0, 0, 0), .032), 'hand': ((0, 0, 0), .0205),
         'thigh': ((0, -.004, 0), .060), 'shank': ((0, 0, 0), .043), 'foot': ((0, 0, 0), .029)}
SHELLS = dict(pelvis=(pelvis, 2600), abdomen=(abdomen, 1100), chest=(chest, 2700), neck=(neck, 500), head=(head, 2200),
              upperArm=(upperArm, 1000), foreArm=(foreArm, 800), hand=(hand, 1500), thigh=(thigh, 1200), shank=(shank, 1100), foot=(foot, 900))
BOX = dict(pelvis=(.16, -.10, .13, .13), abdomen=(.14, -.08, .17, .11), chest=(.20, -.06, .30, .13), neck=(.08, -.05, .11, .08),
           head=(.10, -.04, .20, .13), upperArm=(.08, -.26, .07, .09), foreArm=(.07, -.23, .01, .07), hand=(.05, -.15, .01, .08),
           thigh=(.10, -.35, .05, .10), shank=(.08, -.35, .02, .09), foot=(.07, -.09, .04, .17))


def mesh(fn, box, tris, step):
    w, lo, hi, d = box
    axes = [np.arange(a, b + step, step) for a, b in ((-w, w), (lo, hi), (-d, d))]
    grid = np.stack(np.meshgrid(*axes, indexing='ij'), -1)
    v, f, _, _ = marching_cubes(fn(grid), 0, spacing=(step,) * 3)
    v = v + [a[0] for a in axes]
    v, f = fast_simplification.simplify(v.astype('f4'), f.astype('i4'), target_count=min(tris, len(f) - 1))
    e = 4e-4
    n = np.stack([fn(v + np.eye(3)[i] * e) - fn(v - np.eye(3)[i] * e) for i in range(3)], -1)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    face = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    if (face * n[f].mean(1)).sum() < 0:
        f = f[:, ::-1]
    return v.astype('f4'), n.astype('f4'), f


def sphere(c, r, nu=24, nv=14):
    t, u = np.meshgrid(np.linspace(0, np.pi, nv + 1), np.linspace(0, 2 * np.pi, nu + 1), indexing='ij')
    n = np.stack([np.sin(t) * np.cos(u), np.cos(t), np.sin(t) * np.sin(u)], -1).reshape(-1, 3)
    a = (np.arange(nv)[:, None] * (nu + 1) + np.arange(nu)).ravel(); b = a + nu + 1
    f = np.concatenate([np.stack([a, a + 1, b], 1), np.stack([a + 1, b + 1, b], 1)])
    f = f[(np.linalg.norm(np.cross(n[f[:, 1]] - n[f[:, 0]], n[f[:, 2]] - n[f[:, 0]]), axis=1) > 1e-9)]
    return (n * r + c).astype('f4'), n.astype('f4'), f


def build(path, muscle, step=.003, detail=1):
    blob, views, acc, meshes, nodes = bytearray(), [], [], [], []
    def push(a, target, kind, comp):
        while len(blob) % 4: blob.append(0)
        views.append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, target=target)); blob.extend(a.tobytes())
        x = dict(bufferView=len(views) - 1, componentType=comp, count=len(a), type=kind)
        if target == 34962: x.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        acc.append(x); return len(acc) - 1
    def prim(g, mat, mirror):
        v, n, f = g
        if mirror:
            v, n, f = v * np.float32([-1, 1, 1]), n * np.float32([-1, 1, 1]), f[:, ::-1]
        return dict(attributes=dict(POSITION=push(v, 34962, 'VEC3', 5126), NORMAL=push(n, 34962, 'VEC3', 5126)),
                    indices=push(np.ascontiguousarray(f).astype('u2').ravel(), 34963, 'SCALAR', 5123), material=mat)
    index, total = {}, 0
    for name, (parent, off) in JOINTS.items():
        fn, tris = SHELLS[name]
        shell = mesh(lambda p: fn(p, muscle), BOX[name], int(tris * detail), step)
        joint = sphere(*BALLS[name]) if name in BALLS else None
        for side in (('L', 'R') if name in PAIRED else ('',)):
            r = side == 'R'
            prims = [prim(shell, 1 if name in ('neck', 'abdomen') and not muscle else 0, r)]
            total += len(shell[2])
            if joint: prims.append(prim(joint, 3 if r else 2, r)); total += len(joint[2])
            meshes.append(dict(name=name + side, primitives=prims))
            nodes.append(dict(name=name + side, mesh=len(meshes) - 1, translation=[-off[0] if r else off[0], *off[1:]]))
            index[name + side] = len(nodes) - 1
            if parent:
                nodes[index.get(parent + side, index.get(parent))].setdefault('children', []).append(len(nodes) - 1)
    def mat(name, c, rough): return dict(name=name, pbrMetallicRoughness=dict(baseColorFactor=[*[(x / 255) ** 2.2 for x in c], 1], metallicFactor=0, roughnessFactor=rough))
    doc = dict(asset=dict(version='2.0', generator='PitchGrow mannequin'), scene=0, scenes=[dict(nodes=[0])], nodes=nodes, meshes=meshes,
               materials=[mat('shell', (222, 228, 236), .55), mat('core', (92, 108, 132), .6), mat('jointL', (56, 185, 250), .4), mat('jointR', (255, 147, 56), .4)],
               accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(blob))])
    js = json.dumps(doc, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); blob += b'\0' * (-len(blob) % 4)
    with open(path, 'wb') as o:
        o.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(blob)))
        o.write(struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
    print(path, total, 'triangles', (28 + len(js) + len(blob)) // 1024, 'KB')


if __name__ == '__main__':
    out = sys.argv[1].rstrip('/')
    build(out + '/mannequin.glb', False)
    if '--muscle' in sys.argv: build(out + '/mannequin-muscle.glb', True, .0025, 2.6)
