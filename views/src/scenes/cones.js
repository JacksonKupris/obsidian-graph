// Light cones: time is the vertical axis, links are the space around it, and every note sits at the date it was written. A link between two notes joins an
// earlier one to a later one, so following links down in time gives what a note could have rested on (its past cone) and
// following them up gives what it could have touched (its future cone). Pick a note and it takes the axis: the notes of
// both cones gather inside them, a note further out the more links lie between, and every other note moves outside. A cone's
// wall is the outermost reach at each date, so its shape is the note's own history. With motion, light leaves the picked note
// and each note flares as it passes; with none picked, the present climbs through time and lights notes as they were written.
// Laid flat it is a timeline: time left to right (top to bottom on a tall pane), a lane per topic.
// A link only counts when the notes have different dates: two notes of the same day can't have shaped one another.
//   data.nodes[].born   the day the note was written ("2026-10-03"); a note without one is left out
//   data.links          the written links (kind "link"); similar, gap, person and map links don't carry cause
//   inputs.selected     the host's selected note
//   onOpen(id)          a note
import { InstancedMesh, SphereGeometry, CircleGeometry, TubeGeometry, LatheGeometry, ShaderMaterial, Points, PointsMaterial, QuadraticBezierCurve3, Vector3, Group, Mesh, MeshStandardMaterial, MeshBasicMaterial, LineSegments, LineBasicMaterial, LineLoop, TorusGeometry, PlaneGeometry, BufferGeometry, Float32BufferAttribute, Matrix4, Color, DoubleSide, AdditiveBlending, Raycaster, Plane, Vector2 } from "three";
import { sparks, softDot } from "../models/parts.js";
import { GLOW } from "../light.js";
import { etched } from "../models/etched.js";
import { importanceOf, special, hash, topicName } from "../notes.js";
import { plural, clip, dayLabel, daysApart } from "../text.js";
import { tag, whole } from "../veil.js";

export const SIZE = 18, PAST = "#60a5fa", FUTURE = "#f59e0b";
const DAY = 86400000, TOP = SIZE * 0.8, TRAVEL = 600;   // TRAVEL: ms for the notes to reach their new places
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const TUBES = 140, FLAT = { long: 40, across: 24, tallLong: 42, tallAcross: 20 };

// The notes that have a day and are the vault's own writing, and the links between two of them that order them in time.
// older Map(id -> [id]) the notes a note links with that are earlier · newer the same for later ones. Pure, so tests check it.
export function causalGraph(nodes, links) {
  const day = new Map();
  for (const n of nodes) if (!special(n) && typeof n.born === "string" && Number.isFinite(Date.parse(n.born))) day.set(n.id, Date.parse(n.born) / DAY);
  const older = new Map(), newer = new Map();
  for (const id of day.keys()) { older.set(id, []); newer.set(id, []); }
  const seen = new Set();
  for (const l of links) {
    if (l.kind !== "link" || !day.has(l.source) || !day.has(l.target) || day.get(l.source) === day.get(l.target)) continue;
    const [a, b] = day.get(l.source) < day.get(l.target) ? [l.source, l.target] : [l.target, l.source], key = a + "\n" + b;
    if (seen.has(key)) continue;
    seen.add(key); older.get(b).push(a); newer.get(a).push(b);
  }
  return { day, older, newer };
}

// Every note a chain of links reaches from `id` in one direction (not `id` itself).
export function reach(step, id) {
  const out = new Set(), todo = [id];
  while (todo.length) for (const next of step.get(todo.pop()) || []) if (!out.has(next)) { out.add(next); todo.push(next); }
  return out;
}

// How far along its link a spark is, the link running from the earlier note (0) to the later one (1): light leaves the
// picked note, so it climbs the links of what it could have touched and descends those of what it rested on.
export const outward = (later, share) => (later ? share : 1 - share);

// How many links lie between `id` and each note it reaches in one direction, by the shortest way.
export function depths(step, id) {
  const out = new Map(), todo = [id];
  for (let i = 0; i < todo.length; i++) for (const next of step.get(todo[i]) || []) if (next !== id && !out.has(next)) { out.set(next, (out.get(todo[i]) || 0) + 1); todo.push(next); }
  return out;
}

const NEAR = 0.9, MARGIN = 1.1;   // the wall's width at the picked note, and its clearance round the notes inside
const ringOf = steps => 4 * Math.sqrt(steps);

// A cone's wall: knots [distance in height from the picked note, radius], each radius the furthest any note that near reaches.
function wallOf(notes) {
  const knots = [[0, NEAR]];
  for (const [dist, r] of [...notes].sort((a, b) => a[0] - b[0])) {
    const last = knots[knots.length - 1], wide = Math.max(last[1], r + MARGIN);
    if (dist - last[0] < 1e-6) last[1] = wide; else knots.push([dist, wide]);
  }
  return knots;
}
export function edgeAt(knots, dist) {
  let i = 1;
  while (i < knots.length && knots[i][0] < dist) i++;
  if (i >= knots.length) return knots[knots.length - 1][1];
  const [a, ra] = knots[i - 1], [b, rb] = knots[i];
  return ra + ((dist - a) / (b - a)) * (rb - ra);
}

// How brightly a note at `dist` flares with the light at `front`.
export const shine = (dist, front) => Math.max(0, 1 - Math.abs(dist - front) / 1.6);

const spanOf = G => { const days = [...G.day.values()], from = Math.min(...days), to = Math.max(...days); return { from, to, span: Math.max(to - from, 1) }; };
const topicsOf = (nodes, G) => { const byId = new Map(nodes.map(n => [n.id, n])); return { byId, clusters: [...new Set([...G.day.keys()].map(id => byId.get(id).cluster || 0))].sort((a, b) => a - b) }; };

// Where a day falls between the first note (0) and the last (1): partly by the calendar, mostly by how many days with notes
// come before it, so a busy month isn't squeezed into a sliver under years with little in them. Order is never changed.
export function timeScale(G) {
  const days = [...new Set(G.day.values())].sort((a, b) => a - b), first = days[0], last = days[days.length - 1], n = days.length - 1;
  const knot = i => 0.35 * ((days[i] - first) / Math.max(last - first, 1)) + 0.65 * (n ? i / n : 0);
  return day => {
    if (!n || day <= first) return n ? 0 : 0.5;
    if (day >= last) return 1;
    let lo = 0, hi = n;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (days[m] <= day) lo = m; else hi = m; }
    return knot(lo) + ((day - days[lo]) / (days[hi] - days[lo])) * (knot(hi) - knot(lo));
  };
}
const heightOf = G => { const at = timeScale(G); return day => (at(day) - 0.5) * TOP * 2; };
const two = h => [(h % 1000) / 1000, ((h >>> 10) % 1000) / 1000];   // two steady numbers of a note's own

// Where each note sits in 3D: its height is its date, always. Its place around the axis is its topic's sector and a steady
// nudge of its own. With a note picked, that note takes the axis, what is in its cones sits inside them, the rest outside.
//   pos Map(id -> [x, y, z]) · from, to the first and last day · axis [x, y, z] the bottom and top of the time line
//   sectors [{ cluster, angle }] · edge { past, future } the walls' knots, null with nothing picked
export function conesLayout(nodes, G, focus = null) {
  const { from, to } = spanOf(G), heightAt = heightOf(G), { byId, clusters } = topicsOf(nodes, G), wide = Math.PI * 2 / Math.max(clusters.length, 1);
  const sectors = clusters.map((cluster, i) => ({ cluster, angle: i * wide }));
  const past = focus && G.day.has(focus) ? reach(G.older, focus) : null, future = past && reach(G.newer, focus);
  const mid = past ? heightAt(G.day.get(focus)) : 0, pos = new Map();
  // how far out each note of the cones sits, then the walls round them
  const out = new Map();
  let edge = null;
  if (past) {
    const side = step => wallOf([...depths(step, focus)].map(([id, steps]) => {
      const r = Math.min(SIZE, ringOf(steps) + (two(hash(id))[1] - 0.5) * 0.6);
      out.set(id, r);
      return [Math.abs(heightAt(G.day.get(id)) - mid), r];
    }));
    edge = { past: side(G.older), future: side(G.newer) };
  }
  for (const id of G.day.keys()) {
    const [u, v] = two(hash(id)), a = clusters.indexOf(byId.get(id).cluster || 0) * wide + (u - 0.5) * wide * 0.8, y = heightAt(G.day.get(id));
    let r = SIZE * (0.25 + 0.65 * v);
    if (past) r = id === focus ? 0 : out.has(id) ? out.get(id) : Math.max(r, edgeAt(y < mid ? edge.past : edge.future, Math.abs(y - mid)) + 2 + 3 * v);
    pos.set(id, [Math.cos(a) * r, y, Math.sin(a) * r]);
  }
  return { pos, from, to, sectors, edge, axis: [[0, -TOP, 0], [0, TOP, 0]] };
}

// The same notes as a timeline on the ground: time runs along x (along z on a tall pane), each topic keeps to a lane.
//   pos · lanes [{ cluster, at, width }] across the other way · long, across the picture's size · timeAt(day)
export function flatLayout(nodes, G, tall) {
  const { from, to } = spanOf(G), share = timeScale(G), { byId, clusters } = topicsOf(nodes, G);
  const long = tall ? FLAT.tallLong : FLAT.long, across = tall ? FLAT.tallAcross : FLAT.across, width = across / Math.max(clusters.length, 1);
  const lanes = clusters.map((cluster, i) => ({ cluster, at: -across / 2 + (i + 0.5) * width, width }));
  const timeAt = day => (share(day) - 0.5) * long, pos = new Map();
  for (const id of G.day.keys()) {
    const [u] = two(hash(id)), lane = lanes[clusters.indexOf(byId.get(id).cluster || 0)];
    const t = timeAt(G.day.get(id)), c = lane.at + (u - 0.5) * lane.width * 0.7;
    pos.set(id, tall ? [c, 0, t] : [t, 0, c]);
  }
  return { pos, lanes, long, across, from, to, timeAt };
}

// The month starts inside the span, or quarters or years when there would be more than twelve: height as dates.
export function periodsOf(from, to) {
  const first = new Date(from * DAY), start = first.getUTCFullYear() * 12 + first.getUTCMonth();
  for (const step of [1, 3, 6, 12, 24, 60, 120]) {
    const out = [];
    for (let m = Math.ceil(start / step) * step; Date.UTC(Math.floor(m / 12), m % 12, 1) / DAY <= to; m += step) {
      const day = Date.UTC(Math.floor(m / 12), m % 12, 1) / DAY;
      if (day >= from) out.push({ day, text: step >= 12 ? String(Math.floor(m / 12)) : `${MONTHS[m % 12]} ${Math.floor(m / 12)}` });
    }
    if (out.length <= 12) return out;
  }
  return [];
}

const isoOf = day => new Date(day * DAY).toISOString().slice(0, 10);

export const cones = {
  id: "cones", name: "Before and after a note", goal: "See what a note was built on, and what came after it.", hint: "Notes stacked by date: below a note, the older notes it links to; above it, the later notes that could have used it",
  time: true, home: { yaw: 0.7, pitch: 0.32, dist: 52, min: 14, max: 120 }, night: true, stage: { light: "camera", fog: [70, 170], ambient: 0.6, glow: GLOW },
  actions: ["graph"],
  build({ stage, frame, orbit, tilting, data, inputs, play, onOpen, onAction, theme, invalidate }) {
    const G = causalGraph(data.nodes, data.links), ids = [...G.day.keys()];
    if (ids.length < 2) {
      const stat = () => plural(ids.length, "dated note");
      frame.stat(stat());
      frame.controls({ at: "centre", lines: ["Before and after a note needs notes with a date and links between them.", `${plural(ids.length, "dated note")} so far.`], buttons: [{ label: "Open the graph", title: "Open the graph", run: () => onAction("graph") }] });
      return { targets: () => [], click() {}, update() {}, stat, today: () => null, api: { empty: true } };
    }
    const byId = new Map(data.nodes.map(n => [n.id, n])), importance = importanceOf(data.nodes), name = id => byId.get(id).name;
    const topic = new Map((data.clusters || []).map(c => [c.id, topicName(c)]));
    const size = id => 0.28 + 0.62 * Math.sqrt(Math.max(0, importance(byId.get(id))));
    const pal = theme.palette, tone = id => pal[(byId.get(id).cluster || 0) % pal.length], m = new Matrix4(), col = new Color();
    const add = (o, to = stage.scene) => { to.add(o); return o; };
    const lineOf = (points, color, opacity) => new LineSegments(new BufferGeometry().setAttribute("position", new Float32BufferAttribute(points, 3)), new LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    const drop = group => { for (const o of [...group.children]) { group.remove(o); if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); } };
    const tall = (stage.camera.aspect || 1) < 1;
    const flatL = flatLayout(data.nodes, G, tall), { from, to } = flatL, heightAt = heightOf(G);
    // a date is written only where it has room: after a quiet stretch the floors sit close
    const periods = periodsOf(from, to).reduceRight((out, p) => (!out.length || heightAt(out[0].day) - heightAt(p.day) > TOP * 0.16 ? [p, ...out] : out), []);
    const quiet = !play.on;

    let selected = inputs.selected && G.day.has(inputs.selected) ? inputs.selected : null, hovered = null;
    let flat = !orbit.tilted, L = conesLayout(data.nodes, G, selected);
    const wanted = () => (flat ? flatL.pos : L.pos);
    const now = new Map(ids.map(id => [id, [...wanted().get(id)]]));   // where each note is drawn now: moved in place, so names follow
    let travel = null;
    const cache = new Map();
    const conesOf = id => { if (!cache.has(id)) cache.set(id, { past: reach(G.older, id), future: reach(G.newer, id) }); return cache.get(id); };
    const focus = () => selected || hovered;

    const bodies = add(new InstancedMesh(new SphereGeometry(1, 20, 14), new MeshStandardMaterial({ roughness: 0.35, metalness: 0.15 }), ids.length));
    tag(bodies, ids).frustumCulled = false;
    const pairs = []; for (const [b, list] of G.older) for (const a of list) pairs.push([a, b]);
    const faint = add(lineOf(new Array(pairs.length * 6).fill(0), theme.muted, 0.14)); tag(faint, pairs, 2).frustumCulled = false;
    const lit = add(new Group()), shell = add(new Group()), scale = add(new Group()), present = add(new Group());
    // each note is a lamp: a soft halo of its colour round its body, and a flare when the light reaches it
    const halos = add(new Points(new BufferGeometry().setAttribute("position", new Float32BufferAttribute(new Float32Array(ids.length * 3), 3)).setAttribute("color", new Float32BufferAttribute(new Float32Array(ids.length * 3), 3)),
      new PointsMaterial({ map: softDot(), size: 4.2, vertexColors: true, transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false })));
    halos.frustumCulled = false; halos.userData.backdrop = true;
    const wave = add(new Group());   // with nothing picked: the present, climbing
    const fronts = { value: -100 }, flares = new Map(), white = new Color("#ffffff");
    let front = 0, clock = 0;
    let litPairs = [], flow = null;

    // the time axis and, in 3D, an etched glass floor at the start of each period: height is a date you can read
    const glass = (color, opacity, extra) => new MeshBasicMaterial({ color, transparent: true, opacity, side: DoubleSide, depthWrite: false, ...extra });
    const flatMesh = (geometry, material, y, to) => { const o = add(new Mesh(geometry, material), to); o.rotation.x = -Math.PI / 2; o.position.y = y; return o; };
    let bands = [];
    // stars only when it stands: seen straight down on the timeline they are blobs as big as the notes
    const sky = () => stage.sky({ top: "#02030a", haze: "#0b1020", stars: !flat, allRound: true });
    const periodAt = periods.map(() => [0, 0, 0]);   // where each period's date is written; frame() keeps it at the left edge
    function drawScale() {
      drop(scale); bands = []; sky();
      if (flat) {
        // every other lane lies on a darker band, so a note is read back to its lane's name
        flatL.lanes.forEach((lane, i) => {
          if (i % 2) return;
          const band = flatMesh(new PlaneGeometry(tall ? lane.width : flatL.long, tall ? flatL.long : lane.width), glass("#5b78b8", 0.09), -0.5, scale);
          band.position.set(tall ? lane.at : 0, -0.5, tall ? 0 : lane.at); bands.push(lane.cluster);
        });
        const half = flatL.across / 2, pts = [], xy = (t, c) => (tall ? [c, -0.4, t] : [t, -0.4, c]);
        for (const p of periods) { const t = flatL.timeAt(p.day); pts.push(...xy(t, -half), ...xy(t, half)); }
        for (const lane of flatL.lanes) pts.push(...xy(-flatL.long / 2, lane.at - lane.width / 2), ...xy(flatL.long / 2, lane.at - lane.width / 2));
        pts.push(...xy(-flatL.long / 2, half), ...xy(flatL.long / 2, half));
        add(lineOf(pts, theme.muted, 0.22), scale);
        return;
      }
      add(lineOf([...L.axis[0], ...L.axis[1]], theme.muted, 0.5), scale);
      const ys = [-TOP, ...periods.map(p => heightAt(p.day))];
      ys.forEach((y, i) => {
        const R = SIZE * 1.05;
        flatMesh(new CircleGeometry(R, 96), glass("#16233f", i ? 0.05 : 0.3), y, scale);
        flatMesh(new TorusGeometry(R, 0.09, 6, 128), glass(PAST, i ? 0.1 : 0.22), y, scale);
        const marks = add(lineOf(etched(R), PAST, i ? 0.14 : 0.28), scale); marks.position.y = y;
      });
    }
    // the picked note's own day: a lit pane through it, past below and future above
    function drawNow() {
      drop(present);
      if (!selected || flat) return;
      flatMesh(new CircleGeometry(SIZE * 1.05, 96), glass("#dbe7ff", 0.05, { blending: AdditiveBlending }), L.pos.get(selected)[1], present);
      flatMesh(new TorusGeometry(SIZE * 1.05, 0.14, 8, 128), glass("#dbe7ff", 0.28), L.pos.get(selected)[1], present);
    }

    // a wall of light: faint face on, bright where it turns away, and brighter still in a band where the wavefront is
    const wallMaterial = (color, y) => new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, fog: false,
      uniforms: { tint: { value: new Color(color) }, mid: { value: y }, front: fronts },
      vertexShader: "varying vec3 n; varying vec3 eye; varying float high; void main() { vec4 w = modelMatrix * vec4(position, 1.0); high = w.y; n = normalize(mat3(modelMatrix) * normal); eye = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: "uniform vec3 tint; uniform float mid; uniform float front; varying vec3 n; varying vec3 eye; varying float high; void main() { float rim = pow(max(1.0 - abs(dot(normalize(n), normalize(eye))), 0.0), 2.5); float d = (abs(high - mid) - front) / 0.7; gl_FragColor = vec4(tint, 0.025 + 0.2 * rim + 0.4 * exp(-d * d)); }" });
    // the picked note's two cones: the wall through the furthest reach at each date, a rim at its far end and ribs along it
    function drawCones() {
      drop(shell);
      if (!selected || flat) return;
      const y = L.pos.get(selected)[1];
      for (const [knots, color, up] of [[L.edge.past, PAST, -1], [L.edge.future, FUTURE, 1]]) {
        const h = knots[knots.length - 1][0];
        if (!h) continue;   // nothing on this side: no wall
        const profile = knots.map(([d, r]) => new Vector2(r, y + up * d));
        if (up < 0) profile.reverse();
        add(new Mesh(new LatheGeometry(profile, 72), wallMaterial(color, y)), shell);
        const ribs = [], around = (r, at) => { for (let k = 0; k < 72; k++) { const a = (k / 72) * Math.PI * 2, b = ((k + 1) / 72) * Math.PI * 2; ribs.push(Math.sin(a) * r, at, Math.cos(a) * r, Math.sin(b) * r, at, Math.cos(b) * r); } };
        around(knots[0][1], y); around(knots[knots.length - 1][1], y + up * h);
        for (let k = 0; k < 72; k += 6) { const a = (k / 72) * Math.PI * 2; for (let i = 1; i < knots.length; i++) for (const [d, r] of [knots[i - 1], knots[i]]) ribs.push(Math.sin(a) * r, y + up * d, Math.cos(a) * r); }
        add(lineOf(ribs, color, 0.22), shell);
        // where the wall passes through a floor, its edge catches the light
        for (const p of periods) {
          const at = heightAt(p.day), rise = (at - y) * up;
          if (rise <= 0.5 || rise >= h) continue;
          const ring = [], r = edgeAt(knots, rise);
          for (let k = 0; k < 72; k++) ring.push(Math.cos(k / 72 * Math.PI * 2) * r, at, Math.sin(k / 72 * Math.PI * 2) * r);
          add(new LineLoop(new BufferGeometry().setAttribute("position", new Float32BufferAttribute(ring, 3)), new LineBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false })), shell);
        }
      }
    }

    // the links of the focused note's cones, as curves with width and light running up them in the direction of time
    function curveOf([a, b]) {
      const p = new Vector3(...now.get(a)), q = new Vector3(...now.get(b)), mid = p.clone().add(q).multiplyScalar(0.5), bow = p.distanceTo(q) * 0.14;
      if (flat) mid.add(tall ? new Vector3(bow, 0, 0) : new Vector3(0, 0, -bow));
      else { const out = new Vector3(mid.x, 0, mid.z); if (out.lengthSq() > 0.01) mid.add(out.normalize().multiplyScalar(bow)); }
      return new QuadraticBezierCurve3(p, mid, q);
    }
    function drawLit() {
      drop(lit);
      if (flow) { flow.object.removeFromParent(); flow.object.geometry.dispose(); flow.object.material.dispose(); flow = null; }
      const f = focus(), C = f ? conesOf(f) : null;
      litPairs = !f ? [] : pairs.filter(([a, b]) => (C.past.has(a) && (b === f || C.past.has(b))) || (C.future.has(b) && (a === f || C.future.has(a))));
      faint.material.opacity = f ? 0.04 : 0.14;
      if (!litPairs.length) return;
      const curves = litPairs.map(curveOf), plain = [[], []], whose = [[], []];
      litPairs.forEach(([a, b], i) => {
        const later = C.future.has(b), direct = a === f || b === f;
        if (litPairs.length <= TUBES) add(whole(new Mesh(new TubeGeometry(curves[i], 20, direct ? 0.1 : 0.05, 6), new MeshBasicMaterial({ color: later ? FUTURE : PAST, transparent: true, opacity: direct ? 0.95 : 0.6 })), [a, b]), lit);
        else { whose[later ? 1 : 0].push([a, b]); const pts = curves[i].getPoints(12); for (let k = 0; k < 12; k++) plain[later ? 1 : 0].push(...pts[k].toArray(), ...pts[k + 1].toArray()); }
      });
      plain.forEach((pts, k) => { if (pts.length) add(tag(lineOf(pts, k ? FUTURE : PAST, 0.7), whose[k], 24), lit); });
      // light leaves the picked note: down the links of what it rested on, up those of what it could have touched
      const run = Math.min(curves.length, 80), at = new Vector3(), later = litPairs.map(([, b]) => C.future.has(b));
      flow = sparks(run * 2, (i, t) => { const k = i % run, share = (t * 0.25 + Math.floor(i / run) * 0.5 + k * 0.137) % 1; return curves[k].getPoint(outward(later[k], share), at).toArray(); }, { color: "#ffffff", size: 3.6, opacity: 0.85 });
      add(tag(flow.object, Array.from({ length: run * 2 }, (_, i) => litPairs[i % run]))); flow.tick(0);
    }

    function drawNotes() {
      const f = focus(), C = f ? conesOf(f) : null;
      ids.forEach((id, i) => {
        const mine = !C || id === f || C.past.has(id) || C.future.has(id), r = size(id) * (id === f ? 1.4 : mine ? 1 : 0.6) * (flat ? 0.75 : 1);
        m.makeScale(r, r, r).setPosition(...now.get(id));
        bodies.setMatrixAt(i, m);
        if (!C) col.set(tone(id)); else if (id === f) col.set(theme.accent); else if (C.past.has(id)) col.set(PAST); else if (C.future.has(id)) col.set(FUTURE); else col.set(tone(id)).multiplyScalar(0.25);
        bodies.setColorAt(i, col);
        halos.geometry.attributes.position.array.set(now.get(id), i * 3);
        col.multiplyScalar(flat ? 0.3 : mine ? (C ? 1 : 0.75) : 0.08).toArray(halos.geometry.attributes.color.array, i * 3);
      });
      halos.geometry.attributes.position.needsUpdate = true; halos.geometry.attributes.color.needsUpdate = true;
      flares.clear();
      bodies.instanceMatrix.needsUpdate = true; if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
      bodies.boundingSphere = null;
      const a = faint.geometry.attributes.position;
      pairs.forEach(([p, q], i) => { a.array.set(now.get(p), i * 6); a.array.set(now.get(q), i * 6 + 3); });
      a.needsUpdate = true; faint.geometry.computeBoundingSphere();
    }

    // The light. A note's flare swells its body and whitens it; only the notes that change are written.
    function flare(k, i, id) {
      const was = flares.get(id) || 0;
      if (Math.abs(was - k) < 0.02) return false;
      if (k > 0) flares.set(id, k); else flares.delete(id);
      const f = focus(), C = f ? conesOf(f) : null, r = size(id) * (id === f ? 1.4 : !C || C.past.has(id) || C.future.has(id) ? 1 : 0.6) * (flat ? 0.75 : 1) * (1 + 0.9 * k);
      bodies.setMatrixAt(i, m.makeScale(r, r, r).setPosition(...now.get(id)));
      if (!C) col.set(tone(id)); else if (id === f) col.set(theme.accent); else col.set(C.past.has(id) ? PAST : C.future.has(id) ? FUTURE : tone(id));
      if (C && id !== f && !C.past.has(id) && !C.future.has(id)) col.multiplyScalar(0.25);
      bodies.setColorAt(i, col.lerp(white, 0.7 * k));
      return true;
    }
    function sweepTo(t) {
      clock = t;
      if (travel) return;
      let at = null, holds = null;
      if (selected) {
        const C = conesOf(selected), mid = now.get(selected), walls = L.edge, reach = Math.max(walls.past[walls.past.length - 1][0], walls.future[walls.future.length - 1][0]);
        front = (t * 5) % (reach + 4);
        const axis = flat ? (tall ? 2 : 0) : 1;
        at = p => Math.abs(p[axis] - mid[axis]); holds = id => C.past.has(id) || C.future.has(id);
      } else {
        const axis = flat ? (tall ? 2 : 0) : 1, half = flat ? flatL.long / 2 : TOP;
        front = -half + ((t * 4) % (half * 2 + 6));
        at = p => p[axis];
      }
      fronts.value = selected ? front : -100;
      let changed = false;
      ids.forEach((id, i) => { if (flare(!holds || holds(id) ? shine(at(now.get(id)), front) : 0, i, id)) changed = true; });
      if (changed) { bodies.instanceMatrix.needsUpdate = true; bodies.instanceColor.needsUpdate = true; }
      wave.visible = !selected && !flat && front <= TOP;
      for (const o of wave.children) o.position.y = front;
    }
    function drawWave() {
      flatMesh(new CircleGeometry(SIZE * 1.02, 96), glass("#9db8ff", 0.035, { blending: AdditiveBlending }), 0, wave);
      flatMesh(new TorusGeometry(SIZE * 1.02, 0.11, 6, 128), glass("#cfe0ff", 0.5, { blending: AdditiveBlending }), 0, wave);
      for (const o of wave.children) o.userData.backdrop = true;   // it moves: never part of what is framed
      wave.visible = false;
    }

    const stat = () => (selected ? `${name(selected)} · ${plural(conesOf(selected).past.size, "note")} in its past · ${plural(conesOf(selected).future.size, "note")} in its future` : `${plural(ids.length, "dated note")} · ${plural(pairs.length, "link")} · ${daysApart(isoOf(from), isoOf(to))} days`);
    const byWeight = list => [...list].sort((a, b) => importance(byId.get(b)) - importance(byId.get(a)));
    function names() {
      const f = focus(), C = f ? conesOf(f) : null, labels = [], lanes = [];
      const note = (id, extra) => ({ note: id, text: clip(name(id), 28), at: now.get(id), dy: -16, run: () => open(id), title: `Open ${name(id)}`, ...extra });
      if (f) {
        labels.push(note(f, { text: clip(name(f), 34), strong: true, dy: -20 }));
        for (const [list, color, dy] of [[G.older.get(f), PAST, 16], [G.newer.get(f), FUTURE, -16]]) for (const id of byWeight(list).slice(0, 4)) labels.push(note(id, { color, dy }));
        if (!flat) {
          if (C.past.size) labels.push({ text: `Rested on ${C.past.size}`, at: [0, -TOP, 0], dy: 16, color: PAST, strong: true });
          if (C.future.size) labels.push({ text: `Could have touched ${C.future.size}`, at: [0, TOP, 0], dy: -16, color: FUTURE, strong: true });
        }
      }
      laneAt = [];
      periods.forEach((p, i) => labels.push({ text: p.text, at: periodAt[i], color: theme.muted, dy: flat && !tall ? 14 : 0 }));
      // on a tall pane the lanes are narrower than their names: the names take three heights in turn
      if (flat) flatL.lanes.forEach((lane, i) => { const t = -flatL.long / 2 - 0.6, c = lane.at; lanes.push({ text: clip(topic.get(lane.cluster) || "No topic", tall ? 12 : 22), at: (laneAt[i] = tall ? [c, 0, t] : [t, 0, c - lane.width * 0.32]), color: pal[lane.cluster % pal.length], ...(tall ? { dy: -(i % 3) * 22 } : { side: "right", dx: 12 }) }); });
      else if (!f) for (const s of L.sectors.slice(0, 6)) labels.push({ text: clip(topic.get(s.cluster) || "No topic", 20), at: [Math.cos(s.angle) * SIZE * 0.95, TOP + 3, Math.sin(s.angle) * SIZE * 0.95], color: pal[s.cluster % pal.length] });
      if (!f) for (const id of byWeight(ids).slice(0, 4)) labels.push(note(id));
      labels.splice(f ? 1 : labels.length, 0, ...lanes);   // after the picked note's name, ahead of the names around it
      frame.labels(labels);
      frame.names(ids.map(id => ({ id, title: clip(name(id), 28), at: () => now.get(id), run: () => open(id) })));   // zoomed in, the middle names itself
    }
    // flat and zoomed in, a lane's name stays at the edge of the pane its lane starts from instead of leaving it
    let laneAt = [];
    const ray = new Raycaster(), ground = new Plane(new Vector3(0, 1, 0), 0), edge = new Vector2(), met = new Vector3();
    function pinLanes() {
      if (!flat || !laneAt.length) return;
      ray.setFromCamera(edge.set(tall ? 0 : -0.96, tall ? 0.9 : 0), stage.camera);
      if (!ray.ray.intersectPlane(ground, met)) return;
      const axis = tall ? 2 : 0, start = -flatL.long / 2 - 0.6;
      for (const at of laneAt) if (at) at[axis] = Math.min(Math.max(start, met[tall ? "z" : "x"]), flatL.long / 2);
    }

    // where the period dates go: down the left edge in 3D whichever way it is turned, along the top or left edge when flat
    function placeDates() {
      periods.forEach((p, i) => {
        const at = periodAt[i];
        if (flat) { const t = flatL.timeAt(p.day), c = -flatL.across / 2 - 0.7; at.splice(0, 3, ...(tall ? [flatL.across / 2 + 0.6, 0, t] : [t, 0, -c])); }
        else at.splice(0, 3, -Math.cos(orbit.yaw) * SIZE * 1.1, heightAt(p.day), Math.sin(orbit.yaw) * SIZE * 1.1);
      });
    }

    function say() {
      const f = selected, nearest = (list, sign) => [...list].sort((a, b) => sign * (G.day.get(a) - G.day.get(b)))[0];
      const before = f && nearest(G.older.get(f), -1), after = f && nearest(G.newer.get(f), 1), most = furthest();
      frame.controls({
        lines: f ? [`${clip(name(f), 40)} · ${dayLabel(isoOf(G.day.get(f)))}`] : ["Pick a note to see what came before and after it"],
        buttons: [
          ...(before ? [{ label: "Earlier", title: `Step back to ${name(before)}`, run: () => open(before) }] : []),
          ...(after ? [{ label: "Later", title: `Step on to ${name(after)}`, run: () => open(after) }] : []),
          ...(f ? [{ label: "Clear", title: "Show every note", run: () => choose(null) }] : most ? [{ label: "Furthest reach", main: true, title: `Show ${name(most)}`, run: () => open(most) }] : []),
          tilting("Stand it up: time runs upward", "Lay it flat as a timeline"),
        ],
      });
    }
    const furthest = () => { const best = ids.reduce((a, b) => (a && conesOf(a).future.size >= conesOf(b).future.size ? a : b), null); return best && conesOf(best).future.size ? best : null; };

    function paint() { drawLit(); drawNotes(); names(); frame.stat(stat()); say(); }
    // send every note to where the layout now wants it
    function move() {
      L = conesLayout(data.nodes, G, selected);
      travel = { start: performance.now(), from: new Map(ids.map(id => [id, [...now.get(id)]])) };
      drawCones(); drawNow(); invalidate();
    }
    function step() {
      if (!travel) return;
      const k = quiet ? 1 : Math.min(1, (performance.now() - travel.start) / TRAVEL), e = k * k * (3 - 2 * k), goal = wanted();
      for (const id of ids) { const a = travel.from.get(id), b = goal.get(id), p = now.get(id); for (let i = 0; i < 3; i++) p[i] = a[i] + (b[i] - a[i]) * e; }
      if (k >= 1) travel = null;
      drawLit(); drawNotes();
      if (travel) invalidate();
    }
    function choose(id) { selected = id && G.day.has(id) ? id : null; hovered = null; move(); paint(); }
    function open(id) { choose(id); onOpen(id); }

    const reachMost = furthest();
    frame.explain({
      plain: "Picture your notes as lamps hung in time: the higher one hangs, the later it was written. Pick one and it moves to the middle. Light runs from it: down through the blue cone to the notes it could have rested on, up through the amber cone to those it could have touched. A lamp further from the middle is more links away.",
      about: "A link counts only between notes of different days, followed in one direction through time. A cone's wall follows the furthest reach at each date, so a wide stretch is when the chain branched. A note with a small past was written with little to build on; link it to the earlier notes it used.",
      legend: [{ color: PAST, text: "blue = older notes it links to" }, { color: FUTURE, text: "amber = later notes that could have used it" }, { color: theme.muted, text: "dot = a note, bigger the more others link to it; further out = more links away" }],
      insights: reachMost ? [{ text: `${clip(name(reachMost), 40)} reaches the most: ${plural(conesOf(reachMost).future.size, "note")} in its future.`, label: "Show it", run: () => open(reachMost) }] : [],
    });
    drop(shell); drawScale(); drawCones(); drawNow(); drawWave(); placeDates(); paint();

    return {
      targets: () => ids.map(id => ({ at: now.get(id), r: size(id), key: { kind: "note", id, tip: `${name(id)} · ${byId.get(id).born}` } })),
      tick(t) { if (flow) flow.tick(t); sweepTo(t); },
      frame() { step(); placeDates(); pinLanes(); },
      click(k) { if (k.kind === "note") open(k.id); },
      hover(k) { const h = k && k.kind === "note" ? k.id : null; if (h !== hovered) { hovered = h; if (!selected) { drawLit(); drawNotes(); names(); } } },
      update(next) { if ("selected" in next && next.selected !== selected) choose(next.selected); },
      relabel() { flat = !orbit.tilted; drawScale(); move(); placeDates(); paint(); },
      fits: aspect => (aspect < 1) === tall,
      // flat on a tall pane, the lanes' names stand in three rows above them: that much more is framed
      keep: () => (flat && tall ? [[0, 0, -flatL.long / 2 - flatL.long * 0.13]] : []),
      stat,
      today: () => { const best = furthest(); return best ? { text: `${name(best)} reaches the most: ${plural(conesOf(best).future.size, "note")} in its future`, label: "Show it", run: () => { choose(best); invalidate(); } } : null; },
      api: { layout: () => L, graph: () => G, cones: id => conesOf(id), selected: () => selected, notes: () => ids, pos: () => Object.fromEntries(now), settled: () => !travel, lit: () => (selected ? litPairs.length : 0), walls: () => shell.children.filter(o => o.isMesh).length, curves: () => lit.children.length,
        edge: dy => edgeAt(dy < 0 ? L.edge.past : L.edge.future, Math.abs(dy)), sweep: () => ({ front, t: clock, shining: [...flares].filter(([, k]) => k > 0.3).map(([id]) => id) }),
        heightAt, bands: () => bands, present: () => (present.children.length ? present.children[0].position.y : null), floors: () => scale.children.filter(o => o.isMesh), laneAt: () => laneAt },
      dispose() { drop(lit); drop(shell); drop(scale); drop(present); drop(wave); },
    };
  },
};
