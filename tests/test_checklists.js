#!/usr/bin/env node
// A checklist in a guide is a form to fill in, not a todo (Jackson, 2026-12-07): its boxes are counted nowhere.
const assert = require("assert"), env = require("./env"), build = require("../build");
const VGRules = new Function(build.rulesSource(env.rules) + "; return VGRules;")();
assert(VGRules.isChecklist({ id: "Systems/Kiosk/Guides/Swap a printer.md", tags: [] }), "a guide by its folder");
assert(VGRules.isChecklist({ id: "Systems/Kiosk/Reflective Config Test Checklist.md", tags: [] }), "a checklist by its name");
assert(VGRules.isChecklist({ id: "Notes/Restart order.md", tags: ["type/sop"] }), "a procedure by its tag");
assert(!VGRules.isChecklist({ id: "Daily/2026/12-December/Journal/2026-12-07.md", tags: ["type/daily"] }), "a journal's tasks are todos");
assert(!VGRules.isChecklist({ id: "Systems/Kiosk/User Stories/Kiosk identity.md", tags: ["type/user-story"] }), "a user story's tasks are todos");
assert(VGRules.isChecklist({ id: "_System/Reports/Gaps and Bridges 2026-11-28.md", tags: [] }), "a report's suggestion boxes");
assert(VGRules.isChecklist({ id: "Daily/2026/12-December/Standups/Daily Standup 2026-12-07.md", tags: [] }), "a standup repeats journal todos");
assert(VGRules.isChecklist({ id: "Daily/2026/Quarterly Standups/Quarterly Standup 2026-Q3.md", tags: [] }), "so does a rollup");
assert(!VGRules.isChecklist({ id: "Systems/Work/Standup Meeting Changes.md", tags: [] }), "a note about standups keeps its todos");
assert(VGRules.isChecklist({ id: "_templates/New Project Template.md", tags: [] }), "a template");
console.log("ok - checklists, reports and standups are not todos");
