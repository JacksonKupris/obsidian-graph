#!/usr/bin/env node
// A button in a view from the library looks like the plugin's own buttons: same corners, border and typeface.
// The toolbar, the buttons under a view's picture and the buttons in its cards share one shape, edge, fill and weight
// (five styles on one screen, seen on the phone 2026-12-28). A chosen or main button may differ in colour.
//   node tests/test_one_button.js        exit 0 = pass
const { sleep, checks, finish, openPage } = require("./kit"), env = require("./env");
const { fails, ok } = checks();
const D = "window.vaultGraph._debug";
(async () => {
  const tab = await openPage({ html: env.page(), width: 1280, height: 800 });
  try {
    if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000)) throw new Error("the graph didn't mount");
    await tab.ev(`document.querySelectorAll(".vg-tour").forEach(x => x.remove())`);
    // Obsidian sets its own interface font; the page has to hand that on too
    await tab.ev(`document.querySelector(".vg-root").style.setProperty("--font-interface", "Georgia")`);
    await tab.ev(`${D}.setView("slime")`);
    ok(await tab.waitFor(`document.querySelector(".vg-lib .vgv-controls button:not(.is-main)") ? 1 : 0`, 15000), "the view has a plain button to compare");
    await sleep(500);
    const r = await tab.ev(`(() => { const own = document.createElement("button"); own.className = "vg-btn"; own.textContent = "x"; document.querySelector(".vg-root").appendChild(own);
      const look = e => { const s = getComputedStyle(e); return { radius: s.borderTopLeftRadius, border: s.borderTopColor, font: s.fontFamily.split(",")[0].replace(/["']/g, "") }; };
      return { own: look(own), view: look(document.querySelector(".vg-lib .vgv-controls button:not(.is-main)")) }; })()`);
    for (const k of ["radius", "border"]) ok(r.view[k] === r.own[k], `${k}: the view's button has ${r.view[k]}, the plugin's ${r.own[k]}`);
    ok(r.view.font === "Georgia", `font: the view's button is set in ${r.view.font}, not the app's interface font`);
    await tab.ev(`document.querySelector(".vg-root > .vg-btn, .vg-root > button.vg-btn")?.remove()`);
    await tab.ev(`[...document.querySelectorAll(".vg-lib .vgv-controls button")].find(b => b.textContent === "What is this?")?.click()`);
    ok(await tab.waitFor(`document.querySelector(".vg-lib .vgv-insights button") ? 1 : 0`, 15000), "the view's card has buttons to compare");
    await sleep(500);
    const seen = await tab.ev(`(() => { const out = {}; for (const [where, sel] of Object.entries({ toolbar: ".vg-toolbar > .vg-ibtn, .vg-searchbtn", view: ".vg-lib .vgv-controls button", card: ".vg-lib .vgv-insights button" }))
      for (const b of document.querySelectorAll(sel)) { if (!b.offsetParent || b.classList.contains("is-main") || b.getAttribute("aria-pressed") === "true" || b.disabled) continue;
        const s = getComputedStyle(b); (out[where] = out[where] || {})[[s.borderTopLeftRadius, s.borderTopWidth, s.borderTopColor, s.backgroundColor, s.fontWeight].join(" | ")] = b.textContent.trim() || b.getAttribute("aria-label"); }
      return out; })()`);
    for (const w of ["toolbar", "view", "card"]) ok(seen[w], "there are " + w + " buttons to look at: " + JSON.stringify(seen));
    const styles = new Set(Object.values(seen).flatMap(o => Object.keys(o)));
    ok(styles.size === 1, "one button style on the screen, saw " + styles.size + ": " + JSON.stringify(seen));
  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close(); finish(fails, "one button style: toolbar, view and card", "one button");
})();
