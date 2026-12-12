#!/usr/bin/env node
// A collection note ("User Stories - Inventory", "Scopes of Work - Inventory") is a document, not a live project, and
// an approval that names no approver waits on the rules file's default_approver. Both come from the rules file.
const build = require("../build"), env = require("./env");
const { checks, finish } = require("./kit");
const { fails, ok: check } = checks();
const load = hq => new Function(`${build.rulesSource({ ...env.rules, hq: { ...env.rules.hq, ...hq } })}; return VGRules;`)();
const note = (path, fm) => ({ path, text: `# ${path.split("/").pop().replace(/\.md$/, "")}`, fm });
const FILES = [
  note("Systems/Kiosk/User Stories/User Stories - Inventory 2026-06-04.md", { type: "user-story", status: "testing" }),
  note("Systems/Kiosk/User Stories/Scopes of Work - Inventory 2026-06-04.md", { type: "scope-of-work", status: "testing" }),
  note("Systems/Reporting/KPI Dashboard/KPI Dashboard - User Stories.md", { type: "user-story", status: "testing" }),
  note("Systems/Kiosk/User Stories/User Story - Service Reports.md", { type: "user-story", status: "in-progress" }),
  note("Systems/Kiosk/User Stories/Scope of Work - Event Chain.md", { type: "scope-of-work", status: "proposed" }),
  note("Systems/Kiosk/User Stories/Scope of Work - Groups.md", { type: "scope-of-work", status: "proposed", approver: "Chuck" }),
];
try {
  const R = load({ default_approver: "Brian" }), p = R.hqGather(FILES, { today: "2026-12-08" }).projects, by = name => p.find(x => x.path.includes(name)) || {};
  check(p.length === FILES.length, `every project note is still read (${p.length} of ${FILES.length})`);
  ["User Stories - Inventory", "Scopes of Work - Inventory", "KPI Dashboard - User Stories"].forEach(n => check(by(n).document === true, `${n} is not marked a document`));
  ["User Story - Service Reports", "Scope of Work - Event Chain"].forEach(n => check(!by(n).document, `${n} is marked a document`));
  check(by("Event Chain").approver === "Brian", `an approval with no approver waits on "${by("Event Chain").approver}", not the default`);
  check(by("Groups").approver === "Chuck", `a named approver is replaced: ${by("Groups").approver}`);
  const plain = load({ default_approver: "", project_documents: "" }).hqGather(FILES, { today: "2026-12-08" }).projects;
  check(plain.filter(x => x.approver).map(x => x.approver).join() === "Chuck", "with no default_approver, a note is still given an approver");
  check(plain.filter(x => x.document).length === 0, "an empty project_documents rule still marks documents");
} catch (e) { fails.push("crashed: " + e.message); }
finish(fails, "Collection notes are documents, not live projects; approvals wait on the default approver", "documents");
