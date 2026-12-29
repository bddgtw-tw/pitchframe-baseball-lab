"""Centre of mass and turning speeds for each pitch in pitchgrow/obp, sampled at the same moments.

    python motion.py <folder with the dataset, see build.py> ../../pitchgrow/obp

The centre of mass is Driveline's own (a body-segment model, landmarks.csv). Speeds are differences between 360 Hz
frames; their peaks are checked against the published ones in poi_metrics.csv.
"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

SRC, OUT, RATE = Path(sys.argv[1]), Path(sys.argv[2]), 360
axes = lambda p: np.stack([p[..., 0], p[..., 2], -p[..., 1]], -1)   # as in build.py
xyz = lambda g, n: g[[n + '_x', n + '_y', n + '_z']].to_numpy()
poi = pd.read_csv(SRC / 'poi_metrics.csv').set_index('session_pitch')
points = ['centerofmass', 'rear_hip', 'lead_hip']
marks = dict(tuple(pd.read_csv(SRC / 'landmarks.csv', usecols=['session_pitch'] + [p + '_' + a for p in points for a in 'xyz']).groupby('session_pitch')))
turns = ['pelvis_angle', 'torso_angle', 'elbow_angle', 'shoulder_angle']
angles = dict(tuple(pd.read_csv(SRC / 'joint_angles.csv', usecols=['session_pitch'] + [p + '_' + a for p in turns for a in 'xyz']).groupby('session_pitch')))
PEAKS = ['max_pelvis_rotational_velo', 'max_torso_rotational_velo', 'max_elbow_extension_velo', 'max_shoulder_internal_rotational_velo']


def about_spine(a):
    """Turning speed of a segment about its own long axis, from Driveline's x, y, z angles (applied in that order)."""
    a = np.unwrap(np.radians(a), axis=0); v = np.gradient(a, 1 / RATE, axis=0)
    # Rate about the segment's own z axis for R = Rz Ry Rx.
    x, y = a[:, 0], a[:, 1]
    return np.degrees(-np.sin(x) * v[:, 1] + np.cos(y) * np.cos(x) * v[:, 2])


(OUT / 'motion').mkdir(exist_ok=True)
index = json.loads((OUT / 'index.json').read_text()); check = []
for pitch in index['pitches']:
    sp = pitch['id']; data = json.loads((OUT / f'{sp}.json').read_text()); g, a, ticks = marks[sp], angles[sp], data['ticks']
    mass = axes(xyz(g, 'centerofmass'))
    hips = [np.array(data['xyz'][0][data['keys'].index(k)]) / 1000 for k in (23, 24)]
    shift = np.mean(hips, 0) - (axes(xyz(g, 'rear_hip')) + axes(xyz(g, 'lead_hip')))[ticks[0]] / 2
    pace = np.gradient(mass, 1 / RATE, axis=0)
    spin = np.stack([about_spine(xyz(a, 'pelvis_angle')), about_spine(xyz(a, 'torso_angle')),
                     -np.gradient(a.elbow_angle_x.to_numpy(), 1 / RATE), -np.gradient(a.shoulder_angle_z.to_numpy(), 1 / RATE)], 1)
    br = ticks[pitch['events'][3]]; p = poi.loc[sp]
    check.append([pace[:, 0].max() - p.max_cog_velo_x, pace[ticks[pitch['events'][0]], 0] - p.cog_velo_pkh, *(np.nanmax(spin[:, :], 0) / p[PEAKS].to_numpy(float))])
    whole = lambda v, k: np.rint(v[ticks] * k).astype(int).tolist()
    if not (np.isfinite(mass[ticks]).all() and np.isfinite(spin[ticks]).all()):
        print('missing', sp); spin = np.nan_to_num(spin)
    (OUT / 'motion' / f'{sp}.json').write_text(json.dumps(dict(mass=whole(mass + shift, 1000), pace=whole(pace[:, :2], 100), spin=whole(spin, 1)), separators=(',', ':'), allow_nan=False))
check = pd.DataFrame(check, columns=['cog max m/s off', 'cog at leg lift off', 'pelvis x', 'torso x', 'elbow x', 'shoulder x'])
print(check.quantile([0, .05, .5, .95, 1]).round(3).to_string())
