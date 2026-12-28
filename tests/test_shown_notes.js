// "Shown notes": one filter for every view. What is left out is not drawn or counted in the graph, the maps, Cosmos,
// the library views or "N to fix", it survives a change of view, and Show all brings everything back.
//   node tests/test_shown_notes.js [--vault <dir>]        exit 0 = pass
const { openPage, sleep, checks, finish } = require("./kit"), env = require("./env");
const { fails, that } = checks();
const D = "window.vaultGraph._debug", q = s => `document.querySelector(${JSON.stringify(s)})`;
const VGRules = new Function(require("../build").rulesSource(env.rules) + "; return VGRules;")();

// the query itself
{
  const notes = [
    { id: "Daily/2026/A.md", name: "A", folder: "Daily/2026", tags: ["daily/standup"], c: "Journal" },
    { id: "Systems/Kiosk/Printer Fix.md", name: "Printer Fix", folder: "Systems/Kiosk", tags: ["project/kiosk", "type/guide"], c: "Kiosk" },
    { id: "Systems/Kiosk Server/Server.md", name: "Server", folder: "Systems/Kiosk Server", tags: ["project/kiosk-server"], c: "Server" },
  ];
  const got = (q, out) => notes.filter(VGRules.shownBy({ q, out }, n => n.c)).map(n => n.name).join(",");
  const is = (q, want, out) => that("query " + JSON.stringify(q) + (out ? " less one" : ""), got(q, out) === want, got(q, out));
  is("", "A,Printer Fix,Server"); is("-folder:daily", "Printer Fix,Server"); is("folder:Systems/Kiosk", "Printer Fix");
  is('folder:"systems/kiosk server"', "Server"); is('-folder:"Systems/Kiosk Server', "A,Printer Fix"); is("tag:project/kiosk", "Printer Fix");
  is("tag:#project", "Printer Fix,Server"); is("-tag:type", "A,Server"); is("topic:kio", "Printer Fix"); is("printer", "Printer Fix");
  is("folder:daily folder:systems/kiosk", "A,Printer Fix"); is("folder:systems tag:project/kiosk-server", "Server"); is("- tag: -", "A,Server".replace("A,Server", "A,Printer Fix,Server"));
  is("", "A,Server", ["Systems/Kiosk/Printer Fix.md"]);
  // the kinds of thing a picture can hold: -is: leaves them out, is: keeps only them
  const kinds = [{ id: "n", name: "n" }, { id: "u", name: "u", isolated: true }, { id: "m", name: "m", moc: true }, { id: "p", name: "p", person: true }, { id: "w", name: "w", ghost: true }];
  const left = q => kinds.filter(VGRules.shownBy({ q, out: [] })).map(n => n.id).join("");
  for (const [q, want] of [["-is:unlinked", "nmpw"], ["-is:map", "nupw"], ["-is:person", "numw"], ["-is:unwritten", "nump"], ["-is:map -is:person", "nuw"], ["is:map", "m"], ["is:", "numpw"]])
    that("query " + q, left(q) === want, left(q));
}
(async () => {
  const phone = await openPage({ html: env.pageWith("mobile: true,", env.data()), mobile: true });
  try {
    await phone.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await phone.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000); await sleep(600);
    that("phone: the ⋯ menu lists Shown notes and opens it", await phone.ev(`(() => { const s = document.querySelector(".vg-toolsel"); if (![...s.options].some(o => o.value === "panel:shown")) return false; s.value = "panel:shown"; s.dispatchEvent(new Event("change")); return document.querySelector(".vg-filter").getBoundingClientRect().width > 0; })()`));
    that("phone: a filter shows in that menu, with the number hidden", await phone.ev(`(() => { const i = document.querySelector(".vg-filter"); i.value = "-a"; i.dispatchEvent(new Event("input")); return [...document.querySelector(".vg-toolsel").options].some(o => /Shown notes [(][0-9]+ hidden[)]/.test(o.text)) && document.querySelector(".vg-root").classList.contains("vg-filtering"); })()`));
  } finally { await phone.close(); }
  const tab = await openPage({ html: env.page() });
  try {
    if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 60000)) throw new Error("the page did not mount");
    const type = text => tab.ev(`(() => { const b = document.querySelector(".vg-shownbtn"); if (b && document.querySelector(".vg-picker").hidden) b.click(); const i = ${q(".vg-filter")}; if (!i) return false; i.value = ${JSON.stringify(text)}; i.dispatchEvent(new Event("input")); return true; })()`);
    const ids = test => tab.ev(`${D}.nodes.filter(n => !n.ghost && (${test})).map(n => n.id)`);
    that("there is a Shown notes box", await type(""));
    that("and its button opens it on screen", await tab.ev(`${q(".vg-filter")}.getBoundingClientRect().width > 0`));
    // the folder with the most notes: what gets left out
    const folder = await tab.ev(`(() => { const c = {}; for (const n of ${D}.nodes) if (!n.ghost && n.folder) { const f = n.folder.split("/")[0]; c[f] = (c[f] || 0) + 1; } return Object.entries(c).sort((a, b) => b[1] - a[1])[0][0]; })()`);
    const out = await ids(`(n.folder || "").split("/")[0] === ${JSON.stringify(folder)}`);
    that("some notes to leave out, and some to keep", out.length > 0 && out.length < await tab.ev(`${D}.nodes.length`), folder + " " + out.length);
    const fixes = () => tab.ev(`${D}.attention().map(a => a.id)`);
    const fixedOut = (await fixes()).filter(id => out.includes(id)).length;
    // the "show only" switches count and list what is shown
    await type(`-folder:"${folder}"`);
    const sw = await tab.ev(`(() => { const gone = new Set(${JSON.stringify(out)}), out = []; for (const cb of document.querySelectorAll("[data-ov]")) { cb.click(); const count = +cb.closest("label").querySelector(".vg-count").textContent, rows = [...document.querySelectorAll(".vg-ovlist [data-id]")].map(e => e.dataset.id); out.push({ k: cb.dataset.ov, count, rows: rows.length, hidden: rows.filter(id => gone.has(id)).length }); cb.click(); } return out; })()`);
    that("there are switches with notes", sw.some(s => s.rows > 0), JSON.stringify(sw));
    that("no switch lists a hidden note", sw.every(s => !s.hidden), JSON.stringify(sw));
    that("each switch counts what it lists", sw.every(s => s.count === s.rows || s.count > 200), JSON.stringify(sw));
    that('"N to fix" counts none of them', !(await fixes()).some(id => out.includes(id)), fixedOut + " counted before");
    const said = await tab.ev(`(${q(".vg-shown-count")} || {}).textContent || ""`);
    that("the count says how many are hidden", said.includes(String(out.length)), said);
    const OUT = JSON.stringify(out);
    // the side panel counts and lists what is shown
    const panel = () => tab.ev(`(() => { const p = document.querySelector('[data-panel="insights"]'); return { linked: +((p.querySelector('[data-stat="all"]') || {}).textContent || "").match(/[0-9]+/), rows: [...p.querySelectorAll("[data-id]")].map(e => e.dataset.id), gaps: [...p.querySelectorAll(".vg-gap")].map(e => [+e.dataset.a, +e.dataset.b]), banner: (document.querySelector(".vg-today-text") || {}).textContent || "" }; })()`);
    const linkedShown = await tab.ev(`(() => { const gone = new Set(${OUT}); return ${D}.nodes.filter(n => !gone.has(n.id) && !n.ghost && !n.person && !n.moc && !n.isolated).length; })()`);
    let p = await panel();
    that("the panel counts the linked notes shown", p.linked === linkedShown, p.linked + " for " + linkedShown);
    that("the panel lists no hidden note", !p.rows.some(id => out.includes(id)), p.rows.filter(id => out.includes(id)).join(", "));
    await type("");
    p = await panel();
    that("there is a topic gap to hide", p.gaps.length > 0);
    if (p.gaps.length) {
      const c = p.gaps[0][0], name = await tab.ev(`(${D}.nodes, document.querySelector('.vg-cl-main[data-c="${c}"] b').textContent)`);
      await type(`-topic:"${name}"`);
      p = await panel();
      that("no gap with a hidden topic is listed", !p.gaps.some(g => g.includes(c)), name);
      that("the banner names no hidden topic", !p.banner.includes(name), p.banner);
      const pairs = await tab.ev(`(() => { const g = document.querySelector('[data-panel="insights"] [data-stat="gaps"]'); g.click(); return new Promise(r => setTimeout(() => r({ rows: document.querySelectorAll(".vg-mx .vg-mx-name").length, named: [...document.querySelectorAll(".vg-mx .vg-mx-name")].some(b => +b.dataset.cl === ${c}) }), 700)); })()`);
      that("Topic pairs opens with topics", pairs.rows > 0, String(pairs.rows));
      that("Topic pairs leaves out a hidden topic", !pairs.named, name);
      await tab.ev(`${D}.setView("2d")`); await sleep(500);
    }
    await type(`-folder:"${folder}"`);
    for (const view of await tab.ev(`${D}.views()`)) {
      await tab.ev(`${D}.setView(${JSON.stringify(view)})`); await sleep(900);
      const drawn = await tab.ev(`(${D}.drawNow(), ${OUT}.filter(id => (${D}.P.get(id) || {}).a > 0.15))`);
      that(view + ": draws none of them", !drawn.length, drawn.length + " drawn");
    }
    const libs = await tab.ev(`Object.entries(${D}.scenes()).filter(([v, d]) => d.lib || d.deep).map(([v]) => v)`);
    that("library views to check", libs.length >= 10, String(libs.length));
    for (const view of libs) {
      await tab.ev(`${D}.setView(${JSON.stringify(view)}); ${D}.setDim("3d")`); await sleep(1200);
      const drawn = await tab.ev(`(() => { ${D}.drawNow(); const h = ${D}.library() && ${D}.library().handle(); return h ? ${OUT}.filter(id => h.where(id)) : null; })()`);
      if (drawn) that(view + ": draws none of them", drawn.length <= 1, drawn.length + " drawn");   // one: the note a view is about
    }
    await tab.ev(`${D}.setView("2d")`); await sleep(900);
    const shown = () => tab.ev(`(${D}.drawNow(), ${D}.nodes.filter(n => (${D}.P.get(n.id) || {}).a > 0.15).map(n => n.id))`);
    const some = await shown();
    that("the other notes are still drawn", some.length > 0);
    // one note, from its own panel
    const one = some.find(id => !id.startsWith("ghost:"));
    await tab.ev(`${D}.select(${JSON.stringify(one)})`); await sleep(300);
    const hid = await tab.ev(`(() => { const m = document.querySelector(".vg-more"); if (m) m.click(); const b = [...document.querySelectorAll(".vg-root button")].find(b => b.textContent.trim().replace(/^[^A-Za-z]+/, "") === "Hide"); if (!b) return false; b.click(); return true; })()`);
    that("a note's panel offers Hide", hid);
    await sleep(600);
    that("the hidden note is not drawn", !(await shown()).includes(one), one);
    await tab.ev(`(${q(".vg-shown-all")} || { click() {} }).click()`); await sleep(900);
    // the same by ticking, for anyone who doesn't type
    for (const [kind, test] of [["unlinked", "n.isolated"], ["map", "n.moc"], ["person", "n.person"], ["unwritten", "n.ghost"]]) {
      const gone = await tab.ev(`${D}.nodes.filter(n => ${test}).map(n => n.id)`);
      const box = `document.querySelector('.vg-leave[data-is="${kind}"]')`;
      if (!gone.length || !await tab.ev(`!!${box}`)) { that("a tick that leaves out " + kind, false, gone.length + " notes of that kind"); continue; }
      await tab.ev(`${box}.click()`); await sleep(700);
      that("ticking " + kind + " writes it in the box", await tab.ev(`${q(".vg-filter")}.value === "-is:${kind}"`));
      const still = await shown();
      that("ticking " + kind + " leaves them out", !still.some(id => gone.includes(id)), still.filter(id => gone.includes(id)).join(", "));
      await tab.ev(`${box}.click()`); await sleep(500);
      that("unticking " + kind + " empties the box", await tab.ev(`${q(".vg-filter")}.value === ""`));
    }
    // a filter kept under its own name
    await type(`-folder:"${folder}"`);
    const rows = () => tab.ev(`[...document.querySelectorAll(".vg-filters [data-sv] b")].map(b => b.textContent)`);
    const save = await tab.ev(`(() => { const f = document.querySelector(".vg-filterform"); if (!f) return false; f.querySelector("input").value = "Just work"; f.requestSubmit(); return true; })()`);
    that("there is a way to name a filter", save);
    that("the named filter is listed", (await rows()).join() === "Just work", (await rows()).join());
    that("and is not listed as a saved view", await tab.ev(`![...document.querySelectorAll(".vg-saved b")].some(b => b.textContent === "Just work")`));
    await tab.ev(`(${q(".vg-shown-all")} || { click() {} }).click()`); await sleep(500);
    const at = await tab.ev(`${D}.st.view`);
    await tab.ev(`(document.querySelector(".vg-filters [data-sv]") || { click() {} }).click()`); await sleep(900);
    that("picking it fills the box", await tab.ev(`${q(".vg-filter")}.value === ${JSON.stringify(`-folder:"${folder}"`)}`));
    that("and hides the same notes", !(await shown()).some(id => out.includes(id)));
    that("without changing the view", await tab.ev(`${D}.st.view`) === at);
    await sleep(1200);
    await tab.send("Page.reload"); await sleep(1500);
    await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 60000); await sleep(900);
    that("it is still there after a reload", (await rows()).join() === "Just work", (await rows()).join());
    await tab.ev(`(document.querySelector(".vg-filters [data-svdel]") || { click() {} }).click()`); await sleep(300);
    that("and can be deleted", !(await rows()).length);
    await tab.ev(`(${q(".vg-shown-all")} || { click() {} }).click()`); await sleep(900);
    // Leave out ticks and Collapse leaf notes are two switches: each changes only its own thing
    const folded = () => tab.ev(`${D}.st.leaves`);
    const tick = () => tab.ev(`document.querySelector('.vg-leave[data-is="map"]').click()`);
    const collapse = () => tab.ev(`(document.querySelector("input.vg-leaves") || { click() {} }).click()`);
    await tick(); await sleep(700);
    that("a Leave out tick does not fold leaf notes", !(await folded()));
    await tick(); await sleep(700);
    await collapse(); await sleep(700);
    that("Collapse leaf notes folds them", await folded());
    await collapse(); await sleep(700);
    // a control the code looks up by class has that class to itself, or the handler lands on something else
    const dir = require("path").join(__dirname, "..", "src", "graph", "view");
    const src = require("fs").readdirSync(dir).map(f => require("fs").readFileSync(require("path").join(dir, f), "utf8")).join("");
    const wired = [...new Set([...src.matchAll(/(?<![$])[$][(]"[.](vg-[a-z0-9-]+)"[)][.]on(?:change|click|input|submit)\b/g)].map(m => "." + m[1]))];
    const twice = await tab.ev(`${JSON.stringify(wired)}.filter(c => document.querySelectorAll(c).length > 1)`);
    that("no control the code wires up shares its class", wired.length > 10 && !twice.length, wired.length + " checked: " + twice.join(" "));
    // the box counts notes the way the status line does: maps and people are not notes, and are said apart
    await tick(); await sleep(700);
    const box = await tab.ev(`${q(".vg-shown-count")}.textContent`);
    const { notes, maps } = VGRules.noteCounts(await tab.ev(`${D}.nodes.map(n => ({ person: !!n.person, ghost: !!n.ghost, moc: !!n.moc }))`));
    that("leaving out maps hides no notes: the maps are the hidden ones", maps > 0 && box === notes + " notes shown, " + maps + " hidden", box);
    await tick(); await sleep(700);
    that("Show all empties the box", await tab.ev(`(${q(".vg-filter")} || {}).value === ""`));
    that("Show all brings them back", (await shown()).includes(one) && (await fixes()).filter(id => out.includes(id)).length === fixedOut);
    await type(`-folder:"${folder}"`);
    const snap = await tab.ev(`JSON.stringify(${D}.saved.snapshot())`);
    await type("");
    await tab.ev(`${D}.saved.apply(${snap})`); await sleep(900);
    that("a saved view brings its filter back", !(await shown()).some(id => out.includes(id)) && await tab.ev(`${q(".vg-filter")}.value !== ""`));
  } finally { await tab.close(); }
  finish(fails, "one Shown notes filter: graph, maps, library views and N to fix");
})().catch(e => { console.error("FAIL -", e); process.exit(1); });
