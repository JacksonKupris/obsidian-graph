#!/usr/bin/env node
// A closed graph stops watching: nothing it set up to follow sizes or changes runs after destroy() empties the page.
// (The self-test of 0.6.295 logged "Cannot read properties of null (reading 'offsetHeight')" from the dock watcher.)
const { sleep, checks, finish, openPage } = require("./kit");
const env = require("./env");
(async () => {
  // every watcher the page makes is kept, with whether it was told to stop
  const spy = `<script>window.__watchers = []; for (const name of ["ResizeObserver", "MutationObserver", "IntersectionObserver"]) { const Real = window[name]; window[name] = class extends Real {
    constructor(fn, o) { super(fn, o); this.record = { name, live: false, targets: [] }; window.__watchers.push(this.record); }
    observe(t, o) { this.record.live = true; this.record.targets.push(t); return super.observe(t, o); }
    disconnect() { this.record.live = false; return super.disconnect(); } }; }</script>`;
  const tab = await openPage({ html: env.pageWith("").replace("<head>", () => "<head>" + spy) });
  const { fails, ok: check } = checks();
  try {
    if (!await tab.waitFor("window.vaultGraph ? 1 : 0", 20000)) throw new Error("the graph didn't mount");
    await sleep(500);
    // what watches something inside the graph
    const inside = `window.__watchers.filter(w => w.live && w.targets.some(t => t === document.getElementById("vg") || document.getElementById("vg").contains(t) || !t.isConnected))`;
    check(await tab.ev(`${inside}.length >= 3`), "the open graph watches its own sizes (the spy sees them)");
    await tab.ev(`window.vaultGraph.destroy()`);
    await sleep(600);
    const left = await tab.ev(`${inside}.map(w => w.name + " on " + w.targets.map(t => t.className || t.id || t.nodeName).join(","))`);
    check(left.length === 0, `still watching after destroy: ${left.join(" | ")}`);
    const errors = tab.errors ? await tab.errors() : [];
    check(errors.length === 0, `errors after destroy: ${errors.join(" | ")}`);
  } catch (e) { fails.push(e.message); }
  await tab.close();
  finish(fails, "a closed graph stops watching", "view teardown");
})();
