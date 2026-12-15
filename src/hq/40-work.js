  // ---- Work: every live project as one list by stage. The project to unblock leads; every other row says its system,
  // its next step or who it waits on, and its age, and carries one action. Everything else about a project is in its panel.
  const asItem = p => Object.assign(p, { key: `project|${p.path}`, kind: "project", state: p.status.replace(/-/g, " ") });
  // every project, the ones made from todos included: theirs carry the steps still open in the journals
  function everyProject() {
    const made = new Map(epicList().flatMap(e => e.goals.concat(e.reached)).filter(g => !g.project).map(g => [g.path, g]));
    return projects().filter(p => !p.epic && (!p.goal || made.has(p.path)))
      .map(p => (p.goal ? Object.assign({}, p, { tasks: made.get(p.path).items, ticked: made.get(p.path).done, next: made.get(p.path).next }) : p));
  }
  const everyLive = () => everyProject().filter(p => (p.group === "active" || p.group === "waiting") && bySystem(p)).map(asItem);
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
    return sheet([kick("Move this next", node(`<small>${esc(why)}</small>`)), lead, ...(act ? [bar] : [])], "vg-hq-lead vg-hq-unblock");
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
  // small ones first (2 to 7 steps), then single steps, then the long ones, then the odds and ends
  const goalRank = g => (g.odds ? 3 : g.steps === 1 ? 1 : g.steps <= 7 ? 0 : 2);
  const goalList = () => epicList().flatMap(e => e.goals).sort((a, b) => goalRank(a) - goalRank(b) || b.done / (b.done + b.steps) - a.done / (a.done + a.steps) || a.steps - b.steps || a.name.localeCompare(b.name));
  function epicList() {
    const all = projects(), byPath = new Map(all.map(p => [p.path, p])), todos = openTodos();
    const match = list => list.map(t => todos.get(`${t.day}|${VGRules.plainTask(t.text).toLowerCase()}`)).filter(Boolean).filter(inScope).filter(bySystem);
    return all.filter(p => p.epic).map(p => {
      const listed = p.epic.notes.map(m => byPath.get(m)).filter(Boolean), made = listed.filter(m => m.goal), members = listed.filter(m => !m.goal).filter(bySystem);
      const live = members.filter(m => m.group === "active" || m.group === "waiting").map(asItem);
      const open = match(p.epic.todos);
      const finished = members.filter(m => !live.includes(m) && !/cancel|reject|supersed/.test(m.status)).map(asItem);
      const ticked = p.epic.done + members.reduce((n, m) => n + (m.ticked || 0), 0), left = open.length + live.reduce((n, m) => n + (m.tasks || []).length, 0);
      // a goal is something you can finish: a small project made from todos, or a project note with open steps
      const goals = made.map(m => ({ key: m.path, name: m.title, area: p.title, epic: p.path, path: m.path, items: match(m.goal.todos), done: m.goal.done, odds: m.goal.odds, related: m.goal.related || [] }))
        .filter(g => g.items.length || g.done).map(g => Object.assign(g, { steps: g.items.length, next: g.items.length ? g.items[0].title : "" }))
        .concat(members.filter(m => (m.tasks || []).length && live.some(it => it.path === m.path))
          .map(m => ({ key: m.path, name: m.title, area: p.title, epic: p.path, path: m.path, project: m, steps: m.tasks.length, done: m.ticked || 0, next: m.tasks[0].title })));
      return { path: p.path, name: p.title, live, open, finished, ticked, left, goals: goals.filter(g => g.steps), reached: goals.filter(g => !g.steps) };
    }).sort((a, b) => b.open.length + b.live.length - (a.open.length + a.live.length) || a.name.localeCompare(b.name));
  }
  const epicWords = e => [e.live.length && plural(e.live.length, "open project"), e.open.length && plural(e.open.length, "open todo")].filter(Boolean).join(" · ");
  const openNoteButton = (label, path, key) => (api.openNote ? button(label, () => api.openNote(path), { link: true, key }) : null);
  let epicOpen = "";
  // one goal's card: its name, the very next step, and how few are left
  function goalTile(g, key) {
    const t = button("", () => showEpic(g.epic, g.key), { link: true, key });
    t.classList.add("vg-hq-tile");
    t.innerHTML = `<b>${esc(g.name)}</b>${g.next ? `<span class="vg-hq-next">${esc(g.next)}</span>` : ""}<small>${esc(`${g.steps ? `${plural(g.steps, "step")} left` : `${g.done} done`} · ${g.area}`)}</small>`;
    if (g.done) t.append(progress(g.done, g.done + g.steps));
    return t;
  }
  function drawGoal(main, g, line) {
    const box = node('<div class="vg-hq-epic vg-hq-goal"></div>'), head = node('<div class="vg-hq-epichead"></div>');
    head.append(heading(g.name), node(`<p class="vg-hq-rest">${esc(`${plural(g.steps, "step")} left${g.done ? `, ${g.done} done` : ""} · ${g.area}`)}</p>`));
    if (g.done) head.append(progress(g.done, g.done + g.steps));
    const steps = g.project ? [line(asItem(g.project)), sheet(g.project.tasks.map(t => node(`<p class="vg-hq-rest">${esc(t.title)}</p>`)), "vg-hq-stage")]
      : [sheet(g.items.map(it => taskRow(it)), "vg-hq-stage")];
    box.append(tools(button("← All projects", () => { epicOpen = goalOpen = ""; render(); }, { link: true, key: "epicback" }),
      button(g.area, () => { goalOpen = ""; render(); }, { link: true, key: "goalarea" }),
      openNoteButton(g.steps ? "Open note" : "See what was done", g.path, "goalnote")), head, ...(g.steps ? steps : []));
    if (api.openNote && (g.related || []).length) box.append(sheet([heading("Related"), ...g.related.map(r => {
      const line = tools(...r.links.map(l => button(l.name, () => api.openNote(l.path), { link: true, key: `related|${l.path}` })));
      line.prepend(node(`<span class="vg-hq-rest">${esc(r.label)}</span>`));
      return line;
    })], "vg-hq-stage"));
    main.append(box);
  }
  // one card for an epic wherever it shows: its name, what is open, and how far along it is
  function epicTile(e, pick, key) {
    const t = button("", pick, { link: true, key });
    t.classList.add("vg-hq-tile");
    t.innerHTML = `<b>${esc(e.name)}</b><small>${esc(epicWords(e) || plural(e.finished.length, "finished project"))}</small>`;
    if (e.ticked + e.left) t.append(progress(e.ticked, e.ticked + e.left));
    return t;
  }
  let goalOpen = "";
  const showEpic = (path, goal = "") => { epicOpen = path; goalOpen = goal; workOnly = ""; setScreen("work"); };
  function drawEpic(main, e, line) {
    const half = (name, count, rows, none) => sheet([heading(name, count), ...(rows.length ? rows : [node(`<p class="vg-hq-rest">${none}</p>`)])], "vg-hq-stage");
    const box = node('<div class="vg-hq-epic"></div>'), cols = node('<div class="vg-hq-epiccols"></div>');
    const head = node('<div class="vg-hq-epichead"></div>');
    head.append(heading(e.name));
    if (e.ticked + e.left) head.append(node(`<p class="vg-hq-rest">${e.ticked} done, ${e.left} open</p>`), progress(e.ticked, e.ticked + e.left));
    cols.append(half("Open projects", e.live.length, e.live.map(p => line(p)), "None open."), half("Open todos", e.open.length, e.open.map(it => taskRow(it)), "None open."));
    box.append(tools(button("← All projects", () => { epicOpen = ""; render(); }, { link: true, key: "epicback" }),
      api.setProjectStatus ? button("Board", () => { areaOnly = e.path; epicOpen = ""; setWorkView("board"); }, { link: true, key: `epicboard|${e.path}` }) : null,
      openNoteButton("Open note", e.path, `epicnote|${e.path}`)), head, cols);
    if (e.reached.length) box.append(fold(`epicreached|${e.path}`, `Finished goals (${e.reached.length})`, e.reached.map(g => goalTile(g, `goal|${g.key}`))));
    if (e.finished.length) box.append(fold(`epicfin|${e.path}`, `Finished projects (${e.finished.length})`, e.finished.map(p => row(p, { sub: areaOf(p) }))));
    main.append(box);
  }
  function drawEpics(main, line) {
    const one = epicList().find(e => e.path === epicOpen);
    if (!one) { epicOpen = goalOpen = ""; return false; }
    const goal = one.goals.concat(one.reached).find(g => g.key === goalOpen);
    if (goal) drawGoal(main, goal, line); else drawEpic(main, one, line);
    return true;
  }
  const VIEWS = [["List", "list"], ["Board", "board"]];
  const workView = () => (world.workView === "board" ? "board" : "list");
  const setWorkView = v => { world.workView = v; workOnly = ""; epicOpen = goalOpen = ""; saveWorld(); render(); };
  // the To do screen's card: the busiest epics, one press from the whole list
  function epicsSheet() {
    const goals = goalList();
    if (!goals.length) return null;
    return sheet([kick("Goals", button(`All ${goals.length}`, () => showEpic(""), { link: true, key: "allepics" })),
      ...goals.slice(0, 3).map(g => goalTile(g, `epiccard|${g.key}`))], "vg-hq-epiccard");
  }
  // ---- One card for a project wherever it is listed. The layouts differ only in where the cards sit.
  const DONE_CARDS = 12, STAGE_ROWS = 12;
  const BOARD = [["planned", "Planned", "planned"], ["active", "In progress", "in-progress"], ["waiting", "Waiting on approval", "pending-approval"], ["closed", "Finished", "complete"]];
  const columnFor = p => (["active", "waiting", "closed"].includes(p.group) ? p.group : "planned");
  let areaOnly = "";
  const epicNotes = () => projects().filter(p => p.epic);
  function areaNames() {
    const of = new Map();
    epicNotes().forEach(e => e.epic.notes.forEach(m => of.set(m, e.title)));
    return of;
  }
  const inArea = p => { const e = epicNotes().find(x => x.path === areaOnly); return !e || e.epic.notes.includes(p.path); };
  const who = p => (p.approver ? `Waiting on ${p.approver}` : "Waiting on approval");
  const ageOf = p => daysAgo(p.updated);
  const whenWords = p => (waitingOn(p) ? waitedWords(p) || "no date" : ageOf(p) === null ? "no date" : `edited ${agoWords(ageOf(p))}`);
  async function moveCard(item, col, name, status) {
    const p = projects().find(x => x.path === item.path);
    if (!p || columnFor(p) === col || !api.setProjectStatus) return;
    const open = (p.tasks || []).length;
    if (col === "closed" && open && !(await dialog("Mark finished?", `${p.title} has ${plural(open, "open todo")}. Finishing the project closes them.`, "Mark finished"))) return;
    await projectStatus(asItem(p), status, `Moved to ${name}`);
  }
  // a project made from todos opens on its steps and follows them, so it is not dragged; any other opens its actions
  function card(p, areas) {
    const open = (p.tasks || []).length, total = open + (p.ticked || 0), under = narrow();
    const when = p.goal ? (open ? plural(open, "step") + " left" : "finished") : whenWords(p);
    const epic = p.goal && epicNotes().find(e => e.epic.notes.includes(p.path));
    const r = row(asItem(p), {
      pill: /investigation/.test(p.status) ? p.state : "",
      sub: [areas.get(p.path) || areaOf(p), waitingOn(p) ? who(p) : p.next ? `Next: ${p.next}` : p.group === "closed" ? "" : "No next step", under && when].filter(Boolean).join(" · "),
      right: under ? "" : when,
      action: p.goal || p.group === "closed" ? undefined : rowAction(p),
      open: epic ? () => showEpic(epic.path, p.path) : undefined,
    });
    r.classList.add("vg-hq-card-row");
    if (total) r.append(progress(p.ticked || 0, total));
    return p.goal ? r : movable(r, p);
  }
  const cardList = rows => { const g = node('<div class="vg-hq-pcards"></div>'); g.append(...rows); return g; };
  // the newest finished first; what was touched last leads a column
  const moved = (a, b) => String(b.updated || b.created || "").localeCompare(String(a.updated || a.created || ""));
  function drawBoard(main, shown, areas) {
    const board = node('<div class="vg-hq-board"></div>');
    BOARD.forEach(([col, name, status]) => {
      const list = shown.filter(p => columnFor(p) === col).sort(moved), limit = col === "closed" ? DONE_CARDS : STAGE_ROWS;
      const rows = list.length ? [cardList(list.slice(0, limit).map(p => card(p, areas)))] : [node('<p class="vg-hq-rest">None.</p>')];
      if (list.length > limit) rows.push(fold(`lane|${col}`, `${list.length - limit} more`, [cardList(list.slice(limit).map(p => card(p, areas)))]));
      // one column is one long scroll on a phone, so each lane folds there; In progress starts open
      if (narrow() && !folds.has("lanes-set")) folds.add("lanes-set").add("phonelane|active");
      const body = narrow() ? [fold(`phonelane|${col}`, `${name} (${list.length})`, rows)] : [heading(name, list.length), ...rows];
      const box = zone(sheet(body, "vg-hq-lane"), item => moveCard(item, col, name, status));
      box.dataset.lane = col;
      board.append(box);
    });
    main.append(board);
  }
  // List: the same cards, grouped by stage. The project to unblock leads and is not listed again.
  function drawList(main, shown, areas, all, line) {
    const open = shown.filter(p => columnFor(p) === "active" || columnFor(p) === "waiting");
    const lead = workOnly ? null : unblockFirst(open.filter(p => !p.goal));
    if (lead) main.append(unblockSheet(lead, line));
    const rest = open.filter(p => p !== lead), quiet = workOnly ? [] : rest.filter(p => !p.goal && !waitingOn(p) && ageOf(p) > 90);
    const recent = list => [...list].sort((a, b) => (ageOf(a) ?? 999) - (ageOf(b) ?? 999));
    // in progress: a few steps left first, so the next thing to finish is at the top
    const rank = p => { const n = (p.tasks || []).length; return n > 1 && n <= 7 ? 0 : n === 1 ? 1 : n ? 2 : 3; };
    const closest = list => recent(list).sort((a, b) => rank(a) - rank(b));
    const missing = all.filter(p => !p.goal && !waitingOn(p) && !p.next).sort((a, b) => (ageOf(a) ?? 999) - (ageOf(b) ?? 999));
    const more = (key, label, list) => fold(key, label, [cardList(list.map(p => card(p, areas)))]);
    // each stage that holds something: what waits, oldest first. An empty stage is not drawn.
    STAGES.forEach(([k, name, test], n) => {
      const list = rest.filter(p => test(p) && !quiet.includes(p)); if (!list.length) return;
      const lack = missing.filter(p => list.some(x => x.path === p.path));
      const action = n ? (lack.length && api.setProjectNext ? button(`Write next steps (${lack.length})`, () => nextSteps(lack), { key: `nextsteps|${name}` }) : null) : reviewAll(longestFirst(list), name);
      const ordered = n ? closest(list) : longestFirst(list), kids = [cardList(ordered.slice(0, STAGE_ROWS).map(p => card(p, areas)))];
      if (ordered.length > STAGE_ROWS) kids.push(more(`stage|${k}`, `${ordered.length - STAGE_ROWS} more`, ordered.slice(STAGE_ROWS)));
      const box = section(name, list.length, action, kids, "vg-hq-stage");
      box.dataset.stage = k;
      main.append(box);
    });
    if (quiet.length) { const q = more("quiet", `Not edited for 3 months (${quiet.length})`, recent(quiet)); q.classList.add("vg-hq-quiet"); main.append(q); }
    if (workOnly) return;
    const planned = shown.filter(p => columnFor(p) === "planned"), done = shown.filter(p => columnFor(p) === "closed").sort(moved);
    if (planned.length) main.append(more("planned", `Planned (${planned.length})`, recent(planned)));
    if (done.length) main.append(more("finished-projects", `Finished (${done.length})`, done));
  }
  SCREEN.work = main => {
    const all = live(), quietDays = p => !waitingOn(p) && ageOf(p) > 21;
    const fresh = all.filter(p => !p.goal && ageOf(p) !== null && ageOf(p) <= 7).length;
    main.append(title(NAME.work, `${plural(all.length, "open project")} · ${fresh ? plural(fresh, "project note") : "no project note"} edited in the last 7 days`));
    // the narrower filters are set from elsewhere (To do's "All approvals") and cleared here
    const kinds = [["", "", () => true], ...STAGES, ["stale", "Not edited in 3 weeks", quietDays]];
    if (!kinds.some(k => k[0] === workOnly)) workOnly = "";
    // a row for the lead item and the drill-ins says what its section does not
    const line = (p, lead) => row(p, { sub: [areaOf(p), waitingOn(p) ? who(p) : p.next ? `Next: ${p.next}` : "No next step", narrow() && !lead && whenWords(p)].filter(Boolean).join(" · "),
      right: narrow() && !lead ? "" : whenWords(p), action: lead ? undefined : rowAction(p) });
    if (epicOpen && drawEpics(main, line)) return;
    main.append(filters(VIEWS.map(([label, v]) => [label, workView() === v, () => setWorkView(v)])));
    const epics = epicNotes(), area = epics.find(e => e.path === areaOnly);
    const picker = epics.length ? button(area ? `Area: ${area.title}` : "All areas", async () => {
      const path = await chooseFrom("Show one area", "Area", epics.map(e => ({ label: e.title, value: e.path })).sort((a, b) => a.label.localeCompare(b.label)));
      if (path) { areaOnly = path; render(); }
    }, { key: "areapick" }) : null;
    const only = kinds.find(k => k[0] === workOnly);
    main.append(tools(picker,
      area ? button("Area details", () => showEpic(area.path), { link: true, key: "areaopen" }) : null,
      area ? button("Show every area", () => { areaOnly = ""; render(); }, { link: true, key: "areaall" }) : null,
      workOnly ? button(`Show all, not only ${only[1].toLowerCase()}`, () => { workOnly = ""; render(); }, { link: true, key: "onlyall" }) : null));
    const shown = everyProject().filter(p => inScope(p) && bySystem(p) && inArea(p) && !/cancel|reject|supersed/.test(p.status)).map(asItem).filter(only[2]);
    if (workView() === "board" && !workOnly) return drawBoard(main, shown, areaNames());
    if (!shown.length) return main.append(empty(all.length ? "No projects here." : "No open projects.", workOnly || systemOnly || areaOnly ? ["Show every project", () => { workOnly = systemOnly = areaOnly = ""; render(); }] : [`Go to ${NAME.today}`, () => setScreen("today")]));
    drawList(main, shown, areaNames(), all, line);
  };
