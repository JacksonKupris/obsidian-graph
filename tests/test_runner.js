// The runner itself: files really run side by side, a failure or a silent file fails the run, and the parts GitHub runs
// side by side (--shard) hold every test file exactly once, so splitting the suite can't drop a test.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { checks } from "./kit.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const { ok, same, done } = checks("the test runner");
const run = (...a) => spawnSync(process.execPath, [path.join(here, "run.js"), ...a], { encoding: "utf8", timeout: 120000 });
const lines = s => s.split(/\r?\n/).filter(Boolean);

const all = fs.readdirSync(here).filter(f => /^test_.*\.js$/.test(f)).sort();
same("--list names every test file", lines(run("--list").stdout), all);
const parts = [1, 2, 3, 4].map(i => lines(run("--list", `--shard=${i}/4`).stdout));
same("four shards together hold every file once", parts.flat().sort(), all);
ok(parts.every(p => p.length), "no shard is empty");
for (const bad of ["--shard=5/4", "--shard=0/4", "--jobs=0", "--jobs=x", "--nonsense"]) ok(run(bad).status !== 0, `${bad} is refused`);

// the parts are even by time: one slow file gets a part to itself, and --times reads the seconds back from a run's log
const timed = fs.mkdtempSync(path.join(os.tmpdir(), "vgv-times-"));
try {
  for (const f of "abcde") fs.writeFileSync(path.join(timed, `test_${f}.js`), `console.log("ok - ${f}");`);
  const log = path.join(timed, "run.log"), shardOf = i => lines(run(`--dir=${timed}`, "--list", `--shard=${i}/2`).stdout);
  fs.writeFileSync(log, "x time test_c.js 100.5\ntime test_a.js 1\ntime test_b.js 2\n2026 time test_d.js 3\ntime test_gone.js 9\n");
  same("--times writes the file", run(`--dir=${timed}`, `--times=${log}`).status, 0);
  same("only files that exist are kept", JSON.parse(fs.readFileSync(path.join(timed, "times.json"), "utf8")), { "test_a.js": 1, "test_b.js": 2, "test_c.js": 100.5, "test_d.js": 3 });
  same("the slow file has a part to itself", [shardOf(1), shardOf(2)], [["test_c.js"], ["test_a.js", "test_b.js", "test_d.js", "test_e.js"]]);
  ok(/^time test_a\.js \d/m.test(run(`--dir=${timed}`).stdout), "a run says how long each file took");
  fs.writeFileSync(log, "nothing here");
  ok(run(`--dir=${timed}`, `--times=${log}`).status !== 0, "a log with no times is refused");
} finally { fs.rmSync(timed, { recursive: true, force: true }); }

// made-up tests in a folder of their own: two that each wait for the other pass only if they run at the same time
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vgv-runner-"));
const meet = (me, other) => `const fs = require("fs"), at = n => require("path").join(__dirname, n);
fs.writeFileSync(at("${me}.here"), "");
const end = Date.now() + 15000;
(function look() { if (fs.existsSync(at("${other}.here"))) console.log("ok - ${me} met ${other}"); else if (Date.now() < end) setTimeout(look, 50); else { console.log("FAIL - ${me} ran alone"); process.exit(1); } })();
`;
try {
  fs.writeFileSync(path.join(dir, "test_a.js"), meet("a", "b"));
  fs.writeFileSync(path.join(dir, "test_b.js"), meet("b", "a"));
  const two = run(`--dir=${dir}`, "--jobs=2");
  same("two files run side by side", two.status, 0);
  ok(/2 of 2 test files passed/.test(two.stdout), "both are counted: " + lines(two.stdout).pop());

  fs.writeFileSync(path.join(dir, "test_c.js"), `console.log("FAIL - c broke"); process.exit(1);`);
  fs.writeFileSync(path.join(dir, "test_d.js"), `console.log("nothing to say");`);
  fs.writeFileSync(path.join(dir, "test_e.js"), `process.exit(3);`);
  const bad = run(`--dir=${dir}`, "--jobs=3");
  same("a failing file fails the run", bad.status, 1);
  ok(/3 of 5 test files failed/.test(bad.stdout), "all three bad files are counted: " + lines(bad.stdout).pop());
  ok(/FAIL - c broke/.test(bad.stdout), "a failing file's own lines are shown");
  ok(/FAIL - test_d\.js printed no result/.test(bad.stdout), "a silent file is a failure");
  ok(/FAIL - test_e\.js ended with code 3/.test(bad.stdout), "a crash is named");
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
done();
