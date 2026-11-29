#!/usr/bin/env node
// A line's name on Subway is a control: the pointer says so, hovering says what it does, and clicking it shows that topic,
// with Clear going back (Subway persona round, 2026-11-28: clicking a line name did nothing).
const { sleep, checks, finish, openPage } = require("./kit");
const env = require("./env");
const D = "window.vaultGraph._debug";
(async () => {
  const { fails, ok: check } = checks();
  const tab = await openPage({ html: env.pageWith("", env.data()), mobile: false });
  try {
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000)) throw new Error("the graph didn't mount");
    await tab.ev(`${D}.openView("subway")`); await sleep(2500);
    const mouse = (type, x, y) => tab.send("Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" ? "none" : "left", clickCount: 1 });
    for (let i = 0; i < 4 && await tab.ev(`!!document.querySelector(".vg-tour, .vg-tour-card")`); i++) {
      for (const type of ["keyDown", "keyUp"]) await tab.send("Input.dispatchKeyEvent", { type, key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
      await sleep(400);
    }
    await tab.ev(`${D}.drawNow()`);
    const at = await tab.ev(`(() => { const r = document.querySelector(".vg-root canvas").getBoundingClientRect(), c = document.querySelector(".vg-root canvas");
      for (const s of ${D}.spotList().filter(s => /^Show /.test(s.title || ""))) { const x = r.left + s.x + s.w / 2, y = r.top + s.y + s.h / 2; if (document.elementFromPoint(x, y) === c) return { x, y, title: s.title }; }
      return null; })()`);
    check(at, "a line name on screen is a spot that says what it does (the check can fail)");
    if (at) {
      await mouse("mouseMoved", at.x, at.y); await sleep(300);
      const hover = await tab.ev(`[document.querySelector(".vg-root canvas").style.cursor, [...document.querySelectorAll(".vg-tooltip.is-on, .vg-tip.is-on")].map(t => t.textContent).join(" ")].join("|")`);
      check(hover.startsWith("pointer|"), "the pointer shows it can be clicked: " + hover);
      check(hover.includes(at.title), "hovering says what it does: " + hover);
      await mouse("mousePressed", at.x, at.y); await mouse("mouseReleased", at.x, at.y); await sleep(900);
      const name = at.title.replace(/^Show /, "");
      const status = await tab.ev(`(document.querySelector(".vg-root [data-clear]") || { parentElement: {} }).parentElement.textContent || ""`);
      check(status.includes(name), `clicking it lights that topic: "${status}" should name ${name}`);
    }
  } catch (e) { fails.push(e.message); }
  await tab.close();
  finish(fails, "a Subway line name shows its topic", "subway line names");
})();
