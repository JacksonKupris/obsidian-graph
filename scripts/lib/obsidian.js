// Talking to the running Obsidian through its command line, for the scripts that check the real app (look.js, perf.js).
// Needs Obsidian open with this vault and its command line on (Settings > General > Advanced). The CLI is `obsidian` on
// the PATH, or set OBSIDIAN_CLI to its file (Windows: the Obsidian.com next to Obsidian.exe).
const fs = require("fs"), { spawnSync } = require("child_process");

const WIN_DEFAULT = "D:/Obsidian/Obsidian.com";
const bin = process.env.OBSIDIAN_CLI || (process.platform === "win32" && fs.existsSync(WIN_DEFAULT) ? WIN_DEFAULT : "obsidian");
// the graph tab, wherever it is: an open tab can sit behind another one, and the plugin keeps a page of its own off screen
const TAB = `const leaf=app.workspace.getLeavesOfType('vault-graph')[0],el=leaf&&leaf.view.containerEl,d=leaf&&leaf.view.handle&&leaf.view.handle._debug;`;
const sleep = ms => spawnSync(process.execPath, ["-e", `setTimeout(()=>{},${ms})`]);

// name: the script, for its error lines
function obsidian(name) {
  const fail = m => { console.error(name + ": " + m); process.exit(2); };
  function cli(...a) {
    const r = spawnSync(bin, a, { encoding: "utf8", timeout: 60e3 });
    if (r.error) fail(`Could not run the Obsidian command line (${bin}): ${r.error.message}\nTurn it on in Obsidian (Settings > General > Advanced), or set OBSIDIAN_CLI to its file.`);
    return (r.stdout || "").trim() + (r.status ? "\n" + (r.stderr || "") : "");
  }
  const ev = code => { const o = cli("eval", `code=${code}`); if (/^Error/m.test(o) && !o.startsWith("=>")) throw new Error(o.split("\n")[0]); return o.replace(/^=> ?/, ""); };
  const front = () => ev(`(async()=>{${TAB}if(!leaf)return 0;await app.workspace.revealLeaf(leaf);return 1})()`);
  // the graph tab brought up, opening one if there is none
  function openGraph() {
    if (!/^=>|^\{|\w/.test(cli("version"))) fail("Obsidian did not answer. Open the vault in Obsidian first.");
    if (front() !== "1") { cli("command", "id=jk-vault-graph:open"); sleep(3000); front(); }
    const shown = () => ev(`(()=>{${TAB}return d&&el.offsetWidth?1:0})()`) === "1";
    for (let i = 0; i < 20 && !shown(); i++) sleep(500);
    if (!shown()) fail("The Vault Graph view is not open. Open it from Obsidian (command: Vault Graph: open) and run this again.");
  }
  return { cli, ev, openGraph, fail };
}

module.exports = { obsidian, TAB, sleep };
