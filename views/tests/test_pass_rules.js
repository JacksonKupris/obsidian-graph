// The 3D pass rules, every view in 3D at desktop and phone size (pass.js says what each rule is).
// tests/pass_rules.json lists the rules each view doesn't meet yet. The list only shrinks: a rule broken that isn't listed
// fails, and so does a listed rule that now passes (take it off the list).
//   node tests/test_pass_rules.js [--shots dir]      --list also prints what is broken now, in the file's shape
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checks, openDev, skip } from "./kit.js";
import { measure, judge, RULES, SIZES } from "./pass.js";

const NAME = "pass rules", { ok, same, done } = checks(NAME);
const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), "pass_rules.json");
const listed = JSON.parse(fs.readFileSync(FILE, "utf8")), now = {};

for (const size of SIZES) {
  const page = await openDev({ mobile: size.mobile });
  if (!page) skip(NAME);
  try {
    const views = await page.ev("VaultGraphViews.VIEWS.map(v => v.id)");
    ok(views.length > 10, `the views are listed (${views.length})`);
    for (const view of views) {
      const m = await measure(page, view), broken = judge(m), known = (listed[size.id] || {})[view] || [];
      if (broken.length) (now[size.id] ||= {})[view] = broken;
      await page.shot(`pass-${size.id}-${view}`);
      for (const [id, rule] of Object.entries(RULES)) {
        const is = broken.includes(id), was = known.includes(id);
        ok(!(is && !was), `${size.id} ${view}: ${rule.text} (${rule.said(m)})`);
        ok(!(was && !is), `${size.id} ${view}: "${id}" passes now (${rule.said(m)}); take it off tests/pass_rules.json`);
      }
    }
    for (const view of Object.keys(listed[size.id] || {})) ok(views.includes(view), `pass_rules.json lists "${view}", which is not a view`);
    same(`${size.id}: no errors in the page`, await page.errors(), []);
  } catch (e) {
    ok(false, "the test itself failed: " + e.message);
  } finally {
    await page.close();
  }
}
if (process.argv.includes("--list")) console.log(JSON.stringify(now, null, 1));
done();
