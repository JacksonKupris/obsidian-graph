#!/usr/bin/env node
// "Needs attention" counts what the rings count: a gap to fill (no references, a short note) is listed apart, so the note's
// number agrees with its ring and the ring list (Subway persona round, 2026-11-28: "No references" padded the count).
const { sleep, checks, finish, openPage } = require("./kit");
const env = require("./env");
const D = "window.vaultGraph._debug";
(async () => {
  const { fails, ok: check } = checks();
  const data = env.data(), plain = data.nodes.filter(n => !n.ghost && !n.person && !n.moc && !n.isolated), [both, gap] = plain;
  for (const n of [both, gap]) Object.assign(n, { refs: false, broken: 0, inlinks: 2, outlinks: 2, age: 1, words: 900 });
  both.broken = 1;
  data.said_unlinked = (data.said_unlinked || []).filter(([id]) => id !== both.id && id !== gap.id);
  data.mocs = [];
  const tab = await openPage({ html: env.pageWith("", data), mobile: false });
  try {
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000)) throw new Error("the graph didn't mount");
    await tab.ev(`${D}.openView("2d")`); await sleep(2500);
    const section = async n => { await tab.ev(`${D}.select(${JSON.stringify(n.id)})`); await sleep(300);
      return tab.ev(`(() => { const s = document.querySelector(".vg-inspector .vg-needs"); return [s.querySelector(".vg-ins-h").textContent.trim(), [...s.querySelector(".vg-needs-rows").children].flatMap(c => c.matches("details") ? [...c.querySelector(".ds-more-body").children] : [c]).map(c => c.dataset.problem || "(" + c.textContent + ")").join(",")].join("|"); })()`); };
    const squash = s => s.split(" ").filter(Boolean).join(" ");
    const a = squash(await section(both));
    check(a === "Needs attention 1|broken,(Could also add),refs", "a problem and a gap: only the problem is counted, the gap listed after: " + a);
    const b = squash(await section(gap));
    const row = async (n, broken, to) => { await tab.ev(`(() => { const n = ${D}.nodes.find(x => x.id === ${JSON.stringify(n.id)}); n.broken = ${broken}; n.broken_to = ${JSON.stringify(to)}; ${D}.select(null); })()`); await section(n);
      return tab.ev(`document.querySelector('.vg-inspector [data-problem="broken"] span').textContent`); };
    for (const [n, to, said] of [[1, ["Old Plan"], "Broken link: Old Plan"], [2, ["Old Plan", "Parts"], "2 broken links: Old Plan and Parts"], [4, ["Old Plan", "Parts", "C", "D"], "4 broken links: Old Plan, Parts and 2 more"], [2, [], "2 broken links"]]) {
      const got = await row(both, n, to); check(got === said, `the row names the broken links: "${got}", want "${said}"`); }
    check(b === "Could add 1|refs", "gaps alone don't say the note needs attention: " + b);
  } catch (e) { fails.push(e.message); }
  await tab.close();
  finish(fails, "Needs attention counts what the rings count", "needs count");
})();
