// What the tests run on, in one place: the sample vault (fixtures/, the default) or a real vault (--vault [dir];
// without a dir, local.json's "vault"). Every test loads the page, rules and notes through here.
//   const env = require("./env")
//   env.rules · env.data() · env.page() · env.pageWith(mountOptions, data?) · env.pageSaved(view, mountOptions?) · env.inlineJson(v) · env.out(...p) · env.notes() · env.VAULT (null for the sample) · env.args
const fs = require("fs"), path = require("path"), build = require("../build");
const ROOT = build.ROOT, SAMPLE = path.join(ROOT, "fixtures");

const { localConfig } = require("../scripts/lib");
const at = process.argv.indexOf("--vault");
const given = at > 0 && process.argv[at + 1] && !process.argv[at + 1].startsWith("--") ? process.argv[at + 1] : null;
const named = at < 0 ? null : given || localConfig().vault || null;
if (at >= 0 && !named) { console.log(`FAIL - --vault needs a folder (pass --vault <dir> or set "vault" in local.json)`); process.exit(2); }
const VAULT = named && path.resolve(named);
if (VAULT && !fs.existsSync(VAULT)) { console.log(`FAIL - no vault at ${VAULT} (pass --vault <dir> or set "vault" in local.json)`); process.exit(2); }

// a vault's rules file: local.json "rules", else where this vault keeps it today (the analysis's folder)
const RULES_FILE = VAULT ? path.resolve(VAULT, localConfig().rules || "_scripts/vault_graph_rules.json") : path.join(ROOT, "config", "rules.json");
const rules = build.loadRules(RULES_FILE);

const readData = () => JSON.parse(fs.readFileSync(VAULT ? path.join(VAULT, rules.files.data) : path.join(SAMPLE, "sample-graph.json"), "utf8"));
// the sample's graph data is made with the sample vault (dir() below), so anything asking for it first makes sure it is there
const data = () => { if (!VAULT) module.exports.dir(); return readData(); };
const page = () => pageWith("");
// the page with extra mount options (`mobile: true,`, a recall stub...) put where it mounts the graph. A page that
// no longer mounts it that way throws, so a test can't quietly run without its options.
const MOUNT = 'window.vaultGraph = mountVaultGraph(document.getElementById("vg"), DATA, {';
// Test pages start with the side panel open (most tests work in it); tests/test_panel.js checks the real default, closed.
// No first-run tour either, unless the test passes `tour: true,`: one opening late takes the next Escape and hides messages.
function pageWith(extra, d) {
  const p = build.buildPage(d || data(), rules);
  if (!p.includes(MOUNT)) throw new Error("the page doesn't mount the graph the way tests/env.js MOUNT expects");
  return p.replace(MOUNT, () => `${MOUNT} panelOpen: true, tour: false, ${extra || ""}`);   // a function: a "$" in the options stays as written
}
// a value as JS source safe inside an inline <script> (note text can hold "</script>" or "<!--")
const inlineJson = v => JSON.stringify(v).replace(/</g, "\\u003c");
// generated test output (screenshots, reports, the polish loop's last pass): .out/, never in a vault
const out = (...p) => path.join(ROOT, ".out", ...p);

// the notes of the vault under test; the sample vault's are generated (not committed) the first time they're needed
function dir() {
  if (VAULT) return VAULT;
  const d = path.join(SAMPLE, "sample-vault");
  // HQ's tasks are relative to the local day; a yesterday cache is stale even if graph data is unchanged.
  const generated = path.join(d, ".generated-day"), now = new Date();
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const stale = () => !fs.existsSync(generated) || fs.readFileSync(generated, "utf8").trim() !== day
    || !fs.existsSync(path.join(SAMPLE, "sample-graph.json"))
    || fs.statSync(generated).mtimeMs < fs.statSync(path.join(SAMPLE, "sample-graph.json")).mtimeMs
    || readData().nodes.some(n => !n.ghost && !n.person && !fs.existsSync(path.join(d, n.id)));
  if (!fs.existsSync(d) || stale()) require("child_process").execFileSync(process.execPath, [path.join(SAMPLE, "make_sample.js"), "--analyse"], { stdio: "ignore" });   // the graph data is made with the vault, on the same day: a committed copy aged, and which weekday it was made on changed which pairs the analysis found
  return d;
}

// the vault's notes as the plugin's search reads them (VGRules.recallChunks), for tests that search
function notes() {
  const VGRules = new Function(`${build.rulesSource(rules)}; return VGRules;`)();
  const dir = module.exports.dir(), list = [];
  const skip = new Set([".obsidian", ".trash", ".git", ".cache", "node_modules", rules.folders.templates]);
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => {
    const p = path.join(d, e.name), rel = path.relative(dir, p).replace(/\\/g, "/");
    if (e.isDirectory()) { if (!skip.has(e.name) && rel !== rules.folders.reports && !(rules.folders.exclude || []).some(x => rel.startsWith(x))) walk(p); }
    else if (e.name.endsWith(".md")) { const t = fs.readFileSync(p, "utf8"); list.push({ path: rel, date: VGRules.recallNoteDate(rel, t), chunks: VGRules.recallChunks(t) }); }
  });
  walk(dir);
  return { VGRules, list };
}

// data.hq for the vault under test, read the way the plugin reads it: the notes VGRules.hqKind picks, and each
// device's run records, through VGRules.hqGather
// a graph page whose saved state names `view` (on data d, default the vault's); what it saves is left on window.__saved. The page saves to this device by
// default: that store comes out, so the one here is the one used
function pageSaved(view, extra = "", d) {
  const p = pageWith(`${extra} store: { load: () => ({ v: 1, layouts: {}, view: ${JSON.stringify(view)}, toured: true }), save: s => { window.__saved = s; } },`, d), own = p.replace(/\n  store: \{[\s\S]*?\n  \},/, "");
  if (own === p) throw new Error("the page no longer mounts with a store of its own");
  return own;
}
function hqData(today) { return require("../scripts/vault_hq").hqFromFolder(module.exports.dir(), rules, today).hq; }   // the same reader the phone app uses
// the HQ page on the vault under test (graph data + its HQ notes), with extra mount options
function hqPage(extra, o = {}) {
  const d = { ...data(), hq: o.hq !== undefined ? o.hq : hqData(o.today) };
  if (o.data) Object.assign(d, o.data);
  const p = build.buildHQPage(d, rules);
  return extra ? p.replace(build.HQ_OPTS, () => extra) : p;
}

// The sample vault as it is on one fixed day, for picture checks: the daily sample moves with today (notes with dates in
// their names age, standups exist only on weekdays), so an approved picture of it matches only on the day it was taken.
// Made again each day (as the daily sample is, so a change to the analysis reaches it) and when make_sample.js or the rules change, in fixtures/.sample-fixed/ (not committed; the
// daily sample is untouched). Returns the graph data with its HQ notes, read as of that day.
//   fixedSample(day) -> { dir, day, data }       FIXED_DAY: the day every picture check uses
const FIXED_DAY = "2026-07-15";   // a Wednesday in summer
function fixedSample(day = FIXED_DAY) {
  const crypto = require("crypto"), maker = path.join(ROOT, "fixtures", "make_sample.js");
  const stamp = crypto.createHash("sha1").update(fs.readFileSync(maker)).update(JSON.stringify(rules)).update(new Date().toDateString()).digest("hex").slice(0, 12);
  const base = path.join(ROOT, "fixtures", ".sample-fixed", day), dir = path.join(base, "sample-vault"), graph = dir + ".graph.json", mark = path.join(base, "made");
  if (!fs.existsSync(mark) || fs.readFileSync(mark, "utf8").trim() !== stamp || !fs.existsSync(graph)) {
    fs.rmSync(base, { recursive: true, force: true });
    require("child_process").execFileSync(process.execPath, [maker, "--analyse", "--day", day, "--out", dir], { stdio: "ignore" });
    if (!fs.existsSync(graph)) throw new Error(`fixtures/make_sample.js --day ${day} wrote no graph data (${graph})`);
    fs.writeFileSync(mark, stamp + "\n");   // last: a half-made copy is made again
  }
  const data = JSON.parse(fs.readFileSync(graph, "utf8"));
  return { dir, day, data: { ...data, hq: require("../scripts/vault_hq").hqFromFolder(dir, rules, day).hq } };
}
// a page whose clock reads that day (noon, then running on), so what the browser works out from today (HQ's list, the
// To review order) is the same on any day
function atDay(html, day = FIXED_DAY) {
  const shim = `<script>(() => { const Real = Date, start = Real.now(), noon = new Real("${day}T12:00:00").getTime(); window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(noon + Real.now() - start); } static now() { return noon + Real.now() - start; } }; })();</script>`;
  const at = html.indexOf("<script");
  if (at < 0) throw new Error("atDay: the page has no script to go before");
  return html.slice(0, at) + shim + html.slice(at);
}

// arguments to pass on to another test, so it runs on the same vault
const args = VAULT ? ["--vault", VAULT] : [];

module.exports = { ROOT, VAULT, RULES_FILE, rules, data, page, pageWith, pageSaved, fixedSample, atDay, FIXED_DAY, hqData, hqPage, inlineJson, out, notes, dir, args };
