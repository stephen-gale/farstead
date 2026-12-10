// Two-bone IK for the knight's left arm, so he holds a two-handed weapon in both hands whatever the clip (the run and
// several others swing the left arm free). After the animation has posed him each frame, the left upper and lower
// arm are turned (the usual analytic two-bone solve) so the left hand reaches a point on the weapon's handle just
// below the right hand.
import * as THREE from 'three';

const v = () => new THREE.Vector3();
const A = v(), B = v(), C = v(), T = v(), ab = v(), ac = v(), at = v(), ba = v(), bc = v(), axis = v();
const q = new THREE.Quaternion(), wq = new THREE.Quaternion(), wqi = new THREE.Quaternion();

/** Turn `bone` by the world-space rotation `r` (keeping its parent where it is). */
function turnWorld(bone: THREE.Object3D, r: THREE.Quaternion) {
  bone.getWorldQuaternion(wq); wqi.copy(wq).invert();
  bone.quaternion.multiply(wqi.multiply(r).multiply(wq)); // local · (W⁻¹ R W)
  bone.updateMatrixWorld(true);
}
const angle = (a: THREE.Vector3, b: THREE.Vector3) => Math.acos(THREE.MathUtils.clamp(a.dot(b) / (a.length() * b.length() || 1), -1, 1));

/** Bring the hand at the end of upper → lower → hand to `target` (world). */
export function reach(upper: THREE.Object3D, lower: THREE.Object3D, hand: THREE.Object3D, target: THREE.Vector3) {
  upper.updateMatrixWorld(true);
  upper.getWorldPosition(A); lower.getWorldPosition(B); hand.getWorldPosition(C); T.copy(target);
  const lab = B.distanceTo(A), lcb = C.distanceTo(B), lat = THREE.MathUtils.clamp(T.distanceTo(A), 0.001, lab + lcb - 0.001);
  ab.subVectors(B, A); ac.subVectors(C, A); at.subVectors(T, A); ba.subVectors(A, B); bc.subVectors(C, B);
  const acab0 = angle(ac, ab), babc0 = angle(ba, bc);
  const acab1 = Math.acos(THREE.MathUtils.clamp((lcb * lcb - lab * lab - lat * lat) / (-2 * lab * lat), -1, 1));
  const babc1 = Math.acos(THREE.MathUtils.clamp((lat * lat - lab * lab - lcb * lcb) / (-2 * lab * lcb), -1, 1));
  axis.crossVectors(ac, ab).normalize();
  if (axis.lengthSq() > 0.5) {
    turnWorld(upper, q.setFromAxisAngle(axis, acab1 - acab0));
    turnWorld(lower, q.setFromAxisAngle(axis, babc1 - babc0));
  }
  upper.getWorldPosition(A); hand.getWorldPosition(C); ac.subVectors(C, A); at.subVectors(T, A);
  axis.crossVectors(ac, at).normalize();
  if (axis.lengthSq() > 0.5) turnWorld(upper, q.setFromAxisAngle(axis, angle(ac, at)));
}

/** The knight's left hand onto his two-handed weapon's handle: `grip` along the handle from his right hand, in units
 *  of his forearm's length (towards the pommel). */
export function bothHands(root: THREE.Object3D, grip = 0.55) {
  const ul = root.getObjectByName('upperarm.l'), ll = root.getObjectByName('lowerarm.l'), hl = root.getObjectByName('hand.l');
  const hr = root.getObjectByName('handslot.r'), held = root.getObjectByName('wielded-two') ?? root.getObjectByName('2H_Sword');
  if (!ul || !ll || !hl || !hr || !held) return;
  root.updateMatrixWorld(true);
  const fore = ll.getWorldPosition(v()).distanceTo(hl.getWorldPosition(v()));
  const along = v().set(0, 1, 0).applyQuaternion(held.getWorldQuaternion(new THREE.Quaternion())).normalize(); // (the handle runs along the weapon's Y)
  const target = hr.getWorldPosition(v()).addScaledVector(along, -grip * fore);
  reach(ul, ll, hl, target);
}
