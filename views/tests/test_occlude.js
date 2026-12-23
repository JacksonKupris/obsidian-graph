// Is a point of the scene behind something solid, seen from the camera? A mark on such a point is dimmed.
//   node tests/test_occlude.js
import { BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene } from "three";
import { makeOccluder } from "../src/occlude.js";
import { checks } from "./kit.js";

const { ok, done } = checks("occlude");
const scene = new Scene(), camera = new PerspectiveCamera(50, 1, 0.1, 100);
camera.position.set(0, 0, 10); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
const box = (opts = {}) => new Mesh(new BoxGeometry(2, 2, 0.5), new MeshBasicMaterial(opts));
let clock = 0;
const behind = makeOccluder(scene, camera, () => clock);
const at = [0, 0, 0], hidden = () => { clock += 1000; return behind(at, 0.4); };

ok(!hidden(), "nothing in the way");
const wall = box(); wall.position.z = 3; scene.add(wall);
ok(hidden(), "a solid thing in front hides the point");
wall.position.z = -3;
ok(!hidden(), "one behind it does not");
wall.position.set(5, 0, 3);
ok(!hidden(), "nor one off to the side");
wall.position.set(0, 0, 0.3);
ok(!hidden(), "nor the thing the point is on (within its own size)");
wall.position.set(0, 0, 3);
wall.material.transparent = true; wall.material.opacity = 0.2;
ok(!hidden(), "a glow or a pane that is seen through does not");
wall.material.opacity = 0.55;
ok(!hidden(), "nor a layer drawn half see-through");
wall.material.opacity = 0.8;
ok(hidden(), "one that is mostly solid does");
wall.material.transparent = false; wall.material.opacity = 1; wall.visible = false;
ok(!hidden(), "nor a thing that is not shown");
wall.visible = true;
const group = new Group(); group.userData.backdrop = true; scene.add(group); group.add(wall);
ok(!hidden(), "nor the backdrop, or anything in it");
group.userData.backdrop = false; group.visible = false;
ok(!hidden(), "nor anything in a group that is not shown");
scene.remove(group);

// many copies of one mesh, which move
const many = new InstancedMesh(new BoxGeometry(2, 2, 0.5), new MeshBasicMaterial(), 1), m = new Matrix4();
const move = (x, z) => { many.setMatrixAt(0, m.makeTranslation(x, 0, z)); many.instanceMatrix.needsUpdate = true; };
move(20, 3); scene.add(many);
ok(!hidden(), "a copy off to the side");
move(0, 3);
ok(hidden(), "and the same copy once it has moved in front");
// the answer is kept for a moment, and asked again at once when the camera moves
move(20, 3);
ok(behind(at, 0.4), "asked again straight away, the answer is the kept one");
camera.position.x = 0.01; camera.updateMatrixWorld();
ok(!behind(at, 0.4), "a moved camera asks again");

// marks take turns: new ones are looked at once, then one a frame, and every one gets its turn
scene.remove(many); wall.visible = true; wall.position.set(0, 0, 3); scene.add(wall);
let looks = 0; const cast = wall.raycast; wall.raycast = function (...a) { looks++; return cast.apply(this, a); };
const spots = Array.from({ length: 12 }, (_, i) => [i / 20, 0, 0]), frame = () => { clock += 33; looks = 0; return spots.map((p, i) => behind(p, 0.1, "m" + i)); };
clock += 5000;
ok(frame().every(Boolean) && looks === 12, "twelve new marks are all looked at in their first frame");
let most = 0; for (let i = 0; i < 30; i++) { camera.position.x += 0.001; camera.updateMatrixWorld(); frame(); most = Math.max(most, looks); }
ok(most === 1, `while the camera moves, one mark is looked at in a frame (${most})`);
wall.position.set(9, 0, 3); camera.position.x += 0.001; camera.updateMatrixWorld();
let frames = 0; do { frame(); frames++; } while (behind.waiting() && frames < 50);
ok(frames <= 13 && frame().every(h => !h), `once it stops, every mark is right within ${frames} frames, and no more are asked for`);
wall.position.set(0, 0, 3); for (let i = 0; i < 40; i++) frame();
ok(frame().every(Boolean), "a thing that moves in front of a still camera is noticed too");
for (let i = 0; i < 30; i++) { clock += 33; looks = 0; spots.forEach((p, k) => behind([p[0] + i / 1000, 0, 0], 0.1, "m" + k)); most = Math.max(most, looks); }
ok(most === 1, "marks that move themselves keep their turn");
done();
