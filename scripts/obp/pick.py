"""The short list shown in PitchGrow: writes pitchgrow/obp/picks.json. Run after build.py and motion.py.

  python3 scripts/obp/pick.py DATA pitchgrow/obp

Driveline does not say which pitch is "most correct", so these rules are ours. A pitch is on the list when
  1. it was tracked more steadily than half of all pitches (index.json `rank`),
  2. the pelvis reaches its top turning speed 1 to 21 frames (at 360 Hz) before the trunk; elbow after trunk and
     shoulder after elbow hold for every pitch, so they decide nothing,
  3. at least six of seven posture figures lie in the middle 80 % of the pitchers, one vote each,
  4. elbow and shoulder torque are both lower than half of all pitches after allowing for mass, height and speed.
One pitch per pitcher: the one recorded longest after release. The only pitch with a whole finish does not pass
(its arm load is high), so it stands apart.
"""
import json, sys
from pathlib import Path
import numpy as np, pandas as pd
SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
POSTURE = ['stride_length', 'rotation_hip_shoulder_separation_fp', 'max_shoulder_external_rotation', 'torso_anterior_tilt_br',
           'lead_knee_extension_from_fp_to_br', 'elbow_flexion_mer', 'shoulder_abduction_fp']
FINISH, FIRST = '2981_3', '1403_1'
WHY = {'1403_1': '量測穩 負擔低', '2919_1': '手臂負擔最低', '3247_5': '臂位居中', '1826_4': '球速快', '1729_1': '球速最快',
       '1574_2': '放球後最長', '2999_5': '骨盆最先帶動', '2840_2': '臂位最低', '2811_4': '臂位最高'}
index = json.loads((OUT / 'index.json').read_text())
q = pd.DataFrame(index['pitches']).set_index('id')
poi = pd.read_csv(SRC / 'poi_metrics.csv').set_index('session_pitch').loc[q.index]
meta = pd.read_csv(SRC / 'metadata.csv').set_index('session_pitch').loc[q.index]


def lead(sp):
    spin = np.array(json.loads((OUT / f'motion/{sp}.json').read_text())['spin'], float); lift, _, _, br = q.events[sp]
    top = spin[lift:br + 20].argmax(0)
    assert top[1] < top[2] < top[3], sp
    return top[1] - top[0]


q['lead'] = [lead(sp) for sp in q.index]
vote = np.sqrt(1 / q.groupby('user').user.transform('size'))
size = np.c_[np.ones(len(q)), np.log(meta.session_mass_kg), np.log(meta.session_height_m * 100), np.log(q.speed)]
q['load'] = 0.
for name in ('elbow_varus_moment', 'shoulder_internal_rotation_moment'):
    y = np.log(poi[name]); fit = np.linalg.lstsq(size * vote.to_numpy()[:, None], y * vote, rcond=None)[0]
    q['load'] = np.maximum(q['load'], (y - size @ fit).rank(pct=True) * 100)
usual = 0
for name in POSTURE:
    middle = poi[name].groupby(q.user).median()
    usual = usual + pd.Series([10 <= (middle < v).mean() * 100 <= 90 for v in poi[name]], q.index).astype(int)
rules = {'steady': (q['rank'] <= len(q) / 2) & (q.late <= 3), 'order': q.lead.between(1, 21), 'posture': usual >= 6, 'load': q['load'] < 50}
left = pd.Series(True, q.index)
for name, ok in rules.items():
    left &= ok; print(f'{name}: {ok.sum()} pass alone, {left.sum()} left, {q[left].user.nunique()} pitchers')
best = q[left].sort_values(['after', 'rank'], ascending=[False, True]).drop_duplicates('user')
assert set(best.index) == set(WHY), sorted(best.index)
top = lambda c, low=False: (best[c].idxmin if low else best[c].idxmax)()
assert [top('load', True), top('speed'), top('after'), top('lead'), top('angle', True), top('angle')] == ['2919_1', '1729_1', '1574_2', '2999_5', '2840_2', '2811_4']
order = [FIRST] + best.drop(FIRST).sort_values(['hand', 'angle'], key=lambda c: c.map({'右': 0, '左': 1}) if c.name == 'hand' else c).index.tolist()
rows = {p['id']: p for p in index['pitches']}
keep = lambda sp, why: {k: v for k, v in rows[sp].items() if k not in ('look', 'group', 'late')} | {'why': why}
picks = [keep(sp, WHY[sp]) for sp in order] + [keep(FINISH, '收尾完整') | {'finish': True}]
(OUT / 'picks.json').write_text(json.dumps(dict(ranked=index['ranked'], norms=index['norms'], pitches=picks), ensure_ascii=False, separators=(',', ':')))
print('finish pitch: arm load higher than', round(q['load'][FINISH]), '% of pitches'); print(best[['hand', 'speed', 'angle', 'rank', 'after', 'lead', 'load']].round(1).to_string())
