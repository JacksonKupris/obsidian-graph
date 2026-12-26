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
