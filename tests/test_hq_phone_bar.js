#!/usr/bin/env node
// 2026-12-14: on a phone, HQ's tab row (To do, Projects, Finished, Journal) sat under Obsidian's mobile bottom bar and
// could not be pressed. The plugin measures how far that bar covers the pane (watchMobileNavbar, src/plugin/00-setup.js)
// and sets --vg-bottom on the pane; the HQ rewrite into three screens stopped using it. This runs the plugin's real
// watchMobileNavbar on a 390px page with a stand-in Obsidian bar fixed at the bottom, and checks that every tab sits
// fully above the bar and is the thing a press there lands on, before and after a redraw and a change of screen.
const fs = require("fs"), path = require("path");
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");

// the plugin's own function, as written, so the test follows the real measurement and not a copy of it
const setup = fs.readFileSync(path.join(__dirname, "..", "src", "plugin", "00-setup.js"), "utf8");
const at = setup.indexOf("function watchMobileNavbar(");
const WATCH = at < 0 ? "" : setup.slice(at, setup.indexOf("\n}\n", at) + 2);
const OPTS = `api: { openNote: () => {}, hqFocus: async () => {}, hqMark: async () => {}, setTaskStatus: async () => true, planLine: async () => true, setProjectNext: async () => {}, setProjectStatus: async () => {} }, layout: "front", mobile: true,`;

(async () => {
  const { fails, check } = checks();
  check("the plugin's watchMobileNavbar is found", !!WATCH, true);
  const tab = await openPage({ html: env.hqPage(OPTS), mobile: true });
  const ev = js => tab.ev(js);
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    // Obsidian's layout: the pane (contentEl) holds HQ's root and runs to the bottom of the screen; the bar floats over it
    await ev(`(() => {
      const hq = document.getElementById("hq"), pane = document.createElement("div");
      pane.className = "vg-hq-host"; pane.style.cssText = "position:fixed;inset:0;";
      hq.parentNode.insertBefore(pane, hq); pane.appendChild(hq);
      const bar = document.createElement("div"); bar.className = "mobile-navbar mod-raised";
      bar.style.cssText = "position:fixed;left:0;right:0;bottom:0;height:80px;z-index:50;background:#222;";
      document.body.appendChild(bar);
      const Platform = { isMobile: true };
      ${WATCH}
      watchMobileNavbar({ contentEl: pane, register() {}, registerDomEvent() {} });
    })()`);
    await sleep(500);
    const look = async when => {
      const r = await ev(`(() => {
        const bar = document.querySelector(".mobile-navbar").getBoundingClientRect();
        const tabs = [...document.querySelectorAll(".vg-hq-nav .vg-hq-link")];
        return { lift: document.querySelector(".vg-hq-host").style.getPropertyValue("--vg-bottom"), n: tabs.length,
          under: tabs.filter(t => t.getBoundingClientRect().bottom > bar.top + 0.5).map(t => t.textContent.trim()),
          missed: tabs.filter(t => { const b = t.getBoundingClientRect(), hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
            return !hit || !t.contains(hit); }).map(t => t.textContent.trim()) };
      })()`);
      check(`${when}: the plugin lifts the pane by the bar's height`, r.lift, "88px");
      check(`${when}: HQ shows its tab row`, r.n >= 3, true);
      check(`${when}: no tab sits under Obsidian's bar`, r.under, []);
      check(`${when}: a press on each tab lands on it`, r.missed, []);
    };
    await look("first draw");
    await ev(`window.vaultHQ.update(DATA)`); await sleep(300);
    await look("after a redraw");
    await ev(`window.vaultHQ.setScreen("work")`); await sleep(400);
    await look("on Projects");
    await ev(`window.vaultHQ.setScreen("past")`); await sleep(400);
    await look("on Finished");
    // a row's panel covers the page: its last action must not end under the bar either
    await ev(`window.vaultHQ.setScreen("today")`); await sleep(400);
    const panel = await ev(`(() => {
      const row = document.querySelector(".vg-hq-main .vg-hq-item"); if (!row) return "no row to open";
      row.click(); const p = document.querySelector(".vg-hq-panel.is-open"); if (!p) return "no panel opened";
      return Math.round(p.getBoundingClientRect().bottom - document.querySelector(".mobile-navbar").getBoundingClientRect().top);
    })()`);
    check("an open panel ends above the bar (px past its top)", typeof panel === "number" && panel <= 0 ? 0 : panel, 0);
  } catch (e) { fails.push(e.message); } finally { await tab.close(); }
  finish(fails, "HQ's tabs sit above Obsidian's phone bar");
})().catch(e => { console.error(e.message || e); process.exit(1); });
