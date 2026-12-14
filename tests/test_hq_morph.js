#!/usr/bin/env node
// 2026-12-13 (Phase C start): HQ changes in place. A redraw is morphed into the screen already showing (70-frame.js render),
// so a row is the same element before and after, the keyboard, scroll and open folds stay where they were, each press
// runs its handler once, and the motion (a finished row fades and folds away, a new row eases in, a screen cross-fades)
// comes from the design tokens and stops under "reduce motion".
// Also the plan's behaviour test: every row, on every screen, wide and at 390px, opens the one panel with its actions,
// works from the keyboard (Enter opens, Escape closes and gives the keyboard back to the row), and a change can be undone.
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");
// stand-ins that record what the plugin would have written
const OPTS = `api: (window.__log = [], { openNote: p => window.__log.push(["open", p]), openDaily: async d => { window.__log.push(["daily", d]); }, planLine: async x => { window.__log.push(["planline", x]); return true; },
  setTaskStatus: async (...a) => { window.__log.push(["status", ...a]); return true; }, setTasksStatus: async rows => rows.length,
  hqMark: async (k, v) => { window.__log.push(["mark", k, v]); }, hqFocus: async keys => { window.__log.push(["focus", keys]); },
  setProjectStatus: async (p, s) => { window.__log.push(["project", p, s]); }, setProjectNext: async () => {} }), layout: "todo",`;

(async () => {
  const { fails, ok: check } = checks();
  for (const [width, height, mobile] of [[1280, 860, false], [390, 844, true]]) {
    const where = `${width}px`, tab = await openPage({ html: env.hqPage(OPTS), mobile });
    const ev = js => tab.ev(js);
    const motion = on => tab.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: on ? "no-preference" : "reduce" }] });
    try {
      if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
      await tab.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
      await motion(true);
      // two tasks finished today, so Finished has rows to open
      await ev(`(() => { const d = VGRules.localDay(new Date()); DATA.hq.journals = [{ path: "Daily/" + d + ".md", date: d, tasks: [{ mark: "x", text: "Fixed the label printer ✅ " + d, line: 1 }, { mark: "x", text: "Sent the supplier list ✅ " + d, line: 2 }] }, ...(DATA.hq.journals || [])]; window.vaultHQ.update(DATA); })()`);
      await ev(`window.vaultHQ.setScreen("today")`); await sleep(400);

      // ---- the plan's behaviour test: every row on every screen
      for (const screen of ["today", "work", "past"]) {
        await ev(`window.vaultHQ.setScreen(${JSON.stringify(screen)})`); await sleep(350);
        const bad = await ev(`(() => {
          const out = [], esc = () => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
          const rows = () => [...document.querySelectorAll(".vg-hq-main .vg-hq-item")];
          const n = rows().length; if (!n) return ["no rows"];
          for (let i = 0; i < n; i++) {
            const r = rows()[i]; if (!r) { out.push("row " + i + " gone after the last one closed"); break; }
            const shut = r.closest("details:not([open])"); if (shut) shut.open = true;
            const key = r.dataset.key, head = r.querySelector(".vg-hq-a").textContent.trim();
            // by the keyboard: Enter on the row opens it
            r.focus(); r.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
            const p = document.querySelector(".vg-hq-panel.is-open");
            if (!p) { out.push(head + ": Enter opened no panel"); continue; }
            const h = p.querySelector("h3").textContent.trim();
            if (!h.startsWith(head.replace(/…$/, ""))) out.push(head + ": the panel is about something else (" + h + ")");
            if (!p.querySelectorAll(".vg-hq-acts button").length) out.push(head + ": the panel offers no actions");
            esc();
            if (document.querySelector(".vg-hq-panel.is-open")) { out.push(head + ": Escape left the panel open"); continue; }
            if (document.activeElement.dataset.key !== key) out.push(head + ": closing gave the keyboard to " + (document.activeElement.dataset.key || document.activeElement.className));
            // and by a press: the same panel
            document.querySelector('.vg-hq-main .vg-hq-item[data-key="' + CSS.escape(key) + '"]').click();
            const again = document.querySelector(".vg-hq-panel.is-open h3");
            if (!again || again.textContent.trim() !== h) out.push(head + ": a press opened a different panel from Enter");
            esc();
          }
          const wide = document.querySelector(".vg-hq-main").scrollWidth - document.querySelector(".vg-hq-main").clientWidth;
          if (wide > 1) out.push("the screen scrolls sideways by " + wide + "px");
          return out;
        })()`);
        check(!bad.length, `${where} ${screen}: ${bad.slice(0, 6).join(" | ")}`);
      }

      // ---- a redraw keeps the same elements, the scroll, the keyboard and the open folds
      await ev(`window.vaultHQ.setScreen("today")`); await sleep(350);
      const kept = await ev(`(() => {
        const main = document.querySelector(".vg-hq-main"), row = [...main.querySelectorAll(".vg-hq-item")].find(r => !r.closest("details:not([open])") && r.offsetWidth), fold = main.querySelector("details.vg-hq-fold");
        if (!row) return "no row";
        if (fold) fold.open = true;
        main.scrollTop = 40; const top = main.scrollTop;
        const btn = [...row.querySelectorAll("button")].find(b => b.offsetWidth) || row; btn.focus();
        window.vaultHQ.update(DATA); window.vaultHQ.update(DATA);
        const out = [];
        if (!row.isConnected) out.push("the row was replaced by a new element");
        if (document.activeElement !== btn) out.push("the keyboard moved to " + (document.activeElement.dataset.key || document.activeElement.className));
        if (main.scrollTop !== top) out.push("the list scrolled from " + top + " to " + main.scrollTop);
        if (fold && !(fold.isConnected && fold.open)) out.push("an open fold was closed or replaced");
        return out.join("; ");
      })()`);
      check(!kept, `${where}: a redraw ${kept}`);
      // an open panel keeps its own scroll
      const panelScroll = await ev(`(() => {
        document.querySelector(".vg-hq-main .vg-hq-item").click();
        const p = document.querySelector(".vg-hq-panel.is-open"); if (!p) return "no panel";
        const h3 = p.querySelector("h3"); p.style.maxHeight = "120px"; p.style.overflow = "auto"; p.scrollTop = 30; const top = p.scrollTop;
        window.vaultHQ.update(DATA);
        const out = (h3.isConnected ? "" : "its heading was replaced; ") + (p.scrollTop === top ? "" : "it scrolled from " + top + " to " + p.scrollTop);
        p.style.maxHeight = p.style.overflow = ""; document.querySelector(".vg-hq-panel .vg-hq-close").click();
        return out;
      })()`);
      check(!panelScroll, `${where}: a redraw with the panel open: ${panelScroll}`);

      // ---- a handler runs once, on the element that was there all along, after several redraws
      const once = await ev(`(async () => {
        const plus = [...document.querySelectorAll(".vg-hq-main .vg-hq-item button")].find(b => b.textContent === "+ Today"); if (!plus) return "no + Today to press";
        for (let i = 0; i < 3; i++) window.vaultHQ.update(DATA);
        const same = plus.isConnected;
        window.__log.length = 0; plus.click(); await new Promise(r => setTimeout(r, 150));
        const writes = window.__log.filter(x => x[0] === "focus").length;
        const undo = document.querySelector(".vg-hq-toast [data-undo]"); if (undo) undo.click(); await new Promise(r => setTimeout(r, 150));
        return (same ? "" : "the button was replaced; ") + (writes === 1 ? "" : "one press wrote " + writes + " times");
      })()`);
      check(!once, `${where}: ${once}`);
      // a row's own handlers too: one press, one panel, and the same row still answers
      const rowOnce = await ev(`(() => {
        const r = document.querySelector(".vg-hq-main .vg-hq-item"), key = r.dataset.key;
        for (let i = 0; i < 3; i++) window.vaultHQ.update(DATA);
        r.click(); const open = !!document.querySelector(".vg-hq-panel.is-open"); r.click(); const shut = !document.querySelector(".vg-hq-panel.is-open");
        return (r.isConnected ? "" : "the row was replaced; ") + (open && shut ? "" : "pressing it twice did not open then close the panel (open " + open + ", closed " + shut + ")");
      })()`);
      check(!rowOnce, `${where}: ${rowOnce}`);

      // ---- motion: a finished row fades and folds away, a new row eases in, a screen cross-fades, all from the tokens
      const tickRow = `[...document.querySelectorAll(".vg-hq-main .vg-hq-item")].find(r => r.querySelector(".vg-hq-tick"))`;
      const leaving = await ev(`(async () => {
        const r = ${tickRow}; if (!r) return "no task with a tick";
        const others = [...document.querySelectorAll(".vg-hq-main .vg-hq-item")].filter(x => x !== r);
        r.querySelector(".vg-hq-tick").click(); await new Promise(res => setTimeout(res, 60));
        const anim = r.isConnected && r.classList.contains("is-leaving") && r.getAnimations().length > 0;
        const stayed = others.filter(x => x.isConnected).length;
        await new Promise(res => setTimeout(res, 700));
        return [anim ? "" : "the finished row did not fade away", r.isConnected ? "the finished row is still there after its fade" : "", stayed === others.length ? "" : (others.length - stayed) + " other rows were replaced"].filter(Boolean).join("; ");
      })()`);
      check(!leaving, `${where}: ticking a task: ${leaving}`);
      const entering = await ev(`(async () => {
        const r = ${tickRow}; if (!r) return "no task with a tick"; r.click();
        const later = [...document.querySelectorAll(".vg-hq-panel button")].find(b => b.textContent === "Someday"); if (!later) return "the panel has no Someday";
        later.click(); await new Promise(res => setTimeout(res, 700));
        const undo = document.querySelector(".vg-hq-toast [data-undo]"); if (!undo) return "no Undo after Someday";
        const before = new Set(document.querySelectorAll(".vg-hq-main .vg-hq-item"));
        undo.click(); await new Promise(res => setTimeout(res, 60));
        const fresh = [...document.querySelectorAll(".vg-hq-main .vg-hq-item")].filter(x => !before.has(x));
        if (!fresh.length) return "Undo brought no row back";
        return fresh.some(x => x.getAnimations().length) ? "" : "the row that came back did not ease in";
      })()`);
      check(!entering, `${where}: Someday, then Undo: ${entering}`);
      const fade = await ev(`(() => { window.vaultHQ.setScreen("work"); const page = document.querySelector(".vg-hq-main .vg-hq-page"); const a = page ? page.getAnimations() : []; return a.length ? "" : "no cross-fade"; })()`);
      check(!fade, `${where}: changing screens: ${fade}`);
      await sleep(400);

      // ---- reduce motion: nothing animates, and a finished row goes at once
      await motion(false);
      await ev(`window.vaultHQ.setScreen("today")`); await sleep(200);
      const still = await ev(`(async () => {
        const r = ${tickRow}; if (!r) return "no task with a tick";
        r.querySelector(".vg-hq-tick").click(); await new Promise(res => setTimeout(res, 60));
        const moving = document.getAnimations().filter(a => document.querySelector(".vg-hq").contains(a.effect && a.effect.target)).length;
        const gone = !r.isConnected;
        const undo = document.querySelector(".vg-hq-toast [data-undo]"); if (undo) undo.click(); await new Promise(res => setTimeout(res, 60));
        window.vaultHQ.setScreen("work");
        const after = document.getAnimations().filter(a => document.querySelector(".vg-hq").contains(a.effect && a.effect.target)).length;
        return [moving ? moving + " animations ran while ticking" : "", gone ? "" : "the finished row stayed for a fade", after ? after + " animations ran after Undo or a screen change" : ""].filter(Boolean).join("; ");
      })()`);
      check(!still, `${where}: with reduce motion: ${still}`);
      check(!(tab.errors || []).length, `${where}: errors on the page: ${(tab.errors || []).slice(0, 3).join(" | ")}`);
    } finally { await tab.close(); }
  }
  finish(fails, "HQ changes in place: same rows, focus, scroll and folds kept, one handler per press, quiet motion off under reduce motion; every row opens its panel by press and keyboard", "HQ morph");
})().catch(e => { console.error(e.message || e); process.exit(1); });
