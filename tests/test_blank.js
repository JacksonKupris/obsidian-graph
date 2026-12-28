// look.js has to notice a 3D view that drew nothing: the labels are still there, so counting them says nothing.
const { flatShare, BLANK } = require("../scripts/lib/blank.js");
const fails = [], ok = (pass, what) => { if (!pass) fails.push(what); };
const W = 300, H = 200, all = { x: 0, y: 0, w: W, h: H };
const picture = paint => { const p = Buffer.alloc(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) p.set(paint(x, y), (y * W + x) * 4); return p; };
ok(flatShare(picture(() => [20, 20, 24, 255]), W, all) > BLANK, "one colour all over is not called blank");
ok(flatShare(picture((x, y) => (y > 90 && y < 98 && x > 100 && x < 150 ? [200, 200, 200, 255] : [20, 20, 24, 255])), W, all) > BLANK, "a blank view with a label on it is not called blank");
ok(flatShare(picture((x, y) => [y >> 2, x >> 3, 40, 255]), W, all) < BLANK, "a sky that shades from top to bottom is called blank");
ok(flatShare(picture((x, y) => ((x - 150) ** 2 + (y - 100) ** 2 < 900 ? [x & 255, y & 255, 90, 255] : [0, 0, 0, 255])), W, all) < BLANK, "a model on black is called blank");
console.log(fails.length ? "FAIL - blank: " + fails.join("; ") : "ok - blank");
process.exit(fails.length ? 1 : 0);
