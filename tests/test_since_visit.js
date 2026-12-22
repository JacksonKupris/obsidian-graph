#!/usr/bin/env node
// "What changed" in Insights: notes made and changed since this device last opened the graph, each count opening its notes.
// The day is kept per device and per vault; opening twice in one day keeps the earlier day; a first visit shows no such part.
const { sleep, checks, finish, openPage } = require("./kit"), env = require("./env"), { VGRules: R } = require("./plugin_stub").load(env.rules);
const { fails, ok: check } = checks();
const D = "window.vaultGraph._debug";
// ---- the rule
const same = (a, b, m) => check(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)}`);
same(R.nextVisit(null, "2026-12-12"), { day: "2026-12-12", before: null }, "a first visit has nothing before it");
same(R.nextVisit({ day: "2026-12-10", before: "2026-12-01" }, "2026-12-12"), { day: "2026-12-12", before: "2026-12-10" }, "a new day looks back to the last one");
same(R.nextVisit({ day: "2026-12-12", before: "2026-12-10" }, "2026-12-12"), { day: "2026-12-12", before: "2026-12-10" }, "the same day again changes nothing");
same(R.nextVisit({ day: "2027-01-01" }, "2026-12-12"), { day: "2026-12-12", before: null }, "a day in the future is not used");
for (const bad of [{}, { day: 5 }, { day: "soon" }, "x", []]) same(R.nextVisit(bad, "2026-12-12"), { day: "2026-12-12", before: null }, "a damaged entry reads as none");
const some = [{ id: "a", born: "2026-12-11", edited: "2026-12-12" }, { id: "b", born: "2026-01-01", edited: "2026-12-10" }, { id: "c", born: "2026-01-01", edited: "2026-12-09" }, { id: "p", person: true, born: "2026-12-12" }, { id: "g", ghost: true, edited: "2026-12-12" }, { id: "m", moc: true, edited: "2026-12-12" }, { id: "d", born: "2026-12-12" }];
const got = R.sinceVisit(some, "2026-12-10");
same([got.made.map(n => n.id), got.edited.map(n => n.id)], [["d", "a"], ["b"]], "new notes newest first, a new note is not also a changed one, only notes count");
same(R.sinceVisit(some, null), { made: [], edited: [] }, "no earlier day, nothing to list");

// ---- the card
const data = env.data(), DAY = env.FIXED_DAY || data.date, KEY = `vault-graph-visit:${data.vault}`;
const back = n => { const d = new Date(`${DAY}T12:00:00`); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };
data.nodes = data.nodes.map(n => ({ ...n }));
const plain = data.nodes.filter(n => !n.person && !n.ghost && !n.moc);
plain.forEach(n => { n.born = back(300); n.edited = back(200); });
plain[0].born = plain[0].edited = back(1); plain[1].born = plain[1].edited = back(2); plain[2].edited = back(1);
data.changes = { since: back(4), linked_delta: 2, new_notes: [plain[0].id], acted: [`${plain[3].id}|${plain[4].id}`], quiet: [plain[5].id], gaps_closed: [], gaps_new: [] };
const open = async kept => {
  const store = kept === undefined ? "" : `<script>localStorage.setItem(${JSON.stringify(KEY)}, ${JSON.stringify(JSON.stringify(kept))})</script>`;
  const html = env.atDay(env.pageWith("", data), DAY).replace("<head>", () => `<head>${store}`);
  const tab = await openPage({ html });
  if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000)) throw new Error("the graph didn't mount");
  await tab.ev(`document.querySelector('.vg-tab[data-tab="insights"]').click()`); await sleep(300);
  return tab;
};
const text = `[...document.querySelectorAll('[data-panel="insights"] .vg-card')].filter(c => /^What changed/.test(c.textContent)).map(c => c.innerText).join("|")`;
(async () => {
  let tab;
  try {
    tab = await open({ day: back(3), before: null });
    const t = await tab.ev(text);
    check(/Since you last opened this/i.test(t) && /2 new notes/.test(t) && /1 note changed/.test(t), "it counts what is new and changed since the last visit: " + t);
    check((t.match(/new note/g) || []).length === 1, "new notes are said once, not again under the analysis: " + t);
    check(/2 more linked notes/.test(t) && /1 suggestion acted on/.test(t), "what the analysis found is under it: " + t);
    const kept = JSON.parse(await tab.ev(`localStorage.getItem(${JSON.stringify(KEY)})`));
    same(kept, { day: DAY, before: back(3) }, "today is kept as the day of this visit");
    const rows = await tab.ev(`[...document.querySelectorAll("[data-ch]")].length`);
    check(rows >= 4, "every line of the card is a row to press: " + rows);
    await tab.ev(`document.querySelector('[data-ch="made"]').click()`); await sleep(200);
    same(await tab.ev(`[...${D}.st.multi].sort()`), [plain[0].id, plain[1].id].sort(), "pressing the count selects those notes");
    await tab.close();
    // the first analysis on a device never opened before: nothing to compare with at all, and the graph still opens
    const had = data.changes; data.changes = { since: null };
    tab = await open(undefined); check(await tab.ev(text) === "", "nothing earlier: no card"); await tab.close(); data.changes = had;
    tab = await open({ day: back(-1), before: null });
    const none = await tab.ev(text);
    check(!/last opened/i.test(none) && /1 new note/.test(none), "with no earlier visit the analysis lists the new notes itself: " + none);
  } catch (e) { fails.push("crashed: " + e.message); }
  if (tab) await tab.close(); finish(fails, "Insights says what changed since this device last looked, and each count opens its notes");
})();
