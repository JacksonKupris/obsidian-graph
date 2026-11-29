#!/usr/bin/env node
// "Well linked, not mentioned lately" lists only notes that many notes link to (2D persona round, 2026-11-28: it listed a
// note that said "Nothing links here").
const { sleep, checks, finish, openPage } = require("./kit"), env = require("./env");
const { fails, ok: check } = checks();
(async () => {
  const data = env.data();
  data.nodes.forEach(n => { n.recent = 0; });   // none mentioned lately, so only the link count decides
  const tab = await openPage({ html: env.pageWith("", data), mobile: false });
  try {
    check(await tab.waitFor("document.querySelector('[data-panel=\"insights\"]') && window.vaultGraph ? 1 : 0", 30000), "the insights must be there");
    await sleep(500);
    const rows = await tab.ev("(() => { const c = [...document.querySelectorAll('[data-panel=\"insights\"] *')].find(e => e.children.length === 0 && e.textContent.startsWith('Well linked, not mentioned')); if (!c) return null; let box = c; while (box && !box.querySelector('[data-id]')) box = box.parentElement; return [...box.querySelectorAll('[data-id]')].map(e => e.dataset.id); })()");
    check(rows && rows.length > 0, "the card must be there with notes in it: " + JSON.stringify(rows));
    // the card's own hint states the rule
    const said = /(\d+) or more notes link to them/.exec(await tab.ev("document.querySelector('[data-panel=\"insights\"]').textContent")), min = said && +said[1];
    check(min >= 3, "the rule says how many links make a note well linked");
    for (const id of rows || []) { const n = data.nodes.find(x => String(x.id) === String(id)); check(n && n.inlinks >= (min || 3), "listed with " + (n && n.inlinks) + " links in: " + id); }
  } catch (e) { fails.push(e.message); }
  await tab.close();
  finish(fails, "Only well linked notes are listed as well linked", "well linked");
})();
