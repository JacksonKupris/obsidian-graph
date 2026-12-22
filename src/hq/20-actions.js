  // ---- the actions: one list per kind of thing, used by the row, the panel and the keys alike
  const ctx = () => ({
    api, data: DATA,
    ask: opts.ask || ((t, x, ok) => dialog(t, x, ok)),
    input: opts.input || ((t, x, ph, ok, check) => dialog(t, x, ok || "OK", ph || "Reason", undefined, false, check)),
    done: (msg, undo) => { toast(msg, undo); if (opts.onDone) opts.onDone(msg); },
    fail: msg => toast(msg, null, true),
    chooseFolder: it => chooseFrom(`File “${it.title}”`, "Filter folders", folderChoices()),
    pick: opts.pick || ((placeholder, filter) => chooseFrom(placeholder || "Choose a note", "Filter notes", (DATA.nodes || []).filter(n => !n.ghost && (!filter || filter(n.id))).map(n => ({ value: n.id, label: n.name })))),
    showRows: path => api.openNote && api.openNote(path),   // a report's rows are ticked in the report
  });
  function folderChoices() {
    const counts = new Map(); (DATA.nodes || []).forEach(n => { const f = String(n.folder || ""); if (f.includes("/")) counts.set(f, (counts.get(f) || 0) + 1); });
    return [...counts].filter(([f]) => !f.startsWith(VGRules.folders.inbox) && !f.startsWith(VGRules.folders.archive) && !f.startsWith("_")).sort((a, b) => b[1] - a[1]).map(([f]) => ({ value: f, label: f }));
  }
  // after a write that changes the item, it leaves at once and the next one takes the keyboard
  async function settle(key, running) {
    const held = sel && sel.key === key ? sel : null;
    if (held) { sel = null; render(); }
    const ok = await running;
    if (!ok && held && !sel) { sel = held; render(); }
    if (ok) { takeOff(key); relist(); render(); if (opts.onNext) opts.onNext(); }
    return ok;
  }
  const run = (it, which) => settle(it.key, which === "main" ? VGActions.runToday(it, ctx()) : VGActions.runMore(which, it, ctx()));
  const isChosen = it => chosen().some(c => c.key === it.key);
  async function choose(it, on) {
    const keys = chosen().map(c => c.key).filter(k => k !== it.key);
    if (on) keys.push(it.key);
    STATE = { ...STATE, review: { ...STATE.review, focus: { day: day(), keys } } };
    await api.hqFocus(keys); relist(); render();
    toast(on ? "Added to today" : "Taken off today", () => choose(it, !on));
  }
  async function mark(it, value, words) {
    await api.hqMark(it.key, value); takeOff(it.key); if (sel && sel.key === it.key) sel = null; relist(); render();
    toast(words, async () => { await api.hqMark(it.key, null); goneAt.delete(it.key); relist(); render(); });
  }
  const WORK = new Set(["task", "plan", "carried"]);
  // cancelling a task: the same one action from its row, its panel and the c key
  const cancelFor = it => (WORK.has(it.kind) && it.line !== undefined && api.setTasksStatus ? () => settle(it.key, VGActions.runBatch([it], "-", ctx())) : null);
  async function doneEarlier(it) {
    const y = now(); y.setDate(y.getDate() - 1);
    const when = field("The day it was done", VGRules.localDay(y)); when.type = "date"; when.max = day();
    const picked = await new Promise(resolve => {
      let out = null;
      const d = openDialog("Already done", [node(`<p><b>${esc(it.title)}</b></p>`), node('<p class="vg-hq-rest">The day it was done. It stays out of today\'s standup.</p>'), when,
        footer(button("Mark done", () => { out = when.value; d.close(); }, { primary: true }), button("Cancel", () => d.close()))], when);
      d.box.onclosed = () => resolve(out);
    });
    if (picked) await settle(it.key, VGActions.runBatch([it], "x", ctx(), "", picked));
  }
  // [label, key, run] for any item
  // the actions in view for one item, the same on the panel and in Plan my day: the first four, plus Cancel task
  // so an old task can always be dropped in one step; every other action is behind More. skip leaves out actions by key letter.
  function splitActions(it, skip = []) {
    const all = actionsFor(it).filter(a => !skip.includes(a[1]));
    const few = all.filter((a, n) => n < 4 || a[0] === "Cancel task");
    return [few, all.filter(a => !few.includes(a))];
  }
  function actionsFor(it) {
    if (it.kind === "news") return newsActions(it);
    const out = [], c = ctx(), open = it.path && api.openNote ? ["Open note", "o", () => api.openNote(it.path)] : null;
    if (it.kind === "project") return [...projectActions(it), ...(open ? [open] : [])];
    if (it.kind === "done") return [...(api.setTaskStatus ? [["Reopen", "r", () => settle(it.key, VGActions.runRow({ path: it.path, line: it.line, text: it.text }, " ", c))]] : []), ...(open ? [open] : [])];
    if (VGActions.todayWhen(it, c)) out.push([VGActions.todayLabel(it), "d", () => run(it, "main")]);
    if (WORK.has(it.kind)) out.push(["Focus", "f", () => focusOn(it)]);
    if (WORK.has(it.kind) && it.kind !== "task" && api.hqFocus) out.push(isChosen(it) ? ["Not today", "t", () => choose(it, false)] : ["Do today", "t", () => choose(it, true)]);
    if (WORK.has(it.kind) && api.planLine) out.push(["Add to tomorrow's plan", "", async () => { const ok = await api.planLine(VGRules.plainTask(it.text || it.title)); toast(ok ? "In tomorrow's plan" : "Couldn't find that heading in the standup", null, !ok); }]);
    if (WORK.has(it.kind) && api.hqMark) out.push(["Someday", "s", () => mark(it, SOMEDAY, "Moved to Someday")]);
    if (cancelFor(it)) out.push(["Cancel task", "c", cancelFor(it)]);
    if (cancelFor(it)) out.push(["Already done", "", () => doneEarlier(it)]);
    VGActions.todayMore(it, c).filter(m => ["later", "nextweek", "snooze", "delegate", "reject", "file", "reviewed", "rows"].includes(m.key))
      .forEach(m => out.push([m.label, "", () => run(it, m.key)]));
    if (open && !VGActions.todayOpens(it)) out.push(open);
    out.push(...orderAction(it));
    return out;
  }
  const waitingOn = p => p.group === "waiting";
  // the list hands out copies of each project, so a change is written to the record they are made from
  const keep = (p, change) => Object.assign((DATA.hq.projects || []).find(x => x.path === p.path) || p, change);
  const setState = (p, status) => keep(p, { status, group: VGRules.statusGroup(status) });
  async function projectStatus(p, status, words) {
    const before = p.status;
    if (sel && sel.path === p.path && VGRules.statusGroup(status) === "closed") sel = null;
    await api.setProjectStatus(p.path, status); setState(p, status); relist(); render();
    toast(`${words}: ${p.title}`, async () => { await api.setProjectStatus(p.path, before); setState(p, before); relist(); render(); });
  }
  // the usual next steps, one press each; a project that has stopped changes its stage instead of getting a "step"
  const STEPS = ["Write it up", "Get approval", "Build it", "Test it", "Release it", "Waiting on someone"];
  const steps = (...buttons) => { const g = node('<div class="vg-hq-steps"></div>'); g.append(...buttons); return g; };
  function nextStep(p, then) {
    return new Promise(resolve => {
      let goOn = false;
      const edited = p.updated ? ` · note edited ${agoWords(daysAgo(p.updated))}` : "";
      const save = async said => {
        if (said && said !== (p.next || "")) { await api.setProjectNext(p.path, said); keep(p, { next: said }); render(); toast("Next step saved"); }
        goOn = true; d.close();
      };
      const stage = async (status, words) => { goOn = true; d.close(); await projectStatus(p, status, words); };
      // a stage typed as a step means the stage
      const STAGE_WORDS = [[/^(done|finished|complete[d]?)\.?$/i, "complete", "Finished"], [/^(cancel+ed|dropped|drop it)\.?$/i, "cancelled", "Dropped"], [/^(parked|on hold)\.?$/i, "on-hold", "On hold"]];
      const typed = said => { const s = api.setProjectStatus && STAGE_WORDS.find(x => x[0].test(said)); return s ? stage(s[1], s[2]) : save(said); };
      const choices = node('<div class="vg-hq-steps"></div>');
      STEPS.forEach(s => choices.append(button(s, () => save(s), { on: p.next === s })));
      const stopped = api.setProjectStatus ? steps(button("Finished", () => stage("complete", "Finished")), button("Put on hold", () => stage("on-hold", "On hold")), button("Drop", () => stage("cancelled", "Dropped"))) : null;
      const own = field("Or write your own (Done, Dropped or On hold changes the project's stage)", STEPS.includes(p.next) ? "" : p.next);
      own.onkeydown = e => { if (e.key === "Enter" && own.value.trim()) { e.preventDefault(); typed(own.value.trim()); } };
      const keepIt = button("Save", () => typed(own.value.trim()), { primary: true });
      keepIt.disabled = !own.value.trim(); own.oninput = () => { keepIt.disabled = !own.value.trim(); };
      const body = [node(`<p><b>${esc(p.title)}</b><small>${esc(edited)}</small></p>`), node('<p class="vg-hq-rest">What has to happen next? It shows on the project\'s card.</p>'), choices, own,
        ...(stopped ? [node('<p class="vg-hq-rest">Or change its stage:</p>'), stopped] : []),
        footer(...[keepIt, then && button("Skip", () => { goOn = true; d.close(); }), button("Cancel", () => d.close())].filter(Boolean))];
      const d = openDialog(then ? `Next step ${then.at} of ${then.of}` : "Next step", body, own);
      d.box.onclosed = () => resolve(goOn);
    });
  }
  async function nextSteps(list) { for (let i = 0; i < list.length; i++) if (!await nextStep(list[i], { at: i + 1, of: list.length })) return; }
  function copyText(text, words) { (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject(new Error("no clipboard"))).then(() => toast(words || "Copied"), () => toast("Couldn't copy", null, true)); }
  const newsActions = it => [["Open article", "", () => readIt(it)], ...(api.capture ? [["Add as task", "", () => readLater(it)]] : [])];
  function projectActions(p) {
    const can = !!api.setProjectStatus;
    if (waitingOn(p)) return [
      ...(can ? [["Mark approved", "a", () => projectStatus(p, "in-progress", "Approved")]] : []),
      ["Copy approval request", "y", () => copyText(`Can you approve "${p.title}"?`)],
      ...(can ? [["Finished", "d", () => projectStatus(p, "complete", "Finished")]] : []),
    ];
    return [
      ...(api.setProjectNext ? [[p.next ? "Change next step" : "Add next step", "n", () => nextStep(p)]] : []),
      ...(can ? [["Put on hold", "s", () => projectStatus(p, "on-hold", "On hold")], ["Finished", "d", () => projectStatus(p, "complete", "Finished")]] : []),
    ];
  }
  // a pile in the order worth looking at: urgent and faults first, a machine's repeats last and only the newest of each
  const MACHINE = /security updates? waiting|dependabot|usn-\d|security advisory|open alerts/i;
  const skipped = new Set();
  function reviewOrder(items) {
    const seen = new Set(), rank = it => (it.urgent ? 20 : 0) + ((SIGNALS.find(s => s[0].test(it.title)) || [0, 0])[1]) - (MACHINE.test(it.title) ? 10 : 0);
    return [...items].sort((a, b) => rank(b) - rank(a) || (a.age || 0) - (b.age || 0))
      .filter(it => { if (skipped.has(it.key)) return false; if (!MACHINE.test(it.title)) return true; const from = it.title.replace(/\d+/g, "#"); if (seen.has(from)) return false; seen.add(from); return true; });
  }
  // one at a time through a pile, with number keys. It starts on Skip, so a stray Enter changes nothing.
  function review(all, label) {
    const items = reviewOrder(all);
    let i = 0;
    const body = node('<div aria-live="polite"></div>'), d = openDialog(label, [body]);
    const step = () => {
      const it = items[i];
      if (!it) { body.replaceChildren(empty("No more to review.", [`Go to ${NAME.work}`, () => { d.close(); setScreen("work"); }]), footer(button("Close", d.close, { primary: true }))); body.querySelector("button").focus(); return; }
      const [head, rest] = split(it.title), acts = splitActions(it, ["o"])[0];   // opening the note would leave the dialog
      // an action that failed or was dismissed leaves this task in front of the person; only a finished one (or Skip) moves on
      const next = go => async () => { if (go) { if (await go() === false) return; } else skipped.add(it.key); i++; step(); };
      const skip = button("Skip for now", next(null));
      const bar = footer(...acts.map(([name, , go], n) => { const b = button(`${n + 1}  ${name}`, next(go)); b.dataset.n = n + 1; return b; }), skip, button("Stop", d.close, { link: true }));
      body.replaceChildren(node(`<div><small>${i + 1} of ${items.length}${it.why ? " · " + esc(it.why) : ""}</small><h3>${esc(head)}</h3><p>${esc(rest)}</p><p class="vg-hq-rest">What should happen to this ${it.kind === "project" ? "project" : "task"}?</p></div>`), bar);
      skip.focus();
    };
    d.box.addEventListener("keydown", e => { const b = body.querySelector(`[data-n="${e.key}"]`); if (b) { e.preventDefault(); b.click(); } });
    step();
  }
