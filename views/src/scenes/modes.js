// Normal modes: the vault as a drum skin, ringing. Notes are masses on a stretched sheet, written links are springs, and the sheet
// vibrates in the shapes the links allow (the eigenvectors of the graph Laplacian). Amber swings up while blue swings down; the
// dark line between them is a nodal line, which does not move. Mode 1 is the cleanest cut of the vault into two halves.
//   data.nodes[] the rest as importance needs · data.links the written links (kind "link")
//   inputs.selected the host's selected note · onOpen(id) a note · onAction("graph")
// The maths is modes.js; this only draws it.
import { InstancedMesh, SphereGeometry, MeshStandardMaterial, Matrix4, Color, PlaneGeometry, Mesh, BufferGeometry, BufferAttribute, LineSegments, LineBasicMaterial, DoubleSide, Float32BufferAttribute, BoxGeometry, CylinderGeometry, DataTexture, RGBAFormat, RepeatWrapping, Points, PointsMaterial } from "three";
import { settle as gatherSand } from "../models/settle.js";
import { modeInsights } from "../insights.js";
import { plural, clip } from "../text.js";
import { vaultModes, halves, sideOf } from "../modes.js";

export const UP = "#f59e0b", DOWN = "#38bdf8", SAND = "#ecd9a8", RISE = 6, SWING = 0.18, GRID = 44;
const PAD = 2, GATHER = 2.5, STRIKE = 1.8, TURNS = 9, COIL = TURNS * 6, CLOSE = 0.6;   // seconds sand takes to gather and a strike to die; a spring's turns; how near, of the opening distance, springs show their coil

// the skin is held at its rim: nothing there moves, and no note is near enough to be held back
export const held = (x, z, hx, hz) => { const u = Math.max(0, Math.min(1, Math.min(hx - Math.abs(x), hz - Math.abs(z)) / PAD)); return u * u * (3 - 2 * u); };

// a spring from a to b as a helix, COIL segments written into out from index o
export function coil(out, o, a, b, r = 0.22) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...d) || 1, side = Math.hypot(d[0], d[2]) || 1;
  const u = [-d[2] / side, 0, d[0] / side], v = [(d[1] * u[2] - d[2] * u[1]) / len, (d[2] * u[0] - d[0] * u[2]) / len, (d[0] * u[1] - d[1] * u[0]) / len];
  const point = k => { const t = k / COIL, turn = t * TURNS * Math.PI * 2, open = Math.min(1, t * 8, (1 - t) * 8) * r; return [0, 1, 2].map(i => a[i] + d[i] * t + (u[i] * Math.cos(turn) + v[i] * Math.sin(turn)) * open); };
  let p = point(0);
  for (let k = 1; k <= COIL; k++) { const q = point(k); out.set(p, o); out.set(q, o + 3); o += 6; p = q; }
}

function grain() {   // a skin's grain: pale speckle, the same every time
  const N = 128, px = new Uint8Array(N * N * 4);
  for (let i = 0, s = 7; i < N * N; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; const v = 205 + (s >>> 24) % 51; px.set([v, v, v, 255], i * 4); }
  const t = new DataTexture(px, N, N, RGBAFormat); t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(3, 3); t.needsUpdate = true;
  return t;
}

export const modes = {
  id: "modes", name: "Natural splits", goal: "See where your notes fall into two groups, and which notes join them.", hint: "Where the vault divides most cleanly into halves, with links as springs shaken like a drum skin",
  home: { yaw: 0.7, pitch: 0.8, dist: 50, min: 14, max: 110 }, night: true, stage: { light: "camera", fog: [70, 170], ambient: 0.6, glow: { strength: 0.55, radius: 0.5, threshold: 0.8 } },
  actions: ["graph"],
  build({ orbit, stage, frame, data, inputs, onOpen, onAction, theme, invalidate }) {
    const V = vaultModes(data.nodes, data.links, { max: 80 }), n = V.ids.length;
    if (!V.modes.length) {
      const stat = () => plural(n, "linked note");
      frame.stat(stat());
      frame.controls({ at: "centre", lines: ["Natural splits needs a set of notes joined by written links.", `${plural(n, "note")} joined so far.`], buttons: [{ label: "Open the graph", title: "Open the graph", run: () => onAction("graph") }] });
      return { targets: () => [], click() {}, update() {}, stat, today: () => null, api: { empty: true } };
    }
    const byId = new Map(data.nodes.map(x => [x.id, x])), name = i => byId.get(V.ids[i]).name, at = new Map(V.ids.map((id, i) => [id, i]));
    const up = new Color(UP), down = new Color(DOWN), still = new Color(theme.bg).lerp(new Color(theme.muted), 0.12), m = new Matrix4(), col = new Color();
    const add = o => { stage.scene.add(o); return o; };
    const xs = V.pos.map(p => p[0]), zs = V.pos.map(p => p[1]), x0 = Math.min(...xs) - PAD, x1 = Math.max(...xs) + PAD, z0 = Math.min(...zs) - PAD, z1 = Math.max(...zs) + PAD;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, spanX = x1 - x0, spanZ = z1 - z0;
    const place = i => [V.pos[i][0] - cx, V.pos[i][1] - cz];
    // the camera backs off to fit a long layout, so a fixed swing would look flat from there (a phone, a thin vault): it grows with the long side
    const rise = Math.max(RISE, SWING * Math.max(spanX, spanZ));

    // the sheet: a grid whose height at each point is the mode's swing there, blended from the notes round it (nearer counts more)
    const sheet = new PlaneGeometry(spanX, spanZ, GRID, GRID).rotateX(-Math.PI / 2), vcount = sheet.attributes.position.count;
    const W = new Float32Array(vcount * n);
    for (let g = 0; g < vcount; g++) {
      const gx = sheet.attributes.position.getX(g), gz = sheet.attributes.position.getZ(g); let s = 0;
      for (let i = 0; i < n; i++) { const [px, pz] = place(i), w = 1 / ((gx - px) ** 2 + (gz - pz) ** 2 + 4); W[g * n + i] = w; s += w; }
      for (let i = 0; i < n; i++) W[g * n + i] /= s;
    }
    const hx = spanX / 2, hz = spanZ / 2, grip = Float64Array.from({ length: vcount }, (_, g) => held(sheet.attributes.position.getX(g), sheet.attributes.position.getZ(g), hx, hz));
    sheet.setAttribute("color", new Float32BufferAttribute(new Float32Array(vcount * 3), 3));
    const skin = add(new Mesh(sheet, new MeshStandardMaterial({ vertexColors: true, map: grain(), roughness: 0.75, metalness: 0.02, side: DoubleSide, transparent: true, opacity: 0.93 })));
    // the drum's rim and the lugs that keep the skin tight: scenery, never picked or counted
    const metal = new MeshStandardMaterial({ color: "#aeb7c6", roughness: 0.3, metalness: 0.75 });
    const hardware = [];
    const part = (geometry, x, y, z) => { const o = add(new Mesh(geometry, metal)); o.position.set(x, y, z); o.userData.backdrop = true; hardware.push(o); return o; };
    for (const side of [-1, 1]) { part(new BoxGeometry(spanX + 0.9, 0.5, 0.45), 0, 0, side * (hz + 0.22)); part(new BoxGeometry(0.45, 0.5, spanZ), side * (hx + 0.22), 0, 0); }
    const lug = new CylinderGeometry(0.2, 0.2, 1.7, 10), bolt = new CylinderGeometry(0.33, 0.33, 0.3, 6);
    for (const [along, out, turned] of [[hx, hz, false], [hz, hx, true]]) {
      const count = Math.max(2, Math.round(along / 3));
      for (let i = 0; i < count; i++) for (const side of [-1, 1]) {
        const a = ((i + 0.5) / count * 2 - 1) * along, b = side * (out + 0.7), [x, z] = turned ? [b, a] : [a, b];
        part(lug, x, -0.55, z); part(bolt, x, 0.4, z);
      }
    }
    const sandGeo = new BufferGeometry(), GRAINS = 2400;
    sandGeo.setAttribute("position", new BufferAttribute(new Float32Array(GRAINS * 3), 3));
    const sand = add(new Points(sandGeo, new PointsMaterial({ color: SAND, size: 3, sizeAttenuation: false, transparent: true, opacity: 0.9, depthWrite: false })));
    sand.userData.backdrop = true; sand.frustumCulled = false;
    const beads = add(new InstancedMesh(new SphereGeometry(1, 16, 12), new MeshStandardMaterial({ roughness: 0.4 }), n));
    const springs = new BufferGeometry(); springs.setAttribute("position", new BufferAttribute(new Float32Array(V.bars.length * COIL * 6), 3));
    const wire = add(new LineSegments(springs, new LineBasicMaterial({ color: theme.fg, transparent: true, opacity: 0.55 })));
    wire.frustumCulled = beads.frustumCulled = skin.frustumCulled = false;
    stage.sky({ top: "#03050b", haze: "#0a0f1c" });   // a dark room, so the lit sheet is the brightest thing in it
    const size = i => 0.4 + (i < 6 ? 0.2 : 0);   // the most important notes are a little bigger

    const reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    let touching = false, settle = 0, k = 0, playing = !reduced, phase = reduced ? 0.25 : 0, last = null, selected = inputs.selected && at.has(inputs.selected) ? at.get(inputs.selected) : null, hovered = null;
    // the sand's way to the still lines of this mode, how far along it is, and a strike's age (null: none ringing)
    let grains = [], gather = reduced ? 1 : 0, struck = null, coiled = false;
    const at2 = (x, z, v) => { let s = 0, t = 0; for (let i = 0; i < n; i++) { const [px, pz] = place(i), w = 1 / ((x - px) ** 2 + (z - pz) ** 2 + 4); s += w * v[i]; t += w; } return s / t; };
    const near = () => orbit.dist < frameDist * CLOSE;   // the zoom itself: zooming toward a corner leaves the camera far from the sheet's centre
    let frameDist = Infinity;
    const mode = () => V.modes[k], sway = () => Math.sin(phase * 2 * Math.PI), height = new Float64Array(n);
    const split = () => halves(mode().vector);
    const swing = i => mode().vector[i];
    const stat = () => {
      const f = hovered != null ? hovered : selected;
      if (f != null) return `${name(f)} · ${["in the other group", "on the line between the groups", "in one group"][sideOf(swing(f)) + 1]} (${Math.abs(swing(f)).toFixed(2)}) in split ${k + 1}`;
      const h = split();
      return `Split ${k + 1} of ${V.modes.length} · ${h.up.length} notes against ${h.down.length}`;
    };
    function controls() {
      const h = split(), lines = [k === 0 ? "The cleanest split of the vault in two" : `${plural(h.up.length, "note")} against ${h.down.length}, ${h.rest.length} on the line between`];
      if (struck != null) lines.push("Struck: the ripple is an opening effect, not part of the mode");
      frame.controls({ lines, buttons: [
        { label: "◀", title: "Previous split (cleaner)", off: k === 0, run: () => setMode(k - 1) },
        { label: `Split ${k + 1}`, title: "Back to split 1, the cleanest", run: () => setMode(0) },
        { label: "▶", title: "Next split (less clean)", off: k === V.modes.length - 1, run: () => setMode(k + 1) },
        { label: playing ? "Hold" : "Ring", title: playing ? "Hold the sheet still" : "Let the sheet ring", run: () => { playing = !playing; last = null; controls(); invalidate(); } },
      ] });
    }
    function labels() {
      const out = [], v = mode().vector, hi = v.indexOf(Math.max(...v)), lo = v.indexOf(Math.min(...v)), f = hovered != null ? hovered : selected;
      const tag = (i, text, color) => out.push({ text: clip(text, 34), at: [place(i)[0], 0, place(i)[1]], dy: -14, color });
      if (f != null) out.push({ text: clip(name(f), 34), at: [place(f)[0], 0, place(f)[1]], strong: true, dy: -18, run: () => open(f), title: `Open ${name(f)}` });
      else { tag(hi, name(hi), UP); if (lo !== hi) tag(lo, name(lo), DOWN); }
      frame.labels(out);
    }
    function paintStill() {   // what depends on the mode and not on the time: the sheet's colours and the notes' colours
      const v = mode().vector, colors = sheet.attributes.color;
      for (let g = 0; g < vcount; g++) {
        let s = 0; for (let i = 0; i < n; i++) s += W[g * n + i] * v[i];
        col.copy(still).lerp(s >= 0 ? up : down, Math.min(1, Math.abs(s) ** 0.8 * 1.25)); colors.setXYZ(g, col.r, col.g, col.b);
      }
      colors.needsUpdate = true; refresh();
    }
    function explain() {
      const I = modeInsights({ bars: V.bars, vector: mode().vector, freq: mode().freq, k, count: V.modes.length }, name);
      frame.explain({ plain: I.plain, about: I.about, legend: [{ color: UP, text: "amber = one group of notes" }, { color: DOWN, text: "blue = the other group" }, { color: theme.muted, text: "line = the border between the two" }, { color: SAND, text: "sand = gathers on that border" }],
        insights: I.insights.map(it => ({ text: it.text, label: it.label, run: () => { if (it.note != null) open(it.note); else { selected = null; setMode(k); } } })) });
    }
    function refresh() { labels(); frame.stat(stat()); }
    function shape() {   // what depends on the time: heights
      const v = mode().vector, s = sway(), pos = sheet.attributes.position;
      const [sx, sz] = struck != null && selected != null ? place(selected) : [0, 0], fade = struck != null ? 1 - struck / STRIKE : 0;
      for (let g = 0; g < vcount; g++) {
        let h = 0; for (let i = 0; i < n; i++) h += W[g * n + i] * v[i];
        let y = h * rise * s;
        // the strike runs out from the note as rings, and dies away into the mode
        if (fade > 0) { const r = Math.hypot(pos.getX(g) - sx, pos.getZ(g) - sz), front = struck * 14; if (r < front) y += Math.sin((front - r) * 1.3) * fade * fade * 1.6 / (1 + r * 0.12); }
        pos.setY(g, y * grip[g]);
      }
      pos.needsUpdate = true; sheet.computeVertexNormals();
      const sp = springs.attributes.position;
      for (let i = 0; i < n; i++) height[i] = v[i] * rise * s;
      coiled = near();
      V.bars.forEach(([i, j], b) => {
        const [ax, az] = place(i), [bx, bz] = place(j), a = [ax, height[i] + 0.35, az], c = [bx, height[j] + 0.35, bz];   // clear of the skin, which bulges between notes
        if (coiled) coil(sp.array, b * COIL * 6, a, c); else { sp.setXYZ(2 * b, ...a); sp.setXYZ(2 * b + 1, ...c); }
      });
      springs.setDrawRange(0, V.bars.length * (coiled ? COIL : 1) * 2);
      sp.needsUpdate = true;
      const gp = sandGeo.attributes.position, e = gather * gather * (3 - 2 * gather);
      grains.forEach((g, i) => gp.setXYZ(i, g.from[0] + (g.to[0] - g.from[0]) * e, (g.was + (g.now - g.was) * e) * rise * s + 0.12, g.from[1] + (g.to[1] - g.from[1]) * e));
      sandGeo.setDrawRange(0, grains.length); gp.needsUpdate = true;
      for (let i = 0; i < n; i++) {
        const [x, z] = place(i), f = i === (hovered != null ? hovered : selected), r = size(i) * (f ? 1.5 : 1);
        m.makeScale(r, r, r).setPosition(x, height[i] + r * 0.6, z); beads.setMatrixAt(i, m);
        if (sideOf(v[i])) col.copy(still).lerp(v[i] > 0 ? up : down, Math.min(1, Math.abs(v[i]) ** 0.8 * 1.25 + 0.25)); else col.set(theme.muted); if (f) col.set(theme.fg); beads.setColorAt(i, col);
      }
      beads.instanceMatrix.needsUpdate = true; if (beads.instanceColor) beads.instanceColor.needsUpdate = true;
    }
    function pour() { const v = mode().vector; grains = gatherSand((x, z) => at2(x, z, v), { x0: -hx + 0.2, x1: hx - 0.2, z0: -hz + 0.2, z1: hz - 0.2 }, { count: GRAINS });
      for (const g of grains) { g.was = at2(...g.from, v); g.now = at2(...g.to, v); }   
      gather = reduced || !playing ? 1 : 0; }
    function strike() { if (!reduced && playing && selected != null) { struck = 0; controls(); } }
    function setMode(next) { k = Math.max(0, Math.min(V.modes.length - 1, next)); pour(); paintStill(); explain(); controls(); shape(); invalidate(); }
    function open(i) { selected = i; strike(); refresh(); shape(); invalidate(); onOpen(V.ids[i]); }
    const targets = () => V.ids.map((id, i) => { const [x, z] = place(i); return { at: [x, height[i] + 0.4, z], r: size(i) * 1.2, key: { kind: "note", id, tip: `${name(i)} · ${["down", "still", "up"][sideOf(swing(i)) + 1]} ${Math.abs(swing(i)).toFixed(2)}` } }; });
    // a note moving under a finger is hard to hit: the sheet holds while a finger or the mouse is down, and rings again a moment after
    const down_ = () => { touching = true; clearTimeout(settle); }, up_ = () => { clearTimeout(settle); settle = setTimeout(() => { touching = false; last = null; invalidate(); }, 1500); };
    stage.canvas.addEventListener("pointerdown", down_, true); addEventListener("pointerup", up_); addEventListener("pointercancel", up_);
    pour(); explain(); paintStill(); controls(); shape();
    return {
      targets,
      click(key) { if (key.kind === "note") open(at.get(key.id)); },
      hover(key) { const h = key && key.kind === "note" ? at.get(key.id) : null; if (h !== hovered) { hovered = h; refresh(); shape(); } },
      update(next) { if ("selected" in next) { const was = selected; selected = next.selected && at.has(next.selected) ? at.get(next.selected) : null; if (selected !== was) strike(); refresh(); shape(); } },
      frame() {
        if (frameDist === Infinity && orbit.dist) frameDist = orbit.dist;
        if (playing && !touching) {
          const now = performance.now();
          if (last != null) {
            const dt = (now - last) / 1000;
            phase = (phase + dt * 0.5 * Math.min(2.2, 0.45 + mode().freq * 0.8)) % 1; gather = Math.min(1, gather + dt / GATHER);
            if (struck != null && (struck += dt) >= STRIKE) { struck = null; controls(); }
          }
          last = now; shape(); invalidate();
        } else { last = null; if (near() !== coiled) shape(); }
      },
      stat,
      today: () => { const h = halves(V.modes[0].vector); return { text: `The vault's cleanest cut is ${h.up.length} notes against ${h.down.length}`, label: "Show it", run: () => { selected = null; setMode(0); } }; },
      api: {
        modes: () => V.modes, ids: () => V.ids, mode: () => k, setMode, playing: () => playing, moving: () => playing && !touching, hold(p) { playing = false; struck = null; if (p != null) phase = p; shape(); controls(); invalidate(); },
        sand: () => Array.from(sandGeo.attributes.position.array.slice(0, grains.length * 3)), still: (x, z) => at2(x, z, mode().vector), gathered: () => gather, struck: () => struck, coiled: () => coiled, rim: () => hardware.length, half: () => [hx, hz],
        span: () => Math.max(spanX, spanZ), rise: () => rise, selected: () => (selected == null ? null : V.ids[selected]), heights: () => Array.from(height), sheetHeights: () => Array.from(sheet.attributes.position.array.filter((_, i) => i % 3 === 1)), split,
        tones: () => V.ids.map((_, i) => { beads.getColorAt(i, col); return col.getHexString(); }),
      },
      dispose() { clearTimeout(settle); stage.canvas.removeEventListener("pointerdown", down_, true); removeEventListener("pointerup", up_); removeEventListener("pointercancel", up_); skin.material.map.dispose(); for (const o of [skin, beads, wire, sand]) o.material.dispose(); metal.dispose(); for (const o of hardware) o.geometry.dispose(); sheet.dispose(); springs.dispose(); sandGeo.dispose(); },
    };
  },
};
