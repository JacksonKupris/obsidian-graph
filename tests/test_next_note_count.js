#!/usr/bin/env node
// "Next to fix" is a queue with an end: broken links come first, the button says how many are left, and it counts down to
// "No more to fix" (Subway persona round, 2026-11-28; every view shares the control).
const { sleep, checks, finish, openPage } = require("./kit");
const env = require("./env");
const D = "window.vaultGraph._debug";
(async () => {
  const { fails, ok: check } = checks();
  const data = env.data(), plain = data.nodes.filter(n => !n.ghost && !n.person && !n.moc && !n.isolated);
  data.nodes.forEach(n => { n.broken = 0; });
  const [start, two, one] = [plain[0], plain[plain.length - 1], plain[plain.length - 2]];
  two.broken = 2; one.broken = 1;
  const tab = await openPage({ html: env.pageWith("", data), mobile: false });
  try {
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000)) throw new Error("the graph didn't mount");
    await tab.ev(`${D}.openView("2d")`); await sleep(2500);
    await tab.ev(`${D}.select(${JSON.stringify(start.id)})`); await sleep(300);
    const button = () => tab.ev(`(() => { const b = document.querySelector(".vg-inspector .vg-next"); return b ? [b.textContent.trim(), b.disabled].join("|") : "(none)"; })()`);
    const left = s => Number((s.match(/^Next to fix · (\d+) left\|false$/) || [])[1]);
    const next = async () => { await tab.ev(`document.querySelector(".vg-inspector .vg-next").click()`); await sleep(250); return tab.ev(`document.querySelector(".vg-inspector .vg-ins-title").textContent`); };
    const first = left(await button());
    check(first > 2, `the button says how many are left: ${await button()}`);
    const ringed = (await tab.ev(`${D}.attention().map(a => a.id)`)).filter(id => id !== start.id).length;
    check(first === ringed, `one list, one count: the button says ${first} left, ${ringed} other notes are marked "to fix"`);
    if (first > 2) {
      check((await next()) === two.name, `the note with the most broken links comes first: expected ${two.name}`);
      check(left(await button()) === first - 1, `the count goes down by one: ${await button()}`);
      check((await next()) === one.name, `then the other broken one: expected ${one.name}`);
      const seen = new Set([start.name, two.name, one.name]);
      for (let i = 0; i < first && !/true$/.test(await button()); i++) { const t = await next(); check(!seen.has(t), `no note comes round twice: ${t}`); seen.add(t); }
      check((await button()) === "No more to fix|true", `the queue ends: ${await button()}`);
      check(seen.size === first + 1, `it showed as many as it said: ${seen.size - 1} of ${first}`);
    }
  } catch (e) { fails.push(e.message); }
  await tab.close();
  finish(fails, "Next note is a counted queue, broken links first", "next note count");
})();
