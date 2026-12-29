// shared.js - small helpers every part of the plugin uses, one copy of each. Nothing here knows about a vault, a rule or
// the screen. The build puts it first. It's a function so a worker can be handed its source: the engine and the science run
// in workers, which can't see the rest of the bundle. tests/test_shared.js fails when a second copy of one of these appears.
const VGSharedMake = () => {
  const HTML = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  // text for inside HTML or an attribute, whichever quote the attribute uses. Nothing (null or undefined) is an empty string.
  const escapeHtml = s => (s == null ? "" : String(s)).replace(/[&<>"']/g, c => HTML[c]);
  // text to match literally inside a new RegExp. Not "-": with the u flag an escaped - outside a class is an error.
  const escapeRegex = s => String(s).replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&");

  // a note's name from its path, and the last part of any path
  const baseOf = p => String(p == null ? "" : p).split("/").pop();
  const nameOf = p => baseOf(p).replace(/\.md$/i, "");
  // What a map offers to list, the one rule for every surface: of the notes its topics hold and it doesn't list (ids), those
  // tied to it by a link (near(id): the notes it links with; a tie is a member of the map, or the map), and not filed under
  // another folder's own map (Security.md in Security/ doesn't offer a note kept under Comms/ with its Comms.md). The most
  // tied first. isMap(path): a map is at that path. -> [{ id, ties }]
  const mapSuggestions = (map, ids, near, isMap) => {
    const on = new Set([...(map.members || []), map.id]), folderMap = dir => dir + "/" + baseOf(dir) + ".md";
    const home = id => { for (let dir = id; dir.includes("/");) { dir = dir.slice(0, dir.lastIndexOf("/")); const m = folderMap(dir); if (isMap(m)) return m; } return null; };
    const dir = map.id.includes("/") ? map.id.slice(0, map.id.lastIndexOf("/")) : "", own = dir !== "" && folderMap(dir) === map.id;
    return ids.map(id => ({ id, ties: new Set((near(id) || []).filter(x => on.has(x))).size }))
      .filter(s => s.ties && !(own && home(s.id) && home(s.id) !== map.id)).sort((a, b) => b.ties - a.ties);
  };
  const plural = (n, word, words) => `${n} ${n === 1 ? word : words || word + "s"}`;
  // why two topics are a gap, in words (one rule for the bar, the sidebar, the matrix and the reports). With the links two topics
  // that size usually have (the analysis's g.usual), the links are given next to it, so a reader can tell 23 from few; without
  // it (an older data file), "only" when the links really are fewer than the co-mentions. A pair with no co-mentions is there
  // for its shared tags and says so.
  // what ranks a gap, said once (VGEngine.rankGaps): named together and tags few other topics carry, lowered by links
  const GAP_RANK = "Ranked by how often the two topics are named together in daily notes, and the tags only they share, lowered by the links they already have compared with two topics their size.";
  const NO_GAPS = "No gaps: no two related topics link less than two topics their size usually do.";
  const gapWhy = g => { const why = g.comentions ? `named together in ${plural(g.comentions, "daily note")}` : "related by shared tags";
    if (!g.links && g.comentions) return `${why}, no links between them yet`;
    if (g.usual > 0) return `${why}, ${plural(g.links, "link")} where two topics this size usually have about ${g.usual}`;
    return `${why}, ${g.links < g.comentions ? "only " : ""}${plural(g.links, "link")}`; };
  // note text with each [[link|alias]] as its alias and each [[link]] as its name, and without its frontmatter
  const plainLinks = s => String(s).replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, (all, alias, shown) => (alias ? shown : shown.split("#")[0] || shown.slice(1)));
  const stripFrontmatter = s => String(s).replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");

  // Days are "YYYY-MM-DD" text. Noon, so a clock change or time zone can't move a date to the day next to it. noon is
  // local, for showing a date; utcNoon is the same instant on every device, for counting days.
  // colour palettes for Vault HQ: [key, name]. "obsidian" follows the vault's own theme (the select reads "Obsidian"); the others carry their colours in tokens.css.
  const PALETTES = [["obsidian", "Obsidian"], ["midnight", "Midnight"], ["paper", "Paper"], ["forest", "Forest"], ["dusk", "Dusk"], ["ocean", "Ocean"], ["rose", "Rose"], ["arctic", "Arctic"], ["contrast", "High contrast"], ["sepia", "Sepia"], ["lavender", "Lavender"], ["daylight", "Daylight"], ["custom", "Custom"]];
  // the one place a remembered choice becomes a theme on a root (HQ and the graph): a value from a newer build falls back to following Obsidian
  // Custom: four colours the person picks (page, panel, text, accent) held in the one remembered value "custom:#page,#panel,#text,#accent";
  // every other colour is derived from them here, so the editor, HQ, the graph and the whole-Obsidian setting all read one rule
  // eight colours: the four that set the look, then the four that carry meaning (good, warning, error, link)
  const CUSTOM_NAMES = ["Page", "Panel", "Text", "Accent", "Good", "Warning", "Error", "Link"];
  const CUSTOM_DEFAULT = ["#100f0f", "#1c1b1a", "#cecdc3", "#da702c", "#87c06a", "#e0b43a", "#f2776b", "#6aa8ee"];
  // a saved value may list only the first four (older saves); the rest come from the defaults
  const customOf = key => { const m = /^custom:(#[0-9a-f]{6}(?:,#[0-9a-f]{6}){3}|#[0-9a-f]{6}(?:,#[0-9a-f]{6}){7})$/i.exec(String(key)); return m ? m[1].toLowerCase().split(",").concat(CUSTOM_DEFAULT.slice(m[1].split(",").length)) : String(key) === "custom" ? CUSTOM_DEFAULT.slice() : null; };
  const customKey = cols => "custom:" + cols.join(",");
  // themes made from eight colours (Page, Panel, Text, Accent, Good, Warning, Error, Link, as CUSTOM_NAMES): every other colour follows from
  // customVars, the same rule a custom theme uses, so a new theme is one line here and passes the same readability checks (test_palettes)
  const PRESET_SETS = {
    ocean: ["#0c1a24", "#132532", "#dcebf2", "#3fb5c9", "#6cc28a", "#e3b448", "#f07c6c", "#7fb2f0"],
    rose: ["#1c1217", "#281a21", "#f3e3ea", "#e07a9f", "#7cc48e", "#e6b74f", "#f2806f", "#8fb3f2"],
    arctic: ["#2b303b", "#353b48", "#eceff4", "#88c0d0", "#a3be8c", "#ebcb8b", "#e8888f", "#9cbce0"],
    contrast: ["#000000", "#121212", "#ffffff", "#ffd400", "#3ddc84", "#ffc14d", "#ff7070", "#7cc4ff"],
    sepia: ["#e3d8c3", "#d8ccb4", "#2a2219", "#7a3f12", "#355c18", "#6b4e00", "#962a22", "#1f4f8a"],
    lavender: ["#e4dff0", "#d9d2ea", "#221d2c", "#5a32a3", "#2a6a35", "#6b5000", "#9e2a24", "#244f9e"],
    daylight: ["#e2e5e8", "#d6dade", "#16191c", "#1d55a8", "#2a6a2a", "#6e5000", "#a0271f", "#1d55a8"],
  };
  const hexOf = rgb => "#" + rgb.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
  const blend = (a, b, t) => { const x = rgbOf(a), y = rgbOf(b); return hexOf(x.map((v, i) => v + (y[i] - v) * t)); };
  const customVars = ([bg, panel, text, accent, good, warn, bad, link]) => ({ "--background-primary": bg, "--background-secondary": panel, "--background-modifier-border": blend(panel, text, 0.2), "--background-modifier-hover": blend(panel, text, 0.1),
    "--text-normal": text, "--text-muted": blend(text, bg, 0.25), "--text-faint": blend(text, bg, 0.45), "--interactive-accent": accent,
    "--text-on-accent": contrast("#ffffff", accent) >= contrast("#000000", accent) ? "#ffffff" : "#000000", "--text-accent": inkOn(accent, bg),
    "--color-green": good, "--color-yellow": warn, "--color-red": bad, "--text-error": bad, "--color-blue": link });
  // the pairings that must be readable (WCAG AA, 4.5:1); the editor lists them and will not save a custom theme that fails one
  // Each row names the colour that fixes it (slot, an index into cols) and every colour it is made of (uses). With Glass's three more colours (cols[8..10]: the two glows and the
  // backdrop) and their strength (glow: [top, bottom], 0-1), text is also checked where it sits over the glow at its strongest.
  const customChecks = (cols, glow) => { const v = customVars(cols), pair = (what, a, b, slot, uses) => { const ratio = contrast(a, b); return { what, ratio, ok: ratio >= 4.5, slot, uses }; };
    const rows = [pair("Text on the page", v["--text-normal"], cols[0], 2, [0, 2]), pair("Text on a panel", v["--text-normal"], cols[1], 2, [1, 2]), pair("Muted text on a panel", v["--text-muted"], cols[1], 2, [0, 1, 2]), pair("Button text on the accent", v["--text-on-accent"], v["--interactive-accent"], 3, [3]),
      ...[4, 5, 6, 7].map(i => pair(CUSTOM_NAMES[i] + " colour on the page", cols[i], cols[0], i, [0, i]))];
    if (cols.length > 10 && glow) rows.push(pair("Text on the backdrop", cols[2], cols[10], 10, [2, 10]), pair("Text over the top glow", cols[2], blend(cols[10], cols[8], glow[0]), 8, [2, 8, 10]), pair("Text over the bottom glow", cols[2], blend(cols[10], cols[9], glow[1]), 9, [2, 9, 10]));
    return rows; };
  // A suggested set of eight colours, the way a palette generator picks them: one hue sets the page and panel tint, a harmony (complementary,
  // analogous, triad or split-complementary) gives the accent and the link colour their hues, and the status colours keep their meaning
  // (green, amber, red) at the same saturation. The same seed gives the same set; dark says whether the page is dark. Every set passes customChecks.
  const hsl = (h, s, l) => { const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); return hexOf([f(0), f(8), f(4)].map(v => v * 255)); };
  const seeded = seed => { let a = (Number(seed) || 1) >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  // [accent offset, link offset] in degrees from the page hue: complementary, analogous, triad, split-complementary, square, monochrome, tetradic
  const HARMONIES = [[180, 150], [30, -30], [120, 240], [150, 210], [90, 270], [0, 180], [60, 240]];
  // hue (0-360, optional): a colour the person chose. The page tint and the accent take it, and the link colour takes the harmony's partner hue.
  const hueOfHex = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(String(hex).slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), d = mx - Math.min(r, g, b); if (!d) return 0; const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (h * 60 + 360) % 360; };
  function suggestPalette(seed, dark = true, hue) {
    const rnd = seeded(seed), picked = Number.isFinite(hue), r0 = rnd(), h = picked ? ((hue % 360) + 360) % 360 : r0 * 360, [da, dl] = HARMONIES[Math.floor(rnd() * HARMONIES.length)], sat = 0.55 + rnd() * 0.3, tint = 0.1 + rnd() * 0.15;
    const bgL = dark ? 0.07 + rnd() * 0.04 : 0.95 + rnd() * 0.03, step = dark ? 0.05 : -0.04, mid = dark ? 0.62 : 0.4, wrap = d => (h + d + 360) % 360;
    // the accent and the link keep clear of the status hues (green 135, amber 42, red 4) and of each other, so a button never reads as a warning
    const STATUS_HUES = [135, 42, 4], gap = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
    const clear = (x, others) => { const all = [...STATUS_HUES, ...others]; let best = x, bestGap = -1;   // the nearest hue that keeps 34 degrees from all of them, else the one furthest from them
      for (let off = 0; off <= 180; off += 5) for (const c of off ? [(x + off) % 360, (x - off + 360) % 360] : [x]) { const g = Math.min(...all.map(s => gap(c, s))); if (g >= 34) return c; if (g > bestGap) { best = c; bestGap = g; } } return best; };
    const ha = picked ? h : clear(wrap(da), []), hl = clear(wrap(picked ? da : dl), [ha]);   // a chosen colour is the accent as it is; the link takes the harmony's partner hue
    const page = hsl(h, tint, bgL), panel = hsl(h, tint, bgL + step), at = dark ? 0.9 : 0.12;
    const cols = [page, panel, hsl(h, 0.12, at), hsl(ha, sat, mid), hsl(135, sat * 0.8, mid), hsl(42, sat, mid), hsl(4, sat, mid), hsl(hl, sat, mid + (dark ? 0.14 : -0.14))];
    for (let i = 4; i < 8; i++) cols[i] = inkOn(cols[i], page);   // status and link colours stay readable on the page
    for (let n = 0; n < 10 && customChecks(cols).some(c => !c.ok); n++) cols[2] = blend(cols[2], dark ? "#ffffff" : "#000000", 0.3);   // text that falls short moves toward full contrast
    return cols;
  }
  // the eight editable colours as the page shows them now (a preset theme's own), as hex; null where the page can't say
  const VAR_OF = ["--background-primary", "--background-secondary", "--text-normal", "--interactive-accent", "--color-green", "--color-yellow", "--color-red", "--color-blue"];
  const paletteOf = key => { const c = customOf(key); return c ? customKey(c) : PALETTES.some(p => p[0] === key) ? key : "obsidian"; };
  // a menu entry for a theme is on when it is the current one ("custom" stands for any custom colours); choosing "custom" while custom is on keeps the saved colours
  const paletteIs = (current, k) => current === k || (k === "custom" && !!customOf(current));
  const paletteChoice = (current, k) => k === "custom" && customOf(current) ? current : k;

  // ---- edits on top of any theme (Jackson, 2026-12-13). One saved map, { glass: { accent: "#8b6cff" }, warm: { text: "#000000" } }, keyed by
  // the Theme menu's entry. Only the colours a person changed are kept, so a later update to a theme still reaches every colour they left alone.
  // Custom is the exception: its colours are all the person's, in its own "custom:..." value, so it has no edits.
  // The editable colours: [key, name, what it colours]. The first eight are every theme's (CUSTOM_NAMES's order); Glass adds its glow and backdrop.
  const EDIT_SLOTS = [["page", "Page", "behind notes and HQ"], ["panel", "Panels", "sidebars, cards and menus"], ["text", "Text", "words"], ["accent", "Accent", "buttons and highlights"],
    ["good", "Good", "done and healthy marks"], ["warn", "Warning", "things to watch"], ["bad", "Error", "problems"], ["link", "Link", "links"],
    ["glowA", "Top glow", "the light at the top left"], ["glowB", "Bottom glow", "the light at the bottom right"], ["base", "Backdrop", "the deep colour behind the glow"]];
  const GLOW_VARS = ["--vg-glow-a", "--vg-glow-b", "--vg-base"];
  // the Theme menu's entry for a look: the paper, or the colour theme when the paper is "My colour theme"
  // A paper that follows Obsidian's light or dark mode keeps a set of edits for each, so colours picked in the dark never land on the light page
  const inLight = () => typeof document !== "undefined" && !!document.body && document.body.classList.contains("theme-light");
  const themeOf = (paper, palette) => (paper && paper !== "theme" ? (MODE_PAPERS.includes(paper) && inLight() ? paper + "-light" : paper) : customOf(palette) ? "custom" : paletteOf(palette));
  const isHex = c => /^#[0-9a-f]{6}$/i.test(String(c));
  // a theme's saved edits, cleaned: known colours, as lowercase hex
  const editsOf = (map, theme) => { const e = (map && theme !== "custom" && map[theme]) || {}, out = {};
    for (const [k] of EDIT_SLOTS) if (isHex(e[k])) out[k] = e[k].toLowerCase(); return out; };
  const isEdited = (map, theme) => Object.keys(editsOf(map, theme)).length > 0;
  // the colours a theme shows before any edit, as { cols: 8 or 11 hex, glow: [top, bottom] strengths, end: the accent gradient's second colour }.
  // A theme made of eight colours knows them; a paper's come from its CSS, read off the element (after its edits are taken off).
  const alphaOf = s => { const m = /rgba?\([^)]*?[,/]\s*([\d.]+)\s*\)/.exec(String(s)); return m ? +m[1] : 1; };
  function themeBase(el, palette) {
    const set = customOf(palette) || PRESET_SETS[paletteOf(palette)];
    const style = typeof getComputedStyle === "function" && el && el.nodeType === 1 ? getComputedStyle(el) : null, ctx = style && typeof document !== "undefined" && document.createElement("canvas").getContext("2d");
    const hexOfCss = (v, fallback) => { if (!ctx || !v) return fallback; ctx.fillStyle = "#010203"; ctx.fillStyle = v; const h = ctx.fillStyle;   // a colour the canvas can't read leaves the sentinel
      if (isHex(h) && (h !== "#010203" || v === "#010203")) return h; const rgb = rgbOf(h); return rgb ? hexOf(rgb) : fallback; };
    const read = v => (style ? style.getPropertyValue(v).trim() : "");
    // a colour the page doesn't set starts from the default, made readable on this page (the defaults are for a dark page)
    const cols = set ? set.slice() : VAR_OF.map((v, i) => hexOfCss(read(v), CUSTOM_DEFAULT[i]));
    if (!set) for (let i = 4; i < 8; i++) if (!read(VAR_OF[i])) cols[i] = inkOn(CUSTOM_DEFAULT[i], cols[0]);
    const glowA = read(GLOW_VARS[0]); if (!glowA || set) return { cols };
    cols.push(...GLOW_VARS.map((v, i) => hexOfCss(read(v), CUSTOM_DEFAULT[i]))); const ends = read("--vg-glass-accent").match(/#[0-9a-f]{6}/gi);
    return { cols, glow: [alphaOf(glowA), alphaOf(read(GLOW_VARS[1]))], end: ends ? ends[ends.length - 1].toLowerCase() : cols[3] }; }
  const withEdits = (base, edits) => base.cols.map((c, i) => edits[EDIT_SLOTS[i][0]] || c);
  const rgba = (hex, a) => `rgba(${rgbOf(hex).join(", ")}, ${a})`;
  // the CSS variables the edits change: only those the edited colours feed (customVars on the theme's colours, then on the edited ones), and
  // on Glass the glow, backdrop and the accent's gradient, halo and tags
  function editVars(base, edits) {
    const cols = withEdits(base, edits), a = customVars(base.cols), b = customVars(cols), out = {};
    for (const k of Object.keys(b)) if (a[k] !== b[k]) out[k] = b[k];
    if (base.glow) {
      if (edits.glowA) out["--vg-glow-a"] = rgba(cols[8], base.glow[0]); if (edits.glowB) out["--vg-glow-b"] = rgba(cols[9], base.glow[1]); if (edits.base) out["--vg-base"] = cols[10];
      if (edits.accent) Object.assign(out, { "--vg-glass-accent": `linear-gradient(135deg, ${cols[3]}, ${base.end})`, "--vg-glass-halo": rgba(cols[3], 0.45), "--vg-glass-tag": rgba(cols[3], 0.18), "--vg-glass-tag-edge": rgba(cols[3], 0.3), "--vg-glass-tag-text": b["--text-accent"] }); }
    return out; }
  // the colours that differ from the theme's own, as edits ({ accent: "#..." })
  const editsFrom = (base, cols) => { const out = {}; cols.forEach((c, i) => { if (i < base.cols.length && isHex(c) && c.toLowerCase() !== base.cols[i]) out[EDIT_SLOTS[i][0]] = c.toLowerCase(); }); return out; };
  // the pairings that stop a save: hard to read and made with a colour the person changed. A pairing the theme itself ships hard to read is
  // shown, with its fix, but doesn't stop an edit elsewhere (the light papers leave Obsidian's own status colours in place, for one).
  const blocking = (base, cols) => { const e = editsFrom(base, cols), changed = new Set(EDIT_SLOTS.map(([k], i) => (k in e ? i : -1))); return customChecks(cols, base.glow).filter(r => !r.ok && r.uses.some(i => changed.has(i))); };
  // a theme's new edits: the colours that differ from the theme's own, or null (refused) while blocking() lists a pairing. No edits left removes the theme.
  function saveEdits(map, theme, base, cols) {
    if (theme === "custom" || blocking(base, cols).length) return null;
    const next = { ...(map || {}) }, edits = editsFrom(base, cols);
    if (Object.keys(edits).length) next[theme] = edits; else delete next[theme];
    return next; }
  // the one-step fix for a failing pairing: its colour moved toward white or black (away from the colour it sits with) only as far as it takes
  // for every pairing that colour fixes (text is on the page and on panels) to read.
  // { slot, colour, lighter } or null when neither way reaches 4.5:1.
  function fixFor(cols, glow, what) {
    const row = customChecks(cols, glow).find(r => r.what === what); if (!row || row.ok) return null;
    const i = row.slot, c = cols[i], partner = i === 2 ? cols[0] : i === 3 ? customVars(cols)["--text-on-accent"] : i >= 8 ? cols[2] : cols[0];
    const ways = lum(rgbOf(c)) >= lum(rgbOf(partner)) ? ["#ffffff", "#000000"] : ["#000000", "#ffffff"];
    for (const to of ways) for (let t = 0.05; t <= 1.0001; t += 0.05) { const next = cols.slice(); next[i] = blend(c, to, t);
      if (customChecks(next, glow).every(r => r.ok || r.slot !== i)) return { slot: i, colour: next[i], lighter: to === "#ffffff" }; }
    return null; }

  const applyPalette = (el, key, edits) => { const p = paletteOf(key), c = customOf(p) || PRESET_SETS[p];
    for (const k of [...Object.keys(customVars(CUSTOM_DEFAULT)), ...String(el.dataset.vgEdited || "").split(",").filter(Boolean)]) el.style.removeProperty(k);
    delete el.dataset.vgEdited;
    if (p === "obsidian") delete el.dataset.vgPalette; else el.dataset.vgPalette = customOf(p) ? "custom" : p;
    if (c) for (const [k, v] of Object.entries(customVars(c))) el.style.setProperty(k, v);
    // edits (one theme's, from editsOf) go on last, over the theme's own colours
    if (edits && Object.keys(edits).length) { const vars = editVars(themeBase(el, p), edits); for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v); el.dataset.vgEdited = Object.keys(vars).join(","); }
    return p; };
  // HQ's own page colours (tokens.css: .vg-hq[data-paper], and body[data-vg-paper] when they go on all of Obsidian); "theme" follows the colour theme
  const PAPERS = [["warm", "Warm"], ["white", "Grey"], ["stone", "Stone"], ["night", "Night"], ["glass", "Glass"], ["theme", "My colour theme"]], DARK_PAPERS = ["night"], MODE_PAPERS = ["glass"];   // Glass follows Obsidian's light or dark mode
  // with no paper chosen yet, someone who has their own colour theme keeps it
  const paperOf = (paper, palette) => (PAPERS.some(p => p[0] === paper) ? paper : palette && palette !== "obsidian" ? "theme" : "night");
  // a paper on all of Obsidian: its colours on <body>, and Obsidian's light or dark mode to match it. Anything else hands both back.
  // Obsidian's themes key their colours off the theme-dark / theme-light class, so the mode has to follow the paper too.
  const applyPaper = (body, paper) => {
    const own = !!paper && paper !== "theme" && PAPERS.some(p => p[0] === paper), was = body.dataset.vgMode;
    if (!own) { delete body.dataset.vgPaper; if (was) { delete body.dataset.vgMode; body.classList.toggle("theme-dark", was === "dark"); body.classList.toggle("theme-light", was !== "dark"); } return null; }
    if (MODE_PAPERS.includes(paper)) { body.dataset.vgPaper = paper; if (was) { delete body.dataset.vgMode; body.classList.toggle("theme-dark", was === "dark"); body.classList.toggle("theme-light", was !== "dark"); } return paper; }
    if (!was) body.dataset.vgMode = body.classList.contains("theme-dark") ? "dark" : "light";
    const dark = DARK_PAPERS.includes(paper); body.dataset.vgPaper = paper; body.classList.toggle("theme-dark", dark); body.classList.toggle("theme-light", !dark);
    return paper; };
  const DAY_MS = 864e5;
  const noon = day => new Date(day + "T12:00:00");
  const utcNoon = day => Date.parse(day + "T12:00:00Z");
  const shiftDay = (day, n) => new Date(utcNoon(day) + n * DAY_MS).toISOString().slice(0, 10);
  const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS);
  // "Nov 4", in the reader's language. Words that aren't a date come back as they are.
  const longDate = d => { if (!d) return ""; const x = noon(d); return isNaN(x) ? d : x.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }); };   // with the year, for a span that can cross one
  // the same without the year when it is this one
  const shortDate = d => { if (!d) return ""; const x = noon(d); return isNaN(x) ? d : x.getFullYear() !== new Date().getFullYear() ? longDate(d) : x.toLocaleDateString(undefined, { month: "short", day: "numeric" }); };
  const pad2 = n => String(n).padStart(2, "0");

  const canUseWorker = () => typeof Worker === "function" && typeof Blob === "function" && typeof URL === "function" && !!URL.createObjectURL;
  // One message to a new worker and one answer back. makers is { name: function } and each is defined by its source, with
  // the helpers here first; `listen` is the worker's onmessage, as source.
  function inWorker(makers, listen, message) {
    return new Promise((resolve, reject) => {
      const source = [`const VGSharedMake = ${VGSharedMake.toString()};\nconst VGShared = VGSharedMake();`, ...Object.entries(makers).map(([name, make]) => `const ${name} = ${make.toString()};`), `onmessage = ${listen};`].join("\n");
      const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" })), w = new Worker(url), end = () => { w.terminate(); URL.revokeObjectURL(url); };
      w.onmessage = e => { end(); resolve(e.data); }; w.onerror = e => { end(); reject(new Error(e.message || "worker failed")); };
      w.postMessage(message);
    });
  }
  // Slow work off the main thread, or here when a worker can't start. stats.via says which, so a test can tell.
  async function offThread({ makers, listen, message, here, label, stats }) {
    if (canUseWorker()) {
      try { const r = await inWorker(makers, listen, message); stats.via = "worker"; return r; }
      catch (e) { console.warn(`Vault Graph: ${label} running on the main thread:`, e.message); } }
    stats.via = "here"; return here();
  }
  // Is a note inside a scope { folder } or { tag }: in the folder, or carrying the tag or one under it. No scope: every note.
  const scopeOf = s => ({ folder: String((s && s.folder) || "").trim().replace(/^\/+|\/+$/g, ""), tag: String((s && s.tag) || "").trim().replace(/^#/, "").toLowerCase(), path: String((s && s.path) || "").trim() });
  const scopeHas = (scope, path, tags) => { const { folder, tag, path: only } = scopeOf(scope);   // path: exactly one note
    return (!only || path === only) && (!folder || path.startsWith(folder + "/")) && (!tag || (tags || []).map(t => String(t).replace(/^#/, "").toLowerCase()).some(t => t === tag || t.startsWith(tag + "/"))); };
  // text colour on a background: a topic's colour moved toward black or white only as far as it takes to read (WCAG 4.5:1); other values pass through
  const rgbOf = c => { c = String(c || "").trim(); let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c); if (m) { const h = m[1].length === 3 ? [...m[1]].map(x => x + x).join("") : m[1]; return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); }
    m = /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/i.exec(c); if (m) return [+m[1], +m[2], +m[3]].map(v => v * 255);
    m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(c); return m ? [+m[1], +m[2], +m[3]] : null; };
  const lum = ([r, g, b]) => [r, g, b].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a, b) => { const x = rgbOf(a), y = rgbOf(b); if (!x || !y) return 21; const p = lum(x), q = lum(y); return (Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05); };
  const hex2 = v => Math.round(v).toString(16).padStart(2, "0");
  const inkOn = (colour, bg, min = 4.5) => { const c = rgbOf(colour), b = rgbOf(bg); if (!c || !b || contrast(colour, bg) >= min) return colour;
    const to = lum(b) > 0.4 ? 0 : 255;   // toward black on a light page, white on a dark one
    for (let t = 0.05; t <= 1.0001; t += 0.05) { const out = "#" + c.map(v => hex2(v + (to - v) * t)).join(""); if (contrast(out, bg) >= min) return out; }
    return to ? "#ffffff" : "#000000"; };
  // Settings shared through Sync: every device saves the whole file, so a save keeps, for each key, this device's value
  // only where this device changed it since it last read the file (local differs from base), and the file's value
  // otherwise. A key this device deleted stays deleted; a key another device added is kept.
  const mergeSettings = (local, base, disk) => {
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), out = {};
    for (const k of new Set([...Object.keys(local || {}), ...Object.keys(base || {}), ...Object.keys(disk || {})])) {
      const mine = !same((local || {})[k], (base || {})[k]), v = mine ? (local || {})[k] : (disk || {})[k];
      if (v !== undefined) out[k] = v;
    }
    return out;
  };
  return { mergeSettings, EDIT_SLOTS, SLOT_VARS: VAR_OF, themeOf, editsOf, isEdited, themeBase, withEdits, editsFrom, editVars, blocking, saveEdits, fixFor, hueOfHex, longDate, suggestPalette, GAP_RANK, NO_GAPS, PALETTES, PRESET_SETS, CUSTOM_NAMES, CUSTOM_DEFAULT, customOf, customKey, customVars, customChecks, paletteIs, paletteChoice, paletteOf, applyPalette, PAPERS, DARK_PAPERS, MODE_PAPERS, paperOf, applyPaper, inkOn, rgbOf, contrast, scopeOf, scopeHas, escapeHtml, escapeRegex, baseOf, nameOf, plural, gapWhy, plainLinks, mapSuggestions, stripFrontmatter, DAY_MS, noon, utcNoon, shiftDay, daysBetween, pad2, shortDate, canUseWorker, inWorker, offThread };
};
const VGShared = VGSharedMake();
