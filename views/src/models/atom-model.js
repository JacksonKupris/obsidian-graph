// The parts of the desk model of an atom: brass rings, the pins and collars that joint them, the arm and base they stand on,
// and lights with a tail that fades along the ring. None of it is a note: nothing here is clicked, counted or coloured like one.
import { Group, Mesh, TorusGeometry, RingGeometry, CylinderGeometry, TubeGeometry, CatmullRomCurve3, BufferGeometry, Float32BufferAttribute, LineSegments, LineBasicMaterial, MeshBasicMaterial, Matrix4, Vector3, Color, AdditiveBlending, DoubleSide } from "three";
import { copies, span } from "./parts.js";

export const BRASS = "#c9a15a", WOOD = "#3b2a1e", EMPTY = "#6b5a3a";

// one shell's ring: a machined brass tube lying at rot, or, seen flat, a band with no thickness at all
export function ring(radius, rot, { flat, material, width }) {
  const mesh = new Mesh(flat ? new RingGeometry(radius - width, radius + width, 180).rotateX(-Math.PI / 2) : new TorusGeometry(radius, width, 14, 180), material);
  if (!flat) mesh.rotation.set(...rot);
  return mesh;
}

// pins [{ dir (a unit Vector3), from, to }] joint one ring to the next, with a collar where each meets a ring
export function jointed(pins, material) {
  const at = (p, r) => [p.dir.x * r, p.dir.y * r, p.dir.z * r], group = new Group();
  group.add(copies(new CylinderGeometry(1, 1, 1, 12), material, pins, (p, i, m) => { span(m, at(p, p.from), at(p, p.to), 0.11); }));
  const ends = pins.flatMap(p => [[p, p.from], [p, p.to]]);
  group.add(copies(new CylinderGeometry(1, 1, 1, 18), material.clone(), ends, ([p, r], i, m) => { span(m, at(p, r - 0.28), at(p, r + 0.28), 0.34); }));
  return group;
}

// the arm that carries the outer ring at `hold` (its lowest point), down to a turned wooden base with a brass foot
export function stand(hold, baseY, { brass, wood }) {
  const group = new Group(), top = new Vector3(...hold);
  const arm = new CatmullRomCurve3([new Vector3(0, baseY, 0), new Vector3(top.x * 0.55, baseY + 0.7, top.z * 0.55), new Vector3(top.x * 0.95, (baseY + top.y) / 2, top.z * 0.95), top]);
  group.add(new Mesh(new TubeGeometry(arm, 40, 0.3, 14), brass));
  const hub = new Mesh(new CylinderGeometry(0.7, 0.9, 0.8, 24), brass.clone()); hub.position.y = baseY + 0.1; group.add(hub);   // the arm's foot
  const collar = new Mesh(new CylinderGeometry(0.55, 0.55, 0.9, 20), brass.clone()); collar.position.copy(top); group.add(collar);
  [[5.2, 5.8, 0.9, 0.45, wood], [4, 4.3, 0.45, 1.1, wood.clone()]].forEach(([up, down, tall, rise, m]) => { const disc = new Mesh(new CylinderGeometry(up, down, tall, 48), m); disc.position.y = baseY - 1.35 + rise; group.add(disc); });
  const rim = new Mesh(new TorusGeometry(5.5, 0.12, 10, 64).rotateX(Math.PI / 2), brass.clone()); rim.position.y = baseY - 0.45; group.add(rim);
  return group;
}

// n lights, each dragging a tail of `parts` pieces that fades to nothing: at(i, back) is light i's place `back` radians behind it
export function trails(n, at, { parts = 22, step = 0.028, color = "#ffe7b8" } = {}) {
  const geo = new BufferGeometry(), count = n * parts * 2, tint = new Color(color), col = [];
  geo.setAttribute("position", new Float32BufferAttribute(new Float32Array(count * 3), 3));
  for (let i = 0; i < n; i++) for (let j = 0; j < parts; j++) for (const k of [j, j + 1]) { const f = (1 - k / parts) ** 1.6; col.push(tint.r * f, tint.g * f, tint.b * f); }   // added light: black is nothing
  geo.setAttribute("color", new Float32BufferAttribute(col, 3));
  const object = new LineSegments(geo, new LineBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false }));
  object.frustumCulled = false; object.userData.backdrop = true;
  const tick = () => {
    const p = geo.getAttribute("position"); let v = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < parts; j++) for (const k of [j, j + 1]) p.setXYZ(v++, ...at(i, k * step));
    p.needsUpdate = true;
  };
  tick();
  return { object, tick };
}
