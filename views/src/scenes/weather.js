// Weather: how busy each topic is against its usual, as land under a sky. The ground is the pressure over the host's flat map:
// a topic named more than usual in the daily notes is a valley (low pressure), one gone quiet is a hill. Clouds gather over busy
// topics; a burst this week is a storm, the only place with rain and lightning. Steady topics get no weather at all.
//   data.nodes[]     name
//   inputs.weather   worked out by the host (src/contract.js WEATHER_SHAPE); update({ weather }) draws another week
//   inputs.selected  the host's selected note
//   onOpen(id) a note · onAction("graph") when there are no topics
import { Mesh, Group, BufferGeometry, Float32BufferAttribute, IcosahedronGeometry, CylinderGeometry, MeshBasicMaterial, MeshStandardMaterial, LineSegments, LineBasicMaterial, PointLight, Color, DoubleSide, AdditiveBlending } from "three";
import { plural, clip } from "../text.js";
import { tag } from "../veil.js";
import { surface } from "../surfaces.js";
import { copies, scrap, mix, span } from "../models/parts.js";
import { landscape } from "../terrain.js";
import { clouds, rain, bolt, dice } from "../models/clouds.js";

export const RADIUS = 14, RELIEF = 2.3, BUSY = 0.35;   // BUSY: doublings away from usual before a topic counts as busier or quieter
const CLOUD_UP = 2.5, NARROW = 0.85, FLASH = 4.6, EDGE = 1.8;   // EDGE: the strip round the map where the ground eases down to the countryside
const WARM = "#c2492f", COOL = "#3a78c9", PALE = "#e8eef5", RED = "#dc2626", BLUE = "#2563eb", VIOLET = "#7c3aed";
export const FRONTS = { warm: { colour: RED, say: "both busier than usual", key: "red front = two busy topics" }, cold: { colour: BLUE, say: "one busier, one not", key: "blue front = a busy topic and one that isn't" }, still: { colour: VIOLET, say: "neither busier than usual", key: "purple front = two topics, neither busy" } };
export const times = t => `${t.ratio >= 10 ? Math.round(t.ratio) : t.ratio.toFixed(1)}× usual`;
export const state = t => (t.storm ? "storm" : t.a >= BUSY ? "busy" : t.a <= -BUSY ? "quiet" : "steady");

// The part of the host's map worth showing: where the pressure differs or a note stands, with a margin. The rest is bare land.
function crop(f, notes) {
  let i0 = f.w, i1 = 0, j0 = f.h, j1 = 0; const take = (i, j) => { i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); };
  f.at.forEach((v, k) => { if (Math.abs(v) > 0.14) take(k % f.w, Math.floor(k / f.w)); });
  notes.forEach(n => take(Math.round((n.x - f.x0) / f.cell), Math.round((n.y - f.y0) / f.cell)));
  const m = Math.round(Math.max(i1 - i0, j1 - j0) * 0.06) + 2;
  i0 = Math.max(0, i0 - m); j0 = Math.max(0, j0 - m); i1 = Math.min(f.w - 1, i1 + m); j1 = Math.min(f.h - 1, j1 + m);
  if (i1 - i0 < 3 || j1 - j0 < 3) return f;
  const w = i1 - i0 + 1, at = []; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) at.push(f.at[j * f.w + i]);
  return { at, w, h: j1 - j0 + 1, cell: f.cell, x0: f.x0 + i0 * f.cell, y0: f.y0 + j0 * f.cell };
}
// Where everything stands. Pure (no GPU), so tests check it. The map's x and y become x and z; height is the pressure.
export function weatherLayout(data, w) {
  const f = crop(w.field, w.notes), wide = (f.w - 1) * f.cell, deep = (f.h - 1) * f.cell, s = (2 * RADIUS) / Math.max(wide, deep), cx = f.x0 + wide / 2, cy = f.y0 + deep / 2;
  const at = (x, y) => [(x - cx) * s, (y - cy) * s], rise = RELIEF / f.at.reduce((m, v) => Math.max(m, Math.abs(v)), 0.8);
  const half = [(wide * s) / 2, (deep * s) / 2], ease = d => { const u = Math.max(0, Math.min(1, d / EDGE)); return u * u * (3 - 2 * u); };
  const inland = (x, z) => ease(half[0] - Math.abs(x)) * ease(half[1] - Math.abs(z));   // 0 on the map's edge, 1 well inside it
  const ground = (x, z) => {   // height at any place, straight between the four nearest places of the pressure map
    const u = Math.max(0, Math.min(f.w - 1.001, (x / s + cx - f.x0) / f.cell)), v = Math.max(0, Math.min(f.h - 1.001, (z / s + cy - f.y0) / f.cell)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * f.w + i;
    return rise * inland(x, z) * ((f.at[k] * (1 - a) + f.at[k + 1] * a) * (1 - b) + (f.at[k + f.w] * (1 - a) + f.at[k + f.w + 1] * a) * b);
  };
  const byId = new Map(data.nodes.map(n => [n.id, n])), notes = w.notes.filter(n => byId.has(n.id)).map(n => { const [x, z] = at(n.x, n.y); return { id: n.id, n: byId.get(n.id), c: n.c, x, z, y: ground(x, z) }; });
  const own = new Map(); notes.forEach(n => { if (!own.has(n.c)) own.set(n.c, []); own.get(n.c).push(n); });
  const topics = w.topics.map(t => { const [x, z] = at(t.x, t.y); return { ...t, x, z, y: ground(x, z), state: state(t), notes: own.get(t.c) || [] }; }).sort((p, q) => q.storm - p.storm || Math.abs(q.a) - Math.abs(p.a));
  const near = t => topics.reduce((m, o) => (o === t ? m : Math.min(m, Math.hypot(o.x - t.x, o.z - t.z))), 6);
  const sky = topics.filter(t => t.state === "storm" || t.state === "busy").map(t => {
    const storm = t.storm, r = Math.max(storm ? 1.15 : 0.7, Math.min(storm ? 2.3 : 1.5, near(t) * 0.42, (storm ? 1.5 : 0.8) + t.a * 0.35));
    let top = t.y; for (let a = 0; a < 6.28; a += 0.52) top = Math.max(top, ground(t.x + Math.cos(a) * r, t.z + Math.sin(a) * r));
    return { c: t.c, storm, r, tall: storm ? r * 1.9 : r * 0.7, at: [t.x, top + CLOUD_UP, t.z], seed: t.c + 3 };
  });
  const by = new Map(topics.map(t => [t.c, t]));
  const fronts = w.fronts.map(q => { const a = by.get(q.a), b = by.get(q.b), dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1, half = Math.min(1.7, d * 0.35); return { ...q, ta: a, tb: b, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, along: [-dz / d, dx / d], to: [dx / d, dz / d], half }; });
  const inside = (x, y) => x >= f.x0 && x <= f.x0 + wide && y >= f.y0 && y <= f.y0 + deep, iso = w.iso.map(c => { const seg = []; for (let i = 0; i + 3 < c.seg.length; i += 4) { const [a, b, d, e] = c.seg.slice(i, i + 4); if (inside(a, b) && inside(d, e)) seg.push(...at(a, b), ...at(d, e)); } return { lv: c.lv, y: c.lv * rise, seg }; });
  const g = w.wind, wind = (x, z) => {   // straight between the four nearest places of the wind grid
    const u = Math.max(0, Math.min(g.w - 1.001, (x / s + cx - w.field.x0) / g.cell)), v = Math.max(0, Math.min(g.h - 1.001, (z / s + cy - w.field.y0) / g.cell)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = (j * g.w + i) * 2, down = k + g.w * 2;
    return [0, 1].map(c => (g.uv[k + c] * (1 - a) + g.uv[k + 2 + c] * a) * (1 - b) + (g.uv[down + c] * (1 - a) + g.uv[down + 2 + c] * a) * b);
  };
  return { s, rise, ground, topics, notes, clouds: sky, fronts, iso, wind, half, at, r: Math.max(0.06, Math.min(0.15, 1.7 / Math.sqrt(Math.max(1, notes.length)))) };
}

const geometry = (at, colour, index, per = 3) => { const g = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(at, 3)); if (colour) g.setAttribute("color", new Float32BufferAttribute(colour, per)); if (index) g.setIndex(index); g.computeVertexNormals(); return g; };

// the land as one sheet of grass, warm where it is low and cool where it is high, darker where rain has fallen
function land(L, stage, grass) {
  const [hx, hz] = L.half, nx = Math.max(24, Math.round((110 * hx) / RADIUS)), nz = Math.max(24, Math.round((110 * hz) / RADIUS)), at = [], col = [], index = [], c = new Color(), low = new Color(WARM), high = new Color(COOL), wet = new Color("#1c2733");
  const storms = L.clouds.filter(k => k.storm);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = -hx + (2 * hx * i) / nx, z = -hz + (2 * hz * j) / nz, y = L.ground(x, z), f = Math.min(1, Math.abs(y) / RELIEF);
    grass(x, z, c).lerp(y < 0 ? low : high, Math.min(1, f * 1.25) * 0.88);
    for (const k of storms) { const d = Math.hypot(x - k.at[0], z - k.at[2]) / k.r; c.lerp(wet, 0.62 * Math.max(0, Math.min(1, 1.9 - d * 1.35))); }
    at.push(x, y, z); col.push(c.r, c.g, c.b);
    if (i < nx && j < nz) { const k = j * (nx + 1) + i; index.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2); }
  }
  const earth = surface(stage.material("matte", "#ffffff"), "grass"); earth.vertexColors = true;   // the countryside's own grass, so no edge shows
  return new Mesh(geometry(at, col, index), earth);
}
// lines of equal pressure, laid on the land; every fourth is stronger, as on a printed chart
function contours(L, strong) {
  const at = [];
  L.iso.filter(c => (Math.round(c.lv / 0.12) % 4 === 0) === strong).forEach(c => { for (let i = 0; i < c.seg.length; i += 2) at.push(c.seg[i], L.ground(c.seg[i], c.seg[i + 1]) + 0.045, c.seg[i + 1]); });
  return new LineSegments(new BufferGeometry().setAttribute("position", new Float32BufferAttribute(at, 3)), new LineBasicMaterial({ color: "#f1f5f9", transparent: true, opacity: strong ? 0.6 : 0.24, depthWrite: false }));
}
// a sheen of standing water under each storm, following the ground and fading out at its edge
function puddles(L) {
  const at = [], col = [], index = [], rings = 9, round = 40;
  L.clouds.filter(k => k.storm).forEach(k => {
    const rnd = dice(k.seed), wob = [rnd() * 6, rnd() * 6], first = at.length / 3;
    for (let q = 0; q <= rings; q++) for (let i = 0; i < round; i++) { const a = (i / round) * 6.2832, f = q / rings, d = k.r * 1.05 * f * (1 + 0.14 * Math.sin(a * 3 + wob[0]) + 0.08 * Math.sin(a * 5 + wob[1])), x = Math.max(-L.half[0], Math.min(L.half[0], k.at[0] + Math.cos(a) * d)), z = Math.max(-L.half[1], Math.min(L.half[1], k.at[2] + Math.sin(a) * d)); at.push(x, L.ground(x, z) + 0.03, z); col.push(0.2, 0.32, 0.45, 0.72 * (1 - f * f)); }
    for (let q = 0; q < rings; q++) for (let i = 0; i < round; i++) { const j = (i + 1) % round, a = first + q * round, b = a + round; index.push(a + i, a + j, b + i, b + i, a + j, b + j); }
  });
  const mesh = new Mesh(geometry(at, col, index, 4), new MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.3, metalness: 0.4, depthWrite: false }));
  mesh.userData.backdrop = true; return mesh;
}
// the marks along a front, as on a weather map: half-moons for warm, triangles for cold, and for one that stands still both by
// turns, on opposite sides. Cold air pushes in under warm, so a cold front's triangles point at its busier topic.
export const marksOf = f => [0, 1, 2, 3].map(i => { const moon = f.kind === "warm" || (f.kind === "still" && i % 2 === 0);
  return { u: -f.half + ((i + 0.5) * f.half) / 2, moon, side: f.kind === "cold" ? (f.ta.a > f.tb.a ? -1 : 1) : f.kind === "still" && !moon ? -1 : 1 }; });
// fronts, laid on the land
function frontLines(L, lit) {
  const at = [], col = [], c = new Color(), put = (x, z) => { at.push(x, L.ground(x, z) + 0.09, z); col.push(c.r, c.g, c.b); };
  L.fronts.forEach((f, k) => {
    const dim = lit(k), [ax, az] = f.along, [bx, bz] = f.to, p = (u, v) => put(f.x + ax * u + bx * v, f.z + az * u + bz * v), ink = h => c.set(dim ? h : mix(h, "#1a212c", 0.72)), n = 24, step = (2 * f.half) / n, big = Math.min(0.26, f.half * 0.2);
    ink(FRONTS[f.kind].colour);
    for (let i = 0; i < n; i++) { const u = -f.half + i * step, v = u + step; p(u, -0.05); p(v, -0.05); p(u, 0.05); p(u, 0.05); p(v, -0.05); p(v, 0.05); }
    for (const { u, moon, side } of marksOf(f)) { ink(moon ? RED : BLUE);
      if (!moon) { p(u - big, 0); p(u + big, 0); p(u, side * big * 1.6); } else for (let a = 0; a < 8; a++) { const q = (a / 8) * Math.PI, r = ((a + 1) / 8) * Math.PI; p(u, 0); p(u + Math.cos(q) * big, side * Math.sin(q) * big); p(u + Math.cos(r) * big, side * Math.sin(r) * big); } }
  });
  return new Mesh(geometry(at, col), new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }));
}
// Where the air at (x, z) is `dt` seconds on (back, when dt is below zero): it moves with the wind there, as fast as the wind is
// strong, judged halfway along the step so that air circling a low stays on its circle.
export function drift(L, x, z, dt) {
  const go = (px, pz) => { const [u, v] = L.wind(px, pz), m = Math.hypot(u, v), k = m < 0.005 ? 0 : Math.min(2.6, m * 8) / m; return [u * k, v * k]; };
  const [a, b] = go(x, z), [c, d] = go(x + (a * dt) / 2, z + (b * dt) / 2);
  return [x + c * dt, z + d * dt];
}
// the air itself: many short trails, each the path its bit of air has just come along, so circling and crowding can be seen
const TAIL = 8, STEP = 0.16, AIR = "#bfe0ff", AIR_LOW = "#ffc7a3";
function airflow(L, n) {
  const rnd = dice(5), at = new Float32Array(n * TAIL * 6), col = new Float32Array(n * TAIL * 6), geo = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(at, 3)).setAttribute("color", new Float32BufferAttribute(col, 3));
  const object = new LineSegments(geo, new LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.65, depthWrite: false, blending: AdditiveBlending })); object.frustumCulled = false; object.userData.backdrop = true;
  const pale = new Color(AIR), warm = new Color(AIR_LOW), [hx, hz] = L.half;
  const start = p => { for (let i = 0; i < 6; i++) { p.x = (rnd() * 2 - 1) * hx; p.z = (rnd() * 2 - 1) * hz; if (Math.hypot(...L.wind(p.x, p.z)) > 0.03) break; } p.age = 0; p.life = 2 + rnd() * 5; return p; };
  const parts = Array.from({ length: n }, () => { const p = start({}); p.age = rnd() * p.life; return p; }), lengths = new Float32Array(n);
  const move = dt => {
    const P = geo.getAttribute("position"), C = geo.getAttribute("color"), p = P.array, c = C.array;
    parts.forEach((q, i) => {
      q.age += dt; if (q.age >= q.life || Math.abs(q.x) > hx || Math.abs(q.z) > hz) start(q);
      [q.x, q.z] = drift(L, q.x, q.z, dt);
      const ink = L.ground(q.x, q.z) < -0.25 ? warm : pale, seen = Math.min(1, q.age * 2, (q.life - q.age) * 2) * 0.85 + 0.15;
      let x = q.x, z = q.z, y = L.ground(x, z) + 0.3, long = 0;
      for (let k = 0; k < TAIL; k++) {
        const [bx, bz] = drift(L, x, z, -STEP), by = L.ground(bx, bz) + 0.3, o = (i * TAIL + k) * 6, near = seen * (1 - k / TAIL) ** 1.4, far = seen * (1 - (k + 1) / TAIL) ** 1.4;
        p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + 3] = bx; p[o + 4] = by; p[o + 5] = bz;
        c[o] = ink.r * near; c[o + 1] = ink.g * near; c[o + 2] = ink.b * near; c[o + 3] = ink.r * far; c[o + 4] = ink.g * far; c[o + 5] = ink.b * far;
        long += Math.hypot(bx - x, bz - z); x = bx; y = by; z = bz;
      }
      lengths[i] = long;
    });
    P.needsUpdate = C.needsUpdate = true;
  };
  move(0);
  return { object, move, seen: () => ({ trails: n, lit: lengths.filter(v => v > 0.05).length, far: lengths.reduce((m, v) => m + v, 0) / n }) };
}

export const weather = {
  picture: true, id: "weather", name: "Weather", goal: "See which topics are busier or quieter than usual.", hint: "Valleys are topics busier than usual, hills are quieter. Pick a topic's name to light its notes.",
  time: true,
  home: { yaw: 0.3, pitch: 0.6, dist: 40, min: 6, max: 140 },
  night: true, stage: { fog: [90, 260], ambient: 0.42, whole: true, lit: true, sun: 2.5, toSun: [-0.75, 1, 0.35], around: 0.45, glow: { strength: 0.35, radius: 0.5, threshold: 0.95 } },
  actions: ["graph"],
  build({ stage, frame, data, inputs, onOpen, onAction, invalidate }) {
    const narrow = a => a < NARROW, shape = narrow(stage.camera.aspect);
    let w = inputs.weather, L = weatherLayout(data, w), model = null, sky = null, drops = null, wind = null, country = null, round = "", strikes = [], pins = null, frontMesh = null, byId = new Map();
    let selected = null, picked = null, front = null, clock = 0;
    const count = s => L.topics.filter(t => t.state === s).length;
    const stat = () => {
      if (!L.topics.length) return "No topics yet";
      const parts = [[count("storm"), "storm"], [count("busy"), "busier topic"], [count("quiet"), "quieter topic"]].filter(p => p[0]).map(([n, word]) => plural(n, word));
      return parts.length ? parts.join(" · ") : "Calm: every topic is near its usual";
    };
    if (!L.topics.length) {
      frame.stat(stat());
      frame.controls({ at: "centre", lines: ["Weather compares each topic with how often your daily notes usually name it.", "There are no topics yet."], buttons: [{ label: "Open the graph", title: "Open the graph", run: () => onAction("graph") }] });
      return { targets: () => [], click() {}, update() {}, stat, today: () => null, api: { empty: true } };
    }
    const lights = c => (picked != null ? picked === c : front != null ? [L.fronts[front].a, L.fronts[front].b].includes(c) : true);
    function build() {
      if (model) scrap(stage.scene, model);
      model = new Group(); byId = new Map(L.notes.map(n => [n.id, n]));
      const storms = L.clouds.filter(c => c.storm);
      stage.sky(storms.length ? { top: "#080b12", haze: "#1b2432" } : { top: "#101a2c", haze: "#2a3b55" });
      const [hx, hz] = L.half;
      if (round !== `${hx} ${hz}`) {   // the countryside is the same for every week that covers the same ground
        if (country) scrap(stage.scene, country.group);
        country = landscape(stage, { core: { x: [-hx, hx], z: [-hz, hz] }, base: "#101a2c", dim: 0.42, floor: -0.04, open: true, fine: 200 });
        round = `${hx} ${hz}`; stage.scene.add(country.group);
      }
      model.add(land(L, stage, country.grass), contours(L, false), contours(L, true));
      if (storms.length) model.add(puddles(L));
      pins = copies(new IcosahedronGeometry(1, 2), new MeshStandardMaterial({ roughness: 0.5, metalness: 0 }), L.notes, (n, i, m) => { m.makeScale(L.r, L.r, L.r).setPosition(n.x, n.y + L.r * 0.7, n.z); return PALE; });
      model.add(tag(pins, L.notes.map(n => n.id)));
      sky = clouds(L.clouds, { detail: shape ? 3 : 4 }); if (L.clouds.length) model.add(sky.object);
      drops = rain(storms.map(c => ({ at: [c.at[0], c.at[2]], r: c.r, from: c.at[1], to: L.ground })), { n: shape ? 130 : 240 }); model.add(drops.object);
      strikes = storms.map((c, i) => {   // the three strongest storms light the land; the others only show their bolt
        const x = c.at[0] + c.r * 0.3, z = c.at[2] + c.r * 0.35, path = bolt([x, z], c.at[1] + 0.2, L.ground(x, z), c.seed), rods = path.slice(1).map((p, k) => [path[k], p]);
        const object = copies(new CylinderGeometry(1, 1, 1, 6), stage.material("light", "#f3f6ff"), rods, ([p, q], k, m) => { span(m, p, q, 0.055 * (1 - k / 12)); }); object.userData.backdrop = true; model.add(object);
        const lamp = i < 3 ? new PointLight("#cfdcff", 0, 11, 1.4) : null; if (lamp) { lamp.position.set(x, c.at[1] - 0.15, z); model.add(lamp); }
        return { c: c.c, object, lamp, seed: c.seed };
      });
      strike(null);
      wind = airflow(L, shape ? 400 : 900); model.add(wind.object);
      stage.scene.add(model);
    }
    // One soft flash at a time, seconds apart, never a flicker. t null: the still picture, with the bolt standing there faintly lit.
    function strike(t) {
      strikes.forEach((k, i) => { const since = t == null ? 0.12 : (t + i * 1.7) % FLASH, f = since < 0.5 ? Math.sin((since / 0.5) * Math.PI) : 0, on = !hidden(k.c); k.object.visible = on && f > 0.02; if (k.lamp) k.lamp.intensity = on ? f * 14 : 0; });
    }
    const hidden = c => picked === c;   // a chosen topic's own cloud steps aside, so its notes can be seen
    function paint() {
      const c = new Color();
      L.notes.forEach((n, i) => { const on = n.id === selected || lights(n.c), some = picked != null || front != null; pins.setColorAt(i, c.set(n.id === selected ? "#fde68a" : !on ? "#55606c" : some ? "#ffffff" : PALE)); });
      if (pins.instanceColor) pins.instanceColor.needsUpdate = true;
      sky.show(i => !hidden(L.clouds[i].c)); drops.object.visible = L.clouds.some(k => k.storm && !hidden(k.c));
      if (frontMesh) { model.remove(frontMesh); frontMesh.geometry.dispose(); frontMesh.material.dispose(); frontMesh = null; }
      if (L.fronts.length) { frontMesh = frontLines(L, k => front == null || front === k); model.add(frontMesh); }
      if (!clock) strike(null);
      frame.stat(stat());
    }
    const say = t => (t.state === "storm" ? `storm, ${times(t)}` : t.state === "busy" ? times(t) : t.state === "quiet" ? "quiet" : "steady");
    function relabel() {
      const labels = [], things = L.clouds.filter(c => !hidden(c.c)).flatMap(c => [{ id: "c" + c.c, at: [c.at[0], c.at[1] + c.tall * 0.3, c.at[2]], r: c.r * 0.9 }, ...(c.storm ? [{ id: "t" + c.c, at: [c.at[0], c.at[1] + c.tall * 0.85, c.at[2]], r: c.r }] : [])]);
      const sel = selected && byId.get(selected);
      if (sel) labels.push({ note: sel.id, text: clip(sel.n.name, 34), at: [sel.x, sel.y, sel.z], strong: true, dy: -20, run: () => visit(sel.id), title: `Open ${sel.n.name}` });
      if (picked != null) {
        const t = L.topics.find(q => q.c === picked);
        [...t.notes].sort((a, b) => (b.n.recent || 0) - (a.n.recent || 0) || (b.n.inlinks || 0) - (a.n.inlinks || 0)).slice(0, shape ? 4 : 6).forEach(n => { if (n.id !== selected) labels.push({ note: n.id, text: clip(n.n.name, 28), spots: [0.5, 1, 1.6].flatMap(u => [[n.x, n.y + u, n.z], [n.x + u * 1.6, n.y + u * 0.5, n.z], [n.x - u * 1.6, n.y + u * 0.5, n.z]]), from: [n.x, n.y, n.z], run: () => visit(n.id), title: `Open ${n.n.name}` }); });
      } else L.topics.filter(t => front == null || lights(t.c)).slice(0, front != null ? 2 : shape ? 5 : 11).forEach(t => {
        const c = L.clouds.find(k => k.c === t.c), up = c ? c.at[1] + c.tall * (c.storm ? 1.05 : 1) + 0.4 : t.y + 0.8;
        labels.push({ text: `${clip(t.name, shape ? 18 : 26)} · ${say(t)}`, spots: [0, 0.8, 1.7, 2.8].flatMap(u => [[t.x, up + u, t.z], [t.x + 1.2, up + u, t.z], [t.x - 1.2, up + u, t.z]]), from: [t.x, c ? c.at[1] + c.tall * 0.9 : t.y, t.z], to: [t.x, t.y, t.z], plate: t.state === "quiet" ? BLUE : t.state === "steady" ? "#64748b" : RED, run: () => pick(t.c), title: `Light the notes of ${t.name}` });
      });
      frame.labels(labels, things);
      frame.names(L.topics.filter(t => !hidden(t.c)).flatMap(t => t.notes).map(q => ({ id: q.id, title: clip(q.n.name, 28), at: () => [q.x, q.y + 0.4, q.z], run: () => visit(q.id) })));   // zoomed in, the middle names itself
      const f = front != null && L.fronts[front];
      frame.chip(picked != null ? `Topic: ${L.topics.find(t => t.c === picked).name}` : f ? `${f.ta.name} + ${f.tb.name}: ${plural(f.m, "shared daily note")}, ${FRONTS[f.kind].say}` : null, () => { picked = front = null; show(); });
    }
    function show() { paint(); relabel(); invalidate(); }
    function visit(id) { selected = id; show(); onOpen(id); }
    // pressing a topic, or a front, again or its chip shows everything
    function pick(c) { picked = picked === c ? null : c; front = null; if (picked != null) selected = null; show(); }
    function pair(k) { front = front === k ? null : k; picked = null; show(); }
    function explain() {
      const top = L.topics[0], quiet = L.topics.filter(t => t.state === "quiet").sort((a, b) => a.a - b.a)[0], insights = [];
      if (top.state === "storm" || top.state === "busy") insights.push({ text: `${top.name} is ${top.ratio.toFixed(1)}× busier than usual in your daily notes${top.storm ? ", most of it this week" : ""}.`, label: "Show it", run: () => pick(top.c) });
      if (quiet) insights.push({ text: `${quiet.name} has gone quiet. Its notes are the ones most likely to need a look.`, label: "Show it", run: () => pick(quiet.c) });
      if (L.fronts[0]) insights.push({ text: `${L.fronts[0].ta.name} and ${L.fronts[0].tb.name} come up in the same daily notes (${L.fronts[0].m}).`, label: "Show it", run: () => pair(0) });
      frame.explain({
        plain: "Picture a relief map of your topics. Ground sinks where your daily notes name a topic more than usual, and rises where they name it less. Clouds gather over busy ground, and it rains where mentions jumped this week.",
        about: "A topic's usual is its average mentions a week before the last three, which are compared with it. The lines on the ground are isobars: each joins places of equal height, so close lines mean a sharp difference. A front marks two topics named in the same daily notes.",
        legend: [{ color: WARM, text: "valley = named more than usual in daily notes" }, { color: COOL, text: "hill = named less than usual" }, { color: "#cbd5e1", text: "cloud = a busy topic, rain = it jumped this week" }, { color: AIR, text: "trail = the wind, faster where the ground differs sharply" }, ...Object.entries(FRONTS).filter(([kind]) => L.fronts.some(f => f.kind === kind)).map(([, f]) => ({ color: f.colour, text: f.key + ", named in the same daily notes" }))], insights,
      });
    }
    function redraw() {
      frontMesh = null; build();
      if (picked != null && !L.topics.some(t => t.c === picked)) picked = null;
      front = null; if (selected && !byId.has(selected)) selected = null;
      paint(); explain(); relabel();
    }
    selected = inputs.selected || null;
    frame.controls({ lines: ["Pick a topic's name to light its notes, or a front to see the two topics it joins"] });
    redraw();
    return {
      keep: () => L.clouds.flatMap(c => [[c.at[0], c.at[1] + c.tall * 1.05, c.at[2]]]),   // the camera leaves room for every cloud, also one that has stepped aside
      fits: a => narrow(a) === shape,
      tick(t, dt) { clock = t; drops.fall(t); strike(t); wind.move(dt); },
      targets: () => [
        ...L.notes.filter(n => lights(n.c) || n.id === selected).map(n => ({ at: [n.x, n.y + L.r * 0.7, n.z], r: Math.max(L.r * 1.4, 0.16), key: { kind: "note", id: n.id, tip: n.n.name } })),
        ...L.fronts.map((f, k) => ({ at: [f.x, L.ground(f.x, f.z) + 0.1, f.z], r: 0.5, key: { kind: "front", id: String(k), tip: `${f.ta.name} + ${f.tb.name}: ${plural(f.m, "shared daily note")}` } })),
        ...L.clouds.filter(c => !hidden(c.c)).map(c => ({ at: [c.at[0], c.at[1] + c.tall * 0.4, c.at[2]], r: c.r * 0.8, key: { kind: "topic", id: String(c.c), tip: L.topics.find(t => t.c === c.c).name } })),
      ],
      click(k) { if (k.kind === "note") visit(k.id); else if (k.kind === "front") pair(+k.id); else if (k.kind === "topic") pick(+k.id); },
      hover() {},
      update(next) {
        if (next.weather) { w = next.weather; L = weatherLayout(data, w); if (L.topics.length) redraw(); }
        if ("selected" in next) { selected = next.selected && byId.has(next.selected) ? next.selected : null; if (selected) picked = front = null; paint(); relabel(); }
      },
      stat,
      today: () => { const t = L.topics.find(q => q.state === "storm") || L.topics.find(q => q.state === "busy"); return t ? { text: `${t.name} is ${t.ratio.toFixed(1)}× busier than usual in your daily notes`, label: "Show it", run: () => { if (picked !== t.c) pick(t.c); } } : null; },
      api: { layout: () => L, selected: () => selected, picked: () => picked, front: () => front, rain: () => drops.drops.length, air: () => ({ ...wind.seen(), country: country.counts }), bolts: () => strikes.map(k => k.object.visible), lamps: () => strikes.map(k => (k.lamp ? k.lamp.intensity : 0)) },
      dispose() { scrap(stage.scene, model); if (country) scrap(stage.scene, country.group); },
    };
  },
};
