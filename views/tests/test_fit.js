// How a view is framed when its pane changes shape: a pane taller than it is wide looks further down on a ground layout,
// leaves a standing one alone, and never moves a view the person has turned. (Whether the model fills the room the
// controls leave is a pass rule: pass.js "room".)
//   node tests/test_fit.js
import { checks, openDev, skip } from "./kit.js";
import { PerspectiveCamera, Vector3 } from "three";
import { project } from "../src/pick.js";

const NAME = "fit", { ok, same, done } = checks(NAME);
const open = async mobile => {
  const page = await openDev({ mobile });
  if (!page) skip(NAME);
  return page;
};
// names, rings and presses are placed where the picture is drawn, also once it is re-centred in the room
const camera = new PerspectiveCamera(50, 800 / 600, 0.1, 400);
camera.position.set(0, 0, 30); camera.setViewOffset(800, 600, 40, -70, 800, 600); camera.updateMatrixWorld();
const at = project({ camera, canvas: { clientWidth: 800, clientHeight: 600 } }, [3, 2, 1]), drawnAt = new Vector3(3, 2, 1).project(camera);
same("a point is placed where the camera draws it", [Math.round(at.x), Math.round(at.y)], [Math.round((drawnAt.x + 1) * 400), Math.round((1 - drawnAt.y) * 300)]);
const wide = await open(false), tall = await open(true);
const pitch = async (page, view) => {
  const error = await page.mount(view);
  ok(!error, `${view} mounts (${error})`);
  return +(await page.ev("window.__views.turn().pitch")).toFixed(2);
};
try {
  const flatWide = await pitch(wide, "city"), flatTall = await pitch(tall, "city");
  ok(flatTall >= flatWide + 0.15, `a phone looks further down on the City (${flatWide} wide, ${flatTall} tall)`);
  same("a station, as tall as it is wide, keeps its angle", await pitch(tall, "station"), await pitch(wide, "station"));

  await pitch(tall, "city");
  await tall.ev("window.__views.tilt(false); window.__views.tilt(true)");
  await tall.drawn();
  same("going flat and back opens at the steeper angle again", +(await tall.ev("window.__views.turn().pitch")).toFixed(2), flatTall);

  await pitch(tall, "city");
  const from = await tall.ev("(() => { const r = document.querySelector('#host canvas').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.3 }; })()");
  await tall.drag(from, { x: from.x + 60, y: from.y - 40 });
  const turned = await tall.ev("window.__views.turn()");
  ok(Math.abs(turned.pitch - flatTall) > 0.05, `a drag turns it (${turned.pitch})`);
  await tall.ev("window.__views.resize()");
  await tall.drawn();
  same("a resize leaves a turned view where the person put it", await tall.ev("window.__views.turn()"), turned);
  // a name that comes up under the pointer, resting on a thing, must not take the press from it. Names are made big
  // here so that showing them is sure to cover dots, whatever font the computer has
  await wide.mount("cones");
  await wide.ev("window.__views.tilt(false); const c = document.createElement('style'); c.textContent = '.vgv-labels * { font-size: 34px !important }'; document.head.appendChild(c)");
  await new Promise(r => setTimeout(r, 1500));
  const points = (await wide.grid(6)).filter(p => p.key && p.key.kind === "note"), dots = [...new Map(points.map(p => [p.key.id, p])).values()].slice(0, 25);
  const stolen = [], onName = p => wide.ev(`(() => { const e = document.elementFromPoint(${p.x}, ${p.y}); return e.tagName === "CANVAS" ? null : e.textContent.slice(0, 40); })()`);
  let tried = 0;
  for (const p of dots) {
    await wide.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 5, y: 450 });
    await wide.drawn();
    if (await onName(p)) continue;   // a name already standing there is what a press is aimed at
    tried++;
    await wide.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: p.x, y: p.y });
    await wide.drawn();
    const on = await onName(p);
    if (on) stolen.push(on);
  }
  ok(tried > 5, `there are bare dots to point at (${tried})`);
  same("no name takes the press from the dot under the pointer", stolen, []);
  same("no errors in the pages", [...await wide.errors(), ...await tall.errors()], []);
} catch (e) {
  ok(false, "the test itself failed: " + e.message);
} finally {
  await wide.close();
  await tall.close();
}
done();
