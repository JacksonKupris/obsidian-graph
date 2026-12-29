// Natural splits: the vault as a metal plate shaken until sand draws on it (Chladni's figures). Notes stand on the plate, and the
// written links decide the shapes it can shake in (the eigenvectors of the graph Laplacian, modes.js). Sand is thrown wherever the
// plate moves and lies where it does not (models/chladni.js), so it collects on the line between the two groups of notes.
// Amber swings up while blue swings down. Split 1 is the cleanest cut of the vault into two halves.
//   data.nodes[] the rest as importance needs · data.links the written links (kind "link")
//   inputs.selected the host's selected note · onOpen(id) a note · onAction("graph")
import { faint } from "../models/tissue-field.js";
import { InstancedMesh, SphereGeometry, MeshStandardMaterial, Matrix4, Color, PlaneGeometry, Mesh, BufferGeometry, BufferAttribute, LineSegments, LineBasicMaterial, Float32BufferAttribute, BoxGeometry, CylinderGeometry, ShaderMaterial, DoubleSide, Points, PointsMaterial, Vector2 } from "three";
import { blend, shaker, plateSand, REST } from "../models/chladni.js";
import { modeInsights } from "../insights.js";
import { plural, clip } from "../text.js";
import { GLOW } from "../light.js";
import { vaultModes, halves, sideOf } from "../modes.js";

const FULL_LINKS = 150;   // up to this many links, each is drawn at full strength
export const UP = "#f59e0b", DOWN = "#38bdf8", SAND = "#f3e3b5", HALF = 16, RISE = 0.8;
const INNER = 13, SOFT = 16, SEG = 96, GRAINS = 45000, FEW = 22000, SIFT = 0.012, STRIKE = 1.8, SETTLE = 5;   // how far in the notes stand; a second's share of new sand; a strike's seconds; the seconds of shaking a held picture has had

const PLATE_V = `attribute float swing; uniform float amp, wave, fade, age; uniform vec2 from; varying float vSwing; varying vec3 vAt;
void main() {
  vec3 p = position; p.y = swing * amp * wave;
  if (fade > 0.0) { float r = distance(p.xz, from), front = age * 14.0; if (r < front) p.y += sin((front - r) * 1.3) * fade * fade * 1.1 / (1.0 + r * 0.12); }
  vSwing = swing; vec4 w = modelViewMatrix * vec4(p, 1.0); vAt = w.xyz; gl_Position = projectionMatrix * w;
}`;
const PLATE_F = `uniform vec3 up, down; uniform float wave, half_; varying float vSwing; varying vec3 vAt;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 n = normalize(cross(dFdx(vAt), dFdy(vAt))), eye = normalize(-vAt);
  float glance = pow(clamp(dot(reflect(-eye, n), normalize(vec3(-0.35, 0.75, 0.55))), 0.0, 1.0), 14.0);
  vec3 steel = vec3(0.010, 0.014, 0.024) + vec3(0.05, 0.065, 0.095) * glance;
  float a = clamp(abs(vSwing), 0.0, 1.0);
  vec3 lit = (vSwing > 0.0 ? up : down) * pow(max(a, 0.0), 0.8) * (0.10 + 0.22 * abs(wave));
  gl_FragColor = vec4(steel + lit, 1.0);
  #include <colorspace_fragment>
}`;

export const modes = {
  id: "modes", name: "Natural splits", goal: "See where your notes fall into two groups, and which notes join them.", hint: "Where the vault divides most cleanly into halves: sand on a shaken plate collects on the border",
  home: { yaw: 0.5, pitch: 1.0, dist: 50, min: 14, max: 110 }, night: true, stage: { light: "camera", ambient: 0.55, glow: GLOW },
  actions: ["graph"],
  build({ stage, frame, data, inputs, onOpen, onAction, theme, invalidate, play }) {
    const V = vaultModes(data.nodes, data.links, { max: 80 }), n = V.ids.length;
    if (!V.modes.length) {
      const stat = () => plural(n, "linked note");
      frame.stat(stat());
      frame.controls({ at: "centre", lines: ["Natural splits needs a set of notes joined by written links.", `${plural(n, "note")} joined so far.`], buttons: [{ label: "Open the graph", title: "Open the graph", run: () => onAction("graph") }] });
      return { targets: () => [], click() {}, update() {}, stat, today: () => null, api: { empty: true } };
    }
    const byId = new Map(data.nodes.map(x => [x.id, x])), name = i => byId.get(V.ids[i]).name, at = new Map(V.ids.map((id, i) => [id, i]));
    const up = new Color(UP), down = new Color(DOWN), still = new Color("#33415c"), m = new Matrix4(), col = new Color();
    const add = o => { stage.scene.add(o); return o; };
    // the notes stand where their links put them, spread to fill the square plate
    const span = k => { const v = V.pos.map(p => p[k]), lo = Math.min(...v), hi = Math.max(...v); return V.pos.map(p => (hi > lo ? ((p[k] - lo) / (hi - lo)) * 2 - 1 : 0) * INNER); };
    const px = span(0), pz = span(1), places = px.map((x, i) => [x, pz[i]]), place = i => places[i];
    const size = i => 0.45 + (i < 6 ? 0.2 : 0);   // the most important notes are a little bigger

    // the plate, its edge and the post that shakes it: what moves it is under its middle
    const plateGeo = new PlaneGeometry(2 * HALF, 2 * HALF, SEG, SEG).rotateX(-Math.PI / 2), vcount = plateGeo.attributes.position.count;
    const swingAt = new Float32Array(vcount); plateGeo.setAttribute("swing", new BufferAttribute(swingAt, 1));
    const uniforms = { amp: { value: RISE }, wave: { value: 0 }, fade: { value: 0 }, age: { value: 0 }, from: { value: new Vector2() }, up: { value: up }, down: { value: down } };
    const skin = add(new Mesh(plateGeo, new ShaderMaterial({ uniforms, vertexShader: PLATE_V, fragmentShader: PLATE_F, side: DoubleSide })));
    const metal = new MeshStandardMaterial({ color: "#8b7a55", roughness: 0.35, metalness: 0.8 }), hardware = [];
    const part = (geometry, x, y, z) => { const o = add(new Mesh(geometry, metal)); o.position.set(x, y, z); o.userData.backdrop = true; hardware.push(o); return o; };
    for (const side of [-1, 1]) { part(new BoxGeometry(2 * HALF + 0.5, 0.18, 0.25), 0, -RISE - 0.2, side * (HALF + 0.12)); part(new BoxGeometry(0.25, 0.18, 2 * HALF), side * (HALF + 0.12), -RISE - 0.2, 0); }
    part(new CylinderGeometry(1.1, 1.6, 7, 32), 0, -RISE - 3.8, 0); part(new CylinderGeometry(5, 5.4, 1.2, 48), 0, -RISE - 7.8, 0);

    const count = stage.canvas.clientWidth < 600 ? FEW : GRAINS, points = new Float32Array(count * 3);
    const sandGeo = new BufferGeometry(); sandGeo.setAttribute("position", new BufferAttribute(points, 3));
    const sand = add(new Points(sandGeo, new PointsMaterial({ color: SAND, size: count === FEW ? 1.4 : 1.7, sizeAttenuation: false, transparent: true, opacity: 0.85, depthWrite: false })));
    sand.userData.backdrop = true; sand.frustumCulled = false; sand.renderOrder = 1;

    const beads = add(new InstancedMesh(new SphereGeometry(1, 20, 14), new MeshStandardMaterial({ roughness: 0.25, metalness: 0.1 }), n));
    const wire = new BufferGeometry(); wire.setAttribute("position", new BufferAttribute(new Float32Array(V.bars.length * 6), 3));
    const lines = add(new LineSegments(wire, new LineBasicMaterial({ color: theme.fg, transparent: true, opacity: 0.4, depthWrite: false })));
    lines.userData.backdrop = true; lines.frustumCulled = beads.frustumCulled = skin.frustumCulled = false;
    stage.sky({ top: "#02030a", haze: "#080c18" });

    let touching = false, settle = 0, k = 0, phase = play.on ? 0 : 0.25, selected = inputs.selected && at.has(inputs.selected) ? at.get(inputs.selected) : null, hovered = null;
    let struck = null, allLinks = false, field, shake, grains = null, drawn = 0;
    const mode = () => V.modes[k], wave = () => Math.sin(phase * 2 * Math.PI), height = new Float64Array(n);
    const split = () => halves(mode().vector), swing = i => mode().vector[i];
    const picked = () => (hovered != null ? hovered : selected);
    const stat = () => {
      const f = picked();
      if (f != null) return `${name(f)} · ${["in the other group", "on the line between the groups", "in one group"][sideOf(swing(f)) + 1]} (${Math.abs(swing(f)).toFixed(2)}) in split ${k + 1}`;
      const h = split();
      return `Split ${k + 1} of ${V.modes.length} · ${h.up.length} notes against ${h.down.length}`;
    };
    function controls() {
      const h = split(), said = [k === 0 ? "The cleanest split of the vault in two" : `${plural(h.up.length, "note")} against ${h.down.length}, ${h.rest.length} on the line between`];
      if (struck != null) said.push("Struck: the ripple is an opening effect, not part of the mode");
      frame.controls({ lines: said, buttons: [
        { label: "◀", title: "Previous split (cleaner)", off: k === 0, run: () => setMode(k - 1) },
        { label: `Split ${k + 1}`, title: "Back to split 1, the cleanest", run: () => setMode(0) },
        { label: "▶", title: "Next split (less clean)", off: k === V.modes.length - 1, run: () => setMode(k + 1) },
        { label: allLinks ? "Hide links" : "Links", title: allLinks ? "Hide the links" : "Show the links that shape the plate", run: () => { allLinks = !allLinks; controls(); shape(); invalidate(); } },
      ] });
    }
    function labels() {
      const out = [], v = mode().vector, hi = v.indexOf(Math.max(...v)), lo = v.indexOf(Math.min(...v)), f = picked();
      const tag = (i, color) => out.push({ text: clip(name(i), 34), at: [place(i)[0], 0, place(i)[1]], dy: -16, color });
      if (f != null) out.push({ text: clip(name(f), 34), at: [place(f)[0], 0, place(f)[1]], strong: true, dy: -18, run: () => open(f), title: `Open ${name(f)}` });
      else { tag(hi, UP); if (lo !== hi) tag(lo, DOWN); }
      frame.labels(out);
    }
    function explain() {
      const I = modeInsights({ bars: V.bars, vector: mode().vector, freq: mode().freq, k, count: V.modes.length }, name);
      frame.explain({ plain: I.plain, about: I.about, legend: [{ color: UP, text: "amber = one group of notes" }, { color: DOWN, text: "blue = the other group" }, { color: SAND, text: "sand = collects on the border between them" }],
        insights: I.insights.map(it => ({ text: it.text, label: it.label, run: () => { if (it.note != null) open(it.note); else { selected = null; setMode(k); } } })) });
    }
    function refresh() { labels(); frame.stat(stat()); }
    // the shape of this split: the plate's swing everywhere, and how hard each place shakes the sand
    function tune() {
      field = blend(places, mode().vector, SOFT); shake = shaker(field, HALF);
      const p = plateGeo.attributes.position;
      for (let g = 0; g < vcount; g++) swingAt[g] = Math.max(-1, Math.min(1, field(p.getX(g), p.getZ(g))));
      plateGeo.attributes.swing.needsUpdate = true;
      if (!grains) grains = plateSand((x, z) => shake(x, z), HALF, { count });
      if (!play.running) grains.settle(SETTLE);
    }
    function pour() {   // the sand where it lies: thrown grains are in the air, resting ones on the plate
      const a = grains.at, lift = grains.lift; drawn++;
      for (let i = 0; i < count; i++) {
        points[3 * i] = a[2 * i]; points[3 * i + 2] = a[2 * i + 1];
        points[3 * i + 1] = 0.07 + (lift[i] ? lift[i] * (0.25 + ((i * 7 + drawn * 3) % 11) / 11 * 0.9) : 0);
      }
      sandGeo.attributes.position.needsUpdate = true;
    }
    function shape() {   // what depends on the moment: heights, links, the ripple
      const v = mode().vector, s = wave();
      uniforms.wave.value = s;
      const fade = struck != null && selected != null ? 1 - struck / STRIKE : 0;
      uniforms.fade.value = fade; uniforms.age.value = struck || 0; if (fade > 0) uniforms.from.value.set(...place(selected));
      for (let i = 0; i < n; i++) {
        height[i] = v[i] * RISE * s;
        const [x, z] = place(i), f = i === picked(), r = size(i) * (f ? 1.5 : 1);
        m.makeScale(r, r * 0.75, r).setPosition(x, height[i] + r * 0.6, z); beads.setMatrixAt(i, m);
        if (sideOf(v[i])) col.copy(still).lerp(v[i] > 0 ? up : down, Math.min(1, Math.abs(v[i]) ** 0.8 * 1.25 + 0.3)); else col.set(theme.muted); if (f) col.set("#ffffff"); beads.setColorAt(i, col);
      }
      beads.instanceMatrix.needsUpdate = true; if (beads.instanceColor) beads.instanceColor.needsUpdate = true;
      const f = picked(), p = wire.attributes.position; let drawnBars = 0;
      for (const [i, j] of V.bars) {
        if (!allLinks && i !== f && j !== f) continue;
        p.setXYZ(2 * drawnBars, place(i)[0], height[i] + 0.4, place(i)[1]); p.setXYZ(2 * drawnBars + 1, place(j)[0], height[j] + 0.4, place(j)[1]); drawnBars++;
      }
      wire.setDrawRange(0, drawnBars * 2); p.needsUpdate = true;
      lines.material.opacity = 0.4 * faint(drawnBars, FULL_LINKS);   // many at once read as a haze, not a sheet
    }
    function strike() { if (play.running && selected != null) { struck = 0; grains.kick(...place(selected), 5); controls(); } }
    function setMode(next) { k = Math.max(0, Math.min(V.modes.length - 1, next)); tune(); pour(); explain(); controls(); shape(); refresh(); invalidate(); }
    function open(i) { selected = i; strike(); refresh(); shape(); invalidate(); onOpen(V.ids[i]); }
    const targets = () => V.ids.map((id, i) => { const [x, z] = place(i); return { at: [x, height[i] + 0.4, z], r: size(i) * 1.2, key: { kind: "note", id, tip: `${name(i)} · ${["down", "still", "up"][sideOf(swing(i)) + 1]} ${Math.abs(swing(i)).toFixed(2)}` } }; });
    // a note moving under a finger is hard to hit: the plate holds while a finger or the mouse is down, and shakes again a moment after
    const down_ = () => { touching = true; clearTimeout(settle); }, up_ = () => { clearTimeout(settle); settle = setTimeout(() => { touching = false; invalidate(); }, 1500); };
    stage.canvas.addEventListener("pointerdown", down_, true); addEventListener("pointerup", up_); addEventListener("pointercancel", up_);
    tune(); pour(); explain(); controls(); shape(); refresh();
    return {
      targets,
      click(key) { if (key.kind === "note") open(at.get(key.id)); },
      hover(key) { const h = key && key.kind === "note" ? at.get(key.id) : null; if (h !== hovered) { hovered = h; refresh(); shape(); } },
      choices: { get: () => (k || allLinks ? { k, allLinks } : null), set(c) { allLinks = !!c.allLinks; setMode(c.k || 0); } },
      update(next) { if ("selected" in next) { const was = selected; selected = next.selected && at.has(next.selected) ? at.get(next.selected) : null; if (selected !== was) strike(); refresh(); shape(); } },
      tick(t, dt) {
        if (!dt || touching) return;
        phase = (phase + dt * 0.5 * Math.min(2.2, 0.45 + mode().freq * 0.8)) % 1;
        if (struck != null && (struck += dt) >= STRIKE) { struck = null; controls(); }
        const step = Math.min(dt, 1 / 30);
        grains.sift(step, SIFT); grains.step(step); pour(); shape();
      },
      stat,
      today: () => { const h = halves(V.modes[0].vector); return { text: `The vault's cleanest cut is ${h.up.length} notes against ${h.down.length}`, label: "Show it", run: () => { selected = null; setMode(0); } }; },
      api: {
        modes: () => V.modes, ids: () => V.ids, mode: () => k, setMode, moving: () => play.running && !touching,
        hold(p) { struck = null; if (p != null) phase = p; grains.settle(SETTLE); pour(); shape(); controls(); play.hold(); },
        sand: () => Array.from(points), shake: (x, z) => shake(x, z), struck: () => struck, rest: REST,
        resting: () => { let r = 0; for (let i = 0; i < count; i++) if (shake(grains.at[2 * i], grains.at[2 * i + 1]) < REST) r++; return r / count; },
        links: () => wire.drawRange.count / 2, linkShade: () => lines.material.opacity, bars: () => V.bars.length, half: () => HALF, places: () => places,
        selected: () => (selected == null ? null : V.ids[selected]), heights: () => Array.from(height), split,
        plate: () => Array.from(swingAt, a => a * RISE * wave()),
        tones: () => V.ids.map((_, i) => { beads.getColorAt(i, col); return col.getHexString(); }),
      },
      dispose() { clearTimeout(settle); stage.canvas.removeEventListener("pointerdown", down_, true); removeEventListener("pointerup", up_); removeEventListener("pointercancel", up_); for (const o of [skin, beads, lines, sand]) o.material.dispose(); metal.dispose(); for (const o of hardware) o.geometry.dispose(); plateGeo.dispose(); wire.dispose(); sandGeo.dispose(); },
    };
  },
};
