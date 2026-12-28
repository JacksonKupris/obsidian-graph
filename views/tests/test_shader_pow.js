// A shader's pow() of a negative number is undefined: a real graphics card answers "not a number", and the glow pass
// spreads that over the whole picture (the Food web drew nothing in Obsidian, 0.6.510). The test browser draws in software,
// which forgives it, so no picture test can see it. Every pow() in a shader therefore says its base cannot be negative:
// max(x, 0.0), abs(x), clamp(x, 0.0, hi), or a positive number.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checks } from "./kit.js";

const { ok, done } = checks("shader_pow"), src = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src");

// the arguments of the call whose "(" is at `open`
function args(text, open) {
  const out = []; let depth = 0, from = open + 1;
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (c === "(") depth++;
    else if (c === ")") { if (--depth === 0) { out.push(text.slice(from, i)); break; } }
    else if (c === "," && depth === 1) { out.push(text.slice(from, i)); from = i + 1; }
  }
  return out.map(a => a.trim());
}
// is `a` one call to `name`, with nothing before or after it
function call(a, name) {
  if (!a.startsWith(name + "(")) return null;
  let depth = 0;
  for (let i = name.length; i < a.length; i++) {
    if (a[i] === "(") depth++;
    else if (a[i] === ")" && --depth === 0) return i === a.length - 1 ? args(a, name.length) : null;
  }
  return null;
}
const number = a => /^\d+(\.\d*)?$/.test(a);
const safe = a => number(a) || !!call(a, "abs") || !!(call(a, "max") || []).some(number) || number((call(a, "clamp") || [])[1] || "");

// the rule itself can fail
for (const bad of ["1.0 - x", "abs(x) - 1.0", "max(x, y)", "clamp(x, -1.0, 1.0)", "uv.y"]) ok(!safe(bad), `"${bad}" can be negative and passed`);
for (const good of ["2.1", "abs(2.0 * u - 1.0)", "max(1.0 - x, 0.0)", "clamp(x, 0.0, 1.0)"]) ok(safe(good), `"${good}" cannot be negative and was refused`);

let seen = 0;
for (const file of fs.readdirSync(src, { recursive: true }).filter(f => f.endsWith(".js"))) {
  const text = fs.readFileSync(path.join(src, file), "utf8");
  for (const m of text.matchAll(/(?<![\w.])pow\(/g)) {
    const [base] = args(text, m.index + 3), line = text.slice(0, m.index).split("\n").length;
    seen++;
    ok(safe(base), `${file.replaceAll("\\", "/")}:${line} pow(${base}, …) can get a negative number`);
  }
}
ok(seen > 10, `found only ${seen} shader pow() calls: the search is broken`);
done();
