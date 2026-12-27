#!/usr/bin/env node
// npm run perf's last word: what it says once it has measured. A run that measured nothing must not read as within budget.
//   node tests/test_perf.js        exit 0 = pass
const { checks, finish } = require("./kit");
const { verdict } = require("../scripts/lib/perf-verdict");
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
finish(fails, "perf verdict");
