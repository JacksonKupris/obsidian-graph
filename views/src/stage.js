// The one stage every scene and the benchmark draw on: renderer, camera, lights, sizing and teardown.
// A scene adds its meshes to stage.scene and never makes its own renderer.
//   fog    [near, far] in stage units, or false
//   light  "fixed" (a sun over the scene) or "camera" (over the viewer's left shoulder however the model is turned,
//          as a model held in the hand is lit)
//   glow   { strength, radius, threshold } turns on the cinematic look: a bloom, so bright parts shine, with smoothed edges
//          and colours drawn as themselves (only what is brighter than the screen can show is eased down)
import { WebGLRenderer, Scene, PerspectiveCamera, AmbientLight, DirectionalLight, Color, Fog, Box3, Matrix4, Vector3, Mesh, SphereGeometry, MeshBasicMaterial, BackSide, Float32BufferAttribute, Points, BufferGeometry, PointsMaterial, CustomToneMapping, ShaderChunk, WebGLRenderTarget, HalfFloatType, Vector2, CustomBlending } from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { LEVELS, qualityOf, gpuName, measured } from "./quality.js";
import { KINDS, light as litUp, contactShade } from "./lit.js";
import { makeOccluder } from "./occlude.js";

const WIDE = 50, LONG = 9;
const NEAR = 1.12;   // how much wider than the bulk the whole model may be and still be framed entire   // the camera's angle of view, in degrees
// A topic's colour says which topic it is, so tone mapping leaves everything up to 0.76 exactly as it was lit and eases only
// the brighter rest towards white (the shoulder of three's neutral curve, without the part that darkens every colour).
ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace("vec3 CustomToneMapping( vec3 color ) { return color; }",
  `vec3 CustomToneMapping( vec3 color ) {
    color *= toneMappingExposure;
    float peak = max( color.r, max( color.g, color.b ) );
    if ( peak < 0.05 ) return color * ( 0.35 + 13.0 * peak );   // night skies and shadows stay deep, as the views were drawn
    if ( peak < 0.76 ) return color;
    float shown = 1.0 - 0.0576 / ( peak - 0.52 );
    color *= shown / peak;
    return mix( color, vec3( shown ), 1.0 - 1.0 / ( 0.15 * max( peak - 1.0, 0.0 ) + 1.0 ) );
  }`);
export function makeStage(el, t, { fog = [40, 120], light = "fixed", ambient = 0.6, glow = null, whole = false, middle = false, quality = null, lit = false, sun: sunlight = 2.2, toSun = [20, 30, 25], around = 1, watch: watching = quality == null, clock = () => performance.now() } = {}) {
  let level = quality || qualityOf({ gpu: gpuName(), phone: !!globalThis.matchMedia?.("(pointer: coarse)").matches }), afford = LEVELS[level], times = [];
  let watch = watching;
  const renderer = new WebGLRenderer({ antialias: afford.samples > 0 });
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, afford.ratio));
  renderer.setClearColor(new Color(t.bg));
  el.appendChild(renderer.domElement);
  if (glow) renderer.toneMapping = CustomToneMapping;
  const scene = new Scene();
  if (fog) scene.fog = new Fog(new Color(t.bg), fog[0], fog[1]);
  const camera = new PerspectiveCamera(WIDE, 1, 0.1, 400);
  scene.add(new AmbientLight(0xffffff, lit ? ambient * 0.35 : ambient));   // lit: the surroundings fill the shade
  const sun = new DirectionalLight(0xffffff, sunlight);
  if (light === "camera") { sun.position.set(-0.5, 0.9, 0.45); camera.add(sun); camera.add(sun.target); sun.target.position.set(0, 0, -1); scene.add(camera); }
  else { sun.position.set(...toSun); scene.add(sun); }
  const lights = lit ? litUp({ renderer, scene, sun, size: afford.shadows, around }) : null;
  function resize() {
    const w = el.clientWidth || 300, h = el.clientHeight || 300;
    renderer.setSize(w, h);
    if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); }
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  // the cinematic pass chain: the scene, a bloom of its brightest parts, then tone mapping to the screen
  let composer = null;
  if (glow) {
    // the renderer's own antialias does not reach an off-screen target, so the passes draw into one that smooths for itself
    composer = new EffectComposer(renderer, new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: afford.samples }));
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new UnrealBloomPass(new Vector2(256, 256), glow.strength ?? 0.8, glow.radius ?? 0.6, glow.threshold ?? 0.55));
    composer.addPass(new OutputPass());
  }
  resize();
  // frames that run slow cost a level (quality.js's rule), unless the host fixed the quality
  function step(next) {
    level = next; afford = LEVELS[level];
    renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, afford.ratio));
    sun.shadow.map?.dispose(); sun.shadow.map = null;
    if (afford.shadows) sun.shadow.mapSize.set(afford.shadows, afford.shadows);
    else if (renderer.shadowMap.enabled) { renderer.shadowMap.enabled = false; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); }
    if (composer) for (const target of [composer.renderTarget1, composer.renderTarget2]) { target.samples = afford.samples; target.dispose(); }
    resize();
  }
  // Where the scene really is: its centre and a radius that holds the bulk of what is drawn, so a layout of any scale (a few
  // units or a few thousand) is framed the same way. The centre is the middle of each axis's 2nd to 98th percentile range and the radius reaches the 98th
  // percentile of their distance from it, so a few far outliers (one stray note) do not shrink the rest to a speck.
  // fit(view) is called when the scene is built, changes or its pane does: it finds how far back the opening view stands, and
  // where on the canvas it is centred, so the model fills the room the controls leave. orbit() then looks at the centre from
  // that distance, in proportion. changed() says whether what the scene holds is not what fit() last measured.
  const centre = new Vector3(), tmp = new Vector3(), box = new Box3(), at = new Vector3(), mat = new Matrix4(), corner = new Vector3(); let fitK = 1, seen = "", shift = [0, 0], reachOf = { x: 0, y: 0, z: 0 };
  const eye = new Vector3(); let from = null, along = 1;   // framed(): the framing it is leaving, and how far it has come
  // a backdrop (the sky, the ground under a city: userData.backdrop) is not what the scene holds: it is never framed or measured
  const holds = () => { let n = 0; scene.traverse(o => { if ((o.isMesh || o.isLine || o.isPoints) && !o.userData.backdrop) n += 1 + (o.isInstancedMesh ? o.count : 0) + (o.geometry && o.geometry.attributes.position ? o.geometry.attributes.position.count : 0); }); return n; };
  // whole: a scene where nothing is a stray (every Subway line is read) is framed to hold all of it
  const low = whole ? 0 : 0.02, high = whole ? 1 : 0.98;
  const mid = v => { v.sort((p, q) => p - q); const n = v.length; return (v[Math.floor(n * low)] + v[Math.min(n - 1, Math.floor(n * high))]) / 2; };
  // a point for each instance and the eight corners of each other mesh, line or cloud: what fit() and extent() measure
  function drawn() {
    scene.updateMatrixWorld(true);   // a scaled or turned parent (the Cas9 model) must be in place before it is measured
    const pts = [];
    scene.traverse(o => {
      if (!(o.isMesh || o.isLine || o.isPoints) || o.userData.backdrop) return;
      if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, mat); pts.push(at.setFromMatrixPosition(mat).applyMatrix4(o.matrixWorld).clone()); }
      else { box.makeEmpty().expandByObject(o); if (!box.isEmpty()) for (let k = 0; k < 8; k++) pts.push(corner.set(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z).clone()); }
    });
    return pts.filter(p => Number.isFinite(p.x + p.y + p.z));
  }
  // view: { dist (the scene's opening distance), yaw, pitch, long (the lens of the opening view), room: { top, bottom } in
  // CSS pixels of the canvas, fill (how much of the room the model takes; a scene with names round its rim asks for less), also (points the model
  // will reach, for one that moves: they are framed with what is drawn now), keep (points never treated as strays, such as the room names need) }.
  // Returns the share of the room the fitted model covers, so two opening angles can be compared.
  function fit({ dist: homeDist, yaw, pitch, long = false, room, fill = 0.92, also = [], keep = [] }) {
    const good = drawn().concat(also.map(p => new Vector3(p[0], p[1], p[2])));
    seen = holds(); shift = [0, 0]; fitK = 1;
    if (!good.length) { centre.set(0, 0, 0); return 0; }
    // middle: a scene built round its origin keeps that point in the middle of the picture, whatever perspective does to the near side
    if (middle) centre.set(0, 0, 0); else centre.set(mid(good.map(p => p.x)), mid(good.map(p => p.y)), mid(good.map(p => p.z)));
    const W = renderer.domElement.clientWidth || 1, H = renderer.domElement.clientHeight || 1;
    const top = room ? room.top : 0, bottom = room ? room.bottom : H, tall = Math.max(0.3 * H, bottom - top);
    const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
    // each point as the camera sees it: how far towards the camera, to the side and up from the centre
    const parts = good.concat(keep.map(p => new Vector3(p[0], p[1], p[2]))).map(p => {
      const x = p.x - centre.x, y = p.y - centre.y, z = p.z - centre.z;
      return [x * sy * cp + y * sp + z * cy * cp, x * cy - z * sy, -x * sy * sp + y * cp - z * cy * sp];
    });
    const lens = long ? LONG : WIDE, half = Math.tan((lens * Math.PI) / 360), further = Math.tan((WIDE * Math.PI) / 360) / half;
    // only a true stray may fall outside the room: when everything is barely wider than the bulk, all of it is framed
    const span = all => {
      const kept = all.slice(good.length), v = all.slice(0, good.length).sort((a, b) => a - b), a = v[Math.floor(v.length * low)], b = v[Math.min(v.length - 1, Math.floor(v.length * high))];
      const [from, to] = v[v.length - 1] - v[0] <= (b - a) * NEAR ? [v[0], v[v.length - 1]] : [a, b];
      return [Math.min(from, ...kept), Math.max(to, ...kept)];
    };
    // the box on the screen from that far, in the canvas's own -1 to 1; null when part of the model is behind the camera
    const boxAt = far => {
      const d = far * further, xs = [], ys = [];
      for (const [near, side, up] of parts) { const depth = d - near; if (depth <= camera.near) return null; xs.push(side / (depth * half * (W / H))); ys.push(up / (depth * half)); }
      const both = ([a, b]) => (middle ? [-Math.max(-a, b), Math.max(-a, b)] : [a, b]);
      return { x: both(span(xs)), y: both(span(ys)) };
    };
    const inside = b => !!b && b.x[1] - b.x[0] <= 2 * fill && b.y[1] - b.y[0] <= (2 * fill * tall) / H;
    let lo = 0, hi = 1;
    while (!inside(boxAt(hi)) && hi < 1e7) hi *= 2;
    for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (inside(boxAt(m))) hi = m; else lo = m; }
    const b = boxAt(hi);
    if (!b) return 0;
    lights?.cover(centre, good);
    fitK = hi / homeDist;
    reachOf = { x: 0, y: 0, z: 0 }; for (const p of good) for (const k of ["x", "y", "z"]) reachOf[k] = Math.max(reachOf[k], Math.abs(p[k] - centre[k]) / fitK);
    shift = [((b.x[0] + b.x[1]) / 2) * (W / 2), ((1 - (b.y[0] + b.y[1]) / 2) / 2) * H - (top + tall / 2)];
    return ((b.x[1] - b.x[0]) / 2) * ((b.y[1] - b.y[0]) / 2) * (H / tall);
  }
  let dome = null;
  // the framing the camera uses: what fit() found, or part way there from an earlier one
  const mix = (a, b) => a + (b - a) * along;
  const now = () => (from ? { centre: eye.copy(from.centre).lerp(centre, along), fitK: mix(from.fitK, fitK), shift: [mix(from.shift[0], shift[0]), mix(from.shift[1], shift[1])] } : { centre, fitK, shift });
  return {
    kinds: KINDS, material: (kind, color) => KINDS[kind](color), contact: contactShade,
    get quality() { return level; }, behind: makeOccluder(scene, camera), renderer, scene, camera, resize, canvas: renderer.domElement, fit, changed: () => holds() !== seen, centre,
    // the line of sight through a place on the canvas (CSS pixels), in stage units: { from, way }
    ray(x, y) {
      const el = renderer.domElement, aim = new Vector3((x / (el.clientWidth || 1)) * 2 - 1, 1 - (y / (el.clientHeight || 1)) * 2, 0.5);
      camera.updateMatrixWorld();
      aim.unproject(camera).sub(camera.position).normalize();
      return { from: camera.position.toArray(), way: aim.toArray() };
    },
    // where on the canvas (CSS pixels) the point the camera looks at is shown
    aim: () => { const m = now().shift; return { x: (renderer.domElement.clientWidth || 1) / 2 - m[0], y: (renderer.domElement.clientHeight || 1) / 2 - m[1] }; },
    // a place of the scene as orbit() counts it: from the middle, the framing's scale taken out (step: a distance, not a place)
    place([x, y, z], step = false) { const m = now(), c = step ? { x: 0, y: 0, z: 0 } : m.centre; return { x: (x - c.x) / m.fitK, y: (y - c.y) / m.fitK, z: (z - c.z) / m.fitK }; },
    // how far what it holds reaches from the middle, counted the same way
    half: () => reachOf,
    // the framing in force; framed(was, share) shows one part way from an earlier framing to the one fit() last found
    framing: () => { const m = now(); return { centre: m.centre.clone(), fitK: m.fitK, shift: [...m.shift] }; },
    framed(was, share) { from = share < 1 ? was : null; along = share; },
    // where the bulk of what is drawn sits on the canvas as the camera stands: { left, top, right, bottom, width, height }
    // in CSS pixels, cut to the canvas, strays left out as in fit(). null when nothing is in front of the camera.
    // keep: the points fit() was told to hold, so a rim the scene has promised to show counts as filled
    extent(keep = []) {
      camera.updateMatrixWorld();
      const w = renderer.domElement.clientWidth, h = renderer.domElement.clientHeight, xs = [], ys = [];
      const kx = [], ky = [], place = (p, x, y) => { p.applyMatrix4(camera.matrixWorldInverse); if (-p.z <= camera.near) return; p.applyMatrix4(camera.projectionMatrix); x.push(((p.x + 1) / 2) * w); y.push(((1 - p.y) / 2) * h); };
      for (const p of drawn()) place(p, xs, ys);
      for (const p of keep) place(new Vector3(...p), kx, ky);
      if (!xs.length) return null;
      const range = (v, held, end) => { v.sort((a, b) => a - b); return [Math.min(v[Math.floor(v.length * low)], ...held), Math.max(v[Math.min(v.length - 1, Math.floor(v.length * high))], ...held)].map(n => Math.max(0, Math.min(end, n))); };
      const [left, right] = range(xs, kx, w), [top, bottom] = range(ys, ky, h);
      return { left, top, right, bottom, width: w, height: h };
    },
    // the camera stands back as far as fit() found, and the fog with it, or the scene would fade into it
    // long: seen from far off through a narrow lens (the same size on screen, next to no perspective); a share of 1 is part way
    // pan: how far the point looked at is from the middle, as place() counts it
    orbit(yaw, pitch, far, pan, long = false) {
      const m = now(), back = m.fitK, dist = far * back, shift = m.shift;
      const fov = WIDE + (LONG - WIDE) * +long, away = dist * (Math.tan((WIDE * Math.PI) / 360) / Math.tan((fov * Math.PI) / 360)), extra = away - dist;
      const end = Math.max(400, away * 3);
      const W = renderer.domElement.clientWidth || 1, H = renderer.domElement.clientHeight || 1, v = camera.view;
      if (camera.fov !== fov || camera.far !== end || !v || v.offsetX !== shift[0] || v.offsetY !== shift[1] || v.fullWidth !== W || v.fullHeight !== H) {
        camera.fov = fov; camera.far = end; camera.setViewOffset(W, H, shift[0], shift[1], W, H);   // updates the projection too
      }
      const at = pan ? tmp.set(m.centre.x + pan.x * back, m.centre.y + (pan.y || 0) * back, m.centre.z + pan.z * back) : m.centre;
      if (fog) { scene.fog.near = fog[0] * back + extra; scene.fog.far = fog[1] * back + extra; }
      camera.position.set(at.x + Math.sin(yaw) * Math.cos(pitch) * away, at.y + Math.sin(pitch) * away, at.z + Math.cos(yaw) * Math.cos(pitch) * away);
      camera.lookAt(at);
      if (dome) dome.position.copy(camera.position);
      camera.updateMatrixWorld();   // so a pick or a label placed before the next frame uses this view
    },
    // a sky around the viewer: `haze` at the horizon and below (the fog takes it, so the ground fades into the sky), rising to
    // `top` overhead; stars, when asked for, are that many points in the upper sky, or all round for a view in open space; far: things too far off to come nearer (a planet, the sun), placed from the viewer.
    // It travels with the camera.
    sky({ top, haze, stars = 0, starColor = "#ffffff", allRound = false, far = [] }) {
      if (dome) { scene.remove(dome); dome.traverse(o => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } }); }
      const R = 300, geo = new SphereGeometry(R, 24, 16), p = geo.getAttribute("position"), col = [], a = new Color(haze), b = new Color(top), c = new Color();
      for (let i = 0; i < p.count; i++) { const u = Math.max(0, Math.min(1, p.getY(i) / R / 0.5)); c.copy(a).lerp(b, u * u * (3 - 2 * u)); col.push(c.r, c.g, c.b); }
      geo.setAttribute("color", new Float32BufferAttribute(col, 3));
      dome = new Mesh(geo, new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false, depthTest: false, depthWrite: false }));
      dome.renderOrder = -10; dome.frustumCulled = false; dome.userData.backdrop = true;
      if (stars > 0) {
        const pts = [];
        for (let i = 0; i < stars; i++) { const yaw = ((i * 2654435761) % 6283) / 1000, share = ((i * 40503) % 1000) / 1000, up = allRound ? share * 1.94 - 0.97 : 0.12 + share * 0.85, flat = Math.sqrt(1 - up * up); pts.push(Math.cos(yaw) * flat * R * 0.98, up * R * 0.98, Math.sin(yaw) * flat * R * 0.98); }
        const s = new Points(new BufferGeometry().setAttribute("position", new Float32BufferAttribute(pts, 3)), new PointsMaterial({ color: starColor, size: 1.6, sizeAttenuation: false, fog: false, depthTest: false, depthWrite: false, blending: CustomBlending, opacity: 0.8 }));   // not `transparent`: those are drawn last, so the stars would shine through the model
        s.renderOrder = -9; s.frustumCulled = false; s.userData.backdrop = true; dome.add(s);
      }
      for (const o of far) { o.frustumCulled = false; o.userData.backdrop = true; dome.add(o); }
      scene.add(dome); dome.position.copy(camera.position);
      renderer.setClearColor(a); if (fog) scene.fog.color.copy(a);
    },
    // with nothing to draw (an empty state), no glow: its passes would shift the theme's background
    render() {
      const timed = watch && level !== "plain", from = timed ? clock() : 0;
      if (composer && scene.children.some(o => o.isMesh || o.isPoints || o.isLine || o.isGroup)) composer.render(); else renderer.render(scene, camera);
      if (!timed) return;
      renderer.getContext().finish(); times.push(clock() - from);   // waits for the drawing, so only while still deciding
      if (times.length < 20) return;
      const next = measured(level, times);
      if (next === level) watch = false; else { times.length = 0; step(next); this.render(); }
    },
    // one frame, counted: draw calls and triangles of every pass, and the time until the drawing has finished
    cost() {
      const info = renderer.info; info.autoReset = false; info.reset();
      const t = performance.now(); this.render(); renderer.getContext().finish();
      const out = { calls: info.render.calls, triangles: info.render.triangles, ms: performance.now() - t };
      info.autoReset = true; return out;
    },
    // the picture as a PNG data URL: drawn and read in one step, since WebGL clears its buffer after a frame is shown
    snapshot() { this.render(); return renderer.domElement.toDataURL("image/png"); },
    dispose() {
      scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); if (o.isInstancedMesh) o.dispose(); });
      if (composer) composer.dispose();
      lights?.dispose();
      renderer.dispose(); renderer.forceContextLoss();   // freed now, not when the browser tidies up: only about 16 can be open
      renderer.domElement.remove();
    },
  };
}
