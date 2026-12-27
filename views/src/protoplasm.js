// What the Slime mould's growth and grains are worked out from. Pure (no screen), so tests check it.
// A real mould spreads out from its food, then thins to the veins it uses, and its fluid rushes back and forth in them.

// links from the nearest main note to every note, breadth first. A note nothing reaches gets the farthest number found.
export function hops(n, bars, food) {
  const next = Array.from({ length: n }, () => []), at = new Array(n).fill(-1), queue = [...food];
  for (const [i, j] of bars) { next[i].push(j); next[j].push(i); }
  for (const i of food) at[i] = 0;
  for (let q = 0; q < queue.length; q++) for (const j of next[queue[q]]) if (at[j] < 0) { at[j] = at[queue[q]] + 1; queue.push(j); }
  const far = Math.max(0, ...at);
  return at.map(h => (h < 0 ? far : h));
}

// `total` grains shared out by weight, in whole grains, none lost: the largest remainders take the leftovers
export function share(total, weights) {
  const sum = weights.reduce((s, w) => s + w, 0);
  if (!(sum > 0)) return weights.map(() => 0);
  const exact = weights.map(w => total * w / sum), out = exact.map(Math.floor);
  let left = total - out.reduce((s, x) => s + x, 0);
  for (const { i } of exact.map((x, i) => ({ i, rest: x - out[i] })).sort((a, b) => b.rest - a.rest || a.i - b.i)) { if (left <= 0) break; out[i]++; left--; }
  return out;
}

// how much of a vein has grown (0 to 1) when the front is `front` links out from the food; its ends are `near` and `far` links out
export const extent = (front, near, far) => Math.max(0, Math.min(1, (front - near) / Math.max(1, far - near)));
