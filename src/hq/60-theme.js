  // ---- colour themes: the shared list (VGShared.PALETTES) swaps the variables hq.css reads. The picker sits under the
  // nav and in the command box, the same on every screen.
  let hqPalette = opts.palette || "obsidian";
  const paletteNow = () => VGShared.paletteOf(hqPalette);
  const applyPalette = () => VGShared.applyPalette(el, hqPalette);
  function themeControls() {
    const box = node(`<div class="vg-hq-theme"><select class="vg-hq-input" data-palette data-key="theme" aria-label="Theme" title="Colour theme">${VGShared.PALETTES.map(([k, name]) => `<option value="${k}"${VGShared.paletteIs(paletteNow(), k) ? " selected" : ""}>${esc(name)}</option>`).join("")}</select></div>`);
    box.querySelector("select").onchange = e => setPalette(e.target.value);
    const edit = button("Edit colours", openColourEditor, { link: true, key: "editcolors" }); edit.dataset.editcolors = ""; box.append(edit);
    return box;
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
    const suggest = () => { cols = VGShared.suggestPalette(Math.floor(Math.random() * 4294967296), isDark(), baseHue === null ? undefined : baseHue); fill(); preview(); };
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
    preview();
  }
