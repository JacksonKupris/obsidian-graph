  // ---- Today: what you chose, what to choose from, and what is waiting on you
  const SIGNALS = [[/fail|\bbug\b(?! report)|broken|not working|wrong|issue|error|stopp/i, 4, "mentions a fault"], [/bill|cancel|cost|payment|charge|licen[cs]e/i, 2, "mentions money"], [/security|ssl|certificate|password|mfa|backup/i, 2, "mentions security"]];
  const urgent = it => it.urgent || SIGNALS.some(s => s[0].test(it.title));
  const carried = () => LIST.filter(it => it.kind === "carried" && inSystem(it) && !isChosen(it));
  const suggestions = () => VGRules.todayPicks(LIST.filter(it => (it.kind === "plan" || it.kind === "carried" && workNews(it)) && inSystem(it) && !isChosen(it)), { day: day() });
  const todays = () => { const picked = chosen(); return [...picked, ...LIST.filter(it => it.kind === "task" && !picked.some(c => c.key === it.key))]; };
  const tickFor = it => (VGActions.todayWhen(it, ctx()) ? () => run(it, "main") : null);
  const taskRow = (it, o) => movable(row(it, { tick: tickFor(it), ...o }), it);
  const doneRow = x => movable(row(x), x);
  // what a drop means. Each one is an action the panel also offers.
  async function drop(it, to) {
    if (it.kind === "done") { if (to !== "done") await actionsFor(it)[0][2](); return; }
    if (to === "done") { const finish = tickFor(it); return finish ? finish() : toast("This one is finished from its note", null, true); }
    if (to === "today" && it.kind !== "task" && !isChosen(it) && api.hqFocus) return choose(it, true);
    if (to === "choose") { if (isChosen(it)) return choose(it, false); if (it.kind === "task") toast("It is written in today's journal, so it stays on today"); }
  }
  const place = (name, nodes) => { const box = zone(node("<section></section>"), it => drop(it, name)); box.dataset.zone = name; box.append(...nodes); return box; };
  const SCREEN = {};
  // ---- layouts: one list of work, arranged differently. Every row, button and rule is the same in each.
  const LAYOUTS = [["list", "List"], ["day", "Day"], ["one", "One at a time"], ["board", "Board"], ["compact", "Compact"], ["systems", "By system"]];
  const OLD_LAYOUT = { queue: "list", bench: "list", triage: "one", table: "compact", threads: "systems", week: "day" };
  let layout = LAYOUTS.some(l => l[0] === opts.layout) ? opts.layout : OLD_LAYOUT[opts.layout] || "list";
  function setLayout(k) { layout = k; sel = null; if (opts.onLayout) opts.onLayout(k); render(); }
  const parts = () => ({ mine: todays().filter(inSystem), done: doneRows().filter(x => x.day === day()), pile: carried(), picks: suggestions() });
  const mineRows = p => (p.mine.length ? p.mine.map(it => taskRow(it, { chip: true })) : [empty("Nothing chosen yet. ", ["Add a task", openAdd])]);
  const pickRows = p => p.picks.map(({ it, why }, n) => taskRow(it, { sub: why, first: !n, action: api.hqFocus ? ["+ Today", () => choose(it, true)] : undefined }));
  const doneFold = p => (p.done.length ? [fold("done", `Done today (${p.done.length})`, p.done.map(doneRow))] : []);
  // the backlog is one line: clear a few now. Everything else about it waits behind "More".
  const CLEAR = 10;
  const clearSome = pile => review(reviewOrder(pile).slice(0, CLEAR), "Older tasks");
  function pileParts(pile) {
    if (!pile.length) return [];
    const old = pile.filter(it => it.age > 30), oldUrgent = old.filter(urgent), oldOther = old.filter(it => !urgent(it));
    const card = node(`<div class="vg-hq-plan"><p><b>${plural(pile.length, "older task")}</b></p></div>`), more = [];
    card.append(button(`Clear ${Math.min(CLEAR, pile.length)}`, () => clearSome(pile), { key: "review" }));
    if (oldUrgent.length) more.push(button(`Check ${plural(oldUrgent.length, "old urgent one")}`, () => review(oldUrgent, "Old and urgent"), { link: true, key: "oldurgent" }));
    if (oldOther.length && api.hqMark) more.push(button(`Set aside ${plural(oldOther.length, "other old one")}`, () => setAside(oldOther), { link: true, key: "setaside" }));
    more.push(...group(pile).map(([area, items]) => fold("pile" + area, `${area || "Other"} (${items.length})`, items.map(it => taskRow(it, { right: agoWords(it.age) })))));
    card.append(fold("pilemore", "More", more));
    return [card];
  }
  const approvalRow = p => {
    const it = asItem(p), since = String(p.updated || p.created || "").slice(0, 10), ask = actionsFor(it).find(a => a[0] === "Copy approval request");
    return row(it, { sub: p.approver ? `Waiting on ${p.approver}` : "", right: since ? `updated ${agoWords(daysAgo(since))}` : "", action: ask ? ["Copy request", ask[2]] : undefined });
  };
  const allApprovals = n => (n > 3 ? [button(`All ${n}`, () => { workOnly = "approval"; setScreen("work"); }, { link: true, key: "allapprovals" })] : []);
  const planned = p => [...(p.picks.length ? [heading("Plan today"), ...pickRows(p)] : []), ...pileParts(p.pile)];
  const DRAW = {
    list: p => [place("today", [heading("Today", p.mine.length), ...mineRows(p)]), place("done", doneFold(p)), ...planned(p)],
    day: p => {
      const waiting = projects().filter(x => waitingOn(x) && inSystem(x));   // listed here, so not beside it too
      return [heading("1. Waiting on approval", waiting.length), ...(waiting.length ? [...waiting.slice(0, 3).map(approvalRow), ...allApprovals(waiting.length)] : [empty("Nothing waits for approval. ", ["Go to Work", () => setScreen("work")])]),
        place("today", [heading("2. Plan", p.mine.length), ...mineRows(p)]), ...planned(p),
        heading("3. Wrap up", p.done.length), ...(p.done.length ? p.done.map(doneRow) : [empty("Nothing finished yet. ", ["Clear a few older tasks", () => clearSome(p.pile)])])];
    },
    one: p => {
      const queue = [...p.mine, ...p.picks.map(x => x.it), ...p.pile].filter((it, i, all) => all.findIndex(o => o.key === it.key) === i), it = queue[0];
      if (!it) return [empty("Nothing to do. ", ["Add a task", openAdd]), ...doneFold(p)];
      const card = node(`<div class="vg-hq-focus"><small>1 of ${queue.length}</small></div>`), bar = node('<div class="vg-hq-acts"></div>');
      actionsFor(it).forEach(([label, , go], i) => bar.append(button(label, go, { primary: !i, key: `one|${label}` })));
      card.append(row(it, { chip: true, sub: it.why || "" }), bar);
      return [card, ...doneFold(p)];
    },
    board: p => {
      const board = columns([["To choose", [...p.picks.map(({ it }) => taskRow(it)), ...p.pile.filter(it => !p.picks.some(x => x.it.key === it.key)).slice(0, 7).map(it => taskRow(it, { right: agoWords(it.age) }))]], ["Today", p.mine.map(it => taskRow(it))], ["Done", [...p.done.slice(0, 6).map(doneRow), ...(p.done.length > 6 ? [fold("boarddone", `${p.done.length - 6} more`, p.done.slice(6).map(doneRow))] : [])]]]);
      [...board.children].forEach((c, n) => { const name = ["choose", "today", "done"][n]; c.dataset.zone = name; zone(c, it => drop(it, name)); });
      return [board];
    },
    compact: p => [place("today", [heading("Today", p.mine.length), ...p.mine.map(it => taskRow(it, { sub: "", chip: true }))]), heading("Carried over", p.pile.length), ...p.pile.slice(0, 100).map(it => taskRow(it, { sub: "", chip: true, right: agoWords(it.age) })), ...doneFold(p)],
    systems: p => [...group([...p.mine, ...p.pile]).flatMap(([area, items]) => [heading(area || "Other", items.length), ...items.slice(0, 6).map(it => taskRow(it, { right: it.age ? agoWords(it.age) : "today" })), ...(items.length > 6 ? [fold("sys" + area, `${items.length - 6} more`, items.slice(6).map(it => taskRow(it, { right: agoWords(it.age) })))] : [])]), ...doneFold(p)],
  };
  SCREEN.today = main => {
    const p = parts(), hour = now().getHours();
    main.append(title(hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening", `${now().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} · ${plural(p.done.length, "thing")} done so far`));
    main.append(...DRAW[layout](p));
    const someday = VGRules.hqPutOff(DATA, { review: STATE.review, today: day() }).filter(it => String(marks()[it.key]) === SOMEDAY);
    if (someday.length) main.append(fold("someday", `Someday (${someday.length})`, someday.map(it => row(it, { action: ["Bring back", async () => { await api.hqMark(it.key, null); relist(); render(); toast("Brought back"); }] }))));
  };
  // set aside in one go, and one Undo takes the lot back: from the message or from the Undo button later
  async function setAside(items) {
    if (!await ctx().ask("Set aside", `Move ${plural(items.length, "task")} older than 30 days to Someday? They stay in their journals.`, "Move them")) return;
    const apply = async on => { for (const it of items) { await api.hqMark(it.key, on ? SOMEDAY : null); if (on) takeOff(it.key); else goneAt.delete(it.key); } relist(); render(); return true; };
    await apply(true);
    const entry = { msg: `Moved ${items.length} to Someday`, at: {}, undo: () => apply(false), redo: () => apply(true) };
    VGActions.history.record(entry);
    toast(entry.msg, () => VGActions.history.undoEntry(entry));
  }
  function group(items) {
    const g = new Map(); items.forEach(i => { const a = areaOf(i); if (!g.has(a)) g.set(a, []); g.get(a).push(i); });
    return [...g].sort((a, b) => (a[0] === "") - (b[0] === "") || b[1].length - a[1].length);
  }
  // beside Today (under it on a narrow pane): approvals and everything else only you can decide
  function sideLists() {
    const out = [], wait = layout === "day" ? [] : projects().filter(x => waitingOn(x) && inSystem(x)), needs = LIST.filter(it => it.group === "needs" && it.kind !== "approval" && inSystem(it));
    if (wait.length) {
      out.push(heading("Waiting on approval", wait.length), ...wait.slice(0, 3).map(approvalRow), ...allApprovals(wait.length));
    }
    if (needs.length) {
      // a dated series ("Backlog Reconciliation 2026-12-04") shows its newest; the older ones wait under "more"
      const seen = new Map(), newest = [], older = [];
      [...needs].sort((a, b) => b.title.localeCompare(a.title)).forEach(it => { const name = it.title.replace(/\s*\d{4}-\d{2}-\d{2}$/, ""); if (seen.has(name)) { seen.get(name).n++; older.push(it); } else { const one = { it, n: 0 }; seen.set(name, one); newest.push(one); } });
      newest.sort((a, b) => needs.indexOf(a.it) - needs.indexOf(b.it));
      const rows = [...newest.map(({ it, n }) => row(it, { sub: n ? `${it.why || ""} · ${n} older` : it.why })), ...older.map(it => row(it, { sub: it.why }))];
      out.push(fold("needs", `Needs you (${needs.length})`, rows));   // housekeeping: a count until you open it
    }
    const recent = api.openNote ? DATA.hq.recent || [] : [];
    if (recent.length) out.push(heading("Jump back in"), ...recent.map(n => button(n.title, () => api.openNote(n.path), { link: true, key: `recent|${n.path}` })));
    return out;
  }
