// The courtyard as a view: the picture (picture.js) on a 2D canvas, scaled by whole numbers so every pixel stays a crisp
// square, with the shared frame round it (stat line, one-line explanation, legend, next step). It hands back the same
// handle a 3D view does (run.js), so a host treats it like any other view.
//   inputs.model     courtyardModel()'s answer (the host makes it: src/graph/scenes/library.js, from VGRules and VGActions)
//   inputs.selected  the note the host has picked (outlined)
// Static layers are drawn once into offscreen canvases (again only on a resize or new data); a frame is four blits and the
// outlines. A drag slides the layers at their own rates (parallax); when the yard is wider than the pane it scrolls.
import { makeFrame } from "../frame.js";
import { toCanvas } from "./art/kit.js";
import { PALETTE } from "./art/palette.js";
import { picture, CORE_W, RATES } from "./picture.js";

// the pane's width the picture needs, wide (the whole yard) and tall (a phone: a crop that scrolls); its least scale is 1
export const NEED_W_TALL = 180, NUDGE = 14, EDGE = 8, MARKS_MAX = 12, AIR = 0.25;
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const pct = v => Math.round(v * 100) + "%";
const nameOf = id => String(id || "").split("/").pop().replace(/\.md$/, "");

export const courtyard = {
  id: "courtyard", name: "Your vault as a courtyard", flat: true,
  hint: "Each building is a part of your vault and each window a note in it: lit windows were edited this month, litter is a note with a problem",
  home: {}, actions: ["graph"],
  mount(el, o) {
    if (getComputedStyle(el).position === "static") el.style.position = "relative";
    const cv = document.createElement("canvas");
    cv.className = "vgv-courtyard";
    Object.assign(cv.style, { position: "absolute", left: "0", top: "0", imageRendering: "pixelated", touchAction: "none", display: "block" });
    el.appendChild(cv);
    const frame = makeFrame(el, o.theme), g = cv.getContext("2d");
    let model = o.inputs.model, selected = o.inputs.selected || null, yi = 0, dead = false, raf = 0;
    let composeMs = 0, view = null, pic = null, layers = [], cam = 0, camRest = 0, camMin = 0, camMax = 0, hover = null, marks = new Map();
    const stage = { canvas: cv };   // what the frame measures against

    // ---- size: the scale, the native view, the layers ------------------------------------------------------------------
    // The canvas sits in the room the frame leaves (under the stat line and legend, over the buttons), so no words sit on the
    // picture. The scale is the largest whole number at which the yard's buildings, roof to fence, fit that room: across
    // too on a wide pane; on a tall one (a phone) a crop of at least NEED_W_TALL pixels that scrolls sideways. The canvas is
    // as tall as the picture plus a little sky and pavement (AIR), centred in the room: spare room is the pane's own
    // background, not a field of empty sky (anchored under the legend instead, it left a hole above the buttons).
    function layout() {
      if (!model.yards.length) { view = null; pic = null; layers = []; cv.width = cv.height = 1; cv.style.height = "0px"; return; }   // nothing to draw: say() shows the empty state
      cv.style.top = "0px"; cv.style.height = el.clientHeight + "px";   // measured against the whole pane
      const W = Math.max(1, el.clientWidth), room = frame.room(stage), roomH = Math.max(40, room.bottom - room.top);
      const tall = W < (room.bottom - room.top) * 0.9;
      // the first picture tells how tall its buildings stand and how wide they spread
      const probe = pic && pic.yardIndex === yi ? pic : picture(model, yi, {});
      const spanH = probe.span.bottom - probe.span.top, spanW = probe.span.right - probe.span.left + 2 * EDGE, need = tall ? Math.min(NEED_W_TALL, spanW) : spanW;
      const scale = Math.max(1, Math.floor(Math.min(roomH / spanH, W / need)));
      const vw = Math.ceil(W / scale), vh = Math.min(Math.ceil(roomH / scale), Math.ceil(spanH * (1 + AIR)));
      // the core's place on the canvas: its tallest roof to its fence, centred in the room
      const oy = Math.round((vh - spanH) / 2 - probe.span.top);
      camRest = Math.round((probe.span.left + probe.span.right - vw) / 2);
      const wide = vw >= spanW;
      camMin = wide ? camRest - NUDGE : probe.span.left - EDGE; camMax = wide ? camRest + NUDGE : probe.span.right + EDGE - vw;
      // how far each layer must reach past the core so no edge shows at any camera place
      let left = 0, right = 0;
      for (const r of Object.values(RATES)) for (const c of [camMin, camMax]) { const off = camRest + (c - camRest) * r; left = Math.max(left, -off); right = Math.max(right, off + vw - CORE_W); }
      const ext = { left: Math.ceil(left) + 2, right: Math.ceil(right) + 2, top: Math.max(0, oy) + 2, bottom: Math.max(0, vh - oy - 270) + 2 };
      view = { W, H: roomH, top: room.top, scale, vw, vh, oy, ext, tall, wide };
      cv.width = vw; cv.height = vh; cv.style.top = Math.round(room.top + (roomH - vh * scale) / 2) + "px"; cv.style.width = vw * scale + "px"; cv.style.height = vh * scale + "px";
      g.imageSmoothingEnabled = false;
      compose();
      cam = Math.max(camMin, Math.min(camMax, selected ? camFor(selected) : camRest));
    }
    function compose() {
      const t = performance.now();
      pic = picture(model, yi, view.ext); pic.yardIndex = yi;
      layers = pic.layers.map(l => ({ ...l, canvas: toCanvas(l.sprite) }));
      composeMs = performance.now() - t;
      remark();
    }
    // where a layer's core origin is on the canvas, for the camera now
    const offOf = rate => ({ x: -(pic.core.x) - (camRest + (cam - camRest) * rate), y: view.oy - pic.core.y });
    const camFor = id => { const a = pic.anchors.find(a => a.kind === "window" && (a.ids || [a.id]).includes(id)); return a ? Math.round(a.x + a.w / 2 - view.vw / 2) : camRest; };

    // ---- drawing: the layers, then outlines over what is picked, marked or under the pointer --------------------------------
    function paint() {
      raf = 0; if (dead || !view || !pic) return;
      g.clearRect(0, 0, view.vw, view.vh);
      for (const l of layers) { const o = offOf(l.rate); g.drawImage(l.canvas, Math.round(o.x), Math.round(o.y)); }
      const o = offOf(1), at = a => [Math.round(a.x + o.x + pic.core.x), Math.round(a.y + o.y + pic.core.y)];
      // a marked window gets its four corners in the warning colour (lighter than a box, so many don't cage the building)
      const corners = (a, c) => { const [x, y] = at(a), x1 = x + a.w, y1 = y + a.h; g.fillStyle = c; for (const [px, py, dx, dy] of [[x - 2, y - 2, 1, 1], [x1 + 1, y - 2, -1, 1], [x - 2, y1 + 1, 1, -1], [x1 + 1, y1 + 1, -1, -1]]) { g.fillRect(px, py, 1, 1); g.fillRect(px + dx, py, 1, 1); g.fillRect(px, py + dy, 1, 1); } };
      const box = (a, c) => { g.strokeStyle = c; g.lineWidth = 1; g.strokeRect(Math.round(a.x + o.x + pic.core.x) - 1.5, Math.round(a.y + o.y + pic.core.y) - 1.5, a.w + 3, a.h + 3); };
      for (const a of marked) corners(a, o_warn);
      if (selected) for (const a of pic.anchors) if ((a.kind === "window" || a.kind === "door") && (a.ids || [a.id]).includes(selected)) box(a, PALETTE.lampLight);
      if (hover && hover.kind !== "slide") box(hover, PALETTE.chalk);
      // more yard to one side (a pane narrower than the yard): a chevron at that edge, which slides half a screen when pressed
      for (const c of chevrons()) { g.fillStyle = PALETTE.ink; g.fillRect(c.x - 1, c.y - 1, c.w + 2, c.h + 2); g.fillStyle = PALETTE.chalk;
        for (let i = 0; i < 5; i++) { const x = c.dir < 0 ? c.x + 1 + Math.abs(2 - i) : c.x + c.w - 2 - Math.abs(2 - i); g.fillRect(x, c.y + 2 + i * 2, 2, 2); } }
    }
    const o_warn = (o.theme && o.theme.warn) || PALETTE.red;
    // the marked windows drawn: the most wrong first, MARKS_MAX at most (as the 3D views ring at most 12)
    let marked = [];
    const remark = () => { const best = new Map(); for (const a of pic.anchors) if (a.kind === "window") { const n = Math.max(0, ...(a.ids || [a.id]).map(id => marks.get(id) || 0)); if (n) best.set(a, n); }
      marked = [...best].sort((p, q) => q[1] - p[1]).slice(0, MARKS_MAX).map(([a]) => a); };
    const invalidate = () => { if (!raf && !dead) raf = requestAnimationFrame(paint); };

    // ---- what is under a point --------------------------------------------------------------------------------------------
    const ORDER = ["window", "door", "litter", "board", "feature", "arch", "building"];
    // the edge chevrons, in canvas pixels: where there is more yard that way
    const CHEV = { w: 7, h: 15 };
    function chevrons() {
      if (!view || view.wide) return [];
      const y = Math.round(view.vh / 2 - CHEV.h / 2), out = [];
      if (cam > camMin) out.push({ dir: -1, x: 2, y, ...CHEV });
      if (cam < camMax) out.push({ dir: 1, x: view.vw - CHEV.w - 2, y, ...CHEV });
      return out;
    }
    function keyAt(x, y) {
      if (!pic) return null;
      const b = cv.getBoundingClientRect(), o = offOf(1);
      const cx = (x - b.left) / view.scale, cy = (y - b.top) / view.scale;
      // a chevron has a margin round it, so a finger finds it
      const ch = chevrons().find(c => cx >= c.x - 6 && cx < c.x + c.w + 6 && cy >= c.y - 8 && cy < c.y + c.h + 8);
      if (ch) return { kind: "slide", id: String(ch.dir), dir: ch.dir, tip: ch.dir < 0 ? "More of the yard to the left" : "More of the yard to the right" };
      const px = (x - b.left) / view.scale - o.x - pic.core.x, py = (y - b.top) / view.scale - o.y - pic.core.y;
      const hits = pic.anchors.filter(a => px >= a.x - 1 && px < a.x + a.w + 1 && py >= a.y - 1 && py < a.y + a.h + 1);
      hits.sort((p, q) => ORDER.indexOf(p.kind) - ORDER.indexOf(q.kind) || p.w * p.h - q.w * q.h);
      const a = hits[0];
      return a ? { ...a, tip: tipOf(a) } : null;
    }
    const bOf = id => model.buildings.find(b => b.id === id);
    function tipOf(a) {
      if (a.tip) return a.tip;
      if (a.kind === "window") return a.ids && a.ids.length > 1 ? `${plural(a.ids.length, "note")} behind this window` : nameOf(a.id);
      return nameOf(a.id);
    }
    // a press: one note opens its detail (the host's onOpen); several are listed, each with its Open
    function listNotes(title, ids) { frame.list({ title, rows: ids.map(id => ({ text: nameOf(id), title: "Open " + nameOf(id), run: () => { frame.list(null); o.onOpen(id); } })) }); }
    function press(k) {
      if (!k) return;
      if (k.kind === "slide") { cam = Math.max(camMin, Math.min(camMax, cam + k.dir * Math.round(view.vw / 2))); hover = null; invalidate(); return; }
      if (k.kind === "arch") return goYard(Number(k.id));
      if (k.kind === "building") { const b = bOf(k.id); if (b.door) o.onOpen(b.door.id); else listNotes(`${b.name}: ${plural(b.windows.length, "note")}`, b.windows.map(w => w.id)); return; }
      if (k.kind === "door" && !k.id) { const b = bOf(k.building); return listNotes(`${b.name} has no map: its notes`, b.windows.map(w => w.id)); }
      if (k.ids && k.ids.length > 1) return listNotes(k.kind === "board" ? `The Inbox: ${plural(k.ids.length, "note")} to file` : k.kind === "litter" ? `${bOf(k.building).name}: ${plural(k.ids.length, "note")} with a problem` : `${plural(k.ids.length, "note")} behind this window`, k.ids);
      o.onOpen((k.ids && k.ids[0]) || k.id);
    }
    function goYard(n) { if (!model.yards[n] || n === yi) return; yi = n; frame.list(null); layout(); hover = null; say(); invalidate(); }

    // ---- the pointer: hover, press, drag (parallax, and a scroll when the yard is wider than the pane) ---------------------
    let down = null;
    cv.addEventListener("pointerdown", e => { down = { x: e.clientX, cam, moved: false, id: e.pointerId }; try { cv.setPointerCapture(e.pointerId); } catch (err) { /* a synthetic event */ } });
    cv.addEventListener("pointermove", e => {
      if (down) {
        const dx = (e.clientX - down.x) / view.scale;
        if (Math.abs(dx) > 2) down.moved = true;
        if (down.moved) { cam = Math.max(camMin, Math.min(camMax, Math.round(down.cam - dx))); frame.tip(null); hover = null; invalidate(); }
        return;
      }
      const k = keyAt(e.clientX, e.clientY), b = cv.getBoundingClientRect();
      cv.style.cursor = k ? "pointer" : "";
      const same = (k && k.kind + k.id) === (hover && hover.kind + hover.id);
      hover = k; frame.tip(k ? k.tip : null, e.clientX - b.left, e.clientY - b.top);
      if (!same) invalidate();
    });
    const up = e => { const d = down; down = null; if (!d) return; if (!d.moved) press(keyAt(e.clientX, e.clientY)); else if (view.wide) { cam = camRest; invalidate(); } };
    cv.addEventListener("pointerup", up);
    cv.addEventListener("pointercancel", () => { down = null; });
    cv.addEventListener("pointerleave", () => { if (!down) { hover = null; frame.tip(null); invalidate(); } });
    cv.addEventListener("wheel", e => { if (view.wide || !(Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey)) return; e.preventDefault(); cam = Math.max(camMin, Math.min(camMax, cam + Math.round((e.deltaX || e.deltaY) / view.scale))); invalidate(); }, { passive: false });

    // ---- the frame: stat line, what it shows, the legend, the next step ------------------------------------------------------
    // the next step: the building with the lowest care, and the first of its notes with a problem
    function next() {
      const worst = model.buildings.filter(b => b.windows.length).slice().sort((a, b) => a.care - b.care || b.windows.length - a.windows.length)[0];
      if (!worst) return null;
      const litter = model.litter.filter(l => l.building === worst.id);
      return { b: worst, litter, note: litter[0] ? litter[0].note : null };
    }
    function say() {
      if (!model.yards.length) {
        frame.stat(model.stat); frame.explain({ line: courtyard.hint + ".", legend: [] });
        frame.controls({ at: "centre", lines: ["No notes in any building yet.", "A building appears for each part of the vault once it holds notes."], buttons: [{ label: "Open the graph", title: "Open the graph", run: () => o.onAction && o.onAction("graph") }] });
        return;
      }
      const yard = model.yards[yi], n = next();
      frame.stat(model.stat);
      frame.explain({
        line: courtyard.hint + ".",
        legend: [
          { color: PALETTE.lamp, text: "lit: edited in 30 days", shape: "square" },
          { color: PALETTE.slateDark, text: "dark: older", shape: "square" },
          { color: PALETTE.ink, text: "number: notes behind a window", shape: "square" },
          { color: PALETTE.chalk, text: "litter: a note with a problem" },
          { color: PALETTE.sand, text: "path: links between buildings" },
        ],
        plain: "A building for each part of your vault, a window for each note.",
        about: "Care is the share of a building's notes that are linked both ways, filed in its folder, tagged, edited lately and listed on its map. Litter is each problem the graph's checks find on a note: press it to open the note.",
        insights: model.buildings.slice().sort((a, b) => a.care - b.care).map(b => ({
          text: `${b.name}: care ${pct(b.care)}, ${plural(b.windows.length, "note")}, ${plural(model.litter.filter(l => l.building === b.id).length, "problem")}`,
          label: b.door ? "Open its map" : "List notes", title: b.door ? `Open the map of ${b.name}` : `List the notes of ${b.name}`,
          run: () => { if (b.yard !== yi) goYard(b.yard); press({ kind: "building", id: b.id }); },
        })),
      });
      const buttons = [];
      if (n && n.note) buttons.push({ label: "Open the first", title: `Open ${nameOf(n.note)}, the first note in ${n.b.name} with a problem`, run: () => { if (n.b.yard !== yi) goYard(n.b.yard); o.onOpen(n.note); } });
      if (model.yards.length > 1) buttons.push({ label: yi < model.yards.length - 1 ? "Next yard" : "First yard", title: `Go through the arch to yard ${(yi + 1) % model.yards.length + 1} of ${model.yards.length}`, run: () => goYard((yi + 1) % model.yards.length) });
      const lines = [n ? (n.litter.length ? `Least cared for: ${n.b.name}, care ${pct(n.b.care)}, ${plural(n.litter.length, "note")} with a problem` : `Least cared for: ${n.b.name}, care ${pct(n.b.care)}`) : "No notes in any building yet"];
      const more = [];
      if (model.yards.length > 1) more.push(`yard ${yi + 1} of ${model.yards.length}`);
      if (el.clientWidth < el.clientHeight * 0.9) more.push("drag sideways for the rest");
      more.push("press a window or litter to open its note");
      lines.push(more.join(" · ").replace(/^./, c => c.toUpperCase()));
      frame.controls({ lines, buttons });
    }

    say(); layout(); invalidate();
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(() => { if (!dead) { layout(); invalidate(); } }) : null;
    if (ro) ro.observe(el);
    const shown = () => pic.placed.map(p => { const b = cv.getBoundingClientRect(), o = offOf(1), s = view.scale; return { id: p.id, name: p.name, x: b.left + (p.x + o.x + pic.core.x) * s, y: b.top + (p.y + o.y + pic.core.y) * s, w: p.w * s, h: p.h * s }; });
    const handle = {
      view: courtyard.id,
      resize() { layout(); invalidate(); },
      fits: () => true,
      keyAt, noteAt(x, y) { const k = keyAt(x, y); return k && (k.kind === "window" || k.kind === "door" || k.kind === "feature" || k.kind === "litter") && !(k.ids && k.ids.length > 1) ? k.id : null; },
      pageAt(at) { const b = cv.getBoundingClientRect(), o = offOf(1); return at ? { x: b.left + (at.x + o.x + pic.core.x) * view.scale, y: b.top + (at.y + o.y + pic.core.y) * view.scale } : null; },
      mark(notes, text) { marks = notes instanceof Map ? notes : new Map(Object.entries(notes || {})); if (pic) remark(); frame.mark(marks.size ? text || "needs attention" : null); invalidate(); },
      update(inputs = {}) {
        if (inputs.model && inputs.model !== model) { model = inputs.model; yi = Math.min(yi, model.yards.length - 1); layout(); say(); }
        if ("selected" in inputs) { selected = inputs.selected || null; const b = selected && model.buildings.find(x => x.windows.some(w => w.id === selected)); if (b && b.yard !== yi) goYard(b.yard); else if (selected && !view.wide) cam = Math.max(camMin, Math.min(camMax, camFor(selected))); }
        invalidate();
      },
      stat: () => model.stat,
      // the next step is in the frame's buttons (one place for it), so a host's own strip has nothing to repeat
      today: () => null,
      // flat: seen face on, nothing to turn (the same answer shape as a 3D view's)
      turn: () => ({ yaw: 0, pitch: Math.PI / 2, dist: 0 }), tilt: () => false, extent: () => null, cost: () => null,
      snapshot() { paint(); return cv.toDataURL("image/png"); },
      api: {
        // for the tests: what is drawn where (page pixels), the yard shown, a press by kind, the time a frame takes
        model: () => model, yard: () => yi, yards: () => model.yards.length, goYard, scale: () => view.scale, view: () => ({ ...view, cam, camMin, camMax, camRest }),
        buildings: () => (pic ? shown() : []), canvas: () => { const b = cv.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; },
        anchors: () => (pic ? pic.anchors : []).map(a => { const p = handle.pageAt({ x: a.x, y: a.y }); return { kind: a.kind, id: a.id, ids: a.ids || null, x: p.x, y: p.y, w: a.w * view.scale, h: a.h * view.scale }; }),
        drag(dx) { cam = Math.max(camMin, Math.min(camMax, Math.round(cam - dx / view.scale))); paint(); return cam; },
        rest() { cam = camRest; paint(); },
        // centre a building (as a drag would), for a check of a yard wider than the pane
        look(id) { const p = pic.placed.find(x => x.id === id); if (p) { cam = Math.max(camMin, Math.min(camMax, Math.round(p.x + p.w / 2 - view.vw / 2))); paint(); } return cam; },
        layerAt: id => { const l = layers.find(x => x.id === id); return l ? offOf(l.rate) : null; },
        // (a pixel read after each frame makes the browser finish drawing it, so the time is the whole frame, not its queueing)
        time(n = 30) { paint(); g.getImageData(0, 0, 1, 1); const t = performance.now(); for (let i = 0; i < n; i++) { paint(); g.getImageData(0, 0, 1, 1); } return { frame: (performance.now() - t) / n, compose: composeMs }; },
        listing: () => frame.listing(),
        chevrons: () => { const b = cv.getBoundingClientRect(), s = view.scale; return chevrons().map(c => ({ dir: c.dir, x: b.left + c.x * s, y: b.top + c.y * s, w: c.w * s, h: c.h * s })); },
      },
      dispose() { dead = true; cancelAnimationFrame(raf); if (ro) ro.disconnect(); frame.dispose(); cv.remove(); },
    };
    return handle;
  },
};
