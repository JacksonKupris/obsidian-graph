#!/usr/bin/env node
// Every stat card opens the detail behind its number (persona pass 2026-11-21: "36 unlinked notes" only faded the graph, no list).
const { sleep, checks, finish, openPage } = require("./kit"), env = require("./env");
const { fails, ok: check } = checks();
const D = "window.vaultGraph._debug";
(async () => {
  const tab = await openPage({ html: env.pageWith("", env.data()) });
  try {
    if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000)) throw new Error("the graph didn't mount");
    const cards = await tab.ev(`[...document.querySelectorAll("[data-stat]")].map(b => b.dataset.stat)`);
    check(cards.includes("unlinked") && cards.includes("gaps"), "the unlinked and gaps stat cards exist (the test can't fail without them), got " + cards);
    // what to mend leads: the first tile counts the notes with broken links and opens exactly those (persona pass R2)
    const holes = await tab.ev(`(() => { const g = document.querySelector("[data-stat]").closest(".ds-cards").getBoundingClientRect(), rows = {}; document.querySelectorAll("[data-stat]").forEach(b => { const r = b.getBoundingClientRect(); rows[Math.round(r.top)] = Math.max(rows[Math.round(r.top)] || 0, r.right); }); return Object.values(rows).filter(x => g.right - x > 4).length; })()`);
    check(holes === 0, "every row of tiles is full, whatever their number: " + holes + " with a hole");
    const want = await tab.ev(`${D}.nodes.filter(n => !n.ghost && n.broken > 0).length`);
    check(want > 0, "the sample vault has notes with broken links (the test can't fail without them)");
    const lead = await tab.ev(`(() => { const b = document.querySelector("[data-stat]"); const t = b.textContent; if (b.dataset.stat === "broken") b.click(); return [b.dataset.stat, parseInt(t.replace(/\\D/g, ""), 10), t]; })()`); await sleep(500);
    check(lead[0] === "broken" && lead[1] === want, `the first tile counts the ${want} notes with broken links: ${JSON.stringify(lead)}`);
    const got = await tab.ev(`(() => { const m = ${D}.st.multi; return m ? [m.size, [...m].every(id => ${D}.nodes.find(n => n.id === id).broken > 0), !document.querySelector(".vg-inspector").hidden] : null; })()`);
    check(got && got[0] === want && got[1] && got[2], "the tile opens the list of those notes: " + JSON.stringify(got));
    await tab.ev(`${D}.st.multi = null, ${D}.select(null), 1`); await sleep(200);
    await tab.ev(`document.querySelector('[data-stat="unlinked"]').click()`); await sleep(600);
    const open = await tab.ev(`({ lens: !document.querySelector(".vg-lens").hidden, rows: document.querySelectorAll(".vg-lens-body .vg-sugg").length, title: (document.querySelector(".vg-lens-title")||{}).textContent })`);
    check(open.lens && open.rows > 0, "the unlinked card should open a list of those notes: " + JSON.stringify(open));
    // the linked-notes card opens a list of notes, and a search with no match offers a next step (persona round 2)
    await tab.ev(`document.querySelector(".vg-lens-close").click()`); await sleep(200);
    check(await tab.ev(`!!document.querySelector('[data-stat="all"]')`), "the linked-notes card exists (the test can't fail without it)");
    await tab.ev(`document.querySelector('[data-stat="all"]').click()`); await sleep(500);
    check(await tab.ev(`!document.querySelector(".vg-palette").hidden && document.querySelectorAll(".vg-pitem").length > 3`), "the linked-notes card should open a list of notes");
    await tab.ev(`(() => { const i = document.querySelector(".vg-pq"); i.value = "zzqxnotanote"; i.dispatchEvent(new Event("input", { bubbles: true })); })()`); await sleep(400);
    const miss = await tab.ev(`(document.querySelector(".vg-palette-list .vg-empty") || {}).textContent || ""`);
    check(/No note or topic names match/.test(miss), "a miss says so (the test can't fail without it): " + miss);
    check(await tab.ev(`document.querySelectorAll(".vg-palette-list .vg-empty-next button").length > 0`), "a search miss should offer a next step");
    // "Cooling hubs" says what it measures (daily-note mentions), never "quiet", which reads as not edited (persona round 2)
    const cool = await tab.ev(`(() => { const c = [...document.querySelectorAll(".vg-card")].find(x => /Well linked, not mentioned lately/.test(x.textContent)); return c ? c.textContent : ""; })()`);
    check(!!cool, "the Well linked, not mentioned lately card exists on the sample vault (the check can't fail without it)");
    check(!/quiet/i.test(cool) && /daily note/.test(cool), "the card should say daily notes, not quiet: " + cool.slice(0, 160));
  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close(); finish(fails, "stat cards open their detail");
})();
