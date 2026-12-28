#!/usr/bin/env node
// Install a GitHub release of the plugin into this PC's vault: its main.js, manifest.json and styles.css go straight
// into the vault's plugin folder, then a running Obsidian reloads the plugin. It doesn't go through BRAT, whose
// update call failed silently more than once (0.6.10, 0.6.14); BRAT on other PCs still finds the release on its own.
//   node scripts/install_release.js [<x.y.z>] [--vault <dir>]     default: the latest release, local.json's vault
//   npm run install-release [-- 0.6.15] [-- --vault <dir>] [-- --hq]     Vault Graph, and Vault HQ when the vault has it
//                                                                         (--hq: Vault HQ alone, from its own repository)
// Used by release.js once the release is published.
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const { ROOT, gitIn, githubSlug, localConfig, python } = require("./lib");
// the release rules shared with the plugin's own updater (src/core/release.js): which files a release holds, and what a good one is
const VGRelease = new Function(require("../build").releaseSource() + "\nreturn VGRelease;")(), FILES = VGRelease.FILES;

const slugOf = () => githubSlug(gitIn(ROOT)("remote", "get-url", "origin").out);
// this computer's vault: --vault <dir> when given, else local.json's "vault" (the file is per computer, not in git)
const vaultOf = given => (given ? path.resolve(given) : localConfig().vault || null);
// a network failure (offline) comes out of fetch as a TypeError; an answer GitHub refused carries its status
const get = async url => { let r;
  try { r = await fetch(url, { headers: { "User-Agent": "vault-graph-install" } }); }
  catch (e) { throw new Error(`can't reach GitHub (offline?): ${e.cause ? e.cause.code || e.cause.message : e.message}. RELEASING.md, Offline, says what works without it`); }
  if (r.status === 403 || r.status === 429) throw new Error("GitHub's hourly API limit is used up; try again in an hour");
  if (!r.ok) throw Object.assign(new Error(`${url}: HTTP ${r.status}`), { status: r.status }); return r; };

// JavaScript run in the running Obsidian through the vault's CLI helper (_System/obsidian_cli.py), which only talks to
// an Obsidian that's already open. -> { running: false } | { running: true, value } | { error }. The helper's eval_js
// says null both for "no answer" and for a null result, so the JavaScript given here always returns a string.
const PY = `import sys, json
sys.path.insert(0, sys.argv[1])
import obsidian_cli as o
if not o.obsidian_running():
    print(json.dumps({"running": False})); sys.exit()
try:
    v = o.eval_js(sys.argv[2], 60)
    print(json.dumps({"running": True, "value": v} if v is not None else {"error": "Obsidian didn't answer"}))
except Exception as e:
    print(json.dumps({"error": str(e).strip().split(chr(10))[0]}))`;
function obsidianEval(vault, js) {
  const helper = path.join(vault, "_System", "obsidian_cli.py");
  if (!fs.existsSync(helper)) return { noHelper: true };   // only Jackson's vault has it
  const r = spawnSync(python(), ["-c", PY, path.dirname(helper), js], { encoding: "utf8", timeout: 150e3 });
  if (r.error) return { error: `couldn't run Python: ${r.error.message}` };
  try { return JSON.parse((r.stdout || "").trim().split("\n").pop()); }
  catch (e) { return { error: ((r.stderr || r.stdout || "").trim().split("\n").pop()) || `Python exited ${r.status}` }; }
}

// reload the plugin in a running Obsidian and read back the version it loaded -> a line for the person
function reload(vault, id, version) {
  const q = JSON.stringify(id), name = id === "jk-vault-hq" ? "Vault HQ" : "Vault Graph", manual = `turn ${name} off and on in Settings > Community plugins`;
  const state = obsidianEval(vault, `return app.plugins.enabledPlugins.has(${q}) ? "on" : "off";`);
  if (state.noHelper) return `If Obsidian is open, ${manual} to load it`;
  if (state.error) return `Couldn't reach Obsidian (${state.error}): ${manual}`;
  if (!state.running) return "Obsidian isn't running: it loads this version when it opens";
  if (state.value === "off") return `${name} is turned off in Obsidian: turn it on in Settings > Community plugins`;
  // the reply to the reload itself can be lost while the plugin restarts, so only the read-back below decides
  // loadManifests first: without it Obsidian re-enables the manifest it already had, and the old version keeps running
  obsidianEval(vault, `await app.plugins.loadManifests(); await app.plugins.disablePlugin(${q}); await app.plugins.enablePlugin(${q}); return "reloaded";`);
  let loaded = null;
  for (let i = 0; i < 3 && loaded !== version; i++) {
    const r = obsidianEval(vault, `const p = app.plugins.plugins[${q}]; return p ? p.manifest.version : "not loaded";`);
    loaded = r.error ? r.error : r.value;
  }
  return loaded === version ? `Obsidian reloaded it: ${version} is running` : `Obsidian has ${loaded}, not ${version}: ${manual}`;
}

// -> { ok, version, lines: [what happened, for the person running it] }
async function install(version, vaultDir, repo) {
  const slug = repo || slugOf(), vault = vaultOf(vaultDir), lines = [];
  if (!slug) return { ok: false, lines: ["FAIL - origin isn't a GitHub repository"] };
  if (!vault) return { ok: false, lines: ['FAIL - which vault? pass --vault <folder>, or put {"vault": "<folder>"} in local.json'] };
  if (!fs.existsSync(path.join(vault, ".obsidian"))) return { ok: false, lines: [`FAIL - ${vault} isn't an Obsidian vault (no .obsidian folder)`] };
  let rel;
  try { rel = await (await get(`https://api.github.com/repos/${slug}/releases/${version ? "tags/" + version : "latest"}`)).json(); }
  catch (e) { if (e.status === 404) return { ok: false, lines: [`FAIL - no release ${version || "yet"}; the published ones: https://github.com/${slug}/releases`] }; throw e; }
  const assets = VGRelease.assetUrls(rel), missing = VGRelease.missing(rel);
  if (missing.length) return { ok: false, lines: [`FAIL - release ${rel.tag_name} has no ${missing.join(", ")}`] };
  const got = {}; for (const f of FILES) got[f] = await (await get(assets[f])).text();
  const bad = VGRelease.problem(rel, got), man = bad ? null : JSON.parse(got["manifest.json"]);   // the rule the plugin's own updater uses
  if (bad) return { ok: false, lines: [`FAIL - ${bad}`] };
  const dir = path.join(vault, ".obsidian", "plugins", man.id);
  // every file is downloaded before any is written, and each lands whole (written beside, then renamed over), so a
  // failure leaves the old version in place rather than half of each. The plugin's settings (data.json) aren't touched.
  fs.mkdirSync(dir, { recursive: true });
  for (const f of FILES) fs.writeFileSync(path.join(dir, f + ".new"), got[f]);
  for (const f of FILES) fs.renameSync(path.join(dir, f + ".new"), path.join(dir, f));
  const onDisk = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8")).version;
  if (onDisk !== man.version) return { ok: false, lines: [`FAIL - ${dir} says ${onDisk} after writing ${man.version}`] };
  lines.push(`Installed ${man.version} in ${path.relative(vault, dir)}`, reload(vault, man.id, man.version));
  if (version) {   // an older release: Update automatically would replace it with the latest at its next check
    let latest = null, auto = true;
    try { latest = (await (await get(`https://api.github.com/repos/${slug}/releases/latest`)).json()).tag_name; } catch (e) { /* offline: no warning rather than a guess */ }
    try { auto = JSON.parse(fs.readFileSync(path.join(dir, "data.json"), "utf8")).autoUpdate !== false; } catch (e) { /* no settings yet: the default is on */ }
    const note = VGRelease.rollbackNote(man.version, latest, auto); if (note) lines.push(note);
  }
  return { ok: true, version: man.version, lines };
}

// Vault Graph, then Vault HQ at the same version when the vault has it. HQ's repository builds itself a few minutes after
// the graph's release, so a release it hasn't published yet is waited for. -> { ok, version, lines }
async function installAll(version, vaultDir, waitMs = 5 * 60e3) {
  const graph = await install(version, vaultDir);
  const vault = vaultOf(vaultDir);
  if (!graph.ok || !fs.existsSync(path.join(vault, ".obsidian", "plugins", "jk-vault-hq"))) return graph;
  const end = Date.now() + waitMs;
  let hq = await install(graph.version, vaultDir, VGRelease.HQ_REPO);
  while (!hq.ok && /no release/.test(hq.lines[0]) && Date.now() < end) {
    await new Promise(r => setTimeout(r, 15e3));
    hq = await install(graph.version, vaultDir, VGRelease.HQ_REPO);
  }
  if (!hq.ok) hq.lines.push(`Vault HQ is still the old version; once its release is out: npm run install-release -- ${graph.version} --hq`);
  return { ok: hq.ok, version: graph.version, lines: [...graph.lines, ...hq.lines] };
}

module.exports = { install, installAll, vaultOf, obsidianEval };

if (require.main === module) {
  const a = process.argv.slice(2), at = a.indexOf("--vault"), dir = at >= 0 ? a[at + 1] : undefined;
  if (at >= 0 && (!dir || dir.startsWith("--"))) { console.log("FAIL - --vault needs a folder"); process.exit(1); }
  const version = a.find((x, i) => !x.startsWith("--") && (at < 0 || i !== at + 1));
  (a.includes("--hq") ? install(version, dir, VGRelease.HQ_REPO) : installAll(version, dir)).then(r => { console.log(r.lines.join("\n")); process.exit(r.ok ? 0 : 1); },
    e => { console.log("FAIL - " + e.message); process.exit(1); });
}
