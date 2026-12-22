// The courtyard model of the vault under test (the sample vault, or --vault [dir]), through the plugin's real rulebook and
// actions, for the courtyard scripts (courtyard_sheet.js, courtyard_picture.js). One copy of how they load it.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export async function vaultModel() {
  const env = require(path.join(ROOT, "tests", "env.js")), build = require(path.join(ROOT, "build.js"));
  const { courtyardModel } = await import("../src/courtyard/model.js"), { vaultGraphHost } = await import("../src/courtyard/host.js");
  const R = new Function(`${build.rulesSource(env.rules)}\n${fs.readFileSync(path.join(ROOT, "src", "core", "actions.js"), "utf8")}; return { VGRules, VGActions };`)();
  const data = { ...env.data(), hq: env.hqData() }, rules = env.rules.courtyard ? env.rules : { ...env.rules, courtyard: build.loadRules().courtyard };
  if (!env.rules.courtyard) console.log("(the vault's rules have no courtyard block yet: its buildings use the one in config/rules.json)");
  return courtyardModel({ data, rules, host: vaultGraphHost({ ...R, data }) });
}
