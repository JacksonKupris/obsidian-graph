// A hidden view draws when it is next seen. Hiding and showing it many times adds one cleanup to the view, not one each
// time, and unloading still stops the watcher that is waiting.
//   node tests/test_draw_when_seen.js            exit 0 = pass
const fs = require("fs"), path = require("path");
const { checks, finish } = require("./kit");
const { fails, that } = checks();

const src = fs.readFileSync(path.join(__dirname, "..", "src", "plugin", "00-setup.js"), "utf8").replace(/\r\n/g, "\n");
const body = src.match(/^function drawWhenSeen\(view\) \{[\s\S]*?^\}/m);
that("drawWhenSeen is where it is expected", !!body);
const drawWhenSeen = new Function(`return ${body ? body[0] : "function () {}"}`)();

let shown = false, drawn = 0;
const watchers = [], cleanups = [];
class Watcher { constructor(cb) { this.cb = cb; this.on = false; watchers.push(this); } observe() { this.on = true; } disconnect() { this.on = false; } }
const view = { contentEl: { isShown: () => shown, ownerDocument: { defaultView: { IntersectionObserver: Watcher } } }, render: () => drawn++, register: fn => cleanups.push(fn) };

for (let i = 0; i < 20; i++) { drawWhenSeen(view); drawWhenSeen(view); watchers[watchers.length - 1].cb([{ isIntersecting: true }]); }
that("each time it was seen, it drew once", drawn === 20, String(drawn));
that("one cleanup, however often it was hidden", cleanups.length === 1, String(cleanups.length));
drawWhenSeen(view);
cleanups.forEach(fn => fn());
that("unloading stops the watcher still waiting", !watchers.some(w => w.on));

finish(fails, "a hidden view adds one cleanup, and it stops the waiting watcher");
