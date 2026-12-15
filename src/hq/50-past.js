  // ---- Past: what got done, by day, and the update to copy for a standup
  // "Ninja Arena: trained" and "Ninja Arena: fixed" are one line of work
  const topicOf = text => (String(text).match(/^([^:.]{3,40}?)(?: \(personal\))?:\s/) || [])[1] || "";
  const weekly = items => group(items).map(([area, list]) => `${area || "Other"}\n${list.map(x => `- ${x.title}`).join("\n")}`).join("\n\n");
  const lastDays = n => Array.from({ length: n }, (_, i) => { const d = new Date(now()); d.setHours(12); d.setDate(d.getDate() - (n - 1 - i)); return VGRules.localDay(d); });
  // Finished opens on two weeks; a month is one press away.
  const PERIODS = [[14, "14 days"], [31, "Month"]];
  period = PERIODS[0][0];
  // one button a day. As bars (the front page's week): a taller bar is more done. As a strip (Finished): weekday, date and
  // count, 14 to a row (7 on a narrow pane), the last row ending today so a column is one weekday
  function dayChart(days, rows, pick, strip) {
    const most = Math.max(1, ...days.map(d => rows.filter(x => x.day === d).length)), chart = node(`<div class="${strip ? "vg-hq-strip" : "vg-hq-chart"}"></div>`);
    const across = narrow() ? 7 : 14;
    if (strip) chart.innerHTML = "<span></span>".repeat((across - (days.length % across)) % across);
    days.forEach((d, i) => {
      const n = rows.filter(x => x.day === d).length, date = new Date(`${d}T12:00`);
      const b = button("", () => pick(d), { link: true, on: dayOnly === d, key: `day|${d}` });
      b.setAttribute("aria-label", `${date.toDateString()}: ${n} finished`);
      b.innerHTML = strip ? `<small>${date.toLocaleDateString("en-US", { weekday: "short" })}</small><span>${date.getDate() === 1 || !i ? date.toLocaleDateString("en-US", { month: "short" }) + " " : ""}${date.getDate()}</span><b>${n || "–"}</b>`
        : `<small>${n}</small><i style="--h:${Math.round((n / most) * 70)}"></i><span>${days.length > 14 ? date.getDate() : date.toLocaleDateString("en-US", { weekday: "short" })}</span>`;
      if (strip && !n) b.classList.add("is-none");
      if (strip) b.style.setProperty("--w", `${Math.round((n / most) * 100)}%`);
      chart.append(b);
    });
    // in the strip the arrow keys go a day or a row; Enter lists the day
    if (strip) chart.dataset.across = across, arrowGrid(chart, days.map(d => `day|${d}`), across, `day|${dayOnly || [...days].reverse().find(d => rows.some(x => x.day === d)) || days[days.length - 1]}`);
    return chart;
  }
  function showDay(d) {
    routine = false; dayOnly = d;
    const fit = PERIODS.find(([n]) => n > daysAgo(d)); if (fit && fit[0] > period) period = fit[0];
    setScreen("past");
  }
  // a day of work, a handful at a time: one line of work (its topic, or the note it names) is one group, latest result first
  const workOf = x => topicOf(x.title) || (String(x.text).match(/\[\[([^\]|#]+)/) || [])[1] || x.key;
  const HANDFUL = 5;
  // a group's name opens its note when there is one by that name; a topic is only a name
  function groupName(d, k, n) {
    const found = api.openNote && (DATA.nodes || []).find(x => !x.ghost && x.name === k);
    const label = node(`<p class="vg-hq-group"><small>${n}</small></p>`);
    label.prepend(found ? button(k, () => api.openNote(found.id), { link: true, key: `group|${d}|${k}` }) : node(`<span>${esc(k)}</span>`));
    return label;
  }
  function dayList(d, items) {
    const lines = new Map();
    items.forEach(x => { const k = workOf(x); if (!lines.has(k)) lines.set(k, []); lines.get(k).push(x); });
    // inside a group a line does not end with the group's own name again
    const bare = (x, k) => { const t = x.title.replace(/[.\s]+$/, ""); return t.toLowerCase().endsWith(" " + k.toLowerCase()) ? { ...x, title: t.slice(0, -k.length).replace(/[\s.,;:]+$/, "").replace(/\s+(?:in|on|for|to|of|from)$/i, "") } : x; };
    const latest = list => Math.max(...list.map(x => x.line || 0));
    // a group is its name over plain rows, not a fold: what was done reads at a glance
    const together = (k, list) => { const g = node('<div class="vg-hq-dgroup"></div>'); g.append(groupName(d, k, list.length), ...list.map(x => row(bare(x, k), { whole: true }))); return g; };
    const entries = [...lines].map(([k, list]) => [k, list.sort((a, b) => (b.line || 0) - (a.line || 0))]).sort((a, b) => b[1].length - a[1].length || latest(b[1]) - latest(a[1]))
      .map(([k, list]) => [list.length, list.length === 1 ? row(list[0], { chip: true, whole: true }) : together(k, list)]);
    const shown = entries.length > HANDFUL + 1 ? entries.slice(0, HANDFUL) : entries, rest = entries.slice(shown.length);
    const out = shown.map(e => e[1]);
    if (rest.length) { const more = fold(`daymore|${d}`, `${rest.reduce((n, e) => n + e[0], 0)} more`, rest.map(e => e[1])); more.dataset.more = ""; out.push(more); }
    return out;
  }
  // what was finished in the chosen period, either side of Work/Personal
  const finished = () => { const from = lastDays(period)[0]; return doneRows().filter(x => x.day >= from && bySystem(x) && (routine || tidy(x))); };
  const longDate = (d, year) => new Date(`${d}T12:00`).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", ...(year ? { year: "numeric" } : {}) });
  const shortDate = d => new Date(`${d}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  // the main button: the work lines of a day, or of everything since the last standup, as an update to paste
  const copyButton = (what, list) => button(`Copy standup: ${what} (${list.length})`, () => copyText(weekly(list), `Copied ${plural(list.length, "line")}`), { key: "copy", primary: true });
  const daySection = (d, items, year) => section(longDate(d, year), items.length, null, dayList(d, items), "vg-hq-daylist");
  // a day older than the longest period (a year ago, from Earlier) is listed alone, without a year of days
  function awayDay(main, d) {
    const items = doneRows().filter(x => x.day === d && inSystem(x) && (routine || tidy(x)));
    main.append(title(NAME.past, `${plural(items.length, routine ? "thing" : "work item")} done on ${longDate(d, true)}`));
    main.append(tools(copyButton(shortDate(d), items.filter(workNews)), button("Back to recent days", () => { dayOnly = ""; render(); }, { key: "backtodays" })));
    main.append(items.length ? daySection(d, items, true) : empty("Nothing finished that day. ", ["Back to recent days", () => { dayOnly = ""; render(); }]));
  }
  SCREEN.past = main => {
    if (dayOnly && daysAgo(dayOnly) >= PERIODS[PERIODS.length - 1][0]) return awayDay(main, dayOnly);
    if (!PERIODS.some(([n]) => n === period)) period = (PERIODS.find(([n]) => n >= period) || PERIODS[PERIODS.length - 1])[0];
    const days = lastDays(period);
    const all = finished().filter(inScope), hidden = routine ? 0 : doneRows().filter(x => x.day >= days[0] && inSystem(x) && !tidy(x)).length;
    if (!days.includes(dayOnly)) dayOnly = "";
    const head = title(NAME.past, `${plural(all.length, routine ? "thing" : "work item")} done in the last ${period} days${hidden ? ` · ${hidden} routine not shown` : ""}`);
    main.append(head);
    // the day listed: the pressed one, else the latest with something done
    const listed = dayOnly || (all[0] || {}).day || "", items = all.filter(x => x.day === listed);
    // the update to copy: the pressed day, else everything since the last standup, else the latest day with work. Never the whole month.
    const since = dayOnly ? null : ((DATA.hq || {}).standups || []).find(s => s.date < day());
    const sinceRows = since ? doneRows().filter(x => x.day > since.date && inSystem(x) && workNews(x)) : [];
    const lastDay = (all.find(workNews) || {}).day;
    const copy = dayOnly ? copyButton(shortDate(dayOnly), items.filter(workNews))
      : sinceRows.length ? copyButton(`since ${shortDate(since.date)}`, sinceRows)
      : lastDay ? copyButton(shortDate(lastDay), all.filter(x => x.day === lastDay && workNews(x))) : null;
    main.append(tools(copy, api.openStandup && button("Today's standup", () => api.openStandup(day()), { key: "standup" })));
    // the list, with the days to pick from above it and the same date a week, a month and a year ago beside it
    const strip = dayChart(days, all, d => { dayOnly = dayOnly === d ? "" : d; render(); }, true);
    const on = strip.querySelector(`[data-key="day|${listed}"]`); if (on) { on.classList.add("is-shown"); on.setAttribute("aria-current", "date"); }
    const earlier = onThisDay(), top = node('<div class="vg-hq-pasttop"><div></div><div class="vg-hq-pastside"></div></div>'), column = top.firstElementChild;
    if (earlier) top.lastElementChild.append(earlier); else { top.lastElementChild.remove(); top.classList.add("is-alone"); }
    // what the strip and the list show (how many days, routine or not) sits with them, not with the controls under the title
    column.append(tools(filters(PERIODS.map(([n, label]) => [label, period === n, () => { period = n; render(); }])), button("Show routine", () => { routine = !routine; render(); }, { on: routine, link: true, key: "routine" })), chartNote(`Each day shows how many tasks were finished; press one to list them${narrow() ? "" : ", or use the arrow keys"}.`), strip);
    column.append(items.length ? daySection(listed, items) : listed ? empty(`Nothing finished on ${longDate(listed)}. `, ["Show the latest day", () => { dayOnly = ""; render(); }]) : empty("Nothing finished in this time. ", period < 31 ? ["Look back a month", () => { period = 31; render(); }] : [`Go to ${NAME.today}`, () => setScreen("today")]));
    main.append(top);
  };
