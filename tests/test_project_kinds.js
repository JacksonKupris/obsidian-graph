#!/usr/bin/env node
// Plans, tasks and epics are projects too (Jackson, 2026-12-14): HQ's Projects page lists them.
const assert = require("assert"), env = require("./env"), build = require("../build");
const VGRules = new Function(build.rulesSource(env.rules) + "; return VGRules;")();
for (const type of ["project", "scope-of-work", "user-story", "plan", "task", "epic"]) assert(VGRules.projectType({ type }), type + " is a project kind");
assert(!VGRules.projectType({ type: "guide" }), "a guide is not");
console.log("ok - plans, tasks and epics are projects");
