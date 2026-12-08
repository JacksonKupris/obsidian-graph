  // ---- Today: what you chose, what to choose from, and what is waiting on you
  const SIGNALS = [[/fail|\bbug\b(?! report)|broken|not working|wrong|issue|error|stopp/i, 4, "mentions a fault"], [/bill|cancel|cost|payment|charge|licen[cs]e/i, 2, "mentions money"], [/security|ssl|certificate|password|mfa|backup/i, 2, "mentions security"]];
  const urgent = it => it.urgent || SIGNALS.some(s => s[0].test(it.title));
  const carried = () => LIST.filter(it => it.kind === "carried" && inSystem(it) && !isChosen(it));
  function suggestions() {
    return [...LIST.filter(it => it.kind === "plan" && inSystem(it) && !isChosen(it)), ...carried().filter(it => it.age <= 45 && workNews(it))]
      .map(it => { const hit = SIGNALS.find(s => s[0].test(it.title));
        return { it, score: (hit ? hit[1] : 0) + (it.urgent ? 20 : 0) + (it.kind === "plan" ? 3 : Math.max(0, 14 - it.age) / 14), why: it.kind === "plan" ? "planned in your last standup" : `${hit ? hit[2] : "recent"} · ${agoWords(it.age)}` }; })
      .sort((a, b) => b.score - a.score).slice(0, 3);
  }
  const todays = () => { const picked = chosen(); return [...picked, ...LIST.filter(it => it.kind === "task" && !picked.some(c => c.key === it.key))]; };
  const tickFor = it => (VGActions.todayWhen(it, ctx()) ? () => run(it, "main") : null);
  const taskRow = (it, o) => row(it, { tick: tickFor(it), ...o });
  const SCREEN = {};
  SCREEN.today = main => {
    const mine = todays().filter(inSystem), done = doneRows().filter(x => x.day === day()), hour = now().getHours();
    main.append(title(hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening", `${now().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} · ${plural(done.length, "thing")} done so far`));
    main.append(heading("Today", mine.length), ...mine.map(it => taskRow(it, { chip: true, sub: split(it.title)[1] })));
    if (!mine.length) main.append(empty("Nothing chosen yet. Pick from below, or type above."));
    if (done.length) main.append(fold("done", `Done today (${done.length})`, done.map(x => row(x))));
    const pile = carried(), picks = suggestions();
    if (picks.length) main.append(heading("Plan today"), ...picks.map(({ it, why }) => taskRow(it, { sub: why, action: api.hqFocus ? ["+ Today", () => choose(it, true)] : undefined })));
    if (pile.length) {
      const recent = pile.filter(it => it.age <= 14), old = pile.filter(it => it.age > 30), oldUrgent = old.filter(urgent), oldOther = old.filter(it => !urgent(it));
      const card = node(`<div class="vg-hq-plan"><p><b>${pile.length} carried over</b></p></div>`);
      if (recent.length) card.append(button(`Review the last 2 weeks (${recent.length})`, () => review(recent, "Last 2 weeks"), { key: "review" }));
      if (oldUrgent.length) card.append(button(`Check ${plural(oldUrgent.length, "old urgent one")}`, () => review(oldUrgent, "Old and urgent"), { link: true, key: "oldurgent" }));
      if (oldOther.length && api.hqMark) card.append(button(`Set aside ${plural(oldOther.length, "other old one")}`, () => setAside(oldOther), { link: true, key: "setaside" }));
      main.append(card, ...[...group(pile)].map(([area, items]) => fold("pile" + area, `${area || "Other"} (${items.length})`, items.map(it => taskRow(it, { right: agoWords(it.age) })))));
    }
    const someday = VGRules.hqPutOff(DATA, { review: STATE.review, today: day() }).filter(it => String(marks()[it.key]) === SOMEDAY);
    if (someday.length) main.append(fold("someday", `Someday (${someday.length})`, someday.map(it => row(it, { action: ["Bring back", async () => { await api.hqMark(it.key, null); relist(); render(); toast("Brought back"); }] }))));
  };
  async function setAside(items) {
    if (!await ctx().ask("Set aside", `Move ${plural(items.length, "task")} older than 30 days to Someday? They stay in their journals.`, "Move them")) return;
    for (const it of items) { await api.hqMark(it.key, SOMEDAY); takeOff(it.key); }
    relist(); render();
    toast(`Moved ${items.length} to Someday`, async () => { for (const it of items) { await api.hqMark(it.key, null); goneAt.delete(it.key); } relist(); render(); });
  }
  function group(items) {
    const g = new Map(); items.forEach(i => { const a = areaOf(i); if (!g.has(a)) g.set(a, []); g.get(a).push(i); });
    return [...g].sort((a, b) => (a[0] === "") - (b[0] === "") || b[1].length - a[1].length);
  }
  // beside Today (under it on a narrow pane): approvals and everything else only you can decide
  function sideLists() {
    const out = [], wait = projects().filter(waitingOn), needs = LIST.filter(it => it.group === "needs" && it.kind !== "approval");
    if (wait.length) {
      out.push(heading("Waiting on approval", wait.length), ...wait.slice(0, 3).map(p => row(asItem(p), { sub: "", right: p.created ? `created ${daysAgo(p.created)}d ago` : "" })));
      if (wait.length > 3) out.push(button(`All ${wait.length}`, () => { workOnly = "approval"; setScreen("work"); }, { link: true, key: "allapprovals" }));
    }
    if (needs.length) {
      out.push(heading("Needs you", needs.length), ...needs.slice(0, 5).map(it => row(it, { sub: it.why })));
      if (needs.length > 5) out.push(fold("needs", `${needs.length - 5} more`, needs.slice(5).map(it => row(it, { sub: it.why }))));
    }
    return out;
  }
