// Turning and zooming, one copy for every scene: drag turns, the wheel or a two-finger pinch zooms, and a press that
// didn't move is a click. The scene says where it opens (yaw, pitch, dist) and how far the zoom goes (min, max).
// The wheel zooms by how far it was turned (a trackpad sends many small steps); it zooms to the pointer.
// minPitch (default 0.3 rad, about 17 degrees) keeps the camera above the scene: dragged edge-on, a layered scene collapses to a line.
// A scene that is a model to turn in the hand (the Cas9 model) sets it to -1.4.
// Every scene is flat or in 3D, and tilt() goes between them. Flat looks straight down with the compass upright: a drag
// slides it. In 3D a drag turns it, and a drag with the right button or Shift slides it. Two fingers do the same everywhere:
// apart or together zooms, side by side slides, and in 3D twisting them turns it. A scene opens in 3D; a flat scene (a map
// laid on the ground) sets pan, opens flat at its own pitch (maxPitch 1.5) and is lifted to TILTED.
// Zooming keeps what is under the pointer there: onto(x, y) says where the thing under it is, else it is the level ground
// through the point looked at. In 3D a slide goes up and down only as far as the scene does, then on along the ground, so the
// camera never ends up under it.
// go() moves there over GLIDE seconds and a drag let go of while moving carries on a little, when calm() says motion is
// wanted; otherwise both stop at once. step(dt) moves them on: the host calls it before each frame.
//   onto(x, y)      the place of the thing drawn at these client coordinates, [x, y, z] in stage units, or null
//   onChange()      the view moved: draw again
//   onClick(x, y)   client coordinates of a press that wasn't a drag
//   onHover(x, y)   a mouse moving with no button down
//   onGrab(x, y)    a press: { move(x, y), drop(), cancel() } to drag what is under it instead of the view, or null
// what one wheel event multiplies the distance by: a mouse notch (100 pixels) is 8%, and no single event is more
const PER_PIXEL = Math.log(1.08) / 100;
function zoomBy(e) {
  const pixels = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1) * (e.ctrlKey ? 10 : 1);   // Control: a trackpad pinch
  return Math.exp(Math.max(-100, Math.min(100, pixels)) * PER_PIXEL);
}
const GLIDE = 0.55, FADE = 5, STILL = 0.05;   // seconds a move takes; how fast a let-go turn dies (a second); how long a pause before letting go ends it
const ease = u => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(2 - 2 * u, 3) / 2);
const KEYS = ["yaw", "pitch", "dist", "x", "y", "z"];
export function makeOrbit(stage, { yaw = 0.6, pitch = 0.3, dist = 48, min = 15, max = 110, minPitch = 0.3, maxPitch = 1.4, pan = false, onChange, onClick, onHover, onGrab, onto, calm = () => true, clock = () => performance.now() }) {
  let nearest = min, lowest;   // the closest and lowest the camera may come: lower while it stands at a place (stand)
  minPitch = Math.min(minPitch, pitch); maxPitch = Math.max(maxPitch, pitch);   // a view can always be turned back to how it opened
  // x, y, z: how far the point looked at is from the middle of the scene, as a share of the opening distance
  const cv = stage.canvas, s = { yaw, pitch, dist, x: 0, y: 0, z: 0 }, down = new Map();
  const DOWN = 1.55, TILTED = 0.75;   // DOWN: as near straight down as keeps the compass steady
  const flat = pan ? { pitch, yaw } : { pitch: DOWN, yaw: 0 };
  const home = { pitch };
  let turned = false;   // the person has turned or zoomed it: the opening view is no longer moved under them
  let lifted = !pan;   // in 3D: said, not read off the pitch, so a drag can't turn it into a sliding one half way
  let moved = false, start = null, gap = 0, pair = null, held = null, sliding = false;
  let lens = 0;   // 1: the long lens of a flat picture, 0: the usual one, between: changing
  let trip = null, spin = null, lastMove = 0;   // trip: a move under way { from, to, t }; spin: a let-go drag { x, y } in pixels a second
  const letGo = how => { if (held) { const was = held; held = null; was[how](); } };
  // a press or a wheel stops a move where it is; a flat picture is never left part way tipped over
  const halt = () => { if (trip && !lifted) Object.assign(s, flat); trip = spin = null; };
  cv.style.touchAction = "none";
  // the point looked at stays within what the scene holds (stage.half), or REACH when the stage doesn't say; one already further
  // out is only not let any further
  const REACH = 0.9, reach = (axis, v) => { const h = stage.half && stage.half(), most = Math.max(h ? h[axis] / dist + (axis === "y" ? 0 : 0.1) : REACH, Math.abs(s[axis])); return Math.max(-most, Math.min(most, v)); };
  lowest = minPitch;
  const clamp = d => Math.max(nearest, Math.min(max, d)), level = p => Math.max(lowest, Math.min(maxPitch, p));
  // how far one pixel is at the point looked at, as a share of the distance the camera stands from it
  const pixel = () => (2 * Math.tan(25 * Math.PI / 180)) / (cv.clientHeight || 300);
  // moves the point looked at by (dx, dy) pixels as seen on screen, each `by` long: across the ground on a flat picture, in
  // the plane facing the camera in 3D
  const shift = (dx, dy, by) => {
    const c = Math.cos(s.yaw), n = Math.sin(s.yaw), sp = lifted ? Math.sin(s.pitch) : 1, cp = lifted ? Math.cos(s.pitch) : 0;
    let along = sp * dy;
    if (lifted) {
      const want = s.y - cp * dy * by, y = reach("y", want), rest = (y - want) / (cp * by || 1);   // rest: the pixels the height had no room for
      s.y = y; along += rest * ((sp < 0 ? -1 : 1) / Math.max(0.3, Math.abs(sp)) - sp);
    }
    s.x = reach("x", s.x + (c * dx + n * along) * by);
    s.z = reach("z", s.z + (-n * dx + c * along) * by);
  };
  // the place under a pointer, seen from the point looked at, in the same shares
  const under = (px, py) => {
    const box = cv.getBoundingClientRect(), aim = stage.aim(), D = s.dist / dist, w = pixel() * D, dx = (px - box.left - aim.x) * w, dy = (py - box.top - aim.y) * w;
    const c = Math.cos(s.yaw), n = Math.sin(s.yaw), sp = lifted ? Math.sin(s.pitch) : 1, cp = lifted ? Math.cos(s.pitch) : 0;
    const flatOn = { x: c * dx + n * sp * dy, y: -cp * dy, z: -n * dx + c * sp * dy };
    if (!lifted) return flatOn;
    const thing = onto && onto(px, py);
    if (thing) { const p = stage.place(thing); return { x: p.x / dist - s.x, y: p.y / dist - s.y, z: p.z / dist - s.z }; }
    const from = { x: n * cp * D, y: sp * D, z: c * cp * D }, t = from.y / (from.y - flatOn.y);
    if (!(t > 0 && t < 2.5)) return flatOn;   // towards the horizon: no ground there
    return { x: from.x + t * (flatOn.x - from.x), y: 0, z: from.z + t * (flatOn.z - from.z) };
  };
  const slide = (dx, dy) => shift(-dx, -dy, pixel() * s.dist / dist);
  const turn = (dx, dy) => { s.yaw -= dx * 0.008; s.pitch = level(s.pitch + dy * 0.008); };
  // zooms by a factor, keeping what is under the pointer there. Out past the opening distance the scene comes back to the middle.
  const zoomAt = (by, px, py) => {
    const was = s.dist, at = under(px, py); s.dist = clamp(was * by);
    if (s.dist === was) return;
    // further out than it opened, it comes back to the middle; a little further is only two fingers not moving as one
    const far = dist * 1.1;
    if (s.dist > was && s.dist > far) { const back = Math.max(was, far) / s.dist; s.x *= back; s.y *= back; s.z *= back; return; }
    const share = 1 - s.dist / was;
    for (const k of ["x", "y", "z"]) s[k] = reach(k, s[k] + at[k] * share);
  };
  const middle = () => { const [a, b] = [...down.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, way: Math.atan2(b.y - a.y, b.x - a.x) }; };
  const nearYaw = (from, to) => Math.abs(to - from) <= Math.PI ? to : from + ((((to - from) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
  const spread = () => { const [a, b] = [...down.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const on = {
    pointerdown(e) {
      halt();
      down.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* a pointer that is already gone */ }
      if (down.size === 1) { moved = false; sliding = e.button === 2 || !!e.shiftKey; start = { x: e.clientX, y: e.clientY }; held = !e.button && onGrab ? onGrab(e.clientX, e.clientY) : null; }
      else { moved = true; gap = spread(); pair = down.size === 2 ? middle() : null; letGo("cancel"); }
    },
    pointermove(e) {
      const p = down.get(e.pointerId);
      if (!p) { if (e.pointerType === "mouse" && onHover) onHover(e.clientX, e.clientY); return; }
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (down.size === 2) {
        const g = spread(), was = pair, now = pair = middle();
        if (gap > 0 && g > 0 && was) {
          turned = true;
          slide(now.x - was.x, now.y - was.y);
          if (lifted) s.yaw += nearYaw(0, now.way - was.way);
          zoomAt(gap / g, now.x, now.y); onChange();
        }
        gap = g; return;
      }
      // a finger shakes more than a mouse, so it may wander further before the press counts as a drag
      if (!moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) > (e.pointerType === "touch" ? 10 : 3)) moved = true;
      if (!moved) return;
      if (held) { held.move(e.clientX, e.clientY); return; }
      turned = true;
      const now = clock(), dt = Math.max(0.004, (now - lastMove) / 1000), keep = spin && dt < STILL ? 0.6 : 0; lastMove = now;
      spin = { x: (spin ? spin.x * keep : 0) + (dx / dt) * (1 - keep), y: (spin ? spin.y * keep : 0) + (dy / dt) * (1 - keep) };
      if (!lifted) slide(dx, dy);
      else if (sliding) slide(dx, dy);
      else turn(dx, dy);
      onChange();
    },
    pointerup(e) {
      if (!down.delete(e.pointerId)) return;
      const dropped = !!held; letGo(moved ? "drop" : "cancel");
      if (down.size) { moved = true; spin = null; return; }   // one finger of two lifted: the other goes on, from where it is
      // let go while still moving: it carries on, slower and slower
      if (spin && (!moved || dropped || calm() || clock() - lastMove > STILL * 1000 || Math.hypot(spin.x, spin.y) < 60)) spin = null;
      if (spin) onChange();
      if (!moved && !e.button && onClick) onClick(e.clientX, e.clientY);   // not a right or middle click
    },
    pointercancel(e) { down.delete(e.pointerId); spin = null; letGo("cancel"); },
    wheel(e) { e.preventDefault(); halt(); turned = true; zoomAt(zoomBy(e), e.clientX, e.clientY); onChange(); },
    // a right-button drag slid the view, so its menu doesn't open; a right click still gets it
    contextmenu(e) { if (moved) e.preventDefault(); },
  };
  for (const [name, fn] of Object.entries(on)) cv.addEventListener(name, fn, { passive: name !== "wheel" && name !== "contextmenu" });
  return {
    get yaw() { return s.yaw; }, get pitch() { return s.pitch; }, get dist() { return s.dist; },
    get x() { return s.x; }, get y() { return s.y; }, get z() { return s.z; },
    get moving() { return !!(trip || (spin && !down.size)); },
    get along() { return trip ? ease(trip.t) : 1; },   // how far through a move it is
    now: () => Object.fromEntries(KEYS.map(k => [k, s[k]])),
    get turned() { return turned; },   // whether it was moved from how it opened
    ends: () => Object.fromEntries(KEYS.map(k => [k, (trip ? trip.to : s)[k]])),   // where a move under way will leave it
    // a move under way goes on by dt seconds; true while there is more to come
    step(dt) {
      if (trip) {
        trip.t = Math.min(1, trip.t + dt / GLIDE);
        const u = ease(trip.t); for (const k of KEYS) s[k] = trip.from[k] + (trip.to[k] - trip.from[k]) * u;
        if (trip.t === 1) { Object.assign(s, trip.to); trip = null; }
      } else if (spin && !down.size) {
        const dx = spin.x * dt, dy = spin.y * dt, left = Math.exp(-FADE * dt);
        if (lifted && !sliding) turn(dx, dy); else slide(dx, dy);
        spin.x *= left; spin.y *= left;
        if (Math.hypot(spin.x, spin.y) < 12) spin = null;
      }
      return !!(trip || (spin && !down.size));
    },
    // moves there { any of yaw, pitch, dist, x, y, z }, the short way round; at once when motion isn't wanted.
    // opened: that is how it opened, so a pane of another shape may still pick its own pitch
    go(next, opened = false) {
      spin = null; turned = !opened;
      const to = { ...s, ...(trip && trip.to), ...next };
      to.dist = clamp(to.dist); to.pitch = lifted ? level(to.pitch) : flat.pitch; to.yaw = lifted ? nearYaw(s.yaw, to.yaw) : flat.yaw;
      if (calm()) { trip = null; Object.assign(s, to); } else trip = { from: { ...s }, to, t: 0, lens };
      onChange();
    },
    // goes to a place of the scene ([x, y, z] in stage units), close enough to read, shown `by` pixels from the middle of the picture
    to(at, by = { x: 0, y: 0 }, near = 0.45) {
      const was = { ...s }, p = stage.place(at); s.dist = clamp(Math.min(s.dist, dist * near));
      Object.assign(s, { x: p.x / dist, y: lifted ? p.y / dist : 0, z: p.z / dist });
      slide(by.x, by.y);
      const { x, y, z, dist: d } = s; Object.assign(s, was); this.go({ x, y, z, dist: d });
    },
    // stands close to a place, closer and lower than a drag or a zoom may go: looking at `at` from `far` away (stage units),
    // `pitch` below 0 to look up. unstand(was) goes back to a view taken by now() and puts the bounds back.
    stand(at, yaw, pitch, far) {
      halt(); lifted = true;
      const p = stage.place(at), d = stage.place([far, 0, 0], true).x;
      nearest = Math.min(min, d); lowest = Math.min(minPitch, pitch);
      this.go({ yaw, pitch, dist: d, x: p.x / dist, y: p.y / dist, z: p.z / dist });
    },
    unstand(was, opened) { nearest = min; lowest = minPitch; if (was) this.go(was, opened); },
    // what it looks at moved by this much (stage units): it goes with it
    carry(dx, dy, dz) { const b = stage.place([dx, dy, dz], true); for (const k of trip ? [s, trip.from, trip.to] : [s]) { k.x += b.x / dist; if (lifted) k.y += b.y / dist; k.z += b.z / dist; } },
    // back to how it opened, in the mode it is in
    home() { this.go({ yaw: lifted ? yaw : flat.yaw, pitch: lifted ? this.rest().pitch : flat.pitch, dist, x: 0, y: 0, z: 0 }, true); },
    zoom(by) { const to = trip ? trip.to.dist : s.dist; this.go({ dist: to / by }); },
    // one press of an arrow: turns it in 3D, slides it when flat (or when slid is asked for)
    nudge(dx, dy, slid = !lifted) {
      if (!slid) { this.go({ yaw: (trip ? trip.to.yaw : s.yaw) + dx * 0.26, pitch: (trip ? trip.to.pitch : s.pitch) - dy * 0.17 }); return; }
      const was = { ...s }; if (trip) Object.assign(s, trip.to);
      const step = (cv.clientHeight || 300) * 0.15; slide(-dx * step, -dy * step);
      const to = { x: s.x, y: s.y, z: s.z }; Object.assign(s, was); this.go(to);
    },
    // the opening view of the mode it is in, which the camera is framed for
    rest: () => (lifted ? { yaw, pitch: pan ? level(TILTED) : home.pitch, long: false } : { ...flat, long: !pan }),
    // a pane of another shape opens at another pitch (null: the scene's own); the view moves there unless the person has turned it
    open(next) { home.pitch = next == null ? pitch : level(next); if (!turned && lifted && !pan) s.pitch = home.pitch; },
    // meant: someone chose it, unlike a scene's own slow drift
    set(next, meant = false) { halt(); turned = turned || meant; Object.assign(s, next); s.dist = clamp(s.dist); s.pitch = lifted ? level(s.pitch) : flat.pitch; onChange(); },
    // flat (looking down) or in 3D; the scene decides what 3D lifts (a column for a count, a hill for a heat)
    get tilted() { return lifted; },
    tilt(on = !lifted) {
      const was = { ...s };
      halt(); lifted = !!on;
      if (!lifted) Object.assign(s, flat, { y: 0 });
      else if (pan) s.pitch = level(TILTED);
      else { turned = false; Object.assign(s, { yaw, pitch: home.pitch, x: 0, y: 0, z: 0 }); }   // 3D as it opened
      if (!calm()) { const to = { ...s }; was.yaw = nearYaw(to.yaw, was.yaw); Object.assign(s, was); trip = { from: was, to, t: 0, lens }; }
      onChange(); return lifted;
    },
    // a pan scene's flat picture keeps its own lens; any other is flattened through a long one, so height barely shows
    apply() {
      const long = !pan && !lifted, was = trip ? trip.lens : +long;
      lens = was + (long - was) * this.along;
      stage.orbit(s.yaw, s.pitch, s.dist, { x: s.x * dist, y: s.y * dist, z: s.z * dist }, lens);
    },
    dispose() { for (const [name, fn] of Object.entries(on)) cv.removeEventListener(name, fn); },
  };
}
