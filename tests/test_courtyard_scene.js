#!/usr/bin/env node
// The courtyard view (views/src/courtyard/scene.js) in the graph page, headless Chrome, at 1100 x 800, 1400 x 900 and on
// a phone (390 x 844), on the sample vault or --vault [dir] (with its HQ notes, so the weather and requests are its own):
//   - on desktop the scene fills the pane: the canvas at least 80% of its height, the buildings at the largest whole
//     scale that fits between the words and the buttons (a yard wider than the pane scrolls, as on a phone);
//   - it is in the view picker under its plain name, with the id courtyard;
//   - its frame has the stat line, a one-line explanation that doesn't explain it by its own name, a legend, and a next
//     step whose button opens a note;
//   - every building of every yard is on screen at desktop width (on a phone: within the yard's sideways scroll), clear of
//     the frame's words and buttons, none overlapping, none cut off; Next yard and the archway lead to the next yard;
//   - a press on a window with one note opens it (the host's selection); a window with several lists them all;
//   - a drag slides the layers at different rates (parallax);
//   - a frame after the first (life and weather stepped too, in a winter storm at night: the most there is to draw)
//     draws in under 4 ms, at desktop and phone size;
//   - with reduced motion nothing moves (no walking, no weather falling) and the sky still follows the clock; the loop
//     stops while the page is hidden and drops to 10 frames a second after a minute with no input;
//   - a request bubble opens its note when pressed;
//   - the pictures (at a fixed noon in July, held still) match the approved ones in tests/shots/<system>/courtyard-<width>.png
//     (sample vault only; --approve makes today's the approved ones). On the sample, the page runs on the sample as it
//     is on one fixed day (env.fixedSample, its clock set to that day), so the pictures are the same whatever day the
//     test runs. Every run leaves them in .out/courtyard/ (or --shots dir) to look at.
//   node tests/test_courtyard_scene.js [--vault [dir]] [--approve] [--shots dir]        exit 0 = pass
const fs = require("fs"), path = require("path");
const { openPage, sleep, checks, finish, noTour, shotMatches } = require("./kit");
const pct = v => Math.round(v * 100) + "%";
// the page opens a note outside the graph in the app (an obsidian:// link); here it is kept on window.__opened to check
const OPEN = "openNote: path => { location.href";
const noted = html => { if (!html.includes(OPEN)) throw new Error("the page no longer opens notes the way this test expects (" + OPEN + ")"); return html.replace(OPEN, "openNote: path => { window.__opened = path; if (path) return; location.href"); };
const env = require("./env");

const approve = process.argv.includes("--approve");
const shotsAt = process.argv.indexOf("--shots"), SHOTS = shotsAt > 0 ? process.argv[shotsAt + 1] : env.out("courtyard" + (env.VAULT ? "-vault" : ""));
const SIZES = [[1100, 800, false], [1400, 900, false], [390, 844, true]];
const NOON = +new Date(2026, 6, 15, 12, 30), STORM_NIGHT = +new Date(2026, 11, 14, 22, 30), FILL = 0.8;
const BUDGET_MS = 4;
// the sample as on one fixed day (not today's sample, which moves with the date); a real vault as it is
const FIXED = env.VAULT ? null : env.fixedSample();
const pageAt = extra => FIXED ? env.atDay(env.pageSaved({ view: "courtyard" }, extra, FIXED.data), FIXED.day) : env.pageSaved({ view: "courtyard" }, extra, { ...env.data(), hq: env.hqData() });
const D = "window.vaultGraph._debug", H = `${D}.scenes().courtyard.api.handle()`;

(async () => {
  const { fails, ok } = checks(), missing = [];
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const [w, h, mobile] of SIZES) {
    const at = `${w} px`;
    const tab = await openPage({ html: noted(pageAt(mobile ? "mobile: true," : "")), mobile });
    try {
      await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile });
      if (!await tab.waitFor(`window.vaultGraph && window.vaultGraph._debug && ${D}.scenes().courtyard && ${H} ? 1 : 0`, 30000)) throw new Error("the courtyard didn't mount");
      await noTour(tab);
      await tab.ev(`window.__errs = []; addEventListener("error", e => __errs.push(String(e.message)))`);
      await sleep(1200);
      const ev = js => tab.ev(js);
      // a fixed clock and weather, held still, for the checks and pictures that follow (the motion checks come last)
      await ev(`${H}.api.freeze({ now: ${NOON}, weather: "clear", still: true })`);

      // ---- desktop: the scene fills the pane ---------------------------------------------------------------------------
      if (!mobile) {
        const fill = await ev(`${H}.api.fill()`), v = await ev(`${H}.api.view()`);
        ok(fill.canvas >= FILL, `${at}: the scene fills ${pct(fill.canvas)} of the pane's height (at least ${pct(FILL)})`);
        ok(Math.floor(v.roomH / ((await ev(`(() => { const a = ${H}.api.buildings(); return Math.max(...a.map(b => b.y + b.h)) - Math.min(...a.map(b => b.y)); })()`)) / v.scale)) >= v.scale, `${at}: the scale (${v.scale}) is the largest whole number at which the buildings fit the room's height (${Math.round(v.roomH)} px)`);
        ok(fill.buildings >= 0.5, `${at}: the buildings, roof to fence, take ${pct(fill.buildings)} of the pane's height`);
      }

      // ---- the picker and the frame ----------------------------------------------------------------------------------------
      ok(await ev(`${D}.st.view`) === "courtyard", `${at}: the saved view opens the courtyard`);
      const named = await ev(`[...document.querySelectorAll("select option")].filter(o => o.value === "courtyard").map(o => o.textContent.trim())`);
      ok(named.some(t => /your vault as a courtyard/i.test(t) || t === "Courtyard"), `${at}: the picker lists it by its plain name (${JSON.stringify(named)})`);
      const frame = await ev(`(() => { const q = s => document.querySelector(".vg-lib " + s), shown = e => !!e && getComputedStyle(e).display !== "none" && e.getBoundingClientRect().height > 0;
        const ctl = q(".vgv-controls"); return { stat: ${H}.stat(), pill: (document.querySelector(".vg-status") || {}).innerText || "", line: (q(".vgv-line") || {}).innerText || "", lineShown: shown(q(".vgv-line")),
          legend: q(".vgv-legend") ? q(".vgv-legend").childElementCount : 0, key: shown(q('.vgv-controls button[title^="How the notes"]')), legendShown: shown(q(".vgv-legend")),
          hint: ctl && ctl.firstElementChild ? ctl.firstElementChild.innerText : "", buttons: ctl ? [...ctl.querySelectorAll("button")].map(b => b.textContent) : [] }; })()`);
      ok(/^\d+ buildings? · \d+ lit windows · \d+ litter · care \d+%$/.test(frame.stat), `${at}: the stat line reads like "11 buildings · 342 lit windows · 513 litter · care 86%" (${frame.stat})`);
      ok(await ev(`(() => { const s = document.querySelector(".vg-dimseg"); return !s || s.hidden; })()`), `${at}: no 2D/3D switch (the picture is only flat)`);
      ok(frame.pill.includes(frame.stat), `${at}: the status pill shows it (${frame.pill})`);
      ok(frame.lineShown && frame.line.length > 40 && !/courtyard/i.test(frame.line), `${at}: a one-line explanation, not by its own name (${frame.line})`);
      ok(frame.legend >= 4 && (frame.legendShown || frame.key), `${at}: a legend of ${frame.legend} items${mobile ? ", behind What is this?" : ""}`);
      // the words lie on a painted sky and road: each block has the frame's backing and the theme's full text colour
      const bare = await ev(`(() => { const all = [...document.querySelectorAll(".vg-lib .vgv-line, .vg-lib .vgv-legend, .vg-lib .vgv-controls > div:not(:has(button))")], fg = getComputedStyle(document.querySelector(".vg-lib .vgv-frame")).color;
        return { n: all.length, bad: all.filter(e => { const s = getComputedStyle(e); return s.color !== fg || s.backgroundColor === "rgba(0, 0, 0, 0)"; }).map(e => e.innerText.slice(0, 40)) }; })()`);
      ok(bare.n >= 3 && !bare.bad.length, `${at}: every line of words over the picture has a backing and the full text colour (${bare.n} blocks; without: ${bare.bad.join(" | ") || "none"})`);
      const dots = await ev(`[...document.querySelectorAll(".vg-lib .vgv-legend > span:not(.vgv-mark) > i")].map(e => getComputedStyle(e).boxShadow)`);
      ok(dots.length >= 4 && dots.every(s => s !== "none"), `${at}: every colour in the key has an outline, so a pale or dark one shows on the backing (${dots.filter(s => s === "none").length} of ${dots.length} without)`);
      ok(/least cared for/i.test(frame.hint) && frame.buttons.includes("Open the first"), `${at}: a next step with its button (${frame.hint} | ${frame.buttons.join(", ")})`);

      // ---- every building of every yard: on screen, clear of the words, apart, whole ----------------------------------------
      const yards = await ev(`${H}.api.yards()`);
      for (let y = 0; y < yards; y++) {
        if (y > 0) {
          // the second yard is through the archway: the Next yard button (and a press on the arch) goes there
          const before = await ev(`${H}.api.yard()`);
          ok(await ev(`(() => { const b = [...document.querySelectorAll(".vg-lib .vgv-controls button")].find(b => b.textContent === "Next yard"); if (!b) return false; b.click(); return true; })()`), `${at}: a Next yard button`);
          await sleep(300);
          ok(await ev(`${H}.api.yard()`) === before + 1, `${at}: Next yard shows yard ${before + 2}`);
        }
        const r = await ev(`(() => { const h = ${H}, c = h.api.canvas(), ctl = document.querySelector(".vg-lib .vgv-controls"), head = document.querySelector(".vg-lib .vgv-head");
          const low = ctl && ctl.firstElementChild ? ctl.firstElementChild.getBoundingClientRect().top : innerHeight, high = head ? head.getBoundingClientRect().bottom : 0;
          const out = [], wide = h.api.view().wide; h.api.rest(); for (const b of h.api.buildings()) { if (!wide) h.api.look(b.id); const s = h.api.buildings().find(x => x.id === b.id); out.push({ ...s, inside: s.x >= Math.max(0, c.x) - 0.5 && s.x + s.w <= Math.min(innerWidth, c.x + c.w) + 0.5 && s.y >= Math.max(c.y, high) - 0.5 && s.y + s.h <= Math.min(c.y + c.h, low) + 0.5 }); }
          h.api.rest(); return { list: out, all: h.api.buildings(), scale: h.api.scale(), view: h.api.view() }; })()`);
        const outside = r.list.filter(b => !b.inside).map(b => `${b.name} ${JSON.stringify([b.x, b.y, b.w, b.h].map(Math.round))}`);
        ok(r.list.length > 0 && !outside.length, `${at}, yard ${y + 1}: every building is on screen${r.view.wide ? " at once" : " (scrolled to)"}, whole and clear of the words (${r.list.length}; outside: ${outside.join("; ")})`);
        const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        const pairs = []; for (let i = 0; i < r.all.length; i++) for (let j = i + 1; j < r.all.length; j++) if (hit(r.all[i], r.all[j])) pairs.push(`${r.all[i].name} / ${r.all[j].name}`);
        ok(!pairs.length, `${at}, yard ${y + 1}: no two buildings overlap (${pairs.join("; ")})`);
        ok(r.scale >= 1 && Number.isInteger(r.scale), `${at}: scaled by a whole number (${r.scale})`);
        await shot(tab, `courtyard-${w}${y ? "-yard" + (y + 1) : ""}.png`, y === 0);
      }
      if (yards > 1) {
        // and the archway leads back: a press on it (a real click at its place) goes to the yard it names
        // (on a phone the arch may be off to one side: slide there first, as a finger would)
        const arch = await ev(`(() => { const a = ${H}.api, first = a.anchors().find(x => x.kind === "arch"); if (first) a.drag(first.x < innerWidth / 2 ? 2000 : -2000); return a.anchors().find(x => x.kind === "arch"); })()`);
        ok(!!arch, `${at}: the last yard has an archway`);
        if (arch) { await click(tab, arch.x + arch.w / 2, arch.y + arch.h / 2); await sleep(300); ok(await ev(`${H}.api.yard()`) === Number(arch.id), `${at}: a press on the archway goes to yard ${Number(arch.id) + 1}`); }
        await ev(`${H}.api.goYard(0)`);
      }

      // ---- a press: one note opens it, several are listed -----------------------------------------------------------------
      await ev(`${H}.api.rest()`);
      const wins = await ev(`${H}.api.anchors().filter(a => a.kind === "window" || a.kind === "door" || a.kind === "litter")`);
      const inView = a => a.x > 0 && a.x + a.w < w && a.y > 0 && a.y + a.h < h;
      // one note: a window holding one (a vault this size may have none: then a front door, the building's map, or a piece of litter)
      const one = ["window", "litter", "door"].map(k => wins.find(a => a.kind === k && a.id && (a.ids || [a.id]).length === 1 && inView(a))).find(Boolean);
      if (one) { await click(tab, one.x + one.w / 2, one.y + one.h / 2); await sleep(400); ok(await ev(`${D}.st.selected`) === one.id, `${at}: a press on a ${one.kind} opens its note (${one.id})`); }
      else ok(false, `${at}: nothing with one note on screen to press`);
      // (a picked note opens the inspector, which narrows the pane or, on a phone, covers it: let it go, then look again)
      await ev(`${D}.select(null)`); await sleep(400);
      const many = (await ev(`${H}.api.anchors().filter(a => a.kind === "window")`)).find(a => a.ids && a.ids.length > 1 && inView(a));
      if (many) {
        await ev(`${D}.st.selected = null`);
        await click(tab, many.x + many.w / 2, many.y + many.h / 2); await sleep(300);
        const top = await ev(`(() => { const e = document.elementFromPoint(${many.x + many.w / 2}, ${many.y + many.h / 2}); return e ? e.className : null; })()`);
        const rows = await ev(`[...document.querySelectorAll(".vg-lib .vgv-insights button")].filter(b => b.textContent === "Open").length`);
        ok(await ev(`${H}.api.listing()`) && rows === many.ids.length, `${at}: a window holding ${many.ids.length} notes lists them all (${rows} rows; pressed on ${top})`);
        await ev(`(() => { const b = [...document.querySelectorAll(".vg-lib .vgv-insights button")].find(b => b.textContent === "Open"); if (b) b.click(); })()`); await sleep(300);
        ok(await ev(`${D}.st.selected`) === many.ids[0] && !await ev(`${H}.api.listing()`), `${at}: its Open opens the note and closes the list`);
      }
      // the next step's button opens a note too
      await ev(`${D}.st.selected = null`);
      await ev(`(() => { const b = [...document.querySelectorAll(".vg-lib .vgv-controls button")].find(b => b.textContent === "Open the first"); if (b) b.click(); })()`); await sleep(400);
      ok(!!await ev(`${D}.st.selected`), `${at}: Open the first opens a note (${await ev(`${D}.st.selected`)})`);

      // ---- on a pane narrower than the yard, a chevron at each edge with more yard that way; a press slides that way --------
      await ev(`${D}.select(null)`); await sleep(400);   // (the note just opened has its inspector over the picture on a phone)
      const chev = await ev(`(() => { ${H}.api.rest(); return ${H}.api.chevrons(); })()`);
      if (!await ev(`${H}.api.view().wide`)) {
        ok(chev.length >= 1 && chev.every(c => c.w >= 14 && c.h >= 30), `${at}: a chevron shows there is more yard sideways (${JSON.stringify(chev.map(c => c.dir))})`);
        const c = chev.find(x => x.dir > 0) || chev[0], cam0 = (await ev(`${H}.api.view()`)).cam;
        await click(tab, c.x + c.w / 2, c.y + c.h / 2); await sleep(200);
        const cam1 = (await ev(`${H}.api.view()`)).cam;
        ok(Math.sign(cam1 - cam0) === c.dir, `${at}: pressing it slides the yard that way (${cam0} to ${cam1})`);
        await ev(`${H}.api.rest()`);
      } else ok(!chev.length, `${at}: no chevrons when the whole yard shows`);

      // ---- a drag: the layers slide at their own rates -----------------------------------------------------------------------
      const par = await ev(`(() => { const a = ${H}.api; a.rest(); const s0 = a.layerAt("sky").x, y0 = a.layerAt("yard").x, f0 = a.layerAt("front").x; a.drag(-20); const r = { sky: a.layerAt("sky").x - s0, yard: a.layerAt("yard").x - y0, front: a.layerAt("front").x - f0 }; a.rest(); return r; })()`);
      ok(Math.abs(par.yard) > 0 && Math.abs(par.sky) < Math.abs(par.yard) && Math.abs(par.front) > Math.abs(par.yard), `${at}: a drag moves the sky least and the fence most (${JSON.stringify(par)})`);

      // ---- a request bubble: pressing it opens its note -----------------------------------------------------------------------
      await ev(`${D}.select(null)`); await ev(`${H}.api.rest()`); await sleep(200);
      const bub = (await ev(`${H}.api.anchors().filter(a => a.kind === "request" && a.id)`)).find(inView);
      // (a request's note is often a journal, which the graph leaves out: the host opens it in the app instead, openNote)
      if (bub) { await ev("window.__opened = null"); await click(tab, bub.x + bub.w / 2, bub.y + bub.h / 2); await sleep(400); const got = [await ev(`${D}.st.selected`), await ev("window.__opened")]; ok(got.includes(bub.id), `${at}: a press on a speech bubble opens its note (${bub.id}; opened ${JSON.stringify(got)})`); }
      else ok(!(await ev(`${H}.api.model().requests.length`)) || !mobile, `${at}: a request bubble on screen to press`);
      await ev(`${D}.select(null)`); await sleep(300);

      // ---- life: it moves; with reduced motion it holds still, and the sky still follows the clock --------------------------------
      await ev(`${H}.api.freeze({ now: ${NOON}, weather: "rain", still: false })`); await sleep(100);
      const lifeAt = () => ev(`JSON.stringify(${H}.api.life().residents.map(r => [Math.round(r.x * 10), Math.round(r.y * 10), r.pose]))`);
      const moved = await (async () => { const a = await lifeAt(), p0 = await ev(`${H}.snapshot()`); await sleep(2500); return { life: a !== await lifeAt(), picture: p0 !== await ev(`${H}.snapshot()`) }; })();
      const loop0 = await ev(`${H}.api.loop()`);
      ok(loop0.running && loop0.fps === 30 && moved.picture, `${at}: with motion the yard moves at 30 frames a second (${JSON.stringify(loop0)}; picture changed: ${moved.picture}, residents moved: ${moved.life})`);
      // Pause and Speed, the same two buttons as every other view that moves (play.js)
      const hit = title => ev(`(() => { const b = [...document.querySelectorAll(".vgv-controls button")].find(x => x.offsetParent && x.title === ${JSON.stringify(title)}); if (b) b.click(); return !!b; })()`);
      const shownFor = async ms => { const a = await ev(`${H}.play.time`); await sleep(ms); return (await ev(`${H}.play.time`)) - a; };
      ok(await hit("Hold the picture still"), `${at}: Pause is offered`); await sleep(200);
      const held0 = await lifeAt(), heldPic = await ev(`${H}.snapshot()`); await sleep(900);
      ok(held0 === await lifeAt() && heldPic === await ev(`${H}.snapshot()`), `${at}: paused, the residents and the rain hold still`);
      ok(await hit("Let it move again"), `${at}: the same button lets it go on`); await sleep(200);
      const slow = await shownFor(1000); await hit("Change how fast it moves"); await hit("Change how fast it moves"); const quick = await shownFor(1000);
      ok(slow > 0 && quick > slow * 2, `${at}: at speed 4 its time runs faster (${slow.toFixed(2)} then ${quick.toFixed(2)})`);
      await ev(`${H}.play.set({ speed: 1 })`);
      await ev(`${H}.api.idleFor(61000)`);
      ok((await ev(`${H}.api.loop()`)).fps === 10, `${at}: after a minute with no input it drops to 10 frames a second`);
      await ev(`${H}.api.idleFor(0)`);
      await ev(`(() => { Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); })()`); await sleep(200);
      const hid = await ev(`${H}.api.loop()`), t0 = await ev(`${H}.api.life().time`); await sleep(500);
      ok(!hid.running && hid.fps === 0 && t0 === await ev(`${H}.api.life().time`), `${at}: hidden, the loop stops (${JSON.stringify(hid)})`);
      await ev(`(() => { delete document.visibilityState; document.dispatchEvent(new Event("visibilitychange")); })()`); await sleep(300);
      ok((await ev(`${H}.api.loop()`)).running, `${at}: shown again, it carries on`);
      await ev(`(() => { document.hasFocus = () => false; })()`); await sleep(200);
      const away = await ev(`${H}.api.loop()`), t1 = await ev(`${H}.api.life().time`); await sleep(500);
      ok(!away.running && t1 === await ev(`${H}.api.life().time`), `${at}: with another program in front, the yard holds still (${JSON.stringify(away)})`);
      await ev(`(() => { delete document.hasFocus; dispatchEvent(new Event("focus")); })()`); await sleep(300);
      await tab.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] }); await sleep(300);
      await ev(`${H}.api.freeze({ now: ${STORM_NIGHT}, weather: "storm", still: false })`); await sleep(200);
      const calm = await (async () => { const a = await lifeAt(), p0 = await ev(`${H}.snapshot()`); await sleep(1500); return { life: a === await lifeAt(), picture: p0 === await ev(`${H}.snapshot()`), loop: await ev(`${H}.api.loop()`), sky: await ev(`${H}.api.sky().name`) }; })();
      ok(calm.life && calm.picture && !calm.loop.running, `${at}: with reduced motion nothing moves, not even a storm (residents still: ${calm.life}, picture still: ${calm.picture}, loop ${JSON.stringify(calm.loop)})`);
      ok(!(await hit("Hold the picture still")) && !(await hit("Change how fast it moves")), `${at}: with reduced motion there is nothing to pause`);
      ok(calm.sky === "night", `${at}: with reduced motion the sky still follows the clock (${calm.sky} at 22:30)`);
      await tab.send("Emulation.setEmulatedMedia", { features: [] }); await sleep(200);

      // ---- the frame budget: a frame after the first, under 4 ms, with the most there is to draw (a winter storm at night) ----------
      await ev(`${H}.api.freeze({ now: ${STORM_NIGHT}, weather: "storm", still: false })`);
      // another program on the machine can only make a frame slower, so the best of a few spaced rounds is the drawing's own time;
      // a scene that is too slow is too slow in every round
      let t = await ev(`${H}.api.time(60)`);
      for (let round = 1; round < 5 && t.frame >= BUDGET_MS; round++) { await sleep(1500); const again = await ev(`${H}.api.time(60)`); if (again.frame < t.frame) t = again; }
      ok(t.frame < BUDGET_MS, `${at}: a frame after the first takes ${t.frame.toFixed(2)} ms in a storm at night (budget ${BUDGET_MS}); composing the layers once took ${Math.round(t.compose)} ms`);
      const errs = await ev("window.__errs");
      ok(!errs.length, `${at}: page errors: ${errs.join("; ")}`);
      console.log(`  ${at}: ${frame.stat}; ${yards} yard(s), scale ${await ev(`${H}.api.scale()`)}, frame ${t.frame.toFixed(2)} ms`);
    } catch (e) { fails.push(`${at}: crashed: ${e.message}`); }
    await tab.close();
  }
  if (missing.length) {
    const words = `no approved courtyard pictures for ${process.platform} (${missing.join(", ")}): look at tests/shots/actual/, then node tests/test_courtyard_scene.js --approve`;
    if (process.env.CI) fails.push(words); else console.log("note: " + words);
  }
  finish(fails, `the courtyard opens, frames and draws every building at 1100 and 390 px (pictures in ${SHOTS})`, "courtyard scene");

  // a screenshot to look at, and (sample vault, first yard) compared with its approved picture
  async function shot(tab, name, compare) {
    await tab.ev(`(() => { const h = ${H}; h.api.freeze({ now: ${NOON}, weather: "clear", still: true }); h.api.rest(); })()`); await sleep(150);
    const r = await tab.send("Page.captureScreenshot", { format: "png" }), b64 = r.data || r.result.data;
    fs.writeFileSync(path.join(SHOTS, name), Buffer.from(b64, "base64"));
    if (env.VAULT || !compare) return;
    const m = await shotMatches(tab, name, b64, { approve });
    if (m.status === "missing") missing.push(name);
    if (m.status === "changed") fails.push(`${name}: ${(m.share * 100).toFixed(2)}% of the picture changed. Look at tests/shots/actual/${name}; if it is wanted: node tests/test_courtyard_scene.js --approve`);
  }
})();

// a real press at a page point: down and up through the browser's input, as a finger or mouse gives it
async function click(tab, x, y) {
  for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
}
