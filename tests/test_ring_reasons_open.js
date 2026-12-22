#!/usr/bin/env node
// Every reason in the ring key says how many notes carry it, and pressing one selects exactly those notes, by mouse and by keyboard.
//   node tests/test_ring_reasons_open.js        exit 0 = pass
const { sleep, checks, finish, openPage } = require("./kit"), env = require("./env");
const { fails, ok } = checks();
const D = "window.vaultGraph._debug";
(async () => {
  for (const mobile of [false, true]) {
    const tab = await openPage({ html: env.page(), width: mobile ? 360 : 1280, height: 780, mobile }), tag = mobile ? "phone" : "desktop";
    try {
      if (!await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000)) throw new Error("the graph didn't mount");
      await tab.ev(`document.querySelectorAll(".vg-tour").forEach(x => x.remove())`); await tab.ev(`${D}.setView("2d")`); await sleep(500);
      const open = () => tab.ev(`(document.querySelector(".vg-root").classList.contains("legend-open") || document.querySelector("${mobile ? ".vg-legend-key" : ".vg-lg-attn-head"}").click(), 0)`);
      await open(); await sleep(200);
      const said = await tab.ev(`[...document.querySelectorAll(".vg-legend [data-why]")].map(b => { const r = b.getBoundingClientRect(); return { why: b.dataset.why, text: b.textContent, h: r.height, in: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, hit: b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) }; })`);
      const real = await tab.ev(`(() => { const t = {}; ${D}.attention().forEach(a => a.why.forEach(k => (t[k] = t[k] || []).push(a.id))); return t; })()`);
      ok(said.length > 1 && said.length === Object.keys(real).length, `${tag}: a button for each reason (${said.map(s => s.text)})`);
      for (const s of said) {
        ok(s.text.endsWith(` · ${(real[s.why] || []).length}`), `${tag}: "${s.text}" counts its ${(real[s.why] || []).length} notes`);
        ok(s.in && s.hit && s.h >= (mobile ? 40 : 24), `${tag}: "${s.text}" is on screen, on top and big enough to press (${JSON.stringify(s)})`);
      }
      for (const [i, s] of said.slice(0, 2).entries()) {
        await open(); await sleep(150);
        const b = `document.querySelector('.vg-legend [data-why="${s.why}"]')`;
        if (i) { await tab.ev(`${b}.focus()`); for (const type of ["keyDown", "keyUp"]) await tab.send("Input.dispatchKeyEvent", { type, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: type === "keyDown" ? "\r" : undefined }); }
        else await tab.ev(`${b}.click()`);
        await sleep(300);
        const got = await tab.ev(`[...(${D}.st.multi || [])].sort()`);
        ok(JSON.stringify(got) === JSON.stringify([...real[s.why]].sort()), `${tag}: ${i ? "Enter on" : "a click on"} "${s.text}" selects those notes (${got.length})`);
        ok(await tab.ev(`!document.querySelector(".vg-root").classList.contains("legend-open") && !document.querySelector(".vg-inspector").hidden`), `${tag}: the key closes and the selection opens`);
        await tab.ev(`document.querySelector(".vg-ins-close").click()`); await sleep(150);
      }
    } finally { await tab.close(); }
  }
  finish(fails, "the ring key counts its reasons, and each opens its notes", "ring reasons");
})().catch(e => { console.error(e); process.exit(1); });
