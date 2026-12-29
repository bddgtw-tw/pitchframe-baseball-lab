# One-piece body for the Driveline demos (prototype, not wired into the page)

`pitchgrow/athlete/` holds the mesh, the solver (`athlete.js`), three looks (`look.js`) and a test bench (`mock.html`).

Rebuild, in one working directory:

    pip install torch anny                 # anny 0.6.2, default assets only
    python body.py                         # adult male body -> body.npz, comp.npy
    blender -b -P shape.py -- body.npz "$PWD/shape.npz" 18000    # no face, closed skin, 18,000 triangles
    blender -b -P rig.py -- "$PWD/shape.npz" "$PWD/athlete"      # weights, joints -> athlete.bin, athlete.json

`node verify.mjs` measures every frame of every demo. `node shoot.cjs out.png COLUMNS '<json shots>'` takes pictures.

Licence: Anny's code is Apache 2.0 and its MakeHuman/MPFB2 body data is CC0. Do not use Anny's `smplx`/`smpl`
options: those download non-commercial assets.

Measured: joint centres, facing of head, chest, pelvis, hands and feet, bone lengths, joint widths.
Derived from the joints: twist of upper arm and thigh (the plane the limb folds in). When the limb is nearly
straight the twist is carried over from neighbouring frames. It has not been compared with the elbow and knee markers.
Estimated: muscle girth, fingers, grip, spine curve between pelvis and chest.
