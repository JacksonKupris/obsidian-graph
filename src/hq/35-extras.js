  // ---- the front page's day: put things in order, work on one, plan the morning, wrap up, and look back
  // The order is the day's chosen list (api.hqFocus), the same one "+ Today" writes: dragging and the panel both go here.
  async function putBefore(it, before) {
    if (!api.hqFocus || !WORK.has(it.kind) || (before && it.key === before.key)) return;
    const keys = todays().map(x => x.key).filter(k => k !== it.key), i = before ? keys.indexOf(before.key) : 0;
    keys.splice(i < 0 ? keys.length : i, 0, it.key);
    STATE = { ...STATE, review: { ...STATE.review, focus: { day: day(), keys } } };
    await api.hqFocus(keys); relist(); render();
  }
  const orderable = (r, it) => (api.hqFocus ? zone(r, from => putBefore(from, it)) : r);
  const orderAction = it => (layout === "front" && api.hqFocus && WORK.has(it.kind) ? [["Do this first", "", async () => { await putBefore(it, todays()[0]); toast("Moved to the top"); }]] : []);

  // one task and a clock, nothing else
  const FOCUS_MINUTES = 25;
  function focusOn(it) {
    const [head, rest] = split(it.title), total = FOCUS_MINUTES * 60;
    const body = node(`<div class="vg-hq-session"><h2>${esc(head)}</h2><p class="vg-hq-rest">${esc(rest || "")}</p><p class="vg-hq-clock" role="timer" aria-label="Time left"></p><p class="vg-hq-rest" role="status"></p></div>`), clockEl = body.querySelector(".vg-hq-clock");
    let left = total, since = clock(), paused = false, timer = null;
    const remaining = () => Math.max(0, Math.round(paused ? left : left - (clock() - since) / 1000));
    const show = () => { const s = remaining(); clockEl.textContent = s ? `${Math.floor(s / 60)}:${VGShared.pad2(s % 60)}` : "0:00"; if (!s) body.lastElementChild.textContent = "Time's up"; };
    const pause = button("Pause", () => { left = remaining(); since = clock(); paused = !paused; pause.textContent = paused ? "Resume" : "Pause"; show(); });
    const finish = tickFor(it);
    const d = openDialog("Focus", [body, footer(...[finish && button("Done", () => { d.close(); finish(); }, { primary: true }), pause, button("Leave", () => d.close())].filter(Boolean))], pause);   // Enter twice must not finish the task
    d.box.classList.add("vg-hq-focusmode");
    d.box.onclosed = () => clearInterval(timer);
    show(); timer = setInterval(() => { if (!d.box.isConnected) return clearInterval(timer); show(); }, 1000);
  }

  // how many of this screen's things each side holds: open tasks, live projects, or what was finished
  const SCOPED = { today: () => LIST.filter(it => ["task", "plan", "carried"].includes(it.kind)), work: () => everyLive(), past: () => finished() };
  const scopeCounts = () => { const all = SCOPED[cur](), personal = all.filter(it => VGRules.isPersonal(it.title)).length; return { work: all.length - personal, personal, all: all.length }; };
  function setScope(k) { world.scope = k; saveWorld(); sel = null; render(); }
  function scopeBar() { const n = scopeCounts(); return filters(SCOPES.map(([k, label]) => [`${label} ${n[k]}`, scopeNow() === k, () => setScope(k)])); }
  const once = list => [...new Map(list.map(x => [x.title.toLowerCase(), x])).values()];
  function planDay() {
    const seen = new Set(), pool = [...suggestions().map(x => x.it), ...carried()].filter(it => !seen.has(it.key) && seen.add(it.key)).slice(0, CLEAR);
    if (!pool.length) return toast("Nothing waiting to be planned");
    review(pool, "Plan my day");
  }
  function wrapUp() {
    const p = parts(), update = once(p.done.filter(workNews)), hidden = p.done.length - update.length;
    const body = node(`<div><p><b>${plural(update.length, "work item")} done today</b></p>${hidden ? `<p class="vg-hq-rest">${hidden} personal, routine or repeated not shown</p>` : ""}<ul class="vg-hq-wraplist" tabindex="0" aria-label="Done today">${update.map(x => `<li>${esc(split(x.title)[0])}</li>`).join("")}</ul><p class="vg-hq-rest">${p.mine.length ? `${plural(p.mine.length, "task")} still open` : "Nothing left open"}</p></div>`);
    if (!update.length) body.querySelector(".vg-hq-wraplist").remove();   // an empty list is an invisible tab stop
    const d = openDialog("Wrap up", [body, footer(...[
      p.mine.length && button("Go through what's left", () => { d.close(); review(p.mine, "What's left"); }),
      api.openStandup && button("Today's standup", () => { d.close(); api.openStandup(day()); }),
      update.length && button("Copy update", () => { copyText(weekly(update), `Copied ${plural(update.length, "line")}`); d.close(); }, { primary: true }),
      button("Close", () => d.close()),
    ].filter(Boolean))]);
  }
  const dayTools = () => { const both = [button("Plan my day", planDay, { key: "planday" }), button("Wrap up", wrapUp, { key: "wrapup" })]; return tools(...(now().getHours() >= 17 ? both.reverse() : both)); };

  // what a day chart's numbers mean. "Usual" is the average weekday of the four weeks before.
  function chartNote(what) {
    const rows = doneRows().filter(x => tidy(x) && inSystem(x));
    const back = Array.from({ length: 28 }, (_, i) => { const d = new Date(now()); d.setHours(12); d.setDate(d.getDate() - i - 1); return d; }).filter(d => d.getDay() % 6);
    const usual = Math.round(back.reduce((n, d) => n + rows.filter(x => x.day === VGRules.localDay(d)).length, 0) / back.length);
    return node(`<p class="vg-hq-rest">${esc(what)} A usual weekday is ${usual}.</p>`);
  }
  // the last seven days, one bar each; pressing a bar lists that day on Finished
  function weekSheet() {
    const rows = doneRows().filter(x => tidy(x) && inSystem(x)), days = lastDays(7);
    if (!rows.some(x => days.includes(x.day))) return null;
    const today = rows.filter(x => x.day === day()).length;
    const chart = dayChart(days, rows, d => { routine = false; period = Math.max(period, daysAgo(d) + 1); dayOnly = d; setScreen("past"); });
    return sheet([cardHead("✓", "plain", "Done this week", today ? `${today} today` : undefined), chartNote("A taller bar is more done."), chart], "vg-hq-week");
  }
  // what you finished a week and a month ago, when the journals loaded go back that far
  function onThisDay() {
    const back = n => { const d = new Date(now()); d.setHours(12); d.setDate(d.getDate() - n); return VGRules.localDay(d); };
    const all = doneRows().filter(x => tidy(x) && inSystem(x));
    const found = [[7, "A week ago"], [28, "Four weeks ago"], [364, "A year ago"]].map(([n, label]) => [label, back(n), all.filter(x => x.day === back(n))]).filter(([, , list]) => list.length);
    if (!found.length) return null;
    const then = (label, d, list) => {
      const h = heading(label, list.length > 1 ? undefined : list.length);
      if (list.length > 1) { const all = button(`All ${list.length}`, () => { routine = false; period = Math.max(period, daysAgo(d) + 1); dayOnly = d; setScreen("past"); }, { link: true, key: `then|${d}` }); all.setAttribute("aria-label", `All ${list.length} from ${label.toLowerCase()}`); h.append(all); }
      return [h, row(list[0], { sub: "" })];
    };
    return sheet([cardHead("↺", "plain", "Earlier"), ...found.flatMap(x => then(...x))], "vg-hq-then");
  }
