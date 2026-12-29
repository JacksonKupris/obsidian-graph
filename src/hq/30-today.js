  // ---- Today: what you chose, what to choose from, and what is waiting on you
  const SIGNALS = [[/fail|\bbug\b(?! report)|broken|not working|wrong|issue|error|stopp|does(n't| not)|won't|can't|cannot|unable/i, 4, "mentions a fault"], [/bill|cancel|cost|payment|charge|licen[cs]e/i, 2, "mentions money"], [/security|ssl|certificate|password|mfa|backup|vulnerab|\bssh\b|firewall/i, 2, "mentions security"]];
  const urgent = it => it.urgent || SIGNALS.some(s => s[0].test(it.title));
  const carried = () => LIST.filter(it => it.kind === "carried" && inSystem(it) && !isChosen(it));
  const suggestions = () => VGRules.todayPicks(LIST.filter(it => (it.kind === "plan" || it.kind === "carried" && tidy(it)) && inSystem(it) && !isChosen(it)), { day: day() });
  const todays = () => { const picked = chosen(); return [...picked, ...LIST.filter(it => it.kind === "task" && !picked.some(c => c.key === it.key))]; };
  const tickFor = it => (VGActions.todayWhen(it, ctx()) ? () => run(it, "main") : null);
  const taskRow = (it, o) => movable(row(it, { tick: tickFor(it), ...o }), it);
  const doneRow = x => movable(row(x), x);
  // what a drop means. Each one is an action the panel also offers.
  async function drop(it, to) {
    if (it.kind === "done") { await actionsFor(it)[0][2](); return; }
    if (to === "today" && it.kind !== "task" && !isChosen(it) && api.hqFocus) return choose(it, true);
  }
  const place = (name, nodes) => { const box = zone(node("<section></section>"), it => drop(it, name)); box.dataset.zone = name; box.append(...nodes); return box; };
  const SCREEN = {};
  // ---- layouts: one list of work, arranged differently. Every row, button and rule is the same in each.
  // 2026-12-12 (Phase B): To do is the default; List, Board, One at a time and every older name open it
  const LAYOUTS = [["todo", "To do"], ["front", "Front page"]];
  const layoutName = k => (LAYOUTS.some(l => l[0] === k) ? k : "todo");
  let layout = layoutName(opts.layout);
  function setLayout(k) { layout = layoutName(k); sel = null; if (opts.onLayout) opts.onLayout(k); render(); }
  const parts = () => ({ mine: todays().filter(inSystem), done: doneRows().filter(x => x.day === day()), shown: counted(doneRows()).filter(x => x.day === day()), pile: carried(), picks: suggestions() });
  const pickRows = p => p.picks.map(({ it, why }, n) => taskRow(it, { sub: why, first: !n && !p.quiet, action: api.hqFocus ? ["+ Today", () => choose(it, true)] : undefined }));
  const doneFold = p => (p.shown.length ? [fold("done", `Done today (${p.shown.length})`, p.shown.map(doneRow))] : []);
  // the backlog is one line: clear a few now. Everything else about it waits behind "More".
  const CLEAR = 10;
  const clearSome = pile => review(reviewOrder(pile).slice(0, CLEAR), "Older tasks");
  function pileParts(pile) {
    if (!pile.length) return [];
    const old = pile.filter(it => it.age > 30), oldUrgent = old.filter(urgent), oldOther = old.filter(it => !urgent(it));
    const card = node(`<div class="vg-hq-plan"><p><b>${plural(pile.length, "older task")}</b></p>${pile.length > pile.filter(it => it.age > 30).length && pile.some(it => it.age > 30) ? `<p class="vg-hq-rest">${pile.filter(it => it.age <= 30).length} from the last 30 days, ${pile.filter(it => it.age > 30).length} older</p>` : ""}</div>`), more = [];
    card.append(button(pile.length > CLEAR ? `Review the oldest ${CLEAR}` : `Review all ${pile.length}`, () => clearSome(pile), { key: "review" }));
    if (oldUrgent.length) more.push(button(`Review ${plural(oldUrgent.length, "old urgent one")}`, () => review(oldUrgent, "Old and urgent"), { link: true, key: "oldurgent" }));
    if (oldOther.length && api.hqMark) more.push(button(`Move ${plural(oldOther.length, "other old one")} to Someday`, () => setAside(oldOther), { link: true, key: "setaside" }));
    more.push(...group(pile).map(([area, items]) => fold("pile" + area, `${area || "Other"} (${items.length})`, [...items].sort((a, b) => a.age - b.age).map(it => taskRow(it, { right: agoWords(it.age) })))));
    card.append(fold("pilemore", "More", more));
    return [card];
  }
  const waitedWords = p => (p.created ? `created ${agoWords(daysAgo(p.created))}` : p.updated ? `edited ${agoWords(daysAgo(p.updated))}` : "");
  const longestFirst = list => [...list].sort((a, b) => String(a.created || a.updated || "9").localeCompare(String(b.created || b.updated || "9")));
  const approvalRow = p => {
    const it = asItem(p), ask = actionsFor(it).find(a => a[0] === "Copy approval request");
    return row(it, { sub: p.approver ? `Waiting on ${p.approver}` : "", right: waitedWords(p), action: ask ? ["Copy request", ask[2]] : undefined });
  };
  const allApprovals = n => (n > 3 ? [button(`All ${n}`, () => { workOnly = "approval"; setScreen("work"); }, { link: true, key: "allapprovals" })] : []);
  // ---- Front page: what to do first, what else is on today, and how the day is going, side by side
  const sheet = (kids, cls) => { const s = node(`<div class="vg-hq-sheet${cls ? " " + cls : ""}"></div>`); s.append(...kids); return s; };
  // a card's heading: round marker, name, count, and one action ("Review all") at the right
  const dress = (k, glyph, tone, action) => { k.classList.add("vg-hq-kick"); k.insertAdjacentHTML("afterbegin", badge(glyph, tone)); if (action) k.append(action); return k; };
  const cardHead = (glyph, tone, text, count, action) => dress(heading(text, count), glyph, tone, action);
  const reviewAll = (items, label) => (items.length > 1 ? button(`Review all ${items.length}`, () => review(items, label), { key: `reviewall|${label}` }) : null);
  const kick = (text, extra) => { const k = heading(text); k.classList.add("vg-hq-kick"); if (extra) k.append(extra); return k; };
  const weight = it => (it.urgent ? 8 : 0) - (MACHINE.test(it.title) ? 10 : 0) + SIGNALS.reduce((n, s) => n + (s[0].test(it.title) ? s[1] : 0), 0);
  const firstOf = mine => mine.find(isChosen) || [...mine].sort((a, b) => weight(b) - weight(a))[0];
  const reasonFor = it => (isChosen(it) ? "chosen for today" : it.urgent ? "marked urgent" : (SIGNALS.find(s => s[0].test(it.title)) || [])[2] || (it.kind === "task" ? "first on today's list" : "from Later"));
  const oneWhy = picks => (picks.length && picks.every(x => x.why === picks[0].why) ? picks[0].why : "");   // none suggested: no shared reason
  function leadSheet(it, p) {
    if (!it) return sheet([kick(NAME.today), empty("Nothing left on today's list. ", ["Add a task", openAdd])], "vg-hq-lead");
    const all = actionsFor(it).filter(a => a[0] !== "Move to top"), lead = row(it, { chip: true }), bar = node('<div class="vg-hq-acts"></div>');
    lead.classList.add("vg-hq-leadrow");
    const pick = label => all.find(a => a[0] === label);
    const main = tickFor(it) ? all[0] : pick("Do today") || all[0];
    if (main) {
      const b = button(main[0], () => (tickFor(it) ? fly(el.querySelector(".vg-hq-leadrow .vg-hq-a"), main[2]) : main[2]()), { primary: true, key: "lead|main" });
      b.setAttribute("aria-label", `${main[0]}: ${split(it.title)[0]}`); bar.append(b);
    }
    if (pick("Focus") && (!main || main[0] !== "Focus")) bar.append(button("Focus", pick("Focus")[2], { key: "lead|focus" }));
    const links = ["Not today", "Add to tomorrow's plan", "Someday", "Cancel task"].map(pick).filter(a => a && a !== main).slice(0, 3).map(([label, , go]) => button(label, go, { link: true, key: `lead|${label}` }));
    // on a phone the first stays in view and the rest wait behind More, so they take one line whatever the font
    if (narrow() && links.length > 1) bar.append(links[0], fold("leadmore", "More", links.slice(1))); else bar.append(...links);
    return sheet([kick("Next task", node(`<small>${esc(reasonFor(it))}</small>`)), lead, bar], "vg-hq-lead");
  }
  // the suggestions to pick from: one reason line when they share it, each row with "+ Today"
  const pickList = picks => [...(oneWhy(picks) ? [node(`<p class="vg-hq-rest">${esc(oneWhy(picks))}</p>`)] : []), ...pickRows({ picks: oneWhy(picks) ? picks.map(x => ({ ...x, why: "" })) : picks, quiet: true })];
  const reviewPicks = (picks, label) => reviewAll(picks.map(x => x.it), label);
  // the Front page's cards: what to pick from, what needs you, what waits for approval
  function belowCards(p, picks) {
    const side = sideLists(), cards = node('<div class="vg-hq-cards"></div>');
    cards.append(...[
      (picks.length || p.pile.length) && sheet([...(picks.length ? [cardHead("+", "plain", "Later", picks.length, reviewPicks(picks, "Later")), ...pickList(picks)] : [kick("Older tasks")]), ...pileParts(p.pile)], "vg-hq-planbox"),
      side.needs && sheet(side.needs, "vg-hq-needsbox"), side.length && sheet(side, "vg-hq-waitbox")].filter(Boolean));
    return cards;
  }
  const add = () => button("+ Add a task", openAdd, { link: true, key: "frontadd" });
  const columnOf = (...kids) => { const c = node('<div class="vg-hq-column"></div>'); c.append(...kids.filter(Boolean)); return c; };
  const firstAndRest = p => { const lead = firstOf(p.mine) || (p.picks[0] || {}).it; return { lead, rest: p.mine.filter(x => x !== lead), picks: p.picks.filter(x => x.it !== lead) }; };
  const DRAW = {
    // one reading column (the first task, the rest of today, what needs you, later) and the day beside it
    todo: p => {
      const { lead, rest, picks } = firstAndRest(p), needs = needsParts();
      const today = sheet([cardHead("→", "plain", "Today", rest.length || undefined), ...(rest.length ? rest.map(it => orderable(taskRow(it, { chip: true }), it)) : [node('<p class="vg-hq-rest">Nothing else today.</p>')]), add(), ...doneFold(p)], "vg-hq-also");
      const later = (picks.length || p.pile.length) && sheet([cardHead("+", "plain", "Later", undefined, picks.length ? reviewPicks(picks, "Later") : null), ...pickList(picks), ...pileParts(p.pile)], "vg-hq-planbox vg-hq-later");
      const recent = jumpBackIn(kick);
      const grid = node('<div class="vg-hq-front"></div>');
      grid.append(columnOf(leadSheet(lead, p), place("today", [today]), needs && sheet(needs, "vg-hq-needsbox"), later),
        columnOf(epicsSheet(), weekSheet(), newsSheet(), recent.length && sheet(recent, "vg-hq-recent")));
      if (!grid.lastElementChild.childElementCount) grid.lastElementChild.remove();
      return [grid];
    },
    front: p => {
      const { lead, rest, picks } = firstAndRest(p);
      const also = rest.length ? [cardHead("→", "plain", "Today", rest.length), ...rest.map(it => orderable(taskRow(it, { chip: true }), it)), add()] : [node('<p class="vg-hq-rest">Nothing else today.</p>'), add()];
      const grid = node('<div class="vg-hq-front"></div>');
      grid.append(columnOf(leadSheet(lead, p), place("today", [sheet(also, "vg-hq-also")]), weekSheet()), columnOf(newsSheet()));
      if (!grid.lastElementChild.childElementCount) grid.lastElementChild.remove();
      return [grid, belowCards(p, picks)];
    },
  };
  // how much of a 9 to 5 is left
  function workday() {
    const t = now(), h = t.getHours() + t.getMinutes() / 60, left = Math.round((17 - Math.max(9, h)) * 60);
    return left > 0 ? meter((h - 9) / 8, `${Math.floor(left / 60)}h ${left % 60}m of the workday left`) : null;
  }
  SCREEN.today = main => {
    const p = parts();
    const front = true, date = now().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
    main.append(title(NAME.today, front ? [date, ...(p.shown.length ? [`${p.shown.length} done today`] : []), ...(p.mine.length ? [`${p.mine.length} to go`] : [])].join(" · ") :`${date} · ${plural(p.done.length, "thing")} done so far`));
    if (front) {
      const w = weatherCard(), sub = main.lastElementChild.querySelector("p");
      if (w) sub.append(w);   // its " · " is drawn by hq.css, so a wrapped line never ends in a stray dot
      const meter = workday(); if (meter) main.lastElementChild.append(meter);
    }
    if (front) {
      const bar = dayTools();
      if (p.done.length) bar.append(button("Show what's done", () => { routine = true; dayOnly = day(); setScreen("past"); }, { link: true, key: "donetoday" }));
      main.append(bar);
    }
    main.append(...DRAW[layout](p));
    const every = [...p.pile, ...p.mine.filter(x => x.kind === "task" || x.kind === "carried")].filter((x, i, all) => all.findIndex(y => y.key === x.key) === i).sort((a, b) => (b.age || 0) - (a.age || 0));
    if (every.length) {
      const open = folds.has("oldest");
      main.append(button(open ? "Hide the list of older tasks" : `Older tasks, oldest first (${every.length})`, () => { if (open) folds.delete("oldest"); else folds.add("oldest"); render(); }, { link: true, key: "oldest" }));
      if (open) main.append(sheet(every.map(it => taskRow(it, { chip: true, right: it.age ? plural(it.age, "day") : "" })), "vg-hq-oldest"));
    }
    const someday = VGRules.hqPutOff(DATA, { review: STATE.review, today: day() }).filter(it => String(marks()[it.key]) === SOMEDAY);
    if (someday.length) main.append(fold("someday", `Someday (${someday.length})`, someday.map(it => row(it, { action: ["Bring back", async () => { await api.hqMark(it.key, null); relist(); render(); toast("Brought back"); }] }))));
  };
  // set aside in one go, and one Undo takes the lot back: from the message or from the Undo button later
  async function setAside(items) {
    if (!await ctx().ask("Move to Someday", `Move ${plural(items.length, "task")} older than 30 days to Someday? They stay in their journals.`, "Move them")) return;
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
  // the Front page's side lists: approvals, what only you can decide, and the notes you had open
  function sideLists() {
    const out = [], wait = longestFirst(projects().filter(x => waitingOn(x) && inSystem(x)));
    if (wait.length) {
      out.push(cardHead("?", "warn", "Waiting on approval", wait.length, reviewAll(wait.map(asItem), "Waiting on approval")), ...wait.slice(0, 3).map(approvalRow), ...allApprovals(wait.length));
    }
    out.needs = needsParts();
    out.push(...jumpBackIn(heading));
    return out;
  }
  // the notes you had open last, each one press away; head draws the heading (a card's or a plain one)
  function jumpBackIn(head) {
    const recent = api.openNote ? DATA.hq.recent || [] : [];
    return recent.length ? [head("Recently opened"), ...recent.map(n => button(n.title, () => api.openNote(n.path), { link: true, key: `recent|${n.path}` }))] : [];
  }
  // everything only you can decide, grouped by what you do with it; null when there is nothing
  function needsParts() {
    const needs = LIST.filter(it => it.group === "needs" && it.kind !== "approval" && inSystem(it));
    if (needs.length) {
      // grouped by what you do with them. A dated series ("Backlog Reconciliation 2026-12-04") shows its newest first
      const DO = [["Drafts to accept", it => it.kind === "review"], ["Notes to file", it => it.kind === "inbox"], ["To decide or check", it => it.kind !== "review" && it.kind !== "inbox"]];
      const rows = list => {
        const seen = new Map(), newest = [], older = [];
        [...list].sort((a, b) => b.title.localeCompare(a.title)).forEach(it => { const name = it.title.replace(/\s*\d{4}-\d{2}-\d{2}$/, ""); if (seen.has(name)) { seen.get(name).n++; older.push(it); } else { const one = { it, n: 0 }; seen.set(name, one); newest.push(one); } });
        newest.sort((a, b) => list.indexOf(a.it) - list.indexOf(b.it));
        const out = newest.map(({ it, n }) => row(it, { sub: n ? `${it.why || ""} · ${n} older` : it.why }));
        if (older.length) { const f = fold("older|" + older[0].key, `Older copies (${older.length})`, older.map(it => row(it, { sub: it.why }))); f.dataset.older = ""; out.push(f); }
        return out;
      };
      // a series counts once: its older copies are folded away under their own number
      const once = list => new Set(list.map(it => it.title.replace(/\s*\d{4}-\d{2}-\d{2}$/, ""))).size;
      const groups = DO.map(([label, is]) => [label, needs.filter(is)]).filter(([, list]) => list.length);
      return [cardHead("!", "warn", "To review", groups.reduce((n, [, list]) => n + once(list), 0)), ...groups.map(([label, list]) => fold("needs|" + label, `${label} (${once(list)})`, rows(list)))];
    }
    return null;
  }
