#!/usr/bin/env node
// kit.steady waits until a page value has stopped changing, so a test needs no fixed pause. It must not return early
// while the value still moves or before the page can answer, and must fail when the value never holds still.
//   node tests/test_steady.js        exit 0 = pass
const { steady, checks, finish } = require("./kit");
const { fails, that } = checks();
const page = values => { let i = 0; return { reads: () => i, ev: async () => { const v = values(i++, Date.now() - t0); if (v instanceof Error) throw v; return v; } }; };
let t0 = 0;
(async () => {
  t0 = Date.now();
  const moving = page((i, ms) => (ms < 400 ? i : "end"));
  that("it returns the value the page ended on", await steady(moving, "x") === "end");
  that("it waited for the movement to finish", Date.now() - t0 >= 400, Date.now() - t0 + " ms");
  that("a finished value is not waited on for long", Date.now() - t0 < 1500, Date.now() - t0 + " ms");
  t0 = Date.now();
  const late = page((i, ms) => (ms < 300 ? new Error("not there yet") : "ready"));
  that("a page that can't answer yet is waited for", await steady(late, "x") === "ready");
  t0 = Date.now();
  const empty = page((i, ms) => (ms < 300 ? null : "ready"));
  that("an empty answer is not a settled one", await steady(empty, "x") === "ready");
  t0 = Date.now();
  const slow = page((i, ms) => (ms < 11000 ? i : "end"));
  that("a slow computer is given the time to settle", await steady(slow, "x").catch(e => e.message) === "end");
  t0 = Date.now();
  let said = "";
  try { await steady(page(i => i), "x", { limit: 600 }); } catch (e) { said = e.message; }
  that("a value that never holds still fails, naming what was read", /still changing/.test(said) && said.includes("x"), said);
  finish(fails, "steady waits for the page and no longer", "steady");
})();
