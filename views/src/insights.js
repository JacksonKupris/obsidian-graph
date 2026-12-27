// What each maths view says about the vault's own notes, and what to do about it: pure (no screen), so tests check the words
// and the numbers they quote. A scene attaches the action (open a note, select a bar) to each item by its `note` / `bar` / `show`.
// Each returns { about, insights: [{ text, label, note?, bar?, show? }] }; `note` is an index into the view's notes.
import { sideOf } from "./modes.js";
import { plural } from "./text.js";
import { sagWords } from "./truss.js";

const degree = (n, bars) => { const d = new Array(n).fill(0); for (const [i, j] of bars) { d[i]++; d[j]++; } return d; };

// Load paths: each written link is a bar, a note a joint, the most linked notes the ground. A note held by few links sags most.
export function loadInsights({ n, bars, ground, sag, sagging, weakest, busiest, carry }, name) {
  const deg = degree(n, bars), out = [];
  if (sag[sagging] > 0) out.push({ text: `${name(sagging)} droops most, ${sagWords(sag, sagging)}. It is held by ${plural(deg[sagging], "link")}; a link to one of the amber notes holds it up better.`, label: "Open note", note: sagging });
  if (weakest >= 0) out.push({ text: `${name(bars[weakest][0])} – ${name(bars[weakest][1])} is the link under most strain. If it goes, its notes lose their support; a second route between them shares the weight.`, label: "Show link", bar: weakest });
  if (busiest >= 0) out.push({ text: `${name(bars[busiest][0])} – ${name(bars[busiest][1])} is the link that carries the most. The notes leaning on it droop if it goes.`, label: "Show link", bar: busiest });
  const thin = deg.map((d, i) => [d, i]).filter(([d, i]) => d === 1 && !ground.includes(i)).length;
  if (thin) out.push({ text: `${plural(thin, "note")} hang from a single link. Each is a note to link from a second place.`, label: "Show worst", note: sagging });
  return { plain: "Picture your notes as a bridge. Links are the beams and notes are the joints. A note held up by only one beam droops, and a beam doing all the carrying is the one that snaps first.", about: "Each written link is a steel bar and each note a joint; the tenth of notes the vault leans on most are the ground. Load is the notes' weight, and an iron weight hangs from each note with open tasks: the bigger, the more tasks. A note sags when few links hold it, and a link carries more when more notes lean on it.", insights: out };
}

// Normal modes: the plate rings in the shapes the links allow; a mode is a cut of the vault, and few links crossing it means a clean cut.
export function modeInsights({ bars, vector, freq, k, count }, name) {
  const side = i => sideOf(vector[i]);
  const up = vector.filter((_, i) => side(i) > 0).length, down = vector.filter((_, i) => side(i) < 0).length;
  const cross = bars.filter(([i, j]) => side(i) * side(j) < 0).length, hi = vector.indexOf(Math.max(...vector)), lo = vector.indexOf(Math.min(...vector));
  const out = [{ text: `Split ${k + 1} divides the vault ${up} notes against ${down}; ${plural(cross, "link")} cross the cut${cross <= Math.max(2, bars.length * 0.05) ? ", so the two halves are barely connected" : ""}.`, label: "Show it", show: true }];
  if (hi !== lo) out.push({ text: `${name(hi)} and ${name(lo)} swing furthest apart. A link between them, or through a shared note, ties the halves together.`, label: "Open " + name(hi).slice(0, 18), note: hi });
  const rest = vector.filter((_, i) => side(i) === 0).length;
  if (rest) out.push({ text: `${plural(rest, "note")} sit on the line between, belonging to neither half. They join the two; keep their links.`, label: "Show it", show: true });
  return { plain: "Picture your notes as weights on a metal plate that is being shaken, with sand on it. The sand jumps off the parts that move and settles on the line that stays still. That line is the border between two clumps of notes that hardly talk to each other.", about: "Notes stand on the plate and your links tie them together, which decides the shapes it can shake in. Amber moves up while blue moves down, and sand collects where nothing moves. The slower a shape moves, the cleaner the split.", insights: out, freq, count };
}

// Slime mould: tubes are links; the ones that carry flow between the hubs thicken, the rest fade. Notes off the backbone are only reached by detour.
export function slimeInsights({ n, bars, kept, hubs, order }, name) {
  const on = new Array(n).fill(0); bars.forEach(([i, j], e) => { if (kept[e]) { on[i]++; on[j]++; } });
  const off = order.filter(i => !on[i] && !hubs.includes(i)), deg = degree(n, bars), carrying = kept.filter(Boolean).length, out = [];
  out.push({ text: `${carrying} of ${plural(bars.length, "link")} are a short way between your ${hubs.length} main notes. The rest are never the short way from one to another.`, label: "Show it", show: true });
  if (off.length) out.push({ text: `${plural(off.length, "note")} sit outside those links. ${name(off[0])} has ${plural(deg[off[0]], "link")} but none that leads to a main note; link it to one.`, label: "Open note", note: off[0] });
  out.push({ text: `The faint links are not wrong, but they add detours. Where two notes say the same thing, keep the one on a thick line.`, label: "Show it", show: true });
  return { plain: "Picture your notes as a slime mould finding food. It keeps the tubes that get used and lets the rest dry up. The links that stay thick are the ones your notes really rely on.", about: "A slime mould thickens the tubes that are used most and lets the rest die. Here each link you wrote is a tube and your main notes are the food: what is left is the links that give short ways between them. A tube twice as wide carries about eight times as much, as measured in the real mould (Akita and others, 2017). The mould spreads round each main note, wider the more its busiest link carries.", insights: out };
}
