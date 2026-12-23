// Whether a point of the scene is behind something solid, seen from the camera: a mark there is dimmed (frame.rings).
// Solid: a mesh that is shown, is not a backdrop and is not seen through. Lines, points and sprites hide nothing.
// One look is a line of sight tested against every triangle it might cross, so the marks take turns: a new mark is looked
// at once, and after that one mark a frame, the one that has waited longest, while the others keep their last answer.
import { Raycaster, Vector3 } from "three";

const KEPT = 250;   // ms an answer is good for while the camera stands still (a scene's own things may move past)
const TURN = 15;    // ms between two marks taking their turn: about a frame
const GONE = 600;   // ms after which a mark nobody has asked about is forgotten
const SOLID = 0.7;  // a see-through material this opaque or more still hides what is behind it
const OWN = 1.5;    // anything within this many radii of the point is the thing the point is on

const opaque = m => !!m && m.visible !== false && (!m.transparent || m.opacity >= SOLID);

export function makeOccluder(scene, camera, now = () => performance.now()) {
  const ray = new Raycaster(), from = new Vector3(), to = new Vector3(), hits = [], pose = camera.matrixWorld.clone();
  const answers = new Map();   // mark -> { hit, at: when it was looked at, moves: the camera's moves by then, asked }; the longest waiting first
  let moves = 0, turn = -Infinity, list = [], listed = -Infinity;
  const solids = () => {
    const found = [];
    const walk = o => {
      if (!o.visible || o.userData.backdrop) return;
      if (o.isMesh && (Array.isArray(o.material) ? o.material.some(opaque) : opaque(o.material))) found.push(o);
      for (const c of o.children) walk(c);
    };
    walk(scene);
    return found;
  };
  const look = (at, r, t) => {
    if (t - listed >= TURN) {
      listed = t;
      scene.updateMatrixWorld();
      list = solids();
      // the bounds of a mesh's copies are measured once by three.js: copies that have moved since need them measured again
      for (const o of list) if (o.isInstancedMesh && o.userData.boundsAt !== o.instanceMatrix.version) { o.boundingSphere = null; o.userData.boundsAt = o.instanceMatrix.version; }
    }
    from.setFromMatrixPosition(camera.matrixWorld); to.set(at[0], at[1], at[2]).sub(from);
    const far = to.length() - Math.max(0.2, r * OWN);
    if (far <= camera.near) return false;
    ray.set(from, to.normalize()); ray.near = camera.near; ray.far = far;
    for (const o of list) { hits.length = 0; o.raycast(ray, hits); if (hits.length) return true; }
    return false;
  };
  // whose turn it is: the longest waiting of the marks still being asked about
  const next = () => { for (const [id, a] of answers) if (a.asked >= turn) return id; };
  // id: the mark's name, so one that moves keeps its turn
  const behind = (at, r = 0, id = at.join(",")) => {
    const t = now();
    if (!pose.equals(camera.matrixWorld)) { pose.copy(camera.matrixWorld); moves++; }
    for (const [k, a] of answers) if (t - a.asked > GONE) answers.delete(k);
    const had = answers.get(id);
    if (had) {
      had.asked = t;
      const old = had.moves !== moves || t - had.at >= KEPT;
      if (!old || t - turn < TURN || next() !== id) return had.hit;
      turn = t;
    }
    const hit = look(at, r, t);
    answers.delete(id); answers.set(id, { hit, at: t, moves, asked: t });
    return hit;
  };
  // some answers are from before the camera last moved: a picture about to stand still needs a few more frames
  behind.waiting = () => { const t = now(); for (const a of answers.values()) if (a.moves !== moves && t - a.asked <= GONE) return true; return false; };
  return behind;
}
