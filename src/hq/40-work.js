  // ---- Work: every live project as one list by stage. The project to unblock leads; every other row says its system,
  // its next step or who it waits on, and its age, and carries one action. Everything else about a project is in its panel.
  const asItem = p => Object.assign(p, { key: `project|${p.path}`, kind: "project", state: p.status.replace(/-/g, " ") });
  const everyLive = () => projects().filter(p => !p.epic && !p.goal && (p.group === "active" || p.group === "waiting") && bySystem(p)).map(asItem);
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
    box.append(tools(button("← All goals", () => { epicOpen = goalOpen = ""; render(); }, { link: true, key: "epicback" }),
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
  const showEpic = (path, goal = "") => { world.workView = "epics"; epicOpen = path; goalOpen = goal; workOnly = ""; saveWorld(); setScreen("work"); };
  function drawEpic(main, e, line) {
    const half = (name, count, rows, none) => sheet([heading(name, count), ...(rows.length ? rows : [node(`<p class="vg-hq-rest">${none}</p>`)])], "vg-hq-stage");
    const box = node('<div class="vg-hq-epic"></div>'), cols = node('<div class="vg-hq-epiccols"></div>');
    const head = node('<div class="vg-hq-epichead"></div>');
    head.append(heading(e.name));
    if (e.ticked + e.left) head.append(node(`<p class="vg-hq-rest">${e.ticked} done, ${e.left} open</p>`), progress(e.ticked, e.ticked + e.left));
    cols.append(half("Open projects", e.live.length, e.live.map(p => line(p)), "None open."), half("Open todos", e.open.length, e.open.map(it => taskRow(it)), "None open."));
    box.append(tools(button("← All epics", () => { epicOpen = ""; render(); }, { link: true, key: "epicback" }),
      api.setProjectStatus ? button("Board", () => { boardEpic = e.path; setWorkView("board"); }, { link: true, key: `epicboard|${e.path}` }) : null,
      openNoteButton("Open note", e.path, `epicnote|${e.path}`)), head, cols);
    if (e.reached.length) box.append(fold(`epicreached|${e.path}`, `Finished goals (${e.reached.length})`, e.reached.map(g => goalTile(g, `goal|${g.key}`))));
    if (e.finished.length) box.append(fold(`epicfin|${e.path}`, `Finished projects (${e.finished.length})`, e.finished.map(p => row(p, { sub: areaOf(p) }))));
    main.append(box);
  }
  function drawEpics(main, line) {
    const all = epicList(), one = all.find(e => e.path === epicOpen);
    const goal = one && one.goals.concat(one.reached).find(g => g.key === goalOpen);
    if (goal) return drawGoal(main, goal, line);
    if (one) return drawEpic(main, one, line);
    const busy = all.filter(e => e.live.length || e.open.length), rest = all.filter(e => !busy.includes(e) && (e.finished.length || e.reached.length));
        const grid = list => { const g = node('<div class="vg-hq-epicgrid"></div>'); g.append(...list.map(e => epicTile(e, () => { epicOpen = e.path; render(); }, `epic|${e.path}`))); return g; };
    const goals = goalList(), goalGrid = list => { const g = node('<div class="vg-hq-epicgrid"></div>'); g.append(...list.map(x => goalTile(x, `goal|${x.key}`))); return g; };
    main.append(goals.length ? goalGrid(goals.slice(0, 6)) : empty("Nothing open in any epic."));
    if (goals.length > 6) main.append(fold("goals-more", "More goals", [goalGrid(goals.slice(6))]));
    const reached = all.flatMap(e => e.reached).sort((a, b) => b.done - a.done);
    if (reached.length) main.append(fold("goals-done", `Finished (${reached.length})`, [goalGrid(reached)]));
    if (busy.length) main.append(fold("areas", `By area (${busy.length})`, [grid(busy)]));
    if (rest.length) main.append(fold("epics-done", `Nothing open (${rest.length})`, [grid(rest)]));
  }
  const VIEWS = [["Goals", "epics"], ["Board", "board"], ["Stages", "stages"]];
  // with no epic notes there is no Epics view: Projects opens on the stages, as it did before there were epics
  const views = () => (projects().some(p => p.epic) ? VIEWS : VIEWS.filter(v => v[1] !== "epics"));
  const workView = () => (views().some(v => v[1] === world.workView) ? world.workView : views().some(v => v[1] === "epics") ? "epics" : "stages");
  const setWorkView = v => { world.workView = v; workOnly = ""; epicOpen = goalOpen = ""; saveWorld(); render(); };
  // the To do screen's card: the busiest epics, one press from the whole list
  function epicsSheet() {
    const goals = goalList();
    if (!goals.length) return null;
    return sheet([kick("Goals", button(`All ${goals.length}`, () => showEpic(""), { link: true, key: "allepics" })),
      ...goals.slice(0, 3).map(g => goalTile(g, `epiccard|${g.key}`))], "vg-hq-epiccard");
  }
  // ---- Board: a column for each stage. A card dragged to another column takes that column's status; the same moves are
  // in the card's panel for the keyboard and for touch.
  const DONE_CARDS = 12, STAGE_ROWS = 8;
  const BOARD = [["planned", "Planned", "planned"], ["active", "In progress", "in-progress"], ["waiting", "Waiting", "pending-approval"], ["closed", "Finished", "complete"]];
  const columnFor = p => (["active", "waiting", "closed"].includes(p.group) ? p.group : "planned");
  let boardEpic = "";
  async function moveCard(item, col, name, status) {
    const p = projects().find(x => x.path === item.path);
    if (!p || columnFor(p) === col || !api.setProjectStatus) return;
    const open = (p.tasks || []).length;
    if (col === "closed" && open && !(await dialog("Mark finished?", `${p.title} has ${plural(open, "open todo")}. Finishing the project closes them.`, "Mark finished"))) return;
    await projectStatus(asItem(p), status, `Moved to ${name}`);
  }
  function card(p, epicOf) {
    const open = (p.tasks || []).length, total = open + (p.ticked || 0);
    const r = row(asItem(p), { sub: [epicOf.get(p.path) || areaOf(p), p.next && `Next: ${p.next}`].filter(Boolean).join(" · "), right: total ? `${p.ticked || 0}/${total}` : "" });
    r.classList.add("vg-hq-card-row");
    if (total) r.append(progress(p.ticked || 0, total));
    return movable(r, p);
  }
  function drawBoard(main) {
    const all = projects(), epics = all.filter(p => p.epic), epicOf = new Map();
    epics.forEach(e => e.epic.notes.forEach(m => epicOf.set(m, e.title)));
    const chosenEpic = epics.find(e => e.path === boardEpic);
    const shown = all.filter(p => !p.epic && !p.goal && bySystem(p) && !/cancel|reject|supersed/.test(p.status) && (!chosenEpic || chosenEpic.epic.notes.includes(p.path)));
    if (epics.length) main.append(tools(
      button(chosenEpic ? `Epic: ${chosenEpic.title}` : "All epics", async () => {
        const path = await chooseFrom("Show one epic", "Epic", epics.map(e => ({ label: e.title, value: e.path })).sort((a, b) => a.label.localeCompare(b.label)));
        if (path) { boardEpic = path; render(); }
      }, { key: "boardepic" }),
      chosenEpic ? button("Show all", () => { boardEpic = ""; render(); }, { link: true, key: "boardall" }) : null));
    const board = node('<div class="vg-hq-board"></div>');
    const moved = (a, b) => String(b.updated || b.created || "").localeCompare(String(a.updated || a.created || ""));
    BOARD.forEach(([col, name, status]) => {
      const list = shown.filter(p => columnFor(p) === col).sort(moved), cards = col === "closed" ? list.slice(0, DONE_CARDS) : list;
      const rows = cards.length ? cards.map(p => card(p, epicOf)) : [node('<p class="vg-hq-rest">None.</p>')];
      if (list.length > cards.length) rows.push(fold(`lane|${col}`, `${list.length - cards.length} more`, list.slice(DONE_CARDS).map(p => card(p, epicOf))));
      // one column is one long scroll on a phone, so each lane folds there; In progress starts open
      if (narrow() && !folds.has("lanes-set")) folds.add("lanes-set").add("phonelane|active");
      const body = narrow() ? [fold(`phonelane|${col}`, `${name} (${list.length})`, rows)] : [heading(name, list.length), ...rows];
      const box = zone(sheet(body, "vg-hq-lane"), item => moveCard(item, col, name, status));
      box.dataset.lane = col;
      board.append(box);
    });
    main.append(board);
  }
  SCREEN.work = main => {
    const all = live(), age = p => daysAgo(p.updated), quietDays = p => !waitingOn(p) && age(p) > 21;
    const moved = all.filter(p => age(p) !== null && age(p) <= 7).length, missing = all.filter(p => !waitingOn(p) && !p.next).sort((a, b) => (age(a) ?? 999) - (age(b) ?? 999));
    main.append(title(NAME.work, `${plural(all.length, "open project")} · ${moved ? plural(moved, "project note") : "no project note"} edited in the last 7 days`));
    main.append(filters(views().map(([label, v]) => [label, workView() === v && !workOnly, () => setWorkView(v)])));
    // the stage filter lists the stages that hold something, and the one chosen
    const kinds = [["", "All stages", () => true], ...STAGES, ["stale", "Not edited in 3 weeks", quietDays]];
    if (!kinds.some(k => k[0] === workOnly)) workOnly = "";
    const byEpic = workView() === "epics" && !workOnly, byBoard = workView() === "board" && !workOnly;
    if (!byEpic && !byBoard) main.append(filters(kinds.filter(([k, , test]) => !k || k === workOnly || all.some(test)).map(([k, label, test]) => [`${label} ${all.filter(test).length}`, workOnly === k, () => { workOnly = k; render(); }])));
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
    if (byBoard) return drawBoard(main);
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
      const rows = (n ? recent(list) : longestFirst(list)).map(p => line(p));
      // a long stage folds, so the next stage is on the same screen
      if (rows.length > STAGE_ROWS) rows.push(fold(`stage|${k}`, `${rows.length - STAGE_ROWS} more`, rows.splice(STAGE_ROWS)));
      const box = section(name, list.length, action, rows, "vg-hq-stage");
      box.dataset.stage = k;
      main.append(box);
    });
    if (quiet.length) { const q = fold("quiet", `Not edited for 3 months (${quiet.length})`, recent(quiet).map(p => line(p))); q.classList.add("vg-hq-quiet"); main.append(q); }
  };
