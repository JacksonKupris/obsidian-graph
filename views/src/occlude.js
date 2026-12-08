// Whether a point of the scene is behind something solid, seen from the camera: a mark there is dimmed (frame.rings).
// Solid: a mesh that is shown, is not a backdrop and is not seen through. Lines, points and sprites hide nothing.
import { Raycaster, Vector3 } from "three";

const KEPT = 250;   // ms an answer is kept while the camera stands still (a scene's own things may move past)
const SOLID = 0.7;  // a see-through material this opaque or more still hides what is behind it
const OWN = 1.5;    // anything within this many radii of the point is the thing the point is on

const opaque = m => !!m && m.visible !== false && (!m.transparent || m.opacity >= SOLID);

export function makeOccluder(scene, camera, now = () => performance.now()) {
  const ray = new Raycaster(), from = new Vector3(), to = new Vector3(), hits = [];
  const answers = new Map();
  let pose = "", since = 0;
  const solids = () => {
    const list = [];
    const walk = o => {
      if (!o.visible || o.userData.backdrop) return;
      if (o.isMesh && (Array.isArray(o.material) ? o.material.some(opaque) : opaque(o.material))) list.push(o);
      for (const c of o.children) walk(c);
    };
    walk(scene);
    return list;
  };
  let list = null;
  return function behind(at, r = 0) {
    const key = camera.matrixWorld.elements.join(","), t = now();
    if (key !== pose || t - since >= KEPT) { pose = key; since = t; answers.clear(); list = null; }
    const id = at[0] + "," + at[1] + "," + at[2];
    if (answers.has(id)) return answers.get(id);
    if (!list) {
      scene.updateMatrixWorld();
      list = solids();
      // the bounds of a mesh's copies are measured once by three.js: copies that have moved since need them measured again
      for (const o of list) if (o.isInstancedMesh && o.userData.boundsAt !== o.instanceMatrix.version) { o.boundingSphere = null; o.userData.boundsAt = o.instanceMatrix.version; }
    }
    from.setFromMatrixPosition(camera.matrixWorld); to.set(at[0], at[1], at[2]).sub(from);
    const far = to.length() - Math.max(0.2, r * OWN);
    let hit = false;
    if (far > camera.near) {
      ray.set(from, to.normalize()); ray.near = camera.near; ray.far = far;
      for (const o of list) { hits.length = 0; o.raycast(ray, hits); if (hits.length) { hit = true; break; } }
    }
    answers.set(id, hit);
    return hit;
  };
}
