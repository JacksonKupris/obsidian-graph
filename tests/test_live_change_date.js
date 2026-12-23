#!/usr/bin/env node
// A note's age and the date it is counted from always change together: the phone read "8d unchanged · since Oct 24"
// (2026-12-23), because the live update set the age from this device's own record and left the analysis's date.
const { checks, finish } = require("./kit"), env = require("./env"), stub = require("./plugin_stub");
const { fails, ok: check } = checks();
const { TFile, liveMerge, CONTENT } = stub.load(env.rules), app = stub.fakeVault(env.dir(), TFile), data = env.data();
const dayAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const [logged, reviewed] = data.nodes.filter(n => !n.ghost && !n.person && !n.moc && app.vault.getAbstractFileByPath(n.id) instanceof TFile);
Object.assign(logged, { edited: dayAgo(60), age: 60 }); Object.assign(reviewed, { edited: dayAgo(3), age: 3 });
CONTENT.log[logged.id] = { since: dayAgo(8) };
// a review older than the last edit the analysis knows does not make the note older
const real = app.metadataCache.getFileCache.bind(app.metadataCache);
app.metadataCache.getFileCache = f => { const c = real(f) || {}; return f.path === reviewed.id ? { ...c, frontmatter: { ...c.frontmatter, reviewed: dayAgo(40) } } : c; };
liveMerge(app, data, Date.now());
check(logged.age === 8 && logged.edited === dayAgo(8), `the date moves with the age: ${logged.age} days, since ${logged.edited} (want 8, ${dayAgo(8)})`);
check(reviewed.age === 3 && reviewed.edited === dayAgo(3), `an old review keeps the later edit: ${reviewed.age} days, since ${reviewed.edited} (want 3, ${dayAgo(3)})`);
finish(fails, "A note's age and its date change together", "live change date");
