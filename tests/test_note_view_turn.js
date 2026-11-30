#!/usr/bin/env node
// A view written in a note is a floor with things standing on it. In 3D a drag turns and tilts that floor (a shift drag still
// slides it), clicks still land on what's drawn, and 2D stays the flat plan.
//   node tests/test_note_view_turn.js [--vault <dir>] [--mobile] [--shots <dir>]        exit 0 = pass
const { openPage, sleep, checks, finish, tools } = require("./kit"), env = require("./env");
const arg = name => { const i = process.argv.indexOf(name); return i < 0 ? null : process.argv[i + 1]; };
const { fails, that } = checks();
const check = (what, pass, detail) => { if (process.env.SHOW) console.log(what, pass, detail); that(what, pass, detail); };
const scene = { path: "Views/Yard.md", i: 0, raw: { name: "Yard", angle: "iso", wall: "size", entity: [{ when: "tasks", as: "block" }, { else: "gem" }] } };
(async () => {
  const tab = await openPage({ html: env.pageWith("", { ...env.data(), scenes: [scene] }), mobile: process.argv.includes("--mobile") }), { shot } = tools(tab, { shots: arg("--shots") });
  try {
    if (!await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 60000)) throw new Error("the page did not mount");
    const ev = async code => JSON.parse(await tab.ev(`(async () => { const D = window.vaultGraph._debug, cv = document.querySelector(".vg-cv"), wait = ms => new Promise(r => setTimeout(r, ms));
      const spots = () => { D.drawNow(); return new Map([...D.P].map(([id, p]) => [id, [p.x, p.y]])); };
      // how far each note moved since __was: sideways spread, and how tall the picture is
      const since = () => { const now = spots(), dx = [...now].filter(([id]) => __was.has(id)).map(([id, p]) => p[0] - __was.get(id)[0]); const dy = [...now].filter(([id]) => __was.has(id)).map(([id, p]) => p[1] - __was.get(id)[1]), mean = v => v.reduce((a, b) => a + b, 0) / v.length;
        return { moved: Math.max(...dx) - Math.min(...dx), slid: mean(dx), dropped: mean(dy), n: dx.length }; };
      const tall = () => { const y = [...spots().values()].map(p => p[1]), x = [...spots().values()].map(p => p[0]); return (Math.max(...y) - Math.min(...y)) / (Math.max(...x) - Math.min(...x)); };
      ${code} })()`));
    let origin = [0, 0], down = false;
    const mouse = async (type, x, y, modifiers = 0) => { await tab.send("Input.dispatchMouseEvent", { type, x: origin[0] + x, y: origin[1] + y, modifiers, button: type === "mouseMoved" && !down ? "none" : "left", buttons: down ? 1 : 0, clickCount: 1 }); await sleep(25); };
    const drag = async ([x, y], dx, dy, modifiers) => { await mouse("mouseMoved", x, y); down = true; await mouse("mousePressed", x, y, modifiers);
      for (let i = 1; i <= 8; i++) await mouse("mouseMoved", x + dx * i / 8, y + dy * i / 8, modifiers); await sleep(300); down = false; await mouse("mouseReleased", x + dx, y + dy, modifiers); await sleep(150);
      await ev(`D.cam.spin = null; return "0";`); };
    // a spot on the canvas with nothing on it, read just before a drag
    const empty = () => ev(`spots(); window.__was = spots(); const r = cv.getBoundingClientRect();
      for (let y = r.height * 0.35; y < r.height * 0.7; y += 13) for (let x = r.width * 0.2; x < r.width * 0.6; x += 13)
        if (document.elementFromPoint(r.left + x, r.top + y) === cv && ![...D.P.values()].some(p => Math.hypot(p.x - x, p.y - y) < p.r + 24)) return JSON.stringify([x, y]);
      return "null";`);

    const start = await ev(`document.querySelectorAll(".vg-tour").forEach(x => x.remove()); D.setView(VGRules.sceneKey("Views/Yard.md", 0)); await wait(3200); D.drawNow();
      return JSON.stringify({ notes: D.P.size, pressed: document.querySelector("[data-dim='3d']").getAttribute("aria-pressed"), lean: cv.classList.contains("is-tilt3d") });`);
    check("the view from a note opens in 3D", start.notes > 5 && start.pressed === "true" && !start.lean, JSON.stringify(start));
    origin = await ev(`const r = cv.getBoundingClientRect(); return JSON.stringify([r.left, r.top]);`);
    await shot("note-view-3d");

    let from = await empty(); check("there is empty floor to drag", !!from, "");
    if (!from) throw new Error("nowhere to drag");
    await drag(from, 180, 0);
    const turned = await ev(`return JSON.stringify(since());`);
    check("a drag turns the floor where it stands", turned.n > 5 && turned.moved > 60 && Math.hypot(turned.slid, turned.dropped) < 70, JSON.stringify(turned));
    await shot("note-view-3d-turned");

    from = await empty(); const flatter = await ev(`return JSON.stringify(tall());`);
    await drag(from, 0, 140);
    const higher = await ev(`return JSON.stringify(tall());`);
    check("a drag up or down tilts it", higher > flatter * 1.15, JSON.stringify({ before: flatter, after: higher }));
    await drag(await empty(), 0, 2000); const top = await ev(`return JSON.stringify(tall());`);
    await drag(await empty(), 0, -2000); const low = await ev(`return JSON.stringify(tall());`);
    check("the tilt stops between nearly flat and nearly top-down", low > 0.05 && top < 3 && top > low * 1.5, JSON.stringify({ low, top }));
    await drag(await empty(), 0, 90);

    await drag(await empty(), 120, 0, 8);
    const slid = await ev(`return JSON.stringify(since());`);
    check("a shift drag slides it with the pointer, without turning", slid.n > 3 && slid.moved < 2 && Math.abs(slid.slid - 120) < 15 && Math.abs(slid.dropped) < 15, JSON.stringify(slid));

    const target = await ev(`spots(); const r = cv.getBoundingClientRect(); const open = [...D.P].filter(([, p]) => p.x > 30 && p.x < r.width - 30 && p.y > 90 && p.y < r.height - 120 && document.elementFromPoint(r.left + p.x, r.top + p.y) === cv);
      const alone = open.find(([id, p]) => ![...D.P].some(([o, q]) => o !== id && Math.hypot(p.x - q.x, p.y - q.y) < p.r + q.r + 6)) || open[0]; return JSON.stringify(alone ? { id: alone[0], x: alone[1].x, y: alone[1].y } : null);`);
    if (target) { down = true; await mouse("mousePressed", target.x, target.y); down = false; await mouse("mouseReleased", target.x, target.y); await sleep(300); }
    const picked = await ev(`return JSON.stringify(D.st.selected || null);`);
    check("a click on a turned floor picks what's under it", !!target && picked === target.id, JSON.stringify({ want: target, got: picked }));

    const under = await ev(`document.querySelector(".vg-inspector").hidden = true; await wait(1500); spots(); const r = cv.getBoundingClientRect();
      const [id, p] = [...D.P].filter(([, p]) => p.x > r.width * 0.15 && p.x < r.width * 0.85 && p.y > r.height * 0.2 && p.y < r.height * 0.8 && document.elementFromPoint(r.left + p.x, r.top + p.y) === cv)[0] || [];
      return JSON.stringify(id ? { id, x: p.x, y: p.y, k: D.cam.k, tx: D.cam.tx, ty: D.cam.ty, w: cv.clientWidth } : null);`);
    if (under) await tab.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: origin[0] + under.x, y: origin[1] + under.y, deltaX: 0, deltaY: -300 });
    await sleep(400);
    const zoomed = await ev(`const s = spots().get(${JSON.stringify(under && under.id)}); return JSON.stringify(s ? { x: s[0], y: s[1], k: D.cam.k, tx: D.cam.tx, ty: D.cam.ty, w: cv.clientWidth } : null);`);
    check("zooming keeps what's under the pointer there", !!under && !!zoomed && zoomed.k > under.k * 1.15 && Math.hypot(zoomed.x - under.x, zoomed.y - under.y) < 30, JSON.stringify({ under, zoomed }));

    // 2D is the same plan however it was turned; 3D comes back turned the same way
    const dims = await ev(`document.querySelector(".vg-inspector").hidden = true; const press = async d => { document.querySelector("[data-dim='" + d + "']").click(); await wait(1800); };
      const shape = () => { const s = spots(), ids = [...s.keys()].sort().slice(0, 12), a = s.get(ids[0]); return ids.slice(1).map(id => Math.atan2(s.get(id)[1] - a[1], s.get(id)[0] - a[0])); };
      const gap = (a, b) => Math.max(...a.map((v, i) => Math.abs(Math.atan2(Math.sin(v - b[i]), Math.cos(v - b[i])))));
      const mine = shape(); await press("2d"); const plan = shape(); D.cam.yaw += 1; const again = shape(); D.cam.yaw -= 1; await press("3d");
      return JSON.stringify({ flatIgnoresTurn: gap(plan, again), kept: gap(mine, shape()), differs: gap(mine, plan) });`);
    check("2D ignores the turn", dims.flatIgnoresTurn < 0.01 && dims.differs > 0.2, JSON.stringify(dims));
    check("3D keeps the angle chosen", dims.kept < 0.05, JSON.stringify(dims));
    const left = await ev(`D.setView("2d"); await wait(1500); D.drawNow(); return JSON.stringify({ yaw: D.cam.yaw, pitch: D.cam.pitch });`);
    check("the turn doesn't follow into the graph", Math.abs(left.yaw) < 0.01 && Math.abs(left.pitch) < 0.01, JSON.stringify(left));

    // opened again from the saved layout, it starts at its own angle and can be dragged
    await tab.ev(`(() => { window.vaultGraph._debug.setView(VGRules.sceneKey("Views/Yard.md", 0)); return 1; })()`); await sleep(3500);
    await tab.send("Page.reload"); await sleep(1500);
    check("the page opens again", await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 60000), "");
    await sleep(2500);
    const again = await ev(`return JSON.stringify({ view: D.st.view, yaw: D.cam.yaw, pitch: D.cam.pitch, cursor: cv.style.cursor });`);
    check("a reopened note view starts unturned and says it can be dragged", /yard/i.test(again.view) && again.yaw === 0 && again.pitch === 0 && again.cursor === "grab", JSON.stringify(again));
  } finally { await tab.close(); }
  finish(fails, "note view in 3D: a drag turns and tilts the floor, shift slides it, clicks land, 2D stays flat", "note view turn");
})().catch(e => { console.log("FAIL - note view turn: " + e.message); process.exit(1); });
