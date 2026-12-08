#!/usr/bin/env node
// One set of plain names for link problems (2D persona round, 2026-11-28: "unlinked", "orphans" and "hard to find" read
// as three counts of one thing). The words live in VGRules.LINK_WORDS; no screen writes its own.
const fs = require("fs"), path = require("path");
const { checks, finish } = require("./kit");
const { fails, ok: check } = checks();
const src = path.join(__dirname, "..", "src");
const files = ["core/rules.js", ...fs.readdirSync(path.join(src, "graph", "view")).filter(f => f.endsWith(".js")).map(f => "graph/view/" + f)];
const text = Object.fromEntries(files.map(f => [f, fs.readFileSync(path.join(src, f), "utf8")]));
for (const f of files) for (const bad of ["\"Orphans", "Orphans,", "stale, orphans", "\"Hard to find\""]) check(!text[f].includes(bad), f + " still names it " + bad);
check(/noIn: "Nothing links here"/.test(text["core/rules.js"]), "the shared words name notes nothing links to");
check(/oneWay: "Links out, nothing links back"/.test(text["core/rules.js"]), "and notes that only link out");
for (const [f, use] of [["graph/view/00-core.js", "LINK_WORDS.noIn"], ["graph/view/50-cosmos.js", "LINK_WORDS.noIn"], ["graph/view/60-lenses.js", "LINK_WORDS.oneWay"]])
  check(text[f].includes(use), f + " uses " + use);
finish(fails, "Link problems have one set of names", "link names");
