#!/usr/bin/env node
// The sidebar says what its items do and hold (2D persona round, 2026-11-28): the linked notes tile promised to fit the
// graph and opened a search, a map listing notes read "covers no topic", a topic's words and notes ran together, and its
// count didn't say that some of those notes are not drawn.
const { sleep, checks, finish, openPage } = require("./kit"), env = require("./env");
const { fails, ok: check } = checks();
(async () => {
  const data = env.data(), tab = await openPage({ html: env.pageWith("", data), mobile: false });
  try {
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    check(await tab.waitFor("document.querySelector('.vg-cluster') && document.querySelector('[data-stat=all]') ? 1 : 0", 30000), "the sidebar must be there");
    await sleep(500);
    const tile = await tab.ev("(() => { const b = document.querySelector('[data-stat=all]'); return [b.title, b.getAttribute('aria-label') || '', b.textContent].join(' | '); })()");
    check(!/fit/i.test(tile) && /search/i.test(tile), "the linked notes tile says it opens search: " + tile);
    const text = await tab.ev("document.querySelector('.vg-side').textContent");
    check(!/covers no topic/.test(text) && /lists \d+ notes?, not a topic's map/.test(text), "a map for no topic says what it lists");
    const rows = await tab.ev("[...document.querySelectorAll('.vg-cluster')].map(e => ({ c: +e.dataset.c, bar: parseFloat(e.querySelector('.vg-bar i').style.width), t: e.textContent }))");
    let unlinked = 0;
    for (const r of rows) {
      check(/healthy \(\d+\+ words, edited in the last \d+ days, no broken links\)/.test(r.t), "healthy states its limits: " + r.t);
      check(r.bar === +(r.t.match(/(\d+)% healthy/) || [])[1], "the bar shows the healthy share written beside it: " + r.bar + " " + r.t.trim().slice(0, 80));
      check(/Main notes: /.test(r.t), "a topic names its main notes: " + r.t);
      const c = data.clusters.find(x => x.id === r.c);
      if (c.keywords) check(/Common words: /.test(r.t), "and its common words: " + r.t);
      const alone = data.nodes.filter(n => n.cluster === r.c && !n.ghost && !n.moc && !n.person && n.isolated).length;
      if (alone) { unlinked++; check(r.t.includes(alone + " with no links"), "and the notes with no links: " + r.t); }
    }
    check(unlinked > 0, "the sample needs a topic with an unlinked note");
    await tab.ev("document.querySelector('[data-stat=all]').click()"); await sleep(500);
    const pal = await tab.ev("document.querySelector('.vg-palette-list').textContent");
    check(/Most connecting/.test(pal) && !/influential/i.test(pal), "the list is headed with the same words as the notes: " + pal.slice(0, 60));
  } catch (e) { fails.push(e.message); }
  await tab.close();
  finish(fails, "The sidebar says what its items do and hold", "sidebar words");
})();
