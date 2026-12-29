// The frame round every scene: what a scene declares in words (its stat line, its labels, its buttons, a filter in
// force, a tooltip) is drawn here, once, as page elements over the canvas. A scene never makes its own buttons, so a
// control looks and behaves the same in every view.
//   stat(text)                          one line, top left
//   controls({ at, lines, buttons })    the next step. at "bottom" (default) or "centre" (an empty state);
//                                       lines [text...] first is the main one; buttons [{ label, title, run, off, main }]
//                                       main: the view's next step, the one filled button (an empty state's first button is one)
//                                       on: one of a switch's choices that is showing now, ringed and not filled
//   goal(text)                       what a person can do with this view, in one sentence: first on the card
//   explain({ legend, plain, about, insights })  what the colours mean (legend [{color, text, shape}], behind the Key button) and a card behind
//                                       an Insights button: about (how the notes relate to the formula), insights [{ text, label, run, extra: [{ label, title, run }] }]
//   list({ title, rows: [{ text, label, title, run }] })  a card listing several things (a press on a spot that holds many), each
//                                       with its button and a Close; list(null) closes it
//   card(open)                          open or close that card
//   mark(text, detail)                  what a ring means; detail(id) -> { why, fixes } lists each marked note with its remedy.
//                                       The rings and the list wait behind one button, so the picture stays clean
//   chip(text, clear)                   a filter in force, with its way out; chip(null) takes it away
//   labels([{ text, at, color, dy, run, title, strong, note, spots, to }], things)   names pinned to points of the scene, first wins a clash; note: the id of the
//                                       note it names; things [{ id, at, r }]: what is drawn there. A name keeps clear of its own thing, and a label with
//                                       spots [at...] stands beside the first of them, on the side away from `from`, where it covers no thing and no other name
//                                       (a spot may name its own from: [x, y, z, from]); plate: a colour the name stands on, like a sign; its words are dark or light, whichever reads
//   tip(text, x, y)                     at a point of the canvas; tip(null) hides it
//   makeFrame(el, theme, { picture: true })  for a view that paints the whole pane: its lines and legend get a backing
//   place(stage)                        every frame: moves the labels to where their points are now
import { project, faded } from "./pick.js";
import { Color } from "three";
// the bottom buttons sit above whatever the host says covers the pane's foot (--vg-bottom: Obsidian's phone or status bar)
const CONTROLS_AT = "calc(18px + var(--vg-bottom, 0px))";

const css = (el, style) => { Object.assign(el.style, style); return el; };

const MOST = 12;   // marks: this many rings at most; the rest are one count that opens the list
const MOST_LIT = 600;   // glows are cheap, but a page of thousands of them is not
const ROOM = 14;   // pixels between a caption and the nearest thing
const FAINT = "0.35";   // a ring whose note is behind something solid
// the words on a plate of that colour: near-black or white, whichever stands out more (the contrast rule of WCAG)
// A name keeps its colour, pulled toward the text colour only as far as it takes to be read on the background (a pastel on white).
export function readable(c, bg, fg) {
  const lum = k => 0.2126 * k.r + 0.7152 * k.g + 0.0722 * k.b, ground = lum(new Color(bg)), k = new Color(c), to = new Color(fg);
  const ratio = () => (Math.max(lum(k), ground) + 0.05) / (Math.min(lum(k), ground) + 0.05);
  if (ratio() >= 4.5) return c;
  for (let i = 0; i < 10 && ratio() < 4.5; i++) k.lerp(to, 0.2);
  return "#" + k.getHexString();
}
export function inkOn(c) { const k = new Color(c), light = 0.2126 * k.r + 0.7152 * k.g + 0.0722 * k.b; return (light + 0.05) / 0.0533 > 1.05 / (light + 0.05) ? "#0b0d13" : "#ffffff"; }
export function makeFrame(el, t, { picture = false } = {}) {
  if (getComputedStyle(el).position === "static") el.style.position = "relative";
  const face = t.font || "system-ui, sans-serif", edge = t.line || t.muted;   // the host's typeface and border, so its buttons and these are one style
  const halo = `0 0 3px ${t.bg}, 0 0 3px ${t.bg}, 0 1px 2px ${t.bg}`;
  const backing = `color-mix(in srgb, ${t.bg} 86%, transparent)`;   // a label stays readable over the tubes and lines behind it
  const quiet = picture ? { color: t.fg, background: backing, borderRadius: "5px", padding: "2px 6px", alignSelf: "flex-start" } : { color: t.muted };   // secondary words: muted on a plain ground, full colour on a backing over a picture
  const make = (tag, style, parent) => { const n = document.createElement(tag); css(n, style); (parent || root).appendChild(n); return n; };
  const root = css(document.createElement("div"), { position: "absolute", inset: "0", pointerEvents: "none", overflow: "hidden", font: `13px ${face}`, color: t.fg, userSelect: "none" });
  root.className = "vgv-frame";
  el.appendChild(root);
  const feel = document.createElement("style");
  feel.textContent = ".vgv-controls button{transition:filter .08s,transform .08s}.vgv-controls button:not(:disabled):hover{filter:brightness(1.25) saturate(1.15)}.vgv-controls button:not(:disabled):active{filter:brightness(.85);transform:translateY(1px)}.vgv-controls button:focus-visible{outline:2px solid currentColor;outline-offset:2px}";
  root.appendChild(feel);
  // the stat line, the legend and the filter chip flow down one column, so none lands on another however long or wide the text
  const headEl = make("div", { position: "absolute", left: "12px", top: "10px", right: "12px", display: "flex", flexDirection: "column", gap: "8px" });
  headEl.className = "vgv-head";
  const statEl = make("div", { color: t.muted, textShadow: halo }, headEl);
  statEl.className = "vgv-stat";
  const legendEl = make("div", { display: "flex", flexWrap: "wrap", gap: "2px 12px", fontSize: "11px", ...quiet, textShadow: halo }, headEl);
  legendEl.className = "vgv-legend";
  const cardEl = make("div", { position: "absolute", left: "10px", right: "10px", margin: "0 auto", maxWidth: "640px", boxSizing: "border-box", bottom: "112px", maxHeight: "55%", overflowY: "auto", display: "none", flexDirection: "column", gap: "8px", padding: "10px 12px", borderRadius: "10px", background: t.bg, border: `1px solid ${edge}`, pointerEvents: "auto", userSelect: "text" });
  cardEl.className = "vgv-insights";
  const chipEl = make("div", { display: "none", justifyContent: "center" }, headEl);
  chipEl.className = "vgv-chip";
  // the lines from a name to what it names: under the names, and not names themselves
  const leadsEl = make("div", { position: "absolute", inset: "0", pointerEvents: "none" });
  leadsEl.className = "vgv-leads";
  const labelsEl = make("div", { position: "absolute", inset: "0" });
  labelsEl.className = "vgv-labels";
  // the rings have their own layer: labels() rebuilds labelsEl, and rings kept in it were thrown away with the old labels
  const ringsEl = make("div", { position: "absolute", inset: "0", pointerEvents: "none" });
  ringsEl.className = "vgv-rings";
  const controlsEl = make("div", { position: "absolute", left: "0", right: "0", bottom: CONTROLS_AT, display: "flex", flexDirection: "column", alignItems: "center", gap: "8px", padding: "0 12px" });
  controlsEl.className = "vgv-controls";
  const tipEl = make("div", { position: "absolute", display: "none", maxWidth: "260px", padding: "4px 8px", borderRadius: "6px", background: t.bg, border: `1px solid ${edge}`, color: t.fg, fontSize: "12px" });
  tipEl.className = "vgv-tip";
  root.appendChild(cardEl);   // last, so labels and the tip draw under the card

  // every style a host's own button rules could change is set here, so a theme can't restyle or resize it
  // the smallest a finger target may be on a phone (the plugin's --vg-tap): buttons and button rows; a label drawn on the canvas keeps the WCAG floor
const LEAD_MIN = 12;   // px between a name and what it names before a line joins them
const NAME_ZOOM = 1.8, NAMES = 12;   // names(): how much closer than the opening view before they show, and how many at once
  const TAP = 40, LABEL_MIN = 24;
  function button(parent, { label, title, run, off, main, on }, style) {
    const b = make("button", Object.assign({ pointerEvents: off ? "none" : "auto", cursor: "pointer", minHeight: TAP + "px", height: "auto", minWidth: TAP + "px", width: "auto", padding: "6px 14px", margin: "0",
      borderRadius: "8px", border: `1px solid ${edge}`, background: t.raised || t.bg, color: t.fg, font: `550 13px ${face}`, boxShadow: "none", opacity: off ? "0.35" : "1", lineHeight: "1.2" }, style || {}), parent);
    b.type = "button"; b.textContent = label; b.disabled = !!off;
    if (main) { b.className = "is-main"; css(b, { background: t.accent, borderColor: t.accent, color: inkOn(t.accent) }); }
    if (on !== undefined) { b.setAttribute("aria-pressed", String(!!on)); if (on) css(b, { borderColor: t.accent, boxShadow: `inset 0 0 0 1px ${t.accent}` }); }
    if (title) { b.title = title; b.setAttribute("aria-label", title); }
    b.addEventListener("click", e => { e.stopPropagation(); run(); });
    return b;
  }
  // one of the few buttons names() hands round: what it says and opens changes as the view moves
  function nameSlot() {
    const slot = { it: null };
    slot.n = button(labelsEl, { label: "", run: () => slot.it.run() }, { position: "absolute", left: "0", top: "0", whiteSpace: "nowrap", minHeight: LABEL_MIN + "px", minWidth: LABEL_MIN + "px", padding: "3px 5px", border: "none", background: "transparent", fontWeight: "500", textShadow: `0 0 3px ${t.bg}, 0 0 6px ${t.bg}` });
    slot.n.className = "vgv-name";
    return slot;
  }
  // the colour key waits behind a Key button, so the picture is all there is until someone asks. The button sits in the view's own
  // button row and opens the key just above that row, so nothing floats alone at the top of the picture
  const NARROW = 460;   // below this a label uses its short name and buttons sit closer
  const TUCK_UNDER = 760;   // below this (phones, narrow panes) the bottom buttons keep to one row (see tuck)
  let player = null;
  let folded = null, tight = false, lastLabels = [];   // tight: a narrow pane, where a label uses its short name
  css(legendEl, { display: "none" });
  function fold(force) {
    // a turned phone or a resized pane: the button row is fitted again
    if (!force && lastControls.buttons && root.clientWidth > 0 && root.clientWidth !== rowAt) frame.controls(lastControls);
    const narrow = root.clientWidth > 0 && root.clientWidth < NARROW;
    if (!force && narrow === folded) return;
    folded = narrow;
    if (narrow !== tight) { tight = narrow; if (lastLabels.some(l => l.short)) frame.labels(lastLabels, drawn); }
  }
  // where the canvas's top left is inside this overlay: a host can lay the overlay and the canvas out differently (a toolbar above one),
  // so a point projected onto the canvas is moved by this before it is drawn here
  const origin = stage => { const c = stage.canvas.getBoundingClientRect(), o = root.getBoundingClientRect(); return { x: c.left - o.left, y: c.top - o.top }; };
  let held = null;
  let nameable = [], named = [];
  let pinned = [], drawn = [], info = null, cardOpen = false, lastControls = {}, markText = null, picked = null;
  // the host's marked notes: a ring on each and one legend item (see rings, mark)
  const litEls = [];   // the glows on the host's lit notes (see lights)
  let foundEl = null, foundRun = () => {};   // the picked note's name tag (see found)
  const ringEls = [], ringed = new Map();   // ringed: id -> { x, y, r }, where each ring is drawn now
  let goal = "", gestures = "";   // how a press, a drag and the wheel move the picture; a view with no camera says nothing
  let detail = null;   // the host's answer to what is wrong with a marked note: id -> { why, fixes: [{ label, title, run }] }
  let moreOpen = false, rowAt = 0;   // the phone's "···" menu, and the pane width its row was fitted to
  let marked = [], listOpen = false;   // every marked note the view shows, the most wrong first
  let listAt = 0, listId = null;   // where in that list the card stands
  const markLegend = () => {
    const old = legendEl.querySelector(".vgv-mark"); if (old) old.remove();
    if (!markText) return;
    const it = make("span", { display: "inline-flex", alignItems: "center", gap: "5px" }, legendEl); it.className = "vgv-mark";
    make("i", { width: "9px", height: "9px", borderRadius: "50%", border: `2px solid ${t.warn}`, boxSizing: "border-box" }, it); it.append("ring = " + markText);
  };
  const cardRow = text => {
    const row = make("div", { display: "flex", gap: "8px", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }, cardEl);
    make("div", { color: t.muted, flex: "1 1 160px", lineHeight: "1.35" }, row).textContent = text;
    return row;
  };
  const cardButton = (row, b) => button(row, b, { minHeight: TAP + "px", padding: "4px 10px" });
  // the card ends just above the lines and buttons under it, however many rows those take
  // on a phone or a narrow pane the buttons keep to one row, and the rest wait behind "···". What stays longest: a switch between the view's modes, its next step, then
  // the clock's buttons, then the notes to fix; the button about the view goes first
  function tuck(row, made, specs, slim, toggle) {
    const wraps = () => [...row.children].some(e => e.offsetTop > row.firstElementChild.offsetTop + 4);
    if (!wraps()) { moreOpen = false; return; }
    const more = make("div", { display: "none", flexDirection: "column", alignItems: "stretch", gap: "6px", alignSelf: "center" });
    row.parentNode.insertBefore(more, row);
    const dots = button(row, { label: "···", title: "More buttons", run: toggle }, slim);
    dots.className = "vgv-more"; dots.setAttribute("aria-expanded", String(moreOpen));
    const keep = b => b.on !== undefined ? 5 : b.off ? -1 : b.main ? 4 : b.clock ? 3 : b.toFix ? 2 : b.about ? 0 : 1;
    const out = new Set();
    for (const i of specs.map((b, i) => i).sort((a, b) => keep(specs[a]) - keep(specs[b]) || b - a)) { if (!wraps()) break; out.add(i); more.appendChild(made[i]); }
    made.forEach((e, i) => { if (out.has(i)) more.appendChild(e); });   // in the order the row had them
    more.style.display = moreOpen ? "flex" : "none";
    more.addEventListener("click", () => { moreOpen = false; more.style.display = "none"; dots.setAttribute("aria-expanded", "false"); }, true);
    for (const e of [more, row]) e.addEventListener("keydown", ev => { if (ev.key === "Escape" && moreOpen) { ev.stopPropagation(); ev.preventDefault(); toggle(); } });
  }
  const offers = label => (lastControls.buttons || []).some(b => b.label === label);
  const placeCard = () => { cardEl.style.bottom = Math.max(112, lastControls.at === "centre" ? 0 : root.clientHeight - controlsEl.offsetTop + 8) + "px"; };
  // the rings are on the picture only while the list of marked notes is open
  let asked = null, placed = null;   // the last rings asked for and the last placing, to repaint when the list opens or shuts
  function paintRings() {
    if (!asked) return;
    const stage = asked.stage, W = stage.canvas.clientWidth, H = stage.canvas.clientHeight, shown = [];
    for (const it of listOpen ? marked : []) {
      const p = it.at && shown.length < MOST && project(stage, it.at);
      if (p && p.x >= 0 && p.x <= W && p.y >= 0 && p.y <= H) shown.push({ it, p });
    }
    while (ringEls.length < shown.length) { const e = make("div", { position: "absolute", left: "0", top: "0", borderRadius: "50%", boxSizing: "border-box", willChange: "transform" }, ringsEl); ringEls.push(e); }
    const off = origin(stage); ringed.clear();
    ringEls.forEach((e, i) => {
      if (!shown[i]) { e.style.display = "none"; return; }
      const { it, p } = shown[i], d = 2 * (Math.max(4, Math.min(24, it.r * p.px)) + 4) + (it.n > 1 ? 8 : 0);
      ringed.set(it.id, { x: p.x + off.x, y: p.y + off.y, r: d / 2 }); e.dataset.note = it.id;
      css(e, { display: "", opacity: (it.seen || [it.at]).every((p, k) => stage.behind(p, it.r, `${it.id} ${k}`)) ? FAINT : "1", width: d + "px", height: d + "px", border: `2px solid ${t.warn}`, boxShadow: it.n > 1 ? `inset 0 0 0 2px transparent, inset 0 0 0 3.5px ${t.warn}` : "none", transform: `translate(${Math.round(p.x + off.x - d / 2)}px, ${Math.round(p.y + off.y - d / 2)}px)` });
    });
  }
  let listed = false;
  const drawCard = () => {
    fillCard();
    if (listOpen === listed) return;
    listed = listOpen; paintRings();
    if (placed) frame.place(placed.stage, placed.away);   // the names move off the rings, or back
  };
  const fillCard = () => {
    const insights = !!info && cardOpen;
    css(legendEl, { display: "none" }); headEl.insertBefore(legendEl, chipEl);   // the key waits in the head, out of sight
    cardEl.style.display = picked || listOpen || insights ? "flex" : "none"; cardEl.replaceChildren();
    placeCard();
    if (picked) {
      const head = make("div", { display: "flex", gap: "8px", alignItems: "center", justifyContent: "space-between" }, cardEl);
      make("div", { color: t.fg, fontWeight: "600", lineHeight: "1.35" }, head).textContent = picked.title || "";
      cardButton(head, { label: "Close", title: "Close the list", run: () => { picked = null; drawCard(); } });
      for (const r of picked.rows || []) cardButton(cardRow(r.text), { label: r.label || "Open", title: r.title || (r.label || "Open") + " " + r.text, run: r.run });
      return;
    }
    if (listOpen) {
      // one note at a time, so its buttons are plainly its own; a fixed note leaves the list and the next one takes its place
      const found = marked.findIndex(m => m.id === listId);
      listAt = found >= 0 ? found : listAt % marked.length;
      const m = marked[listAt], d = detail && detail(m.id), row = cardRow(d && d.why ? m.name + ": " + d.why : m.n > 1 ? `${m.name} · ${m.n} things` : m.name);
      listId = m.id;
      for (const f of (d && d.fixes) || []) cardButton(row, { label: f.label, title: f.title || f.label + " " + m.name, run: f.run });
      cardButton(row, { label: "Open", title: "Open " + m.name, run: m.open });
      if (marked.length < 2) return;
      const go = by => () => { listAt = (listAt + by + marked.length) % marked.length; listId = marked[listAt].id; drawCard(); };
      const steps = cardRow(`${listAt + 1} of ${marked.length}`);
      cardButton(steps, { label: "Previous", title: "The note before this one", run: go(-1) });
      cardButton(steps, { label: "Next", title: "The next note with something to fix", run: go(1) });
      return;
    }
    if (!insights) return;
    if (goal) make("div", { color: t.fg, lineHeight: "1.35", fontWeight: "600" }, cardEl).textContent = goal;
    const head = text => { make("div", { color: t.muted, fontSize: "11px", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.05em", marginTop: "4px" }, cardEl).textContent = text; };
    const say = text => { make("div", { color: t.fg, lineHeight: "1.35" }, cardEl).textContent = text; };
    if (info.plain) say(info.plain);
    // the suggestions come before the explanations, so the next step shows without scrolling
    if ((info.insights || []).length) head("What to do next");
    for (const it of info.insights || []) {
      const row = cardRow(it.text);
      const own = [...(it.run ? [{ label: it.label || "Show", title: it.title || it.label || "Show", run: it.run }] : []), ...(it.extra || [])];
      for (const b of own) cardButton(row, b);
    }
    if (legendEl.childElementCount) {
      head("What the marks mean");
      cardEl.appendChild(legendEl); css(legendEl, { display: "flex" });
      for (const l of info.legend || []) if (l.means) say("• " + l.means);
    }
    head("What you can do");
    if (gestures) say(gestures);
    // every button the view has on screen, with what it does: the same words as its hover text, which a phone never shows
    for (const b of lastControls.buttons || []) if (b.title) say(b.label + ": " + b.title);
    if (info.about) { head("How it is worked out"); say(info.about); }
  };
  const frame = {
    offers,   // is this action already one of the view's own buttons?
    gestures(text) { gestures = text || ""; },
    goal(text) { goal = text || ""; },
    stat(text) { statEl.textContent = text || ""; },
    explain(next) {
      info = next || null; legendEl.replaceChildren();
      for (const l of (info && info.legend) || []) { const it = make("span", { display: "inline-flex", alignItems: "center", gap: "5px" }, legendEl); make("i", { width: "9px", height: "9px", borderRadius: l.shape === "square" ? "1px" : "50%", background: l.color || "transparent", border: l.color ? "" : `1px solid ${t.muted}`, boxSizing: "border-box", boxShadow: picture ? `0 0 0 1px ${t.muted}` : "none", display: "inline-block", flex: "none" }, it); make("span", {}, it).textContent = l.text; }
      if (!info) cardOpen = false;
      markLegend(); fold(true); drawCard(); this.controls(lastControls);
    },
    // open or close the insights card (a view that has just produced rows shows them)
    card(open) { cardOpen = !!open && !!info; if (cardOpen) { listOpen = false; picked = null; } drawCard(); this.controls(lastControls); },
    list(spec) { picked = spec || null; if (picked) { cardOpen = false; listOpen = false; } drawCard(); this.controls(lastControls); },
    listing: () => !!picked,
    explaining: () => cardOpen,
    // text: what a ring means (null takes the legend item away); the rings themselves are placed by rings()
    mark(text, how) { markText = text || null; detail = (markText && how) || null; markLegend(); },
    // items [{ id, name, at, r, seen, n, open }] (seen: the points that say whether the note is in view, when `at` alone doesn't: any one in the open will do): a ring round a point (two rings when n > 1), kept where the point is now. More than
    // MOST rings would bury the picture, so the most wrong that are on screen get one and a button counts the others.
    rings(items, stage) {
      const all = [...new Map(items.map(it => [it.id, it])).values()].sort((a, b) => b.n - a.n);
      const changed = all.length !== marked.length || all.some((m, i) => m.id !== marked[i].id || m.n !== marked[i].n);
      marked = all; asked = { stage };
      if (changed) {
        if (!all.length) listOpen = false;
        drawCard(); this.controls(lastControls);
      }
      paintRings();
    },
    // items [{ id, at, r }]: a glow on each that is on the canvas; answers how many there are
    // the note the host picked, named where the view draws it; when the view draws none of it, that is said. Nothing is
    // added where a label or the line of numbers already names it. it: { name, at, r, open } or null
    found(it, stage) {
      const names = e => e !== foundEl && e.style.display !== "none" && e.textContent.includes(it.name);
      if (!it || [...labelsEl.children, ...headEl.children, ...controlsEl.children].some(names)) { if (foundEl) foundEl.style.display = "none"; return; }
      if (!foundEl) foundEl = button(ringsEl, { label: "", run: () => foundRun() }, { position: "absolute", left: "0", top: "0", whiteSpace: "nowrap", minHeight: LABEL_MIN + "px", padding: "3px 8px", border: `1px solid ${t.accent}` });
      foundEl.className = "vgv-found"; foundRun = it.open;
      const said = it.at ? it.name : `${it.name} is not drawn here`;
      if (foundEl.textContent !== said) { foundEl.textContent = said; foundEl.title = `Open ${it.name}`; foundEl.setAttribute("aria-label", foundEl.title); }
      foundEl.style.display = "";
      const W = stage.canvas.clientWidth, H = stage.canvas.clientHeight, off = origin(stage), w = foundEl.offsetWidth, h = foundEl.offsetHeight, p = it.at && project(stage, it.at);
      const x = p ? p.x - w / 2 : (W - w) / 2, y = p ? p.y - h - Math.max(6, it.r * p.px) : H * 0.2;
      foundEl.style.transform = `translate(${Math.round(off.x + Math.max(4, Math.min(W - w - 4, x)))}px, ${Math.round(off.y + Math.max(4, Math.min(H - h - 4, y)))}px)`;
    },
    lights(items, stage) {
      const W = stage.canvas.clientWidth, H = stage.canvas.clientHeight, off = items.length ? origin(stage) : null;
      let n = 0;
      for (const it of items) {
        const p = n < MOST_LIT && project(stage, it.at);
        if (!p || p.x < 0 || p.x > W || p.y < 0 || p.y > H) continue;
        const e = litEls[n] || (litEls[n] = make("div", { position: "absolute", left: "0", top: "0", borderRadius: "50%", pointerEvents: "none", willChange: "transform" }, ringsEl)), d = Math.round(Math.max(16, Math.min(64, it.r * p.px * 4 + 8)));
        e.className = "vgv-lit"; e.dataset.note = it.id;
        css(e, { display: "", width: d + "px", height: d + "px", background: `radial-gradient(circle, #fff 0 14%, ${t.accent} 26%, transparent 70%)`, transform: `translate(${p.x + off.x - d / 2}px, ${p.y + off.y - d / 2}px)` });
        n++;
      }
      for (let i = n; i < litEls.length; i++) litEls[i].style.display = "none";
      return n;
    },
    // a view that moves: its clock's buttons (play.js) stand in the row after the view's own
    play(clock) { player = clock; this.again(); },
    again() { if (lastControls) this.controls(lastControls); },
    controls(spec = {}) {
      lastControls = spec; const { at = "bottom", lines = [], buttons: own = [] } = spec;
      const flip = () => { drawCard(); this.controls(lastControls); };
      const narrow = root.clientWidth > 0 && root.clientWidth < NARROW;
      const buttons = at !== "bottom" ? own : [...own,
        ...(player ? player.buttons().map(b => ({ ...b, label: narrow && b.short ? b.short : b.label, clock: true })) : []),
        ...(marked.length ? [{ toFix: true, label: listOpen ? "Close list" : detail ? `${marked.length} to fix` : `${marked.length} marked`, title: listOpen ? "Close the list of marked notes" : detail ? `List the ${marked.length} notes with something to fix` : `List all ${marked.length} marked notes`, run: () => { listOpen = !listOpen; cardOpen = false; flip(); } }] : []),
        ...(info ? [{ about: true, label: cardOpen ? "Close" : "What is this?", title: cardOpen ? "Close the insights" : "How the notes relate to this view and how to improve them", run: () => { cardOpen = !cardOpen; listOpen = false; flip(); } }] : [])];
      if (at === "centre" && buttons.length) buttons[0] = { ...buttons[0], main: true };
      controlsEl.replaceChildren();
      css(controlsEl, at === "centre" ? { top: "50%", bottom: "auto", transform: "translateY(-50%)" } : { top: "auto", bottom: CONTROLS_AT, transform: "none" });
      lines.forEach((text, i) => { make("div", { textAlign: "center", textShadow: halo, ...(i || at !== "centre" ? { ...quiet, alignSelf: "center" } : { color: t.fg }), fontWeight: i || at !== "centre" ? "400" : "600", fontSize: i || at !== "centre" ? "13px" : "14px" }, controlsEl).textContent = text; });
      const row = make("div", { display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center", justifyContent: "center", maxWidth: "100%" }, controlsEl); const slim = narrow ? { padding: "6px 10px" } : null;   // as tall for a finger, and one more of them to a line
      const made = buttons.map(b => button(row, b, b.wide ? { ...slim, maxWidth: "70vw", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } : slim));
      row.style.display = row.childElementCount ? "flex" : "none";
      if (root.clientWidth > 0 && root.clientWidth < TUCK_UNDER && at === "bottom") tuck(row, made, buttons, slim, () => { moreOpen = !moreOpen; this.controls(lastControls); });
      rowAt = root.clientWidth; fold(true); placeCard();
    },
    chip(text, clear) {
      chipEl.replaceChildren();
      chipEl.style.display = text ? "flex" : "none";
      if (text) button(chipEl, { label: `${text}  ✕`, title: `${text}. Clear`, run: clear }, { borderRadius: "18px", fontWeight: "400" });
    },
    // [{ id, title, at(), run }]: things too many to name at once. Zoomed in past NAME_ZOOM, those nearest the
    // middle of the picture are named, up to NAMES of them, wherever a name covers nothing else
    names(list) {
      nameable = list;
      for (const s of named) s.n.style.display = "none";
    },
    // short: what a label says on a narrow pane
    labels(list, things = []) {
      const said = l => (tight && l.short) || l.text;
      labelsEl.replaceChildren(); leadsEl.replaceChildren(); drawn = things; lastLabels = list; named = [];
      tight = root.clientWidth > 0 && root.clientWidth < NARROW;
      pinned = list.map(l => {
        const style = { position: "absolute", left: "0", top: "0", whiteSpace: "nowrap", color: l.plate ? inkOn(l.plate) : l.color ? readable(l.color, t.bg, t.fg) : t.fg, textShadow: l.plate ? "none" : halo, font: `${l.strong ? "700 15px" : "12px"} system-ui, sans-serif`, willChange: "transform", background: l.plate || backing, borderRadius: "5px", padding: "1px 5px" };
        const n = l.run ? button(labelsEl, { label: said(l), title: l.title, run: l.run }, Object.assign(style, { minHeight: LABEL_MIN + "px", minWidth: LABEL_MIN + "px", padding: "3px 5px", border: "none", background: l.plate || backing, touchAction: "none" })) : make("div", style, labelsEl);
        if (!l.run) n.textContent = said(l);
        if (l.note) n.dataset.note = l.note;
        // to: the point of the scene it names. A line runs there while the name stands away from it
        const lead = l.to && make("div", { position: "absolute", left: "0", top: "0", height: "2px", background: l.plate || l.color || t.fg, transformOrigin: "0 50%", pointerEvents: "none", display: "none" });
        if (lead) { lead.className = "vgv-lead"; leadsEl.appendChild(lead); }
        return { l, n, lead, w: n.offsetWidth + 1, h: n.offsetHeight };   // offsetWidth drops the part of a pixel the text takes
      });
    },
    tip(text, x, y) {
      tipEl.style.display = text ? "block" : "none";
      if (text) { tipEl.textContent = text; css(tipEl, { left: Math.max(4, Math.min(root.clientWidth - 264, x + 14)) + "px", top: Math.max(4, y + 16) + "px" }); }
    },
    // the room the controls leave on the canvas: under the stat line and legend, over the first line or button at the bottom
    room(stage) {
      const o = origin(stage), H = stage.canvas.clientHeight, first = [...controlsEl.children].find(e => e.offsetHeight);
      const low = first && lastControls.at !== "centre" ? controlsEl.offsetTop + first.offsetTop - o.y : H;
      return { top: Math.max(0, headEl.offsetTop + headEl.offsetHeight - o.y), bottom: Math.min(H, low) };
    },
    // a drag or a wheel that starts on a name goes to the picture under it; a press that stays put is still the name's own
    through(canvas) {
      let from = null;
      const copy = (type, e) => new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: e.isPrimary, button: from.button, buttons: e.buttons, shiftKey: e.shiftKey, clientX: from.x, clientY: from.y });
      labelsEl.addEventListener("pointerdown", e => { from = { x: e.clientX, y: e.clientY, button: e.button, id: e.pointerId }; });
      labelsEl.addEventListener("pointermove", e => {
        if (!from || e.pointerId !== from.id || !e.buttons || Math.hypot(e.clientX - from.x, e.clientY - from.y) <= (e.pointerType === "touch" ? 10 : 3)) return;
        canvas.dispatchEvent(copy("pointerdown", e)); from = null;   // the picture takes the pointer, so the rest of the drag is its own
      });
      for (const end of ["pointerup", "pointercancel"]) labelsEl.addEventListener(end, () => { from = null; });
      labelsEl.addEventListener("wheel", e => { e.preventDefault(); canvas.dispatchEvent(new WheelEvent("wheel", e)); }, { passive: false });
    },
    // where on the canvas the pointer rests on a thing of the picture (null: on none)
    under(point) { held = point; },
    // away(note): that note is left out for now, and its name with it
    place(stage, away = () => false) {
      placed = { stage, away };
      fold();
      const W = root.clientWidth, H = root.clientHeight, taken = [];
      const o = origin(stage);
      const discs = new Map();   // id -> { x, y, r }: where each thing is drawn now, its ring included
      for (const d of drawn) { const p = project(stage, d.at); if (p) discs.set(d.id, { x: p.x + o.x, y: p.y + o.y, r: d.r * p.px + 2 }); }
      for (const [id, c] of ringed) if (!discs.has(id) || discs.get(id).r < c.r) discs.set(id, c);
      const over = (c, x, y, w, h) => x < c.x + c.r && x + w > c.x - c.r && y < c.y + c.r && y + h > c.y - c.r;
      const far = [];   // [name, how far its point is], for the fading below
      for (const { l, n, lead, w, h } of pinned) {
        // with a choice of spots: the one it has while that covers nothing (so it doesn't hop about as the view turns), else the first that does, else none
        const beside = s => {
          const p = project(stage, s), c = p && project(stage, s[3] || l.from); if (!c) return p;
          const far = Math.hypot(p.x - c.x, p.y - c.y) || 1;
          return { ...p, x: p.x + (p.x - c.x) / far * (w / 2 + 4), y: p.y + (p.y - c.y) / far * (h / 2 + 4) };
        };
        // room: how far it stays from every thing, so it isn't read as the name of one
        const free = room => s => { const p = beside(s); if (!p) return false; const x = p.x + o.x - w / 2, y = p.y + o.y - h / 2; return y > headEl.offsetTop + headEl.offsetHeight + 6 && y < H - 110 && x > 6 && x + w < W - 6 && ![...discs.values()].some(c => over({ ...c, r: c.r + room }, x, y, w, h)) && !taken.some(r => x < r[0] + r[2] && x + w > r[0] && y < r[1] + r[3] && y + h > r[1]); };
        const at = !l.spots ? l.at : l.spot && free(ROOM)(l.spot) ? l.spot : (l.spot = l.spots.find(free(ROOM)) || (l.spot && free(0)(l.spot) ? l.spot : l.spots.find(free(0))));
        const p = at && (l.spots ? beside(at) : project(stage, at));
        if (p) { p.x += o.x; p.y += o.y; }
        let show = !!p && !away(l.note) && p.x > -w && p.x < W + w && p.y > -h && p.y < H + h, x = 0, y = 0;
        if (show) {
          // centred on its point (or to its right, side: "right"), kept on the page and clear of the stat line and the buttons
          x = Math.max(6, Math.min(W - w - 6, l.side === "right" ? p.x + (l.dx || 0) : p.x - w / 2));
          const low = Math.max(34, headEl.offsetTop + headEl.offsetHeight + 6), fits = v => Math.max(low, Math.min(H - 110, v));
          y = fits(p.y + (l.dy || 0) - h / 2);
          // a note's name stands clear of its own thing and ring: over it, or under it where there's no room over it
          const c = l.note && discs.get(l.note);
          if (c && over(c, x, y, w, h)) {
            const above = c.y - c.r - h - 1, under = c.y + c.r + 1;
            if (l.side === "right") x = Math.max(6, Math.min(W - w - 6, c.x + c.r + 2)); else y = fits(above >= low && (l.dy || 0) <= 0 ? above : under);
          }
          const hit = () => taken.find(r => x < r[0] + r[2] && x + w > r[0] && y < r[1] + r[3] && y + h > r[1]);
          // where it would cover another name or another thing, the other sides of its own are tried: over, under, right, left
          const clear = () => !hit() && !drawn.some(d => discs.has(d.id) && over(discs.get(d.id), x, y, w, h));
          if (c && drawn.length && l.side !== "right" && !clear()) {
            const was = [x, y], mid = c.x - w / 2;
            const sides = [[mid, c.y - c.r - h - 1], [mid, c.y + c.r + 1], [c.x + c.r + 2, c.y - h / 2], [c.x - c.r - w - 2, c.y - h / 2]];
            if (!sides.some(([a, b]) => { x = Math.max(6, Math.min(W - w - 6, a)); y = fits(b); return clear(); })) [x, y] = was;
          }
          // a label that must be read (stack) moves below what it would cover, rather than going
          for (let tries = 0, r = hit(); l.stack && r && tries < pinned.length; tries++, r = hit()) y = r[1] + r[3] + 2;
          // judged on the whole pixels it is drawn at
          x = Math.round(x); y = Math.round(y);
          // a note's name goes while something solid stands before what it names; the picked one (strong) and one that must be read stay
          const thing = l.note && !l.strong && !l.stack && (l.to || at);
          show = !hit() && !(thing && stage.behind(thing, (drawn.find(d => d.id === l.note) || {}).r || 0.5, `name ${l.note}`));
        }
        n.style.display = show ? "" : "none";
        if (show) { n.style.transform = `translate(${x}px, ${y}px)`; taken.push([x, y, w, h]); if (!l.stack) far.push([n, p.depth]); }
        if (lead) {
          const e = show && project(stage, l.to), ex = e ? e.x + o.x : 0, ey = e ? e.y + o.y : 0, sx = Math.max(x, Math.min(x + w, ex)), sy = Math.max(y, Math.min(y + h, ey)), long = e ? Math.hypot(ex - sx, ey - sy) : 0;
          lead.style.display = long > LEAD_MIN ? "" : "none";
          if (long > LEAD_MIN) css(lead, { width: long.toFixed(1) + "px", transform: `translate(${sx.toFixed(1)}px, ${(sy - 1).toFixed(1)}px) rotate(${Math.atan2(ey - sy, ex - sx).toFixed(4)}rad)` });
        }
        // over the thing the pointer rests on, a name lets the press through to it
        if (l.run) n.style.pointerEvents = show && held && held.x + o.x >= x && held.x + o.x <= x + w && held.y + o.y >= y && held.y + o.y <= y + h ? "none" : "auto";
      }
      const near = Math.min(...far.map(f => f[1]));
      for (const [n, depth] of far) n.style.opacity = faded(depth, near).toFixed(2);
      // the zoomed-in names, after every other name has its room
      let used = 0;
      if (nameable.length && stage.zoom() >= NAME_ZOOM) {
        const low = headEl.offsetTop + headEl.offsetHeight + 6, mid = stage.aim(), found = [];
        for (const it of nameable) {
          if (away(it.id)) continue;
          const at = it.at(), p = project(stage, at);
          if (!p) continue;
          const x = p.x + o.x, y = p.y + o.y;
          if (x > 6 && x < W - 6 && y > low && y < H - 110) found.push({ it, at, x, y, off: Math.hypot(p.x - mid.x, p.y - mid.y) });
        }
        found.sort((a, b) => a.off - b.off);
        for (const f of found.slice(0, NAMES * 3)) {
          if (used >= NAMES) break;
          const s = named[used] || (named[used] = nameSlot());
          s.it = f.it;
          if (s.n.textContent !== f.it.title) { s.n.textContent = f.it.title; s.n.title = "Open " + f.it.title; }
          s.n.style.display = "";
          const w = s.n.offsetWidth + 1, h = s.n.offsetHeight, x = Math.round(Math.max(6, Math.min(W - w - 6, f.x - w / 2))), y = Math.round(f.y + 6);
          if (taken.some(r => x < r[0] + r[2] && x + w > r[0] && y < r[1] + r[3] && y + h > r[1]) || stage.behind(f.at, 0.5, "zoomed name")) continue;
          s.n.style.transform = `translate(${x}px, ${y}px)`;
          taken.push([x, y, w, h]);
          used++;
        }
      }
      for (let i = used; i < named.length; i++) named[i].n.style.display = "none";
    },
    dispose() { root.remove(); },
  };
  return frame;
}
