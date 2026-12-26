// Blocks: a thing is its own properties, or the sum of the blocks it is made of. A block is written once and reused by
// anything made of it. Pure data and sums (no drawing), so a view asks here and tests hold it to known answers.
//   name · what (one plain sentence) · look { shape, colour } · parts [[kind, how many]] · mass (g/mol) and charge, only
//   on a block with no parts. Atomic weights are IUPAC's standard ones. The numbers of parts above a crystal are a
//   drawing's worth, not a real reef's: a real polyp holds far more crystals.
export const BLOCKS = {
  calcium: { name: "Calcium ion", what: "A calcium atom that has lost two electrons.", mass: 40.078, charge: 2, look: { shape: "ball", colour: "#e2e8f0" } },
  carbon: { name: "Carbon", what: "The centre of a carbonate ion.", mass: 12.011, charge: 4, look: { shape: "ball", colour: "#64748b" } },
  oxygen: { name: "Oxygen", what: "Three of these surround each carbon.", mass: 15.999, charge: -2, look: { shape: "ball", colour: "#ef4444" } },
  carbonate: { name: "Carbonate ion", what: "One carbon holding three oxygens, dissolved in seawater.", parts: [["carbon", 1], ["oxygen", 3]], look: { shape: "ring", colour: "#f97316" } },
  caco3: { name: "Calcium carbonate", what: "A calcium ion and a carbonate ion, held by their opposite charges.", parts: [["calcium", 1], ["carbonate", 1]], look: { shape: "pair", colour: "#fde68a" } },
  crystal: { name: "Aragonite crystal", what: "Calcium carbonate stacked in a repeating pattern.", parts: [["caco3", 24]], look: { shape: "lattice", colour: "#fef3c7" } },
  polyp: { name: "Polyp", what: "One coral animal, sitting on the crystals it lays down.", parts: [["crystal", 12]], look: { shape: "ring", colour: "#fb7185" } },
  colony: { name: "Colony", what: "Polyps budding from one another into a branch.", parts: [["polyp", 40]], look: { shape: "branch", colour: "#c084fc" } },
  reef: { name: "Reef", what: "Colonies growing side by side on the sea floor.", parts: [["colony", 9]], look: { shape: "floor", colour: "#0ea5e9" } },
};
// what a block is made of, one entry per kind of part
export const parts = kind => (BLOCKS[kind].parts || []).map(([part, n]) => ({ kind: part, n }));
// a property that adds up (mass, charge): the block's own, or the sum over its parts
export const total = (kind, prop) => (BLOCKS[kind].parts ? parts(kind).reduce((sum, p) => sum + p.n * total(p.kind, prop), 0) : BLOCKS[kind][prop]);
// how many `of` are inside one `kind`, however deep
export const count = (kind, of) => (kind === of ? 1 : parts(kind).reduce((sum, p) => sum + p.n * count(p.kind, of), 0));
// What a part is called for one or many of them.
export const named = (kind, n = 1) => { const w = BLOCKS[kind].name.toLowerCase(); return n === 1 ? w : w.endsWith("y") ? `${w.slice(0, -1)}ies` : `${w}s`; };
export const recipe = kind => parts(kind).map(p => `${p.n} ${named(p.kind, p.n)}`).join(" and ");

// Where n parts sit inside a ball of radius 1, by the shape of the thing they make: [x, y, z] each. flat: all level (y 0).
// `lone` (an index) is a part that is the only one of its kind among several: in a ring it takes the middle.
export function arrange(shape, n, flat = false, lone = -1) {
  if (n === 1) return [[0, 0, 0]];
  const turn = (i, of, r, y = 0) => [r * Math.cos((i / of) * Math.PI * 2), y, r * Math.sin((i / of) * Math.PI * 2)];
  if (shape === "pair") return Array.from({ length: n }, (_, i) => [-0.6 + (1.2 * i) / (n - 1), 0, 0]);
  if (shape === "ring") { const out = lone >= 0 ? n - 1 : n; return Array.from({ length: n }, (_, i) => (i === lone ? [0, 0, 0] : turn(lone >= 0 && i > lone ? i - 1 : i, out, 0.72))); }
  if (shape === "lattice") {
    const side = Math.ceil(flat ? Math.sqrt(n) : Math.cbrt(n)), levels = flat ? 1 : Math.ceil(n / (side * side)), at = (k, of) => (of > 1 ? -0.6 + (1.2 * k) / (of - 1) : 0);
    return Array.from({ length: n }, (_, i) => [at(i % side, side), at(Math.floor(i / (side * side)), levels), at(Math.floor(i / side) % side, side)]);
  }
  // a branch: ARMS arms budding outward and upward from the foot
  if (shape === "branch") {
    const steps = Math.ceil(n / ARMS);
    return Array.from({ length: n }, (_, i) => {
      const t = (Math.floor(i / ARMS) + 1) / steps, a = ((i % ARMS) / ARMS) * Math.PI * 2 + 0.3 * Math.sin(Math.floor(i / ARMS) * 1.7 + (i % ARMS)), r = 0.14 + 0.68 * t * (1 - 0.12 * (i % 3));
      return [r * Math.cos(a), flat ? 0 : -0.7 + 1.45 * t, r * Math.sin(a)];
    });
  }
  // a floor: spread evenly over a disc
  return Array.from({ length: n }, (_, i) => {
    const r = 0.85 * Math.sqrt((i + 0.5) / n), a = i * 2.399963;
    return [r * Math.cos(a), 0, r * Math.sin(a)];
  });
}
export const ARMS = 5;
// Which parts hold one another, as [i, j] pairs: along each arm of a branch, round a ring (or out from the one in its middle), between a pair.
export function bonds(shape, n, lone = -1) {
  const all = Array.from({ length: n }, (_, i) => i);
  if (shape === "branch") return all.filter(i => i >= ARMS).map(i => [i - ARMS, i]);
  if (shape === "pair") return all.slice(1).map(i => [i - 1, i]);
  if (shape !== "ring" || n < 3) return [];
  return lone >= 0 ? all.filter(i => i !== lone).map(i => [lone, i]) : all.map(i => [i, (i + 1) % n]);
}
// half the closest distance between two places: the largest radius at which no two parts overlap
export const room = places => {
  let best = Infinity;
  for (let i = 0; i < places.length; i++) for (let j = i + 1; j < places.length; j++) best = Math.min(best, Math.hypot(places[i][0] - places[j][0], places[i][1] - places[j][1], places[i][2] - places[j][2]));
  return places.length > 1 ? best / 2 : 1;
};
