#!/usr/bin/env node
// 2026-12-28: a card in the suggestions drawer offered "Open" twice: the shared extras give an item with a note an Open,
// and the drawer added its own for the item's note on top.
const env = require("./env");
const { VGActions, VGRules } = require("./plugin_stub").load(env.rules);
const { checks, finish } = require("./kit");

const { fails, check } = checks();
const ctx = { api: { openNote() {} } };
const opens = it => {
  const x = VGActions.todayExtras(it, ctx, true);
  return x.more.filter(m => m.key === "open").length + (x.note ? 1 : 0) + (VGActions.todayOpens(it) ? 1 : 0);
};
const kinds = [...new Set([...Object.keys(VGActions.TODAY), ...Object.keys(VGRules.TODAY_GROUP), "map", "link", "orphan"])];
check("there are kinds to try", kinds.length > 5, true);
for (const kind of kinds) for (const path of ["A/B.md", undefined]) {
  if (kind === "approval" || kind === "report" || kind === "job") continue;   // these have their own main button, no Open
  check(`${kind} ${path ? "with" : "without"} a path offers one way to open its note`, opens({ kind, path, key: "k" }), 1);
}
finish(fails, "a card offers one way to open its note");
