#!/usr/bin/env node
// A release goes into the vault for both plugins: Vault HQ too when the vault has it, so it doesn't stay versions behind.
//   node tests/test_install_both.js
const fs = require("fs"), os = require("os"), path = require("path");
const { checks, finish } = require("./kit");
const { installAll } = require("../scripts/install_release");
const { fails, ok: check } = checks();

// GitHub as the installer sees it: each repository has these versions
const published = { "obsidian-graph": ["2.0.0"], "obsidian-vault-hq": ["2.0.0"] };
global.fetch = async url => {
  if (url.startsWith("https://api.github.com/")) {
    const name = url.includes("vault-hq") ? "obsidian-vault-hq" : "obsidian-graph", id = name === "obsidian-graph" ? "jk-vault-graph" : "jk-vault-hq";
    const asked = url.split("/releases/tags/")[1], tag = asked || published[name].slice(-1)[0];
    if (!published[name].includes(tag)) return { ok: false, status: 404 };
    return { ok: true, json: async () => ({ tag_name: tag, assets: ["main.js", "manifest.json", "styles.css"].map(f => ({ name: f, browser_download_url: "dl/" + id + "/" + tag + "/" + f })) }) };
  }
  const [, plugin, tag, file] = url.split("/");
  return { ok: true, text: async () => (file === "manifest.json" ? JSON.stringify({ id: plugin, version: tag }) : file === "main.js" ? "module.exports = {};" : "a{}") };
};
const vaultWith = plugins => {
  const vault = fs.mkdtempSync(path.join(os.tmpdir(), "vg-install-"));
  fs.mkdirSync(path.join(vault, ".obsidian"));
  for (const id of plugins) { const d = path.join(vault, ".obsidian", "plugins", id); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, "manifest.json"), JSON.stringify({ id, version: "1.0.0" })); }
  return vault;
};
const has = (vault, id) => { try { return JSON.parse(fs.readFileSync(path.join(vault, ".obsidian", "plugins", id, "manifest.json"), "utf8")).version; } catch (e) { return "none"; } };

(async () => {
  try {
    check(typeof installAll === "function", "there is one call that installs every plugin the vault has");
    const both = vaultWith(["jk-vault-graph", "jk-vault-hq"]), r = await installAll("2.0.0", both, 0);
    check(r.ok && has(both, "jk-vault-graph") === "2.0.0" && has(both, "jk-vault-hq") === "2.0.0", "both are updated: " + has(both, "jk-vault-graph") + " and " + has(both, "jk-vault-hq"));
    const graph = vaultWith(["jk-vault-graph"]), g = await installAll(undefined, graph, 0);
    check(g.ok && has(graph, "jk-vault-hq") === "none", "a vault without Vault HQ doesn't get it");
    published["obsidian-graph"].push("2.0.1");
    const late = vaultWith(["jk-vault-graph", "jk-vault-hq"]), l = await installAll("2.0.1", late, 0);
    check(!l.ok && has(late, "jk-vault-graph") === "2.0.1" && l.lines.join(" ").includes("install-release -- 2.0.1 --hq"), "HQ not published yet says the next command: " + l.lines.slice(-1));
  } catch (e) { fails.push("crashed: " + String(e.stack).slice(0, 500)); }
  finish(fails, "a release is installed for every plugin the vault has", "install both");
})();
