// Every planted fault in can_fail.js still finds the line it breaks. can_fail takes minutes and isn't run by CI, so without
// this a change to that line leaves its test unproven and nothing says so.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { checks } from "./kit.js";

const { ok, done } = checks("anchors"), dir = path.dirname(fileURLToPath(import.meta.url));
const r = spawnSync(process.execPath, [path.join(dir, "can_fail.js"), "--anchors"], { encoding: "utf8" });
ok(r.status === 0, (r.stdout || r.stderr).trim());
{ const none = spawnSync(process.execPath, [path.join(dir, "can_fail.js"), "no such test"], { encoding: "utf8" });
  ok(none.status === 1 && /nothing was proven/.test(none.stdout), `a name that matches no planted fault is a failure, not a pass: ${none.stdout.trim().slice(0, 120)}`); }
done();
