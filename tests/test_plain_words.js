#!/usr/bin/env node
// Plain words everywhere people read them. Two parts:
// 1. The graph's legend and note tooltip (3D persona round, 0.6.242): "co-mentioned", "similar" and "Map of content"
//    were words only the author used. The legend names what a line means; a map note reads "Topic map".
// 2. Every string in the built plugin (HQ, settings, messages, the graph and its views), 2026-12-12: Jackson found the
//    wording "disjointed, uncanny valley, AI language that gives a feeling of a used car salesman". The phrases the
//    wording pass replaced, and the usual hype words, may not come back. Only string literals and template text are read
//    (acorn's tokenizer), so code comments and names don't count.
//   node tests/test_plain_words.js        exit 0 = pass
const fs = require("fs"), path = require("path");
const acorn = require("acorn");
const { checks, finish } = require("./kit");
const { fails, ok: check } = checks();
const src = fs.readFileSync(path.join(__dirname, "..", "src", "graph", "view", "30-interact.js"), "utf8");
check(/class="vg-lg-line is-gap"/.test(src), "the legend still has the gap line (the test can't fail without it)");
check(!/is-gap"><\/i>co-mentioned/.test(src), "legend says co-mentioned");
check(!/is-sim"><\/i>similar</.test(src), "legend says just similar");
check(!/`Map of content ·/.test(src), "note tooltip says Map of content");

// the phrases the 2026-12-12 pass replaced, each with the words that took its place
const REPLACED = [
  ["Unblock first", "Blocked"], ["Jump back in", "Recently opened"], ["Needs you", "To review"], ["Do this first", "Next task / Move to top"],
  ["A taller bar", "Each bar is the tasks finished that day"], ["usual weekday", "Weekday average over the last 4 weeks"],
  ["Pick for today", "Later"], ["Wrap up", "End of day"], ["Biggest gap", "Gap / Gaps"], ["went quiet", "no longer named in daily notes"],
  ["Went quiet", "No longer named in daily notes"], ["became active", "now named in daily notes"], ["light up what it misses", "show the notes it leaves out"],
  ["Light up missing", "Show missing"], ["Good morning", "To do"], ["Good afternoon", "To do"], ["Good evening", "To do"],
  ["Not for me", "Hide"], ["Today's three", "Today"], ["Next up", "Later"], ["Suggested next step", "Next step"],
  ["Notes that need you", "Notes to fix"], ["See the vault", "Whole vault"], ["Keystone at risk", "Relied on and stale"],
  ["Topics gone quiet", "Topics not mentioned lately"], ["topics gone quiet", "topics not mentioned lately"], ["by luck", "(cut)"], ["by accident", "(cut)"], ["never found again", "(cut)"],
  ["keep them current", "(cut)"], ["Read it on the site", "Open article"], ["All looked at", "No more to review"],
  ["Not moving any more", "Or change its stage"], ["It's finished", "Finished"], ["Drop it", "Drop"], ["you chose it", "chosen for today"],
  ["Find or do anything", "Search HQ"], ["normally automatic", "(cut)"], ["all clear", "no errors"], ["Capture what's next", "Add a task"],
  ["waiting on you", "to review"], ["you were last here", "your last visit"], ["gains most from", "on the Upkeep list"],
  ["Evidence from your dailies", "From your daily notes"], ["Strange pairs", "Unlinked topic pairs"], ["live project", "open project"],
  ["Finished, or forgotten", "(cut)"], ["most influential", "most connecting"], ["stay lit", "Highlights"], ["search, or jump", "Add a task or search"], ["co-orbital rings", "Stars and planets spaced out"], ["Bodies arranged", "Stars and planets spaced out"], ["add bodies from the dock", "Add a star from the bar below"], ["what you half remember", "(cut)"],
];
// hype and pep: never in the interface
const HYPE = /\b(magic(al)?|supercharge\w*|unlock(s|ed|ing)?|boost(s|ed|ing)?|seamless(ly)?|effortless(ly)?|blazing|powerful|delightful|awesome|amazing|game[- ]changer)\b/i;
// an exclamation mark ending a sentence of words (not "!==", "<!--", "!important" or a regex)
const SHOUT = /[a-z)]!(\s|$)/i;

const env = require("./env"), build = require("../build");
const out = build.buildPlugin(env.rules), mainJs = out["main.js"];
// "_about" values in the rules file are notes for whoever edits it, not interface text
const strings = [];
try {
  let about = false;
  for (const t of acorn.tokenizer(mainJs, { ecmaVersion: "latest", allowHashBang: true }))
    if (t.type.label === "string" || t.type.label === "template") { const s = String(t.value || ""); if (!about) strings.push(s); about = s === "_about"; }
} catch (e) { check(false, `main.js didn't tokenize: ${e.message}`); }
// the scan has to see the interface: these are on screen today
check(strings.length > 2000, `only ${strings.length} strings read from main.js (the test can't fail without them)`);
for (const seen of ["Recently opened", "To review", "End of day", "Weekday average over the last 4 weeks"])
  check(strings.some(s => s.includes(seen)), `"${seen}" isn't in main.js: the scan isn't reading the HQ strings`);

const hits = (test, list = strings) => list.filter(test);
for (const [old, now] of REPLACED) {
  const found = hits(s => s.includes(old));
  if (found.length) check(false, `"${old}" is back (it reads "${now}" now): ${JSON.stringify(found[0]).slice(0, 140)}`);
}
// prose only: a string with a space and a lowercase word, so CSS, selectors and keys aren't read as sentences
const prose = strings.filter(s => /\s/.test(s) && /[a-z]{3}/.test(s) && !/[{};]/.test(s.replace(/\$\{[^}]*\}/g, "")));
for (const s of hits(x => HYPE.test(x.replace(/<[^>]*>/g, " ")), prose)) check(false, `hype word "${HYPE.exec(s)[0]}" in: ${JSON.stringify(s).slice(0, 140)}`);
for (const s of hits(x => SHOUT.test(x.replace(/<[^>]*>/g, " ")), prose)) check(false, `an exclamation mark in: ${JSON.stringify(s).slice(0, 140)}`);
// one name for a journal or standup: "daily notes", never "dailies" or a bare "a daily" (2026-12-13)
const DAILY_NOUN = /\bdailies\b|\b(a|any|each|every|the|your|recent) daily\b(?! (notes?|standups?|journals?|mentions?|hunt|folder|plan)\b)/;
check(strings.some(s => s.includes("daily notes")), `"daily notes" isn't in main.js (the test can't fail without it)`);
for (const s of hits(x => DAILY_NOUN.test(x.replace(/<[^>]*>/g, " ")), prose)) check(false, `"${DAILY_NOUN.exec(s.replace(/<[^>]*>/g, " "))[0]}" reads "daily notes" now: ${JSON.stringify(s).slice(0, 140)}`);
// Graph views are named for what they show (2026-12-13): the themed names a colleague couldn't read stay gone as labels.
// Ids and saved keys ("blast", "adjacent", "modes") are unchanged, so only the words people read are checked.
// 28 reports became 7 on 2026-12-21: a merged or removed one is paired with the report its old name opens (LENS_MOVED).
const VIEW_RENAMED = [
  ["Blast radius", "Out of date"], ["Adjacent possible", "Topic pairs"], ["Notes in debt", "Stale notes others rest on"],
  ["Blind spots", "What's missing"], ["Topic river", "Your week"], ["Topic matrix", "Topic pairs"], ["Folder ring", "Topic pairs"],
  ["Map tree", "What's missing"], ["Write these next", "Notes to write"], ["Task survival", "Work in progress"],
  ["Control chart", "Work in progress"], ["Version drift", "Old version numbers"], ["Guide scan", "Find and replace"],
  ["Standup follow-through", "Work in progress"], ["Light cones", "Before and after a note"], ["Normal modes", "Natural splits"],
];
// one-word names are ordinary words elsewhere, so only a whole label equal to them counts
const VIEW_RENAMED_EXACT = [["Flow", "Work in progress"], ["Attention", "Your week"], ["Hierarchy", "Two-way links"]];
for (const [, now] of [...VIEW_RENAMED, ...VIEW_RENAMED_EXACT])
  check(strings.some(s => s === now), `the view name "${now}" isn't in main.js (the test can't fail without it)`);
// in any case ("Largest blast radius" in a heading counts); a method named in italics, as its source cites it, does not
const unCited = s => s.replace(/<i>[^<]*<\/i>/g, "").toLowerCase();
for (const [old, now] of VIEW_RENAMED) {
  const found = hits(s => unCited(s).includes(old.toLowerCase()));
  if (found.length) check(false, `the view name "${old}" is back (it reads "${now}" now): ${JSON.stringify(found[0]).slice(0, 140)}`);
}
for (const [old, now] of VIEW_RENAMED_EXACT)
  if (strings.some(s => s === old)) check(false, `"${old}" is a label again (the view reads "${now}" now)`);
const desc = JSON.parse(out["manifest.json"]).description;
check(!HYPE.test(desc) && !SHOUT.test(desc) && !REPLACED.some(([old]) => desc.includes(old)), `the plugin's description: ${desc}`);
finish(fails, "the legend, tooltip and every interface string use plain words", "interface words");
