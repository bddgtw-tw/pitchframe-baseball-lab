# Articulated figure for the Driveline demos

`pitchgrow/toy/` holds the parts (`toy.bin`), the figure (`toy.js`) and the material, guide lines and light (`look.js`).
`replay.js` falls back to the simple figure in `measured.js` when the parts cannot be loaded.

Rebuild the parts, about a minute:

    pip install numpy scipy scikit-image fast-simplification libigl
    python parts.py                                              # writes pitchgrow/toy/toy.bin
    python axes.py RELEASE/c3d metadata.csv ../../pitchgrow/obp  # after scripts/obp/build.py: elbow and knee lines

`parts.py` models every part as a solid in metres, in its own frame with the joint at the origin (`kit.py` has the tools).
Only left-hand parts are built; `toy.js` mirrors them. The shapes are our own. `hands.npz` holds the open hand of
the former one-piece body, made from Anny's default assets (CC0), with its finger bones; its build is in the history at
707a47f, scripts/athlete. `parts.py` bends the fingers into four poses with the same triangles (four-seam grip, ball on the
finger tips, follow-through, loose) and `pitchgrow/release.js` moves the hand and the ball through them.

`tests/toy.test.mjs` checks every frame: parts sit on the measured joint centres and turn the measured way.

Measured: joint centres, facing of head, chest, pelvis, hands and feet, bone lengths, twist of upper arms and thighs
(line between the two elbow or knee markers). Where those markers were lost or jumped, axes.py uses the plane the limb
folds in or the frames around: 125 of 363,692 limb-frames differ by more than 1 degree.
Estimated: outline and girth, fingers and what they do at release, the four-seam grip, the ball and its spin, glove, spine curve between pelvis and chest.

Guide lines: chest and pelvis rings lie square to their measured facing. The chest line shows the rib cage, not the line
between the shoulder joints, which slide on it (median difference 11 degrees). The forearm line starts on the side the
elbow bends to and ends on the palm side; the turn in between is spread evenly. The shank line follows the knee.

Known limits: rigid parts overlap where a body would be squeezed, mostly the upper arm against the ribs at leg lift (up to
44 mm, hidden inside the chest). Some hand and foot markers glitch in the source: 1845_2, 2815_2, 2853_5, 3046_4.
