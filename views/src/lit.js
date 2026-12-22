// The lit look a stage offers (makeStage's `lit`): surroundings that materials reflect, a sun that casts soft shadows, a small
// kit of materials and the shading where a thing meets the ground. One kit, so every view's metal and glass are the same.
import { MeshStandardMaterial, MeshBasicMaterial, Scene, Mesh, SphereGeometry, BackSide, Color, Float32BufferAttribute, PMREMGenerator, PCFSoftShadowMap, InstancedMesh, PlaneGeometry, CanvasTexture, Matrix4, Vector3 } from "three";

export const KINDS = {
  matte: color => new MeshStandardMaterial({ color, roughness: 0.85, metalness: 0 }),
  metal: color => new MeshStandardMaterial({ color, roughness: 0.28, metalness: 0.9 }),
  hull: color => new MeshStandardMaterial({ color, roughness: 0.48, metalness: 0.35 }),   // painted metal: keeps its colour, catches the lamps
  cell: color => new MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.3 }),   // a solar cell: dark, with a sheen
  glass: color => new MeshStandardMaterial({ color, roughness: 0.06, metalness: 0.3, transparent: true, opacity: 0.55 }),
  light: color => new MeshBasicMaterial({ color }),
};

// the surroundings: bright overhead, dim at the horizon, dark underfoot, with two broad lamps for metal and glass to catch
function surroundings(renderer) {
  const geo = new SphereGeometry(50, 32, 24), p = geo.getAttribute("position"), col = [], c = new Color(), at = new Vector3();
  const sky = new Color("#cfd8ea"), level = new Color("#5b6478"), floor = new Color("#14161c"), lamp = new Color("#fff2dc");
  const lamps = [new Vector3(0.6, 0.55, 0.55).normalize(), new Vector3(-0.8, 0.3, -0.2).normalize()];
  for (let i = 0; i < p.count; i++) {
    at.fromBufferAttribute(p, i).normalize();
    c.copy(level).lerp(at.y > 0 ? sky : floor, Math.min(1, Math.abs(at.y) * 1.4));
    for (const l of lamps) c.lerp(lamp, Math.max(0, at.dot(l) - 0.82) * 5);
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute("color", new Float32BufferAttribute(col, 3));
  const room = new Scene(), shell = new Mesh(geo, new MeshBasicMaterial({ vertexColors: true, side: BackSide }));
  room.add(shell);
  const maker = new PMREMGenerator(renderer), target = maker.fromScene(room, 0.02);
  maker.dispose(); geo.dispose(); shell.material.dispose();
  return target;
}

export function light({ renderer, scene, sun, size, around = 1 }) {
  const env = surroundings(renderer), way = sun.position.clone().normalize();
  scene.environment = env.texture; scene.environmentIntensity = around;   // how strongly the surroundings light: low at night
  if (size) {
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFSoftShadowMap;
    sun.castShadow = true; sun.shadow.mapSize.set(size, size); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.radius = 3;
    scene.add(sun.target);
  }
  return {
    // the sun's shadows cover what the scene holds, and every lit mesh gives and takes them
    cover(centre, points) {
      if (!size) return;
      const r = points.reduce((m, p) => Math.max(m, p.distanceTo(centre)), 1) * 1.4 + 2, cam = sun.shadow.camera;
      sun.target.position.copy(centre); sun.position.copy(centre).addScaledVector(way, r * 2);
      cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.near = 0.1; cam.far = r * 4; cam.updateProjectionMatrix();
      scene.traverse(o => { if (!o.isMesh || !o.material.isMeshStandardMaterial) return; o.receiveShadow = true; o.castShadow = !o.userData.backdrop && !o.material.transparent; });
    },
    dispose() { env.dispose(); sun.dispose(); },
  };
}

// a soft dark patch under each footprint { x, z, w, d } at height y: the shading where a thing meets what it stands on
export function contactShade(feet, { y = 0.02, spread = 2.4, strength = 0.5 } = {}) {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d"); g.shadowColor = "#000"; g.shadowBlur = 14; g.shadowOffsetX = 128; g.fillStyle = "#000"; g.fillRect(16 - 128, 16, 32, 32);   // only the blur lands on the sheet
  const map = new CanvasTexture(c);
  const mesh = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: "#000000", map, transparent: true, opacity: strength, depthWrite: false }), Math.max(feet.length, 1));
  const m = new Matrix4();
  const size = new Vector3();
  feet.forEach((f, i) => mesh.setMatrixAt(i, m.makeRotationY(f.a || 0).scale(size.set(f.w * spread, 1, f.d * spread)).setPosition(f.x, y, f.z)));
  mesh.count = feet.length; mesh.frustumCulled = false; mesh.userData.backdrop = true;
  return mesh;
}
