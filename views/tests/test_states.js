// States every view shares: no 3D graphics, nothing to draw, a tooltip after a press; and what must stay visible in the Slime mould.
import { checks, openDev, skip } from "./kit.js";
import { theme } from "../src/contract.js";

const NAME = "states", { ok, same, done } = checks(NAME);
const page = await openDev();
if (!page) { done(); skip(NAME); }
const { ev } = page, V = "window.__views", A = `${V}.api`;
const text = sel => ev(`(document.querySelector(${JSON.stringify(sel)}) || {}).innerText || ""`);
// the share of the picture that is pure white, in percent, and the colour in its corner
const picture = () => ev(`(async () => { const img = new Image(); img.src = window.__views.snapshot(); await img.decode(); const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d"); x.drawImage(img, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let w = 0; for (let i = 0; i < d.length; i += 4) if (d[i] >= 250 && d[i + 1] >= 250 && d[i + 2] >= 250) w++; return { white: (100 * w) / (d.length / 4), corner: [d[0], d[1], d[2]] }; })()`);
try {
  const d = await ev("window.__DATA");
  // nothing to draw: the theme's own background, in a view that glows as well as in a plain one
  for (const [view, none] of [["reactor", { ...d, nodes: d.nodes.map(n => ({ ...n, age: 90, inlinks: 0 })) }], ["atom", { ...d, links: [] }]]) {
    same(`${view} with nothing to show mounts`, await page.mount(view, undefined, none), null);
    await page.drawn();
    same(`${view}: it is the empty screen`, await ev(`${A}.empty`), true);
    const want = [0, 2, 4].map(k => parseInt(theme().bg.slice(1 + k, 3 + k), 16));
    const got = (await picture()).corner;
    ok(got.every((v, i) => Math.abs(v - want[i]) <= 2), `${view}: its background is the theme's (${got} against ${want})`);
  }
  // a press that redraws the view takes the old tooltip with it
  same("the Atom mounts", await page.mount("atom"), null);
  await page.drawn();
  const electron = (await ev(`${A}.layout().electrons.map(e => e.id)`));
  let at = null;
  for (const id of electron) { at = await page.find("note", id); if (at) break; }
  ok(!!at, "an electron is on screen to press");
  const tip = () => ev(`[...document.querySelectorAll(".vgv-tip")].filter(n => n.offsetParent && n.style.display !== "none").map(n => n.textContent).join()`);
  await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: at.x, y: at.y });
  ok((await tip()).length > 0, "resting on it shows a tooltip");
  await page.click(at);
  await page.drawn();
  same("the view recentred on it", await ev(`${A}.centre()`), at.id);
  same("and the old tooltip is gone", await tip(), "");
  // the same from the shared frame: the Atom clears its own tooltip, Load paths leaves that to the frame
  same("Load paths mounts", await page.mount("loadpaths"), null);
  await page.drawn();
  let joint = null;
  for (const id of await ev(`${A}.truss().ids`)) { joint = await page.find("note", id); if (joint) break; }
  ok(!!joint, "a note is on screen to press");
  await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: joint.x, y: joint.y });
  ok((await tip()).length > 0, "resting on it shows a tooltip");
  await page.click(joint);
  same("and pressing it takes the tooltip away", await tip(), "");
  // the Slime mould: never washed out, and every hub on screen on any shape of pane
  same("the Slime mould mounts", await page.mount("slime"), null);
  let most = 0;
  for (const s of [0, 3, 10, 1000]) { await ev(`${A}.setStep(${s})`); await page.drawn(); most = Math.max(most, (await picture()).white); }
  ok(most < 0.3, `under 0.3% of it is pure white at any step (${most.toFixed(3)}%)`);
  const hidden = `(() => { const c = document.querySelector("canvas"), b = c.getBoundingClientRect(); return ${A}.hubAt().map(p => ${V}.pageAt(p)).filter(p => !p || p.x < b.left || p.x > b.right || p.y < b.top || p.y > b.bottom).length; })()`;
  same("every hub is on screen", await ev(hidden), 0);
  // a phone, and a graph with a few far-off hubs: the strays that framing may leave out are never hubs
  const phone = await openDev({ mobile: true });
  try {
    same("the Slime mould mounts on a phone", await phone.mount("slime"), null);
    await phone.drawn();
    same("every hub is on a phone's screen", await phone.ev(hidden), 0);
  } finally { await phone.close(); }
  // one hub at the end of a long trail from a tight crowd: the strays that framing may leave out are never hubs
  const note = (i, moc) => ({ ...d.nodes[0], id: `t/${i}.md`, name: `Note ${i}`, moc }), crowd = 60, trail = 14;
  const nodes = Array.from({ length: crowd + trail }, (_, i) => note(i, i === 0 || i === 1 || i === crowd + trail - 1)), links = [];
  for (let i = 2; i < crowd; i++) for (const j of [0, 1, 2 + ((i * 7) % (crowd - 2))]) if (i !== j) links.push([i, j]);
  for (let i = crowd; i < crowd + trail; i++) links.push([i === crowd ? 0 : i - 1, i]);
  const far = { ...d, nodes, links: links.map(([a, b]) => ({ ...d.links[0], source: nodes[a].id, target: nodes[b].id, kind: "link" })) };
  same("the Slime mould mounts with a hub far off", await page.mount("slime", undefined, far), null);
  await page.drawn();
  same("the far hub is on screen too", [(await ev(`${A}.hubs()`)).length, await ev(hidden)], [3, 0]);
  // no 3D graphics at all: it says so and offers the graph
  await ev(`(() => { window.__gc = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...a) { return /webgl/.test(kind) ? null : window.__gc.call(this, kind, ...a); }; window.__actions = []; })()`);
  same("a view still mounts without 3D graphics", await page.mount("city"), null);
  ok((await text(".vgv-controls")).includes("This view needs 3D graphics"), `it says what is missing: ${await text(".vgv-controls")}`);
  same("and nothing it is asked throws", await ev(`(() => { const v = window.__views; v.resize(); v.update({}); v.mark(null); return [v.fits(), v.stat(), v.today(), v.noteAt(1, 1), v.tilt(), v.focus("a"), v.back(), v.home(), v.zoom(2), v.nudge(1, 0), v.where("a")].map(x => x === undefined ? "-" : x); })()`), [true, "No 3D graphics", null, null, false, false, false, "-", "-", "-", null]);
  ok(await page.press("Open the graph"), "and it offers the graph");
  same("which asks the host", await ev("window.__actions"), ["graph"]);
  await ev(`HTMLCanvasElement.prototype.getContext = window.__gc`);
  same("with graphics back, the next view draws", await page.mount("city"), null);
  same("no errors in the page", await page.errors(), []);
} catch (e) { ok(false, `the test itself failed: ${e.message}`); }
finally { await page.close(); }
done();
