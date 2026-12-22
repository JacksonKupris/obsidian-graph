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
  // the stage counts places as they are, and what it holds reaches 40 each way across the ground and 4 up
  const at = {}, stage = { canvas, aim: () => AIM, place: ([x, y, z]) => ({ x, y, z }), half: () => ({ x: 40, y: 4, z: 40 }), orbit(yaw, pitch, dist, pan, long) { Object.assign(at, { yaw, pitch, dist, ...pan, long }); } };
  const orbit = makeOrbit(stage, { dist: 40, min: 5, max: 200, onChange() {}, ...home });
  const wheel = (deltaY, e = {}) => heard.wheel({ preventDefault() {}, deltaY, deltaMode: 0, clientX: AIM.x, clientY: AIM.y, ...e });
  const pointer = (type, x, y, e = {}) => heard["pointer" + type]({ pointerId: 1, pointerType: "mouse", button: 0, clientX: x, clientY: y, ...e });
  return { orbit, wheel, heard, pointer, at };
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
const under = (o, dx, dy) => [o.x * 40 + (Math.cos(o.yaw) * dx + Math.sin(o.yaw) * dy) * k * o.dist, o.z * 40 + (-Math.sin(o.yaw) * dx + Math.cos(o.yaw) * dy) * k * o.dist];
const start = rig(flat).orbit, held = under(start, 120, -80);
const zoomed = after(Array.from({ length: 4 }, () => [-100, { clientX: AIM.x + 120, clientY: AIM.y - 80 }]), flat);
ok(zoomed.dist < start.dist - 5, "it zoomed in");
ok(under(zoomed, 120, -80).every((v, i) => near(v, held[i], 1e-6)), `the place under the pointer stays there (${under(zoomed, 120, -80)} was ${held})`);
const middle = after([[-100]], flat);
same("zooming at the aim slides nothing", [middle.x, middle.z], [0, 0]);
const stopped = after(Array.from({ length: 60 }, () => [-100, { clientX: AIM.x + 120, clientY: AIM.y }]), { ...flat, dist: 5 });
same("at the limit the picture doesn't creep", [stopped.x, stopped.z], [0, 0]);

// 3D: where a place of the scene shows on the canvas, by the camera the stage was last given
const seen = (r, p) => {
  r.orbit.apply(); const { yaw, pitch, dist, x, y, z } = r.at, c = Math.cos(yaw), n = Math.sin(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch), q = [p[0] - x, p[1] - y, p[2] - z];
  const away = dist - (q[0] * n * cp + q[1] * sp + q[2] * c * cp), f = HEIGHT / (2 * Math.tan((25 * Math.PI) / 180)) / away;
  return [AIM.x + (q[0] * c - q[2] * n) * f, AIM.y - (-q[0] * n * sp + q[1] * cp - q[2] * c * sp) * f];
};
const spots = (a, b, slack = 0.01) => a.every((v, i) => near(v, b[i], slack));
// zooming in 3D keeps the thing under the pointer there, and with nothing under it the ground there
for (const pitch of [0.3, 0.8, 1.3]) {
  const thing = [6, 3, -5], r = rig({ pitch, onto: () => thing }), was = seen(r, thing);
  for (let i = 0; i < 5; i++) r.wheel(-100, { clientX: was[0], clientY: was[1] });
  ok(r.orbit.dist < 30 && spots(seen(r, thing), was), `pitch ${pitch}: zooming in keeps the thing under the pointer there (${seen(r, thing)} was ${was})`);
  const g = rig({ pitch }), spot = [4, 0, 7], from = seen(g, spot);
  for (let i = 0; i < 5; i++) g.wheel(-100, { clientX: from[0], clientY: from[1] });
  ok(spots(seen(g, spot), from), `pitch ${pitch}: and the ground under it (${seen(g, spot)} was ${from})`);
}
{ // out past the opening distance it comes back to the middle
  const r = rig(); for (let i = 0; i < 12; i++) r.wheel(-100, { clientX: 600, clientY: 200 });
  ok(Math.hypot(r.orbit.x, r.orbit.z) > 0.05, "zoomed in to one side");
  for (let i = 0; i < 70; i++) r.wheel(100, { clientX: 100, clientY: 500 });
  ok(Math.hypot(r.orbit.x, r.orbit.y, r.orbit.z) < 0.25, `zoomed right out, the scene is near the middle again (${r.orbit.x.toFixed(2)}, ${r.orbit.z.toFixed(2)})`);
}
{ // whatever is done to a scene on the ground, the camera stays above its lowest point, and nothing turns into NaN
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let low = Infinity, odd = 0;
  for (let run = 0; run < 40; run++) {
    const r = rig();
    for (let i = 0; i < 60; i++) {
      const x = rnd() * 800, y = rnd() * 600, how = rnd();
      if (how < 0.5) r.wheel(rnd() < 0.7 ? -100 : 100, { clientX: x, clientY: y });
      else { r.pointer("down", x, y, { button: rnd() < 0.6 ? 2 : 0 }); r.pointer("move", rnd() * 800, rnd() * 600); r.pointer("up", 0, 0); }
      r.orbit.apply(); low = Math.min(low, r.at.y + Math.sin(r.at.pitch) * r.at.dist);
      if (!Object.values(r.at).every(Number.isFinite)) odd++;
    }
  }
  ok(low > -4, `the camera never goes under the ground (lowest ${low.toFixed(2)}, the ground is at -4)`);
  same("every number stays a number", odd, 0);
}

// sliding in 3D: the right button, or Shift; the main button still turns
const dragged = (e, home) => { const r = rig(home); r.pointer("down", 400, 300, e); r.pointer("move", 460, 330, e); r.pointer("up", 460, 330, e); return r; };
for (const [what, e] of [["the right button", { button: 2 }], ["Shift", { shiftKey: true }]]) {
  const r = dragged(e), at = seen(r, [0, 0, 0]);
  same(`a drag with ${what} doesn't turn it`, [r.orbit.yaw, r.orbit.pitch], [0.6, 0.3]);
  ok(near(at[0], 460, 2) && at[1] > 310, `a drag with ${what} slides the scene with the pointer (${at.map(v => v.toFixed(0))})`);
}
ok(dragged().orbit.yaw < 0.2 && !dragged().orbit.x, "a plain drag turns it and slides nothing");
{ // the menu of a right click stays, the menu after a right-button drag doesn't open
  const menu = r => { let stopped = false; r.heard.contextmenu({ preventDefault() { stopped = true; } }); return stopped; };
  const r = rig(); r.pointer("down", 10, 10, { button: 2 }); r.pointer("up", 10, 10, { button: 2 });
  same("the menu opens on a right click, not after a slide", [menu(r), menu(dragged({ button: 2 }))], [false, true]);
}

// two fingers: apart zooms, side by side slides, a twist turns
function fingers(from, to, home) {
  const r = rig(home), f = { pointerType: "touch" };
  from.forEach(([x, y], i) => r.pointer("down", x, y, { ...f, pointerId: i + 1 }));
  for (let n = 1; n <= 10; n++) from.forEach(([x, y], i) => r.pointer("move", x + ((to[i][0] - x) * n) / 10, y + ((to[i][1] - y) * n) / 10, { ...f, pointerId: i + 1 }));
  return r;
}
const apart = fingers([[350, 300], [450, 300]], [[300, 300], [500, 300]]).orbit;
ok(near(apart.dist, 20, 0.5) && near(apart.yaw, 0.6, 1e-6), `fingers moved twice as far apart halve the distance (${apart.dist.toFixed(1)})`);
const beside = fingers([[350, 300], [450, 300]], [[410, 300], [510, 300]]);
ok(near(seen(beside, [0, 0, 0])[0], 460, 6) && near(beside.orbit.yaw, 0.6, 0.01), `side by side they slide it and don't turn it (${seen(beside, [0, 0, 0]).map(v => v.toFixed(1))}, yaw ${beside.orbit.yaw.toFixed(4)}, dist ${beside.orbit.dist.toFixed(2)})`);
const twist = a => [[400 - 80 * Math.cos(a), 300 - 80 * Math.sin(a)], [400 + 80 * Math.cos(a), 300 + 80 * Math.sin(a)]];
ok(near(Math.abs(fingers(twist(0), twist(0.5)).orbit.yaw - 0.6), 0.5, 0.05), "a twist turns it by as much");
same("a twist leaves a flat picture upright", fingers(twist(0), twist(0.5), flat).orbit.yaw, 0.5);
{ const r = fingers([[350, 300], [450, 300]], [[300, 300], [500, 300]]), d = r.orbit.dist; r.pointer("up", 500, 300, { pointerId: 2, pointerType: "touch" });
  r.pointer("move", 320, 300, { pointerType: "touch" }); ok(r.orbit.dist === d && near(r.orbit.yaw, 0.6 - 20 * 0.008, 1e-6), "with one finger lifted the other turns on from where it is, with no jump"); }

// moves: over about half a second when motion is wanted, at once when it isn't
const wanted = { calm: () => false }, run = (r, secs) => { let n = 0; for (let t = 0; t < secs; t += 1 / 60) { n++; if (!r.orbit.step(1 / 60)) break; } return n; };
{
  const r = rig(wanted); r.orbit.go({ yaw: 1.6, dist: 20 });
  same("a move starts where it was", [r.orbit.yaw, r.orbit.dist, r.orbit.moving], [0.6, 40, true]);
  run(r, 0.2); ok(r.orbit.yaw > 0.61 && r.orbit.yaw < 1.59, "it is part way for a while");
  run(r, 2); same("and ends exactly there, and stops", [r.orbit.yaw, r.orbit.dist, r.orbit.moving], [1.6, 20, false]);
  const c = rig(); c.orbit.go({ yaw: 1.6, dist: 20 }); same("without motion it is there at once", [c.orbit.yaw, c.orbit.dist, c.orbit.moving], [1.6, 20, false]);
  const w = rig({ ...wanted, yaw: 3 }); w.orbit.go({ yaw: -3 }); run(w, 0.3); ok(w.orbit.yaw > 3, "it turns the short way round");
  const h = rig(wanted); h.orbit.go({ yaw: 2, dist: 10, x: 0.4 }); run(h, 2); h.orbit.home(); run(h, 2);
  same("home is as it opened", h.orbit.now(), rig().orbit.now());
  const p = rig(wanted); p.orbit.go({ yaw: 2 }); run(p, 0.2); const stop = p.orbit.yaw; p.pointer("down", 5, 5); run(p, 1); same("a press stops it where it is", p.orbit.yaw, stop);
}
{ // let go while moving, it carries on and comes to rest; held still first, or without motion, it stops
  const flick = (home, pause = 0) => { let now = 0; const r = rig({ clock: () => now, ...home }); r.pointer("down", 300, 300); for (let i = 1; i <= 8; i++) { now += 16; r.pointer("move", 300 + i * 12, 300); } now += pause; r.pointer("up", 396, 300); const at = r.orbit.yaw; const n = run(r, 5); return { more: at - r.orbit.yaw, n, moving: r.orbit.moving }; };
  const f = flick(wanted); ok(f.more > 0.3 && f.more < 3 && f.n < 120 && !f.moving, `a flick carries on a little, then rests (${f.more.toFixed(2)} rad in ${f.n} frames)`);
  same("held still before letting go, it stays", flick(wanted, 200).more, 0);
  same("without motion it stops with the finger", flick({}).more, 0);
}
{ // flat and back: eased, and a press half way leaves it properly flat
  const r = rig(wanted); r.orbit.tilt(false); r.orbit.apply(); same("laying it flat starts from the 3D view", [r.at.pitch, r.at.long], [0.3, 0]);
  run(r, 0.25); r.orbit.apply(); ok(r.at.long > 0 && r.at.long < 1, "the lens changes with it"); r.pointer("down", 5, 5); r.orbit.apply();
  same("a press half way finishes it", [r.orbit.pitch, r.orbit.yaw, r.at.long], [1.55, 0, 1]);
}
{ // arrows and buttons
  const r = rig(); r.orbit.nudge(1, 0); ok(r.orbit.yaw > 0.6 && !r.orbit.x, "an arrow turns it in 3D");
  const f = rig(flat); f.orbit.nudge(1, 0); ok(f.orbit.yaw === 0.5 && f.orbit.x > 0.05, "and slides it when flat");
  const z = rig(wanted); z.orbit.zoom(1.25); z.orbit.zoom(1.25); run(z, 2); ok(near(z.orbit.dist, 40 / 1.5625, 1e-6), "two quick presses of zoom add up");
}
{ // to a place: near, in the middle or where asked, and a place that moves is followed
  const r = rig(); r.orbit.to([12, 2, -9]); ok(spots(seen(r, [12, 2, -9]), [400, 300]) && r.orbit.dist < 20, "it goes near, with the place in the middle");
  const o = rig(); o.orbit.to([12, 2, -9], { x: -90, y: 0 }); ok(near(seen(o, [12, 2, -9])[0], 310, 1), "or beside a panel");
  r.orbit.carry(3, 0, 1); ok(spots(seen(r, [15, 2, -8]), [400, 300]), "and moves with it");
}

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
