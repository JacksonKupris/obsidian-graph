#!/usr/bin/env node
// A checklist in a guide is a form to fill in, not a todo (Jackson, 2026-12-07): its boxes are counted nowhere.
const assert = require("assert"), env = require("./env"), build = require("../build");
const VGRules = new Function(build.rulesSource(env.rules) + "; return VGRules;")();
assert(VGRules.isChecklist({ id: "Systems/Kiosk/Guides/Swap a printer.md", tags: [] }), "a guide by its folder");
assert(VGRules.isChecklist({ id: "Systems/Kiosk/Reflective Config Test Checklist.md", tags: [] }), "a checklist by its name");
assert(VGRules.isChecklist({ id: "Notes/Restart order.md", tags: ["type/sop"] }), "a procedure by its tag");
assert(!VGRules.isChecklist({ id: "Daily/2026/12-December/Journal/2026-12-07.md", tags: ["type/daily"] }), "a journal's tasks are todos");
assert(!VGRules.isChecklist({ id: "Systems/Kiosk/User Stories/Kiosk identity.md", tags: ["type/user-story"] }), "a user story's tasks are todos");
console.log("ok - checklists in guides are not todos");
