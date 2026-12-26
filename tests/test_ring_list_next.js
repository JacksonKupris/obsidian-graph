#!/usr/bin/env node
// The list behind a ring's number says why each note is in it, offers the one to start with, and a note opened from it
// leads back to it, by Escape or by its own button (Subway persona round, 2026-11-28).
const { openKey, sleep, checks, finish, openPage } = require("./kit");
const env = require("./env");
const D = "window.vaultGraph._debug", BOX = `document.querySelector(".vg-inspector")`;
(async () => {
  const { fails, ok: check } = checks();
  for (const phone of [false, true]) {
    const name = phone ? "phone" : "desktop";
    const tab = await openPage({ html: env.pageWith(phone ? "mobile: true," : "", env.data()), mobile: phone });
    try {
      await tab.send("Emulation.setDeviceMetricsOverride", { width: phone ? 390 : 1280, height: phone ? 800 : 800, deviceScaleFactor: 1, mobile: phone });
      if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000)) throw new Error("the graph didn't mount");
      await tab.ev(`${D}.openView("2d")`); await sleep(3500);
      const esc = async () => { for (const type of ["keyDown", "keyUp"]) await tab.send("Input.dispatchKeyEvent", { type, key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }); await sleep(400); };
      for (let i = 0; i < 4 && await tab.ev(`!!document.querySelector(".vg-tour, .vg-tour-card")`); i++) await esc();   // the tour is the top layer: leave it the way a person does
      await openKey(tab);
      const b = await tab.ev(`(() => { const b = ${D}.ringBadges().slice().sort((a, b) => b.ids.length - a.ids.length).find(b => { const c = document.querySelector(".vg-root canvas"), o = c.getBoundingClientRect(), e = document.elementFromPoint(o.left + b.x, o.top + b.y); return e && e.tagName === "CANVAS"; }); const r = document.querySelector(".vg-root canvas").getBoundingClientRect(); return b && { x: r.left + b.x, y: r.top + b.y, n: b.ids.length }; })()`);
      check(b && b.n > 1, `${name}: a ring number is on screen (the check can fail)`);
      for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: b.x, y: b.y, button: "left", clickCount: 1 });
      await sleep(500);
      const list = JSON.parse(await tab.ev(`JSON.stringify({ title: ${BOX}.querySelector(".vg-ins-title").textContent, rows: [...${BOX}.querySelectorAll(".vg-ins-sec [data-id]")].map(r => ({ id: r.dataset.id, text: r.innerText.replace(/\\s+/g, " ").trim(), name: window.vaultGraph._debug.nameOfNote(r.dataset.id) })), first: (${BOX}.querySelector(".vg-multi-first") || {}).textContent || "" })`));
      check(list.rows.length === b.n, `${name}: the list has a row for each note: ${list.rows.length} of ${b.n}`);
      check(list.rows.every(r => r.text.length > r.name.length + 3), `${name}: each row gives its reason: ${JSON.stringify(list.rows.map(r => r.text))}`);
      check(/^Start with /.test(list.first.trim()), `${name}: the list says where to start: "${list.first}"`);
      const open = () => tab.ev(`${BOX}.querySelector(".vg-multi-first").click()`);
      const title = () => tab.ev(`${BOX}.hidden ? "(closed)" : ${BOX}.querySelector(".vg-ins-title").textContent`);
      await open(); await sleep(500);
      check((await title()) !== list.title, `${name}: it opens a note: ${await title()}`);
      await tab.ev(`(() => { const e = ${BOX}.querySelector(".vg-multi-back"); if (e) e.click(); })()`); await sleep(500);
      check((await title()) === list.title, `${name}: the note's button goes back to the list: ${await title()}`);
      await open(); await sleep(500);
      await esc();
      check((await title()) === list.title, `${name}: Escape from a note goes back to the list: ${await title()}`);
      await esc();
      check((await title()) === "(closed)", `${name}: Escape again closes the list: ${await title()}`);
    } catch (e) { fails.push(`${name}: ${e.message}`); }
    await tab.close();
  }
  finish(fails, "a ring's list says why, where to start, and keeps your place", "ring list");
})();
