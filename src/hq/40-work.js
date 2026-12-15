  // ---- Work: every live project as one list by stage. The project to unblock leads; every other row says its system,
  // its next step or who it waits on, and its age, and carries one action. Everything else about a project is in its panel.
  const asItem = p => Object.assign(p, { key: `project|${p.path}`, kind: "project", state: p.status.replace(/-/g, " ") });
  const everyLive = () => projects().filter(p => !p.epic && (p.group === "active" || p.group === "waiting") && bySystem(p)).map(asItem);
  const live = () => everyLive().filter(inScope);
  // the one to unblock: of the projects that wait for a yes or have no next step, the one that moved last
  const movedOn = p => String(p.updated || p.created || "");
  const unblockFirst = list => list.filter(p => (waitingOn(p) || !p.next) && movedOn(p)).sort((a, b) => movedOn(b).localeCompare(movedOn(a)))[0] || null;
  function unblockSheet(p, line) {
    const ask = waitingOn(p) && actionsFor(p).find(a => a[0] === "Copy approval request");
    const act = ask ? [`Copy request${p.approver ? ` for ${p.approver}` : ""}`, ask[2]] : !waitingOn(p) && api.setProjectNext ? ["Write next step", () => nextSteps([p])] : null;
    const why = waitingOn(p) ? "waiting on approval" : "no next step";   // who it waits on is in the row
    const lead = line(p, true), bar = node('<div class="vg-hq-acts"></div>');
    lead.classList.add("vg-hq-leadrow");
    if (act) bar.append(button(act[0], act[1], { primary: true, key: "unblock|main" }));
    return sheet([kick("Blocked", node(`<small>${esc(why)}</small>`)), lead, ...(act ? [bar] : [])], "vg-hq-lead vg-hq-unblock");
  }
  // a plain section: a small heading with its count and at most one action, then rows on hairlines (Finished uses it too)
  const section = (name, count, action, kids, cls) => { const h = heading(name, count); h.classList.add("vg-hq-kick"); if (action) h.append(action); return sheet([h, ...kids], cls); };
  // the stages, in the order work moves through them. A project in investigation is being worked on, so it is in progress.
  const testing = p => /test/.test(p.status);
  const STAGES = [["approval", "Waiting on approval", waitingOn], ["active", "In progress", p => !waitingOn(p) && !testing(p)], ["testing", "Testing", p => !waitingOn(p) && testing(p)]];
  // the one action a row offers, from the project's own actions: a waiting project asks for the yes, any other gets its next step
  function rowAction(p) {
    const all = actionsFor(p), ask = all.find(a => a[0] === "Copy approval request");
    const a = waitingOn(p) ? ask : all.find(x => /next step$/.test(x[0])) || all[0];
    return a ? [a === ask ? "Copy request" : a[0], a[2]] : undefined;
  }
  // ---- Epics: each theme with its open projects and journal todos. A todo ticked in its journal drops off at once,
  // because the epic note's list is matched against what the journals say now.
  const EPIC_ROWS = 8;
  const openTodos = () => {
    const at = new Map();
    ((DATA.hq || {}).journals || []).forEach(j => (j.tasks || []).forEach(t => {
      if (t.mark !== " ") return;
      const title = VGRules.plainTask(t.text), key = `task|${j.path}|${t.text}`;
      if (title && !isGone(key)) at.set(`${j.date}|${title.toLowerCase()}`, { key, kind: "task", path: j.path, line: t.line, text: t.text, title });
    }));
    return at;
  };
  function epicList() {
    const all = projects(), byPath = new Map(all.map(p => [p.path, p])), todos = openTodos();
    return all.filter(p => p.epic).map(p => {
      const members = p.epic.members.map(m => byPath.get(m)).filter(Boolean).filter(bySystem);
      const live = members.filter(m => m.group === "active" || m.group === "waiting").map(asItem);
      const open = p.epic.todos.map(t => todos.get(`${t.day}|${VGRules.plainTask(t.text).toLowerCase()}`)).filter(Boolean).filter(inScope).filter(bySystem);
      return { path: p.path, name: p.title, live, open, done: members.length - live.length };
    }).sort((a, b) => b.open.length + b.live.length - (a.open.length + a.live.length) || a.name.localeCompare(b.name));
  }
  const epicWords = e => [e.live.length && plural(e.live.length, "open project"), e.open.length && plural(e.open.length, "open todo")].filter(Boolean).join(" · ");
  const openNoteButton = (label, path, key) => (api.openNote ? button(label, () => api.openNote(path), { link: true, key }) : null);
  function epicFold(e, line) {
    const rows = [...e.live.map(p => line(p)), ...e.open.slice(0, EPIC_ROWS).map(it => taskRow(it))];
    const more = e.open.length > EPIC_ROWS ? `All ${e.open.length} todos` : e.done ? `${e.done} finished` : "Open note";
    const link = openNoteButton(more, e.path, `epicnote|${e.path}`);
    if (link) rows.push(link);
    const f = fold(`epic|${e.path}`, `${e.name} · ${epicWords(e) || `${e.done} finished`}`, rows);
    f.classList.add("vg-hq-epic");
    return f;
  }
  function drawEpics(main, line) {
    const all = epicList(), busy = all.filter(e => e.live.length || e.open.length), rest = all.filter(e => !busy.includes(e) && e.done);
    if (!all.length) return main.append(empty("No epic notes yet. An epic is a note with type: epic.", ["Show stages", () => setWorkView("stages")]));
    main.append(busy.length ? sheet(busy.map(e => epicFold(e, line)), "vg-hq-stage vg-hq-epics") : empty("Nothing open in any epic."));
    if (rest.length) main.append(fold("epics-done", `Nothing open (${rest.length})`, rest.map(e => epicFold(e, line))));
  }
  const workView = () => (world.workView === "stages" ? "stages" : "epics");
  const setWorkView = v => { world.workView = v; workOnly = ""; saveWorld(); render(); };
  // the To do screen's card: the busiest epics, one press from the whole list
  function epicsSheet() {
    const busy = epicList().filter(e => e.live.length || e.open.length);
    if (!busy.length) return null;
    const show = key => () => { world.workView = "epics"; saveWorld(); if (key) folds.add(key); setScreen("work"); };
    return sheet([kick("Epics", button(`All ${busy.length}`, show(), { link: true, key: "allepics" })),
      ...busy.slice(0, 5).map(e => button(`${e.name} · ${epicWords(e)}`, show(`epic|${e.path}`), { link: true, key: `epiccard|${e.path}` }))], "vg-hq-epiccard");
  }
  SCREEN.work = main => {
    const all = live(), age = p => daysAgo(p.updated), quietDays = p => !waitingOn(p) && age(p) > 21;
    const moved = all.filter(p => age(p) !== null && age(p) <= 7).length, missing = all.filter(p => !waitingOn(p) && !p.next).sort((a, b) => (age(a) ?? 999) - (age(b) ?? 999));
    main.append(title(NAME.work, `${plural(all.length, "open project")} · ${moved ? plural(moved, "project note") : "no project note"} edited in the last 7 days`));
    main.append(filters([["Epics", "epics"], ["Stages", "stages"]].map(([label, v]) => [label, workView() === v && !workOnly, () => setWorkView(v)])));
    // the stage filter lists the stages that hold something, and the one chosen
    const kinds = [["", "All stages", () => true], ...STAGES, ["stale", "Not edited in 3 weeks", quietDays]];
    if (!kinds.some(k => k[0] === workOnly)) workOnly = "";
    const byEpic = workView() === "epics" && !workOnly;
    if (!byEpic) main.append(filters(kinds.filter(([k, , test]) => !k || k === workOnly || all.some(test)).map(([k, label, test]) => [`${label} ${all.filter(test).length}`, workOnly === k, () => { workOnly = k; render(); }])));
    const shown = all.filter(kinds.find(k => k[0] === workOnly)[2]);
    // a row says what its section does not: the system, the next step or who it waits on, and how old it is
    const who = p => (p.approver ? `Waiting on ${p.approver}` : "Waiting on approval");
    // on a narrow pane the age joins the line under the title, so the title keeps the width beside the action
    const line = (p, lead) => {
      const when = waitingOn(p) ? waitedWords(p) || "no date" : age(p) === null ? "no date" : `edited ${agoWords(age(p))}`, under = narrow() && !lead;
      return row(p, {
        pill: /investigation/.test(p.status) ? p.state : "",
        sub: [areaOf(p), waitingOn(p) ? who(p) : p.next ? `Next: ${p.next}` : "No next step", under && when].filter(Boolean).join(" · "),
        right: under ? "" : when,
        action: lead ? undefined : rowAction(p),
      });
    };
    if (byEpic) return drawEpics(main, line);
    if (!shown.length) return main.append(empty(all.length ? "No projects in this stage." : "No open projects.", workOnly || systemOnly ? ["Show all stages", () => { workOnly = ""; systemOnly = ""; render(); }] : [`Go to ${NAME.today}`, () => setScreen("today")]));
    // the project to unblock leads, and is not listed again in its stage
    const lead = workOnly ? null : unblockFirst(shown);
    if (lead) main.append(unblockSheet(lead, line));
    const rest = shown.filter(p => p !== lead), quiet = workOnly ? [] : rest.filter(p => !waitingOn(p) && age(p) > 90);
    const recent = list => [...list].sort((a, b) => (age(a) ?? 999) - (age(b) ?? 999));
    // each stage that holds something: what waits, oldest first; the rest, most recently edited first. An empty stage is not drawn.
    STAGES.forEach(([k, name, test], n) => {
      const list = rest.filter(p => test(p) && !quiet.includes(p)); if (!list.length) return;
      const lack = missing.filter(p => list.includes(p));
      const action = n ? (lack.length && api.setProjectNext ? button(`Write next steps (${lack.length})`, () => nextSteps(lack), { key: `nextsteps|${name}` }) : null) : reviewAll(longestFirst(list), name);
      const box = section(name, list.length, action, (n ? recent(list) : longestFirst(list)).map(p => line(p)), "vg-hq-stage");
      box.dataset.stage = k;
      main.append(box);
    });
    if (quiet.length) { const q = fold("quiet", `Not edited for 3 months (${quiet.length})`, recent(quiet).map(p => line(p))); q.classList.add("vg-hq-quiet"); main.append(q); }
  };
