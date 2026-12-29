#!/usr/bin/env node
// A missing note whose name is part of a person's name ("Jackson", with "Jackson Kupris" in People) is not offered as a note to
// write: that made a second note for the same person (2026-12-28). The offer points the links at the person instead, keeping
// what each link showed. Obsidian does not follow aliases when it resolves a link, so the links themselves are rewritten.
//   node tests/test_point_links.js        exit 0 = pass
const fs = require("fs"), os = require("os"), path = require("path");
const { checks, finish, sleep } = require("./kit"), env = require("./env"), stub = require("./plugin_stub");
const { fails, ok: check } = checks();
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vg-point-"));
  try {
    const { Plugin, VGRules, VGActions, TFile } = stub.load(env.rules);
    const person = (id, name) => ({ id, name, person: true }), note = (id, name) => ({ id, name });
    const data = { nodes: [person("People/Jackson Kupris.md", "Jackson Kupris"), person("People/John Ruff.md", "John Ruff"), person("People/John Anthony.md", "John Anthony"), note("Kiosk Setup.md", "Kiosk Setup")],
      links: [], wanted: ["Jackson", "John", "Kiosk", "Jack"].map(n => ({ id: n, name: n, creatable: true, refs: ["A.md", "B.md", "C.md"] })) };
    const list = VGRules.todayList(data, {}), of = id => list.filter(i => i.id === id && (i.kind === "write" || i.kind === "point"));
    check(of("Jackson").length === 1 && of("Jackson")[0].kind === "point" && of("Jackson")[0].to === "People/Jackson Kupris.md", "Jackson is offered as the person, got " + JSON.stringify(of("Jackson").map(i => i.title)));
    check(of("John").map(i => i.kind + " " + i.to).sort().join() === "point People/John Anthony.md,point People/John Ruff.md", "two Johns: a pick, got " + JSON.stringify(of("John").map(i => i.title)));
    check(of("Kiosk").map(i => i.kind).join() === "write", "a word of an ordinary note is still written: " + JSON.stringify(of("Kiosk").map(i => i.kind)));
    check(of("Jack").map(i => i.kind).join() === "write", "half a word is not a name: " + JSON.stringify(of("Jack").map(i => i.kind)));

    const put = (p, text) => { fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true }); fs.writeFileSync(path.join(dir, p), text); };
    const read = p => fs.readFileSync(path.join(dir, p), "utf8");
    const before = "Met [[Jackson]], [[jackson|JK]] and ![[Jackson#Today]].\n| [[Jackson\\|him]] |\nCode `[[Jackson]]` stays, so does [[Jackson Smith]].\n```\n[[Jackson]]\n```\n";
    put("A.md", before); put("B.md", "Nothing here, only Jackson in words.\n"); put("People/Jackson Kupris.md", "# Jackson Kupris\n");
    const app = stub.liveVault(dir, TFile), p = new Plugin();
    p.app = app; p.indexSettled = async () => {}; p.publish = async () => {}; p.wrapWriteActions();
    const c = { api: { pointLinks: (name, to, alias) => p.pointLinks(name, to, alias), lastUndo: () => p.lastUndo(), undo: id => p.undo(id) }, ask: async () => true, done: () => {}, fail: m => fails.push(m) };
    const item = { kind: "point", id: "Jackson", name: "Jackson", to: "People/Jackson Kupris.md", toName: "Jackson Kupris", only: true, refs: ["A.md"], title: "t" };
    check(await VGActions.runToday(item, c), "the action ran");
    await sleep(30);
    check(read("A.md") === "Met [[Jackson Kupris|Jackson]], [[Jackson Kupris|JK]] and ![[Jackson Kupris#Today|Jackson]].\n| [[Jackson Kupris\\|him]] |\nCode `[[Jackson]]` stays, so does [[Jackson Smith]].\n```\n[[Jackson]]\n```\n", "links rewritten, got: " + read("A.md"));
    check(/aliases:[\s\S]*Jackson/.test(read("People/Jackson Kupris.md")), "the name became an alias: " + read("People/Jackson Kupris.md"));
    check(read("B.md") === "Nothing here, only Jackson in words.\n", "plain words are left alone");
    await c.api.undo(p.lastUndo()); await sleep(30);
    check(read("A.md") === before, "Undo puts the note back");
    check(read("People/Jackson Kupris.md") === "# Jackson Kupris\n", "and the person's note");
  } catch (e) { fails.push("crashed: " + e.stack); }
  fs.rmSync(dir, { recursive: true, force: true });
  finish(fails, "a part of a person's name points at the person");
})();
