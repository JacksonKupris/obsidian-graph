#!/usr/bin/env node
// Cosmos and Cosmos 3D side by side: both are in the menu, they show one sky, and what is moved, removed or added in
// Cosmos 3D is kept in that sky without losing anything the old view saved. Real clicks and drags in headless Chrome.
//   node tests/test_cosmos_two_views.js        exit 0 = pass
const { sleep, checks, finish, openPage } = require("./kit");
const env = require("./env");
(async () => {
  const { fails, ok } = checks();
  const D = "window.vaultGraph._debug", A = `${D}.scenes().cosmos3d.api`;
  let tab = null;
  try {
    tab = await openPage({ html: env.pageWith("addToMap: async (m, ids) => { window.__added = [m, ids]; },") });
    if (!await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000)) throw new Error("the graph didn't mount");
    await tab.ev(`window.__errs = []; addEventListener("error", e => __errs.push(String(e.message)))`);
    const calm = async () => { await tab.ev(`document.querySelectorAll('.vg-tour, .vg-tour-card').forEach(x => x.remove()); ${D}.drawNow()`); await sleep(120); };
    const mouse = async (type, x, y, button = "left") => { await tab.send("Input.dispatchMouseEvent", { type, x, y, button, clickCount: 1 }); await sleep(40); };
    const press = async (x, y) => { await mouse("mouseMoved", x, y, "none"); await mouse("mousePressed", x, y); await mouse("mouseReleased", x, y); await sleep(250); await calm(); };
    const button = async label => {
      const at = await tab.ev(`(() => { const b = [...document.querySelectorAll(".vg-lib button")].find(b => b.offsetParent && b.textContent.trim().startsWith(${JSON.stringify(label)})); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
      if (at) ok(await tab.ev(`!!document.elementFromPoint(${at.x}, ${at.y})?.closest(".vg-lib button")`), `nothing covers the ${label} button`);
      if (at) await press(at.x, at.y);
      return !!at;
    };
    ok(await tab.ev(`!!${D}.scenes().cosmos3d`), "Cosmos 3D is a view");
    const names = await tab.ev(`(() => { ${D}.setView("cosmos"); return 1; })()`);
    await sleep(900); await calm();
    // a sky with a black hole that filters on open tasks, the way a person's own sky can
    await tab.ev(`(() => { const bodies = ${D}.saved.bodies(); const h = bodies.find(b => b.type === "blackhole"); h.target = "tasks"; })()`);
    const before = await tab.ev(`structuredClone(${D}.saved.bodies())`);
    ok(names === 1 && before.length > 2, `Cosmos has a sky to share (${before.length} bodies)`);

    await tab.ev(`${D}.setView("cosmos3d")`); await sleep(1900); await calm();
    const seen = await tab.ev(`(() => { const L = ${A}.handle().api.layout(), hole = L.bodies.find(b => b.type === "blackhole"); return { ids: L.bodies.map(b => b.id).sort(), held: L.notes.filter(n => n.body === (hole || {}).id).map(n => n.id) }; })()`);
    ok(JSON.stringify(seen.ids) === JSON.stringify(before.map(b => b.id).sort()), `Cosmos 3D shows the same bodies (${seen.ids.length} of ${before.length})`);
    const open = new Set(env.data().nodes.filter(n => n.tasks > 0).map(n => n.id));
    ok(seen.held.length > 0 && seen.held.every(id => open.has(id)), `its black hole takes what the plugin's filter finds (${seen.held.length} notes with open tasks)`);
    ok((await tab.ev(`${D}.saved.bodies().length`)) === before.length && JSON.stringify(await tab.ev(`${D}.saved.bodies()`)).indexOf('"matches"') < 0, "opening it writes nothing into the sky");

    ok((await tab.ev(`[...document.querySelectorAll(".vg-legend, .vg-legend-key")].filter(e => e.offsetParent).length`)) === 0, "one colour key: the view's own, not a second one over its buttons");

    // remove, then Undo
    const star = before.find(b => b.type === "star").id;
    await tab.ev(`${A}.handle().api.pick(${JSON.stringify(star)})`); await sleep(300); await calm();
    ok(await button("Remove"), "a picked body offers Remove");
    ok(!(await tab.ev(`${D}.saved.bodies().some(b => b.id === ${JSON.stringify(star)})`)), "removing it takes it out of the shared sky");
    ok(await button("Undo"), "and offers Undo");
    const back = await tab.ev(`${D}.saved.bodies().find(b => b.id === ${JSON.stringify(star)})`), was = before.find(b => b.id === star);
    ok(!!back && ["type", "target", "rx", "ry", "vx", "vy"].every(k => back[k] !== undefined && typeof back[k] === typeof was[k]), `Undo puts the whole body back, the old view's orbit with it: ${JSON.stringify(back)}`);

    // drag a body: the new orbit is kept beside the old view's fields
    await calm();
    const spot = await tab.ev(`(() => { const h = ${A}.handle(), c = document.querySelector(".vg-lib canvas").getBoundingClientRect(), s = h.api.spots(); const p = s.spots.find(p => p.id !== "cloud" && h.keyAt(c.left + p.x, c.top + p.y)?.id === p.id); return p && { id: p.id, x: c.left + p.x, y: c.top + p.y }; })()`);
    ok(!!spot, "a body is on screen to drag");
    if (spot) {
      await mouse("mouseMoved", spot.x, spot.y, "none"); await mouse("mousePressed", spot.x, spot.y);
      for (let i = 1; i <= 8; i++) await mouse("mouseMoved", spot.x + i * 12, spot.y + i * 6);
      await mouse("mouseReleased", spot.x + 96, spot.y + 48); await sleep(400); await calm();
      const moved = await tab.ev(`${D}.saved.bodies().find(b => b.id === ${JSON.stringify(spot.id)})`), old = before.find(b => b.id === spot.id);
      ok(!!(moved && moved.orbit && moved.orbit.p.length === 3), `a drag saves the body's new orbit: ${JSON.stringify(moved && moved.orbit)}`);
      ok(moved && moved.target !== undefined && moved.rx !== undefined && moved.name === old.name, "and keeps what the old view saved");
    }

    // add a body
    await tab.ev(`(() => { const f = ${A}.handle().api.focus(); if (f) ${A}.handle().api.pick(f); })()`); await sleep(300); await calm();
    const had = await tab.ev(`${D}.saved.bodies().map(b => b.id)`);
    ok(await button("Add body"), "the sky offers to add a body");
    const kind = await tab.ev(`(() => { const b = [...document.querySelectorAll(".vg-lib button")].find(b => b.offsetParent && /^(Star|Planet|Binary|Black hole):/.test(b.textContent.trim())); return b && b.textContent.trim().split(":")[0]; })()`);
    ok(!!kind && await button(kind + ":"), `and the kinds it could add (${kind})`);
    const c = await tab.ev(`(() => { const r = document.querySelector(".vg-lib canvas").getBoundingClientRect(); return { x: r.left + r.width * 0.55, y: r.top + r.height * 0.55 }; })()`);
    await press(c.x, c.y);
    const added = await tab.ev(`${D}.saved.bodies().filter(b => !${JSON.stringify(had)}.includes(b.id))`);
    ok(added.length === 1 && [added[0].x, added[0].y, added[0].rx, added[0].vx].every(Number.isFinite) && !("matches" in added[0]), `the new body is in the shared sky with a place in the old view too: ${JSON.stringify(added)}`);

    ok(await tab.ev(`![...document.querySelectorAll(".vg-root button")].some(b => /^Speed|^[0-9.]+×/.test(b.textContent.trim())) && !document.querySelector(".vg-warpbtn")`), "neither sky offers a speed button");
    // populate: what the old view's Populate proposes is offered here, added together, and one Undo takes it back
    const mapStar = (await tab.ev(`${D}.saved.bodies()`)).filter(b => b.type === "star" && env.data().nodes.some(n => n.id === b.target && n.moc)).map(b => b.id);
    ok(mapStar.length > 0, "a star sits on a map note to remove");
    const known = await tab.ev(`${D}.saved.bodies().length`);
    await tab.ev(`${A}.handle().api.pick(${JSON.stringify(mapStar[0])})`); await sleep(300); await calm();
    ok(await button("Remove"), "a map's star is removed");
    ok(await button("Populate"), "Populate is offered, the map having no body now");
    const list = await tab.ev(`document.querySelector(".vg-lib .vgv-controls").innerText`);
    ok(/bod(y|ies) proposed/.test(list), "it lists what it would add: " + list.split("\n").join(" | "));
    ok((await tab.ev(`${D}.saved.bodies().length`)) === known - 1, "and adds nothing until asked");
    ok(await button("Add all"), "Add all");
    const grown = await tab.ev(`${D}.saved.bodies().length`);
    ok(grown > known - 1, `the proposed bodies are in the shared sky (${known - 1} then ${grown})`);
    ok(await button("Undo") && (await tab.ev(`${D}.saved.bodies().length`)) === known - 1, "one Undo takes them all out");
    ok(await button("Populate") && await button("Add all"), "and they can be added again");

    // back in the old view: every body has a real position
    const total = await tab.ev(`${D}.saved.bodies().length`);
    await tab.ev(`${D}.setView("cosmos")`); await sleep(1200); await calm();
    const shown = await tab.ev(`${D}.saved.screenBodies()`);
    ok(shown.length === total && shown.every(b => Number.isFinite(b.x) && Number.isFinite(b.y)), `Cosmos draws all ${total} bodies afterwards`);
    // and a change made to the sky elsewhere reaches Cosmos 3D
    await tab.ev(`(() => { const bodies = ${D}.saved.bodies(); bodies.splice(bodies.findIndex(b => b.type === "star"), 1); })()`);
    await tab.ev(`${D}.setView("cosmos3d")`); await sleep(1500); await calm();
    ok((await tab.ev(`${A}.handle().api.layout().bodies.length`)) === total - 1, "a sky changed elsewhere is what Cosmos 3D shows");
    // the first job and what changed since the last visit: the side panel's own, said in the sky
    const inputs = () => tab.ev(`${A}.inputs()`);
    const job = (await inputs()).first;
    ok(!!(job && job.title), "the sample vault has a first job for the sky");
    ok(await button("What is this?"), "the sky has its card");
    const card = await tab.ev(`document.querySelector(".vg-lib .vgv-insights").innerText`);
    ok(card.includes("First job: " + job.title), `the card leads with the side panel's first job (${card.slice(0, 160)})`);
    const shownAt = () => tab.ev(`[...document.querySelectorAll(".vg-modal, .modal, .vg-toast")].filter(x => x.offsetParent || x.getClientRects().length).map(x => x.className + ": " + x.innerText.slice(0, 80)).join(" | ")`);
    await tab.ev(`[...document.querySelectorAll(".vg-lib .vgv-insights button")].find(b => b.textContent === ${JSON.stringify(job.label)}).click()`); await sleep(700); await calm();
    ok(!!(await tab.ev(`window.__added || null`)), "pressing it runs the job: " + await tab.ev(`JSON.stringify(window.__added || null)`));
    await tab.ev(`(() => { const k = Object.keys(localStorage).find(k => k.startsWith("vault-graph-visit:")); localStorage.setItem(k, JSON.stringify({ day: "2000-01-01", before: null })); location.reload(); })()`);
    await sleep(1500);
    await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000);
    await tab.ev(`window.__errs = []; addEventListener("error", e => __errs.push(String(e.message))); ${D}.setView("cosmos3d")`); await sleep(1900); await calm();
    const since = (await inputs()).since;
    ok(!!since && since.day === "2000-01-01" && since.ids.length > 0, `what changed since the last visit reaches the sky (${since && since.ids.length})`);
    ok((await tab.ev(`__errs.join("; ")`)) === "", "no errors in the page: " + await tab.ev(`__errs.join("; ")`));
  } catch (e) { fails.push(e.stack || String(e)); }
  finally { if (tab) await tab.close(); }
  finish(fails, "Cosmos and Cosmos 3D show and change one sky", "Cosmos 3D beside Cosmos fails");
})();
