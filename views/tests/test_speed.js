// The speed check (speed.js) measures a real view, and says so when one goes over.
import { checks, skip } from "./kit.js";
import { openSpeed, measureSpeed, over, BUDGET } from "./speed.js";

const NAME = "speed check", { ok, same, done } = checks(NAME);
const page = await openSpeed();
if (!page) skip(NAME);
try {
  const r = await measureSpeed(page, "blackhole");
  ok(r.busy > 0, `a moving view's frames are counted (${r.busy} a second)`);
  ok(r.calls > 0, `its draw calls are counted (${r.calls})`);
  ok(r.away === 0, `it draws nothing behind another program (${r.away})`);
  same("it is within budget", over(r), []);
  same("a view over every budget is named for each", over({ view: "x", busy: BUDGET.busy + 1, away: 1, calls: BUDGET.calls + 1 }).length, 3);
} catch (e) {
  ok(false, "the test itself failed: " + e.message);
} finally {
  await page.close();
}
done();
