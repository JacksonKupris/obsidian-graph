// Runs one scene: puts it on the stage with the shared orbit, frame and picking, and returns what a host holds.
// A scene is { id, name, hint, home, stage, actions, build(ctx) }, and build returns
//   targets()      [{ at, r, key: { kind, id, tip } }]: what can be clicked, for pick.js
//   click(key)     a press on one of them
//   hide(hides)    optional: for what it paints itself, out of the veil's reach; hides(id) says a note is left out for now
//   pickAt(ray)    optional: the key a ray { from, way } reaches, for a scene that bends light, instead of the nearest target on screen
//   hover(key)     optional: the pointer is over one (or null)
//   update(inputs) the host's state changed (a new scan, a selection)
//   frame()        optional: once before every drawn frame
//   tick(t, dt, unseen)  optional: it moves: t is the view's own time and dt how far it went since the last frame (play.js), so Pause and Speed
//                  (unseen: no more frames will follow, so a move ends now)
//                  come with it. ctx.play says whether it is running now
//   choices        optional: { get(), set(it) } what was chosen inside the view, carried over when the host mounts it again
//   framing()      optional: points the model will reach as it moves, framed with what is drawn now
//   keep()         optional: keep(view) points the opening view always holds (view: the angle it is fitted for), such as the room its names need
//   fits(aspect)   optional: false when the pane's shape now calls for another arrangement than the one built
//   stat()         its one-line summary; today() { text, label, run } or null; api: what its test reads
// It draws when something changed (a turn, a click, an update) or while it moves; pace.js says when and how often.
import { night } from "./contract.js";
import { makeStage } from "./stage.js";
import { wantsMotion } from "./motion.js";
import { makeOrbit } from "./orbit.js";
import { makePace } from "./pace.js";
import { makePlay } from "./play.js";
import { makeFrame } from "./frame.js";
import { nearest, project } from "./pick.js";
import { makeVeil } from "./veil.js";
import { tooFew } from "./scenes/few.js";

// What a host holds when the computer gives no 3D graphics: the same handle, over a screen that says so and offers the graph.
function noGraphics(el, def, o) {
  const frame = makeFrame(el, o.theme), act = o.onAction || (() => {});
  const empty = tooFew(frame, act, "No 3D graphics", ["This view needs 3D graphics (WebGL).", "It is switched off or not available here."]);
  const none = () => null;
  return {
    view: def.id, resize() {}, fits: () => true, keyAt: none, noteAt: none, pageAt: none, mark() {}, light() {}, hide() {}, update() {}, stat: empty.stat, today: none,
    turn: none, snapshot: none, extent: none, cost: none, tilt: () => false, focus: () => false, back: () => false, keep: () => null, home() {}, zoom() {}, nudge() {}, where: () => null, api: empty.api, dispose() { frame.dispose(); },
  };
}

export function runScene(el, def, o) {
  // a scene whose light depends on what it was given (the City by day or night) names its stage from the inputs
  let stage;
  const asked = typeof def.stage === "function" ? def.stage(o.inputs) : def.stage;
  try { stage = makeStage(el, o.theme, { ...asked, quality: o.inputs?.quality || null }); }   // a host (or a test) may fix the quality
  catch (e) { console.warn("vault-graph-views: no 3D graphics:", e.message); return noGraphics(el, def, o); }
  if (def.night) o = { ...o, theme: night(o.theme) };   // its words sit on its own dark room, not on the host's page
  // notes the host leaves out for now: shrunk away round every drawing (the snapshot's and the cost's too), and not there to be pressed or named
  const veil = makeVeil(stage.scene, { rise: def.rise }), paint = stage.render;
  stage.render = function () { const lift = veil.on(); try { paint.call(stage); } finally { lift(); } };
  const noteOf = key => (key.notes !== undefined ? key.notes : key.kind === "note" || key.kind === "moon" ? key.id : null);
  const things = () => { const all = scene.targets(); return veil.any ? all.filter(k => !veil.hides(noteOf(k.key))) : all; };
  const frame = makeFrame(el, o.theme, { picture: !!def.picture });
  frame.goal(def.goal);
  frame.gestures("Click or tap a thing to see it. Drag to move the picture. Scroll or pinch to zoom.");
  let over = null, marks = new Map(), hovering = false;
  // Motion is on when the host asks for it (o.motion) and the person hasn't asked for less: a scene's tick(t) moves its lights, and a
  // scene that says drift turns slowly while the pointer is away from it. The drawing then repeats; otherwise only on change.
  const moving = wantsMotion(o), play = makePlay({ on: moving, onChange: () => { frame.again(); pace.wake(); invalidate(); } });
  stage.canvas.addEventListener("pointerenter", () => { hovering = true; }); stage.canvas.addEventListener("pointerleave", () => { hovering = false; });
  // Every marked note is counted and listed, so the number is the same in every view and a click cannot change it; a ring goes
  // on each one the scene shows (every scene lists its notes in targets(), kind "note")
  const names = new Map(((o.data && o.data.nodes) || []).map(n => [n.id, n.name]));
  const ring = () => {
    const drawn = new Map(marks.size ? things().filter(k => k.key.kind === "note" && marks.has(k.key.id)).map(k => [k.key.id, k]) : []);
    frame.rings([...marks].filter(([id]) => names.has(id)).map(([id, n]) => {
      const { at, r, seen } = drawn.get(id) || {};
      return { id, at, r, seen, n, name: names.get(id) || id, open: () => o.onOpen && o.onOpen(id) };
    }), stage);
  };
  // The notes a host lights (a search's answer): each glows where the scene draws it and the rest is dimmed. A thing that
  // stands for several notes (a district, a day) glows for one that has no thing of its own here.
  let lit = new Set();
  const glow = () => {
    const out = [], own = new Set(), all = lit.size ? things() : [];
    for (const k of all) if ((k.key.kind === "note" || k.key.kind === "moon") && lit.has(k.key.id)) { own.add(k.key.id); out.push({ id: k.key.id, at: k.at, r: k.r }); }
    for (const k of all) { const id = [].concat(k.key.notes ?? k.key.holds ?? []).find(i => lit.has(i) && !own.has(i)); if (id !== undefined) out.push({ id, at: k.at, r: k.r }); }
    stage.canvas.style.filter = frame.lights(out, stage) ? "brightness(0.38)" : "";
  };
  // The note the host picked is named where the scene draws it, or where the thing that holds it is
  let picked = (o.inputs && o.inputs.selected) || null;
  const find = () => {
    if (!picked || !names.has(picked)) return frame.found(null, stage);
    const all = things(), k = all.find(t => (t.key.kind === "note" || t.key.kind === "moon") && t.key.id === picked) || all.find(t => [].concat(t.key.notes ?? t.key.holds ?? []).includes(picked));
    frame.found({ name: names.get(picked), at: k && k.at, r: (k && k.r) || 0, open: () => o.onOpen && o.onOpen(picked) }, stage);
  };
  // framed again when what it holds changes, or the controls take noticeably more or less of the pane (an answer that arrives later)
  let fitted = null;
  const crowded = () => { const r = frame.room(stage); return !fitted || Math.abs(r.top - fitted.top) > 12 || Math.abs(r.bottom - fitted.bottom) > 12; };
  // The camera goes to a note (focus) and back to where it was before (back). seat: the note it is at, and where that note
  // was last, so a body that moves is followed; before: the view it left, kept while it goes from note to note.
  let seat = null, before = null, leaving = null;   // leaving: the framing a tilt started from
  const placeOf = id => things().find(k => k.key.kind === "note" && k.key.id === id);
  const follow = () => { const k = seat && placeOf(seat.id); if (!k) return; const [a, b] = [k.at, seat.at]; if (a.some((v, i) => v !== b[i])) { orbit.carry(a[0] - b[0], a[1] - b[1], a[2] - b[2]); seat.at = [...a]; } };
  const forget = () => { seat = before = null; };
  // a scene that can stand the camera somewhere in it (the City's street) says so with leave(): steps back out, false when not in it
  const leave = move => !!(scene.leave && scene.leave(move));
  const tiltTo = on => { leave(false); forget(); leaving = stage.framing(); orbit.tilt(on); if (scene.relabel) scene.relabel(); refit(); };
  const settle = () => { if (stage.changed() || crowded()) { refit(); if (scene.reframed) scene.reframed(); } stage.framed(leaving, leaving ? orbit.along : 1); if (orbit.along === 1) leaving = null; orbit.apply(); if (scene.frame) scene.frame(); ring(); glow(); frame.place(stage, veil.hides); find(); };
  const draw = () => {
    if (moving) { const { t, dt, real } = play.step(); if (scene.tick) scene.tick(t, dt, !pace.looking()); follow();
      // a move from one place to another is finished at once when nobody is looking: no more frames will follow this one
      const going = orbit.step(pace.looking() ? real : 1);
      if (!going && dt && def.drift && !hovering && orbit.tilted) orbit.set({ yaw: orbit.yaw + dt * def.drift });
      // paused, a move under way and a note growing back still finish
      if (!play.running && (going || veil.growing)) invalidate(); }
    settle(); stage.render();
    if (stage.behind.waiting()) invalidate();   // the marks take turns being looked at: go on until each has been, from where the camera stopped
  };
  const pace = makePace(el, { frame: draw, moving: () => play.running }), invalidate = pace.invalidate;
  const keyAt = (x, y) => { const b = stage.canvas.getBoundingClientRect(); orbit.apply(); return scene.pickAt ? scene.pickAt(stage.ray(x - b.left, y - b.top)) : nearest(stage, things(), x - b.left, y - b.top); };
  // the picture changed under the pointer: what was said about the thing it rested on goes
  // the view is told too, or it keeps that thing lit until something else is pointed at
  const unrest = () => { frame.tip(null); frame.under(null); if (over && scene.hover) scene.hover(null); over = null; };
  const rayAt = (x, y) => { const b = stage.canvas.getBoundingClientRect(); orbit.apply(); return stage.ray(x - b.left, y - b.top); };
  const orbit = makeOrbit(stage, {
    ...def.home, onChange: invalidate, calm: () => !moving,
    onto(x, y) { const all = things(), b = stage.canvas.getBoundingClientRect(); orbit.apply(); const k = nearest(stage, all, x - b.left, y - b.top), t = k && all.find(i => i.key === k); return t ? t.at : null; },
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
  const lift = () => { tiltTo(!orbit.tilted); invalidate(); if (o.onTilt) o.onTilt(orbit.tilted); };
  const tilting = (up, down) => ({ label: orbit.tilted ? "Flat" : "Tilt", title: orbit.tilted ? down : up, run: lift });   // the button for it: what tilting shows here, and what laying it flat does
  const scene = def.build({ stage, frame, orbit, invalidate, lift, tilting, play, ...o });
  if (scene.tick) frame.play(play);
  // The camera is framed to what the scene really drew, in the room the controls leave. A pane taller than it is wide looks
  // further down on a lifted scene when that shows clearly more of it (a ground layout does; a standing column doesn't).
  const frameAt = view => stage.fit({ ...view, dist: (def.home && def.home.dist) || 48, room: frame.room(stage), fill: def.home && def.home.fill, also: scene.framing && scene.framing(), keep: scene.keep && scene.keep(view) });
  // How far down is chosen once for a shape of pane: names and buttons coming and going (a note picked) must not tip the picture over.
  let posed = null;
  const refit = () => {
    const c = stage.canvas, shape = c.clientWidth + "x" + c.clientHeight + orbit.tilted;
    if (posed === shape) { frameAt(orbit.rest()); fitted = frame.room(stage); return; }
    orbit.open(null);
    const own = orbit.rest();
    if (orbit.tilted && !own.long && (stage.camera.aspect || 1) < 0.85) {
      const steeper = [0, 0.2, 0.4].map(more => ({ ...own, pitch: Math.min((def.home && def.home.maxPitch) || 1.4, own.pitch + more) }));
      const area = steeper.map(frameAt);
      let best = 0; for (let i = 1; i < area.length; i++) if (area[i] > area[best] * 1.12) best = i;
      orbit.open(steeper[best].pitch);
    }
    posed = shape;
    frameAt(orbit.rest());
    fitted = frame.room(stage);
  };
  frame.through(stage.canvas);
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
    pageAt(at) { orbit.apply(); const p = project(stage, at), b = stage.canvas.getBoundingClientRect(); return p && { x: p.x + b.left, y: p.y + b.top, px: p.px }; },
    // notes the host wants to stand out: Map or object of note id -> how many things are wrong (1 or more), with the legend text; null or empty clears
    mark(notes, text, detail) { marks = notes instanceof Map ? notes : new Map(Object.entries(notes || {})); frame.mark(marks.size ? text || "needs attention" : null, detail); invalidate(); },
    // notes to light (a list or Set of ids; null or empty: none), such as a search's matches
    light(ids) { lit = new Set(ids || []); invalidate(); },
    // notes to leave out of the picture (a list or Set of ids; null or empty: none), such as those a time-lapse hasn't come to: the rest
    // stays where it is, and with motion one that comes back grows into place
    hide(ids) { veil.set(ids, moving); scene.hide?.(veil.hides); unrest(); invalidate(); },
    update(inputs) { if (inputs && "selected" in inputs) picked = inputs.selected || null; scene.update(inputs || {}); unrest(); refit(); invalidate(); },
    stat: () => scene.stat(),
    // one button per action: where the view's own buttons already offer it, the finding is words only
    today: () => { const t = scene.today ? scene.today() : null; return t && frame.offers(t.label) ? { text: t.text, title: t.title } : t; },
    // how the view is turned now; with { yaw, pitch, dist } (any of them), turns it there
    turn(next) { const { chosen, card, ...at } = next || {}; if (chosen) scene.choices.set(chosen); if (card) frame.card(true); if (Object.keys(at).length) orbit.set(at, true); return { yaw: orbit.yaw, pitch: orbit.pitch, dist: orbit.dist, x: orbit.x, y: orbit.y, z: orbit.z }; },
    snapshot() { settle(); return stage.snapshot(); },
    // for the pass rules and the contact sheet: where the model sits on the canvas, and what one frame costs to draw
    extent() { settle(); return stage.extent(scene.keep && scene.keep()); },
    cost() { settle(); return stage.cost(); },
    // tilt(true) shows it in 3D, tilt(false) lays it flat; returns how it is now (tilt() only asks)
    tilt(on) { if (on !== undefined && !!on !== orbit.tilted) { pace.used(); tiltTo(on); invalidate(); } return orbit.tilted; },
    // goes to a note and answers whether the scene shows it; `spot`: where on the canvas to show it, { x, y } in CSS pixels, when
    // a panel covers part of the picture (else its middle). back() returns to the view before the first focus; false when there is none.
    focus(id, spot) {
      const k = placeOf(id); if (!k) return false;
      if (scene.walking && scene.walking()) return true;   // the scene takes the camera there itself
      if (seat && seat.id === id) return true;
      if (!before) before = { at: orbit.now(), opened: !orbit.turned };
      seat = { id, at: [...k.at] }; const mid = stage.aim(); orbit.to(k.at, spot ? { x: spot.x - mid.x, y: spot.y - mid.y } : undefined); return true;
    },
    where(id) { const k = placeOf(id); settle(); return k ? project(stage, k.at) : null; },   // where on the canvas a note is, null when it isn't shown
    leave: () => leave(true),
    back() { const stepped = leave(true); if (!before) return stepped; const b = before; forget(); orbit.go(b.at, b.opened); return true; },
    // for a host that mounts the view again (another shape of pane, another look): what to give turn() so it carries on, the view
    // back() would return to; null while it is as it opened
    keep() { const at = before ? (before.opened ? null : before.at) : orbit.turned ? orbit.ends() : null, chosen = scene.choices && scene.choices.get(), card = frame.explaining(); return chosen || card ? { ...at, ...(chosen && { chosen }), ...(card && { card }) } : at; },
    // the view as it opened; one step closer (above 1) or further; one press of an arrow (right and down are 1)
    home() { leave(false); forget(); orbit.home(); },
    zoom(by) { orbit.zoom(by); },
    nudge(dx, dy) { orbit.nudge(dx, dy); },
    api: { hold: yes => play.hold(yes), ...scene.api },
    pace,
    // the view's clock: play.state() is what to give play.set() after mounting it again; play.hold(true) pauses it
    play,
    dispose() { pace.dispose(); orbit.dispose(); if (scene.dispose) scene.dispose(); frame.dispose(); stage.dispose(); },
  };
}
