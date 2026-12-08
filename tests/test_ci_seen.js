#!/usr/bin/env node
// A merge whose files are exactly what passed on its pull request isn't tested again (scripts/ci_seen.js); anything less
// certain runs the tests. And test.yml is wired so skipping them still releases.
const assert = require("assert"), fs = require("fs"), path = require("path");
const { seen } = require("../scripts/ci_seen");

const pr = { number: 7, headTree: "aaa", passed: true };
assert.strictEqual(seen({ event: "push", tree: "aaa", pr }).same, true, "the same files, passed on the pull request");
for (const [what, input] of [
  ["main moved on, so the merged files differ", { event: "push", tree: "bbb", pr }],
  ["the pull request's run did not pass", { event: "push", tree: "aaa", pr: { ...pr, passed: false } }],
  ["no pull request (pushed by hand)", { event: "push", tree: "aaa", pr: null }],
  ["no tree to compare", { event: "push", tree: "", pr: { ...pr, headTree: "" } }],
  ["a pull request's own run", { event: "pull_request", tree: "aaa", pr }],
]) { const r = seen(input); assert.strictEqual(r.same, false, what); assert.ok(r.why, what + ": says why"); }

const yml = fs.readFileSync(path.join(__dirname, "../.github/workflows/test.yml"), "utf8").replace(/\r\n/g, "\n");
const job = name => { const m = new RegExp(`\\n  ${name}:\\n((?:    .*\\n|\\n|  #.*\\n)*)`).exec(yml); assert.ok(m, `test.yml has a "${name}" job`); return m[1]; };
assert.match(job("seen"), /node scripts\/ci_seen\.js/);
assert.match(job("test"), /needs: seen\n/);
assert.match(job("test"), /if: .*!cancelled\(\).*needs\.seen\.outputs\.same != 'true'/, "a broken check still runs the tests");
assert.match(job("tests"), /needs: \[seen, test, views\]/);
assert.match(job("views"), /needs: seen\n/);
assert.match(job("views"), /if: .*!cancelled\(\).*needs\.seen\.outputs\.same != 'true'/, "a broken check still runs the graphs' tests");
assert.match(job("tests"), /success-success/, "both sets of tests must pass");
// every part of the graphs' tests is run
const parts = /views:\n(?:.*\n)*?\s+shard: \[([\d, ]+)\](?:.*\n)*?.*views\/tests\/run\.js .*--shard=\$\{\{ matrix\.shard \}\}\/(\d+)/.exec(yml);
assert.deepStrictEqual(parts && parts[1].split(",").map(Number), Array.from({ length: Number(parts && parts[2]) }, (_, i) => i + 1), "the graphs' shards are 1..n");
assert.match(job("tests"), /skipped-true/, "skipped tests count as passed only when the files were seen");
assert.match(job("release"), /!cancelled\(\).*needs\.tests\.result == 'success'/, "a skipped job upstream must not skip the release");
const shards = /shard: \[([\d, ]+)\]/.exec(yml)[1].split(",").map(Number), of = /--shard=\$\{\{ matrix\.shard \}\}\/(\d+)/.exec(yml)[1];
assert.deepStrictEqual(shards, Array.from({ length: Number(of) }, (_, i) => i + 1), "every part of the split is run");
console.log("ok - ci seen: only identical, passed files skip the tests, and they still release");
