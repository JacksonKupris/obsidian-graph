  // ---- Work: every live project, what is waiting for a yes, and what happens next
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
    const lead = line(p), bar = node('<div class="vg-hq-acts"></div>');
    lead.classList.add("vg-hq-leadrow");
    if (act) bar.append(button(act[0], act[1], { primary: true, key: "unblock|main" }));
    return sheet([kick("Unblock first", node(`<small>${esc(why)}</small>`)), lead, ...(act ? [bar] : [])], "vg-hq-lead vg-hq-unblock");
  }
  SCREEN.work = main => {
    const all = live(), age = p => daysAgo(p.updated), quietDays = p => !waitingOn(p) && age(p) > 21;
    const moved = all.filter(p => age(p) !== null && age(p) <= 7).length, missing = all.filter(p => !waitingOn(p) && !p.next).sort((a, b) => (age(a) ?? 999) - (age(b) ?? 999));
    main.append(title(NAME.work, `${plural(all.length, "live project")} · ${moved ? plural(moved, "project note") : "no project note"} edited in the last 7 days`));
    const kinds = [["", "Any stage", () => true], ["approval", "Waiting on approval", waitingOn], ["stale", "Not edited in 3 weeks", quietDays]];
    const bar = filters(kinds.map(([k, label, test]) => [`${label} ${all.filter(test).length}`, workOnly === k, () => { workOnly = k; render(); }]));
    main.append(bar);
    const board = layout === "front" && !workOnly;
    // on the board each stage card offers its own; elsewhere there is one button for all of them
    if (!board && missing.length && api.setProjectNext) main.append(tools(button(`Write next steps for ${plural(missing.length, "project")}`, () => nextSteps(missing), { key: "nextsteps" })));
    const shown = all.filter(kinds.find(k => k[0] === workOnly)[2]);
    // a row under "Waiting on approval" or in a stage card does not say its stage again
    const lanePill = p => (waitingOn(p) || board && /^(in progress|testing)$/.test(p.state) ? "" : p.state);
    const who = p => (waitingOn(p) && p.approver ? `Waiting on ${p.approver}` : "");
    const line = p => row(p, { pill: lanePill(p), sub: layout === "front" ? [who(p), areaOf(p), p.next && `Next: ${p.next}`].filter(Boolean).join(" · ") : [who(p), p.next ? `Next: ${p.next}` : p.summary || ""].filter(Boolean).join(" · "), right: waitingOn(p) ? waitedWords(p) || "no date" : age(p) === null ? "no date" : `edited ${agoWords(age(p))}` });
    if (!shown.length) main.append(empty("Nothing here. ", workOnly || systemOnly ? ["Show all", () => { workOnly = ""; systemOnly = ""; render(); }] : ["Go to Today", () => setScreen("today")]));
    // on the board one card leads with the project to unblock, and it is not listed again in its stage
    const lead = board ? unblockFirst(shown) : null;
    if (lead) main.append(unblockSheet(lead, line));
    const waiting = shown.filter(p => waitingOn(p) && p !== lead), rest = shown.filter(p => !waitingOn(p) && p !== lead), quiet = workOnly ? [] : rest.filter(p => age(p) > 90);
    if (waiting.length && !board) main.append(heading("Waiting on approval", waiting.length), ...waiting.map(line));
    const going = rest.filter(p => !quiet.includes(p));
    if (board) {
      // by stage instead of by system: what waits, what is being built, what is being checked
      const testing = p => /test/.test(p.status), recent = list => list.sort((a, b) => (age(a) ?? 999) - (age(b) ?? 999));
      const lanes = [["Waiting on approval", waiting], ["In progress", going.filter(p => !testing(p))], ["Testing", going.filter(testing)]];
      const cards = columns(lanes.map(([name, list], n) => [name, list.length ? (n ? recent(list) : longestFirst(list)).map(line) : [node('<p class="vg-hq-rest">Nothing here.</p>')]]));
      const steps = (list, name) => { const lack = missing.filter(p => list.includes(p)); return lack.length && api.setProjectNext ? button(`Write next steps (${lack.length})`, () => nextSteps(lack), { key: `nextsteps|${name}` }) : null; };
      [...cards.children].forEach((c, n) => {
        const [name, list] = lanes[n];
        c.classList.add("vg-hq-sheet");
        dress(c.firstElementChild, ["?", "→", "✓"][n], n ? "plain" : "warn", n ? steps(list, name) : reviewAll(longestFirst(list), name));
      });
      main.append(cards);
    }
    else group(going).forEach(([area, items]) => main.append(heading(area || "Other", items.length), ...items.sort((a, b) => (age(a) ?? 999) - (age(b) ?? 999)).map(line)));
    if (quiet.length) {
      const box = fold("quiet", `Not edited for 3 months (${quiet.length})`, quiet.map(line));
      if (layout === "front") box.classList.add("vg-hq-sheet");
      main.append(box);
    }
  };
