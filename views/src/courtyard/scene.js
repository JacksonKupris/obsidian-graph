// The courtyard as a view: the picture (picture.js) on a 2D canvas, scaled by whole numbers so every pixel stays a crisp
// square, with the shared frame round it (stat line, one-line explanation, legend, next step, forecast). It hands back the
// same handle a 3D view does (run.js), so a host treats it like any other view.
//   inputs.model     courtyardModel()'s answer (the host makes it: src/graph/scenes/library.js, from VGRules and VGActions)
//   inputs.selected  the note the host has picked (outlined)
//   inputs.place     optional: a name for this vault, so two vaults on one device keep separate "last visit" summaries
// The still layers are drawn once into offscreen canvases (again on a resize, new data, a new season, or when the clock
// moves the sky on). The life layer (living.js: residents, animals) and the weather are drawn each frame over them; the
// time of day tints everything under the sky and lights the windows and lamps at night (clock.js).
// It moves only with the host's motion on and the person's system not asking for less (motion.js): then at 30 frames a
// second, 10 after a minute with no input, none while hidden. Without motion it is the still scene at the time of day.
import { makeFrame } from "../frame.js";
import { wantsMotion, REDUCE } from "../motion.js";
import { toCanvas, sprite, residentSprite } from "./art/kit.js";
import { PALETTE } from "./art/palette.js";
import { picture, skyLayer, CORE_W, RATES, CLOUDS } from "./picture.js";
import { skyAt, seasonAt, shadowOf, inShadow } from "./clock.js";
import { makeLife } from "./living.js";
import { VISIT_KEY, readVisit, saveVisit, changes } from "./visit.js";

// the pane's width the picture needs on a phone (a crop that scrolls); its least scale is 1
export const NEED_W_TALL = 180, NUDGE = 14, EDGE = 8, MARKS_MAX = 12;
export const FPS = 30, FPS_IDLE = 10, IDLE_MS = 60000, SKY_EVERY = 60000, REPLAY_S = 5.5;
// weather drawn over the whole screen: drops (or flakes) for a 480 x 270 view, and how dark it makes the yard
export const FALL = { clear: 0, clouds: 0, rain: 170, storm: 260 }, GLOOM = { clear: 0, clouds: 0.06, rain: 0.17, storm: 0.27 };
// the frame's words sit over the sky and its buttons over the pavement: a soft band of the pane's own colour behind each
export const SCRIM = 0.72;
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const pct = v => Math.round(v * 100) + "%";
const nameOf = id => String(id || "").split("/").pop().replace(/\.md$/, "");
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const isLit = w => w.state === "week" || w.state === "month";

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
    const frame = makeFrame(el, o.theme, { picture: true }), g = cv.getContext("2d");
    // the scene under the sky, drawn each frame at native size, then tinted by the time of day and lit
    const under = document.createElement("canvas"), u = under.getContext("2d");
    let model = o.inputs.model, selected = o.inputs.selected || null, yi = 0, dead = false, raf = 0;
    let composeMs = 0, view = null, pic = null, layers = [], cam = 0, camRest = 0, camMin = 0, camMax = 0, hover = null, marks = new Map();
    const stage = { canvas: cv };   // what the frame measures against

    // ---- time: the clock (the real one, or a fixed one a test or a picture asks for) -------------------------------------
    let fixedNow = null, fixedWeather = null, still = false;
    const now = () => (fixedNow != null ? new Date(fixedNow) : new Date());
    let sky = skyAt(now()), season = seasonAt(now());
    const weather = () => fixedWeather || (model.weather && model.weather.state) || "clear";
    let moving = wantsMotion(o);
    const mq = globalThis.matchMedia ? globalThis.matchMedia(REDUCE) : null;
    const onMotionPref = () => { moving = wantsMotion(o); if (!moving) { replay = null; say(); } loop(); invalidate(); };
    if (mq && mq.addEventListener) mq.addEventListener("change", onMotionPref);

    // ---- size: the scale, the native view, the layers ------------------------------------------------------------------
    // The canvas fills the pane: sky behind the frame's words, pavement behind its buttons. The yard's buildings, roof to
    // fence, sit in the room between them (frame.room), at the largest whole-number scale at which they fit its height.
    // Where the yard is then wider than the pane it scrolls sideways, with edge chevrons (a phone always does). A phone's
    // scale also keeps at least NEED_W_TALL pixels of yard across.
    function layout() {
      if (!model.yards.length) { view = null; pic = null; layers = []; cv.width = cv.height = 1; cv.style.height = "0px"; return; }   // nothing to draw: say() shows the empty state
      cv.style.top = "0px"; cv.style.height = el.clientHeight + "px";   // measured against the whole pane
      const W = Math.max(1, el.clientWidth), H = Math.max(1, el.clientHeight), room = frame.room(stage), roomH = Math.max(40, room.bottom - room.top);
      const tall = W < roomH * 0.9;
      const probe = pic && pic.yardIndex === yi ? pic : picture(model, yi, {});
      const spanH = probe.span.bottom - probe.span.top, spanW = probe.span.right - probe.span.left + 2 * EDGE;
      const scale = Math.max(1, Math.floor(tall ? Math.min(roomH / spanH, W / Math.min(NEED_W_TALL, spanW)) : roomH / spanH));
      const vw = Math.ceil(W / scale), vh = Math.ceil(H / scale);
      // the core's place on the canvas: its span centred in the room
      const oy = Math.round((room.top + roomH / 2) / scale - (probe.span.top + probe.span.bottom) / 2);
      camRest = Math.round((probe.span.left + probe.span.right - vw) / 2);
      const wide = vw >= spanW;
      camMin = wide ? camRest - NUDGE : probe.span.left - EDGE; camMax = wide ? camRest + NUDGE : probe.span.right + EDGE - vw;
      // how far each layer must reach past the core so no edge shows at any camera place
      let left = 0, right = 0;
      for (const r of Object.values(RATES)) for (const c of [camMin, camMax]) { const off = camRest + (c - camRest) * r; left = Math.max(left, -off); right = Math.max(right, off + vw - CORE_W); }
      const ext = { left: Math.ceil(left) + 2, right: Math.ceil(right) + 2, top: Math.max(0, oy) + 2, bottom: Math.max(0, vh - oy - 270) + 2 };
      view = { W, H, roomTop: room.top, roomH, scale, vw, vh, oy, ext, tall, wide };
      cv.width = under.width = vw; cv.height = under.height = vh; cv.style.top = "0px"; cv.style.width = vw * scale + "px"; cv.style.height = vh * scale + "px";
      g.imageSmoothingEnabled = false; u.imageSmoothingEnabled = false;
      compose();
      cam = Math.max(camMin, Math.min(camMax, selected ? camFor(selected) : camRest));
      makeFall();
    }
    let lights = null, bloom = null, shade = null, shadeKey = "", skyKey = "", life = null;
    function compose() {
      const t = performance.now();
      sky = skyAt(now()); season = seasonAt(now());
      pic = picture(model, yi, view.ext, { season, weather: weather(), sky }); pic.yardIndex = yi; pic.seasonKey = season.season + season.holiday + weather();
      layers = pic.layers.map(l => ({ ...l, canvas: toCanvas(l.sprite) }));
      skyKey = sky.key + weather(); shadeKey = "";
      night();
      life = makeLife({ pic, model, seed: yi + 1, hour: sky.hour, shade: (x, y) => inShadow(x, y, pic.placed, shadowOf(sky.sun)) });
      composeMs = performance.now() - t;
      remark();
    }
    // the clock moved the sky on (or the month the season): draw the sky again, or the whole picture for a new season
    function retime() {
      const s = skyAt(now()), sn = seasonAt(now());
      if (pic && sn.season + sn.holiday + weather() !== pic.seasonKey) { sky = s; return layout(); }
      if (s.key + weather() === skyKey) { sky = s; return; }
      sky = s; skyKey = s.key + weather();
      const l = layers.find(x => x.id === "sky"); if (l) { l.sprite = skyLayer(l.sprite.w, l.sprite.h, pic.core.y, sky, weather(), pic.core.x); l.canvas = toCanvas(l.sprite); }
      if (life) life.setHour(sky.hour);
    }
    // the night's lights, in the yard layer's pixels: lit windows (copied from the yard, so they stay bright under the
    // dark), door lamps, lamp heads and December's bulbs; and their soft bloom and the lamp pools on the floor
    function night() {
      const Y = layers.find(l => l.id === "yard"); if (!Y) return;
      const w = Y.canvas.width, h = Y.canvas.height, cx = pic.core.x, cy = pic.core.y;
      lights = document.createElement("canvas"); lights.width = w; lights.height = h; bloom = document.createElement("canvas"); bloom.width = w; bloom.height = h;
      const L = lights.getContext("2d"), B = bloom.getContext("2d");
      const state = new Map(); for (const b of model.buildings) for (const x of b.windows) state.set(x.id, x);
      const lit = new Set(model.buildings.filter(b => b.door && b.door.lit).map(b => b.id));
      const glowAt = (x, y, r, a, col = [255, 200, 110]) => { const gr = B.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, rgba(col, a)); gr.addColorStop(1, rgba(col, 0)); B.fillStyle = gr; B.fillRect(x - r, y - r, 2 * r, 2 * r); };
      for (const a of pic.anchors) {
        const on = a.kind === "window" ? (a.ids || [a.id]).some(id => state.get(id) && isLit(state.get(id))) : a.kind === "door" ? lit.has(a.building) : false;
        if (!on) continue;
        L.drawImage(Y.canvas, cx + a.x, cy + a.y, a.w, a.h, cx + a.x, cy + a.y, a.w, a.h);
        glowAt(cx + a.x + a.w / 2, cy + a.y + a.h / 2, Math.max(a.w, a.h) * 0.95, a.kind === "door" ? 0.3 : 0.22);
      }
      for (const lp of pic.lamps) {
        L.fillStyle = PALETTE.lampLight; L.fillRect(cx + lp.x - 2, cy + lp.y - 1, 5, 3);
        glowAt(cx + lp.x, cy + lp.y, 12, 0.5);
        // the pool of light on the floor at its foot: an ellipse, flattened by the yard's tilt
        B.save(); B.translate(cx + lp.x, cy + lp.foot); B.scale(1, 0.38); const gr = B.createRadialGradient(0, 0, 0, 0, 0, 26); gr.addColorStop(0, "rgba(255,214,130,0.42)"); gr.addColorStop(1, "rgba(255,214,130,0)"); B.fillStyle = gr; B.fillRect(-26, -26, 52, 52); B.restore();
      }
      for (const b of pic.bulbs) { L.fillStyle = PALETTE[b.c] || PALETTE.lamp; L.fillRect(cx + b.x, cy + b.y, 1, 1); glowAt(cx + b.x + 0.5, cy + b.y + 0.5, 3, 0.5, [255, 230, 160]); }
    }
    // the sun's shadows on the floor, in the yard layer's pixels: a band under each building, long and leaning when the sun
    // is low, cut away where it would fall on another building; fainter under cloud; none at night
    function shadows() {
      const sh = shadowOf(sky.sun), key = sh ? `${sh.len}|${sh.dx}|${weather()}` : "none";
      if (key === shadeKey) return shade; shadeKey = key;
      if (!sh) return (shade = null);
      const Y = layers.find(l => l.id === "yard"); if (!Y) return (shade = null);
      shade = document.createElement("canvas"); shade.width = Y.canvas.width; shade.height = Y.canvas.height;
      const S = shade.getContext("2d"), cx = pic.core.x, cy = pic.core.y, soft = 1 - (CLOUDS[weather()] || CLOUDS.clear).grey * 0.75;
      for (const p of pic.placed) for (let d = 1; d <= sh.len; d++) {
        S.fillStyle = `rgba(30,18,52,${(0.5 * (1 - (d / sh.len) * 0.5) * soft).toFixed(3)})`;
        S.fillRect(cx + p.x + Math.round(sh.dx * d / sh.len), cy + p.foot + d, p.w, 1);
      }
      S.globalCompositeOperation = "destination-out";
      for (const p of pic.placed) S.fillRect(cx + p.x, cy + p.y, p.w, p.foot - p.y + 1);
      return shade;
    }
    // where a layer's core origin is on the canvas, for the camera now
    const offOf = rate => ({ x: -(pic.core.x) - (camRest + (cam - camRest) * rate), y: view.oy - pic.core.y });
    const camFor = id => { const a = pic.anchors.find(a => a.kind === "window" && (a.ids || [a.id]).includes(id)); return a ? Math.round(a.x + a.w / 2 - view.vw / 2) : camRest; };

    // ---- the weather over the whole screen ---------------------------------------------------------------------------------
    // rain (snow in winter), autumn leaves, spring petals; drawn in screen pixels, so they don't slide with the layers
    let fall = [], flash = 0, nextFlash = 8;
    function makeFall() {
      const area = (view.vw * view.vh) / (480 * 270), wx = weather(), snow = season.season === "winter";
      const n = Math.round((FALL[wx] || 0) * area * (snow ? 0.6 : 1)), extra = season.season === "autumn" ? 10 : season.season === "spring" ? 7 : 0;
      fall = [];
      let s = 17; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < n; i++) fall.push({ kind: snow ? "snow" : "rain", x: rnd() * view.vw, y: rnd() * view.vh, v: snow ? 10 + rnd() * 10 : (wx === "storm" ? 150 : 110) + rnd() * 50, ph: rnd() * 6 });
      for (let i = 0; i < Math.round(extra * Math.max(0.5, area)); i++) fall.push({ kind: season.season === "autumn" ? "leaf" : "petal", x: rnd() * view.vw, y: rnd() * view.vh, v: 7 + rnd() * 6, ph: rnd() * 6 });
    }
    function stepFall(dt) {
      const wind = weather() === "storm" ? -0.45 : -0.2;
      for (const p of fall) {
        if (p.kind === "rain") { p.y += p.v * dt; p.x += p.v * wind * dt; }
        else { p.y += p.v * dt; p.ph += dt * 1.6; p.x += Math.sin(p.ph) * (p.kind === "snow" ? 6 : 11) * dt - 2 * dt; }
        if (p.y > view.vh + 2) { p.y = -3; p.x = Math.random() * (view.vw + 20); }
        if (p.x < -4) p.x += view.vw + 8; else if (p.x > view.vw + 4) p.x -= view.vw + 8;
      }
      if (weather() === "storm") { nextFlash -= dt; flash = Math.max(0, flash - dt * 3); if (nextFlash <= 0) { flash = 1; nextFlash = 12 + Math.random() * 10; } } else flash = 0;
    }
    function drawFall() {
      const dark = sky.glow > 0.5;
      for (const p of fall) {
        if (p.kind === "rain") { g.fillStyle = dark ? "rgba(160,172,214,0.6)" : "rgba(226,232,246,0.72)"; g.fillRect(p.x | 0, p.y | 0, 1, 4); }
        else if (p.kind === "snow") { g.fillStyle = PALETTE.chalk; g.fillRect(p.x | 0, p.y | 0, p.v > 15 ? 2 : 1, p.v > 15 ? 2 : 1); }
        else if (p.kind === "leaf") { g.fillStyle = Math.sin(p.ph) > 0 ? PALETTE.amber : PALETTE.brickLight; g.fillRect(p.x | 0, p.y | 0, Math.sin(p.ph * 2) > 0 ? 2 : 1, 1); }
        else { g.fillStyle = PALETTE.rose; g.fillRect(p.x | 0, p.y | 0, 1, 1); }
      }
      if (flash > 0) { g.fillStyle = `rgba(235,235,255,${(flash * 0.16).toFixed(3)})`; g.fillRect(0, 0, view.vw, view.vh); }
    }

    // ---- the replay: what changed since this device last looked (visit.js, local storage only) -----------------------------
    const store = (() => { try { return globalThis.localStorage || null; } catch (e) { return null; } })();
    const visitKey = VISIT_KEY + (o.inputs.place ? ":" + o.inputs.place : "");
    const since = changes(readVisit(store, visitKey), model);
    saveVisit(store, visitKey, model);
    let replay = since.length && moving ? { t: 0, changes: since } : null;
    function drawReplay(ox, oy) {
      if (!replay) return;
      const t = replay.t, ids = new Map();
      for (const c of replay.changes) { for (const id of c.built) ids.set(id, "built"); for (const id of c.lit) ids.set(id, "lit"); }
      for (const a of pic.anchors) {
        if (a.kind !== "window") continue;
        const how = (a.ids || [a.id]).map(id => ids.get(id)).find(Boolean); if (!how) continue;
        const x = Math.round(ox + a.x), y = Math.round(oy + a.y);
        if (how === "built") {
          // scaffolding rises up the window's bay over the first two seconds, and comes down after the light comes on
          const up = Math.min(1, t / 2) * (t > 4.2 ? Math.max(0, 1 - (t - 4.2) / 0.8) : 1), top = Math.round(y + a.h + 3 - (a.h + 6) * up);
          u.fillStyle = PALETTE.wood; u.fillRect(x - 2, top, 1, y + a.h + 3 - top); u.fillRect(x + a.w + 1, top, 1, y + a.h + 3 - top);
          u.fillStyle = PALETTE.sand; for (let py = y + a.h + 2; py >= top; py -= 5) u.fillRect(x - 3, py, a.w + 6, 1);
        }
        const on = Math.max(0, Math.min(1, (t - (how === "built" ? 2 : 0.6)) / 1.2));
        if (on > 0) { u.fillStyle = `rgba(255,241,176,${(0.75 * on * (t > 4.6 ? Math.max(0, 1 - (t - 4.6) / 0.9) : 1)).toFixed(3)})`; u.fillRect(x + 1, y + 1, a.w - 2, a.h - 2); }
      }
      // swept litter: a few sparkles at the foot of the building, twinkling once each
      for (const c of replay.changes) {
        const p = pic.placed.find(q => q.id === c.building); if (!p || !c.swept) continue;
        for (let k = 0; k < Math.min(6, 2 + c.swept); k++) {
          const at = (t - 1 - k * 0.35); if (at < 0 || at > 1.2) continue;
          const sx = Math.round(ox + p.x + ((k * 37) % Math.max(8, p.w - 8)) + 4), sy = Math.round(oy + p.foot + 6 + (k % 3) * 5), r = at < 0.6 ? 1 : 2;
          u.fillStyle = PALETTE.lampLight; u.fillRect(sx, sy - r, 1, 2 * r + 1); u.fillRect(sx - r, sy, 2 * r + 1, 1);
        }
      }
    }
    function skipReplay() { if (!replay) return; replay = null; say(); invalidate(); }

    // ---- drawing: sky, then the scene under it (tinted and lit), the weather, then outlines over what is picked ------------
    function paint() {
      raf = 0; if (dead || !view || !pic) return;
      const sk = layers.find(l => l.id === "sky"), oS = offOf(sk.rate);
      g.clearRect(0, 0, view.vw, view.vh);
      g.drawImage(sk.canvas, Math.round(oS.x), Math.round(oS.y));
      u.globalCompositeOperation = "source-over"; u.globalAlpha = 1; u.clearRect(0, 0, view.vw, view.vh);
      const oy = offOf(1), yx = Math.round(oy.x), yy = Math.round(oy.y), cx = yx + pic.core.x, cy = yy + pic.core.y;
      for (const l of layers) {
        if (l.id === "sky" || l.id === "front") continue;
        const p = offOf(l.rate); u.drawImage(l.canvas, Math.round(p.x), Math.round(p.y));
        if (l.id === "yard") { const sh = shadows(); if (sh) u.drawImage(sh, yx, yy); drawLife(cx, cy); drawReplay(cx, cy); }
      }
      const fr = layers.find(l => l.id === "front"), oF = offOf(fr.rate);
      u.drawImage(fr.canvas, Math.round(oF.x), Math.round(oF.y));
      drawWalker(Math.round(oF.x) + pic.core.x, Math.round(oF.y) + pic.core.y);
      // the time of day and the weather over everything under the sky
      u.globalCompositeOperation = "source-atop";
      if (sky.tint[3] > 0) { u.fillStyle = rgba(sky.tint, sky.tint[3]); u.fillRect(0, 0, view.vw, view.vh); }
      const gloom = GLOOM[weather()] || 0; if (gloom) { u.fillStyle = `rgba(52,52,74,${gloom})`; u.fillRect(0, 0, view.vw, view.vh); }
      u.globalCompositeOperation = "source-over";
      if (sky.glow > 0.02 && lights) {
        u.globalAlpha = sky.glow; u.drawImage(lights, yx, yy);
        u.globalCompositeOperation = "lighter"; u.drawImage(bloom, yx, yy);
        u.globalCompositeOperation = "source-over"; u.globalAlpha = 1;
      }
      g.drawImage(under, 0, 0);
      if (moving) drawFall();
      scrims();
      drawBubbles(cx, cy);
      const at = a => [Math.round(a.x + cx), Math.round(a.y + cy)];
      // a marked window gets its four corners in the warning colour (lighter than a box, so many don't cage the building)
      const corners = (a, c) => { const [x, y] = at(a), x1 = x + a.w, y1 = y + a.h; g.fillStyle = c; for (const [px, py, dx, dy] of [[x - 2, y - 2, 1, 1], [x1 + 1, y - 2, -1, 1], [x - 2, y1 + 1, 1, -1], [x1 + 1, y1 + 1, -1, -1]]) { g.fillRect(px, py, 1, 1); g.fillRect(px + dx, py, 1, 1); g.fillRect(px, py + dy, 1, 1); } };
      const box = (a, c) => { g.strokeStyle = c; g.lineWidth = 1; g.strokeRect(Math.round(a.x + cx) - 1.5, Math.round(a.y + cy) - 1.5, a.w + 3, a.h + 3); };
      for (const a of marked) corners(a, o_warn);
      if (selected) for (const a of pic.anchors) if ((a.kind === "window" || a.kind === "door") && (a.ids || [a.id]).includes(selected)) box(a, PALETTE.lampLight);
      if (hover && hover.kind !== "slide") box(hover, PALETTE.chalk);
      // more yard to one side (a pane narrower than the yard): a chevron at that edge, which slides half a screen when pressed
      for (const c of chevrons()) { g.fillStyle = PALETTE.ink; g.fillRect(c.x - 1, c.y - 1, c.w + 2, c.h + 2); g.fillStyle = PALETTE.chalk;
        for (let i = 0; i < 5; i++) { const x = c.dir < 0 ? c.x + 1 + Math.abs(2 - i) : c.x + c.w - 2 - Math.abs(2 - i); g.fillRect(x, c.y + 2 + i * 2, 2, 2); } }
    }
    // the pane's background colour, as the canvas reads it (a theme colour it can't read falls back to the palette's ink)
    const paneBg = (() => { const t = document.createElement("canvas").getContext("2d"); t.fillStyle = "#1b1626"; t.fillStyle = (o.theme && o.theme.bg) || "#1b1626"; const v = t.fillStyle;
      if (/^#[0-9a-f]{6}$/i.test(v)) return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16)); const m = v.match(/[0-9.]+/g); return m ? m.slice(0, 3).map(Number) : [27, 22, 38]; })();
    function scrims() {
      const top = view.roomTop / view.scale, low = (view.roomTop + view.roomH) / view.scale;
      const a = g.createLinearGradient(0, 0, 0, top + 4); a.addColorStop(0, rgba(paneBg, SCRIM)); a.addColorStop(0.75, rgba(paneBg, SCRIM * 0.55)); a.addColorStop(1, rgba(paneBg, 0));
      g.fillStyle = a; g.fillRect(0, 0, view.vw, Math.ceil(top + 4));
      const b = g.createLinearGradient(0, low - 2, 0, view.vh); b.addColorStop(0, rgba(paneBg, 0)); b.addColorStop(0.35, rgba(paneBg, SCRIM * 0.7)); b.addColorStop(1, rgba(paneBg, SCRIM));
      g.fillStyle = b; g.fillRect(0, Math.floor(low - 2), view.vw, view.vh);
    }
    // a sprite's canvas drawn with its feet at (x, y), mirrored when it faces left
    function put(s, x, y, flip) {
      const c = toCanvas(s), px = Math.round(x - s.w / 2), py = Math.round(y - s.h + 1);
      if (!flip) return u.drawImage(c, px, py);
      u.save(); u.translate(px + s.w, py); u.scale(-1, 1); u.drawImage(c, 0, 0); u.restore();
    }
    const footShadow = (x, y, w) => { u.fillStyle = "rgba(27,22,38,0.28)"; u.fillRect(Math.round(x - w / 2), Math.round(y) + 1, w, 1); };
    function drawLife(cx, cy) {
      if (!life) return;
      // footprints in the snow, filling in as they age
      if (season.season === "winter") for (const p of life.prints) { u.fillStyle = `rgba(139,136,156,${(0.7 * (1 - life.age(p))).toFixed(3)})`; u.fillRect(cx + p.x - 1, cy + p.y, 1, 1); u.fillRect(cx + p.x + 1, cy + p.y - 1, 1, 1); }
      // rings spread on the puddles while it rains
      if (moving && (weather() === "rain" || weather() === "storm")) (pic.puddles || []).forEach((p, i) => {
        const f = (life.time() * 0.8 + i * 0.37) % 1, rx = 1 + Math.round(f * (p.w / 2 - 2)), x = cx + p.x + Math.floor(p.w / 2) - 1 + ((i * 5) % 3), y = cy + p.y + 2;
        u.fillStyle = `rgba(236,230,218,${(0.7 * (1 - f)).toFixed(3)})`; u.fillRect(x - rx, y, 1, 1); u.fillRect(x + rx, y, 1, 1); if (rx > 1) { u.fillRect(x, y - 1, 1, 1); u.fillRect(x, y + 1, 1, 1); }
      });
      // gutters drip in the rain on the least cared-for buildings
      if (weather() === "rain" || weather() === "storm") for (const p of pic.placed) if ((p.care || 0) <= 1) {
        const t = (life.time() * 1.3 + p.x * 0.07) % 1; u.fillStyle = "rgba(200,214,240,0.8)"; u.fillRect(cx + p.x + p.w - 2, Math.round(cy + p.y + 4 + t * (p.foot - p.y - 4)), 1, 2);
      }
      const things = [
        ...life.residents.map(r => ({ y: r.y, draw: () => { footShadow(cx + r.x, cy + r.y, 7); put(residentSprite(r.look, r.pose), cx + r.x, cy + r.y, r.dir < 0);
          if (r.state === "chat" && Math.floor(life.time() * 2) % 2) { u.fillStyle = PALETTE.chalk; for (let k = 0; k < 3; k++) u.fillRect(Math.round(cx + r.x - 2 + k * 2), Math.round(cy + r.y - 23), 1, 1); } } })),
        ...life.pigeons.map(p => ({ y: p.state === "ground" ? p.y : 9999, draw: () => { if (p.state === "ground") footShadow(cx + p.x, cy + p.y, 5); put(sprite("animal", "pigeon", { pose: p.pose }), cx + p.x, cy + p.y, p.dir < 0); } })),
        { y: life.cat.y, draw: () => { footShadow(cx + life.cat.x, cy + life.cat.y, 9); put(sprite("animal", "cat", { pose: life.cat.pose }), cx + life.cat.x, cy + life.cat.y, life.cat.dir < 0); } },
      ];
      for (const t of things.sort((a, b) => a.y - b.y)) t.draw();
    }
    function drawWalker(cx, cy) {
      const w = life && life.walker; if (!w || !w.on) return;
      footShadow(cx + w.x, cy + w.y, 7); put(residentSprite(w.look, w.pose), cx + w.x, cy + w.y, w.dir < 0);
      const dx = w.x - w.dir * 15; footShadow(cx + dx, cy + w.y, 9); put(sprite("animal", "dog", { pose: "stand" }), cx + dx, cy + w.y, w.dir > 0);
      u.fillStyle = PALETTE.ink; u.fillRect(Math.round(cx + Math.min(dx, w.x)) + 3, Math.round(cy + w.y - 9), Math.abs(Math.round(w.x - dx)) - 6, 1);   // the lead
    }
    // the request bubbles (at most three: model.requests), over the resident who asks; pressing one opens its note
    function bubbles(cx = 0, cy = 0) {
      if (!life) return [];
      const out = life.residents.filter(r => r.request).map(r => ({ kind: "request", id: r.request.note, resident: r.id, x: Math.round(r.x - 5) + cx, y: Math.round(r.y - 33) + cy, w: 11, h: 9,
        tip: `${r.name}: ${String(r.request.title).slice(0, 90)}${String(r.request.title).length > 90 ? "…" : ""}` })).sort((a, b) => a.x - b.x);
      // two bubbles side by side would cover each other: the later one sits a bubble higher
      for (let i = 1; i < out.length; i++) for (let j = 0; j < i; j++) { const a = out[j], b = out[i]; if (Math.abs(a.x - b.x) < a.w + 3 && Math.abs(a.y - b.y) < a.h + 3) b.y = a.y - a.h - 4; }
      return out;
    }
    function drawBubbles(cx, cy) {
      for (const b of bubbles(cx, cy)) {
        g.fillStyle = PALETTE.ink; g.fillRect(b.x - 1, b.y - 1, b.w + 2, b.h + 2); g.fillRect(b.x + 3, b.y + b.h, 3, 2);
        g.fillStyle = PALETTE.chalk; g.fillRect(b.x, b.y, b.w, b.h); g.fillRect(b.x + 4, b.y + b.h, 1, 1);
        g.fillStyle = PALETTE.red; g.fillRect(b.x + 5, b.y + 2, 1, 4); g.fillRect(b.x + 5, b.y + 7, 1, 1);
      }
    }
    const o_warn = (o.theme && o.theme.warn) || PALETTE.red;
    // the marked windows drawn: the most wrong first, MARKS_MAX at most (as the 3D views ring at most 12)
    let marked = [];
    const remark = () => { const best = new Map(); for (const a of pic.anchors) if (a.kind === "window") { const n = Math.max(0, ...(a.ids || [a.id]).map(id => marks.get(id) || 0)); if (n) best.set(a, n); }
      marked = [...best].sort((p, q) => q[1] - p[1]).slice(0, MARKS_MAX).map(([a]) => a); };

    // ---- the loop: 30 frames a second while it moves, 10 after a minute with no input, none while hidden ---------------
    let last = 0, lastInput = performance.now(), running = false, skyTimer = 0;
    const hidden = () => (typeof document !== "undefined" && document.visibilityState === "hidden") || !el.isConnected || el.clientWidth === 0;
    const idle = () => performance.now() - lastInput > IDLE_MS;
    const live = () => moving && !still && !hidden() && !!view;
    function tick(t) {
      raf = 0; if (dead) return;
      if (!live()) { running = false; return; }
      const gap = 1000 / (idle() ? FPS_IDLE : FPS);
      if (t - last >= gap - 2) {
        const dt = Math.min(0.1, last ? (t - last) / 1000 : 0); last = t;
        if (life) life.step(dt);
        stepFall(dt);
        if (replay) { replay.t += dt; if (replay.t > REPLAY_S) { replay = null; say(); } }
        paint();
      }
      raf = requestAnimationFrame(tick);
    }
    function loop() { if (live() && !running) { running = true; last = 0; if (!raf) raf = requestAnimationFrame(tick); } }
    const invalidate = () => { if (live()) return loop(); if (!raf && !dead) raf = requestAnimationFrame(paint); };
    const onVisible = () => { if (hidden()) { running = false; cancelAnimationFrame(raf); raf = 0; } else { retime(); loop(); invalidate(); } };
    document.addEventListener("visibilitychange", onVisible);
    // the sky and season follow the clock even when nothing moves
    skyTimer = setInterval(() => { if (dead || hidden() || fixedNow != null) return; retime(); invalidate(); }, SKY_EVERY);
    const touched = () => { const was = idle(); lastInput = performance.now(); if (was) loop(); };

    // ---- what is under a point --------------------------------------------------------------------------------------------
    const ORDER = ["request", "window", "door", "litter", "board", "resident", "feature", "arch", "building"];
    // the edge chevrons, in canvas pixels: where there is more yard that way
    const CHEV = { w: 7, h: 15 };
    function chevrons() {
      if (!view || view.wide) return [];
      const y = Math.round(view.roomTop / view.scale + view.roomH / view.scale / 2 - CHEV.h / 2), out = [];
      if (cam > camMin) out.push({ dir: -1, x: 2, y, ...CHEV });
      if (cam < camMax) out.push({ dir: 1, x: view.vw - CHEV.w - 2, y, ...CHEV });
      return out;
    }
    // the residents as things to press: each opens its person note
    const people = () => (life ? life.residents.map(r => ({ kind: "resident", id: r.id, x: Math.round(r.x - 6), y: Math.round(r.y - 20), w: 12, h: 21, tip: r.name })) : []);
    function keyAt(x, y) {
      if (!pic) return null;
      const b = cv.getBoundingClientRect(), o = offOf(1);
      const cx = (x - b.left) / view.scale, cy = (y - b.top) / view.scale;
      // a chevron has a margin round it, so a finger finds it
      const ch = chevrons().find(c => cx >= c.x - 6 && cx < c.x + c.w + 6 && cy >= c.y - 8 && cy < c.y + c.h + 8);
      if (ch) return { kind: "slide", id: String(ch.dir), dir: ch.dir, tip: ch.dir < 0 ? "More of the yard to the left" : "More of the yard to the right" };
      const px = cx - o.x - pic.core.x, py = cy - o.y - pic.core.y;
      // a bubble or a person is a little bigger to a finger than it is drawn
      const hits = [...bubbles(), ...people(), ...pic.anchors].filter(a => { const m = a.kind === "request" ? 3 : 1; return px >= a.x - m && px < a.x + a.w + m && py >= a.y - m && py < a.y + a.h + m; });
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
      if (replay) skipReplay();
      if (!k) return;
      if (k.kind === "slide") { cam = Math.max(camMin, Math.min(camMax, cam + k.dir * Math.round(view.vw / 2))); hover = null; invalidate(); return; }
      if (k.kind === "arch") return goYard(Number(k.id));
      if (k.kind === "building") { const b = bOf(k.id); if (b.door) o.onOpen(b.door.id); else listNotes(`${b.name}: ${plural(b.windows.length, "note")}`, b.windows.map(w => w.id)); return; }
      if (k.kind === "door" && !k.id) { const b = bOf(k.building); return listNotes(`${b.name} has no map: its notes`, b.windows.map(w => w.id)); }
      if (k.kind === "request" && !k.id) return;
      if (k.ids && k.ids.length > 1) return listNotes(k.kind === "board" ? `The Inbox: ${plural(k.ids.length, "note")} to file` : k.kind === "litter" ? `${bOf(k.building).name}: ${plural(k.ids.length, "note")} with a problem` : `${plural(k.ids.length, "note")} behind this window`, k.ids);
      o.onOpen((k.ids && k.ids[0]) || k.id);
    }
    function goYard(n) { if (!model.yards[n] || n === yi) return; yi = n; frame.list(null); layout(); hover = null; say(); invalidate(); }

    let before = null;   // the yard and place left for a note, for back()
    const walkTo = to => { cam = Math.max(camMin, Math.min(camMax, Math.round(to))); invalidate(); };

    // ---- the pointer: hover, press, drag (parallax, and a scroll when the yard is wider than the pane) ---------------------
    let down = null;
    cv.addEventListener("pointerdown", e => { touched(); down = { x: e.clientX, cam, moved: false, id: e.pointerId }; try { cv.setPointerCapture(e.pointerId); } catch (err) { /* a synthetic event */ } });
    cv.addEventListener("pointermove", e => {
      touched();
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
    cv.addEventListener("wheel", e => { touched(); if (view.wide || !(Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey)) return; e.preventDefault(); cam = Math.max(camMin, Math.min(camMax, cam + Math.round((e.deltaX || e.deltaY) / view.scale))); invalidate(); }, { passive: false });

    // ---- the frame: stat line, what it shows, the legend, the next step, the forecast --------------------------------------
    // the next step: the building with the lowest care, and the first of its notes with a problem
    function next() {
      const worst = model.buildings.filter(b => b.windows.length).slice().sort((a, b) => a.care - b.care || b.windows.length - a.windows.length)[0];
      if (!worst) return null;
      const litter = model.litter.filter(l => l.building === worst.id);
      return { b: worst, litter, note: litter[0] ? litter[0].note : null };
    }
    // what the replay shows, in words: counted over every building, so the line is the same in either yard
    function sinceWords() {
      const built = since.reduce((s, c) => s + c.built.length, 0), lit = since.reduce((s, c) => s + c.lit.length, 0), swept = since.reduce((s, c) => s + c.swept, 0);
      const parts = [built && plural(built, "new note"), lit && plural(lit, "window") + " lit", swept && plural(swept, "problem") + " fixed"].filter(Boolean);
      return parts.length ? `Since your last visit: ${parts.join(", ")}` : "";
    }
    function say() {
      if (!model.yards.length) {
        frame.stat(model.stat); frame.explain({ line: courtyard.hint + ".", legend: [] });
        frame.controls({ at: "centre", lines: ["No notes in any building yet.", "A building appears for each part of the vault once it holds notes."], buttons: [{ label: "Open the graph", title: "Open the graph", run: () => o.onAction && o.onAction("graph") }] });
        return;
      }
      const n = next();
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
        about: "Care is the share of a building's notes that are linked both ways, filed in its folder, tagged, edited lately and listed on its map. Litter is each problem the graph's checks find on a note: press it to open the note. The sky follows this device's clock and the season the month. The weather is how the week is going: clouds or rain for tasks past their day (a due date gone by, or still open from a journal this week), a storm when something has waited on approval for over two weeks. A speech bubble is something in To review that names that person.",
        insights: model.buildings.slice().sort((a, b) => a.care - b.care).map(b => ({
          text: `${b.name}: care ${pct(b.care)}, ${plural(b.windows.length, "note")}, ${plural(model.litter.filter(l => l.building === b.id).length, "problem")}`,
          label: b.door ? "Open its map" : "List notes", title: b.door ? `Open the map of ${b.name}` : `List the notes of ${b.name}`,
          run: () => { if (b.yard !== yi) goYard(b.yard); press({ kind: "building", id: b.id }); },
        })),
      });
      const buttons = [];
      if (replay) buttons.push({ label: "Skip", title: "Skip the replay of what changed since your last visit", run: skipReplay });
      if (n && n.note) buttons.push({ label: "Open the first", title: `Open ${nameOf(n.note)}, the first note in ${n.b.name} with a problem`, run: () => { if (n.b.yard !== yi) goYard(n.b.yard); o.onOpen(n.note); } });
      if (model.yards.length > 1) buttons.push({ label: yi < model.yards.length - 1 ? "Next yard" : "First yard", title: `Go through the arch to yard ${(yi + 1) % model.yards.length + 1} of ${model.yards.length}`, run: () => goYard((yi + 1) % model.yards.length) });
      const lines = [n ? (n.litter.length ? `Least cared for: ${n.b.name}, care ${pct(n.b.care)}, ${plural(n.litter.length, "note")} with a problem` : `Least cared for: ${n.b.name}, care ${pct(n.b.care)}`) : "No notes in any building yet"];
      const more = [];
      if (model.weather) more.push(fixedWeather ? forecast(fixedWeather) : model.weather.line);
      if (replay) more.push(sinceWords());
      if (model.yards.length > 1) more.push(`yard ${yi + 1} of ${model.yards.length}`);
      if (view && !view.wide) more.push("drag sideways for the rest");
      lines.push(more.filter(Boolean).join(" · "));
      frame.controls({ lines, buttons });
    }
    const forecast = w => (w === (model.weather && model.weather.state) ? model.weather.line : `${w[0].toUpperCase()}${w.slice(1)} (shown for a picture)`);

    say(); layout(); say(); invalidate();
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(() => { if (!dead) { layout(); invalidate(); } }) : null;
    if (ro) ro.observe(el);
    const shown = () => pic.placed.map(p => { const b = cv.getBoundingClientRect(), o = offOf(1), s = view.scale; return { id: p.id, name: p.name, x: b.left + (p.x + o.x + pic.core.x) * s, y: b.top + (p.y + o.y + pic.core.y) * s, w: p.w * s, h: p.h * s }; });
    const toPage = a => { const b = cv.getBoundingClientRect(), o = offOf(1); return { x: b.left + (a.x + o.x + pic.core.x) * view.scale, y: b.top + (a.y + o.y + pic.core.y) * view.scale }; };
    const handle = {
      view: courtyard.id,
      resize() { layout(); invalidate(); },
      fits: () => true,
      hide() {},   // its house is what the vault needs today: it has no past to play
      keyAt, noteAt(x, y) { const k = keyAt(x, y); return k && ["window", "door", "feature", "litter", "request", "resident"].includes(k.kind) && !(k.ids && k.ids.length > 1) ? k.id : null; },
      pageAt(at) { return at ? toPage(at) : null; },
      mark(notes, text) { marks = notes instanceof Map ? notes : new Map(Object.entries(notes || {})); if (pic) remark(); frame.mark(marks.size ? text || "needs attention" : null); invalidate(); },
      update(inputs = {}) {
        if (inputs.model && inputs.model !== model) { model = inputs.model; yi = Math.min(yi, model.yards.length - 1); layout(); say(); }
        if ("selected" in inputs) { selected = inputs.selected || null; const b = selected && model.buildings.find(x => x.windows.some(w => w.id === selected)); if (b && b.yard !== yi) goYard(b.yard); else if (selected && view && !view.wide) cam = Math.max(camMin, Math.min(camMax, camFor(selected))); }
        invalidate();
      },
      stat: () => model.stat,
      // the next step is in the frame's buttons (one place for it), so a host's own strip has nothing to repeat
      today: () => null,
      // flat: seen face on, nothing to turn (the same answer shape as a 3D view's)
      turn: () => ({ yaw: 0, pitch: Math.PI / 2, dist: 0 }), tilt: () => false, extent: () => null, cost: () => null,
      // the same moves a 3D view answers to: here a building is brought to the middle, and an arrow walks along the yard
      focus(id) {
        const b = model.buildings.find(x => x.windows.some(w => w.id === id)); if (!b) return false;
        if (!before) before = { yi, cam };
        if (b.yard !== yi) goYard(b.yard); if (view && !view.wide) walkTo(camFor(id)); return true;
      },
      where(id) { const a = pic && pic.anchors.find(x => x.id === id || (x.ids && x.ids.includes(id))); if (!a) return null; const p = toPage(a), b = cv.getBoundingClientRect(); return { x: p.x - b.left, y: p.y - b.top }; },
      keep: () => null,
      back() { if (!before) return false; const was = before; before = null; goYard(was.yi); walkTo(was.cam); return true; },
      home() { before = null; walkTo(camRest); }, zoom() {}, nudge(dx) { walkTo(cam + dx * 24); },
      snapshot() { paint(); return cv.toDataURL("image/png"); },
      api: {
        // for the tests: what is drawn where (page pixels), the yard shown, a press by kind, the time a frame takes
        model: () => model, yard: () => yi, yards: () => model.yards.length, goYard, scale: () => view.scale, view: () => ({ ...view, cam, camMin, camMax, camRest }),
        buildings: () => (pic ? shown() : []), canvas: () => { const b = cv.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; },
        anchors: () => (pic ? [...pic.anchors, ...bubbles()] : []).map(a => { const p = toPage(a); return { kind: a.kind, id: a.id, ids: a.ids || null, x: p.x, y: p.y, w: a.w * view.scale, h: a.h * view.scale }; }),
        drag(dx) { cam = Math.max(camMin, Math.min(camMax, Math.round(cam - dx / view.scale))); paint(); return cam; },
        rest() { cam = camRest; paint(); },
        // centre a building (as a drag would), for a check of a yard wider than the pane
        look(id) { const p = pic.placed.find(x => x.id === id); if (p) { cam = Math.max(camMin, Math.min(camMax, Math.round(p.x + p.w / 2 - view.vw / 2))); paint(); } return cam; },
        layerAt: id => { const l = layers.find(x => x.id === id); return l ? offOf(l.rate) : null; },
        // a whole frame as the loop draws it (life and weather stepped, then painted); a pixel read after each makes the
        // browser finish drawing it, so the time is the whole frame, not its queueing
        // the middle one of n frames: one frame held up by another program says nothing about the drawing
        time(n = 30) { const one = () => { if (life) life.step(1 / FPS); stepFall(1 / FPS); paint(); g.getImageData(0, 0, 1, 1); }; one(); const took = Array.from({ length: n }, () => { const t = performance.now(); one(); return performance.now() - t; }).sort((a, b) => a - b); return { frame: took[n >> 1], compose: composeMs }; },
        listing: () => frame.listing(),
        chevrons: () => { const b = cv.getBoundingClientRect(), s = view.scale; return chevrons().map(c => ({ dir: c.dir, x: b.left + c.x * s, y: b.top + c.y * s, w: c.w * s, h: c.h * s })); },
        // a fixed clock and weather (a test, or a picture of golden hour in the rain); still: hold the life where it is
        freeze({ now: at, weather: w, still: s } = {}) { if (at !== undefined) fixedNow = at == null ? null : +new Date(at); if (w !== undefined) fixedWeather = w || null; if (s !== undefined) still = !!s; if (still) replay = null; layout(); say(); loop(); paint(); return { sky: sky.name, season: season.season, weather: weather() }; },
        sky: () => ({ ...sky, season: season.season, holiday: season.holiday, weather: weather() }),
        // the loop: whether it runs, at what rate, and why not
        loop: () => ({ running, moving, still, hidden: hidden(), idle: idle(), fps: !live() ? 0 : idle() ? FPS_IDLE : FPS }),
        idleFor(ms) { lastInput = performance.now() - ms; },
        life: () => (life ? { residents: life.residents.map(r => ({ id: r.id, name: r.name, x: r.x, y: r.y, state: r.state, pose: r.pose, request: !!r.request })), pigeons: life.pigeons.map(p => ({ x: p.x, y: p.y, state: p.state })), cat: { ...life.cat }, walker: { ...life.walker }, fall: fall.length, time: life.time() } : null),
        replay: () => ({ playing: !!replay, changes: since, words: sinceWords(), key: visitKey }),
        fill: () => { const b = cv.getBoundingClientRect(); return { canvas: b.height / Math.max(1, el.clientHeight), buildings: (pic.span.bottom - pic.span.top) * view.scale / Math.max(1, el.clientHeight) }; },
      },
      dispose() { dead = true; cancelAnimationFrame(raf); clearInterval(skyTimer); document.removeEventListener("visibilitychange", onVisible); if (mq && mq.removeEventListener) mq.removeEventListener("change", onMotionPref); if (ro) ro.disconnect(); frame.dispose(); cv.remove(); },
    };
    return handle;
  },
};
