#!/usr/bin/env node
// The Heat clock in the plugin is the graphs library's view (its own tests cover the drawing), with Radar merged into it:
// one menu entry, a saved or linked "radar" opens it, it opens flat and the 2D/3D switch lifts it, a real click on a cell
// picks its topic, Triage walks the notes with open tasks from the oldest wait with each marked on the Waiting dial and its
// tasks ready to tick off, and its Week / Year / Waiting switch works in a wide and a narrow pane.
//   node tests/test_clock.js [--vault [dir]] [--shots dir]        exit 0 = pass
const { sleep, checks, finish, openPage } = require("./kit");
const fs = require("fs"), path = require("path"), env = require("./env");
const shotsAt = process.argv.indexOf("--shots"), SHOTS = shotsAt > 0 ? process.argv[shotsAt + 1] : null;
(async () => {
  const data = env.data(), { fails, ok: check } = checks();
  const D = "window.vaultGraph._debug", S = `${D}.scenes().clock`, A = `${S}.api.handle()`, q = s => `document.querySelector(${JSON.stringify(s)})`;
  const stubs = "readTasks: async () => [{ line: 1, text: 'Order the part', status: ' ' }],";
  let tab = null;
  const mount = async (view, opts) => {
    tab = await openPage({ html: env.pageSaved(view, opts), width: 1200, height: 800 });
    if (!await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000)) throw new Error("the graph didn't mount");
    await tab.ev(`window.__errs = []; addEventListener("error", e => __errs.push(String(e.message)))`);
    await sleep(1200);
    await tab.ev(`document.querySelectorAll('.vg-tour, .vg-tour-card').forEach(x => x.remove())`);
    await tab.ev(`${q(".vg-root")}.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`); await sleep(200);
  };
  const shot = async name => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); const r = await tab.send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(SHOTS, name + ".png"), Buffer.from(r.result.data, "base64")); };
  const click = async at => { for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) { await tab.send("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: type === "mouseMoved" ? "none" : "left", clickCount: 1 }); await sleep(60); } await sleep(500); };
  const pressed = () => tab.ev(`(document.querySelector('[data-dim][aria-pressed="true"]') || {dataset: {}}).dataset.dim`);
  // a control is on screen and is what a press at its middle reaches
  const reachable = sel => tab.ev(`(() => { const b = ${q(sel)}; if (!b || b.hidden) return false; const r = b.getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.width > 0 && r.bottom <= innerHeight && !!at && (at === b || b.contains(at)); })()`);
  try {
    // the saved view is the old name
    await mount({ view: "radar" }, stubs);
    check(await tab.ev(`${D}.st.view`) === "clock", `a saved Radar view opens the Heat clock: ${await tab.ev(`${D}.st.view`)}`);
    check(await tab.ev(`!!${S} && ${S}.lib === true && ${D}.views().includes("clock") && !${D}.views().includes("radar") && !${D}.scenes().radar`), "the Heat clock in the menu is the library's view, and Radar is gone");
    await tab.ev(`${D}.setView("2d")`); await sleep(500); await tab.ev(`${D}.setView("radar")`); await sleep(1500);
    check(await tab.ev(`${D}.st.view`) === "clock", "a link naming Radar opens the Heat clock");
    check(await pressed() === "2d" && !(await tab.ev(`${A}.tilt()`)), "it opens flat");
    const stat = await tab.ev(`${A}.stat()`);
    check(!!stat && (await tab.ev(`${q(".vg-status")}.innerText`)).includes(stat), `its stat line is the plugin's status: ${stat}`);
    await shot("flat");
    await tab.ev(`${q('[data-dim="3d"]')}.click()`); await sleep(1500);
    check(await pressed() === "3d" && await tab.ev(`${A}.tilt()`), "the 3D button lifts the cells");
    const before = await tab.ev(`${A}.turn()`), [x, y] = await tab.ev(`(() => { const b = ${q(".vg-lib canvas")}.getBoundingClientRect(); return [b.left + b.width * 0.75, b.top + b.height * 0.75]; })()`);
    const mouse = (type, px) => tab.send("Input.dispatchMouseEvent", { type, x: px, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
    await mouse("mousePressed", x); for (let i = 1; i <= 8; i++) await mouse("mouseMoved", x - i * 30); await mouse("mouseReleased", x - 240); await sleep(300);
    check(Math.abs((await tab.ev(`${A}.turn()`)).yaw - before.yaw) > 0.5, "a drag turns it");
    await shot("lifted");
    await tab.ev(`${q('[data-dim="2d"]')}.click()`); await sleep(1500);
    check(await pressed() === "2d" && !(await tab.ev(`${A}.tilt()`)), "2D lays it flat again");
    // a slow computer may still be laying it flat: go on once two looks agree, and click well inside a cell, not on its edge
    const pose = () => tab.ev(`JSON.stringify([${A}.turn(), ${A}.keyAt(innerWidth / 2 + 90, innerHeight / 2 + 60)])`);
    for (let i = 0, a = await pose(); i < 20; i++) { await sleep(250); const b = await pose(); if (a === b) break; a = b; }
    const cell = await tab.ev(`(() => { const h = ${A}; for (let y = 100; y < innerHeight - 60; y += 5) for (let x = 60; x < innerWidth - 60; x += 5) { const k = h.keyAt(x, y); const inside = k && [[-4, 0], [4, 0], [0, -4], [0, 4]].every(([a, b]) => { const o = h.keyAt(x + a, y + b); return o && o.id === k.id; }); if (inside && k.kind === "ring" && (document.elementFromPoint(x, y) || {}).tagName === "CANVAS") return { id: k.id, x, y }; } return null; })()`);
    check(!!cell, "a cell is on screen to click");
    if (cell) { await click(cell); const got = await tab.ev(`${A}.api.focus()`); check(got === cell.id, `a click on a cell picks its topic (${got}, want ${cell.id})`); }
    // Triage: from the view's own action, oldest wait first
    const waiting = data.nodes.filter(n => !n.person && !n.ghost && n.tasks > 0);
    check(waiting.length >= 2, "the sample has notes with open tasks to triage");
    const today = await tab.ev(`(() => { const t = ${S}.today(); return t && { text: t.text, label: t.label }; })()`);
    check(!!today && /waiting/.test(today.text) && !today.label, `the Today strip says what is waiting, and leaves Triage to the view's button: ${JSON.stringify(today)}`);
    await tab.ev(`[...${q(".vg-lib")}.querySelectorAll(".vgv-controls button")].find(b => b.textContent === "Triage").click()`); await sleep(900);
    const at = () => tab.ev(`({ text: ${q(".vg-triage-text")}.textContent, note: ${D}.st.selected, marked: ${A}.api.selected(), view: ${D}.st.view })`);
    const first = await at();
    check(first.view === "clock" && /^Triage 1 \/ \d+/.test(first.text), `Triage starts on the Heat clock: ${JSON.stringify(first)}`);
    check(!!first.note && first.marked === first.note, "the note being triaged is marked on the Waiting dial");
    check(await reachable(".vg-triage-next") && await reachable(".vg-triage-stop"), "the triage bar is over the picture and pressable");
    check(await tab.waitFor(`/Order the part/.test((${q(".vg-inspector .vg-tasksbox")} || {}).textContent || "") ? 1 : 0`, 4000), "its open tasks are listed to tick off");
    await shot("triage");
    // the bar covers none of the picture's own buttons, and its buttons are one line each
    const clash = () => tab.ev(`(() => { const bar = ${q(".vg-triage")}.getBoundingClientRect(), hit = [...${q(".vg-lib")}.querySelectorAll("button"), ...document.querySelectorAll(".vg-today:not([hidden]) button")].filter(b => { const r = b.getBoundingClientRect(); return r.width && getComputedStyle(b).visibility !== "hidden" && r.left < bar.right && r.right > bar.left && r.top < bar.bottom && r.bottom > bar.top; }).map(b => b.textContent.trim()); const tall = [...${q(".vg-triage")}.querySelectorAll("button")].filter(b => b.getBoundingClientRect().height > 44).map(b => b.textContent.trim()); return { hit, tall, wide: bar.left >= 0 && bar.right <= innerWidth }; })()`);
    const wideBar = await clash();
    check(!wideBar.hit.length && !wideBar.tall.length && wideBar.wide, `the triage bar sits clear of the picture's buttons: ${JSON.stringify(wideBar)}`);
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 400, height: 860, deviceScaleFactor: 1, mobile: false }); await sleep(1500);
    const narrowBar = await clash();
    check(!narrowBar.hit.length && !narrowBar.tall.length && narrowBar.wide && await reachable(".vg-triage-next"), `and at phone width: ${JSON.stringify(narrowBar)}`);
    await shot("triage-narrow");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false }); await sleep(1500);
    await tab.ev(`${q(".vg-triage-next")}.click()`); await sleep(700);
    const second = await at();
    check(/^Triage 2 \//.test(second.text) && second.note !== first.note && second.marked === second.note, `Next moves to the next note: ${JSON.stringify(second)}`);
    await tab.ev(`${q(".vg-triage-stop")}.click()`); await sleep(500);
    check(await tab.ev(`${q(".vg-triage")}.hidden && ${D}.st.view === "clock"`), "Stop ends triage and stays on the clock");
    // one sun at a time: the switch says which, and each choice is pressable at phone width as in a wide pane
    for (const [w, h] of [[400, 860], [1200, 800]]) {
      await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(1500);
      for (const name of ["Year", "Waiting", "Week"]) {
        const at = await tab.ev(`(() => { const b = [...${q(".vg-lib")}.querySelectorAll(".vgv-controls button")].find(x => x.textContent === ${JSON.stringify(name)}); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
        check(!!at, `at ${w}x${h}: a ${name} button`);
        if (!at) continue;
        await click(at);
        const on = await tab.ev(`[...${q(".vg-lib")}.querySelectorAll('.vgv-controls button[aria-pressed="true"]')].map(x => x.textContent)`);
        check(on.join() === name, `at ${w}x${h}: pressing ${name} shows it (${on})`);
      }
    }
    check(!(await tab.ev("window.__errs")).length, "page errors: " + (await tab.ev("window.__errs.join('; ')")));
  } catch (e) { fails.push(e.message); }
  if (tab) await tab.close();
  finish(fails, "the Heat clock is the library's view with Radar merged in: saved views, 2D and 3D, cells, triage", "clock");
})();
