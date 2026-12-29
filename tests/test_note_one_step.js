#!/usr/bin/env node
// The top of the side panel is about the open note only, and shows its one next step. The note's other steps and its
// other actions are folded under one More, so nothing is lost and nothing competes with the step.
//   node tests/test_note_one_step.js      exit 0 = pass
const { checks, finish } = require("./kit"), { drawPanel } = require("./drawer_stub");
const { fails, that } = checks(), check = (ok, what) => that(what, ok);
const stub = require("./plugin_stub"), env = require("./env");
const { VaultGraphSuggestView } = stub.load(env.rules);

// a note with several things to do: a suggested link, long unedited, no references, no topic note
const note = { id: "a.md", name: "Deposit rules", tasks: 0, refs: false, isolated: true, age: 400, inlinks: 0, outlinks: 0, cluster: null };
const data = { clusters: [], mocs: [], quality: { stale_days: 90, stub_words: 20 },
  nodes: [note, { id: "b.md", name: "Lease template", age: 1 }],
  links: [{ source: "a.md", target: "b.md", kind: "gap", why: "both cover deposits" }] };
const all = (el, cls, out = []) => { if (el.cls && el.cls.split(" ").includes(cls)) out.push(el); el.kids.forEach(k => all(k, cls, out)); return out; };

(async () => {
  await drawPanel(VaultGraphSuggestView, { data, note, ctx: { api: {}, data } });
  const top = drawPanel.view.contentEl.kids, end = top.findIndex(k => /^Today /.test(k.text));
  check(end > 0, "the panel has the note's part above Today");
  const part = top.slice(0, end), shown = part.filter(k => k.cls.split(" ").includes("vg-s-card")), more = part.filter(k => k.cls === "vg-s-more");
  check(shown.length === 1, `one next step for the open note, got ${shown.length}: ${shown.map(c => c.words())}`);
  check(more.length === 1, "the rest are under one More");
  if (shown.length === 1 && more.length === 1) {
    check(/Link Lease template/.test(shown[0].words()), "the step shown is the best one: " + shown[0].words());
    const rest = all(more[0], "vg-s-card").map(c => c.words()).join(" / ");
    check(/Not edited in 400 days/.test(rest) && /No references/.test(rest), "the other steps are still there under More: " + rest);
    check(all(more[0], "vg-s-noteacts").length === 1, "and so are the note's own actions");
    check(all(part[0], "vg-s-noteacts").length === 0, "which no longer sit above the step");
  }
  finish(fails, "the panel shows the open note's one next step", "one step");
})().catch(e => { console.log(e.stack); process.exit(1); });
