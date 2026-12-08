// The shared camera control on a stand-in canvas: what the wheel and a trackpad do to the distance and to the point
// looked at. (The same control in a real page is driven by the view tests.)
//   node tests/test_orbit.js
import { checks } from "./kit.js";
import { makeOrbit } from "../src/orbit.js";

const { ok, same, done } = checks("orbit");

const HEIGHT = 600, AIM = { x: 400, y: 300 };   // the canvas starts at the page's corner
function rig(home = {}) {
  const heard = {};
  const canvas = { style: {}, clientHeight: HEIGHT, addEventListener: (name, fn) => { heard[name] = fn; }, removeEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0 }) };
  const orbit = makeOrbit({ canvas, aim: () => AIM }, { dist: 40, min: 5, max: 200, onChange() {}, ...home });
  const wheel = (deltaY, e = {}) => heard.wheel({ preventDefault() {}, deltaY, deltaMode: 0, clientX: AIM.x, clientY: AIM.y, ...e });
  return { orbit, wheel, heard };
}
const after = (events, home) => { const r = rig(home); for (const [d, e] of events) r.wheel(d, e); return r.orbit; };
const near = (a, b, slack) => Math.abs(a - b) <= slack;

// one notch of a mouse wheel moves as far as it did: 8%
ok(near(after([[100]]).dist, 43.2, 0.1), `a notch away is about 8% further (${after([[100]]).dist})`);
ok(near(after([[-100]]).dist, 40 / 1.08, 0.1), "a notch towards is about 8% closer");
// a trackpad sends many small steps: together they go as far as their size, not one notch each
const swipe = after(Array.from({ length: 25 }, () => [4])).dist;
ok(near(swipe, after([[100]]).dist, 0.01), `25 small steps of 4 go as far as one of 100 (${swipe})`);
ok(near(after([[3, { deltaMode: 1 }]]).dist, after([[48]]).dist, 0.01), "a wheel that counts in lines goes 16 pixels a line");
ok(after([[3000]]).dist <= 40 * 1.09, "one huge step is held to a notch");
// a pinch on a trackpad arrives as a wheel with Control held, in much smaller numbers
ok(after([[10, { ctrlKey: true }]]).dist > after([[10]]).dist * 1.05, "a trackpad pinch zooms as fast as the fingers say");
same("zooming stops at the limit", after(Array.from({ length: 80 }, () => [100])).dist, 200);

// on a flat picture the place under the pointer stays under it
const k = (2 * Math.tan((25 * Math.PI) / 180)) / HEIGHT, flat = { pan: true, pitch: 1.5, yaw: 0.5 };
// the ground point under a pointer (dx, dy) from the aim, in the same units the camera is placed in
const under = (o, dx, dy) => [(o.x + (Math.cos(o.yaw) * dx + Math.sin(o.yaw) * dy) * k) * o.dist, (o.z + (-Math.sin(o.yaw) * dx + Math.cos(o.yaw) * dy) * k) * o.dist];
const start = rig(flat).orbit, held = under(start, 120, -80);
const zoomed = after(Array.from({ length: 4 }, () => [-100, { clientX: AIM.x + 120, clientY: AIM.y - 80 }]), flat);
ok(zoomed.dist < start.dist - 5, "it zoomed in");
ok(under(zoomed, 120, -80).every((v, i) => near(v, held[i], 1e-6)), `the place under the pointer stays there (${under(zoomed, 120, -80)} was ${held})`);
const middle = after([[-100]], flat);
same("zooming at the aim slides nothing", [middle.x, middle.z], [0, 0]);
const stopped = after(Array.from({ length: 60 }, () => [-100, { clientX: AIM.x + 120, clientY: AIM.y }]), { ...flat, dist: 5 });
same("at the limit the picture doesn't creep", [stopped.x, stopped.z], [0, 0]);
// a model turned in 3D keeps its middle: only the distance changes
const turned = after([[-100, { clientX: AIM.x + 120, clientY: AIM.y }]]);
same("in 3D the wheel only changes the distance", [turned.x, turned.z], [0, 0]);

// a press: the main button or a finger that stayed put opens what is under it
function press(pointerType, button, shake) {
  let clicks = 0;
  const r = rig({ onClick: () => clicks++ }), e = (x, y) => ({ pointerId: 1, pointerType, button, clientX: x, clientY: y });
  r.heard.pointerdown(e(100, 100)); r.heard.pointermove(e(100 + shake, 100 + shake)); r.heard.pointerup(e(100 + shake, 100 + shake));
  return { clicks, yaw: r.orbit.yaw };
}
same("a mouse click opens", press("mouse", 0, 0).clicks, 1);
same("a right click opens nothing", press("mouse", 2, 0).clicks, 0);
same("a middle click opens nothing", press("mouse", 1, 0).clicks, 0);
same("a finger that shakes 7 pixels each way still taps", press("touch", 0, 7), { clicks: 1, yaw: 0.6 });
same("a finger dragged further turns instead", press("touch", 0, 30).clicks, 0);
same("a mouse moved 7 pixels each way is a drag", press("mouse", 0, 7).clicks, 0);
done();
