// pass.js - the 3D pass rules (what a finished view looks like), measured once for the test and the contact sheet.
//   await measure(page, view)   mounts the view in 3D with a third of the notes marked, and returns
//     { fill, names, overlaps, marks, calls, triangles, ms }
//   judge(m)                    the ids of the rules that view breaks
export const SIZES = [{ id: "desktop", mobile: false }, { id: "phone", mobile: true }];
export const RULES = {
  fill: { text: "the model fills at least 70% of the pane's width or height", broken: m => m.fill < 0.7, said: m => m.fill.toFixed(2) },
  room: { text: "the model sits in the space between the key and the buttons, fills it and is centred in it", broken: m => m.room.spill > 0.03 || m.room.fill < 0.8 || m.room.off > 0.12, said: m => `spills ${m.room.spill.toFixed(2)}, fills ${m.room.fill.toFixed(2)}, ${m.room.off.toFixed(2)} off centre` },
  names: { text: "no name covers another name", broken: m => m.names > 0, said: m => `${m.names} pairs` },
  marks: { text: "at most 12 attention marks show", broken: m => m.marks > 12, said: m => `${m.marks} marks` },
  words: { text: "no sentence shows a code value where words belong", broken: m => m.garbled.length > 0, said: m => m.garbled.join("; ") },
  cost: { text: "a frame takes at most 150 draw calls (the stand-in for frame time, which a test browser can't judge)", broken: m => m.calls > 150, said: m => `${m.calls} calls` },
  frame: { text: "the stat line, legend, buttons and names don't cover each other", broken: m => m.overlaps.length > 0, said: m => m.overlaps.slice(0, 3).join("; ") },
};
export const judge = m => Object.keys(RULES).filter(id => RULES[id].broken(m));

const READ = `(() => {
  const v = window.__views, e = v.extent(), c = v.cost();
  const shown = n => { const r = n.getBoundingClientRect(), s = getComputedStyle(n); return r.width > 0 && r.height > 0 && s.display !== "none" && s.visibility !== "hidden"; };
  const box = (n, what) => { const r = n.getBoundingClientRect(); return { what, l: r.left, t: r.top, r: r.right, b: r.bottom }; };
  const all = (sel, kind) => [...document.querySelectorAll(sel)].filter(shown).map(n => box(n, kind + " " + n.textContent.trim().slice(0, 24)));
  const names = all(".vgv-labels > *", "name");
  const parts = [...all(".vgv-stat", "stat"), ...all(".vgv-legend > *", "legend"), ...all(".vgv-controls button", "button"), ...all(".vgv-controls > div:not(:has(button))", "line"), ...all(".vgv-chip button", "chip")];
  const hit = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 2 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 2;
  let clash = 0; const overlaps = [];
  names.forEach((a, i) => { for (const b of names.slice(i + 1)) if (hit(a, b)) clash++; for (const p of parts) if (hit(a, p)) overlaps.push(a.what + " / " + p.what); });
  parts.forEach((a, i) => { for (const b of parts.slice(i + 1)) if (hit(a, b)) overlaps.push(a.what + " / " + b.what); });
  // the space the controls leave: under the stat line and key, over the first line or button at the bottom
  const cv = document.querySelector("canvas").getBoundingClientRect(), head = document.querySelector(".vgv-head").getBoundingClientRect();
  const low = [...document.querySelectorAll(".vgv-controls > *")].filter(shown).map(n => n.getBoundingClientRect().top);
  const from = Math.max(0, head.bottom - cv.top), to = Math.min(cv.height, ...low.map(y => y - cv.top)), H = to - from;
  const room = e ? { spill: Math.max(0, from - e.top, e.bottom - to) / H, fill: Math.max((e.right - e.left) / e.width, (e.bottom - e.top) / H), off: Math.max(Math.abs((e.top + e.bottom) / 2 - (from + to) / 2) / H, Math.abs((e.left + e.right) / 2 - e.width / 2) / e.width) } : { spill: 1, fill: 0, off: 1 };
  // every sentence the view can say: the shut cards' and the one it hands the home page included
  const words = [document.querySelector("#host").textContent, (v.today && (v.today() || {}).text) || ""];
  const garbled = words.flatMap(w => w.match(/.{0,40}([[]object|undefined|NaN).{0,20}/g) || []).slice(0, 3);
  return { garbled, room, fill: e ? Math.max((e.right - e.left) / e.width, (e.bottom - e.top) / e.height) : 0, names: clash, overlaps,
    marks: [...document.querySelectorAll(".vgv-rings > *")].filter(shown).length, calls: c.calls, triangles: c.triangles, ms: c.ms };
})()`;

export async function measure(page, view) {
  const { ev } = page;
  const inputs = view === "cas9" ? await ev(`(() => { const L = window.__DATA.nodes.filter(n => !n.ghost && !n.person && !n.moc).map(n => n.id).sort(); return { scan: { guide: "kiosk", where: "in every note", notes: L.filter((_, i) => i % 9 === 4).map(path => ({ path, hits: 1 })) } }; })()`) : undefined;
  const error = await page.mount(view, inputs);
  if (error) throw new Error(`${view} didn't mount: ${error}`);
  // held (a view that rings or grows), lifted to 3D, and marked as a vault with much to tidy is
  await ev(`(() => { const v = window.__views; (v.api.hold || (() => {}))(0.25); v.tilt(true); v.mark(Object.fromEntries(window.__DATA.nodes.filter((_, i) => i % 3 === 0).map(n => [n.id, 1])), "needs attention"); })()`);
  await page.drawn(); await page.drawn();
  return ev(READ);
}
