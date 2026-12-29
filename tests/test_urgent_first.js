#!/usr/bin/env node
// Urgent work sat under "Later" (2026-12-28): Today's picks are saved for the day, so work marked urgent after that could
// not get in, and the one-of-each-kind rule pushed a second urgent task down. Urgent work comes first, saved picks or not.
//   node tests/test_urgent_first.js        exit 0 = pass
const { checks, finish } = require("./kit"), env = require("./env"), stub = require("./plugin_stub");
const { drawPanel } = require("./drawer_stub");
const { fails, ok: check } = checks();
(async () => {
  const { VaultGraphSuggestView, VGRules } = stub.load(env.rules);
  const item = (key, kind, more) => ({ key, kind, title: key, text: key, ids: [], ...more });
  const chores = ["a", "b", "c"].map(k => item(k, "carried"));
  const alarm = item("alarm", "task", { urgent: true }), second = item("second", "task", { urgent: true });
  const many = [item("m1", "review"), item("m2", "backlog"), item("m3", "inbox"), item("m4", "report"), item("m5", "job"), alarm, second];
  const keys = l => l.map(q => q.key).join();
  check(keys(VGRules.todayPick(many)).startsWith("alarm,second,"), "both urgent items are picked first: " + keys(VGRules.todayPick(many)));
  const saved = VGRules.todayPick(chores);
  const now = VGRules.urgentFirst(saved, [alarm, ...chores]);
  check(keys(now) === "alarm,a,b" && now[0].done === false, "urgent work arriving later takes the first place, three still: " + keys(now));
  const oneDone = VGRules.urgentFirst([{ ...chores[0], done: true }, chores[1], chores[2]], [alarm, second, ...chores]);
  check(keys(oneDone) === "a,alarm,second", "a done pick stays, urgent takes the open places: " + keys(oneDone));
  const allDone = VGRules.urgentFirst(chores.map(c => ({ ...c, done: true })), [alarm]);
  check(keys(allDone) === "a,b,c,alarm", "urgent work after all three are done still shows: " + keys(allDone));
  check(keys(VGRules.urgentFirst(saved, chores)) === "a,b,c", "nothing urgent leaves the picks alone");

  // the real path: the panel, with picks saved before the alarm was written down
  const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const path = `01-Daily/Journal/${day}.md`, task = (text, line) => ({ mark: " ", text, line, section: "Today's Tasks" });
  const hq = tasks => ({ date: day, journals: [{ path, date: day, tasks }], standups: [], projects: [], reviews: [], reports: [], backlog: [], inbox: [], jobs: [], automations: [] });
  const data = tasks => ({ nodes: [], links: [], clusters: [], mocs: [], quality: { stale_days: 90, stub_words: 20 }, hq: hq(tasks) });
  const before = ["sweep", "tidy", "file"].map(task);
  const picked = VGRules.todayPick(VGRules.todayList(data(before), { today: day }));
  check(picked.length === 3, "three chores are picked before the alarm: " + keys(picked));
  const after = data([...before, task("The server outage needs a fix", 9)]);
  const said = await drawPanel(VaultGraphSuggestView, { data: after, ctx: { api: {}, data: after }, shared: { cosmos: { daily: { date: day, quests: picked } } } });
  const at = said.indexOf("server outage"), later = said.indexOf("Later ·");
  check(at >= 0 && later >= 0 && at < later, "the panel lists the urgent task in Today, above Later: " + said.slice(0, 500));
  finish(fails, "urgent work comes first, even after the day's picks were saved", "urgent first");
})().catch(e => { console.log(e.stack); process.exit(1); });
