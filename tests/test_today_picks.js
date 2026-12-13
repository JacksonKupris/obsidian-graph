#!/usr/bin/env node
// What Today suggests comes from things the person decided (a due date, a priority mark, an urgent word from their own
// rules, last standup's plan, what they left open last time), never from a word that happens to be in the title.
//   node tests/test_today_picks.js
const { checks, finish } = require("./kit"), env = require("./env"), build = require("../build");
const { fails, ok: check } = checks();
try {
  const R = new Function(`${build.rulesSource(env.rules)}; return VGRules;`)();
  check(typeof R.todayPicks === "function", "VGRules.todayPicks should exist");
  const day = "2026-12-08";
  const carried = (title, age, more) => ({ key: `carried|${title}`, kind: "carried", title, text: title, age, date: `2026-12-0${8 - Math.min(age, 7)}`, ...more });
  const list = [
    carried("Future project: something went wrong with an issue", 33),
    carried("left over from last time", 1),
    carried("older leftover", 6),
    carried("renew the thing 📅 2026-12-08", 20),
    carried("late one [due:: 2026-12-01]", 90),
    carried("big one ⏫", 25),
    carried("not yet due 📅 2027-01-01", 12),
    { key: "plan|a", kind: "plan", title: "from the standup", text: "from the standup" },
  ];
  const picks = R.todayPicks(list, { day, max: 9 });
  const titles = picks.map(p => p.it.title);
  check(!titles.some(t => t.startsWith("Future project") || t.startsWith("older leftover") || t.startsWith("not yet due")), `nothing is suggested for its words or its age alone: ${titles}`);
  check(titles.join("|") === "late one [due:: 2026-12-01]|renew the thing 📅 2026-12-08|big one ⏫|from the standup|left over from last time", `overdue, due, priority, planned, then last time: ${titles}`);
  check(/^Overdue/.test(picks[0].why) && picks[1].why === "Due today" && picks[2].why === "High priority" && picks[3].why === "In your last standup's plan" && /^Left open/.test(picks[4].why), `each says why: ${picks.map(p => p.why)}`);
  check(R.todayPicks(list, { day }).length === 3, "three at most");
  check(R.plainTask("renew the thing ⏫ 📅 2026-12-08 [priority:: high]") === "renew the thing", `marks stay out of the title: "${R.plainTask("renew the thing ⏫ 📅 2026-12-08 [priority:: high]")}"`);
  // Recently opened: the notes you opened last, without today's journal (it has its own button) or the vault's plumbing
  const recent = R.recentNotes(["Daily/2026/12-December/Journal/2026-12-08.md", "Systems/Kiosk/Printer Fault.md", "_templates/Note.md", "Systems/Kiosk/Printer Fault.md", "a.png", ".trash/x.md", "B.md", "C.md", "D.md", "E.md", "F.md"], { day });
  check(recent.map(r => r.title).join() === "Printer Fault,B,C,D,E", `five real notes, newest first: ${recent.map(r => r.title)}`);
} catch (e) { fails.push("crashed: " + e.message); }
finish(fails, "Today suggests only what you decided: due, priority, urgent, planned, left open", "today picks");
