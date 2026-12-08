// Runs one scene: puts it on the stage with the shared orbit, frame and picking, and returns what a host holds.
// A scene is { id, name, hint, home, stage, actions, build(ctx) }, and build returns
//   targets()      [{ at, r, key: { kind, id, tip } }]: what can be clicked, for pick.js
//   click(key)     a press on one of them
//   hover(key)     optional: the pointer is over one (or null)
//   update(inputs) the host's state changed (a new scan, a selection)
//   frame()        optional: once before every drawn frame
//   framing()      optional: points the model will reach as it moves, framed with what is drawn now
//   keep()         optional: points the opening view always holds, such as the room its names need
//   fits(aspect)   optional: false when the pane's shape now calls for another arrangement than the one built
//   stat()         its one-line summary; today() { text, label, run } or null; api: what its test reads
// It draws only when something changed (a turn, a click, an update), not every frame.
import { makeStage } from "./stage.js";
import { makeOrbit } from "./orbit.js";
import { makeFrame } from "./frame.js";
import { nearest, project } from "./pick.js";
import { tooFew } from "./scenes/few.js";

// What a host holds when the computer gives no 3D graphics: the same handle, over a screen that says so and offers the graph.
function noGraphics(el, def, o) {
  const frame = makeFrame(el, o.theme), act = o.onAction || (() => {});
  const empty = tooFew(frame, act, "No 3D graphics", ["This view needs 3D graphics (WebGL).", "It is switched off or not available here."]);
  const none = () => null;
  return {
    view: def.id, resize() {}, fits: () => true, keyAt: none, noteAt: none, pageAt: none, mark() {}, update() {}, stat: empty.stat, today: none,
    turn: none, snapshot: none, extent: none, cost: none, tilt: () => false, api: empty.api, dispose() { frame.dispose(); },
  };
}

export function runScene(el, def, o) {
  // a scene whose light depends on what it was given (the City by day or night) names its stage from the inputs
  let stage;
  const asked = typeof def.stage === "function" ? def.stage(o.inputs) : def.stage;
  try { stage = makeStage(el, o.theme, { ...asked, quality: o.inputs?.quality || null }); }   // a host (or a test) may fix the quality
  catch (e) { console.warn("vault-graph-views: no 3D graphics:", e.message); return noGraphics(el, def, o); }
  const frame = makeFrame(el, o.theme);
  let raf = 0, dead = false, over = null, marks = new Map(), hovering = false, last = 0;
  // Motion is on when the host asks for it (o.motion) and the person hasn't asked for less: a scene's tick(t) moves its lights, and a
  // scene that says drift turns slowly while the pointer is away from it. The drawing then repeats every frame; otherwise only on change.
  const moving = !!o.motion && !(globalThis.matchMedia && globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches);
  stage.canvas.addEventListener("pointerenter", () => { hovering = true; }); stage.canvas.addEventListener("pointerleave", () => { hovering = false; });
  // a ring on each marked note the scene shows (every scene lists its notes in targets(), kind "note")
  const names = new Map(((o.data && o.data.nodes) || []).map(n => [n.id, n.name]));
  const ring = () => frame.rings(marks.size ? scene.targets().filter(k => k.key.kind === "note" && marks.has(k.key.id)).map(({ key: { id }, at, r, seen }) => ({ id, at, r, seen, n: marks.get(id), name: names.get(id) || id, open: () => o.onOpen && o.onOpen(id) })) : [], stage);
  // framed again when what it holds changes, or the controls take noticeably more or less of the pane (an answer that arrives later)
  let fitted = null;
  const crowded = () => { const r = frame.room(stage); return !fitted || Math.abs(r.top - fitted.top) > 12 || Math.abs(r.bottom - fitted.bottom) > 12; };
  const settle = () => { if (stage.changed() || crowded()) refit(); orbit.apply(); if (scene.frame) scene.frame(); frame.place(stage); ring(); };
  const draw = () => {
    raf = 0; if (dead) return;
    if (moving) { const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now; if (scene.tick) scene.tick(now / 1000, dt); if (def.drift && !hovering && orbit.tilted) orbit.set({ yaw: orbit.yaw + dt * def.drift }); }
    settle(); stage.render();
    if (moving) invalidate();
  };
  const invalidate = () => { if (!raf && !dead) raf = requestAnimationFrame(draw); };
  const keyAt = (x, y) => { const b = stage.canvas.getBoundingClientRect(); orbit.apply(); return nearest(stage, scene.targets(), x - b.left, y - b.top); };
  // the picture changed under the pointer: what was said about the thing it rested on goes
  const unrest = () => { frame.tip(null); frame.under(null); over = null; };
  const rayAt = (x, y) => { const b = stage.canvas.getBoundingClientRect(); orbit.apply(); return stage.ray(x - b.left, y - b.top); };
  const orbit = makeOrbit(stage, {
    ...def.home, onChange: invalidate,
    // a scene waiting for a place in the sky takes the press first: press(ray) answers true when it used it
    onClick(x, y) { if (scene.press && scene.press(rayAt(x, y))) { unrest(); invalidate(); return; } const k = keyAt(x, y); if (k) { scene.click(k); unrest(); invalidate(); } },
    // a scene whose things can be moved takes the drag: grab(key, ray) answers { move(ray), drop(), cancel() }
    onGrab(x, y) {
      const k = scene.grab && keyAt(x, y), held = k && scene.grab(k, rayAt(x, y));
      return held ? { move(px, py) { held.move(rayAt(px, py)); unrest(); invalidate(); }, drop() { held.drop(); invalidate(); }, cancel() { held.cancel(); invalidate(); } } : null;
    },
    onHover(x, y) {
      const k = keyAt(x, y), b = stage.canvas.getBoundingClientRect();
      stage.canvas.style.cursor = k ? "pointer" : "";
      frame.tip(k && k.tip ? k.tip : null, x - b.left, y - b.top);
      frame.under(k ? { x: x - b.left, y: y - b.top } : null); invalidate();
      if ((k && k.kind + k.id) === (over && over.kind + over.id)) return;
      over = k;
      if (scene.hover) { scene.hover(k); invalidate(); }
    },
  });
  // lift(): the view's own Tilt / Flat button. The scene redraws its controls and the host is told (o.onTilt).
  const lift = () => { orbit.tilt(); if (scene.relabel) scene.relabel(); refit(); if (o.onTilt) o.onTilt(orbit.tilted); };
  const scene = def.build({ stage, frame, orbit, invalidate, lift, ...o });
  // The camera is framed to what the scene really drew, in the room the controls leave. A pane taller than it is wide looks
  // further down on a lifted scene when that shows clearly more of it (a ground layout does; a standing column doesn't).
  const frameAt = view => stage.fit({ ...view, dist: (def.home && def.home.dist) || 48, room: frame.room(stage), fill: def.home && def.home.fill, also: scene.framing && scene.framing(), keep: scene.keep && scene.keep() });
  const refit = () => {
    orbit.open(null);
    const own = orbit.rest();
    if (orbit.tilted && !own.long && (stage.camera.aspect || 1) < 0.85) {
      const steeper = [0, 0.2, 0.4].map(more => ({ ...own, pitch: Math.min((def.home && def.home.maxPitch) || 1.4, own.pitch + more) }));
      const area = steeper.map(frameAt);
      let best = 0; for (let i = 1; i < area.length; i++) if (area[i] > area[best] * 1.12) best = i;
      orbit.open(steeper[best].pitch);
    }
    frameAt(orbit.rest());
    fitted = frame.room(stage);
  };
  refit(); invalidate();
  return {
    view: def.id,
    resize() { stage.resize(); refit(); invalidate(); },
    // false after a resize that calls for another arrangement (the Heat clock's dials, side by side or stacked): mount it again
    fits: () => !scene.fits || scene.fits(stage.camera.aspect || 1),
    // what is under a point of the page (client coordinates): { kind, id, tip } or null. kind "note" is a note's id;
    // a scene names its other kinds (a day, a loop). Clicks, hover and tests all go through keyAt.
    keyAt,
    noteAt(x, y) { const k = keyAt(x, y); return k && k.kind === "note" ? k.id : null; },
    // where a point of the scene is on the page now (client coordinates), for a host that points at something
    pageAt(at) { orbit.apply(); const p = project(stage, at), b = stage.canvas.getBoundingClientRect(); return p && { x: p.x + b.left, y: p.y + b.top }; },
    // notes the host wants to stand out: Map or object of note id -> how many things are wrong (1 or more), with the legend text; null or empty clears
    mark(notes, text) { marks = notes instanceof Map ? notes : new Map(Object.entries(notes || {})); frame.mark(marks.size ? text || "needs attention" : null); invalidate(); },
    update(inputs) { scene.update(inputs || {}); unrest(); refit(); invalidate(); },
    stat: () => scene.stat(),
    today: () => (scene.today ? scene.today() : null),
    // how the view is turned now; with { yaw, pitch, dist } (any of them), turns it there
    turn(next) { if (next) orbit.set(next); return { yaw: orbit.yaw, pitch: orbit.pitch, dist: orbit.dist }; },
    snapshot() { settle(); return stage.snapshot(); },
    // for the pass rules and the contact sheet: where the model sits on the canvas, and what one frame costs to draw
    extent() { settle(); return stage.extent(); },
    cost() { settle(); return stage.cost(); },
    // tilt(true) shows it in 3D, tilt(false) lays it flat; returns how it is now (tilt() only asks)
    tilt(on) { if (on !== undefined && !!on !== orbit.tilted) { orbit.tilt(on); if (scene.relabel) scene.relabel(); refit(); invalidate(); } return orbit.tilted; },
    api: scene.api || {},
    dispose() { dead = true; cancelAnimationFrame(raf); orbit.dispose(); if (scene.dispose) scene.dispose(); frame.dispose(); stage.dispose(); },
  };
}
