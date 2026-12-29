#!/usr/bin/env node
// One button on one screen: the toolbar, the buttons under a view's picture and the buttons in its cards share one shape,
// edge, fill, weight and the app's typeface (five styles on one screen, seen on the phone 2026-12-28). A chosen or main
// button may differ in colour. Both themes on purpose (this PC is dark, GitHub's browser light): the view shown paints its
// own dark room, so in a light theme its buttons are dark inside it, and there fill and edge colour follow the room.
//   node tests/test_one_button.js        exit 0 = pass
const { sleep, checks, finish, openPage } = require("./kit"), env = require("./env");
const { fails, ok } = checks();
const D = "window.vaultGraph._debug";
const LOOKS = `(() => { const out = {}; for (const [where, sel] of Object.entries({ toolbar: ".vg-toolbar > .vg-ibtn, .vg-searchbtn", view: ".vg-lib .vgv-controls button", card: ".vg-lib .vgv-insights button" }))
  for (const b of document.querySelectorAll(sel)) { if (!b.offsetParent || b.classList.contains("is-main") || b.getAttribute("aria-pressed") === "true" || b.disabled) continue;
    const s = getComputedStyle(b); (out[where] = out[where] || {})[[s.borderTopLeftRadius, s.borderTopWidth, s.borderTopColor, s.backgroundColor, s.fontWeight].join(" | ")] = s.fontFamily.split(",")[0].replace(/["']/g, ""); }
  return out; })()`;
const sum = c => (c.match(/[0-9]+/g) || []).slice(0, 3).reduce((a, b) => a + +b, 0);
(async () => {
  for (const theme of ["dark", "light"]) {
    const tab = await openPage({ html: env.page(), width: 1280, height: 800 });
    try {
      await tab.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme }] });
      if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000)) throw new Error("the graph didn't mount");
      await tab.ev(`document.querySelectorAll(".vg-tour").forEach(x => x.remove())`);
      // Obsidian sets its own interface font; the page has to hand that on too
      await tab.ev(`document.querySelector(".vg-root").style.setProperty("--font-interface", "Georgia")`);
      await tab.ev(`${D}.setView("slime")`);
      ok(await tab.waitFor(`document.querySelector(".vg-lib .vgv-controls button:not(.is-main)") ? 1 : 0`, 30000), theme + ": the view has buttons");
      await sleep(500);
      await tab.ev(`[...document.querySelectorAll(".vg-lib .vgv-controls button")].find(b => b.textContent === "What is this?")?.click()`);
      ok(await tab.waitFor(`document.querySelector(".vg-lib .vgv-insights button") ? 1 : 0`, 15000), theme + ": the view's card has buttons");
      await sleep(500);
      const s = await tab.ev(LOOKS), keys = w => Object.keys(s[w] || {}), saw = JSON.stringify(s);
      for (const w of ["toolbar", "view", "card"]) ok(s[w], theme + ": there are " + w + " buttons to look at: " + saw);
      ok(new Set([...keys("view"), ...keys("card")]).size === 1, theme + ": the view and its card use one style: " + saw);
      const shared = k => { const p = k.split(" | "); return theme === "dark" ? k : [p[0], p[1], p[4]].join(" | "); };
      ok(new Set(["toolbar", "view", "card"].flatMap(keys).map(shared)).size === 1, theme + ": the toolbar matches them: " + saw);
      // no bright edge round a dark button
      for (const k of keys("view")) { const p = k.split(" | "); ok(sum(p[2]) - sum(p[3]) < 240, theme + ": the edge suits the fill: " + k); }
      ok(Object.values(s.view || {})[0] === "Georgia", theme + ": the view's buttons use the app's interface font: " + saw);
    } catch (e) { fails.push(theme + " crashed: " + e.message); }
    await tab.close();
  }
  finish(fails, "one button style: toolbar, view and card", "one button");
})();
