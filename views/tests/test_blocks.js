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
