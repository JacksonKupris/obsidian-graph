#!/usr/bin/env node
// The View box opens a sheet of pictures with one line each, not a text list of about 30 names (phone, 2026-12-28). Every
// view in the box has a tile with its picture, at desktop and phone width; picking one opens it; Escape goes back to the box.
//   node tests/test_view_sheet.js        exit 0 = pass
const { sleep, checks, finish, openPage, steady } = require("./kit"), env = require("./env");
const { fails, ok } = checks();
const D = "window.vaultGraph._debug";
(async () => {
  for (const width of [1280, 390]) {
    const tab = await openPage({ html: env.page() }), at = `at ${width}px: `;
    await tab.send("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: width < 700 });
    const ev = e => tab.ev(e);
    const open = () => ev(`(() => { const p = document.querySelector(".vg-picker"); return !p.hidden && !!p.querySelector(".vg-tile[data-tab='views']"); })()`);
    const click = async sel => { await steady(tab, `JSON.stringify(document.querySelector(${JSON.stringify(sel)})?.getBoundingClientRect())`, { still: 600, limit: 15000 }); // a click aimed at a moving button misses
      const r = await ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.scrollIntoView({ block: "nearest" }); const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
      for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: r.x, y: r.y, button: "left", clickCount: 1 }); await sleep(400); };
    const key = async (k, code, text) => { await tab.send("Input.dispatchKeyEvent", Object.assign({ type: "keyDown", key: k, windowsVirtualKeyCode: code }, text ? { text } : {})); await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: k, windowsVirtualKeyCode: code }); await sleep(400); };
    try {
      if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000)) throw new Error("the graph didn't mount");
      await ev(`document.querySelectorAll(".vg-tour, .vg-tour-card").forEach(x => x.remove())`);
      ok(await ev("window.innerWidth") === width, at + "the page is that wide");
      await click(".vg-viewsel");
      ok(await open(), at + "a click on the View box opens the sheet of views");
      const seen = await ev(`(async () => { const names = [...document.querySelector(".vg-viewsel").options].filter(o => o.value).map(o => o.value);
        const tiles = [...document.querySelectorAll(".vg-picker .vg-tile[data-tab='views']")];
        await Promise.all(tiles.map(t => { const i = t.querySelector("img"); return i ? i.decode().catch(() => {}) : null; }));
        return { missing: [...new Set(names)].filter(k => !tiles.some(t => t.dataset.k === k)),
          bare: tiles.filter(t => !((t.querySelector("img.vg-tile-pic") || {}).naturalWidth > 0)).map(t => t.dataset.k),
          wordless: tiles.filter(t => !t.querySelector(".vg-item-sub, small")?.textContent.trim()).map(t => t.dataset.k),
          n: tiles.length, wide: document.querySelector(".vg-picker").scrollWidth - document.querySelector(".vg-picker").clientWidth,
          tabs: document.querySelector(".vg-picker-tabs").offsetHeight }; })()`);
      ok(seen.n > 20, at + "the sheet holds the views (saw " + seen.n + ")");
      ok(!seen.missing.length, at + "every view in the box has a tile: " + seen.missing);
      ok(!seen.bare.length, at + "every tile has its picture (node scripts/view_thumbs.js makes them): " + seen.bare);
      ok(!seen.wordless.length, at + "every tile says one line: " + seen.wordless);
      ok(seen.wide <= 1, at + "the sheet does not scroll sideways");
      ok(seen.tabs === 0, at + "the display tabs stay out of the view sheet");
      await key("Escape", 27);
      ok(await ev(`document.querySelector(".vg-picker").hidden`), at + "Escape closes the sheet");
      ok(await ev(`document.activeElement === document.querySelector(".vg-viewsel")`), at + "and the View box has the focus again");
      await key("Enter", 13, "\r");
      ok(await open(), at + "Enter on the box opens the sheet");
      await click(".vg-picker .vg-tile[data-k='slime']");
      ok(await ev(`document.querySelector(".vg-picker").hidden`), at + "picking a tile closes the sheet");
      ok(await ev(`document.querySelector(".vg-viewsel").value === "slime"`), at + "and opens that view");
      await ev(`document.querySelector(".vg-root").focus(); document.querySelectorAll(".vg-tour, .vg-tour-card").forEach(x => x.remove())`);
      await key("m", 77, "m");
      ok(await open(), at + "M opens the sheet");
    } catch (e) { fails.push(at + "crashed: " + e.message); }
    await tab.close();
  }
  finish(fails, "the View box opens a sheet of pictures, one line each", "view sheet");
})();
