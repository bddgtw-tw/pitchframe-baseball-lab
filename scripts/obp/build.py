"""Build PitchGrow's pitching demos from the OpenBiomechanics dataset-v1 release.

  pip install numpy pandas ezc3d
  python3 scripts/obp/build.py DATA pitchgrow/obp

DATA holds the unpacked release: landmarks.csv, joint_angles.csv, force_plate.csv, c3d/,
and the repository's metadata.csv and poi_metrics.csv.

Joint centres are Driveline's own, only moved and re-axed (x to home plate, y up,
z to third base). The facing of head, chest, pelvis, hands and feet is measured from
the C3D markers, zeroed on each pitcher's standing trial. Nothing is smoothed.

Then run scripts/toy/axes.py, which adds the elbow and knee lines (`axis`) that the body needs.
Last, run motion.py, pick.py and thumbs.cjs (the short list the page shows).
"""
import json, sys, warnings
from pathlib import Path
import ezc3d, numpy as np, pandas as pd
warnings.filterwarnings('ignore')
SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
RATE = 360
EVENTS = ['pkh_time', 'fp_10_time', 'MER_time', 'BR_time']
ALL_EVENTS = ['pkh_time', 'fp_10_time', 'fp_100_time', 'MER_time', 'BR_time', 'MIR_time']
KEYS = [11, 13, 15, 19, 23, 25, 27, 31, 7, 12, 14, 16, 20, 24, 26, 28, 32, 8, 0]
LOOK = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]
PARTS = ['head', 'chest', 'pelvis', 'handL', 'handR', 'footL', 'footR']
CLUSTER = {'head': ['LFHD', 'RFHD', 'LBHD', 'RBHD'], 'chest': ['C7', 'T10', 'CLAV', 'STRN'],
           'pelvis': ['LASI', 'RASI', 'LPSI', 'RPSI'], 'footL': ['LHEE', 'LTOE', 'LANK', 'LMANK'],
           'footR': ['RHEE', 'RTOE', 'RANK', 'RMANK']}
# Arm slot bands on Driveline's arm_slot. They are ours, not an official grouping.
BANDS = [('3/4', 37, 47), ('高臂位', 50, 90), ('低臂位', 0, 31)]
COMPLETE = 1.0    # seconds recorded after release that show the whole finish
EXTRA = ['1562_1']    # lowest arm slot in the set; kept for variety in spite of its rank
METRICS = {'cog': 'cog_velo_pkh', 'stride': 'stride_length', 'sep': 'rotation_hip_shoulder_separation_fp',
           'layback': 'max_shoulder_external_rotation', 'elbow': 'elbow_flexion_mer',
           'trunk': 'torso_anterior_tilt_br', 'knee': 'lead_knee_extension_from_fp_to_br', 'mph': 'pitch_speed_mph'}

unit = lambda v: v / np.linalg.norm(v, axis=-1, keepdims=True)
norm = lambda v: np.linalg.norm(v, axis=-1)
axes = lambda p: np.stack([p[..., 0], p[..., 2], -p[..., 1]], -1)   # lab z-up to screen y-up
xyz = lambda g, n: g[[n + '_x', n + '_y', n + '_z']].to_numpy()

meta = pd.read_csv(SRC / 'metadata.csv').set_index('session_pitch')
poi = pd.read_csv(SRC / 'poi_metrics.csv').set_index('session_pitch')
landmarks = dict(tuple(pd.read_csv(SRC / 'landmarks.csv').groupby('session_pitch')))
force = dict(tuple(pd.read_csv(SRC / 'force_plate.csv').groupby('session_pitch')))


def markers(user, name):
    c = ezc3d.c3d(str(SRC / 'c3d' / f'{int(user):06d}' / name))
    points = c['data']['points'][:3].transpose(2, 1, 0)
    return dict(zip(c['parameters']['POINT']['LABELS']['value'], points.transpose(1, 0, 2)))


def quality(sp):
    """How steadily one pitch was tracked, from leg lift to just after release."""
    g, m = landmarks[sp], meta.loc[sp]
    e = g[ALL_EVENTS].iloc[0]
    if e.isna().any() or sp not in force:
        return None
    k = markers(m.user, m.filename_new)
    s = poi.loc[sp].p_throws
    lift, br = int(round(e.pkh_time * RATE)), int(round(e.BR_time * RATE))
    w = slice(max(lift - 20, 0), br + 20)
    spread = lambda v: float(np.ptp(np.percentile(v[w], [2.5, 97.5]))) * 1000
    bones = [('shoulder_jc', 'elbow_jc'), ('elbow_jc', 'wrist_jc'), ('rear_hip', 'rear_knee_jc'),
             ('rear_knee_jc', 'rear_ankle_jc'), ('lead_hip', 'lead_knee_jc'), ('lead_knee_jc', 'lead_ankle_jc'),
             ('glove_shoulder_jc', 'glove_elbow_jc'), ('glove_elbow_jc', 'glove_wrist_jc')]
    pairs = [('LFHD', 'RBHD'), ('LASI', 'RPSI'), (s + 'ELB', s + 'MELB'), (s + 'WRA', s + 'WRB'),
             ('LKNE', 'LMKNE'), ('RKNE', 'RMKNE'), ('LANK', 'LMANK'), ('RANK', 'RMANK')]
    if any(n not in k for p in pairs for n in p):
        return None
    f = force[sp].lead_force_z.to_numpy()
    start = int(e.pkh_time * 1080)
    touch = np.argmax(f[start:] > .1 * m.session_mass_kg * 9.81) + start
    return dict(sp=sp, user=int(m.user), hand=s, slot=poi.loc[sp].arm_slot,
                bone=max(spread(norm(xyz(g, a) - xyz(g, b))) for a, b in bones),
                rigid=max(float(np.nanstd(norm(k[a] - k[b])[w])) * 1000 for a, b in pairs),
                joint=spread(norm((k[s + 'ELB'] + k[s + 'MELB']) / 2 - xyz(g, 'elbow_jc'))),
                late=float(abs(touch / 1080 - e.fp_10_time)),
                after=float(g.time.iloc[-1] - e.BR_time),
                ok=abs(touch / 1080 - e.fp_10_time) <= .003 and e.pkh_time >= .3 and g.time.iloc[-1] - e.BR_time >= .15)


def choose():
    q = pd.DataFrame([r for r in map(quality, poi.index) if r])
    q['score'] = sum(q[c].rank(pct=True) for c in ('bone', 'rigid', 'joint')) / 3
    q = q.sort_values('score').reset_index(drop=True)
    q['rank'] = q.index + 1
    # Most recordings stop .2 s after release, in the middle of the follow-through. Only one runs on until the back
    # foot has stepped through and the arm hangs loose. It is the teaching pitch, though its tracking is mid-table;
    # its numbers must still be ordinary (inside the middle 80 % of all pitches).
    share = poi[[c for c in METRICS.values() if c != 'pitch_speed_mph'] + ['arm_slot']].rank(pct=True).loc[q.sp].to_numpy()
    q['usual'] = ((share >= .1) & (share <= .9)).all(1)
    best = q[q.ok & q.usual & (q.after >= COMPLETE)].head(1)
    chosen = [('學習示範', r) for r in best.to_dict('records')]
    for name, low, high in BANDS:   # better-tracked half, longest finish first
        band = q[q.ok & q.slot.ge(low) & q.slot.lt(high) & (q['rank'] <= len(q) / 2)]
        band = band.sort_values(['after', 'rank'], ascending=[False, True]).drop_duplicates('user')
        pick = band.head(3)
        for hand in 'LR':     # show both hands in every band
            if hand not in set(pick.hand):
                pick = pd.concat([pick.head(2), band[band.hand == hand].head(1)])
        chosen += [(name, r) for r in pick.to_dict('records')]
    chosen += [('低臂位', r) for r in q[q.sp.isin(EXTRA)].to_dict('records')]
    return chosen, q


def frame(x, y):
    """Rotation matrices whose x axis is kept and y axis squared up to it."""
    x = unit(x); y = unit(y - (y * x).sum(-1, keepdims=True) * x)
    return np.stack([x, y, np.cross(x, y)], -1)


def follow(rest, moving, neutral):
    """Kabsch fit of a rigid marker cluster to its standing shape. Returns facing and fit error (mm)."""
    a = rest - rest.mean(0); b = moving - moving.mean(1, keepdims=True)
    u, _, vt = np.linalg.svd(np.einsum('ij,tik->tjk', a, b))
    d = np.sign(np.linalg.det(u @ vt)); fix = np.ones((len(b), 3)); fix[:, 2] = d
    r = np.einsum('tji,tj,tkj->tik', vt, fix, u)
    error = norm(np.einsum('tij,nj->tni', r, a) - b) * 1000
    return r @ neutral, error


def quaternion(m):
    k = np.zeros((len(m), 4, 4)); t = m
    k[:, 0, 0] = t[:, 0, 0] - t[:, 1, 1] - t[:, 2, 2]; k[:, 1, 1] = t[:, 1, 1] - t[:, 0, 0] - t[:, 2, 2]
    k[:, 2, 2] = t[:, 2, 2] - t[:, 0, 0] - t[:, 1, 1]; k[:, 3, 3] = np.trace(t, axis1=1, axis2=2)
    k[:, 0, 1] = k[:, 1, 0] = t[:, 0, 1] + t[:, 1, 0]; k[:, 0, 2] = k[:, 2, 0] = t[:, 0, 2] + t[:, 2, 0]
    k[:, 1, 2] = k[:, 2, 1] = t[:, 1, 2] + t[:, 2, 1]; k[:, 0, 3] = k[:, 3, 0] = t[:, 2, 1] - t[:, 1, 2]
    k[:, 1, 3] = k[:, 3, 1] = t[:, 0, 2] - t[:, 2, 0]; k[:, 2, 3] = k[:, 3, 2] = t[:, 1, 0] - t[:, 0, 1]
    return np.linalg.eigh(k)[1][:, :, 3]


# Driveline's mound is a flat turf ramp. Three force plates are set into it and their corners are in every C3D:
# one under the rubber (level) and two under the landing foot. Rubber and ramp outline are not in the data; they were
# read off the release's force_plates.jpeg with the plate corners as scale (rubber came out .62 m wide, real .61).
BACK, FLAT, FRONT, RUBBER, MIDDLE = -.30, .154, 2.85, -.02, .30   # lab metres; MIDDLE is the screen z of the rubber


def deck(user, name, rear, lead):
    """Ramp profile [[x, y] back, end of the level part, front], set to the height of the two planted soles."""
    c = np.array(ezc3d.c3d(str(SRC / 'c3d' / f'{int(user):06d}' / name))['parameters']['FORCE_PLATFORM']['CORNERS']['value']).transpose(2, 1, 0)
    c = sorted(c, key=lambda q: q[:, 0].mean())
    front = np.concatenate(c[1:]).mean(0); high = c[0][:, 2].mean()
    slope = (front[2] - high) / (front[0] - FLAT)
    at = lambda x: high + slope * max(x - FLAT, 0)
    # Plates sit under ~13 mm of turf and the lab zero drifts between sessions, so the feet set the height.
    gaps = [rear[1] - at(rear[0]), lead[1] - at(lead[0])]; lift = np.mean(gaps)
    return dict(line=[[x, at(x) + lift] for x in (BACK, FLAT, FRONT)], rubber=RUBBER,
                slope=round(float(np.degrees(np.arctan(-slope))), 1),
                plates=[[q[:, 0].min(), q[:, 0].max(), -q[:, 1].max(), -q[:, 1].min()] for q in c]), abs(gaps[0] - lift) * 1000


def export(sp):
    g, m, p = landmarks[sp], meta.loc[sp], poi.loc[sp]
    e = g[ALL_EVENTS].iloc[0]
    k = {n: axes(v) for n, v in markers(m.user, m.filename_new).items()}
    still = {n: np.nanmedian(axes(v), 0) for n, v in markers(m.user, m.modelname_new).items()}
    t = 1 if p.p_throws == 'R' else 0
    joints = {}
    for base, name in [(11, 'shoulder_jc'), (13, 'elbow_jc'), (15, 'wrist_jc'), (19, 'hand_jc')]:
        joints[base + t], joints[base + 1 - t] = xyz(g, name), xyz(g, 'glove_' + name)
    for base, name in [(23, 'hip'), (25, 'knee_jc'), (27, 'ankle_jc')]:
        joints[base + t], joints[base + 1 - t] = xyz(g, 'rear_' + name), xyz(g, 'lead_' + name)
    joints = {i: axes(v) for i, v in joints.items()}
    joints |= {31: k['LTOE'], 32: k['RTOE'], 7: (k['LFHD'] + k['LBHD']) / 2, 8: (k['RFHD'] + k['RBHD']) / 2,
               0: (k['LFHD'] + k['RFHD']) / 2}

    # Standing trial: level hips give body-left, feet flat on the floor.
    up = np.array([0, 1., 0]); flat = lambda v: unit(v - v @ up * up)
    level = lambda left: frame(flat(left), up)
    neutral = {n: level(still['LASI'] - still['RASI']) for n in ('head', 'chest', 'pelvis')}
    for side in 'LR':
        neutral['foot' + side] = level(np.cross(up, flat(still[side + 'TOE'] - still[side + 'HEE'])))
    turn, fit = {}, {}
    for name, ns in CLUSTER.items():
        turn[name], fit[name] = follow(np.stack([still[n] for n in ns]), np.stack([k[n] for n in ns], 1), neutral[name])
    for i, side in enumerate('LR'):
        along = joints[19 + i] - joints[15 + i]
        thumb = (k[side + 'WRA'] - k[side + 'WRB']) * (1 if side == 'R' else -1)
        y = unit(along); x = unit(thumb - (thumb * y).sum(-1, keepdims=True) * y)
        turn['hand' + side] = np.stack([x, y, np.cross(x, y)], -1)

    tick = lambda s: int(round(s * RATE)); n = len(g)
    fp, br = tick(e.fp_10_time), tick(e.BR_time)
    ticks = sorted(set(range(0, n, 4)) | set(range(max(fp - 12, 0), min(br + 37, n))) |
                   {tick(e[c]) for c in EVENTS} | {n - 1})
    everything = np.stack([joints[i] for i in KEYS], 1)
    low = everything[ticks].reshape(-1, 3)
    shift = np.array([-(low[:, 0].min() + low[:, 0].max()) / 2, -1, -(low[:, 2].min() + low[:, 2].max()) / 2])
    data = np.rint((everything[ticks] + shift) * 1000).astype(int)

    # Body widths: marker to marker, less one 14 mm marker.
    gap = lambda a, b: float(norm(still[a] - still[b])) - .014
    both = lambda a, b: (gap('L' + a, 'L' + b) + gap('R' + a, 'R' + b)) / 2
    middle = (joints[11] + joints[12]) / 2
    collar = np.einsum('tji,tj->ti', turn['chest'], (k['C7'] + k['CLAV']) / 2 - middle)
    ankle = [float((still[s + 'ANK'] + still[s + 'MANK'])[1] / 2) for s in 'LR']
    ankle = [a if .07 <= a <= .11 else .088 for a in ankle]
    body = dict(height=m.session_height_m, mass=m.session_mass_kg, knee=both('KNE', 'MKNE'), ankle=both('ANK', 'MANK'),
                elbow=both('ELB', 'MELB'), wrist=both('WRA', 'WRB'), head=gap('LFHD', 'RFHD'), chest=gap('T10', 'STRN'),
                shoe=float(norm(still['LTOE'] - still['LHEE'])), soleL=ankle[0], soleR=ankle[1])
    body = {a: round(float(b), 3) for a, b in body.items()} | {'collar': np.median(collar, 0).round(3).tolist()}

    # Ground under each planted foot. The lab has a sloped mound, so the two differ.
    def sole(i, a, b):
        j = joints[27 + i][a:b]; return np.median(j, 0) - [0, ankle[i], 0]
    rear, lead = sole(t, 0, max(8, tick(e.pkh_time) // 2)), sole(1 - t, tick(e.fp_100_time), br)
    mound, gap_mm = deck(m.user, m.filename_new, rear, lead)
    foot = sole(1 - t, tick(e[EVENTS[2]]), br + 1)   # the front foot must also stand on the ramp while the ball is thrown
    gap_mm = max(gap_mm, abs(foot[1] - np.interp(foot[0], *np.array(mound['line']).T)) * 1000)
    mound = dict(line=(np.array(mound['line']) + shift[:2]).round(3).tolist(), rubber=round(mound['rubber'] + shift[0], 3),
                 middle=round(MIDDLE + shift[2], 3), slope=mound['slope'],
                 plates=[np.round(np.array(b) + shift[[0, 0, 2, 2]], 3).tolist() for b in mound['plates']])
    # Aim point of the pitch: centre of the zone, .75 m over the level ground, straight out from the rubber.
    plate = [round(mound['rubber'] + 18.44, 3), round(mound['line'][2][1] + .75, 3), mound['middle']]
    quats = np.stack([quaternion(turn[q])[ticks] for q in PARTS], 1)
    # q and -q are the same turn: keep to one side from frame to frame, so the changes stay small.
    quats *= np.cumprod(np.concatenate([np.ones((1, len(PARTS))), np.where((quats[1:] * quats[:-1]).sum(-1) < 0, -1, 1)]), 0)[:, :, None]
    if not (np.isfinite(quats).all() and np.isfinite(everything[ticks]).all() and gap_mm <= 25):   # also catches a missing gap
        raise ValueError('markers missing, or feet do not fit the mound')
    palm = turn['handR' if p.p_throws == 'R' else 'handL'][tick(e.BR_time)][0, 2]
    if palm < .2:   # two recordings show the palm facing second base at release: hand markers swapped
        raise ValueError(f'palm {palm:.2f} at release')
    out = dict(keys=KEYS, ticks=ticks, xyz=steps(data), parts=PARTS, turn=steps(np.rint(quats * 1000).astype(int)),
               body=body, mound=mound, plate=plate)
    (OUT / f'{sp}.json').write_text(json.dumps(out, separators=(',', ':'), allow_nan=False))

    truth = everything[ticks] + shift
    err = norm(data / 1000 - truth) * 1000
    q = np.rint(quats * 1000); qe = np.degrees(2 * np.arccos(np.clip(np.abs((unit(q) * quats).sum(-1)), 0, 1)))
    report = dict(sp=sp, frames=len(ticks), slope=mound['slope'], foot_gap_mm=gap_mm, joint_mean=err.mean(), joint_max=err.max(), turn_max=qe.max(),
                  event_ms=max(abs(ticks[ticks.index(tick(e[c]))] / RATE - e[c]) for c in EVENTS) * 1000,
                  **{'fit_' + a: float(np.median(b[max(tick(e.pkh_time) - 20, 0):br + 20])) for a, b in fit.items()})
    # Outline at release seen from home plate, in cm around the hips: the picture of the pitch in the filter.
    pose = everything[tick(e.BR_time)] * 100; hips = (pose[KEYS.index(23)] + pose[KEYS.index(24)]) / 2
    look = [int(round(v)) for i in LOOK for v in (-(pose[KEYS.index(i)] - hips)[2], (pose[KEYS.index(i)] - hips)[1])]
    # Forward lean from hips to shoulders, as drawn on the body. Driveline's own trunk angle is that of a chest frame
    # and can differ from what the picture shows by 20 degrees.
    lean = (pose[KEYS.index(11)] + pose[KEYS.index(12)]) / 2 - hips
    return [ticks.index(tick(e[c])) for c in EVENTS], look, round(float(np.degrees(np.arctan2(lean[0], lean[1]))), 1), report


def steps(a):
    """First frame, then the change from frame to frame: half the size of the plain numbers."""
    return np.concatenate([a[:1], np.diff(a, axis=0)]).tolist()


OUT.mkdir(exist_ok=True)
chosen, ranked = choose()
shelf = {r['sp']: band for band, r in chosen}      # the short list; every other ranked pitch is in the filter only
index, reports, failed = [], [], []
for r in ranked.to_dict('records'):
    sp = r['sp']
    try:
        events, look, lean, report = export(sp)
    except Exception as why:
        failed.append((sp, repr(why))); continue
    reports.append(report)
    m, p = meta.loc[sp], poi.loc[sp]
    index.append(dict(id=sp, group=shelf.get(sp), user=int(m.user), age=round(float(m.age_yrs), 1), hand='右' if p.p_throws == 'R' else '左',
                      level=m.playing_level, cm=round(m.session_height_m * 100), kg=round(m.session_mass_kg),
                      speed=float(p.pitch_speed_mph), angle=round(float(p.arm_slot), 1), rank=int(r['rank']), after=round(r['after'], 2),
                      late=round(r['late'] * 1000), events=events, look=look,
                      metrics={a: round(float(p[c]) * (100 if a == 'stride' else 1), 2 if a == 'cog' else 1) for a, c in METRICS.items()} | dict(trunk=lean)))
order = list(shelf); index.sort(key=lambda q: (order.index(q['id']) if q['id'] in shelf else len(order), q['rank']))
norms = {a: [round(float(v) * (100 if a == 'stride' else 1), 2 if a == 'cog' else 1) for v in poi[c].quantile([.25, .75])] for a, c in METRICS.items()}
norms['trunk'] = np.quantile([q['metrics']['trunk'] for q in index], [.25, .75]).round(1).tolist()
(OUT / 'index.json').write_text(json.dumps(dict(ranked=len(ranked), total=len(poi), norms=norms, pitches=index), ensure_ascii=False, separators=(',', ':')))
report = pd.DataFrame(reports); report.to_csv(OUT.parent / 'obp-report.csv', index=False) if len(sys.argv) > 3 else None
print(report.describe().loc[['50%', 'max']].round(3).T.to_string()); print('failed', failed)
