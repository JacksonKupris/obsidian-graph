// What the Slime mould's grains and growth are worked out from, on graphs whose answer is known by hand.
//   node tests/test_protoplasm.js
import { checks } from "./kit.js";
import { hops, share, extent } from "../src/protoplasm.js";

const { same, done } = checks("protoplasm");
// a chain 0-1-2-3 fed at 0 and 3, a branch 1-4, and note 5 nothing reaches
same("links from the nearest main note", hops(6, [[0, 1], [1, 2], [2, 3], [1, 4]], [0, 3]), [0, 1, 1, 0, 2, 2]);
same("grains go by flow, and none are lost to rounding", share(10, [3, 1, 1, 0]), [6, 2, 2, 0]);
same("leftover grains go to the largest remainders", share(10, [1, 1, 1]), [4, 3, 3]);
same("no flow anywhere, no grains", share(10, [0, 0]), [0, 0]);
same("a vein grows from its nearer end as the front passes", [extent(0, 1, 2), extent(1.25, 1, 2), extent(3, 1, 2)], [0, 0.25, 1]);
done();
