  // ---- Work: every live project as one list by stage. The project to unblock leads; every other row says its system,
  // its next step or who it waits on, and its age, and carries one action. Everything else about a project is in its panel.
  const asItem = p => Object.assign(p, { key: `project|${p.path}`, kind: "project", state: p.status.replace(/-/g, " ") });
  const everyLive = () => projects().filter(p => (p.group === "active" || p.group === "waiting") && bySystem(p)).map(asItem);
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
    return sheet([kick("Unblock first", node(`<small>${esc(why)}</small>`)), lead, ...(act ? [bar] : [])], "vg-hq-lead vg-hq-unblock");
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
  SCREEN.work = main => {
    const all = live(), age = p => daysAgo(p.updated), quietDays = p => !waitingOn(p) && age(p) > 21;
    const moved = all.filter(p => age(p) !== null && age(p) <= 7).length, missing = all.filter(p => !waitingOn(p) && !p.next).sort((a, b) => (age(a) ?? 999) - (age(b) ?? 999));
    main.append(title(NAME.work, `${plural(all.length, "live project")} · ${moved ? plural(moved, "project note") : "no project note"} edited in the last 7 days`));
    // the stage filter lists the stages that hold something, and the one chosen
    const kinds = [["", "All stages", () => true], ...STAGES, ["stale", "Not edited in 3 weeks", quietDays]];
    if (!kinds.some(k => k[0] === workOnly)) workOnly = "";
    main.append(filters(kinds.filter(([k, , test]) => !k || k === workOnly || all.some(test)).map(([k, label, test]) => [`${label} ${all.filter(test).length}`, workOnly === k, () => { workOnly = k; render(); }])));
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
    if (!shown.length) return main.append(empty(all.length ? "No projects in this stage." : "No live projects.", workOnly || systemOnly ? ["Show all stages", () => { workOnly = ""; systemOnly = ""; render(); }] : [`Go to ${NAME.today}`, () => setScreen("today")]));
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
