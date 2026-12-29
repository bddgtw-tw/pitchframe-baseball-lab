# One-piece body for the Driveline demos

`pitchgrow/athlete/` holds the mesh, the solver (`athlete.js`) and the material and light (`look.js`). `replay.js` falls
back to the simple figure in `measured.js` when the mesh cannot be loaded.

Rebuild, in one working directory:

    pip install torch anny                 # anny 0.6.2, default assets only
    python body.py                         # adult male body -> body.npz, comp.npy
    blender -b -P shape.py -- body.npz "$PWD/shape.npz" 18000    # no face, closed skin, 18,000 triangles
    blender -b -P rig.py -- "$PWD/shape.npz" "$PWD/athlete"      # weights, joints -> athlete.bin, athlete.json
    python axes.py RELEASE/c3d metadata.csv ../../pitchgrow/obp  # after scripts/obp/build.py: elbow and knee lines

`node verify.mjs` measures the finished skin in every frame of all 392 pitches; `tests/athlete.test.mjs` is the short check.

Licence: Anny's code is Apache 2.0 and its MakeHuman/MPFB2 body data is CC0. Do not use Anny's `smplx`/`smpl`
options: those download non-commercial assets.

Measured: joint centres, facing of head, chest, pelvis, hands and feet, bone lengths, joint widths, and the twist of
upper arms and thighs (line between the two elbow or knee markers). Where those markers were lost or jumped, axes.py
uses the plane the limb folds in or the frames around: 125 of 363,692 limb-frames differ by more than 1 degree.
Estimated: muscle girth, fingers, grip, spine curve between pelvis and chest.

Known limits: the ankle is on average 2 mm and in a deeply pointed foot up to 20 mm off its measured width. Some hand and
foot markers glitch in the source and the body follows them: 1845_2 (left foot turns over for one frame), 2853_5 and
3046_4 (glove hand).
