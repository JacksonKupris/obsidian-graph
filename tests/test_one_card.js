#!/usr/bin/env node
// The side panel shows today's work one card at a time, from the same list as Vault HQ: Do it, Later, or Not this,
// and the following one takes its place. Later works for a link suggestion too, not only for a task.
//   node tests/test_one_card.js      exit 0 = pass
const { checks, finish } = require("./kit"), { drawPanel } = require("./drawer_stub");
const { fails, that } = checks(), check = (ok, what) => that(what, ok);
const stub = require("./plugin_stub"), env = require("./env");
const { VGRules, VaultGraphSuggestView } = stub.load(env.rules);

const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const task = (text, line) => ({ mark: " ", text, line, section: "Today's Tasks" });
const data = { clusters: [], mocs: [], quality: { stale_days: 90, stub_words: 20 },
  nodes: [{ id: "a.md", name: "Deposit rules" }, { id: "b.md", name: "Lease template" }],
  links: [{ source: "a.md", target: "b.md", kind: "gap", why: "both cover deposits" }],
  hq: { date: day, journals: [{ path: `01-Daily/Journal/${day}.md`, date: day, tasks: ["sweep", "tidy", "file"].map((t, i) => task(t, i + 1)) }], standups: [], projects: [], reviews: [], reports: [], backlog: [], inbox: [], jobs: [], automations: [] } };
const shared = { review: { hq: {} }, cosmos: {} }, hidden = [];
const api = { hqMark: async (k, m) => { shared.review.hq[k] = `${m}:${day}`; }, setTaskStatus: async () => {}, openNote: () => {}, linkNotes: async () => {}, dismiss: async () => {} };
const ctx = { api, data, done() {}, fail: m => { throw new Error(m); }, ask: async () => true };
const all = (el, cls, out = []) => { if (el.cls && el.cls.split(" ").includes(cls)) out.push(el); el.kids.forEach(k => all(k, cls, out)); return out; };
const buttons = (el, out = []) => { if (el.onclick && el.text) out.push(el); el.kids.forEach(k => buttons(k, out)); return out; };

(async () => {
  const draw = async () => {
    await drawPanel(VaultGraphSuggestView, { data, ctx, shared });
    const view = drawPanel.view; view.plugin.hideGameItem = async k => { hidden.push(k); shared.cosmos.hidden = [...hidden]; };
    const cards = all(view.contentEl, "vg-s-questcard");
    return { cards, said: view.contentEl.words(), title: cards[0] ? all(cards[0], "vg-s-t")[0].text : "",
      press: async name => { const b = buttons(cards[0]).find(x => x.text === name); check(!!b, `the card has a ${name} button: ${buttons(cards[0]).map(x => x.text)}`); if (b) await b.onclick(); } };
  };
  const list = VGRules.todayList(data, { today: day }), kinds = new Set(list.map(it => it.kind));
  check(list.some(it => it.group === "today"), "the list holds tasks: " + [...kinds]);
  check(kinds.has("link"), "the list holds a link suggestion: " + [...kinds]);
  const seen = [];
  for (let i = 0; i < list.length; i++) {
    const c = await draw();
    check(c.cards.length === 1, `one card at a time, got ${c.cards.length}`);
    check(!c.said.includes("Later ·"), "no second list under the card");
    if (c.cards.length !== 1) break;
    seen.push(c.title); await c.press("Later");
  }
  check(new Set(seen).size === list.length, `each Later brings the following card, all ${list.length}: ${seen}`);
  const done = await draw();
  check(done.cards.length === 0 && /Nothing left today/.test(done.said), "after the last one it says so: " + done.said.slice(-200));
  check(!VGRules.todayList(data, { today: day, review: shared.review }).length, "Later holds in the shared list too, so Vault HQ and the graph agree");

  shared.review.hq = {};
  const first = await draw(), was = first.title; await first.press("Not this");
  check(hidden.length === 1 && (await draw()).title !== was, "Not this takes the card away and shows the following one");
  finish(fails, "the panel gives one card at a time", "one card");
})().catch(e => { console.log(e.stack); process.exit(1); });
