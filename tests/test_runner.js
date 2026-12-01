#!/usr/bin/env node
// The runner itself: steps really run side by side, a failure or a crash fails the run, and the parts GitHub runs
// side by side (--shard) are filled by how long each step takes (times.json). test_shards.js checks none is dropped.
const fs = require("fs"), os = require("os"), path = require("path"), { spawnSync } = require("child_process");
const { checks, finish } = require("./kit");
const { fails, check, ok } = checks();
const run = (...a) => spawnSync(process.execPath, [path.join(__dirname, "run.js"), ...a], { encoding: "utf8", timeout: 120000 });
const lines = s => String(s || "").split("\n").map(l => l.trim()).filter(Boolean);
for (const bad of ["--shard=5/4", "--shard=0/4", "--jobs=0", "--jobs=x"]) ok(run("--list", bad).status !== 0, `${bad} is refused`);

// parts are even by time: one slow step gets a part to itself, and --times reads the seconds back from a run's log
const timed = fs.mkdtempSync(path.join(os.tmpdir(), "vg-times-"));
try {
  for (const f of "abcde") fs.writeFileSync(path.join(timed, `test_${f}.js`), `console.log("ok - ${f}");`);
  const log = path.join(timed, "run.log"), part = i => lines(run(`--dir=${timed}`, "--list", `--shard=${i}/2`).stdout);
  fs.writeFileSync(log, "x time test_c.js 100.5\ntime test_a.js 1\ntime test_b.js 2\n2026 time test_d.js 3\ntime test_gone.js 9\n");
  check("--times writes the file", run(`--dir=${timed}`, `--times=${log}`).status, 0);
  const saved = path.join(timed, "times.json");
  check("only steps that exist are kept", fs.existsSync(saved) && JSON.parse(fs.readFileSync(saved, "utf8")), { "test_a.js": 1, "test_b.js": 2, "test_c.js": 100.5, "test_d.js": 3 });
  check("the slow step has a part to itself", [part(1), part(2)], [["test_c.js"], ["test_a.js", "test_b.js", "test_d.js", "test_e.js"]]);
  ok(/time test_a\.js \d/.test(run(`--dir=${timed}`, "--verbose").stdout), "a run says how long each step took");
  fs.writeFileSync(log, "nothing here");
  ok(run(`--dir=${timed}`, `--times=${log}`).status !== 0, "a log with no times is refused");
} finally { fs.rmSync(timed, { recursive: true, force: true }); }

// made-up steps in a folder of their own: two that each wait for the other pass only if they run at the same time
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vg-runner-"));
const meet = (me, other) => `const fs = require("fs"), at = n => require("path").join(__dirname, n);
fs.writeFileSync(at("${me}.here"), "");
const end = Date.now() + 8000;
(function look() { if (fs.existsSync(at("${other}.here"))) console.log("ok - ${me} met ${other}"); else if (Date.now() < end) setTimeout(look, 50); else { console.log("FAIL - ${me} ran alone"); process.exit(1); } })();
`;
try {
  fs.writeFileSync(path.join(dir, "test_a.js"), meet("a", "b"));
  fs.writeFileSync(path.join(dir, "test_b.js"), meet("b", "a"));
  const two = run(`--dir=${dir}`, "--jobs=2");
  check("two steps run side by side", two.status, 0);
  ok(/ok - 2 passed/.test(two.stdout), "both are counted: " + lines(two.stdout).pop());
  for (const f of ["a.here", "b.here"]) fs.rmSync(path.join(dir, f), { force: true });
  check("one at a time they never both pass", run(`--dir=${dir}`, "--jobs=1").status, 1);

  fs.writeFileSync(path.join(dir, "test_c.js"), `console.log("FAIL - c broke"); process.exit(1);`);
  fs.writeFileSync(path.join(dir, "test_d.js"), `process.exit(3);`);
  const bad = run(`--dir=${dir}`, "--jobs=3");
  check("a failing step fails the run", bad.status, 1);
  ok(/2 of 4 failed/.test(bad.stdout), "both bad steps are counted: " + lines(bad.stdout).pop());
  ok(/c broke/.test(bad.stdout), "a failing step's own lines are shown");
  ok(/FAIL +test_d\.js/.test(bad.stdout), "a crash is named");
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
finish(fails, "the test runner runs steps side by side and fills parts by time", "the test runner");
