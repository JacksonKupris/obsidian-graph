  // ---- colour themes: the shared list (VGShared.PALETTES) swaps the variables hq.css reads. Chosen under "Customise"
  // on every screen, with Today's layout.
  let hqPalette = opts.palette || "obsidian";
  const paletteNow = () => VGShared.paletteOf(hqPalette);
  // HQ's page colour (the shared list: VGShared.PAPERS); "theme" follows the shared colour theme
  const PAPERS = VGShared.PAPERS;
  let paper = VGShared.paperOf(opts.paper, opts.palette);
  // the person's colour edits, one map for every theme (VGShared.saveEdits); the plugin keeps it and puts the same edits on all of Obsidian
  let edits = opts.edits || {};
  const themeNow = () => VGShared.themeOf(paper, hqPalette);
  // what the theme's colours are applied with: a paper's own CSS (its palette is Obsidian's), or the colour theme
  const paletteFor = () => (paper !== "theme" ? "obsidian" : hqPalette);
  function setPaper(p) { paper = p; if (opts.onPaper) opts.onPaper(p); render(); }
  // the one place HQ's colours go on: the paper or colour theme, then that theme's edits (c: edits to show instead, while editing)
  const applyPalette = c => {
    const own = paper !== "theme";
    if (own) el.dataset.paper = paper; else delete el.dataset.paper;
    VGShared.applyPalette(el, paletteFor(), c || VGShared.editsOf(edits, themeNow()));
  };
  // one plain list: Obsidian's own colours, the page colours, then the colour themes. Any pick is the look of HQ and all of Obsidian.
  const themeList = () => [...VGShared.PALETTES.filter(p => p[0] === "obsidian").map(([k]) => [k, "Obsidian's own"]), ...PAPERS.filter(p => p[0] !== "theme"), ...VGShared.PALETTES.filter(p => p[0] !== "obsidian")];
  function customise() {
    const colour = picker("Theme", themeList().map(([k, n]) => [k, VGShared.isEdited(edits, k) ? `${n} (edited)` : n]), themeNow(), setColour); colour.dataset.palette = "";
    const edit = button("Edit colours", openColourEditor, { link: true, key: "editcolors" }); edit.dataset.editcolors = "";
    const box = fold("custom", "Customise", [...(cur === "today" ? [labelled(picker("Layout", LAYOUTS, layout, setLayout))] : []), labelled(colour), edit, ...worldSwitches()]);
    box.classList.add("vg-hq-custom");
    // a menu you have tabbed or clicked away from closes
    on(box, "focusout", (e, box) => { if (e.relatedTarget && !box.contains(e.relatedTarget)) { box.open = false; folds.delete("custom"); } });
    return box;
  }
  function setColour(k) {
    if (PAPERS.some(p => p[0] === k)) return setPaper(k);
    setPalette(k);
    if (paper !== "theme") setPaper("theme"); else render();
  }
  function setPalette(p) {
    if (!VGShared.PALETTES.some(x => x[0] === p) && !VGShared.customOf(p)) return;
    p = VGShared.paletteChoice(paletteNow(), p); if (p === paletteNow()) return;
    hqPalette = p; if (opts.onPalette) opts.onPalette(p);
    applyPalette();
  }
  // a colour set's name, from its accent's hue and how dark its page is: "Dark teal"
  const HUES = [[15, "red"], [40, "orange"], [65, "amber"], [160, "green"], [200, "teal"], [250, "blue"], [290, "violet"], [335, "pink"], [361, "red"]];
  const setName = set => { const h = VGShared.hueOfHex(set[3]), dark = VGShared.contrast(set[0], "#ffffff") > VGShared.contrast(set[0], "#000000");
    return `${dark ? "Dark" : "Light"} ${HUES.find(([to]) => h < to)[1]}`; };
  // Edit colours, for the theme that is on: a swatch per colour with what it colours, a small HQ card to see them on, each readable pairing
  // in words with its fix, and named ideas to point at and pick. The edits preview on HQ; Save keeps them (VGShared.saveEdits refuses while a
  // changed colour is hard to read), Cancel or Escape puts the saved ones back, Reset to default goes back to the theme's own colours.
  // Custom keeps all of its colours in its own value ("custom:..."), so there Save sends that value, as it always has.
  function openColourEditor() {
    if (el.querySelector(".vg-hq-colours")) return;
    const theme = themeNow(), custom = theme === "custom", name = (themeList().find(t => t[0] === theme.replace(/-light$/, "")) || [theme, theme])[1];
    // the colour variables as they are now: the dialog keeps them, so it stays readable while HQ behind it and the small card show the edit
    const COLOUR_VAR = /^--(hq|background|text|interactive|color|vg)-/, varsOf = () => { const s = getComputedStyle(el); return [...s].filter(k => COLOUR_VAR.test(k)).map(k => [k, s.getPropertyValue(k)]); };
    const keep = varsOf();
    VGShared.applyPalette(el, paletteFor());   // the theme's own colours, read with no edits on
    const base = custom ? { cols: VGShared.CUSTOM_DEFAULT.slice() } : VGShared.themeBase(el, paletteFor());
    let cols = custom ? VGShared.customOf(hqPalette) : VGShared.withEdits(base, VGShared.editsOf(edits, theme)), baseHue = null, saved = false;
    const slots = VGShared.EDIT_SLOTS.slice(0, base.cols.length);
    const body = node(`<div class="vg-hq-colourbody"><p class="vg-hq-colourfor">${custom ? "Custom." : `${esc(name)}. Changes apply to this theme only.`}</p>
      <div class="vg-hq-colourpreview" aria-hidden="true"><div><b>Today</b><span>3 tasks open, 1 due today</span>
        <p><i class="is-good">Done</i><i class="is-warn">Due soon</i><i class="is-bad">Overdue</i><u>A linked note</u></p><em>Open</em></div></div>
      <div class="vg-hq-colourgrid">${slots.map(([, n, what], i) => `<label class="vg-hq-swatch"><input type="color" data-colour="${i}" value="${cols[i]}"><span><b>${esc(n)}</b><small>${esc(what)}</small></span></label>`).join("")}</div>
      <ul class="vg-hq-colourchecks" aria-live="polite"></ul>
      <div class="vg-hq-colourideas" role="group" aria-label="Ideas"><b>Ideas</b><div class="vg-hq-ideasets"></div><div class="vg-hq-ideatools"><label class="vg-hq-colourbase">Ideas from a colour <input type="color" data-colour-base value="${cols[3]}"></label></div></div></div>`);
    const list = body.querySelector(".vg-hq-colourchecks"), sets = body.querySelector(".vg-hq-ideasets");
    const fill = () => body.querySelectorAll("[data-colour]").forEach((x, i) => { x.value = cols[i]; });
    const isDark = () => VGShared.contrast(cols[0], "#ffffff") > VGShared.contrast(cols[0], "#000000");
    // c on HQ, without saving: a custom value, or the theme with c as its edits
    const card = body.querySelector(".vg-hq-colourpreview");
    const show = c => { if (custom) VGShared.applyPalette(el, VGShared.customKey(c)); else applyPalette(VGShared.editsFrom(base, c)); for (const [k, v] of varsOf()) card.style.setProperty(k, v);
      VGShared.SLOT_VARS.forEach((k, i) => card.style.setProperty(k, c[i])); };   // a colour the page doesn't set (the test page has no status colours) shows as its swatch
    const stops = () => (custom ? VGShared.customChecks(cols).filter(r => !r.ok) : VGShared.blocking(base, cols));
    const tool = (label, mark, go, o) => { const b = button(label, go, o); b.dataset[mark] = ""; return b; };
    const preview = () => {
      show(cols); const rows = VGShared.customChecks(cols, base.glow), stop = stops();
      list.replaceChildren(...rows.map(r => {
        const li = node(`<li class="${r.ok ? "is-ok" : "is-bad"}"><b aria-hidden="true">${r.ok ? "✓" : "✗"}</b> <span>${esc(r.what)}: ${r.ok ? "easy to read" : `hard to read (${r.ratio.toFixed(1)}:1, needs 4.5:1)`}</span></li>`);
        const fix = !r.ok && VGShared.fixFor(cols, base.glow, r.what);
        if (fix) li.append(tool(`Make ${slots[fix.slot][1].toLowerCase()}${fix.slot >= 4 && fix.slot < 8 ? " colour" : ""} ${fix.lighter ? "lighter" : "darker"}`, "colourFix", () => { cols = cols.map((c, j) => (j === fix.slot ? fix.colour : c)); fill(); preview(); }, { link: true, key: `fix|${r.what}` }));
        return li; }));
      if (stop.length) list.append(node(`<li class="is-note">${custom ? "Save is off until every line has a tick." : "Save is off until every colour you changed is easy to read."}</li>`));
      save.disabled = stop.length > 0;
    };
    // pointing away from an idea (anywhere else in the dialog) or leaving it by keyboard shows the colours being edited again
    let trying = false; const back = () => { if (trying) { trying = false; show(cols); } };
    // six named sets; pointing at one shows it on HQ, picking one fills the colours (Glass keeps its glow and backdrop)
    const ideas = () => sets.replaceChildren(...[true, true, true, false, false, false].map((dark, n) => {
      const set = VGShared.suggestPalette(Math.floor(Math.random() * 4294967296), dark, baseHue === null ? undefined : baseHue), full = [...set, ...cols.slice(8)];
      const b = button("", () => { cols = full.slice(); fill(); preview(); }, { key: `idea|${n}` });
      b.dataset.colourIdea = ""; b.setAttribute("aria-label", setName(set));
      const dots = node('<span class="vg-hq-ideadots"></span>'); for (const i of [0, 1, 3, 7]) { const s = node("<i></i>"); s.style.setProperty("--c", set[i]); dots.append(s); }
      b.append(dots, node(`<small>${esc(setName(set))}</small>`));
      const point = e => { e.stopPropagation(); trying = true; show(full); };
      return on(on(on(b, "mouseover", point), "focusin", point), "focusout", back);
    }));
    const suggest = () => { cols = [...VGShared.suggestPalette(Math.floor(Math.random() * 4294967296), isDark(), baseHue === null ? undefined : baseHue), ...cols.slice(8)]; fill(); preview(); ideas(); };
    body.querySelector(".vg-hq-ideatools").prepend(tool("Suggest colours", "colourSuggest", suggest));
    const save = tool("Save", "colourSave", () => {
      if (stops().length) return;
      if (custom) { const next = VGShared.customKey(cols), was = hqPalette; hqPalette = next; if (next !== was && opts.onPalette) opts.onPalette(next); }
      else { const next = VGShared.saveEdits(edits, theme, base, cols); if (!next) return; edits = next; if (opts.onEdits) opts.onEdits(next); }
      saved = true; d.close(); render(); }, { primary: true });
    const reset = tool("Reset to default", "colourReset", () => { cols = base.cols.slice(); fill(); preview(); });
    const d = openDialog("Edit colours", [body, footer(reset, tool("Cancel", "colourCancel", () => d.close()), save)], body.querySelector("input"));
    d.box.classList.add("vg-hq-colours"); for (const [k, v] of keep) d.box.style.setProperty(k, v);
    d.box.onclosed = () => { if (!saved) applyPalette(); };
    on(body, "mouseover", back);
    on(body, "input", e => {
      if (e.target.dataset.colourBase != null) { baseHue = VGShared.hueOfHex(e.target.value); return suggest(); }
      const i = e.target.dataset.colour; if (i == null) return;
      cols = cols.map((c, j) => (j === +i ? e.target.value.toLowerCase() : c)); preview();
    });
    ideas(); preview();
  }
