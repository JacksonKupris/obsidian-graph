  // ---- Work: every live project, what is waiting for a yes, and what happens next
  const asItem = p => Object.assign(p, { key: `project|${p.path}`, kind: "project", state: p.status.replace(/-/g, " ") });
  const live = () => projects().filter(p => (p.group === "active" || p.group === "waiting") && inSystem(p)).map(asItem);
  SCREEN.work = main => {
    const all = live(), age = p => daysAgo(p.updated), quietDays = p => !waitingOn(p) && age(p) > 21;
    const moved = all.filter(p => age(p) !== null && age(p) <= 7).length, missing = all.filter(p => !waitingOn(p) && !p.next).sort((a, b) => (age(a) ?? 999) - (age(b) ?? 999));
    main.append(title("Work", `${plural(all.length, "live project")} · ${moved ? `${moved} updated in the last 7 days` : "none updated in the last 7 days"}`));
    const kinds = [["", "All", () => true], ["approval", "Needs approval", waitingOn], ["stale", "No update in 3 weeks", quietDays]];
    const bar = filters(kinds.map(([k, label, test]) => [`${label} ${all.filter(test).length}`, workOnly === k, () => { workOnly = k; render(); }]));
    if (missing.length && api.setProjectNext) bar.append(button(`Set next steps (${missing.length})`, () => nextSteps(missing), { key: "nextsteps" }));
    main.append(bar);
    const shown = all.filter(kinds.find(k => k[0] === workOnly)[2]);
    const line = p => row(p, { pill: p.state, sub: p.next ? `Next: ${p.next}` : p.summary || "", right: waitingOn(p) ? (p.created ? `created ${daysAgo(p.created)}d ago` : "") : age(p) === null ? "" : age(p) ? `updated ${age(p)}d` : "updated today" });
    if (!shown.length) main.append(empty("Nothing here. ", workOnly || systemOnly ? ["Show all", () => { workOnly = ""; systemOnly = ""; render(); }] : ["Go to Today", () => setScreen("today")]));
    const waiting = shown.filter(waitingOn), rest = shown.filter(p => !waitingOn(p)), quiet = workOnly ? [] : rest.filter(p => age(p) > 90);
    if (waiting.length) main.append(heading("Needs approval", waiting.length), ...waiting.map(line));
    group(rest.filter(p => !quiet.includes(p))).forEach(([area, items]) => main.append(heading(area || "Other", items.length), ...items.sort((a, b) => (age(a) ?? 999) - (age(b) ?? 999)).map(line)));
    if (quiet.length) main.append(fold("quiet", `Quiet for 3 months (${quiet.length})`, quiet.map(line)));
  };
