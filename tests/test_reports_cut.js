#!/usr/bin/env node
// Seven reports, one group in the picker, and every key an older version or a saved view may hold still opens the report that
// answers it, at the right section. Every picture view is still there.
//   node tests/test_reports_cut.js        exit 0 = pass
const fs = require("fs"), path = require("path"), assert = require("assert");
const { checks, finish, openPage } = require("./kit"), env = require("./env"), { VGRules: R } = env.notes();

const REPORTS = { flowlens: "Work in progress", stale: "Out of date", dupes: "Cleanup", write: "What's missing", matrix: "Topic pairs", attention: "Your week", guide: "Find and replace" };
// every report key 0.6.396 had that isn't a report any more, and where it goes; the section is named when the sample vault has rows for it
const OLD = { triage: "stale", debt: "stale", blast: "stale", spof: "stale", drift: "stale", code: "stale", control: "flowlens", survival: "flowlens", follow: "flowlens",
  twoway: "dupes", folders: "dupes", blind: "write", missing: "write", maptree: "write", mocalign: "write", timeline: "attention", river: "attention",
  ring: "matrix", projects: "matrix", people: "matrix", path: "matrix", adjacent: "matrix", netlens: "matrix" };

const PICTURES = ["blackhole", "2d", "3d", "neural", "cosmos", "subway", "weather", "foodweb", "cas9", "dungeon", "genome", "clock", "city", "courtyard", "atom", "station", "reactor", "cones", "loadpaths", "slime", "modes", "cosmos3d", "survivors", "triage", "wikirace"];

// ---- in the source: a button or a link names a report that exists, since only openLens knows the old keys
const src = path.join(__dirname, "..", "src"), files = fs.readdirSync(src, { recursive: true }).map(String).filter(f => f.endsWith(".js")).map(f => path.join(src, f));
assert.ok(files.length > 20, "the source files weren't found");
const text = files.map(f => fs.readFileSync(f, "utf8")).join("\n"), named = [...text.matchAll(/["'`]lens:([a-z]\w*)/g)].map(m => m[1]);
assert.ok(named.length > 5, "no report is named in the source: the pattern is wrong");
assert.deepStrictEqual([...new Set(named)].filter(k => !REPORTS[k]), [], "the source opens a report that isn't there");
// ---- every section an old key lands on is a section some report draws
const moved = text.match(/const LENS_MOVED = \{([\s\S]*?)\n {2}\};/); assert.ok(moved, "LENS_MOVED wasn't found");
const secs = [...moved[1].matchAll(/\["\w+", "([^"]+)"\]/g)].map(m => m[1]); assert.ok(secs.length >= 8, `only ${secs.length} sections read from LENS_MOVED`);
const rest = text.replace(moved[0], ""); secs.forEach(s => assert.ok(rest.includes(`"${s}"`), `no report draws a section called "${s}"`));

(async () => {
  const tab = await openPage({ html: env.pageWith("") }), { fails, ok: check } = checks(), D = "window.vaultGraph._debug";
  try {
    if (!await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000)) throw new Error("the graph didn't mount");
    const groups = await tab.ev(`[...document.querySelectorAll(".vg-viewsel optgroup")].map(g => [g.label, [...g.querySelectorAll("option")].map(o => o.value)])`);
    const inPicker = groups.filter(g => g[1].some(v => /^lens:/.test(v)));
    check(inPicker.length === 1, `reports sit in ${inPicker.length} groups: ${inPicker.map(g => g[0])}`);
    check(JSON.stringify(((inPicker[0] || [])[1] || []).filter(v => /^lens:/.test(v)).sort()) === JSON.stringify(Object.keys(REPORTS).map(k => "lens:" + k).sort()), `the picker lists ${(inPicker[0] || [])[1]}`);
    check(JSON.stringify((await tab.ev(`${D}.lenses()`)).sort()) === JSON.stringify(Object.keys(REPORTS).sort()), "the report list isn't the seven");
    const settled = `(() => { const b = document.querySelector(".vg-lens-body"); return b && !b.hasAttribute("aria-busy") && b.textContent.trim() ? 1 : 0; })()`;
    const look = () => tab.ev(`(() => { const b = document.querySelector(".vg-lens-body"); return { key: document.querySelector(".vg-lens").dataset.lens, title: document.querySelector(".vg-lens-title").textContent, text: b.textContent, secs: [...b.querySelectorAll("[data-sec]")].filter(s => !s.parentElement.closest("[data-sec]")).map(s => s.dataset.sec), landed: [...b.querySelectorAll(".is-landed")].map(s => s.dataset.sec) }; })()`);
    for (const [k, name] of Object.entries(REPORTS)) {
      await tab.ev(`${D}.openLens(${JSON.stringify(k)})`); check(await tab.waitFor(settled, 15000), `${name} never finished`);
      const s = await look(); check(s.title === name, `${k} is titled ${s.title}`); check(!/NaN|undefined|\[object/.test(s.text), `${name} shows a broken value`); check(!/didn't load/.test(s.text), `${name}: ${s.text.slice(0, 160)}`);
      check(new Set(s.secs).size === s.secs.length, `${name} draws a section twice: ${s.secs}`);
      await tab.ev(`${D}.closeLens()`);
    }
    const want = await tab.ev(`${D}.lensMoved()`);
    check(JSON.stringify(Object.keys(want).sort()) === JSON.stringify(Object.keys(OLD).sort()), `old keys covered: ${Object.keys(want)}`);
    let landed = 0;
    for (const [k, to] of Object.entries(OLD)) {
      await tab.ev(`${D}.openView(${JSON.stringify("lens:" + k)})`); check(await tab.waitFor(settled, 15000), `the old ${k} never finished`);
      const s = await look(), sec = (want[k] || [])[1]; check(s.key === to, `the old ${k} opens ${s.key}, not ${to}`);
      if (sec && s.secs.includes(sec)) { landed++; check(s.landed.includes(sec), `the old ${k} doesn't land on "${sec}"`); }
      await tab.ev(`${D}.closeLens()`);
    }
    check(landed >= 3, `the sample vault drew only ${landed} of the sections the old keys land on, so landing wasn't tested`);
    // the pictures are what stays: each one 0.6.396 had is still a view
    const views = await tab.ev(`${D}.allViews()`), keys = views.map(v => v.key), heads = await tab.ev(`${D}.viewMenus()`);
    check(heads.length >= 4, "the menu groups weren't read"); views.filter(v => v.menu && !heads.includes(v.menu)).forEach(v => fails.push(`${v.name} is in a group the picker doesn't have (${v.menu})`)); PICTURES.forEach(p => check(keys.includes(p), `the ${p} view is gone`));
  } catch (e) { fails.push(e.message); }
  await tab.close();
  // every report fits its panel on a computer and on a phone: nothing runs off the side, no tag is cut and no two dates touch
  for (const [w, h, mobile] of [[1280, 900, false], [390, 844, true]]) {
    const t = await openPage({ html: env.pageWith("guideScan: async () => ({ hits: [], near: null }),", env.data()), mobile });
    try {
      await t.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile });
      if (!await t.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000)) throw new Error(`${w}px: the graph didn't mount`);
      let tags = 0, dates = 0, rows = 0;
      // a rules file with a dozen saved searches (Jackson's has that many): their buttons take a second line, the form keeps its width
      await t.ev(`void (VGRules.RULES.guides = Array.from({ length: 12 }, (_, i) => ({ name: "Retired tag number " + i, seq: "tech" + i })))`);
      for (const [k, name] of Object.entries(REPORTS)) {
        await t.ev(`${D}.openLens(${JSON.stringify(k)})`); check(await t.waitFor(`${D}.chartsSettled() ? 1 : 0`, 15000), `${w}px: ${name} never settled`);
        const r = await t.ev(`(() => { const b = document.querySelector(".vg-lens-body"), box = x => x.getBoundingClientRect(), T = [...b.querySelectorAll(".vg-tl-tag")].filter(x => box(x).width), M = [...b.querySelectorAll(".vg-tl-months > span")].map(x => { const g = document.createRange(); g.selectNodeContents(x); return g.getBoundingClientRect(); });
          return { over: b.scrollWidth - b.clientWidth, none: [...b.querySelectorAll('[data-sec]')].filter(x => /None\\.$/.test(x.textContent.replace(/Search notes\\s*$/, '').trim())).length, rows: b.querySelectorAll('.vg-st-row').length, wrapped: [...b.querySelectorAll('.vg-st-row')].filter(x => { const i = x.querySelector('.vg-item'), c = x.querySelector('.vg-sugg-acts'); return i && c && box(c).width && box(c).top >= box(i).bottom - 2; }).length, tags: T.length, cut: T.filter(x => { const p = box(x.closest(".vg-tl-label")), q = box(x); return q.right > p.right + 1 || q.bottom > p.bottom + 1; }).length, dates: M.length, touch: M.filter((m, i) => i && m.left < M[i - 1].right + 2).length }; })()`);
        tags += r.tags; dates += r.dates;
        if (k === "guide") check(await t.ev(`document.querySelectorAll(".vg-guide [data-guide-preset]").length`) === 12, `${w}px: ${name} didn't draw its form with the saved searches, so its fit wasn't tested`);
        check(r.over <= 1, `${w}px: ${name} runs ${r.over}px off the side`); check(!r.none, `${w}px: ${name} draws ${r.none} sections with nothing in them`); check(!r.wrapped, `${w}px: ${name} drops the buttons under ${r.wrapped} rows`); rows += r.rows;
        check(!r.cut, `${w}px: ${name} cuts off ${r.cut} tags`); check(!r.touch, `${w}px: ${name} has ${r.touch} dates touching`);
      }
      check(tags > 0 && dates > 1 && rows > 0, `${w}px: ${tags} tags, ${dates} dates and ${rows} rows seen, so their fit wasn't tested`);
    } catch (e) { fails.push(e.message); } finally { await t.close(); }
  }
  finish(fails, "seven reports in one group, every old key lands on its replacement, every picture view still there");
})();
