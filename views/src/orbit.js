// Turning and zooming, one copy for every scene: drag turns, the wheel or a two-finger pinch zooms, and a press that
// didn't move is a click. The scene says where it opens (yaw, pitch, dist) and how far the zoom goes (min, max).
// The wheel zooms by how far it was turned (a trackpad sends many small steps); on a flat picture it zooms to the pointer.
// minPitch (default 0.3 rad, about 17 degrees) keeps the camera above the scene: dragged edge-on, a layered scene collapses to a line.
// A scene that is a model to turn in the hand (the Cas9 model) sets it to -1.4.
// Every scene is flat or in 3D, and tilt() goes between them. Flat looks straight down with the compass upright: a drag
// slides it and a two-finger pinch still zooms. In 3D a drag turns it. A scene opens in 3D; a flat scene (a map laid on the
// ground) sets pan, opens flat at its own pitch (maxPitch 1.5) and is lifted to TILTED.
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
export function makeOrbit(stage, { yaw = 0.6, pitch = 0.3, dist = 48, min = 15, max = 110, minPitch = 0.3, maxPitch = 1.4, pan = false, onChange, onClick, onHover, onGrab }) {
  const cv = stage.canvas, s = { yaw, pitch, dist, x: 0, z: 0 }, down = new Map();
  const DOWN = 1.55, TILTED = 0.75;   // DOWN: as near straight down as keeps the compass steady
  const flat = pan ? { pitch, yaw } : { pitch: DOWN, yaw: 0 };
  const home = { pitch };
  let turned = false;   // the person has turned or zoomed it: the opening view is no longer moved under them
  let lifted = !pan;   // in 3D: said, not read off the pitch, so a drag can't turn it into a sliding one half way
  let moved = false, start = null, gap = 0, held = null;
  const letGo = how => { if (held) { const was = held; held = null; was[how](); } };
  cv.style.touchAction = "none";
  const clamp = d => Math.max(min, Math.min(max, d)), level = p => Math.max(minPitch, Math.min(maxPitch, p)), reach = v => Math.max(-0.7, Math.min(0.7, v));
  // how far one pixel is across the ground, as a share of the distance
  const pixel = () => (2 * Math.tan(25 * Math.PI / 180)) / (cv.clientHeight || 300);
  // a drag of the finger slides the scene with it: the point looked at moves the other way across the ground
  const slide = (dx, dy) => {
    const k = pixel();
    s.x = reach(s.x - (Math.cos(s.yaw) * dx + Math.sin(s.yaw) * dy) * k);
    s.z = reach(s.z + (Math.sin(s.yaw) * dx - Math.cos(s.yaw) * dy) * k);
  };
  const spread = () => { const [a, b] = [...down.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const on = {
    pointerdown(e) {
      down.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* a pointer that is already gone */ }
      if (down.size === 1) { moved = false; start = { x: e.clientX, y: e.clientY }; held = !e.button && onGrab ? onGrab(e.clientX, e.clientY) : null; }
      else { moved = true; gap = spread(); letGo("cancel"); }
    },
    pointermove(e) {
      const p = down.get(e.pointerId);
      if (!p) { if (e.pointerType === "mouse" && onHover) onHover(e.clientX, e.clientY); return; }
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (down.size === 2) { const g = spread(); if (gap > 0 && g > 0) { s.dist = clamp((s.dist * gap) / g); turned = true; onChange(); } gap = g; return; }
      // a finger shakes more than a mouse, so it may wander further before the press counts as a drag
      if (!moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) > (e.pointerType === "touch" ? 10 : 3)) moved = true;
      if (!moved) return;
      if (held) { held.move(e.clientX, e.clientY); return; }
      turned = true;
      if (!lifted) slide(dx, dy);
      else { s.yaw -= dx * 0.008; s.pitch = level(s.pitch + dy * 0.008); }
      onChange();
    },
    pointerup(e) {
      if (!down.delete(e.pointerId)) return;
      letGo(moved ? "drop" : "cancel");
      if (!moved && !down.size && !e.button && onClick) onClick(e.clientX, e.clientY);   // not a right or middle click
    },
    pointercancel(e) { down.delete(e.pointerId); letGo("cancel"); },
    wheel(e) {
      e.preventDefault(); turned = true;
      const was = s.dist;
      s.dist = clamp(was * zoomBy(e));
      if (!lifted && s.dist !== was) hold(e, was);
      onChange();
    },
  };
  // a flat picture keeps the place under the pointer where it is: slid by what the new distance would have moved it
  const hold = (e, was) => {
    const box = cv.getBoundingClientRect(), aim = stage.aim(), dx = e.clientX - box.left - aim.x, dy = e.clientY - box.top - aim.y;
    const r = was / s.dist, by = (r - 1) * pixel(), x = s.x * r + (Math.cos(s.yaw) * dx + Math.sin(s.yaw) * dy) * by, z = s.z * r + (-Math.sin(s.yaw) * dx + Math.cos(s.yaw) * dy) * by;
    s.x = reach(x); s.z = reach(z);
  };
  for (const [name, fn] of Object.entries(on)) cv.addEventListener(name, fn, { passive: name !== "wheel" });
  return {
    get yaw() { return s.yaw; }, get pitch() { return s.pitch; }, get dist() { return s.dist; },
    get x() { return s.x; }, get z() { return s.z; },
    // the opening view of the mode it is in, which the camera is framed for
    rest: () => (lifted ? { yaw, pitch: pan ? level(TILTED) : home.pitch, long: false } : { ...flat, long: !pan }),
    // a pane of another shape opens at another pitch (null: the scene's own); the view moves there unless the person has turned it
    open(next) { home.pitch = next == null ? pitch : level(next); if (!turned && lifted && !pan) s.pitch = home.pitch; },
    set(next) { Object.assign(s, next); s.dist = clamp(s.dist); s.pitch = lifted ? level(s.pitch) : flat.pitch; s.x = reach(s.x); s.z = reach(s.z); onChange(); },
    // flat (looking down) or in 3D; the scene decides what 3D lifts (a column for a count, a hill for a heat)
    get tilted() { return lifted; },
    tilt(on = !lifted) {
      lifted = !!on;
      if (!lifted) Object.assign(s, flat);
      else if (pan) s.pitch = level(TILTED);
      else { turned = false; Object.assign(s, { yaw, pitch: home.pitch, x: 0, z: 0 }); }   // 3D as it opened
      onChange(); return lifted;
    },
    // a pan scene's flat picture keeps its own lens; any other is flattened through a long one, so height barely shows
    apply() { stage.orbit(s.yaw, s.pitch, s.dist, s, !pan && !lifted); },
    dispose() { for (const [name, fn] of Object.entries(on)) cv.removeEventListener(name, fn); },
  };
}
