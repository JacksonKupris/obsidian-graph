#!/usr/bin/env node
// Regroups a style sheet by component: each rule goes to the first group whose words its selector names, keeping the
// original order inside a group, and each comment stays with the rule after it. Anything that only applies at phone or
// narrow width (is-narrow, is-mobile, @media, @container) goes last, in its original order, so it still wins.
//
//   node scripts/css_regroup.js src/hq/hq.css            prints the counts per group
//   node scripts/css_regroup.js src/hq/hq.css --write    rewrites the file
//
// Prove it changed nothing with scripts/style_snapshot.js (save before, save after, diff).
const fs = require("fs");
const GROUPS = [
  ["Base: element defaults inside HQ", /^\.vg-hq (button|\*|:focus|h[1-6]|small)|^\.vg-hq\s*\{/],
  ["Page frame and scrolling", /vg-hq-(root|host|top|nav|main|side|toast|ghost|flyer|brand|systems|col|column|menu|page|box|hist|front|only|wide)\b|is-dragging|^\.vg-hq\.is-front\s*\{/],
  ["Header: title, scope, filters, tools, Customise", /vg-hq-(title|filters|tools|controls|weather|dayline|custom|labelled|picker|search|input)\b/],
  ["The lead item (Do this first, Unblock first)", /vg-hq-(lead|leadrow|focus|unblock)\b/],
  ["The task panel", /vg-hq-(panel|src|close|rest)\b/],
  ["Dialogs, Focus, Wrap up and the colour editor", /vg-hq-(dialog|card|colour\w*|session|end|focusmode|clock|wraplist|steps|choices|keys)\b/],
  ["Projects and Finished: stages, day strip, day list, week chart", /vg-hq-(stage|quiet|strip|dgroup|group|daylist|chart|week|past\w*|day\w*)\b/],
  ["News", /vg-hq-news\b/],
  ["Sections: headings, cards, columns, folds, empty states", /vg-hq-(sheet|h2|kick|badge|columns|cards|fold|empty|waitbox|needsbox|planbox|also|plan|then|zone)\b|ds-more/],
  ["Rows and buttons", /vg-hq-(item|a|b|text|tick|pill|chip|cancel|btn|link|acts|ic)\b|\.is-on\b/],
];
// written general first (frame, header, sections, rows), then the specific pieces, so a specific rule still wins a tie
const ORDER = [0, 1, 2, 8, 9, 3, 4, 5, 6, 7];
const NARROW = /is-narrow|is-mobile|^@media|^@container|is-snug/;

function blocks(css) {
  const out = []; let buf = "", depth = 0, lead = "";
  for (const line of css.split("\n")) {
    if (/^\/\* ==== .* ==== \*\/$/.test(line)) continue;   // a group heading from an earlier run: written again below
    if (!depth && !buf && (/^\s*$/.test(line) || /^\s*\/\*.*\*\/\s*$/.test(line) || (lead && !/\*\//.test(lead.split("\n").slice(-2)[0] || "x") && /^\s*\/\*/.test(lead) && !lead.includes("*/")))) {
      if (/^\s*$/.test(line)) continue;
      lead += line + "\n"; continue;
    }
    if (!depth && !buf && lead && !lead.includes("*/")) { lead += line + "\n"; continue; }   // inside a multi-line comment
    buf += line + "\n";
    for (const ch of line.replace(/\/\*.*?\*\//g, "").replace(/"[^"]*"/g, "")) { if (ch === "{") depth++; else if (ch === "}") depth--; }
    if (!depth) { out.push({ lead, text: buf, sel: buf.split("{")[0].trim() }); buf = ""; lead = ""; }
  }
  if (lead) out.push({ lead, text: "", sel: "" });
  return out;
}

const [file, flag] = process.argv.slice(2);
if (!file) { console.error("usage: node scripts/css_regroup.js <file.css> [--write]"); process.exit(2); }
const all = blocks(fs.readFileSync(file, "utf8"));
const head = [], groups = GROUPS.map(() => []), narrow = [], other = [];
all.forEach((b, i) => {
  if (i === 0 && !b.sel) return head.push(b);   // the file's own opening comment
  if (NARROW.test(b.sel)) return narrow.push(b);
  const g = GROUPS.findIndex(([, re]) => re.test(b.sel));
  (g < 0 ? other : groups[g]).push(b);
});
const section = (name, list) => (list.length ? `\n/* ==== ${name} ==== */\n` + list.map(b => b.lead + b.text).join("") : "");
const outText = head.map(b => b.lead).join("") + ORDER.map(i => section(GROUPS[i][0], groups[i])).join("") + section("Other", other) + section("Phone and narrow widths (last, so they win)", narrow);
console.log(ORDER.map(i => `${groups[i].length}\t${GROUPS[i][0]}`).concat([`${other.length}\tOther`, `${narrow.length}\tPhone and narrow`]).join("\n"));
if (flag === "--write") { fs.writeFileSync(file, outText.replace(/^\n+/, "")); console.log("written"); }
