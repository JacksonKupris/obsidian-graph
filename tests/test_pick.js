#!/usr/bin/env node
// A note you can see, you can click: the City draws unlinked notes as street stalls,
// and a real click on one selects it. Real mouse events over the DevTools protocol.
//   node tests/test_pick.js [--vault [dir]]        exit 0 = pass
const { sleep, finish, openPage, noteOn } = require("./kit");
const env = require("./env");
(async () => {
  const tab = await openPage({ html: env.page() });
  const fails = [];
  try {
    await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000); await sleep(1500);
    const D = "window.vaultGraph._debug", city = `${D}.scenes().city.api`;
    await tab.ev(`document.querySelectorAll('.vg-tour, .vg-tour-card').forEach(x => x.remove()); ${D}.setView("city")`); await sleep(2500);
    await tab.ev(`${city}.handle().api.hold()`);
    const alone = await tab.ev(`${D}.nodes.filter(n => n.isolated && !n.ghost).map(n => n.id)`);
    const t = await noteOn(tab, city, alone);
    if (!t) fails.push(`city: none of the ${alone.length} unlinked notes is on screen to click`);
    else {
      for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: t.x, y: t.y, button: "left", clickCount: 1 });
      await sleep(600);
      const sel = await tab.ev(`${D}.st.selected || null`);
      if (sel !== t.id) fails.push(`city: clicking ${t.id} selected ${sel}`);
    }
  } catch (e) { fails.push(e.message); }
  await tab.close();
  finish(fails, "unlinked notes in map views can be clicked");
})();
