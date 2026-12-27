#!/usr/bin/env node
// The wait for a settled layout: it lasts as long as the movement is dying down, and fails a layout that is stuck.
//   node tests/test_settled.js        exit 0 = pass
const { checks, finish, settled } = require("./kit");
(async () => {
  const { fails, ok } = checks();
  const moving = alphaAt => { let i = 0; return { ev: async () => alphaAt(i++) }; };
  const quick = { every: 1, patience: 5, most: 100 };
  ok(await settled(moving(i => 1 - i * 0.02), quick), "a slow layout that keeps dying down was given up on");
  ok(!await settled(moving(() => 0.5), quick), "a stuck layout passed as settled");
  ok(!await settled(moving(i => 1 / (i + 1)), quick), "a layout still moving at the hard limit passed as settled");
  finish(fails, "the wait for a settled layout follows its progress", "settled");
})();
