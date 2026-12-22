  // ---- the kit: the only code in HQ that makes a row, a heading, a filter, a fold, a dialog or an action button.
  // Screens combine these and nothing else (test_hq_kit.js), which is what keeps them alike.
  const ICON = {
    tasks: '<path d="M4 6h2M4 12h2M4 18h2"/><path d="M9 6h11M9 12h11M9 18h11"/>', folder: '<path d="M3 6h6l2 2h10v11H3z"/>',
    undo: '<path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 016 6"/>', redo: '<path d="M15 7l5 5-5 5"/><path d="M20 12H10a6 6 0 00-6 6"/>',
    journal: '<path d="M6 3h13v18H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M8 8h7M8 12h7"/>',
    past: '<path d="M4 6h16v14H4z"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    prev: '<path d="M3 12a9 9 0 109-9 9.7 9.7 0 00-6.7 2.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
  };
  const icon = k => `<svg class="vg-hq-ic" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k] || ""}</svg>`;
  const node = html => { const d = document.createElement("div"); d.innerHTML = html; return d.firstElementChild; };
  // ---- events: one listener per kind, on HQ itself. on(x, type, fn) keeps fn under a number written in x's data-on, not on
  // x: a redraw is morphed into the screen already showing (render in 70-frame.js), which copies attributes but not
  // handlers. So the row that stays on screen answers with the newest handler, once. fn(event, the element it is on);
  // the walk goes from the target out to HQ, like bubbling, and stops where a handler stops the event.
  const handlers = new Map(); let handlerN = 0;
  function on(x, type, fn) {
    let n = x.getAttribute("data-on");
    if (!n || !handlers.has(n)) { n = String(++handlerN); x.setAttribute("data-on", n); handlers.set(n, {}); }
    handlers.get(n)[type] = fn; return x;
  }
  const handlerOf = (x, type) => { const h = x && handlers.get(x.getAttribute("data-on")); return h && h[type]; };
  function dispatch(e) {
    const first = e.target && e.target.closest ? e.target.closest("[data-on]") : null;
    // toggle does not bubble: only the fold that opened answers it
    for (let x = first; x && el.contains(x); x = e.type === "toggle" ? null : x.parentElement && x.parentElement.closest("[data-on]")) {
      const fn = handlerOf(x, e.type); if (fn) { fn(e, x); if (e.cancelBubble) break; }
    }
  }
  ["click", "keydown", "change", "input", "pointerdown", "mouseover", "focusin", "focusout"].forEach(t => el.addEventListener(t, dispatch));
  el.addEventListener("toggle", dispatch, true);
  // handlers of elements no longer in HQ are let go after each redraw (render), so the list stays the size of the screen
  function forgetHandlers(before) {
    const live = new Set([...el.querySelectorAll("[data-on]")].map(x => x.getAttribute("data-on"))); live.add(el.getAttribute("data-on"));
    for (const n of handlers.keys()) if ((isNaN(+n) || +n <= before) && !live.has(n)) handlers.delete(n);
  }
  // an element with a key keeps the same data-on from one redraw to the next (its id), so a redraw rewrites no attribute
  function rename(x, name) {
    const n = x.getAttribute("data-on"); if (!n || n === name || !handlers.has(n)) return;
    handlers.set(name, handlers.get(n)); handlers.delete(n); x.setAttribute("data-on", name);
  }
  function button(label, run, o = {}) {
    const b = node(`<button type="button" class="${o.link ? "vg-hq-link" : "vg-hq-btn"}${o.primary ? " is-primary" : ""}${o.on ? " is-on" : ""}"${o.on !== undefined ? ` aria-pressed="${!!o.on}"` : ""}${o.key ? ` data-key="${esc(o.key)}"` : ""}>${esc(label)}</button>`);
    return on(b, "click", e => { e.stopPropagation(); run(e); });
  }
  const heading = (text, count) => node(`<h2 class="vg-hq-h2">${esc(text)}${count === undefined ? "" : ` <small>${count}</small>`}</h2>`);
  // a small coloured circle with one character centred in it. tone: plain, warn, danger
  const badge = (glyph, tone) => `<i class="vg-hq-badge is-${tone}" aria-hidden="true">${esc(glyph)}</i>`;
  // how far along something is, the same bar wherever it shows
  const progress = (done, total) => node(`<span class="vg-hq-progress" role="progressbar" aria-label="Todos done" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}"><i style="width:${total ? Math.round((100 * done) / total) : 0}%"></i></span>`);
  // a bar under a day button, as long as its share of the busiest day (hq.css draws it from --w)
  const share = (b, n, most) => b.style.setProperty("--w", `${Math.round((n / most) * 100)}%`);
  const title = (name, sub) => node(`<div class="vg-hq-title"><h1>${esc(name)}</h1><p>${esc(sub)}</p></div>`);
  const empty = (text, next) => { const d = node(`<div class="vg-hq-empty">${esc(text)}</div>`); if (next) d.append(button(next[0], next[1], { link: true, key: "next" })); return d; };
  // a thin bar filled to a share of one, with what it measures beside it
  const meter = (share, label) => node(`<div class="vg-hq-dayline"><i style="--w:${Math.round(Math.min(1, Math.max(0, share)) * 100)}%"></i><span>${esc(label)}</span></div>`);
  const stillMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  // a finished headline travels to the link to what is done, so you see where it went
  function fly(title, then) {
    const total = el.querySelector('[data-key="donetoday"]');
    if (!title || !total || !title.animate || stillMotion()) return then();
    const from = title.getBoundingClientRect(), to = total.getBoundingClientRect(), base = el.getBoundingClientRect();
    const copy = node(`<div class="vg-hq-flyer" aria-hidden="true">${esc(title.textContent)}</div>`);
    Object.assign(copy.style, { left: `${from.left - base.left}px`, top: `${from.top - base.top}px`, width: `${from.width}px` });
    el.append(copy); title.style.visibility = "hidden";
    copy.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${to.left - from.left}px,${to.top - from.top}px) scale(.08)`, opacity: .15 }], { duration: 480, easing: "cubic-bezier(.55,-.15,.3,1)", fill: "forwards" });
    setTimeout(() => { copy.remove(); then(); }, 460);
  }
  const chip = area => (area ? `<span class="vg-hq-chip">${esc(area)}</span>` : "");
  // a long task line: the part before the first stop is the title, the rest is detail
  const split = text => { const words = String(text).replace(/^(Security advisory|Dependabot weekly):\s*/, "").replace(/(^|\s)[~.]?\/(?:[^\/\n]+\/)+([^\/\n]+?)\.md\b/g, "$1$2"), m = words.match(/^(.{12,72}?)(?:[.;:] | - | — )(.+)$/); return m ? [m[1], m[2]] : [words, ""]; };
  // someone else's headline is shown whole; our own long lines are a title and the rest
  const nameOf = item => (item.kind === "news" || item.kind === "project" ? [item.title, ""] : split(item.title));
  function filters(list) { const bar = node('<div class="vg-hq-filters"></div>'); list.forEach(([label, on, run]) => bar.append(button(label, run, { on, key: `filter|${label.replace(/ \d+$/, "")}` }))); return bar; }
  // things to do about a list, apart from the filters that narrow it
  const tools = (...buttons) => { const bar = node('<div class="vg-hq-tools"></div>'); bar.append(...buttons.filter(Boolean)); return bar; };
  function fold(key, label, rows) {
    const d = node(VGParts.more({ label, body: "", open: folds.has(key), cls: "vg-hq-fold" }));
    d.querySelector("summary").dataset.key = key;
    on(d, "toggle", (e, me) => (me.open ? folds.add(key) : folds.delete(key)));
    d.lastElementChild.append(...rows);
    return d;
  }
  // a grid of buttons the arrow keys walk: left and right one step, up and down one row. keys: the buttons' data-key in order
  // current: the one button Tab stops on, so Tab moves past the grid instead of through every button
  function arrowGrid(box, keys, across, current) {
    const all = at => [...at.querySelectorAll("[data-key]")].filter(x => keys.includes(x.dataset.key));
    if (current) all(box).forEach(b => { b.tabIndex = b.dataset.key === current ? 0 : -1; });
    on(box, "keydown", (e, box) => {
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -across, ArrowDown: across }[e.key], at = e.target.closest("[data-key]");
      if (!step || !at || !keys.includes(at.dataset.key)) return;
      e.preventDefault(); e.stopPropagation();
      const to = keys[keys.indexOf(at.dataset.key) + step], b = to && [...box.querySelectorAll("[data-key]")].find(x => x.dataset.key === to);
      if (b) { all(box).forEach(x => { x.tabIndex = x === b ? 0 : -1; }); b.focus(); }
    });
    return box;
  }
  // side by side where there is room, stacked where there is not
  function columns(list) {
    const box = node('<div class="vg-hq-columns"></div>');
    list.forEach(([name, items]) => { const c = node("<section></section>"); c.append(heading(name, items.filter(x => x.classList.contains("vg-hq-item")).length + items.reduce((n, x) => n + (x.matches("details") ? x.querySelectorAll(".vg-hq-item").length : 0), 0)), ...(items.length ? items : [empty("Nothing here. ", ["Add a task", openAdd])])); box.append(c); });
    return box;
  }
  // options: [value, name] pairs, or [group name, [[value, name] ...]] for a labelled group
  function picker(label, options, value, pick) {
    const opt = ([k, name]) => `<option value="${k}"${k === value ? " selected" : ""}>${esc(name)}</option>`;
    const s = node(`<select class="vg-hq-input vg-hq-picker" data-key="${esc(label)}" aria-label="${esc(label)}">${options.map(o => (Array.isArray(o[1]) ? `<optgroup label="${esc(o[0])}">${o[1].map(opt).join("")}</optgroup>` : opt(o))).join("")}</select>`);
    on(s, "change", e => pick(e.target.value));
    return s;
  }
  const labelled = s => { const l = node(`<label class="vg-hq-labelled"><small>${esc(s.dataset.key)}</small></label>`); l.append(s); return l; };
  // ---- drag a row onto a place, with a mouse. Pointer events, not the browser's drag and drop. Nothing shows until a
  // drag starts; a finger scrolls as usual and uses the row's actions instead.
  const zone = (box, drop) => { box.classList.add("vg-hq-zone"); return on(box, "vgdrop", drop); };
  function movable(r, item) {
    return on(r, "pointerdown", (down, r) => {
      if (down.button || down.pointerType !== "mouse" || down.target.closest("button") || !el.querySelector(".vg-hq-zone")) return;
      let ghost = null, over = null;
      const aim = z => { if (over) over.classList.remove("is-over"); over = z; if (z) z.classList.add("is-over"); };
      const move = e => {
        if (!ghost && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 6) return;
        if (!ghost) { ghost = node('<div class="vg-hq-ghost"></div>'); ghost.textContent = split(item.title)[0]; el.append(ghost); el.classList.add("is-dragging"); }
        const at = el.getBoundingClientRect(); ghost.style.left = `${e.clientX - at.left + 12}px`; ghost.style.top = `${e.clientY - at.top + 8}px`;
        const hit = el.ownerDocument.elementFromPoint(e.clientX, e.clientY); aim(hit && hit.closest(".vg-hq-zone"));
        const m = el.querySelector(".vg-hq-main"), b = m.getBoundingClientRect(); if (e.clientY > b.bottom - 40) m.scrollTop += 14; else if (e.clientY < b.top + 40) m.scrollTop -= 14;
      };
      const stop = () => {
        window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", stop); window.removeEventListener("keydown", esc_, true);
        if (!ghost) return;
        ghost.remove(); el.classList.remove("is-dragging"); aim(null);
        const eat = e => { e.stopPropagation(); e.preventDefault(); };   // the release is not also a click on the row
        window.addEventListener("click", eat, true); setTimeout(() => window.removeEventListener("click", eat, true), 0);
      };
      const up = () => { const to = over; stop(); if (to && !to.contains(r)) handlerOf(to, "vgdrop")(item); };
      const esc_ = e => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); stop(); } };
      window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", stop); window.addEventListener("keydown", esc_, true);
    });
  }
  // one row for everything. o: sub, right, pill, tick (a task's circle), action [label, run], chip, whole (the line unsplit)
  function row(item, o = {}) {
    const [head, rest] = o.whole ? [item.title, ""] : nameOf(item), sub = o.sub === undefined ? rest : o.sub;
    const r = node(`<div class="vg-hq-item${sel && sel.key === item.key ? " is-sel" : ""}${item.kind === "done" ? " is-done" : ""}" role="button" tabindex="0" aria-expanded="${!!(sel && sel.key === item.key)}" data-key="${esc(item.key)}" aria-label="${esc([head, sub, o.pill, o.right].filter(Boolean).join(", "))}">
      ${o.tick ? `<button type="button" class="vg-hq-tick" aria-label="Done: ${esc(head)}"></button>` : ""}
      <span class="vg-hq-text"><span class="vg-hq-a">${esc(head)}</span>${sub ? `<span class="vg-hq-b">${esc(sub)}</span>` : ""}</span>
      ${o.pill ? `<span class="vg-hq-pill is-${esc(o.pill.split(/[ -]/)[0])}">${esc(o.pill)}</span>` : ""}${o.chip ? chip(areaOf(item)) : ""}${o.right ? `<em>${esc(o.right)}</em>` : ""}</div>`);
    // the row says what it is to a screen reader; without this Obsidian also pops that text up over the next rows.
    // The buttons inside it keep their tooltips
    on(r, "mouseover", (e, r) => { if (e.target.closest("[aria-label]") === r) e.stopPropagation(); });
    if (o.tick) on(r.querySelector(".vg-hq-tick"), "click", e => { e.stopPropagation(); o.tick(); });
    if (o.action) r.append(button(o.action[0], o.action[1], { primary: o.first, key: `${item.key}|${o.action[0]}` }));
    const cancel = cancelFor(item);
    if (cancel) { const x = button("✕", cancel, { key: `${item.key}|cancel` }); x.classList.add("vg-hq-cancel"); x.title = "Cancel task"; x.setAttribute("aria-label", `Cancel: ${head}`); r.append(x); }
    on(r, "click", o.open || (() => select(sel && sel.key === item.key ? null : item)));
    on(r, "keydown", (e, r) => { if (e.target === r && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); r.click(); } });
    return r;
  }
  // every dialog: modal, Tab stays inside, Escape closes, and the focus goes back where it was
  function openDialog(label, body, first) {
    const back = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.key : "";
    const box = node(`<div class="vg-hq-dialog" role="dialog" aria-modal="true" aria-label="${esc(label)}"><div class="vg-hq-card"><b></b></div></div>`);
    box.querySelector("b").textContent = label; box.firstElementChild.append(...body);
    const close = () => { box.remove(); refocus(back); if (box.onclosed) box.onclosed(); };
    on(box, "keydown", e => {
      e.stopPropagation();
      if (e.key === "Escape") { e.preventDefault(); close(); }
      if (e.key === "z" && !e.target.matches("input, textarea")) { const u = toastEl.querySelector("[data-undo]"); if (u && !toastEl.hidden) { e.preventDefault(); u.click(); } }
      if (e.key !== "Tab") return;
      const f = [...box.querySelectorAll('button:not([disabled]), input, [tabindex="0"]')]; if (!f.length) return;
      const a = f[0], z = f[f.length - 1], at = document.activeElement;
      if (e.shiftKey && at === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && at === z) { e.preventDefault(); a.focus(); }
    });
    el.appendChild(box); (first || box.querySelector("input, button") || box).focus();
    return { box, close };
  }
  const footer = (...buttons) => { const f = node('<div class="vg-hq-end"></div>'); f.append(...buttons); return f; };
  const field = (placeholder, value) => { const i = node(`<input class="vg-hq-input" placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}">`); i.value = value || ""; return i; };
  // a yes/no, or a line of text (resolves the text, or null)
  function dialog(label, text, ok, placeholder, value, skip, check) {
    return new Promise(resolve => {
      let answer = placeholder ? null : false;
      const input = placeholder ? field(placeholder, value) : null;
      const wrong = node('<p role="alert"></p>');
      const yes = button(ok || "OK", () => { const said = input ? input.value.trim() : true, why = input && said && check ? check(said) : "";
        if (why) { wrong.textContent = why; input.focus(); return; } answer = said; d.close(); }, { primary: true });
      const d = openDialog(label, [node(`<p>${esc(text)}</p>`), ...(input ? [input] : []), ...(check ? [wrong] : []), footer(button(skip ? "Stop" : "Cancel", () => d.close()), ...(skip ? [button("Skip", () => { answer = undefined; d.close(); })] : []), yes)], input || yes);
      if (input) input.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); yes.click(); } };
      d.box.onclosed = () => resolve(answer);
    });
  }
  // a short list with a filter on top: Enter takes the first one showing. Resolves the value, or null.
  function chooseFrom(label, placeholder, options) {
    return new Promise(resolve => {
      let answer = null;
      const input = field(placeholder), list = node('<div class="vg-hq-choices"></div>');
      const draw = () => { const q = input.value.toLowerCase(); list.replaceChildren(...options.filter(o => o.label.toLowerCase().includes(q)).slice(0, 8).map(o => button(o.label, () => { answer = o.value; d.close(); }, { link: true })));
        if (!list.children.length) list.append(empty("Nothing matches. ", ["Clear the filter", () => { input.value = ""; draw(); input.focus(); }])); };
      const d = openDialog(label, [input, list, footer(button("Cancel", () => d.close()))], input);
      input.oninput = draw; input.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); const b = list.querySelector("button"); if (b) b.click(); } };
      d.box.onclosed = () => resolve(answer); draw();
    });
  }
