#!/usr/bin/env node
// The note panel and the top bar on a phone (Jackson's screenshot, 2026-12-23: "Focus on the gui and menus in that screenshot").
// With the Glass theme, over a moving 3D view: the view's own labels and buttons showed through the panel, four of its six numbers
// were 0 or a dash, what was wrong with the note sat below them, and the top bar's buttons were see-through and of three heights.
//   node tests/test_phone_note_panel.js [--shots <dir>]        exit 0 = pass
const fs = require("fs"), path = require("path");
const { noTour, sleep, checks, finish, openPage } = require("./kit"), env = require("./env");
const { fails, ok: check } = checks(), D = "window.vaultGraph._debug";
const SHOTS = process.argv.includes("--shots") ? process.argv[process.argv.indexOf("--shots") + 1] : null;
const alpha = `s => { const c = document.createElement("canvas"); c.width = c.height = 1; const g = c.getContext("2d"); g.fillStyle = s; g.fillRect(0, 0, 1, 1); return g.getImageData(0, 0, 1, 1).data[3]; }`;
(async () => {
  const data = env.data(), plain = data.nodes.filter(n => !n.ghost && !n.person && !n.moc && !n.isolated), quiet = plain[0], busy = plain[1];
  Object.assign(quiet, { broken: 1, broken_to: ["Old Plan"], mentions: 0, recent: 0, tasks: 0, bc: 0, age: 8 });
  Object.assign(busy, { broken: 0, mentions: 6, recent: 2, tasks: 3, age: 40 });
  const tab = await openPage({ html: env.pageWith(`mobile: true, _glass: (document.body.dataset.vgPaper = "glass"),`, data), mobile: true });
  const shot = async name => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); const r = await tab.send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(SHOTS, `${name}.png`), Buffer.from(r.result.data, "base64")); };
  try {
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 700, deviceScaleFactor: 2, mobile: true });
    check(await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000), "the graph must mount");
    await noTour(tab);
    await tab.ev(`${D}.setView("cones")`); await sleep(2500);
    check(await tab.ev(`!!document.querySelector(".vg-lib:not([hidden]) .vgv-controls")`), "the library view must be showing");
    await shot("view");
    // the top bar: one height, one backing nothing shows through, the view's name marked as a menu, Next named
    const bar = await tab.ev(`(() => { const alpha = ${alpha}, seen = e => e.getBoundingClientRect().width > 0;
      const parts = [...document.querySelectorAll(".vg-toolbar > .vg-ibtn, .vg-toolbar .vg-searchbtn, .vg-toolbar .vg-sel, .vg-toolbar .vg-nextbtn, .vg-toolbar > .vg-seg")].filter(seen);
      const root = document.querySelector(".vg-root").getBoundingClientRect();
      return { parts: parts.map(e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return { what: e.className, h: Math.round(r.height), left: r.left - root.left, right: r.right - root.left, a: alpha(c.backgroundColor) }; }),
        width: root.width, menu: getComputedStyle(document.querySelector(".vg-viewsel")).backgroundImage }; })()`);
    check(bar.parts.length >= 5, "the bar's buttons must be found: " + bar.parts.length);
    check(new Set(bar.parts.map(p => p.h)).size === 1 && bar.parts[0].h >= 40, "every button in the top bar has one height, of at least 40 px: " + JSON.stringify(bar.parts.map(p => [p.what, p.h])));
    for (const p of bar.parts) check(p.a === 255, `the graph shows through the top bar's ${p.what} (${p.a} of 255)`);
    const row = [...bar.parts].sort((a, b) => a.left - b.left);
    row.forEach((p, i) => { if (i) check(p.left >= row[i - 1].right - 0.5, `${p.what} lies over ${row[i - 1].what}`); });
    check(row[row.length - 1].right <= bar.width, "the top bar runs off the screen");
    await tab.ev(`window.vaultGraph._debug.toast("View: Before & after")`); await sleep(400);   // a message as the graph shows one
    const first = await tab.ev(`(() => { const box = s => { const e = document.querySelector(s); return e && e.offsetParent !== null ? e.getBoundingClientRect() : null; }, r = b => b && [b.left, b.top, b.right, b.bottom].map(Math.round);
      const t = box(".vg-toast"), x = box(".vg-today-x"), text = box(".vg-today-text"), b = [...document.querySelectorAll(".vgv-controls button")].filter(e => e.offsetParent !== null).map(e => e.getBoundingClientRect()).sort((p, q) => p.top - q.top)[0]; return { toast: r(t), button: r(b), x: r(x), text: r(text) }; })()`);
    check(first.toast && first.button && first.toast[3] <= first.button[1], "a message is above the view's buttons: " + JSON.stringify(first));
    check(first.x && first.text && first.x[0] >= first.text[2] && first.x[1] < first.text[3], "the banner's × is beside its text: " + JSON.stringify(first));
    check(/svg|gradient/.test(bar.menu), "the view's name has an arrow, so it reads as a menu: " + bar.menu);
    // the Next step button says its name: a bare dot said nothing
    const next = await tab.ev(`(() => { const b = document.querySelector(".vg-nextbtn"); b.hidden = false; const s = b.querySelector("small"), r = s.getBoundingClientRect(); const out = { w: r.width, text: s.textContent }; return out; })()`);
    check(next.w > 10 && next.text === "Next", "the Next step button shows its name on a phone: " + JSON.stringify(next));
    // the view's buttons are on screen
    const controls = await tab.ev(`(() => { const e = document.querySelector(".vg-lib:not([hidden]) .vgv-controls"); if (!e) return null; const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, w: r.width, high: innerHeight }; })()`);
    check(controls && controls.w > 0 && controls.top >= 0 && controls.bottom <= controls.high, "the view's buttons must be on screen: " + JSON.stringify(controls));

    // a note: the panel hides the view's own text and buttons, and nothing shows through it
    await tab.ev(`${D}.select(${JSON.stringify(quiet.id)})`); await sleep(700);
    await shot("note-to-fix");
    const over = await tab.ev(`(() => { const alpha = ${alpha}, box = document.querySelector(".vg-inspector"), lib = document.querySelector(".vg-lib:not([hidden])");
      const showing = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== "hidden" && c.display !== "none"; };
      const p = box.getBoundingClientRect();
      return { a: alpha(getComputedStyle(box).backgroundColor), left: [".vgv-controls", ".vgv-key", ".vgv-legend"].filter(s => [...lib.querySelectorAll(s)].some(showing)),
        order: [...box.children].filter(showing).map(e => e.className), cards: [...box.querySelectorAll(".ds-cards .ds-card")].map(c => [c.querySelector("b").textContent, c.querySelector("span").textContent]),
        fixTop: box.querySelector(".vg-needs").getBoundingClientRect().top, fixEnd: box.querySelector(".vg-need").getBoundingClientRect().bottom, end: p.bottom, need: box.querySelector(".vg-need").textContent, next: box.querySelector(".vg-next").textContent,
        cardsTop: (box.querySelector(".ds-cards") || box).getBoundingClientRect().top, chip: box.querySelector(".vg-chip").getBoundingClientRect().right, wide: box.scrollWidth - box.clientWidth }; })()`);
    check(over.a === 255, `the graph shows through the note's panel (${over.a} of 255)`);
    check(over.left.length === 0, "with a note open, the view's own buttons are still on screen: " + over.left);
    check(/Old Plan/.test(over.need) && over.fixTop < over.cardsTop && over.fixEnd <= over.end, "the panel opens with what is wrong, above the numbers and without scrolling: " + JSON.stringify(over));
    check(over.cards.length && over.cards.every(([v]) => !/^(0|0d|—)$/.test(v)), "a number that is 0 or a dash is left out: " + JSON.stringify(over.cards));
    check(/fix/i.test(over.next), "the Next button says what its number counts: " + over.next);
    check(over.wide <= 0, "the panel scrolls sideways by " + over.wide);
    // a note with numbers keeps them, in one row, and the row says since when it is unchanged
    await tab.ev(`${D}.select(${JSON.stringify(busy.id)})`); await sleep(500);
    await shot("note-with-numbers");
    const nums = await tab.ev(`[...document.querySelectorAll(".vg-inspector .ds-cards .ds-card")].map(c => [c.textContent, Math.round(c.getBoundingClientRect().top)])`);
    check(nums.some(([t]) => /^6/.test(t)) && nums.some(([t]) => /^3/.test(t)), "a note's mentions and open tasks still show: " + JSON.stringify(nums));
    await tab.ev(`${D}.select(null)`); await sleep(500);
    check(await tab.ev(`getComputedStyle(document.querySelector(".vg-lib:not([hidden]) .vgv-controls")).visibility`) === "visible", "closing the note brings the view's buttons back");
  } catch (e) { fails.push(e.message); }
  await tab.close();
  finish(fails, "on a phone the note panel opens with the fix, nothing shows through it, and the top bar is one row of one height", "phone note panel");
})();
