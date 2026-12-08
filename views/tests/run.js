// npm test: every tests/test_*.js, several side by side. Exits 1 if any fails. A skipped test is listed at the end.
//   node tests/run.js                 all of them
//   node tests/run.js --jobs=1        one after another (default: JOBS below)
//   node tests/run.js --shard=2/4     the second of four parts of about equal time (times.json), as GitHub runs them
//   node tests/run.js --times=<log>   rewrite times.json from a run's log (gh run view <id> --log > run.log)
//   node tests/run.js --list          the files that would run
//   node tests/run.js --dir=<folder>  the test files of another folder, without a build (test_runner.js)
// The library is built once, before the files that open the dev page. A file in ALONE changes what the others read, so it
// runs first, by itself.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

// writes dist/ (it builds the bundle and compares it with the committed one)
const ALONE = ["test_bundle_committed.js"];
// Each file with a page runs its own Chrome. Measured 2026-11-30 on 6 cores (18 files): 4 at a time 116 s, 6 112 s, 8 127 s
// with a timing check failing, so no more than 4.
const JOBS = Math.max(1, Math.min(4, Math.floor(os.availableParallelism() / 2)));

const here = path.dirname(fileURLToPath(import.meta.url));
const stop = msg => { console.error(msg); process.exit(1); };
let jobs = JOBS, shard = [1, 1], list = false, dir = null, log = null;
for (const a of process.argv.slice(2)) {
  const [name, value = ""] = a.split(/=(.*)/);
  if (name === "--list" && !value) list = true;
  else if (name === "--jobs" && /^[1-9]\d*$/.test(value)) jobs = Number(value);
  else if (name === "--shard" && /^[1-9]\d*\/[1-9]\d*$/.test(value) && Number(value.split("/")[0]) <= Number(value.split("/")[1])) shard = value.split("/").map(Number);
  else if (name === "--dir" && value) dir = path.resolve(value);
  else if (name === "--times" && value) log = path.resolve(value);
  else stop(`"${a}" isn't understood. Use --jobs=<n>, --shard=<part>/<parts>, --list, --times=<log> or --dir=<folder>.`);
}
const from = dir || here;
const every = fs.readdirSync(from).filter(f => /^test_.*\.js$/.test(f)).sort();
// seconds each file took on GitHub; a file not in it counts as a middling one
const TIMES = path.join(from, "times.json");
if (log) {
  const seen = {};
  for (const [, f, s] of fs.readFileSync(log, "utf8").matchAll(/\btime (test_\w+\.js) (\d+(?:\.\d+)?)/g)) if (every.includes(f)) seen[f] = Number(s);
  if (!Object.keys(seen).length) stop(`No "time test_<name>.js <seconds>" lines in ${log}.`);
  fs.writeFileSync(TIMES, JSON.stringify(Object.fromEntries(Object.entries(seen).sort()), null, 1) + "\n");
  console.log(`${Object.keys(seen).length} of ${every.length} files timed in ${TIMES}`);
  process.exit(0);
}
const times = fs.existsSync(TIMES) ? JSON.parse(fs.readFileSync(TIMES, "utf8")) : {};
const known = Object.values(times).sort((a, b) => a - b), middle = known[known.length >> 1] || 1;
const weight = f => times[f] ?? middle;
// slowest first, each into the part with the least so far
const parts = Array.from({ length: shard[1] }, () => ({ total: 0, files: [] }));
for (const f of [...every].sort((a, b) => weight(b) - weight(a) || (a < b ? -1 : 1))) {
  const p = parts.reduce((best, q) => (q.total < best.total ? q : best));
  p.total += weight(f);
  p.files.push(f);
}
const files = parts[shard[0] - 1].files.sort();
if (list) { console.log(files.join("\n")); process.exit(0); }
if (Number(process.versions.node.split(".")[0]) < 22) stop(`Node 22 or newer is needed (this is ${process.versions.node}).`);
if (!dir && !fs.existsSync(path.join(here, "..", "..", "node_modules", "three"))) stop("Dependencies are missing: run `npm install` at the top of the repository first.");
if (!files.length) stop(`No tests found in ${from}.`);

let failed = 0;
const skipped = [];
const one = (f, env) => new Promise(done => {
  let out = "", error = null;
  const began = Date.now();
  const p = spawn(process.execPath, [path.join(from, f)], { env });
  p.stdout.setEncoding("utf8").on("data", d => out += d);
  p.stderr.setEncoding("utf8").on("data", d => out += d);
  p.on("error", e => error = e);
  p.on("close", code => {
    process.stdout.write(out);
    console.log(`time ${f} ${((Date.now() - began) / 1000).toFixed(1)}`);
    if (code !== 0) { failed++; if (!/^FAIL/m.test(out)) console.log(`FAIL - ${f} ended with code ${code}${error ? ": " + error.message : ""}`); }
    else if (/^SKIPPED/m.test(out)) skipped.push(f);
    else if (!/^ok - /m.test(out)) { failed++; console.log(`FAIL - ${f} printed no result`); }
    done();
  });
});

// a leftover VGV_BUILT would stop the files that must build from doing it
const own = { ...process.env };
delete own.VGV_BUILT;
const alone = files.filter(f => ALONE.includes(f)), together = files.filter(f => !ALONE.includes(f));
for (const f of alone) await one(f, own);
const env = { ...own };
if (!dir) {
  try { await (await import("../build.js")).build(); } catch (e) { stop(`The library didn't build: ${e.message}`); }
  env.VGV_BUILT = "1";
}
await Promise.all(Array.from({ length: Math.min(jobs, together.length) }, async () => { while (together.length) await one(together.shift(), env); }));

console.log(failed ? `\n${failed} of ${files.length} test files failed.` : `\n${files.length - skipped.length} of ${files.length} test files passed${skipped.length ? `, ${skipped.length} skipped (${skipped.sort().join(", ")})` : ""}.`);
process.exit(failed ? 1 : 0);
