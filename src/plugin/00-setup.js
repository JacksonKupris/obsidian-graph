// plugin/*.js - Obsidian plugin shell for the Vault Graph, in parts the build joins in name order, the plugin class across several.
// Bundled with the rules, engine and view into main.js by `npm run build` (build.js); releases ship it (RELEASING.md).
// Edit here, never a generated main.js.
const { Plugin, ItemView, MarkdownView, Notice, PluginSettingTab, Setting, Platform, TFile, normalizePath, MarkdownRenderChild, moment, editorInfoField, apiVersion, requestUrl } = require("obsidian");

// One way to look up a note, read its frontmatter and read a JSON file. fileIn gives a note or null, whatever else is at the path.
const fileIn = (vault, p) => { const f = vault.getAbstractFileByPath(normalizePath(p)); return f instanceof TFile ? f : null; };
const fmIn = (cache, file) => (cache.getFileCache(file) || {}).frontmatter;
// The two boxes every surface of the plugin asks with. Each answers before it closes: close() runs onClose at once, and a
// promise keeps its first answer, so closing first turns every OK into a Cancel.
function confirmModal(app, title, text, ok) {
  return new Promise(resolve => {
    const { Modal } = require("obsidian"), m = new Modal(app);
    m.titleEl.setText(title); m.contentEl.createEl("p", { text });
    const row = m.contentEl.createDiv({ cls: "modal-button-container" });
    row.createEl("button", { text: "Cancel" }).onclick = () => { resolve(false); m.close(); };
    row.createEl("button", { text: ok || "Do it", cls: "mod-cta" }).onclick = () => { resolve(true); m.close(); };
    m.onClose = () => resolve(false); m.open();
  });
}
// check(value) -> what is wrong with it, or "": a refused value keeps the box open and says why
function inputModal(app, title, text, placeholder, ok, check) {
  return new Promise(resolve => {
    const { Modal } = require("obsidian"), m = new Modal(app);
    m.titleEl.setText(title); m.contentEl.createEl("p", { text });
    const input = m.contentEl.createEl("input", { type: "text", attr: { placeholder: placeholder || "" } }); input.style.width = "100%";
    const wrong = m.contentEl.createEl("p", { text: "", attr: { role: "alert" } });
    const row = m.contentEl.createDiv({ cls: "modal-button-container" });
    const take = () => { const value = input.value.trim(), why = value && check ? check(value) : ""; if (why) { wrong.setText(why); input.focus(); return; } resolve(value); m.close(); };
    row.createEl("button", { text: "Cancel" }).onclick = () => { resolve(null); m.close(); };
    row.createEl("button", { text: ok || "OK", cls: "mod-cta" }).onclick = take;
    input.addEventListener("keydown", e => { if (e.key === "Enter") take(); });
    m.onClose = () => resolve(null); m.open(); setTimeout(() => input.focus(), 0);
  });
}

const VIEW_TYPE = "vault-graph";
const LOCAL_TYPE = "vault-graph-local";
const HQ_TYPE = "vault-graph-hq";   // Vault HQ: the vault's home screen (src/hq.js)
// every view that draws the one live state: each redraws when it changes (publish) and when the rules change
const STATE_VIEWS = () => [VIEW_TYPE, LOCAL_TYPE, HQ_TYPE];
const MARKER = "%% vault-graph:generated";   // regenerated notes keep everything above this line
const DEFAULTS = {
  hqLayout: "todo",   // how Vault HQ arranges Today; the Front page is under Customise
  dataPath: VGRules.files.data,               // written by the analysis
  dismissedPath: VGRules.files.dismissed,
  sharedPath: VGRules.files.shared,           // cosmos + saved views + review state, synced with the vault
  rulesPath: `${VGRules.folders.scripts}/vault_graph_rules.json`,   // this vault's rules (the analysis reads it too)
};
const BUILT_RULES = VGRules.RULES;   // the defaults this build carries; loadRules layers the vault's over them
// The rules the settings tab shows and edits: [path in the rules file, name, what it is]. Everything else stays in the file.
const RULE_FIELDS = [
  [["folders", "inbox"], "Inbox folder", "Where new notes and maps go"],
  [["folders", "daily"], "Daily notes folder", "Journals and standups (the top folder)"],
  [["folders", "people"], "People folder", "One note per person"],
  [["folders", "archive"], "Archive folder", "Where Archive moves a note (it keeps its folder inside)"],
  [["folders", "reports"], "Reports folder", "Self-tests and other reports"],
  [["stale_days"], "Days until stale", "Notes not edited for this many days are listed for review"],
];
// Always live: links, tasks, tags, maps, new and deleted notes merge in at once (liveMerge); the slower parts
// (topics, gaps, influence) are re-analysed in the background after this many seconds without an edit (desktop).
// Not a setting any more: there is no "refresh" step for you to remember.
const ANALYSE_AFTER_IDLE = 30;
// and no more often than this. Each run rewrites about 1 MB that Sync keeps a version of, and Sync's limit counts those versions:
// a run after every pause in editing filled 1 GB. The time comes from the synced file, so every PC shares it.
const ANALYSE_EVERY_MS = 3 * 3600 * 1000;
// unless notes were added or removed since the last run: then this soon
const ANALYSE_NEW_NOTES_MS = 10 * 60 * 1000;

// A pane out of sight (another tab in front of it, a closed sidebar) is not redrawn at each change: it owes one redraw,
// made when it is back. A redraw nobody sees still holds up the pane in front.
function drawWhenSeen(view) {
  const el = view.contentEl;
  if (typeof el.isShown !== "function" || el.isShown()) return view.render();
  if (view.owed) return undefined;
  const watch = view.owed = new el.ownerDocument.defaultView.IntersectionObserver(seen => {
    if (seen[seen.length - 1].isIntersecting) { watch.disconnect(); view.owed = null; view.render(); }
  });
  watch.observe(el);
  if (!view.seenCleanup) view.register(view.seenCleanup = () => { if (view.owed) view.owed.disconnect(); });   // one, however often it is hidden
  return undefined;
}

// Obsidian mobile's floating navigation bar sits over the bottom of the view: tell the renderer how much
// to lift its bottom controls (dock, toasts, sheets) so nothing hides behind it.
function watchMobileNavbar(view) {
  if (!Platform.isMobile) return;
  const update = () => {
    const nav = document.querySelector(".mobile-navbar"), r = nav && nav.getClientRects().length ? nav.getBoundingClientRect() : null;
    // never more than the screen holds from the bar's top down (the bar may float well above the screen's edge): pulling the pane down for Obsidian's actions moves it below the bar for a
    // moment, which measured as a huge overlap and left the dock stuck halfway up the screen
    const overlap = r ? Math.max(0, Math.min(window.innerHeight, view.contentEl.getBoundingClientRect().bottom) - r.top) : 0;
    // on the pane, not the graph's root: a remount (live refresh, re-render) makes a new root, which inherits it.
    // Set on the root, it was lost until the next resize and the bottom controls sat under Obsidian's bar.
    view.contentEl.style.setProperty("--vg-bottom", Math.round(overlap + (overlap ? 8 : 0)) + "px");
  };
  const ro = new ResizeObserver(update);
  ro.observe(view.contentEl);
  view.register(() => ro.disconnect());
  // measured again once a swipe settles (the pull-down gesture moves the pane without resizing it)
  const settle = () => { setTimeout(update, 50); setTimeout(update, 450); };
  ["touchend", "touchcancel"].forEach(ev => view.registerDomEvent(document, ev, settle, { passive: true }));
  setTimeout(update, 300); setTimeout(update, 1500);
}

// Right after Obsidian starts its link index is still being built. Merging then saw no links at all, so every
// note looked unlinked and was hidden (2D showed only people; replay found no dated notes). Merge once it's built.
function linksReady(app) {
  const mc = app.metadataCache;
  if (mc.initialized && !mc.inProgressTaskCount && Object.keys(mc.resolvedLinks || {}).length) return Promise.resolve();
  return new Promise(done => { const ref = mc.on("resolved", () => { mc.offref(ref); done(); }); setTimeout(done, 20000); });
}

// Bring an open graph up to date with the vault, keeping the camera and selection.
async function refreshLive(view, force) {
  if (!view.handle) return view.render();
  // Link changes (a link added here, in the sidebar or in a note) patch the open graph in place: layout, orbits,
  // selection and camera stay put, so every view updates as you work. Only notes arriving or leaving remount it.
  if (view.handle.applyLive) {
    const data = await view.plugin.graphData();
    if (data && view.handle && view.handle.applyLive(structuredClone(data))) { view.plugin.dirty = false; return; }
  }
  const busy = view.app.workspace.activeLeaf === view.leaf && Date.now() - (view.lastInput || 0) < 5000;
  if (busy && !force) { clearTimeout(view.liveRetry); view.liveRetry = setTimeout(() => refreshLive(view), 5000); return; }
  const vp = view.handle.viewport ? view.handle.viewport() : null;
  await view.render();
  if (vp && view.handle && view.handle.restoreViewport) view.handle.restoreViewport(vp);
}
function trackInput(view) {   // pointer, wheel and keys in the pane count as "using it"
  const mark = () => { view.lastInput = Date.now(); };
  ["pointerdown", "wheel", "keydown"].forEach(ev => view.registerDomEvent(view.contentEl, ev, mark, { passive: true }));
}

