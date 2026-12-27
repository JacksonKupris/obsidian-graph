#!/usr/bin/env node
// City in headless Chrome: one view with a Day / Night look, the choice kept, the turn held, and a saved or linked
// "cyberpunk" view (merged into it) opening it at night. Also the default frame rate of a canvas view on a phone.
//   node tests/test_city.js [--vault [dir]] [--shots dir]        exit 0 = pass
const { sleep, checks, finish, openPage } = require("./kit");
const fs = require("fs"), path = require("path"), cdp = require("./cdp"), env = require("./env");
const shotsAt = process.argv.indexOf("--shots"), SHOTS = shotsAt > 0 ? process.argv[shotsAt + 1] : null;
const D = "window.vaultGraph._debug", A = `${D}.scenes().city.api`;
(async () => {
  const { fails, ok } = checks();
  let tab = null, planKept = null;
  const ready = async () => { if (!await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000)) throw new Error("the graph didn't mount"); await sleep(2200); await tab.ev(`document.querySelectorAll('.vg-tour, .vg-tour-card').forEach(x => x.remove())`); };
  const state = () => tab.ev(`(() => { const d = ${D}, h = ${A}.handle(); return { view: d.st.view, lib: h && h.view, night: h ? h.api.night() : null, towers: h ? h.api.towers() : 0 }; })()`);
  const press = title => tab.ev(`(() => { const b = [...document.querySelectorAll(".vg-lib button")].find(x => x.title === ${JSON.stringify(title)}); if (!b) return false; b.click(); return true; })()`);
  const saved = () => tab.ev("window.__saved && window.__saved.view");
  const shot = async name => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); const r = await tab.send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(SHOTS, name + ".png"), Buffer.from(r.result.data, "base64")); };
  try {
    tab = await openPage({ html: env.pageSaved({ view: "2d" }) }); await ready();
    await tab.ev(`window.__errs = []; addEventListener("error", e => __errs.push(String(e.message)))`);
    ok(await tab.ev(`!${D}.views().includes("cyberpunk") && !${D}.scenes().cyberpunk`), "Cyberpunk is not a view of its own");
    await tab.ev(`${D}.setView("city")`); await sleep(2200); await tab.ev(`${A}.handle().api.hold()`);
    const day = await state(); await shot("city-day");
    ok(day.view === "city" && day.night === false && day.towers >= 10, `City opens by day: ${JSON.stringify(day)}`);
    await tab.ev(`${A}.handle().turn({ yaw: 1.4 })`); await sleep(900);
    const turned = await tab.ev(`${A}.handle().turn()`);
    ok(await press("Show the city at night"), "a Night button is on the view"); await sleep(2200);
    const night = await state(); await shot("city-night");
    ok(night.view === "city" && night.night === true && night.towers === day.towers, `Night shows the same town: ${JSON.stringify(night)}`);
    const kept = await tab.ev(`${A}.handle().turn()`);
    ok(Math.abs(kept.yaw - turned.yaw) < 0.2, `the turn is held (${turned.yaw.toFixed(2)} to ${kept.yaw.toFixed(2)})`);
    ok((await saved() || {}).cityNight === true, "the choice is saved");
    await tab.ev(`${D}.setView("2d")`); await sleep(600); await tab.ev(`${D}.setView("city")`); await sleep(1600);
    ok((await state()).night === true, "leaving and coming back keeps it");
    ok(await press("Show the city by day"), "a Day button leads back");
    for (let i = 0; i < 100 && ((await state()).night !== false || (await saved()).cityNight !== false); i++) await sleep(100);   // up to 10 s on a busy runner
    ok((await state()).night === false && (await saved()).cityNight === false, "Day is shown and saved");
    // the Plan button goes through every town plan and back to the first; the plan is kept with the view
    const plan = () => tab.ev(`(() => { const b = [...document.querySelectorAll(".vg-lib button")].find(x => x.title === "Show the next city plan"); return { id: ${A}.handle().api.layout().plan, label: b ? b.textContent : null }; })()`);
    const first = await plan(), seen = [first.id], names = [first.label];
    for (let i = 0; i < 12; i++) {
      ok(await press("Show the next city plan"), "a Plan button is on the view"); await sleep(1800);
      const now = await plan();
      if (now.id === first.id) break;
      if (seen.includes(now.id)) { ok(false, "the Plan button repeats " + now.id + " before coming round"); break; }
      seen.push(now.id); names.push(now.label);
    }
    ok(seen.length > 1 && new Set(names).size === seen.length, `each press shows another plan and its name: ${JSON.stringify(names)}`);
    ok((await plan()).id === first.id, `and it comes round to the first: ${JSON.stringify(seen)}`);
    await press("Show the next city plan"); await sleep(1800);
    ok(!!seen[1] && !!await tab.waitFor(`(window.__saved && window.__saved.view.cityPlan) === ${JSON.stringify(seen[1])}`, 15000), "the plan is saved"); planKept = seen[1];
    await press("Show the city at night"); await sleep(2200);
    ok((await plan()).id === seen[1] && (await state()).night === true, "Night keeps the plan");
    await tab.ev(`${D}.setView("2d")`); await sleep(600); await tab.ev(`${D}.setView("city")`); await sleep(1600);
    ok((await plan()).id === seen[1], "leaving and coming back keeps the plan");
    await press("Show the city by day"); await sleep(1800);
    // the height choice is kept with the view, like the plan
    ok(await press("Change what a building's height shows"), "a Height button is on the view"); await sleep(1800);
    ok(!!await tab.waitFor(`(window.__saved && window.__saved.view.cityHeight) === "links"`, 15000), "the height choice is saved");
    await tab.ev(`${D}.setView("2d")`); await sleep(600); await tab.ev(`${D}.setView("city")`); await sleep(1600);
    ok(await tab.ev(`${A}.handle().api.layout().scale.id`) === "links", "leaving and coming back keeps the height");
    await tab.ev(`${D}.setView("2d"); window.vaultGraph.setView("cyberpunk")`); await sleep(2200);
    const linked = await state();
    ok(linked.view === "city" && linked.night === true, `a link to Cyberpunk opens City at night: ${JSON.stringify(linked)}`);
    await press("Show the city by day"); await sleep(1800);
    await tab.ev(`window.vaultGraph.setView("cyberpunk")`); await sleep(2200);
    ok((await state()).night === true, "and so does one followed while the City is open by day");
    const errs = await tab.ev("window.__errs");
    ok(!errs.length, "page errors: " + errs.join("; "));
    await tab.close();
    for (const [what, view, night_] of [["a saved Cyberpunk view opens City at night", { view: "cyberpunk" }, true], ["a saved night City opens at night", { view: "city", cityNight: true }, true], ["a saved City opens by day", { view: "city" }, false], ["a saved Courtyard view opens the City", { view: "courtyard" }, false], ["a saved Subway view opens the night City", { view: "subway" }, true]]) {
      tab = await openPage({ html: env.pageSaved(view) }); await ready();
      const got = await state();
      ok(await tab.ev(`!${D}.views().includes("courtyard") && !${D}.scenes().courtyard`), "Courtyard is not a view of its own");
      ok(await tab.ev(`!${D}.views().includes("subway") && !${D}.scenes().subway`), "Subway is not a view of its own");
      ok(got.view === "city" && got.night === night_, `${what}: ${JSON.stringify(got)}`);
      await tab.close();
    }
    tab = await openPage({ html: env.pageSaved({ view: "city", cityPlan: planKept }) }); await ready();
    ok(await tab.ev(`${A}.handle().api.layout().plan`) === planKept, "a saved plan opens with the City");
    // Escape leaves the street before it closes the note: one press back over the town with the note still picked, the next closes it
    const picked = await tab.ev(`${A}.handle().api.tallest()`);
    await tab.ev(`${D}.select(${JSON.stringify(picked)})`); await sleep(900);
    const inStreet = () => tab.ev(`[${A}.handle().api.walking(), ${D}.st.selected]`);
    ok(await press("Stand in the street in front of this building"), "the picked building offers its street"); await sleep(900);
    ok(JSON.stringify(await inStreet()) === JSON.stringify([picked, picked]), `the camera is in its street: ${JSON.stringify(await inStreet())}`);
    const esc = () => tab.ev(`document.querySelector(".vg-lib").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
    await esc(); await sleep(600);
    ok(JSON.stringify(await inStreet()) === JSON.stringify([null, picked]), `the first Escape leaves the street and keeps the note: ${JSON.stringify(await inStreet())}`);
    await esc(); await sleep(600);
    ok((await inStreet())[1] == null, `the next closes the note: ${JSON.stringify(await inStreet())}`);
    await tab.close();
    // a canvas view with no rate of its own holds 20 frames a second on a phone
    tab = await cdp.open({ html: env.pageWith("mobile: true,") });
    if (tab) {
      await ready();
      await tab.send("Emulation.setDeviceMetricsOverride", { width: 412, height: 915, deviceScaleFactor: 2, mobile: true }); await tab.send("Emulation.setFocusEmulationEnabled", { enabled: true });
      await tab.ev(`${D}.setView("weather")`); await sleep(2800);
      const rate = await tab.ev(`(async () => { const p = CanvasRenderingContext2D.prototype, all = p.drawImage, main = document.querySelector(".vg-cv").getContext("2d"); let n = 0; p.drawImage = function (...a) { if (this === main) n++; return all.apply(this, a); }; await new Promise(r => setTimeout(r, 2000)); p.drawImage = all; return { perSec: n / 2, focus: document.hasFocus() }; })()`);
      ok(rate.focus && rate.perSec >= 12 && rate.perSec <= 24, `weather on a phone holds 20 frames a second: ${JSON.stringify(rate)}`);
    }
  } catch (e) { fails.push(e.message); }
  if (tab) await tab.close().catch(() => {});
  finish(fails, "city: day and night are one view, the choice is kept, Cyberpunk opens it at night", "city");
})();
