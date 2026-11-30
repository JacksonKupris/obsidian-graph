#!/usr/bin/env node
// Cosmos in 3D is a real sky, not the flat picture leaning back: bodies and notes sit at different depths, a drag turns them,
// and clicking, placing and dragging a body land where the pointer is. 2D stays flat and is how it opens.
//   node tests/test_cosmos_3d.js [--vault <dir>] [--mobile] [--shots <dir>]        exit 0 = pass
const { openPage, checks, finish, tools, sleep } = require("./kit");
const env = require("./env");
const arg = name => { const i = process.argv.indexOf(name); return i < 0 ? null : process.argv[i + 1]; };
(async () => {
  const mobile = process.argv.includes("--mobile"), { fails, that } = checks();
  const check = (what, pass, detail) => { if (process.env.SHOW) console.log(what, pass, detail); that(what, pass, detail); };
  const tab = await openPage({ html: env.page(), mobile }), { shot } = tools(tab, { shots: arg("--shots") });
  if (!await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 60000)) { console.log("FAIL - cosmos 3d: the page did not mount"); process.exit(1); }
  const ev = async code => JSON.parse(await tab.ev(`(async () => { const D = window.vaultGraph._debug, S = D.saved, cv = document.querySelector(".vg-cv"), wait = ms => new Promise(r => setTimeout(r, ms));
    const spots = () => new Map([...D.P].map(([id, p]) => [id, [p.x, p.y, p.depth]]));
    ${code} })()`));
  // a real mouse, at canvas coordinates
  let origin = [0, 0];
  const mouse = async (type, x, y) => { await tab.send("Input.dispatchMouseEvent", { type, x: origin[0] + x, y: origin[1] + y, button: type === "mouseMoved" && !down ? "none" : "left", buttons: down ? 1 : 0, clickCount: 1 }); await sleep(25); };
  let down = false;
  const press_ = async (x, y) => { await mouse("mouseMoved", x, y); down = true; await mouse("mousePressed", x, y); };
  const move = (x, y) => mouse("mouseMoved", x, y);
  const release = async (x, y) => { down = false; await mouse("mouseReleased", x, y); await sleep(150); };
  const click = async (x, y) => { await press_(x, y); await release(x, y); };
  const readOrigin = async () => { origin = await ev(`const r = cv.getBoundingClientRect(); return JSON.stringify([r.left, r.top]);`); };
  const press = d => ev(`document.querySelector('.vg-dim [data-dim="${d}"], [data-dim="${d}"]').click(); await wait(2200); D.drawNow(); return "0";`);

  const flat = await ev(`D.setView("cosmos"); await wait(2600); D.drawNow(); return JSON.stringify({ three: D.st.three, depths: new Set([...D.P.values()].map(p => Math.round(p.depth))).size });`);
  check("it opens flat", !flat.three && flat.depths === 1, JSON.stringify(flat));
  await shot("cosmos-2d");

  await press("3d");
  await ev(`document.querySelector(".vg-pausebtn").click(); await wait(200); return "0";`);
  const deep = await ev(`D.drawNow(); const z = [...D.P.values()].map(p => p.depth), bz = S.screenBodies().map(b => b.depth);
    return JSON.stringify({ three: D.st.three, lean: cv.classList.contains("is-tilt3d"), spread: Math.max(...z) - Math.min(...z), bodies: bz.length ? Math.max(...bz) - Math.min(...bz) : 0 });`);
  check("3D is real depth, not a leaning page", deep.three && !deep.lean, JSON.stringify(deep));
  check("notes and bodies sit at different depths", deep.spread > 200 && deep.bodies > 100, JSON.stringify(deep));
  await shot("cosmos-3d");

  // a drag on empty sky turns it: points move by different amounts, which a slid or leaning picture cannot do
  await readOrigin();
  const sky = await ev(`D.drawNow(); const r = cv.getBoundingClientRect(); window.__before = spots(); window.__yaw = D.cam.yaw;
    const clear = (x, y) => document.elementFromPoint(r.left + x, r.top + y) === cv && !S.screenBodies().some(b => Math.hypot(b.x - x, b.y - y) < 80) && ![...D.P.values()].some(p => Math.hypot(p.x - x, p.y - y) < 30);
    for (let y = r.height * 0.3; y < r.height * 0.7; y += 17) for (let x = r.width * 0.15; x < r.width * 0.55; x += 17) if (clear(x, y)) return JSON.stringify([x, y]);
    return "null";`);
  check("there is empty sky to drag", !!sky, "");
  if (sky) { await press_(...sky); for (let i = 1; i <= 8; i++) await move(sky[0] + i * 20, sky[1]); await sleep(300); await release(sky[0] + 160, sky[1]); }
  const turned = await ev(`D.cam.spin = null; D.drawNow(); const moves = [...spots()].filter(([id]) => __before.has(id)).map(([id, p]) => p[0] - __before.get(id)[0]);
    return JSON.stringify({ yaw: D.cam.yaw - __yaw, spreadOfMoves: Math.max(...moves) - Math.min(...moves) });`);
  check("a drag turns the sky", Math.abs(turned.yaw) > 0.3 && turned.spreadOfMoves > 100, JSON.stringify(turned));
  await shot("cosmos-3d-turned");

  // the nearest body in clear view
  const target = () => ev(`D.drawNow(); const r = cv.getBoundingClientRect();
    const open = (x, y) => x > 20 && x < r.width - 20 && y > 20 && y < r.height - 20 && document.elementFromPoint(r.left + x, r.top + y) === cv;
    return JSON.stringify(S.screenBodies().filter(b => open(b.x, b.y)).sort((a, b) => a.depth - b.depth)[0] || null);`);
  const body = await target();
  if (body) await click(body.x, body.y);
  const picked = await ev(`return JSON.stringify(D.st.body || null);`);
  check("a click on a body picks it", !!body && picked === body.id, JSON.stringify({ want: body, got: picked }));

  await ev(`document.querySelector(".vg-inspector").hidden = true; await wait(600); return "0";`);
  await readOrigin();
  const from = await target(); let off = null;
  if (from) { const end = [from.x - 60, from.y + 30]; await press_(from.x, from.y); for (let i = 1; i <= 6; i++) await move(from.x - i * 10, from.y + i * 5);
    off = await ev(`D.drawNow(); const to = S.screenBodies().find(x => x.id === ${JSON.stringify(from.id)}); return JSON.stringify(Math.hypot(to.x - ${end[0]}, to.y - ${end[1]}));`);
    await release(...end); }
  check("a dragged body stays under the pointer", off != null && off < 4, JSON.stringify({ from, off }));

  await ev(`document.querySelector(".vg-inspector").hidden = true; await wait(600); return "0";`);
  await readOrigin();
  const spot = await ev(`D.drawNow(); const r = cv.getBoundingClientRect(); window.__n = S.bodies().length;
    document.querySelector('.vg-dockbtn[data-body="repulsor"]').click(); await wait(100);
    for (let y = r.height * 0.55; y > r.height * 0.25; y -= 19) for (let x = r.width * 0.25; x < r.width * 0.7; x += 23) if (document.elementFromPoint(r.left + x, r.top + y) === cv) return JSON.stringify([x, y]);
    return "null";`);
  if (spot) await click(...spot);
  const placed = await ev(`document.querySelector(".vg-inspector").hidden = true; await wait(600); D.drawNow();   // the panel it opens narrows the picture: measure with it closed
     const all = S.screenBodies(), b = all[all.length - 1]; const got = { added: S.bodies().length - __n, off: ${spot ? `Math.hypot(b.x - ${spot[0]}, b.y - ${spot[1]})` : null} }; if (got.added === 1) S.bodies().pop(); return JSON.stringify(got);`);
  check("a body placed in 3D appears where it was clicked", placed.added === 1 && placed.off < 4, JSON.stringify(placed));

  await press("2d");
  const back = await ev(`D.drawNow(); return JSON.stringify({ three: D.st.three, depths: new Set([...D.P.values()].map(p => Math.round(p.depth))).size });`);
  check("2D is flat again", !back.three && back.depths === 1, JSON.stringify(back));
  await press("3d"); await ev(`D.setView("2d"); await wait(1800); D.setView("cosmos"); await wait(2400); return "0";`);
  const kept = await ev(`D.drawNow(); return JSON.stringify({ three: D.st.three, yaw: D.cam.yaw });`);
  check("the 3D choice is kept", kept.three && Math.abs(kept.yaw) > 0.2, JSON.stringify(kept));
  // after a restart it opens in 3D
  await sleep(1200); await tab.send("Page.reload"); await sleep(1500);
  const up = await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 60000);
  const again = up ? await ev(`await wait(2500); D.drawNow(); const z = [...D.P.values()].map(p => p.depth);
    return JSON.stringify({ view: D.st.view, three: D.st.three, spread: Math.max(...z) - Math.min(...z), lean: cv.classList.contains("is-tilt3d") });`) : {};
  check("after a restart it is still real 3D", again.view === "cosmos" && again.three && again.spread > 200 && !again.lean, JSON.stringify(again));
  await tab.close(); finish(fails, "cosmos 3d: real depth, a drag turns it, and clicks, drags and placing land under the pointer", "cosmos 3d");
})().catch(e => { console.log("FAIL - cosmos 3d: " + e.message); process.exit(1); });
