// Black hole: your notes as lights in the disc of gas round a black hole, newest nearest the hole, coloured by topic.
// Light is bent by the hole's gravity, so the far side of the disc shows above and below it.
//   data.nodes[]  id, name, cluster, age (days since edited), inlinks
//   onOpen(id) a note · onAction("graph") when there is no note to show
// Lengths are in Schwarzschild radii (the event horizon is at r = 1): a light ray obeys a = -1.5 h² p / |p|^5, h = |p × v|.
import { Mesh, Points, PlaneGeometry, InstancedMesh, MeshBasicMaterial, BufferGeometry, Float32BufferAttribute, ShaderMaterial, PointsMaterial, CanvasTexture, WebGLRenderTarget, Scene, OrthographicCamera, Matrix4, Vector2, HalfFloatType, RepeatWrapping, LinearFilter } from "three";
import { special, topicName } from "../notes.js";
import { plural, named } from "../text.js";
import { tooFew } from "./few.js";

export const MOST = 600, BANDS = 8, FIRST = 3.6, OUTER = 12;
const SPAN = OUTER * 0.8 - FIRST, PICK = 0.5;   // how near a ray must pass a light
const PIXELS = { full: 900000, light: 450000, plain: 220000 };   // how many pixels the hole is worked out for, by what the computer affords (quality.js)
const chance = i => { const x = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x); };

// Where each note circles. Pure, so tests check it: { total, notes [{ id, name, cluster, links, age, band, r, angle, size }] } newest first
export function blackHoleLayout(data) {
  const own = data.nodes.filter(n => !special(n)).sort((p, q) => (p.age || 0) - (q.age || 0) || (p.id < q.id ? -1 : 1));
  const shown = own.slice(0, MOST), per = Math.max(1, Math.ceil(shown.length / BANDS));
  return { total: own.length, notes: shown.map((n, i) => {
    const band = Math.floor(i / per);
    return { id: n.id, name: n.name, cluster: n.cluster, links: n.inlinks || 0, age: n.age || 0, band,
      r: FIRST + ((band + 0.22 + 0.56 * chance(i)) / BANDS) * SPAN,   // scattered inside its band, never across the edge, where the next turns at another speed
      angle: ((((i % per) + 1.6 * chance(i + 999)) / per + band * 0.618) % 1) * Math.PI * 2,
      size: 0.2 + 0.06 * Math.min(4, Math.sqrt(n.inlinks || 0)) };
  }) };
}

// how far a note has turned after t: a whole band turns as one, so a note stays a dot
export const turned = (n, t) => n.angle + 0.56 * Math.pow(FIRST + ((n.band + 0.5) / BANDS) * SPAN, -1.5) * t;

// Follows a ray of light from the eye. Returns { fell, way, hits: [[x, z]] } where it crossed the disc's plane, in order.
export function trace(from, way, bend = 1) {
  let px = from[0], py = from[1], pz = from[2], vx = way[0], vy = way[1], vz = way[2];
  const h2 = (py * vz - pz * vy) ** 2 + (pz * vx - px * vz) ** 2 + (px * vy - py * vx) ** 2;
  const g = -1.5 * bend * h2, far = Math.hypot(px, py, pz) + 14, hits = [];
  let d = Math.hypot(px, py, pz), k = g / (d * d * d * d * d);
  for (let i = 0; i < 1200; i++) {
    if (d < 1) return { fell: true, way: [vx, vy, vz], hits };
    if (d > far && px * vx + py * vy + pz * vz > 0) break;
    const dt = Math.max(0.015, Math.min(2.5, 0.085 * (d - 0.75))), half = dt * 0.5;
    const ux = vx + k * px * half, uy = vy + k * py * half, uz = vz + k * pz * half;
    const qx = px + ux * dt, qy = py + uy * dt, qz = pz + uz * dt;
    d = Math.sqrt(qx * qx + qy * qy + qz * qz); k = g / (d * d * d * d * d);
    vx = ux + k * qx * half; vy = uy + k * qy * half; vz = uz + k * qz * half;
    if (py * qy < 0) { const at = py / (py - qy); hits.push([px + (qx - px) * at, pz + (qz - pz) * at]); }
    px = qx; py = qy; pz = qz;
  }
  return { fell: false, way: [vx, vy, vz], hits };
}

const SHADER = "precision highp float;\nuniform vec2 res;\nuniform mat4 invProj, camWorld;\nuniform float time, bend, beam, outer, spin, test, shownNotes;\nuniform sampler2D notes;\nconst float INNER = 3.0, FIRST = 3.6, BANDS = 8.0;\nfloat hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }\nfloat noise(vec3 x) {\n  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);\n  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),\n             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);\n}\nfloat fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p *= 2.13; a *= 0.52; } return s; }\n\nvec3 stars(vec3 d) {\n  vec3 col = vec3(0);\n  for (int k = 0; k < 3; k++) {\n    float scale = 90.0 * pow(2.1, float(k));\n    vec3 p = d * scale, cell = floor(p);\n    float h = hash(cell);\n    if (h > 0.93) {\n      vec3 at = vec3(hash(cell + 1.7), hash(cell + 9.2), hash(cell + 4.4)) * 0.6 + 0.2;\n      float s = smoothstep(0.22, 0.0, length(fract(p) - at)) * pow((h - 0.93) / 0.07, 3.0);\n      col += s * mix(vec3(1.0, 0.75, 0.55), vec3(0.65, 0.78, 1.0), hash(cell + 2.9)) * 3.0;\n    }\n  }\n  // a band of far-off dust, so the bending of the sky can be seen\n  float band = exp(-pow(dot(d, normalize(vec3(0.35, 0.9, 0.25))) * 3.2, 2.0));\n  float n = fbm(d * 4.0);\n  col += band * (vec3(0.07, 0.05, 0.11) * smoothstep(0.3, 0.8, n) + vec3(0.10, 0.06, 0.04) * pow(fbm(d * 11.0), 3.0) * 2.0);\n  return col;\n}\n\n// gas streaks: drawn twice, half a cycle apart, so the winding-up of the faster inner orbits never turns to mush\nfloat streaks(float r, float a) {\n  float w = 1.6 * pow(r, -1.5) * spin, sum = 0.0;\n  for (int k = 0; k < 2; k++) {\n    float ph = fract(time / 40.0 + 0.5 * float(k));\n    float ang = a - w * (ph * 40.0);\n    vec3 q = vec3(cos(ang) * 2.2, sin(ang) * 2.2, r * 2.4 + float(k) * 7.0);\n    float n = fbm(q) * 0.7 + fbm(vec3(q.xy * 2.5, q.z * 3.0)) * 0.45;\n    sum += n * (1.0 - abs(2.0 * ph - 1.0));\n  }\n  return sum;\n}\n\nvec3 heat(float t) {\n  vec3 c = mix(vec3(0.55, 0.07, 0.01), vec3(1.0, 0.38, 0.06), smoothstep(0.15, 0.55, t));\n  c = mix(c, vec3(1.0, 0.78, 0.48), smoothstep(0.55, 0.95, t));\n  return mix(c, vec3(0.80, 0.87, 1.0), smoothstep(1.05, 1.6, t));\n}\n\nvec4 disc(vec3 hit, vec3 ray) {\n  float r = length(hit.xz);\n  if (r < INNER || r > outer) return vec4(0);\n  float n = streaks(r, atan(hit.z, hit.x));\n  float t = pow(INNER / r, 0.75);\n  float edge = smoothstep(INNER, INNER + 0.5, r) * smoothstep(outer, outer * 0.62, r);\n  // gas on a circular orbit: its speed, and what that does to the light that reaches the eye\n  vec3 along = normalize(vec3(-hit.z, 0.0, hit.x));\n  float v = sqrt(0.5 / (r - 1.0));\n  float g = sqrt(1.0 - 1.0 / r) * sqrt(1.0 - v * v) / (1.0 - v * dot(along, -ray));\n  g = mix(1.0, g, beam);\n  float light = pow(t, 1.6) * pow(g, 3.0) * edge * (0.25 + 2.4 * pow(n, 3.0));\n  float alpha = clamp(edge * (0.35 + 0.9 * n * n), 0.0, 0.93);\n  vec3 rgb = heat(t * g * 1.15) * light * 3.2;\n  float span = max(outer * 0.8, FIRST + 2.0) - FIRST, k = (r - FIRST) / span;\n  if (shownNotes > 0.0 && k >= 0.0 && k < 1.0) {\n    // a whole band turns as one, so a note stays a dot\n    float mid = FIRST + (floor(k * BANDS) + 0.5) / BANDS * span;\n    float a = atan(hit.z, hit.x) - 0.56 * pow(mid, -1.5) * spin * time;\n    vec3 lit = textureLod(notes, vec2(a / 6.2831853, k), 0.0).rgb;\n    float there = max(lit.r, max(lit.g, lit.b)) * shownNotes;\n    rgb = rgb * (1.0 - 0.3 * shownNotes) * (1.0 - there * 0.75) + lit * 2.2 * shownNotes;\n    alpha = max(alpha, there);\n  }\n  return vec4(rgb, alpha);\n}\n\nvoid main() {\n  vec4 q0 = invProj * vec4(gl_FragCoord.xy / res * 2.0 - 1.0, 1.0, 1.0);\n  vec3 v = normalize(mat3(camWorld) * (q0.xyz / q0.w)), eye = camWorld[3].xyz;\n  vec3 p = eye, col = vec3(0);\n  float h2 = dot(cross(p, v), cross(p, v)), through = 1.0, far = length(eye) + 14.0;\n  bool fell = false;\n  for (int i = 0; i < 320; i++) {\n    float r = length(p);\n    if (r < 1.0) { fell = true; break; }\n    if (r > far && dot(p, v) > 0.0) break;\n    float dt = clamp(0.085 * (r - 0.75), 0.015, 2.5);\n    vec3 a = -1.5 * bend * h2 * p / pow(r, 5.0);\n    vec3 vh = v + a * dt * 0.5, q = p + vh * dt;\n    float rq = length(q);\n    v = vh - 1.5 * bend * h2 * q / pow(rq, 5.0) * dt * 0.5;\n    if (p.y * q.y < 0.0 && test < 0.5) {\n      vec4 d = disc(mix(p, q, p.y / (p.y - q.y)), normalize(vh));\n      col += through * d.a * d.rgb; through *= 1.0 - d.a;\n      if (through < 0.02) break;\n    }\n    p = q;\n  }\n  // a ray still circling after every step has all but fallen in\n  if (!fell && length(p) > 2.5) col += through * (test > 0.5 ? vec3(1.0) : stars(normalize(v)));\n  gl_FragColor = vec4(col, 1);\n}";
const FLAT = "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }";

// the showcase's tour: a slow swing round, a dive to the edge of the disc, back out. [seconds, yaw, pitch, distance]
const TOUR = [[0, 0.4, 0.14, 26], [9, 1.5, 0.05, 15], [17, 2.6, 0.02, 9], [25, 3.6, 0.42, 13], [33, 4.6, 1.25, 26], [42, 6.6832, 0.14, 26]];
export function tourPose(t) {
  t %= TOUR[TOUR.length - 1][0];
  const i = TOUR.findIndex(k => k[0] > t), a = TOUR[i - 1], b = TOUR[i], x = (t - a[0]) / (b[0] - a[0]), s = x * x * (3 - 2 * x), mix = k => a[k] + (b[k] - a[k]) * s;
  return { yaw: mix(1), pitch: mix(2), dist: mix(3) };
}

export const blackhole = {
  id: "blackhole", name: "Black hole", time: true, goal: "See what you changed lately, circling closest to the middle.", hint: "Your notes as lights in the disc of gas round a black hole.",
  home: { yaw: 0.4, pitch: 0.12, dist: 34, min: 6, max: 90, fill: 0.96, minPitch: -1.4, maxPitch: 1.4 }, night: true, drift: 0.035,
  stage: { middle: true, fog: false, ambient: 0.4, glow: { strength: 0.45, radius: 0.6, threshold: 0.7 } },
  actions: ["graph"],
  build({ stage, frame, orbit, data, onOpen, onAction, theme, invalidate, play }) {
    const L = blackHoleLayout(data);
    if (!L.notes.length) return tooFew(frame, onAction, plural(data.nodes.length, "note"), ["The Black hole needs at least one note that is not a person or a map."]);
    const colour = c => (c < 0 ? theme.muted : theme.palette[(c || 0) % theme.palette.length]);   // -1: in no topic
    const topics = new Map(data.clusters.map(c => [c.id, topicName(c)]));
    // the lights: a turn of the disc from left to right, inner edge to outer from top to bottom
    const sheet = document.createElement("canvas"); sheet.width = 1024; sheet.height = 256;
    const c = sheet.getContext("2d");
    let hides = () => false;
    const lit = () => L.notes.filter(n => !hides(n.id));
    const lamps = () => { c.globalCompositeOperation = "source-over"; c.globalAlpha = 1; c.fillStyle = "#000"; c.fillRect(0, 0, 1024, 256); c.globalCompositeOperation = "lighter"; L.notes.forEach((n, i) => {
      if (hides(n.id)) return;
      const x = (n.angle / (Math.PI * 2)) * 1024, y = ((n.r - FIRST) / SPAN) * 256, rx = (n.size / n.r / (Math.PI * 2)) * 1024, ry = (n.size / SPAN) * 256;
      for (const at of [x - 1024, x, x + 1024]) {
        c.save(); c.translate(at, y); c.scale(rx, ry);
        const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
        g.addColorStop(0, "#fff"); g.addColorStop(0.3, colour(n.cluster)); g.addColorStop(0.6, colour(n.cluster)); g.addColorStop(1, "#000");
        c.fillStyle = g; c.globalAlpha = 1 - 0.45 * (i / L.notes.length); c.fillRect(-1, -1, 2, 2);
        c.restore();
      }
    }); };
    lamps();
    const lights = new CanvasTexture(sheet);
    Object.assign(lights, { flipY: false, generateMipmaps: false, minFilter: LinearFilter, wrapS: RepeatWrapping });
    // the hole is worked out off screen, at no more pixels than a graphics card keeps up with, then laid behind everything
    const target = new WebGLRenderTarget(2, 2, { type: HalfFloatType });
    const hole = new ShaderMaterial({ vertexShader: FLAT, fragmentShader: SHADER, depthTest: false, depthWrite: false,
      uniforms: { res: { value: new Vector2() }, invProj: { value: new Matrix4() }, camWorld: { value: new Matrix4() }, time: { value: 0 }, bend: { value: 1 }, beam: { value: 1 }, outer: { value: OUTER }, spin: { value: 1 }, test: { value: 0 }, shownNotes: { value: 1 }, notes: { value: lights } } });
    const offScene = new Scene(), offCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new Mesh(new PlaneGeometry(2, 2), hole);
    quad.frustumCulled = false; offScene.add(quad);
    const shown = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: "uniform sampler2D src; varying vec2 at; void main() { gl_FragColor = vec4(texture2D(src, at).rgb, 1.0); }", uniforms: { src: { value: target.texture } }, depthTest: false, depthWrite: false }));
    shown.frustumCulled = false; shown.renderOrder = -5; shown.userData.backdrop = true;
    stage.scene.add(shown);
    // never drawn: the circle the disc fills and the height its far side is bent to, for the camera to frame
    // (one instance for each point: any other mesh is measured by its box, whose corners reach far past a round disc)
    const rim = [[0, 5, 0], [0, -5, 0]];
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; rim.push([Math.cos(a) * OUTER, 0, Math.sin(a) * OUTER]); }
    const edge = new InstancedMesh(new BufferGeometry(), new MeshBasicMaterial({ visible: false }), rim.length);
    rim.forEach((p, i) => edge.setMatrixAt(i, new Matrix4().makeTranslation(...p)));
    edge.frustumCulled = false; stage.scene.add(edge);

    let time = 0, open = null, touring = false, tourAt = 0;
    const size = new Vector2();
    const paint = () => {
      stage.renderer.getDrawingBufferSize(size);
      const k = Math.min(1, Math.sqrt(PIXELS[stage.quality] / Math.max(1, size.x * size.y))), w = Math.max(2, Math.round(size.x * k)), h = Math.max(2, Math.round(size.y * k));
      if (target.width !== w || target.height !== h) target.setSize(w, h);
      stage.camera.updateMatrixWorld();
      const u = hole.uniforms;
      u.res.value.set(w, h); u.invProj.value.copy(stage.camera.projectionMatrixInverse); u.camWorld.value.copy(stage.camera.matrixWorld); u.time.value = time;
      stage.renderer.setRenderTarget(target); stage.renderer.render(offScene, offCamera); stage.renderer.setRenderTarget(null);
    };
    const at = n => { const a = turned(n, time); return [Math.cos(a) * n.r, 0, Math.sin(a) * n.r]; };
    const days = n => (n.age < 1 ? "changed today" : n.age < 2 ? "changed yesterday" : `changed ${Math.round(n.age)} days ago`);
    const key = n => ({ kind: "note", id: n.id, tip: `${n.name} · ${topics.get(n.cluster) || "no topic"} · ${days(n)} · ${plural(n.links, "link")} to it` });
    // the note whose light a ray of the screen reaches, the bent way the picture was drawn
    const pickAt = ({ from, way }) => {
      for (const [x, z] of trace(from, way, hole.uniforms.bend.value).hits) {
        const r = Math.hypot(x, z), a = Math.atan2(z, x);
        if (r < FIRST - PICK || r > FIRST + SPAN + PICK) continue;
        let best = null, near = PICK;
        for (const n of L.notes) {
          if (Math.abs(r - n.r) >= near || hides(n.id)) continue;
          const gap = a - turned(n, time), d = Math.hypot(r - n.r, Math.atan2(Math.sin(gap), Math.cos(gap)) * r);
          if (d < near) { near = d; best = n; }
        }
        if (best) return key(best);
      }
      return null;
    };
    const stat = () => (L.total > MOST ? `${MOST} of ${L.total} notes` : plural(L.total, "note")) + ", newest nearest the hole";
    const controls = () => {
      frame.controls({ lines: ["Tap a light to open its note"], buttons: [
        ...(play.on ? [{ label: touring ? "Stop tour" : "Tour", title: touring ? "Stop the camera where it is" : "Fly round the black hole", run: () => { touring = !touring; tourAt = 0; controls(); invalidate(); } }] : []),
      ] });
    };
    const newest = L.notes[0];
    frame.stat(stat());
    frame.explain({
      plain: "Picture a black hole with gas circling it. Each coloured light in the gas is one of your notes, and the ones you changed most lately circle closest to the middle. The arc over the top is the far side of the disc: gravity bends its light toward you.",
      about: `The ${MOST} most recently changed notes are drawn, in ${BANDS} rings, newest innermost. A light is the colour of its topic and wider the more notes link to it. The black circle is about 2.6 times as wide as the hole, because light that passes close falls in. One side is brighter because its gas is coming toward you. The gas is drawn for looks.`,
      legend: [{ color: colour(newest.cluster), text: "light = a note, colour = topic, wider = more notes link to it" }, { color: "#ff8a3d", text: "orange streaks = gas, drawn for looks" }],
      insights: [{ text: `Last changed: ${named(newest.name)}`, label: "Open", run: () => onOpen(newest.id) }],
    });
    controls();
    return {
      targets: () => L.notes.map(n => ({ at: at(n), r: n.size, key: key(n) })),
      pickAt,
      click: k => onOpen(k.id),
      frame: paint,
      tick(t, dt) {
        time += dt;
        if (!touring) return;
        tourAt += dt;
        const p = tourPose(tourAt);
        orbit.set({ yaw: p.yaw, pitch: p.pitch, dist: (p.dist / 26) * this.home });
      },
      home: blackhole.home.dist,
      update() {},
      stat,
      today: () => ({ text: `You last changed ${named(newest.name)}.`, label: "Open", run: () => onOpen(newest.id) }),
      dispose() { target.dispose(); lights.dispose(); hole.dispose(); quad.geometry.dispose(); },
      hide(is) { hides = is; lamps(); lights.needsUpdate = true; },
      api: { lit: () => lit().map(n => n.id), layout: () => L },
    };
  },
};
