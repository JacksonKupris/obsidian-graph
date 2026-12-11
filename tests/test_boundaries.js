#!/usr/bin/env node
// Vault HQ and the graph never use each other: both build only on src/core, so each can become its own plugin.
const assert = require("assert"), fs = require("fs"), path = require("path");
const SRC = path.join(__dirname, "..", "src");
const files = dir => fs.readdirSync(path.join(SRC, dir), { recursive: true }).filter(f => /\.js$/.test(f)).map(f => [dir + "/" + f.replace(/\\/g, "/"), fs.readFileSync(path.join(SRC, dir, f), "utf8")]);
const hq = files("hq"), graph = files("graph"), core = files("core");
assert(hq.length && graph.length && core.length, "each folder has code");

// what each side offers the world: if a side stops defining its names, this test says so instead of passing empty
const OWNS = { hq: ["mountVaultHQ"], graph: ["mountVaultGraph", "VaultGraphViews"] };
OWNS.hq.forEach(n => assert(hq.some(([, t]) => t.includes(n)), "hq has " + n));
OWNS.graph.forEach(n => assert(graph.some(([, t]) => t.includes(n)), "graph has " + n));

const uses = (side, names) => side.flatMap(([f, t]) => names.filter(n => new RegExp("\\b" + n + "\\b").test(t)).map(n => f + " uses " + n));
assert.deepStrictEqual(uses(hq, OWNS.graph), [], "Vault HQ must not use the graph");
assert.deepStrictEqual(uses(graph, OWNS.hq), [], "the graph must not use Vault HQ");
assert.deepStrictEqual(uses(core, [...OWNS.hq, "mountVaultGraph"]), [], "core must not use either side");
console.log("ok - Vault HQ and the graph never use each other");
