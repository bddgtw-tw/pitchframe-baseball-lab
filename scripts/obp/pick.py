"""The short list shown in PitchGrow: ten left-handers and ten right-handers by posture score. Run after build.py and motion.py.

  python3 scripts/obp/pick.py DATA pitchgrow/obp [--repeat]      writes pitchgrow/obp/picks.json

Driveline does not grade pitches, so the score is ours. Seven parts, 0 to 1 each, weighted to 100:
  sep    20  hip-shoulder separation at foot contact     faster ball in college pitchers (PubMed 41389727, weak)
  knee   20  front knee extension, contact to release    faster ball in professionals (PMC9720809, r .34)
  cog    15  top forward speed of the centre of mass     only this dataset: partial r .26 with ball speed
  load   15  low elbow and shoulder torque for mass, height and ball speed
  stride 10  stride in body heights                      mixed in the literature, partial r .21 here
  trunk  10  forward trunk tilt at release (Driveline's chest frame, not the hip-to-shoulder line the page draws)
                                                         faster ball (review, PMC7047480)
  order  10  pelvis reaches its top turning speed before the trunk (evidence on ball speed and load is mixed)
Except for `order`, a part is the share of pitchers (one vote each) below this pitch, and it stops growing at 80 %:
going to an extreme earns nothing. Ball speed is not part of the score.
PR is the share of pitches of the same hand with a lower score, among the steadily tracked ones (index.json `rank`
up to 300 of 400). One pitch per pitcher, their best; --repeat lets a pitcher appear more than once.
"""
import json, sys
from pathlib import Path
import numpy as np, pandas as pd
SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
WEIGHT = dict(sep=20, knee=20, cog=15, load=15, stride=10, trunk=10, order=10)
# Neutral words for what a pitch has more of than most: the score ranks a mix of traits, it does not grade good form.
SAY = dict(sep='髖肩分離大', knee='前膝蹬直幅度大', cog='重心最快速度高', load='校正後手臂力矩低', stride='步幅大', trunk='胸廓前傾大')
FINISH, STEADY, FULL = '2981_3', 300, .8
index = json.loads((OUT / 'index.json').read_text())
q = pd.DataFrame(index['pitches']).set_index('id')
poi_all = pd.read_csv(SRC / 'poi_metrics.csv').set_index('session_pitch')
poi = poi_all.loc[q.index]
meta = pd.read_csv(SRC / 'metadata.csv').set_index('session_pitch').loc[q.index]


def lead(sp):
    """Frames at 360 Hz from the pelvis' top turning speed to the trunk's."""
    spin = np.array(json.loads((OUT / f'motion/{sp}.json').read_text())['spin'], float); lift, _, _, br = q.events[sp]
    top = spin[lift:br + 20].argmax(0)
    assert top[1] < top[2] < top[3], sp      # elbow after trunk, shoulder after elbow: true for every pitch
    return top[1] - top[0]


vote = np.sqrt(1 / q.groupby('user').user.transform('size'))
size = np.c_[np.ones(len(q)), np.log(meta.session_mass_kg), np.log(meta.session_height_m * 100), np.log(q.speed)]
extra = 0
for name in ('elbow_varus_moment', 'shoulder_internal_rotation_moment'):
    y = np.log(poi[name]); fit = np.linalg.lstsq(size * vote.to_numpy()[:, None], y * vote, rcond=None)[0]
    extra = extra + (y - size @ fit) / 2
raw = dict(sep=poi.rotation_hip_shoulder_separation_fp, knee=poi.lead_knee_extension_from_fp_to_br, cog=poi.max_cog_velo_x,
           load=-extra, stride=poi.stride_length, trunk=poi.torso_anterior_tilt_br)
part = pd.DataFrame(index=q.index)
for name, v in raw.items():
    own = v.groupby(q.user).mean().to_numpy()
    part[name] = [min((own < x).mean() / FULL, 1) for x in v]
part['order'] = [min(max((lead(sp) + 1) / 2, 0), 1) for sp in q.index]
q['score'] = sum(part[k] * w for k, w in WEIGHT.items())
q['pool'] = (q['rank'] <= STEADY) & (q.late <= 3)
share = lambda s, all_: [(all_ < x).mean() * 100 for x in s]
for hand in '左右':
    i = q.pool & (q.hand == hand)
    q.loc[i, 'pr'] = share(q.score[i], q.score[i]); q.loc[i, 'both'] = share(q.score[i], q.score[q.pool])
    print(hand, i.sum(), 'pitches', q[i].user.nunique(), 'pitchers; PR 95 and up:', (q.pr[i] >= 95).sum(), 'pitches', q[i & (q.pr >= 95)].user.nunique(), 'pitchers')
rows = {p['id']: p for p in index['pitches']}


def why(sp):
    p = part.loc[sp, list(SAY)]
    if (p > .97).all(): return '六項都排前段'
    return '・'.join(SAY[k] for k in sorted(SAY, key=lambda k: (-min(p[k], .98), -WEIGHT[k]))[:2])


# The page draws its own hip-to-shoulder lean (metrics.trunk); the score uses Driveline's chest-frame tilt, shown beside it as `tilt`.
keep = lambda sp: {k: v for k, v in rows[sp].items() if k not in ('look', 'group', 'late')} | {'tilt': round(float(poi_all.loc[sp].torso_anterior_tilt_br), 1)}
picks = []
for hand in '右左':
    best = q[q.pool & (q.hand == hand)].sort_values('score', ascending=False)
    if '--repeat' not in sys.argv: best = best.drop_duplicates('user')
    for sp, p in best.head(10).iterrows():
        picks.append(keep(sp) | dict(pr=int(p.pr), both=int(p.both), score=round(p.score), why=why(sp)))
        print(hand, sp, p.user, p.speed, p.angle, f'PR {int(p.pr)} (both hands {int(p.both)}) after {p.after:.2f}', picks[-1]['why'])
# The page opens on the first pitch. Ben chose 1346_1 (PR 99): the top scorer leans 44° to the side at release, more than 96% of the pitches.
picks.sort(key=lambda p: p['id'] != '1346_1')
picks.append(keep(FINISH) | {'why': '收尾完整', 'finish': True})
if '--repeat' not in sys.argv:
    norms = index['norms'] | {'tilt': [round(float(v), 1) for v in poi_all.torso_anterior_tilt_br.quantile([.25, .75])]}
    (OUT / 'picks.json').write_text(json.dumps(dict(ranked=index['ranked'], norms=norms, pitches=picks), ensure_ascii=False, separators=(',', ':')))
