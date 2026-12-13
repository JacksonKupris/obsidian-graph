  // ---- colour themes: the shared list (VGShared.PALETTES) swaps the variables hq.css reads. Chosen under "Customise"
  // on every screen, with Today's layout.
  let hqPalette = opts.palette || "obsidian";
  const paletteNow = () => VGShared.paletteOf(hqPalette);
  // HQ's page colour (the shared list: VGShared.PAPERS); "theme" follows the shared colour theme
  const PAPERS = VGShared.PAPERS;
  let paper = VGShared.paperOf(opts.paper, opts.palette);
  function setPaper(p) { paper = p; if (opts.onPaper) opts.onPaper(p); render(); }
  const applyPalette = () => {
    const own = paper !== "theme";
    if (own) el.dataset.paper = paper; else delete el.dataset.paper;
    VGShared.applyPalette(el, own ? "obsidian" : hqPalette);
  };
  function customise() {
    // one menu: a paper colour, or a colour theme (which is "My colour theme" with that theme)
    const themeKey = VGShared.PALETTES.find(p => VGShared.paletteIs(paletteNow(), p[0]))[0];
    const colour = picker("Colour", [["Paper colours", PAPERS.filter(p => p[0] !== "theme")], ["Colour themes", VGShared.PALETTES]], paper === "theme" ? themeKey : paper, setColour); colour.dataset.palette = "";
    const edit = button("Edit colours", openColourEditor, { link: true, key: "editcolors" }); edit.dataset.editcolors = "";
    const box = fold("custom", "Customise", [...(cur === "today" ? [labelled(picker("Layout", LAYOUTS, layout, setLayout))] : []), labelled(colour), ...(paper === "theme" ? [edit] : []), ...appSwitches(), ...worldSwitches()]);
    box.classList.add("vg-hq-custom");
    // a menu you have tabbed or clicked away from closes
    box.addEventListener("focusout", e => { if (e.relatedTarget && !box.contains(e.relatedTarget)) { box.open = false; folds.delete("custom"); } });
    return box;
  }
  // the host's own theme controls (opts.appTheme, from the plugin): Obsidian's installed themes, and HQ's colour on all of Obsidian
  function appSwitches() {
    const a = opts.appTheme; if (!a) return [];
    const themes = a.themes(), out = [];
    if (themes.length) out.push(labelled(picker("Obsidian theme", [["", "Default"], ...themes.map(t => [t, t])], a.current(), t => Promise.resolve(a.choose(t)).then(render))));
    out.push(button("Use for all of Obsidian", () => { a.setOn(!a.on()); render(); }, { on: a.on(), key: "appwide" }));
    return out;
  }
  function setColour(k) {
    if (/^glass/.test(k) && opts.appTheme && !opts.appTheme.on()) opts.appTheme.setOn(true);   // Glass is made for the whole app (Jackson 2026-12-12)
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
  // four to eight pickers, each readable pairing listed live (VGShared.customChecks), previewed on the page. Save only while
  // every pairing passes; Escape or Cancel puts the saved colours back.
  function openColourEditor() {
    if (el.querySelector(".vg-hq-colours")) return;
    const was = paletteNow(); let baseHue = null, saved = false, cols = VGShared.customOf(was) || VGShared.liveColours(el) || VGShared.CUSTOM_DEFAULT.slice();
    const body = node(`<div class="vg-hq-colourbody"><p>Page, panel, text and accent set the look. Good, warning, error and link carry meaning. Every other colour follows from these.</p>
      <label class="vg-hq-colourbase">Start from a colour <input type="color" data-colour-base value="${cols[3]}"></label>
      <div class="vg-hq-colourideas" role="group" aria-label="Ideas"></div>
      <div class="vg-hq-colourgrid">${VGShared.CUSTOM_NAMES.map((n, i) => `<label>${n}<input type="color" data-colour="${i}" value="${cols[i]}"></label>`).join("")}</div>
      <ul class="vg-hq-colourchecks" aria-live="polite"></ul></div>`);
    const list = body.querySelector(".vg-hq-colourchecks");
    const fill = () => body.querySelectorAll("[data-colour]").forEach((x, i) => { x.value = cols[i]; });
    const isDark = () => VGShared.contrast(cols[0], "#ffffff") > VGShared.contrast(cols[0], "#000000");
    const preview = () => {
      VGShared.applyPalette(el, VGShared.customKey(cols)); const rows = VGShared.customChecks(cols);
      list.innerHTML = rows.map(c => `<li class="${c.ok ? "is-ok" : "is-bad"}"><b>${c.ok ? "✓" : "✗"}</b> ${esc(c.what)} <span>${c.ratio.toFixed(1)}:1</span></li>`).join("") + (rows.every(c => c.ok) ? "" : '<li class="is-note">Needs 4.5:1 or more to be easy to read. Change the colours until every line has a tick.</li>');
      save.disabled = !rows.every(c => c.ok);
    };
    const ideasBox = body.querySelector(".vg-hq-colourideas");
    const ideas = () => ideasBox.replaceChildren(...[true, true, true, false, false, false].map((dark, n) => {
      const set = VGShared.suggestPalette(Math.floor(Math.random() * 4294967296), dark, baseHue === null ? undefined : baseHue);
      const b = button("", () => { cols = set.slice(); fill(); preview(); }, { key: `idea|${n}` });
      b.setAttribute("aria-label", `Idea ${n + 1}, ${dark ? "dark" : "light"}`); b.dataset.colourIdea = "";
      for (const i of [0, 1, 3, 7]) { const s = node('<i></i>'); s.style.setProperty("--c", set[i]); b.append(s); }
      return b;
    }));
    const suggest = () => { cols = VGShared.suggestPalette(Math.floor(Math.random() * 4294967296), isDark(), baseHue === null ? undefined : baseHue); fill(); preview(); ideas(); };
    const save = button("Save", () => { const next = VGShared.customKey(cols); saved = true; hqPalette = next; if (next !== was && opts.onPalette) opts.onPalette(next); d.close(); render(); }, { primary: true });
    const tool = (name, mark, go) => { const b = button(name, go); b.dataset[mark] = ""; return b; };
    save.dataset.colourSave = "";
    const d = openDialog("Edit colours", [body, footer(tool("Suggest colours", "colourSuggest", suggest), tool("Reset to default", "colourReset", () => { cols = VGShared.CUSTOM_DEFAULT.slice(); fill(); preview(); }), tool("Cancel", "colourCancel", () => d.close()), save)], body.querySelector("input"));
    d.box.classList.add("vg-hq-colours");
    d.box.onclosed = () => { if (!saved) VGShared.applyPalette(el, was); else applyPalette(); };
    body.addEventListener("input", e => {
      if (e.target.dataset.colourBase != null) { baseHue = VGShared.hueOfHex(e.target.value); return suggest(); }
      const i = e.target.dataset.colour; if (i == null) return;
      cols = cols.map((c, j) => (j === +i ? e.target.value.toLowerCase() : c)); preview();
    });
    ideas(); preview();
  }
