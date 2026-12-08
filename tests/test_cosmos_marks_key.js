#!/usr/bin/env node
// Cosmos hides the legend, so How to read this is its key: the ring colours by reason, flares, dotted lines, task dots and "healthy"
// (bewildered and explainer personas, 2026-11-25: numbered coloured rings and other marks had no key).
const { sleep, checks, finish, openPage } = require("./kit");
const env = require("./env");
const D = "window.vaultGraph._debug";
(async () => {
  const tab = await openPage({ html: env.pageWith("", env.data()) });
  const { fails, ok: check } = checks();
  try {
    if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000)) throw new Error("the graph didn't mount");
    await tab.ev(`${D}.openView("cosmos")`); await sleep(2000);
    check(await tab.ev(`${D}.ringMarks().notes`) > 0, "the sample draws rings in Cosmos (the test can't fail without them)");
    await tab.ev(`document.querySelector(".vg-viewhelp").click()`); await sleep(300);
    const r = await tab.ev(`(() => { const c = document.querySelector(".vg-viewcard"), names = [...c.querySelectorAll(".vg-lg-attn-name")];
      return { open: !c.hidden, text: c.textContent, names: names.map(n => n.textContent), dots: names.every(n => parseFloat(getComputedStyle(n, "::before").width) > 5) }; })()`);
    check(r.open, "the card is open");
    check(r.names.length > 0 && r.dots, "each ring colour is shown with its reason: " + JSON.stringify(r.names));
    check(new Set(r.names).size === r.names.length, "each reason is listed once");
    for (const [what, re] of [["rings", /ring around a note/i], ["flares", /flare/i], ["dotted lines", /dotted .*suggested link/i], ["task dots", /open tasks/i], ["healthy", /healthy.*on a map.*two links.*180 days/i], ["centre", /glow in the middle/i]])
      check(re.test(r.text), "the card explains the " + what);
  } catch (e) { fails.push(e.message); }
  await tab.close();
  finish(fails, "the Cosmos card is a key for its marks", "cosmos key");
})();
