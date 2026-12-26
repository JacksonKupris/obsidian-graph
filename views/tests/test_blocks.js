#!/usr/bin/env node
// Blocks made of blocks: what a thing weighs, carries and holds comes from its parts, never typed in twice.
import assert from "assert";
import { BLOCKS, total, count, parts } from "../src/blocks.js";
try {
  const near = (a, b) => assert(Math.abs(a - b) < 0.01, `${a} is not ${b}`);
  near(total("carbonate", "mass"), 60.008);          // one carbon and three oxygens
  near(total("caco3", "mass"), 100.086);             // the molar mass of calcium carbonate
  assert.strictEqual(total("carbonate", "charge"), -2);
  assert.strictEqual(total("caco3", "charge"), 0);
  assert.strictEqual(count("caco3", "oxygen"), 3);
  assert.strictEqual(count("reef", "oxygen"), count("reef", "caco3") * 3);
  assert(count("reef", "polyp") > count("colony", "polyp"));
  assert.deepStrictEqual(parts("caco3").map(p => p.kind), ["calcium", "carbonate"]);
  for (const [kind, b] of Object.entries(BLOCKS)) {
    assert(b.name && b.what && b.look, `${kind} needs a name, one plain sentence and a look`);
    for (const [part] of b.parts || []) assert(BLOCKS[part], `${kind} is made of an unknown block ${part}`);
    assert(b.parts || b.mass, `${kind} has neither parts nor its own mass`);
  }
  console.log("ok - blocks: weight, charge and counts come from the parts");
} catch (e) { console.log("FAIL - blocks: " + e.message); process.exit(1); }
// the layouts: the same rules for every shape, and no two parts overlap
{
  const { arrange, room, recipe } = await import("../src/blocks.js");
  const { lay, balls, vaultParts, NOTES } = await import("../src/scenes/reef.js");
  for (const shape of ["pair", "ring", "lattice", "branch", "floor"]) for (const flat of [false, true]) for (const n of [1, 2, 9, 40]) {
    const at = arrange(shape, n, flat);
    assert.strictEqual(at.length, n);
    assert(at.every(p => Math.hypot(...p) <= 1.2) && room(at) > 0.01, `${shape} ${n}: parts stay inside and apart`);
    if (flat) assert(at.every(p => p[1] === 0), `${shape}: flat is level`);
  }
  assert.strictEqual(recipe("carbonate"), "1 carbon and 3 oxygens");
  const ion = lay({ kind: "carbonate" }, null, 10, false);
  assert.deepStrictEqual(ion.places[0], [0, 0, 0]);   // the carbon sits in the middle of its three oxygens
  assert.strictEqual(balls({ kind: "polyp" }, null, 10, false).length, 12 * 24);
  const node = i => ({ id: "n" + i, name: "N" + i, cluster: i % 2, outlinks: 0, inlinks: 0, mentions: 0, bc: 0, recent: 0, words: 1, age: 1, tasks: 0 });
  const vault = vaultParts({ nodes: Array.from({ length: 100 }, (_, i) => node(i)), clusters: [{ id: 0, name: "A" }, { id: 1, name: "B" }] });
  assert.deepStrictEqual(vault.colonies.map(c => [c.label, c.all, c.notes.length]), [["A", 50, NOTES], ["B", 50, NOTES]]);
  assert.strictEqual(lay({ kind: "reef" }, vault, 10, false).items.length, 2);
  console.log("ok - blocks: every shape places its parts, and the reef takes notes as parts");
}
{
  const { arrange, bonds, ARMS } = await import("../src/blocks.js");
  assert.deepStrictEqual(bonds("ring", 4, 0), [[0, 1], [0, 2], [0, 3]]);   // the ion: carbon bonded to each oxygen
  assert.strictEqual(bonds("ring", 12).length, 12);
  assert.strictEqual(bonds("branch", 40).length, 40 - ARMS);
  assert.deepStrictEqual(bonds("lattice", 24), []);
  const at = arrange("branch", 40);
  assert(bonds("branch", 40).every(([i, j]) => at[j][1] > at[i][1]), "a branch grows upward");
  console.log("ok - blocks: what holds the parts together comes from the shape");
}
