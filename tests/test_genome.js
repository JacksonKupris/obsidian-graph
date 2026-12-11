#!/usr/bin/env node
// Genome fold in the plugin is the graphs library's view (its own tests cover the drawing): it is the menu's view, folds the
// plugin's journals, a real click on a day opens that journal and one on a note selects it, the strongest loop is in the Today
// strip, the 2D/3D switch lays it flat and stands it up again, and with no journals it says what it needs and offers the graph.
//   node tests/test_genome.js [--vault [dir]] [--shots dir]        exit 0 = pass
const { sleep, checks, finish, openPage } = require("./kit");
const fs = require("fs"), path = require("path"), env = require("./env");
const shotsAt = process.argv.indexOf("--shots"), SHOTS = shotsAt > 0 ? process.argv[shotsAt + 1] : null;
(async () => {
  const data = env.data(), { fails, ok: check } = checks();
  const opened = "openNote: (p, pane) => { (window.__opened = window.__opened || []).push(p); },";
  const D = "window.vaultGraph._debug", S = `${D}.scenes().genome`, A = `${S}.api.handle()`, q = s => `document.querySelector(${JSON.stringify(s)})`;
  // the page's own opener (an obsidian:// link) comes after the test's and would win: it is renamed, so opens are recorded
  const OWN = "openNote: path => { location.href";
  let tab = null;
  const mount = async d => {
    const html = env.pageWith(opened, d); if (html.split(OWN).length !== 2) throw new Error("the page's own openNote isn't where the test expects it");
    tab = await openPage({ html: html.replace(OWN, () => "pageOpenNote: path => { location.href") });
    if (!await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000)) throw new Error("the graph didn't mount");
    await tab.ev(`window.__errs = []; addEventListener("error", e => __errs.push(String(e.message)))`);
    await tab.ev(`document.querySelectorAll('.vg-tour, .vg-tour-card').forEach(x => x.remove()); ${D}.setView("genome")`); await sleep(1900);
    await tab.ev(`document.querySelectorAll('.vg-tour, .vg-tour-card').forEach(x => x.remove()); ${D}.drawNow()`);
    await tab.ev(`${q(".vg-root")}.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`); await sleep(200);   // the first-time tour ends, as it would for a person
  };
  const shot = async name => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); const r = await tab.send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(SHOTS, name + ".png"), Buffer.from(r.result.data, "base64")); };
  // somewhere on screen the library's own hit test answers with this kind of thing
  const find = kind => tab.ev(`(() => { const h = ${A}; for (let y = 90; y < innerHeight - 50; y += 5) for (let x = 40; x < innerWidth - 40; x += 5) { const k = h.keyAt(x, y); if (k && k.kind === ${JSON.stringify(kind)} && (document.elementFromPoint(x, y) || {}).tagName === "CANVAS") return { id: k.id, x, y }; } return null; })()`);
  const click = async at => { for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) { await tab.send("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: type === "mouseMoved" ? "none" : "left", clickCount: 1 }); await sleep(60); } await sleep(400); };
  const pressed = () => tab.ev(`(document.querySelector('[data-dim][aria-pressed="true"]') || {dataset: {}}).dataset.dim`);
  try {
    check(data.strand && data.strand.days.length >= 20, "the sample data has no strand of journals to fold");
    await mount();
    check(await tab.ev(`!!${S} && ${S}.lib === true && ${D}.views().includes("genome") && !${D}.scenes()["genome-lib"]`), "Genome fold in the menu is the library's view, with no second copy");
    const beads = await tab.ev(`${A}.api.layout().beads.length`);
    check(beads === data.strand.days.length, `a bead for each of the plugin's ${data.strand.days.length} days (${beads})`);
    const stat = await tab.ev(`${A}.stat()`);
    check(/\d+ days · \d+ stretch(es)? · \d+ loops?/.test(stat) && (await tab.ev(`${q(".vg-status")}.innerText`)).includes(stat), `its stat line is the plugin's status: ${stat}`);
    const today = await tab.ev(`(() => { const t = ${S}.today(); return t && t.text; })()`);
    check(!!today && today.includes("Strongest loop"), `the Today strip names the strongest loop: ${today}`);
    check(await pressed() === "3d", "it opens in 3D");
    await shot("fold");
    const day = await find("day");
    check(!!day, "a day is on screen to click");
    if (day) {
      await tab.ev(`window.__opened = []`); await click(day);
      const journal = data.strand.paths[day.id], got = await tab.ev(`window.__opened[0] || ${D}.st.selected`);
      check(got === journal, `a click on day ${day.id} opens its journal ${journal}: ${got}`);
      await tab.ev(`${D}.st.selected && ${q(".vg-root")}.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`); await sleep(300);
    }
    const note = await find("note");
    check(!!note, "a note is on screen to click");
    if (note) {
      await click(note);
      check(await tab.ev(`${D}.st.selected`) === note.id, `a click on a note selects it in the plugin: ${await tab.ev(`${D}.st.selected`)}`);
      await tab.ev(`${q(".vg-root")}.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`); await sleep(300);
      check(await tab.ev(`${D}.st.selected`) == null && await tab.ev(`${D}.st.view`) === "genome", "Escape closes the note and stays on the fold");
    }
    await tab.ev(`${q('[data-dim="2d"]')}.click()`); await sleep(1200);
    check(await pressed() === "2d" && !!await find("cell"), "the 2D/3D switch lays it flat as a grid of days");
    await shot("flat");
    await tab.ev(`${q('[data-dim="3d"]')}.click()`); await sleep(1200);
    check(await pressed() === "3d" && !await find("cell"), "and stands it up again");
    check(!(await tab.ev("window.__errs")).length, "page errors: " + (await tab.ev("window.__errs.join('; ')")));
    await tab.close(); tab = null;
    // no journals: it says what it needs, and its button opens the graph
    await mount({ ...data, strand: { days: [], paths: [], ids: [], rows: [] } });
    check((await tab.ev(`${q(".vg-status")}.textContent`)).includes("0 days of journals"), "with no journals the status says so");
    await shot("empty");
    await tab.ev(`[...${q(".vg-lib")}.querySelectorAll("button")].find(b => b.textContent.trim() === "Open the graph").click()`); await sleep(500);
    check(await tab.ev(`${D}.st.view`) === "2d", "the empty fold's button opens the graph");
    check(!(await tab.ev("window.__errs")).length, "page errors with no journals");
  } catch (e) { fails.push(e.message); }
  if (tab) await tab.close();
  finish(fails, "Genome fold is the library's view: days open journals, notes select, flat and back, the empty state", "genome");
})();
