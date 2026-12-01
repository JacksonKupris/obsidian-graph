#!/usr/bin/env node
// Have these exact files already passed? After a merge, main often holds just what the pull request's run tested; then
// test.yml skips its test jobs and goes on to release. Any doubt (no pull request, an error) means the tests run.
//   node scripts/ci_seen.js    in GitHub Actions: writes same=true|false to $GITHUB_OUTPUT
const fs = require("fs"), { spawnSync } = require("child_process");

// the one rule. event: what started the run; tree: the files of the commit being run; pr: { number, headTree, passed } | null
function seen({ event, tree, pr }) {
  const no = why => ({ same: false, why });
  if (event !== "push") return no("only a push to main can reuse a pull request's result");
  if (!pr) return no("no merged pull request made this commit");
  if (!tree || tree !== pr.headTree) return no(`the files differ from #${pr.number}'s (main had moved on)`);
  if (!pr.passed) return no(`#${pr.number}'s test run did not pass`);
  return { same: true, why: `the files are the ones #${pr.number}'s run passed` };
}

function api(url) {
  const r = spawnSync("gh", ["api", url], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`GitHub didn't answer for ${url}: ${(r.stderr || (r.error && r.error.message) || "").trim()}`);
  return JSON.parse(r.stdout);
}

function look(repo, sha) {
  const tree = c => api(`repos/${repo}/git/commits/${c}`).tree.sha;
  const found = api(`repos/${repo}/commits/${sha}/pulls`).find(p => p.merged_at && p.merge_commit_sha === sha);
  if (!found) return { tree: tree(sha), pr: null };
  const runs = api(`repos/${repo}/actions/workflows/test.yml/runs?event=pull_request&head_sha=${found.head.sha}`).workflow_runs;
  // newest first: only the latest run of those files counts
  return { tree: tree(sha), pr: { number: found.number, headTree: tree(found.head.sha), passed: !!runs.length && runs[0].conclusion === "success" } };
}

if (require.main === module) {
  const { GITHUB_EVENT_NAME: event, GITHUB_REPOSITORY: repo, GITHUB_SHA: sha, GITHUB_OUTPUT: out } = process.env;
  let r;
  try { r = seen({ event, ...(event === "push" ? look(repo, sha) : {}) }); }
  catch (e) { r = { same: false, why: e.message }; }
  console.log(`${r.same ? "Not testing again" : "Testing"}: ${r.why}`);
  if (out) fs.appendFileSync(out, `same=${r.same}\n`);
}

module.exports = { seen };
