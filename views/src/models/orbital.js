// Parts of a space station, laid out as on the International Space Station: a solar wing is two long, thin blankets of cells with
// the mast that unfolds them between, and each pair of wings has a radiator of its own, white panels hinged in a zigzag.
// Source: NASA, International Space Station utilization guide, NP-2015-05-022-JSC (two blankets to a wing, one radiator to each of
// the four pairs of wings). The guide gives no size for a blanket, so the proportions here are drawn from its pictures.

// One wing in its own plane: x runs out from the boom's root, y across it. Every part is { x, y, w, h }, its middle and its size.
export function solarWing({ from = 1.3, to = 8.1, blanket = 1.12, gap = 0.3 } = {}) {
  const long = to - from, x = (from + to) / 2, sides = [1, -1].map(s => s * (gap + blanket) / 2), wide = 2 * blanket + gap;
  return {
    blankets: sides.map(y => ({ x, y, w: long, h: blanket })),
    boxes: [from, to].map(at => ({ x: at, y: 0, w: 0.16, h: wide + 0.1 })),   // the box a blanket folds into, and the bar that pulls it out
    seams: sides.flatMap(y => Array.from({ length: 7 }, (_, i) => ({ x: from + (long * (i + 1)) / 8, y, w: 0.025, h: blanket }))),
    mast: { x, y: 0, w: long, h: gap * 0.5 },
  };
}

// A radiator of n panels hinged end to end: each { from, to } as [along, off], where along runs away from the station and off is how
// far the hinge stands to one side. Never quite flat, so the light catches every other panel.
export function radiator(n = 7, { panel = 0.62, fold = 0.16 } = {}) {
  const step = Math.sqrt(panel * panel - 4 * fold * fold), hinge = i => [i * step, i % 2 ? fold : -fold];
  return Array.from({ length: n }, (_, i) => ({ from: hinge(i), to: hinge(i + 1) }));
}
