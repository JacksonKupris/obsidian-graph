#!/usr/bin/env node
// npm run perf's last word: what it says once it has measured. A run that measured nothing must not read as within budget.
//   node tests/test_perf.js        exit 0 = pass
const { checks, finish } = require("./kit");
const { verdict, best, busy } = require("../scripts/lib/perf-verdict");
const { fails, ok: check } = checks();
const BUDGET = { idle: 35, background: 5, left: 5 };
const row = (key, idle) => ({ key, idle: { busy: idle }, background: { busy: 0 }, left: { busy: 0 } });
const none = verdict([], ["weather"], BUDGET);
check(none.failed && /Nothing was measured/.test(none.text) && !/within budget/.test(none.text), "no view measured: a failure, not a pass: " + JSON.stringify(none));
const all = verdict([row("city", 10)], ["city"], BUDGET);
check(!all.failed && !all.over && /Every view is within budget/.test(all.text), "all measured and within: " + JSON.stringify(all));
const part = verdict([row("city", 10)], ["city", "weather"], BUDGET);
check(!part.failed && /1 of 2 views/.test(part.text) && !/Every view/.test(part.text), "stopped part way says how far it got: " + JSON.stringify(part));
const hot = verdict([row("city", 80)], ["city"], BUDGET);
check(hot.over && /city: idle 80% \(budget 35%\)/.test(hot.text), "over budget names the view: " + JSON.stringify(hot));
// another program can only make a reading busier, so of several readings the calmest is the view's own; the busiest is
// kept and shown, so a view that really does spike at rest still says so
const three = best([{ busy: 58, fps: 30 }, { busy: 13, fps: 8 }, { busy: 40, fps: 20 }]);
check(three.busy === 13 && three.fps === 8 && three.worst === 58, "the calmest of three, with the busiest kept: " + JSON.stringify(three));
check(busy(three) === "13% (up to 58%)" && busy(best([{ busy: 12 }, { busy: 14 }])) === "12%", "a wide spread is shown, a small one is not: " + busy(three));
const noisy = verdict([{ key: "neural", idle: three, background: { busy: 0 }, left: { busy: 0 } }], ["neural"], BUDGET);
check(!noisy.over, "one noisy reading does not fail the run: " + JSON.stringify(noisy));
finish(fails, "perf verdict");
