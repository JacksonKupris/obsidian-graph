  // ---------------------------------------------------------------- lenses from other sciences
  // Each is a real method (src/core/science.js, held to known answers in tests/test_science.js); this part only draws what it returns,
  // and says what the method can't tell you.
  const sciNotes = () => nodes.filter(n => !special(n) && !n.ghost);
  let sciGraph = null, sciGraphFor = null;
  // the notes as a network: cached until the links change. Links are stored without a direction, so anything spreading goes both ways.
  function noteGraph() {
    if (sciGraph && sciGraphFor === linkGen) return sciGraph;
    const ids = sciNotes().map(n => n.id); sciGraphFor = linkGen;
    // a refresh hands over new link objects: keep the same graph unless a link really changed, so results worked out from it stay
    const g = VGScience.graphOf(ids, links.filter(l => l.kind === "link").map(l => [l.s.id, l.t.id]));
    return sciGraph = sciGraph && VGScience.graphKey(sciGraph) === VGScience.graphKey(g) ? sciGraph : g;
  }
  // which way each link points, from the host (Obsidian's index, less the links in generated sections: VGRules.writtenLinks). The graph
  // data stores links without a direction, so with no host (the test page) this is null and whatever needs direction says it doesn't have it.
  function linkOut() { const raw = opts.writtenLinks && opts.writtenLinks(); return raw && Object.keys(raw).length ? raw : null; }
  let sciDir = null, sciDirFor = null;
  // notes as a one-way network, only links the graph itself draws: [from, to] where from links to to
  function directedNotes() {
    if (sciDirFor === linkGen) return sciDir;
    const raw = linkOut(); sciDirFor = linkGen; if (!raw) return sciDir = null;
    const ids = sciNotes().map(n => n.id), pairs = []; for (const l of links) { if (l.kind !== "link") continue; const a = l.s.id, b = l.t.id, ab = raw[a] && raw[a][b], ba = raw[b] && raw[b][a]; if (ab) pairs.push([a, b]); if (ba) pairs.push([b, a]); }
    const d = VGScience.directedGraph(ids, pairs); return sciDir = sciDir && VGScience.graphKey(sciDir) === VGScience.graphKey(d) ? sciDir : d;
  }
  // a mistake travels the other way from a link: to the notes that link to the wrong one, which lean on it
  function spreadGraph() { const d = directedNotes(); if (!d) return noteGraph(); if (d.spread) return d.spread; return d.spread = VGScience.directedGraph(d.ids, d.edges.map(([a, b]) => [d.ids[b], d.ids[a]])); }
  const pct = (v, d = 0) => `${(v * 100).toFixed(d)}%`;
  const sciFacts = list => VGParts.cards(list.map(([value, label, hint, open]) => ({ value, label, hint, open })));
  // what a result means, under the thing it explains, in plain words: a tooltip isn't there on a phone
  const sciRead = VGParts.howTo;
  const lensAbout = (text, label = "About this data") => VGParts.more({ label, body: `<p>${text}</p>` });
  // a lens's list: a heading with its count, one short line, the first few rows and the rest behind a show more
  const lensSec = (title, rows, { count = rows.length, hint, lead = "", about, first = 5, word = "more", empty = "None.", next = [], cls } = {}) => VGParts.section({ title, count, hint, body: `${about ? lensAbout(about, "About this list") : ""}${lead}${rows.length ? VGParts.list(rows, { first, word, cls }) : `<p class="vg-muted vg-lens-note">${empty}</p>${nextButtons(next)}`}${count != null && count > rows.length ? `<p class="vg-muted vg-lens-note">The first ${rows.length} of ${count}.</p>` : ""}` });
  const noteLine = (id, sub, acts = "") => `<div class="vg-sugg">${noteRow(id, sub)}${acts ? `<span class="vg-sugg-acts">${acts}</span>` : ""}</div>`;
  const topicLine = (c, sub, acts = "") => `<div class="vg-sugg"><button class="vg-item" data-cl="${c}"><span class="vg-dot" style="background:${colorOf(c)}"></span><span class="vg-item-main"><span>${esc(clusterName(c))}</span>${sub ? `<span class="vg-item-sub">${sub}</span>` : ""}</span></button>${acts ? `<span class="vg-sugg-acts">${acts}</span>` : ""}</div>`;
  // what's behind a card: rows the lens already knows how to draw, wired like the lens's own (VGParts.wire's onOpen)
  const rowsDetail = (title, rows, word = "more") => () => ({ title, body: rows().length ? VGParts.list(rows(), { first: 8, word }) : `<p>None.</p>` });
  const taskRow = (r, extra = "") => VGParts.row({ title: VGRules.plainTask(r.text), sub: `${r.event ? "done after" : "open"} ${dayWords(r.t)} · since ${VGShared.shortDate(r.born)}${extra}`, open: r.path && opts.openNote ? r.path : null });
  const taskList = (list, word = "tasks") => list.length ? VGParts.list(list.map(r => taskRow(r)), { first: 8, word }) : `<p>None.</p>`;
  // one chart for all three: x and y in data units, series as lines (a stair for survival) with an optional band and tick marks
  // the rows under the plot (tick numbers, then the axis name) are spaced in em: chart text grows in a narrow panel
  // (fitChartText, 70-shell.js), and a gap in the chart's units would let the axis name sit on the numbers
  function sciChart(o) {
    const VW = 720, VH = 240, L = 44, R = 14, T = 12, B = 34, x0 = o.xmin || 0, x = v => L + (VW - L - R) * Math.min(1, (v - x0) / (o.xmax - x0)), y = v => VH - B - (VH - T - B) * Math.min(1, v / (o.ymax || 1));
    const path = pts => pts.map((p, i) => `${i ? "L" : "M"}${x(p[0]).toFixed(1)} ${y(p[1]).toFixed(1)}`).join("");
    const grid = (o.yticks || [0, 0.25, 0.5, 0.75, 1]).map(v => `<line class="vg-sci-grid" x1="${L}" x2="${VW - R}" y1="${y(v)}" y2="${y(v)}"/><text class="vg-rv-tick" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${esc(o.yfmt ? o.yfmt(v) : pct(v))}</text>`).join("");
    const xt = (o.xticks || []).map(v => `<text class="vg-rv-tick" x="${x(v)}" y="${VH - B}" dy="1.3em" text-anchor="middle">${esc(o.xfmt ? o.xfmt(v) : v)}</text>`).join("");
    const lines = o.series.map(s => `<path class="vg-sci-line ${s.cls || ""}" d="${path(s.pts)}"/>`).join("");
    return `<svg class="vg-sci-chart" viewBox="0 0 ${VW} ${VH}" role="img" aria-label="${esc(o.label)}">${grid}${xt}<text class="vg-rv-tick" x="${(L + VW - R) / 2}" y="${VH - B}" dy="2.7em" text-anchor="middle">${esc(o.xlabel || "")}</text>${lines}</svg>`;
  }

  // ---- How long a task stays open, the way a trial follows patients: a task still open is counted as unfinished so far, not ignored.
  // every journal's tasks: read from the vault by the plugin, else the history the page was built with (the phone app), else the carry-over window
  const taskJournals = async () => opts.taskHistory ? opts.taskHistory() : (DATA.journalHistory || (DATA.hq || {}).journals || []);
  // a page with no journals at all (built outside Obsidian without them) is different from a vault with few tasks, and says so
  const noTaskSource = () => !opts.taskHistory && !DATA.journalHistory && !((DATA.hq || {}).journals || []).length;
  const fewTasks = what => noTaskSource() ? "There are no journal tasks in this page." : `${what} needs journals with at least a few tasks.`;
  let survivalLives = null, lensCards = {};   // lensCards: what's behind the open lens's cards (VGParts.wire)
  const dayWords = d => d == null ? "not reached" : `${d} day${d === 1 ? "" : "s"}`;

  // ---- Flow: the task history as a queue. Little's law ties together what's open, how fast it arrives and how long it stays.
  let flowDays = 90;
  async function loadFlow() { if (!survivalLives) { const journals = await taskJournals(); survivalLives = VGScience.taskLives(journals, DATA.date || today()); } return renderFlow(); }
  function renderFlow() {
    const rows = (survivalLives || { rows: [] }).rows.map(r => ({ born: r.born, done: r.event ? r.done : null })); if (rows.length < 5) return emptyNext(fewTasks(LENSES.flowlens.name), "daily", "search") + followHtml();
    const F = VGScience.flow(rows, DATA.date || today(), flowDays), top = Math.max(1, F.cumIn[F.days], F.cumOut[F.days]), span = Math.ceil(top / 10) * 10 || 10, line = a => a.map((v, i) => [i, v]);
    const growing = F.net > 0, weeks = F.throughput > 0 ? F.openNow / F.throughput / 7 : null, lives = (survivalLives || { rows: [] }).rows, end = VGShared.utcNoon(DATA.date || today()), inWindow = d => d && end - VGShared.utcNoon(d) <= F.days * VGShared.DAY_MS;
    Object.assign(lensCards, { open: () => ({ title: "Open now", body: taskList(lives.filter(r => !r.event).sort((a, b) => b.t - a.t)) }), came: () => ({ title: `Written down in the last ${F.days} days`, body: taskList(lives.filter(r => inWindow(r.born)).sort((a, b) => b.born.localeCompare(a.born))) }), done: () => ({ title: `Finished in the last ${F.days} days`, body: taskList(lives.filter(r => r.event && inWindow(r.done)).sort((a, b) => b.done.localeCompare(a.done))) }) });
    return `${sciFacts([[String(F.openNow), "open now", "Tasks written down and not finished.", "open"], [`${(F.arrivals * 7).toFixed(1)}`, "new a week", `Tasks written down per week, over the last ${F.days} days.`, "came"], [`${(F.throughput * 7).toFixed(1)}`, "finished a week", "Tasks finished per week over the same days.", "done"], [weeks == null ? "never" : `${weeks.toFixed(0)} weeks`, "to clear what's open", "What's open today divided by how fast you finish, if nothing new came in. The open tasks are listed.", "open"]])}
      <p class="vg-sci-verdict"><b>${growing ? `The pile grew by ${F.net}` : F.net < 0 ? `The pile shrank by ${-F.net}` : "The pile held level"}</b> over the last ${F.days} days: ${F.cumIn[F.days]} tasks came in and ${F.cumOut[F.days]} finished.</p>
      ${sciChart({ label: "Tasks in and out over time", xmax: F.days, xticks: [0, Math.round(F.days / 3), Math.round(2 * F.days / 3), F.days], xfmt: v => (v === F.days ? "today" : `${F.days - v}d ago`), xlabel: "", ymax: span, yticks: [0, span / 2, span], yfmt: v => v.toFixed(0), series: [{ pts: line(F.cumIn), cls: "is-a" }, { pts: line(F.cumOut), cls: "is-b" }] })}
      <p class="vg-sci-key"><i class="is-a"></i>tasks written down, added up <i class="is-b"></i>tasks finished, added up</p>
      ${sciRead("A cumulative flow chart. The height of each line is a running total, and a steeper line means a faster rate. The gap between them is the new work still open from this period: a widening gap means work is arriving faster than it finishes.")}
      ${lensAbout(`On average ${F.L.toFixed(0)} tasks were open, each for about ${F.W.toFixed(0)} of these days. ${growing ? "While more arrives than leaves, tasks wait longer and longer. " : ""}Little's law: average open = tasks a day × average days open, counting tasks already open when the period began. ${F.L.toFixed(1)} = ${F.lambda.toFixed(2)} a day × ${F.W.toFixed(1)} days. It holds for any queue, so to shorten how long tasks wait you have to take on fewer or finish more. Tasks done with no date and cancelled tasks aren't counted, so the real finish rate is higher than this. A task counts once however many journals repeat it, and subtasks aren't counted, so Sweep in Vault HQ lists more.`)}
      ${agingHtml()}
      ${followHtml()}
      ${flowByArea()}`;
  }
  // ---- Two-way links: what blurs the Food web most. The softer side of each pair is the one to drop; if they're alike, the specific
  // note keeps its link up to the note more others link to. Obsidian's backlinks still show a dropped link's return.
  const twDropped = new Set(), upDone = new Set(); let twRows = [], upRows = [];
  async function twoWayHtml() {
    const g = directedNotes(), S = VGScience; if (!g) return "";   // needs Obsidian's link directions, which the page alone doesn't have
    // notes with no written link at all: a dated record and the inbox don't need one
    const written = linkOut() || {}, names = new Set(nodes.filter(n => !n.ghost).map(n => n.name)), noUp = sciNotes().filter(n => !VGRules.isRecord(n) && !n.id.startsWith(`${FOLDERS.inbox}/`) && !Object.keys(written[n.id] || {}).length && !upDone.has(n.id)), hasNote = nm => names.has(nm) || (opts.noteExists ? opts.noteExists(nm) : false);
    upRows = noUp.map(n => ({ n, up: VGRules.wayUp(n, hasNote) })).filter(r => r.up);
    const upHtml = !noUp.length ? "" : lensSec("No way up", upRows.slice(0, 40).map((r, i) => noteLine(r.n.id, `up to ${r.up.hub} · ${r.up.why}`, opts.setParents ? `<button class="vg-btn vg-btn-sm" data-upone="${i}">Add</button>` : "")), { count: noUp.length, word: "notes", empty: "No suggestion from their tag or folder.", hint: `Notes that link to nothing. A parent line gives each one a place; ${upRows.length} have a suggestion from their tag or folder.`, lead: upRows.length && opts.setParents ? `<div class="vg-row"><button class="vg-btn vg-btn-sm" data-upall>Add ${plural(upRows.length, "parent")}</button></div>` : "" });
    const pairs = S.twoWayPairs(g).filter(([a, b]) => !twDropped.has(`${g.ids[a]}|${g.ids[b]}`) && !twDropped.has(`${g.ids[b]}|${g.ids[a]}`)); if (!pairs.length) return upHtml;
    const how = opts.linkHow ? await opts.linkHow(pairs.flatMap(([a, b]) => [[g.ids[a], g.ids[b]], [g.ids[b], g.ids[a]]])) : [], at = new Map(how.map(h => [`${h.from}|${h.to}`, h])), inDeg = new Int32Array(g.n), rank = k => VGRules.LINK_KINDS.indexOf(k); g.edges.forEach(([, b]) => inDeg[b]++);
    const of = (a, b) => at.get(`${g.ids[a]}|${g.ids[b]}`) || { kind: "sentence" };
    const side = i => Object.keys(written[g.ids[i]] || {}).length;
    twRows = pairs.flatMap(([a, b]) => { const ha = of(a, b), hb = of(b, a), pick = VGRules.twoWayDrop({ kind: ha.kind, inDeg: inDeg[a], links: side(a) }, { kind: hb.kind, inDeg: inDeg[b], links: side(b) }); if (!pick) return []; const dropA = pick === "a", from = dropA ? a : b, to = dropA ? b : a, h = dropA ? ha : hb, keep = dropA ? hb : ha; return [{ from, to, id: g.ids[from], toId: g.ids[to], kind: h.kind, keepKind: keep.kind, line: h.line, text: h.text }]; }).sort((x, y) => (y.line != null) - (x.line != null) || rank(y.kind) - rank(x.kind));
    const can = twRows.filter(r => r.line != null), now = S.trophic(g.adj).incoherence, all = S.incoherenceWithout(g, twRows.map(r => [r.from, r.to]));
    const word = { sentence: "in a sentence", table: "in a table row", "links line": "in a line of links", list: "a list line", frontmatter: "in frontmatter", "see also": "in See Also" };
    return `${upHtml}
      ${lensSec("Pairs that link to each other", twRows.slice(0, 60).map((r, i) => noteLine(r.id, `links to ${esc(byId[r.toId].name)} ${word[r.kind]} · the other way is ${word[r.keepKind]}`, `${r.line != null && opts.dropLinkLines ? `<button class="vg-btn vg-btn-sm" data-twdrop="${i}">Drop</button>` : ""}${opts.openNote ? `<button class="vg-btn vg-btn-sm" data-twopen="${esc(r.id)}">Open</button>` : ""}`)), { count: twRows.length, word: "links", hint: "One side is usually enough, since Obsidian's backlinks still show the other. Each row is the side to drop.",
        lead: `${sciRead(`A note leans on what it links to. Two notes linking to each other say both lean on both, which is what blurs the Food web most. On a scale where 0 is every link running one way and 1 is no direction at all, your notes are at ${now.toFixed(2)}, and would be at ${all.toFixed(2)} with these gone. They don't need to reach 0: drop what adds nothing and keep what you use.`)}<div class="vg-row">${can.length && opts.dropLinkLines ? `<button class="vg-btn vg-btn-sm" data-twall>Drop all ${plural(can.length, "list line")}</button>` : ""}<button class="vg-btn vg-btn-sm" data-toview="foodweb">See the Food web</button></div>` })}`;
  }
  function upAdd(rows, e) {
    const done = VGActions.run({ label: () => "Add parent", title: () => rows.length === 1 ? rows[0].n.name : plural(rows.length, "note"), run: async () => { const n = await opts.setParents(rows.map(r => ({ path: r.n.id, hub: r.up.hub }))); rows.forEach(r => upDone.add(r.n.id)); return `Added ${plural(n, "parent")}`; }, undo: async () => { rows.forEach(r => upDone.delete(r.n.id)); } }, null, actionCtx(), e);
    return Promise.resolve(done).then(ok => { if (ok) refreshLens(); return ok; });
  }
  function twDrop(rows, e) {
    const done = VGActions.run({ label: () => "Drop", title: () => rows.length === 1 ? `${byId[rows[0].id].name} → ${byId[rows[0].toId].name}` : plural(rows.length, "list line"), run: async () => { const n = await opts.dropLinkLines(rows.map(r => ({ path: r.id, line: r.line, text: r.text }))); rows.forEach(r => twDropped.add(`${r.id}|${r.toId}`)); return `Dropped ${plural(n, "link")}`; }, undo: async () => { rows.forEach(r => twDropped.delete(`${r.id}|${r.toId}`)); } }, null, actionCtx(), e);
    return Promise.resolve(done).then(ok => { if (ok) refreshLens(); return ok; });
  }
  // Aging work in progress: which open tasks are already older than most tasks ever take
  function agingHtml() {
    const rows = (survivalLives || { rows: [] }).rows, L = VGScience.serviceLevel(rows, 0.85); if (rows.length < 20 || L.days == null) return "";
    const km = VGScience.kaplanMeier(rows), odds = r => ` · ${pct(VGScience.conditional(km, r.t, 30))} chance of finishing in the next 30 days`;
    return lensSec("Already unusually old", L.late.slice(0, 40).map(r => taskRow(r, odds(r))), { count: L.late.length, word: "tasks", empty: "No open task is past that.", hint: `85% of your tasks finish within ${dayWords(L.days)}.`, about: `${L.late.length ? `These ${plural(L.late.length, "open task")} are past that, so they've outlasted most of what you do: finish them, cancel them or give them a date. ` : ""}Aging work in progress (Vacanti 2015), on the Kaplan-Meier curve so tasks still open count. It says what's unusual for you, not what's unimportant.` });
  }
  // Where the pile is: each area's share of what's open against its share of what got finished. Areas come from the rules file (thread_areas).
  function flowByArea() {
    const B = VGScience.areaBalance((survivalLives || { rows: [] }).rows, DATA.date || today(), flowDays, t => VGRules.areaOfText(VGRules.plainTask(t))), rows = B.rows, O = B.open, D = B.done; if (rows.length < 2 || !O || !D) return "";
    const top = rows[0];
    return lensSec("Where the pile is", rows.map(r => `<div class="vg-sugg"><span class="vg-item-main"><span>${esc(r.area)}</span><span class="vg-item-sub">${r.open} open · ${r.done} finished${r.lq != null ? ` · ${r.lq.toFixed(2)}` : " · none finished"}</span></span></div>`), { word: "areas", about: `A location quotient, from regional economics: an area's share of open tasks against its share of what got finished in ${flowDays} days. 1 means in step. Above 1, it's piling up faster than you finish it${top.done ? `: ${top.area} holds ${pct(top.open / O)} of what's open and ${pct(top.done / D)} of what got finished` : `: ${top.area} has open tasks and nothing finished`}. Small counts move this a lot, so read the counts with it.` });
  }
  // ---- Debt: what a stale note costs goes up with what rests on it and with how long it's been left. For Out of date.
  function debtOf() {
    const g = spreadGraph(), notes = g.ids.map(id => byId[id]), rows = VGScience.debtRanks(g, notes.map(n => ({ age: n.age, stale: staleFor(n, Q.stale_days) }))).map(r => ({ ...r, n: notes[r.i] })), known = !!g.directed;
    if (!rows.length) return { rows, known, facts: "", read: "", about: "" };
    const total = rows.reduce((s, r) => s + r.cost, 0), c = VGScience.concentration(rows.map(r => r.cost)), five = rows.slice(0, 5).reduce((s, r) => s + r.cost, 0) / total;
    const costLine = r => noteLine(r.n.id, `${Math.round(r.cost)} note-years · ${(r.age / 365).toFixed(1)} years since an edit`);
    Object.assign(lensCards, { debt: rowsDetail("Stale notes others rest on", () => rows.map(costLine), "notes"), top5: rowsDetail("The five worst", () => rows.slice(0, 5).map(costLine), "notes") });
    return { rows, known, facts: `${sciFacts([[String(rows.length), "stale notes others rest on", `Stale notes (${Q.stale_days}+ days without an edit) that other notes rest on.`, "debt"], [Math.round(total).toLocaleString(), "note-years owed", "For each one, how much rests on it times the years it's been left, added up. The notes are listed, worst first.", "debt"], [pct(five), "held by the top 5", "How much of the debt the five worst notes hold. High means a few reviews would clear most of it.", "top5"], [c.effective.toFixed(0), "effective notes", "As concentrated as if this many notes held the debt equally. The notes are listed, worst first.", "debt"]])}`, read: "Debt here is a way of ranking, not a measure of money or of error: a note isn't wrong for being old. It says which old notes would cost most if they had gone out of date. Reviewing one clears all of its debt, so start at the top.", about: `Cost = how much rests on it × years since it was edited. A note linking to it directly counts 1, two links away a half, three a quarter, since through enough links nearly everything reaches everything. ${known ? "Resting on means linking to it. Links in Related sections and similar-meaning lines don't count: only links written into a note do." : "This page has no link direction, so links count both ways."}` };
  }
  // ---- Your week: Hill numbers on where your dailies went, then each topic week by week and month by month
  function lensAttention() { return `${spreadHtml()}${timelineHtml()}${topMonths()}`; }
  function spreadHtml() {
    const few = () => emptyNext(`${LENSES.attention.name} needs four weeks of daily notes that link or name your notes.`, "daily");
    const T = DATA.timeline; if (!T || T.weeks.length < 4) return needsAnalysis(LENSES.attention.name) || few();
    const cs = Object.entries(T.clusters).filter(([c]) => clusterById[c]), todayD = VGShared.utcNoon(DATA.date || today()), full = T.weeks.map((w, i) => i).filter(i => todayD - VGShared.utcNoon(T.weeks[i]) >= 6 * VGShared.DAY_MS), idx = full.slice(-26);
    const H = idx.map(i => ({ i, ...VGScience.hill(cs.map(([, v]) => v[i] || 0)), total: cs.reduce((s, [, v]) => s + (v[i] || 0), 0) })).filter(w => w.total >= 3); if (H.length < 4) return few();
    const now = H[H.length - 1], recent = H.slice(-4), past = H.slice(0, -4), avg = (a, k) => a.reduce((s, x) => s + x[k], 0) / (a.length || 1), top = cs.map(([c, v]) => [c, recent.reduce((s, w) => s + (v[w.i] || 0), 0)]).sort((a, b) => b[1] - a[1]), rT = top.reduce((s, x) => s + x[1], 0), ymax = Math.ceil(Math.max(...H.map(w => w.q1))) + 1;
    const shift = past.length ? avg(recent, "q1") - avg(past, "q1") : 0;
    Object.assign(lensCards, { topics: rowsDetail("Topics last week", () => cs.map(([c, v]) => [+c, v[now.i] || 0]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).map(([c, k]) => topicLine(c, plural(k, "daily note"))), "topics"), top: rowsDetail("The last 4 weeks, by topic", () => top.filter(x => x[1]).map(([c, k]) => topicLine(+c, plural(k, "daily note"))), "topics") });
    return `${sciFacts([[now.q1.toFixed(1), "topics last week", `As many as if your attention were split evenly between this many topics. ${now.q0} topics came up at all.`, "topics"], [avg(recent, "q1").toFixed(1), "over 4 weeks", past.length ? `The ${past.length} weeks before that averaged ${avg(past, "q1").toFixed(1)}.` : "Not enough earlier weeks to compare."], [now.q2.toFixed(1), "main topics", "The same measure counting only the big ones (inverse Simpson). Far below the number above means one or two topics took most of it.", "top"], [top[0] && rT ? pct(top[0][1] / rT) : "0%", top[0] ? clusterName(+top[0][0]) : "top topic", "Its share of the last 4 weeks.", "top"]])}
      <p class="vg-sci-verdict"><b>${Math.abs(shift) < 0.5 ? "Your attention is about as spread as it has been." : shift > 0 ? `You've been more spread lately: about ${shift.toFixed(1)} more topics a week.` : `You've been more focused lately: about ${(-shift).toFixed(1)} fewer topics a week.`}</b></p>
      ${sciChart({ label: "Effective number of topics per week", xmax: H.length - 1, xticks: H.map((_, i) => i).filter(i => i % 4 === (H.length - 1) % 4), xfmt: i => `${H.length - 1 - i}w`, xlabel: "weeks ago", ymax, yticks: [0, ymax / 2, ymax], yfmt: y => y.toFixed(0), series: [{ pts: H.map((w, i) => [i, w.q2]), cls: "is-b" }, { pts: H.map((w, i) => [i, w.q1]), cls: "is-a" }] })}
      <p class="vg-sci-key"><i class="is-a"></i>effective topics <i class="is-b"></i>main topics</p>
      ${sciRead("Ecologists measure diversity this way: not how many species a forest has, but how evenly they're shared. Five topics at 20% each count as 5. Five where one takes 96% count as barely over 1. Neither is better: a focused week and a spread week suit different work, so this tells you which you've had.")}
      ${lensAbout("Hill numbers (Hill 1973), order 1 and 2, on how often your daily notes link or name each topic. It reads what you wrote down, not the hours you spent, and a topic is one the analysis found, so a new topic counts from when it was named.")}`;
  }
  // ---- Version drift: what your notes say against what you run (the rules file's drift list). The scan reads every note, so a
  // redraw after a button press (again) uses the last one.
  let driftRows = null;
  async function driftHtml(again) {
    if (!opts.driftScan) return ""; if (!again || !driftRows) driftRows = await opts.driftScan();
    return driftRows.length ? lensSec("Old version numbers", driftRows.slice(0, 100).map(r => `<div class="vg-sugg">${hostRow(r.path, `${esc(r.name)}: you run ${esc(r.current)}, this says ${esc(r.found)} · ${esc(r.text.slice(0, 110))}`)}<span class="vg-sugg-acts">${hostOpen(r.path)}</span></div>`),
      { count: driftRows.length, word: "notes", hint: "Notes that name a version other than the one you run.", about: "Some are right: history, or an upgrade's starting point. The rest send someone to the wrong instructions. Dated records aren't checked, since they're meant to stay as written." }) : "";
  }
  // a row for a note the host named: the graph's own row when the graph holds it, its name when it doesn't. sub is HTML.
  const hostRow = (path, sub) => (byId[path] ? noteRow(path, sub) : `<span class="vg-item-main"><span>${esc(VGActions.nameOf(path))}</span><span class="vg-item-sub">${sub}</span></span>`);
  const hostOpen = path => (opts.openNote ? `<button class="vg-btn vg-btn-sm" data-twopen="${esc(path)}">Open</button>` : "");
  // ---- Guide scan (CRISPR): one piece of text, everywhere it occurs, and its repair. The host reads the notes
  // (opts.guideScan, opts.guidePreview) and writes the ticked cuts (opts.guideApply); VGScience does the matching and the
  // cutting. The guide, its last result and a preview are kept while the page is open, so going into a note and back shows
  // the same list. Presets are the rules file's guides; past repairs are the shared file's guideLog.
  const guideNow = { seq: "", after: "", to: "", folder: "", tag: "", mismatches: 0, word: true, where: [...VGScience.GUIDE_DEFAULT], result: null, busy: false, error: "", preview: null, ticked: new Set(), applied: null, log: null };
  const GUIDE_PLACES = { frontmatter: "Properties", task: "Tasks", body: "Text", code: "Code" };
  const guidePresets = () => (VGRules.RULES.guides || []).filter(p => p && p.seq);
  const guideScopeOf = G => ({ folder: G.folder.trim().replace(/^\/+|\/+$/g, ""), tag: G.tag.trim().replace(/^#/, "") });
  const guideScoped = s => (opts.guideScoped ? opts.guideScoped(s) : !!(s.folder || s.tag));
  const guideScopeText = s => (s.folder ? `in ${s.folder}` : s.tag ? `tagged #${s.tag}` : "in every note");
  const guideRepairText = to => (to ? `replace with “${esc(to)}”` : "take it out");
  let guideFolderList = null;
  const guideFolders = () => guideFolderList || (guideFolderList = [...new Set(DATA.nodes.filter(n => !n.ghost && n.id.includes("/")).flatMap(n => { const p = n.id.split("/").slice(0, -1); return p.map((_, i) => p.slice(0, i + 1).join("/")); }))].sort().slice(0, 400));
  // a changed line, cut around where it first differs, so a long line shows the change
  function guideDiff(c) {
    const a = c.before, b = c.after == null ? "" : c.after; let p = 0; while (p < a.length && p < b.length && a[p] === b[p]) p++;
    const from = Math.max(0, p - 40), cut = s => (from ? "…" : "") + s.slice(from, from + 150) + (s.length > from + 150 ? "…" : "");
    return `<div class="vg-guide-cut"><span class="vg-muted">${c.where === "body" ? "" : GUIDE_PLACES[c.where] + " · "}line ${c.line}</span><del>${esc(cut(a))}</del>${c.after == null ? `<span class="vg-muted">line removed</span>` : `<ins>${esc(cut(b))}</ins>`}</div>`;
  }
  function guidePreviewHtml() {
    const G = guideNow, P = G.preview; if (!P) return "";
    const head = `“${esc(P.guide.seq)}”, ${guideRepairText(P.repair.to)}, ${esc(guideScopeText(P.scope))}`;
    if (!P.notes.length) return `<div class="vg-empty">Nothing to cut: ${head}. ${plural(P.scanned, "note")} read.</div>`;
    const picked = P.notes.filter(n => G.ticked.has(n.path)), lines = picked.reduce((s, n) => s + n.cuts.length, 0);
    const rows = P.notes.map(n => `<div class="vg-guide-note"><div class="vg-sugg"><input type="checkbox" data-guide-tick="${esc(n.path)}" aria-label="Write this note" ${G.ticked.has(n.path) ? "checked" : ""}>${hostRow(n.path, plural(n.cuts.length, "line"))}<span class="vg-sugg-acts">${hostOpen(n.path)}</span></div>${n.cuts.slice(0, 6).map(guideDiff).join("")}${n.cuts.length > 6 ? `<div class="vg-guide-cut"><span class="vg-muted">and ${plural(n.cuts.length - 6, "more line")}</span></div>` : ""}</div>`);
    const lead = `<p class="vg-muted vg-lens-note">${head}. Tick the notes to write.</p><div class="vg-ins-actions"><button class="vg-btn vg-btn-sm" data-guide-all="1">Tick all</button><button class="vg-btn vg-btn-sm" data-guide-all="0">Untick all</button>${opts.guideApply ? `<button class="vg-btn vg-btn-sm" data-guide-apply ${picked.length ? "" : "disabled"}>${picked.length ? `Write ${plural(lines, "line")} in ${plural(picked.length, "note")}` : "Nothing ticked"}</button>` : ""}<button class="vg-btn vg-btn-sm" data-guide-drop>Close the preview</button></div>`;
    return lensSec("Cuts", rows.slice(0, 300), { count: P.notes.length, word: "notes", first: 10, lead });
  }
  function guideLogHtml() {
    const L = guideNow.log || []; if (!L.length) return "";
    return lensSec("Past repairs", L.slice(0, 50).map((r, i) => `<div class="vg-sugg"><span class="vg-item-main"><span>“${esc(r.guide.seq)}”: ${r.to ? `replaced with “${esc(r.to)}”` : "taken out"}</span><span class="vg-item-sub">${esc(r.date)} · ${esc(guideScopeText(r.scope || {}))} · ${plural(r.cuts, "line")} in ${plural(r.notes, "note")}</span></span><span class="vg-sugg-acts"><button class="vg-btn vg-btn-sm" data-guide-again="${i}">Scan again</button>${r.report ? hostOpen(r.report) : ""}</span></div>`), { count: L.length, word: "runs", first: 4 });
  }
  function lensGuide() {
    if (!opts.guideScan) return emptyNext(`${LENSES.guide.name} reads your notes, which this page can't.`, "search");
    const G = guideNow, R = G.result, presets = guidePresets();
    const form = `<form class="vg-guide">
      <label class="vg-field"><span class="vg-flabel">Guide</span><input class="vg-input" data-guide="seq" value="${esc(G.seq)}" placeholder="A tag, word, link or line to find" autocomplete="off" spellcheck="false"></label>
      ${presets.length ? `<div class="vg-ins-actions">${presets.map((p, i) => `<button type="button" class="vg-btn vg-btn-sm" data-guide-preset="${i}" title="${esc(p.why || p.seq)}">${esc(p.name || p.seq)}</button>`).join("")}</div>` : ""}
      <label class="vg-field"><span class="vg-flabel">Only when followed by</span><input class="vg-input" data-guide="after" value="${esc(G.after)}" placeholder="Optional: the text right after it" autocomplete="off" spellcheck="false"></label>
      <div class="vg-guide-row">${VGScience.GUIDE_WHERE.map(w => `<label><input type="checkbox" data-guide-where="${w}" ${G.where.includes(w) ? "checked" : ""}> ${GUIDE_PLACES[w]}</label>`).join("")}<label><input type="checkbox" data-guide="word" ${G.word ? "checked" : ""}> Whole words</label></div>
      <label class="vg-field"><span class="vg-flabel">Look-alikes</span><select class="vg-select" data-guide="mismatches">${[0, 1, 2, 3, 4].map(k => `<option value="${k}" ${k === G.mismatches ? "selected" : ""}>${k ? `Up to ${plural(k, "letter")} different` : "None"}</option>`).join("")}</select></label>
      <label class="vg-field"><span class="vg-flabel">In folder</span><input class="vg-input" data-guide="folder" value="${esc(G.folder)}" list="vg-guide-folders" placeholder="Optional for a scan, needed for a repair" autocomplete="off" spellcheck="false"><datalist id="vg-guide-folders">${guideFolders().map(f => `<option value="${esc(f)}">`).join("")}</datalist></label>
      <label class="vg-field"><span class="vg-flabel">Or with tag</span><input class="vg-input" data-guide="tag" value="${esc(G.tag)}" placeholder="project/kiosk" autocomplete="off" spellcheck="false"></label>
      <label class="vg-field"><span class="vg-flabel">Replace with</span><input class="vg-input" data-guide="to" value="${esc(G.to)}" placeholder="Empty takes the match out" autocomplete="off" spellcheck="false"></label>
      <div class="vg-ins-actions"><button class="vg-btn" type="submit" ${G.busy ? "disabled" : ""}>${icon("search", 12)} ${G.busy ? "Scanning…" : "Scan"}</button></div></form>`;
    if (G.busy) return form;
    const A = G.applied, applied = A ? `<div class="vg-sugg">${A.report ? hostRow(A.report, `${plural(A.cuts, "line")} written in ${plural(A.notes, "note")}${A.left ? ` · ${plural(A.left, "line")} left: changed since the preview` : ""}`) : `<span class="vg-item-main"><span>Nothing written</span><span class="vg-item-sub">${plural(A.left, "line")} had changed since the preview</span></span>`}<span class="vg-sugg-acts">${A.report ? hostOpen(A.report) : ""}</span></div>` : "";
    if (G.error) return `${form}<div class="vg-empty">${esc(G.error)}</div>${guideLogHtml()}`;
    if (!R) return `${form}<p class="vg-muted vg-lens-note">A scan writes nothing. A repair is previewed, ticked note by note, then written.</p>${guideLogHtml()}`;
    const left = [R.skipped.where ? `${R.skipped.where} in places this guide doesn't look` : "", R.skipped.context ? `${R.skipped.context} without “${esc(R.guide.after)}” after` : ""].filter(Boolean).join(", ");
    const inScope = R.scope.folder || R.scope.tag ? ` ${esc(guideScopeText(R.scope))}` : "";
    if (!R.hits && !R.near) return `${form}${applied}${emptyNext(`No “${esc(R.guide.seq)}” in ${plural(R.scanned, "note")}${inScope}.${left ? ` Left out: ${left}.` : ""}`, "search:" + R.guide.seq)}${guideLogHtml()}`;
    const site = h => `${h.where === "body" ? "" : GUIDE_PLACES[h.where] + " · "}line ${h.line}: ${esc(h.pre)}<b>${esc(h.found)}</b>${esc(h.post)}`;
    const rows = kind => R.notes.filter(n => n[kind].length).map(n => `<div class="vg-sugg">${hostRow(n.path, `${n[kind + "Count"] > 1 ? `${n[kind + "Count"]} places · ` : ""}${kind === "near" ? `${plural(n.near[0].mismatches, "letter")} different · ` : ""}${site(n[kind][0])}`)}<span class="vg-sugg-acts">${hostOpen(n.path)}</span></div>`);
    const hits = rows("hits"), near = rows("near"), show = (kind, label) => `<button class="vg-btn vg-btn-sm" data-guide-show="${kind}">${icon("target", 12)} ${label}</button>`;
    const cap = R.guide.mismatches > R.allowed ? ` A guide of ${plural(R.guide.seq.length, "letter")} allows ${R.allowed ? `${R.allowed} different` : "no look-alikes"}.` : "";
    const repair = !opts.guidePreview || !R.hits || G.preview ? "" : guideScoped(R.scope) ? `<button class="vg-btn vg-btn-sm" data-guide-preview>Preview the repair: ${guideRepairText(G.to)}</button>` : `<span class="vg-muted">A repair is written inside one folder or tag: fill in one and scan again.</span>`;
    return `${form}${applied}<p class="vg-muted vg-lens-note">“${esc(R.guide.seq)}”${inScope}: ${R.hits} exact in ${plural(hits.length, "note")} of ${R.scanned}${R.near ? `, ${plural(R.near, "look-alike")}` : ""}.${left ? ` Left out: ${left}.` : ""}${cap}</p>
      ${sciRead("An exact match is the guide letter for letter, in the places ticked, with the text you asked for right after it. A look-alike differs by a letter or more: it is listed apart, is never counted as a match and is never cut, the way gene editing scores off-target sites. Code is skipped unless ticked.")}
      ${guidePreviewHtml()}
      ${lensSec("Exact matches", hits.slice(0, 200), { count: hits.length, word: "notes", first: 12, empty: "None.", lead: hits.length ? `<div class="vg-ins-actions">${show("hits", "Show on the graph")}<button class="vg-btn vg-btn-sm" data-toview="cas9">${icon("cas9", 12)} Show on the Cas9 model</button>${repair}</div>` : "" })}
      ${R.near ? lensSec("Look-alikes", near.slice(0, 200), { count: near.length, word: "notes", first: 8, lead: `<div class="vg-ins-actions">${show("near", "Show on the graph")}</div>` }) : ""}
      ${guideLogHtml()}`;
  }
  async function guideRun(redraw) {
    const G = guideNow; G.seq = G.seq.trim(); G.result = null; G.preview = null; G.ticked.clear(); G.error = !G.seq ? "Type a guide first." : !G.where.length ? "Tick at least one place to look." : "";
    if (G.error || G.busy) { redraw(); return; }
    G.busy = true; redraw();
    const guide = { seq: G.seq, after: G.after, mismatches: G.mismatches, word: G.word, where: [...G.where] }, scope = guideScopeOf(G);
    try { G.result = { ...await opts.guideScan(guide, scope), guide, scope }; dirty = true; kick(); /* the Cas9 scene draws this result */ } catch (e) { console.error("Vault Graph: find and replace failed", e); G.error = `The scan stopped: ${e.message}`; }
    G.busy = false; if (lensKey === "guide") redraw();
  }
  function wireGuide(body, redraw) {
    const G = guideNow; if (!body.querySelector(".vg-guide")) return;
    const read = () => { const form = body.querySelector(".vg-guide"); if (!form) return; const v = k => form.querySelector(`[data-guide="${k}"]`);
      G.seq = v("seq").value; G.after = v("after").value; G.to = v("to").value; G.folder = v("folder").value; G.tag = v("tag").value; G.mismatches = +v("mismatches").value; G.word = v("word").checked;
      G.where = [...form.querySelectorAll("[data-guide-where]")].filter(c => c.checked).map(c => c.dataset.guideWhere); };
    const failed = (what, e) => { console.error(`Vault Graph: ${what} failed`, e); toast(`${what} stopped: ${e.message}`, "warn"); };
    if (G.log == null && opts.guideLog) { G.log = []; Promise.resolve(opts.guideLog()).then(l => { G.log = l || []; if (G.log.length && lensKey === "guide" && !G.busy) { read(); redraw(); } }).catch(e => failed("Reading past repairs", e)); }
    body.querySelector(".vg-guide").onsubmit = e => { e.preventDefault(); read(); G.applied = null; guideRun(redraw); };
    body.querySelectorAll("[data-guide-preset]").forEach(d => d.onclick = () => { const p = guidePresets()[+d.dataset.guidePreset]; if (!p) return; read();
      Object.assign(G, VGScience.guideOfPreset(p), { to: p.to || "", applied: null }); guideRun(redraw); });
    body.querySelectorAll("[data-guide-show]").forEach(d => d.onclick = e => { e.stopPropagation(); if (!G.result) return;
      const ids = new Set(G.result.notes.filter(n => n[d.dataset.guideShow].length && byId[n.path]).map(n => n.path));
      if (!ids.size) { toast("None of these notes are in the graph", "warn"); return; }
      if (!lensBeside()) closeLens(); setHighlight(ids, `guide · ${G.result.guide.seq}`); select(null); fit(n => ids.has(n.id), 400); });
    // the repair: preview what would be written, tick notes, write them
    body.querySelectorAll("[data-guide-preview]").forEach(d => d.onclick = async e => { e.stopPropagation(); read(); const R = G.result; if (!R) return; d.disabled = true;
      const repair = { to: G.to }, guide = { ...R.guide, mismatches: 0 };
      try { G.preview = { ...await opts.guidePreview(guide, repair, R.scope), guide, repair, scope: R.scope }; G.ticked.clear(); G.applied = null; } catch (err) { failed("The preview", err); }
      if (lensKey === "guide") redraw(); });
    body.querySelectorAll("[data-guide-tick]").forEach(d => d.onchange = () => { read(); G.ticked[d.checked ? "add" : "delete"](d.dataset.guideTick); redraw(); });
    body.querySelectorAll("[data-guide-all]").forEach(d => d.onclick = e => { e.stopPropagation(); if (!G.preview) return; read(); G.ticked.clear(); if (d.dataset.guideAll === "1") G.preview.notes.forEach(n => G.ticked.add(n.path)); redraw(); });
    body.querySelectorAll("[data-guide-drop]").forEach(d => d.onclick = e => { e.stopPropagation(); read(); G.preview = null; G.ticked.clear(); redraw(); });
    body.querySelectorAll("[data-guide-apply]").forEach(d => d.onclick = e => { e.stopPropagation(); const P = G.preview; if (!P || !opts.guideApply) return; read();
      const notes = P.notes.filter(n => G.ticked.has(n.path)); if (!notes.length) return; d.disabled = true;
      const done = VGActions.run({ label: () => "The repair", title: () => plural(notes.length, "note"),
        run: async () => { const r = await opts.guideApply({ guide: P.guide, repair: P.repair, scope: P.scope, notes }); G.applied = r; return r.cuts ? `Wrote ${plural(r.cuts, "line")} in ${plural(r.notes, "note")}` : "Wrote nothing: every line had changed"; },
        undo: async () => { G.applied = null; if (lensKey === "guide") guideRun(redraw); } }, null, actionCtx(), e);
      Promise.resolve(done).then(ok => { if (ok) { G.log = null; guideRun(redraw); } else if (d.isConnected) d.disabled = false; }); });
    body.querySelectorAll("[data-guide-again]").forEach(d => d.onclick = e => { e.stopPropagation(); const r = (G.log || [])[+d.dataset.guideAgain]; if (!r) return;
      Object.assign(G, { seq: r.guide.seq, after: r.guide.after || "", to: r.to || "", folder: (r.scope || {}).folder || "", tag: (r.scope || {}).tag || "", mismatches: 0, word: r.guide.word !== false, where: r.guide.where && r.guide.where.length ? [...r.guide.where] : [...VGScience.GUIDE_DEFAULT], applied: null }); guideRun(redraw); });
  }
  function wireScience(body) {
    const again = () => { const y = body.scrollTop, was = VGParts.opened(body); body.innerHTML = LENSES[lensKey].render(); wireLens(body); VGParts.reopen(body, was); body.scrollTop = y; };
    wireGuide(body, again);
    body.querySelectorAll("[data-toview]").forEach(d => d.onclick = e => { e.stopPropagation(); if (!lensBeside()) closeLens(); setView(d.dataset.toview); });
    body.querySelectorAll("[data-upone]").forEach(d => d.onclick = e => { e.stopPropagation(); d.disabled = true; upAdd([upRows[+d.dataset.upone]], e).then(ok => { if (!ok) d.disabled = false; }); });
    body.querySelectorAll("[data-upall]").forEach(d => d.onclick = e => { e.stopPropagation(); d.disabled = true; upAdd(upRows, e).then(ok => { if (!ok) d.disabled = false; }); });
    body.querySelectorAll("[data-twdrop]").forEach(d => d.onclick = e => { e.stopPropagation(); d.disabled = true; twDrop([twRows[+d.dataset.twdrop]], e).then(ok => { if (!ok) d.disabled = false; }); });
    body.querySelectorAll("[data-twall]").forEach(d => d.onclick = e => { e.stopPropagation(); d.disabled = true; twDrop(twRows.filter(r => r.line != null), e).then(ok => { if (!ok) d.disabled = false; }); });
    body.querySelectorAll("[data-twopen]").forEach(d => d.onclick = e => { e.stopPropagation(); opts.openNote(d.dataset.twopen, e.ctrlKey || e.metaKey); });
  }
