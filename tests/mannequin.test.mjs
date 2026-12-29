import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from '../pitchgrow/three.js';
import { parse, rig } from '../pitchgrow/mannequin.js';
import { retarget, proportions } from '../pitchgrow/rig.js';
import { demo } from '../pitchgrow/avatar.js';

const file = fs.readFileSync(new URL('../pitchgrow/mannequin.glb', import.meta.url));
const make = () => {
  const body = new T.Group();
  const paint = rig(parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.length)), body);
  return { body, paint, at: name => body.getObjectByName(name) };
};
const angle = (a, b, c, d) => b.clone().sub(a).angleTo(d.clone().sub(c)) * 180 / Math.PI;
const limbs = [['upperArm', 'foreArm', 11, 13], ['foreArm', 'hand', 13, 15], ['thigh', 'shank', 23, 25], ['shank', 'foot', 25, 27]];

test('stays light enough for phones', () => {
  const { body } = make();
  let triangles = 0;
  body.traverse(o => { if (o.isMesh) triangles += o.geometry.index.count / 3; });
  assert.ok(triangles < 35000, `${triangles} triangles`);
  assert.ok(file.length < 700 * 1024);
});

test('limbs follow the landmarks while segment lengths stay fixed', () => {
  const { paint, at } = make();
  const lengths = {};
  let seed = 7;
  const noise = () => ((seed = seed * 16807 % 2147483647) / 2147483647 - .5) * .12;
  for (let i = 0; i < 200; i++) {
    const raw = demo().map(v => v && new T.Vector3(v.x + noise(), v.y + noise(), v.z + noise()));
    const p = retarget(Array.from({ length: 33 }, (_, k) => raw[k] ?? new T.Vector3()));
    paint(p);
    for (const s of [0, 1]) for (const [from, to, a, b] of limbs) {
      const A = at(from + 'LR'[s]).position, B = at(to + 'LR'[s]).position;
      assert.ok(angle(A, B, p[a + s], p[b + s]) < .05, `${from} direction`);
      const length = A.distanceTo(B), key = from + s;
      assert.ok(Math.abs(length - (lengths[key] ??= length)) < 1e-5, `${from} stretched`);
    }
  }
});

test('left is left, and the hinge bends the right way', () => {
  const { paint, at } = make();
  paint(demo());
  assert.ok(at('thighL').position.x > at('thighR').position.x);
  // Bent knees: the shank's front (+z) must face away from the fold.
  for (const [s, side] of [[0, 'L'], [1, 'R']]) {
    const p = demo(), fold = p[23 + s].clone().add(p[27 + s]).multiplyScalar(.5).sub(p[25 + s]);
    const front = new T.Vector3(0, 0, 1).applyQuaternion(at('shank' + side).quaternion);
    if (fold.length() > .05) assert.ok(front.dot(fold) < 0, `knee ${side}`);
  }
});

test('missing landmarks hide only what depends on them, without NaN', () => {
  const { body, paint, at } = make();
  for (let i = 0; i < 33; i++) {
    const p = demo(); p[i] = null; paint(p);
    for (const n of body.children) if (n.visible) assert.ok([...n.position.toArray(), ...n.quaternion.toArray()].every(Number.isFinite), `${n.name} without ${i}`);
  }
  const p = demo(); p[15] = null; paint(p);
  assert.equal(at('foreArmL').visible, false);
  assert.equal(at('upperArmL').visible, true);
  assert.equal(at('foreArmR').visible, true);
  const q = demo(); q[23] = null; paint(q);
  assert.ok(body.children.every(n => !n.visible));
});

test('replay retargeting keeps hands and feet attached', () => {
  const raw = Array.from({ length: 33 }, () => new T.Vector3());
  demo().forEach((v, i) => { if (v) raw[i] = v.clone().multiplyScalar(1.3); });
  for (const s of [0, 1]) {
    raw[17 + s] = raw[15 + s].clone().add(new T.Vector3(.02, .07, -.03));
    raw[21 + s] = raw[15 + s].clone().add(new T.Vector3(.02, .03, .04));
    raw[29 + s] = raw[27 + s].clone().add(new T.Vector3(0, -.05, -.04));
  }
  const p = retarget(raw), again = retarget(p);
  for (const [i, anchor] of [[17, 15], [21, 15], [29, 27]]) for (const s of [0, 1]) {
    const offset = raw[i + s].clone().sub(raw[anchor + s]);
    assert.ok(p[i + s].clone().sub(p[anchor + s]).distanceTo(offset) < 1e-9);
    assert.ok(again[i + s].distanceTo(p[i + s]) < 1e-6);
  }
  const { body, paint } = make();
  paint(p);
  assert.ok(body.children.every(n => n.visible));
});

test('proportions fitted from the video show on the body, with round joints', () => {
  const { paint, at } = make();
  const raw = Array.from({ length: 33 }, (_, k) => demo()[k] ?? new T.Vector3());
  const span = (a, b) => at(a).position.distanceTo(at(b).position);
  const measure = profile => {
    paint(retarget(raw, null, profile));
    const knee = at('shankL').children.find(m => m.material.name === 'jointL');
    assert.ok(Math.abs(knee.scale.y * at('shankL').scale.y - at('shankL').scale.x) < 1e-6);
    return [span('thighL', 'shankL'), span('shankL', 'footL'), span('foreArmL', 'handL'), span('upperArmL', 'upperArmR'), span('thighL', 'thighR')];
  };
  const base = measure(proportions);
  const fitted = measure({ ...proportions, thigh: proportions.thigh * 1.2, shin: proportions.shin * .9, forearm: proportions.forearm * 1.1, shoulderWidth: proportions.shoulderWidth * .8, hipWidth: proportions.hipWidth * .85 });
  [1.2, .9, 1.1, .8, .85].forEach((ratio, i) => assert.ok(Math.abs(fitted[i] / base[i] - ratio) < 1e-5, `ratio ${i}`));
});
