  // ---- the kit: the only code in HQ that makes a row, a heading, a filter, a fold, a dialog or an action button.
  // Screens combine these and nothing else (test_hq_kit.js), which is what keeps them alike.
  const ICON = {
    tasks: '<path d="M4 6h2M4 12h2M4 18h2"/><path d="M9 6h11M9 12h11M9 18h11"/>', folder: '<path d="M3 6h6l2 2h10v11H3z"/>',
    prev: '<path d="M3 12a9 9 0 109-9 9.7 9.7 0 00-6.7 2.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
  };
  const icon = k => `<svg class="vg-hq-ic" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k] || ""}</svg>`;
  const node = html => { const d = document.createElement("div"); d.innerHTML = html; return d.firstElementChild; };
  function button(label, run, o = {}) {
    const b = node(`<button type="button" class="${o.link ? "vg-hq-link" : "vg-hq-btn"}${o.primary ? " is-primary" : ""}${o.on ? " is-on" : ""}"${o.on !== undefined ? ` aria-pressed="${!!o.on}"` : ""}${o.key ? ` data-key="${esc(o.key)}"` : ""}>${esc(label)}</button>`);
    b.onclick = e => { e.stopPropagation(); run(e); };
    return b;
  }
  const heading = (text, count) => node(`<h2 class="vg-hq-h2">${esc(text)}${count === undefined ? "" : ` <small>${count}</small>`}</h2>`);
  const title = (name, sub) => node(`<div class="vg-hq-title"><h1>${esc(name)}</h1><p>${esc(sub)}</p></div>`);
  const empty = (text, next) => { const d = node(`<div class="vg-hq-empty">${esc(text)}</div>`); if (next) d.append(button(next[0], next[1], { link: true, key: "next" })); return d; };
  const chip = area => (area ? `<span class="vg-hq-chip">${esc(area)}</span>` : "");
  // a long task line: the part before the first stop is the title, the rest is detail
  const split = text => { const m = String(text).replace(/^(Security advisory|Dependabot weekly):\s*/, "").match(/^(.{12,72}?)(?:[.;:] | - | — )(.+)$/); return m ? [m[1], m[2]] : [String(text), ""]; };
  function filters(list) { const bar = node('<div class="vg-hq-filters"></div>'); list.forEach(([label, on, run]) => bar.append(button(label, run, { on }))); return bar; }
  function fold(key, label, rows) {
    const d = node(VGParts.more({ label, body: "", open: folds.has(key), cls: "vg-hq-fold" }));
    d.querySelector("summary").dataset.key = key;
    d.ontoggle = () => (d.open ? folds.add(key) : folds.delete(key));
    d.lastElementChild.append(...rows);
    return d;
  }
  // one row for everything. o: sub, right, pill, tick (a task's circle), action [label, run], chip
  function row(item, o = {}) {
    const [head, rest] = split(item.title), sub = o.sub === undefined ? rest : o.sub;
    const r = node(`<div class="vg-hq-item${sel && sel.key === item.key ? " is-sel" : ""}" role="button" tabindex="0" aria-expanded="${!!(sel && sel.key === item.key)}" data-key="${esc(item.key)}">
      ${o.tick ? `<button type="button" class="vg-hq-tick" aria-label="Done: ${esc(head)}"></button>` : ""}
      <span class="vg-hq-text"><span class="vg-hq-a">${esc(head)}</span>${sub ? `<span class="vg-hq-b">${esc(sub)}</span>` : ""}</span>
      ${o.pill ? `<span class="vg-hq-pill is-${esc(o.pill.split(/[ -]/)[0])}">${esc(o.pill)}</span>` : ""}${o.chip ? chip(areaOf(item)) : ""}${o.right ? `<em>${esc(o.right)}</em>` : ""}</div>`);
    if (o.tick) r.querySelector(".vg-hq-tick").onclick = e => { e.stopPropagation(); o.tick(); };
    if (o.action) r.append(button(o.action[0], o.action[1], { key: `${item.key}|${o.action[0]}` }));
    r.onclick = () => select(sel && sel.key === item.key ? null : item);
    r.onkeydown = e => { if (e.target === r && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); r.click(); } };
    return r;
  }
  // every dialog: modal, Tab stays inside, Escape closes, and the focus goes back where it was
  function openDialog(label, body, first) {
    const back = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.key : "";
    const box = node(`<div class="vg-hq-dialog" role="dialog" aria-modal="true" aria-label="${esc(label)}"><div class="vg-hq-card"><b></b></div></div>`);
    box.querySelector("b").textContent = label; box.firstElementChild.append(...body);
    const close = () => { box.remove(); refocus(back); if (box.onclosed) box.onclosed(); };
    box.addEventListener("keydown", e => {
      e.stopPropagation();
      if (e.key === "Escape") { e.preventDefault(); close(); }
      if (e.key !== "Tab") return;
      const f = [...box.querySelectorAll("button:not([disabled]), input")]; if (!f.length) return;
      const a = f[0], z = f[f.length - 1], at = document.activeElement;
      if (e.shiftKey && at === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && at === z) { e.preventDefault(); a.focus(); }
    });
    el.appendChild(box); (first || box.querySelector("input, button") || box).focus();
    return { box, close };
  }
  const footer = (...buttons) => { const f = node('<div class="vg-hq-end"></div>'); f.append(...buttons); return f; };
  const field = (placeholder, value) => { const i = node(`<input class="vg-hq-input" placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}">`); i.value = value || ""; return i; };
  // a yes/no, or a line of text (resolves the text, or null)
  function dialog(label, text, ok, placeholder, value) {
    return new Promise(resolve => {
      let answer = placeholder ? null : false;
      const input = placeholder ? field(placeholder, value) : null;
      const yes = button(ok || "OK", () => { answer = input ? input.value.trim() : true; d.close(); }, { primary: true });
      const d = openDialog(label, [node(`<p>${esc(text)}</p>`), ...(input ? [input] : []), footer(button("Cancel", () => d.close()), yes)], input || yes);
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
