  // ---- Past: what got done, by day, and the weekly update
  // "Ninja Arena: trained" and "Ninja Arena: fixed" are one line of work
  const topicOf = text => (String(text).match(/^([^:.]{3,40}?)(?: \(personal\))?:\s/) || [])[1] || "";
  const weekly = items => group(items).map(([area, list]) => `${area || "Other"}\n${list.map(x => `- ${x.title}`).join("\n")}`).join("\n\n");
  const lastDays = n => Array.from({ length: n }, (_, i) => { const d = new Date(now()); d.setHours(12); d.setDate(d.getDate() - (n - 1 - i)); return VGRules.localDay(d); });
  // one bar a day (Past and the front page); with calendar, the same buttons sit under their weekdays with the count large
  function dayChart(days, rows, pick, calendar) {
    const most = Math.max(1, ...days.map(d => rows.filter(x => x.day === d).length)), chart = node(`<div class="${calendar ? "vg-hq-cal" : "vg-hq-chart"}"></div>`);
    if (calendar) chart.innerHTML = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(d => `<span class="vg-hq-weekday">${d}</span>`).join("") + "<span></span>".repeat(new Date(`${days[0]}T12:00`).getDay());
    days.forEach(d => {
      const n = rows.filter(x => x.day === d).length, date = new Date(`${d}T12:00`);
      const b = button("", () => pick(d), { link: true, on: dayOnly === d, key: `day|${d}` });
      b.setAttribute("aria-label", `${date.toDateString()}: ${n} finished`);
      if (calendar) b.dataset.size = Math.max(1, Math.ceil((n / most) * 4));
      b.innerHTML = calendar ? `<span>${date.getDate() === 1 || d === days[0] ? date.toLocaleDateString("en-US", { month: "short" }) + " " : ""}${date.getDate()}</span><b>${n || ""}</b>`
        : `<small>${n}</small><i style="--h:${Math.round((n / most) * 70)}"></i><span>${days.length > 14 ? date.getDate() : date.toLocaleDateString("en-US", { weekday: "short" })}</span>`;
      chart.append(b);
    });
    // in the calendar the arrow keys go a day or a week; Enter lists the day
    if (calendar) arrowGrid(chart, days.map(d => `day|${d}`), 7, `day|${dayOnly || [...days].reverse().find(d => rows.some(x => x.day === d)) || days[days.length - 1]}`);
    return chart;
  }
  const PERIODS = [[7, "7 days"], [14, "14 days"], [31, "Month"]];
  function showDay(d) {
    routine = false; dayOnly = d;
    const fit = PERIODS.find(([n]) => n > daysAgo(d)); if (fit && fit[0] > period) period = fit[0];
    setScreen("past");
  }
  // a day of work, a handful at a time: one line of work (its topic, or the note it names) is one fold, latest result first
  const workOf = x => topicOf(x.title) || (String(x.text).match(/\[\[([^\]|#]+)/) || [])[1] || x.key;
  const HANDFUL = 5;
  function dayList(d, items) {
    const lines = new Map();
    items.forEach(x => { const k = workOf(x); if (!lines.has(k)) lines.set(k, []); lines.get(k).push(x); });
    // inside a group a line does not end with the group's own name again
    const bare = (x, k) => { const t = x.title.replace(/[.\s]+$/, ""); return t.toLowerCase().endsWith(" " + k.toLowerCase()) ? { ...x, title: t.slice(0, -k.length).replace(/[\s.,;:]+$/, "").replace(/\s+(?:in|on|for|to|of|from)$/i, "") } : x; };
    const latest = list => Math.max(...list.map(x => x.line || 0));
    const entries = [...lines].map(([k, list]) => [k, list.sort((a, b) => (b.line || 0) - (a.line || 0))]).sort((a, b) => b[1].length - a[1].length || latest(b[1]) - latest(a[1]))
      .map(([k, list]) => [list.length, list.length === 1 ? row(list[0], { chip: true, whole: true }) : fold(`${d}|${k}`, `${k} (${list.length})`, list.map(x => row(bare(x, k), { whole: true })))]);
    const shown = entries.length > HANDFUL + 1 ? entries.slice(0, HANDFUL) : entries, rest = entries.slice(shown.length);
    const out = shown.map(e => e[1]);
    if (rest.length) { const more = fold(`daymore|${d}`, `${rest.reduce((n, e) => n + e[0], 0)} more`, rest.map(e => e[1])); more.dataset.more = ""; out.push(more); }
    return out;
  }
  // what was finished in the chosen period, either side of Work/Personal
  const finished = () => { const from = lastDays(period)[0]; return doneRows().filter(x => x.day >= from && bySystem(x) && (routine || tidy(x))); };
  const longDate = (d, year) => new Date(`${d}T12:00`).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", ...(year ? { year: "numeric" } : {}) });
  const copyButton = (label, list) => button(`${label} (${list.length})`, () => copyText(weekly(list), `Copied ${plural(list.length, "line")}`), { key: "copy" });
  // a day older than the longest period (a year ago, from Earlier) is listed alone, without a year of calendar
  function awayDay(main, d) {
    const items = doneRows().filter(x => x.day === d && inSystem(x) && (routine || tidy(x)));
    main.append(title(NAME.past, `${plural(items.length, routine ? "thing" : "work item")} done on ${longDate(d, true)}`));
    main.append(tools(button("Back to recent days", () => { dayOnly = ""; render(); }, { key: "backtodays" }), copyButton("Copy this day", items.filter(workNews))));
    const box = node('<div class="vg-hq-sheet vg-hq-daylist"></div>');
    box.append(heading(longDate(d, true), items.length), ...dayList(d, items));
    main.append(items.length ? box : empty("Nothing finished that day. ", ["Back to recent days", () => { dayOnly = ""; render(); }]));
  }
  SCREEN.past = main => {
    if (dayOnly && daysAgo(dayOnly) >= PERIODS[PERIODS.length - 1][0]) return awayDay(main, dayOnly);
    const days = lastDays(period);
    const all = finished().filter(inScope), hidden = routine ? 0 : doneRows().filter(x => x.day >= days[0] && inSystem(x) && !tidy(x)).length;
    if (!days.includes(dayOnly)) dayOnly = "";
    const shown = all.filter(x => !dayOnly || x.day === dayOnly);
    main.append(title(NAME.past, `${plural(all.length, routine ? "thing" : "work item")} done in the last ${period} days${hidden ? ` · ${hidden} routine not shown` : ""}`));
    const bar = filters(PERIODS.map(([n, label]) => [label, period === n, () => { period = n; render(); }]));
    // the update to copy: the pressed day, else everything since the last standup, else the whole period
    const since = dayOnly ? null : ((DATA.hq || {}).standups || []).find(s => s.date < day());
    const sinceRows = since ? doneRows().filter(x => x.day > since.date && inSystem(x) && workNews(x)) : [];
    // nothing since the standup: the latest day with work, never the whole month
    const shortDate = d => new Date(`${d}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" }), lastDay = (all.find(workNews) || {}).day;
    const copy = dayOnly ? copyButton("Copy this day", shown.filter(workNews))
      : sinceRows.length ? copyButton(`Copy since the ${new Date(`${since.date}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })} standup`, sinceRows)
      : since && lastDay ? copyButton(`Copy ${shortDate(lastDay)}`, all.filter(x => x.day === lastDay && workNews(x)))
      : copyButton(`Copy all ${period} days`, shown.filter(workNews));
    main.append(bar, tools(copy,
      api.openStandup && button("Today's standup", () => api.openStandup(day()), { key: "standup" }),
      button("Show routine", () => { routine = !routine; render(); }, { on: routine, link: true, key: "routine" })));
    const front = true;   // one design: the calendar and the day card on every layout
    const chart = dayChart(days, all, d => { dayOnly = dayOnly === d ? "" : d; render(); }, front);
    // the front page keeps "a week ago" beside the calendar, and the day's list under it
    const explained = [chartNote(front ? `Each day shows how many you finished; press one to list it${narrow() ? "" : ", or use the arrow keys"}.` : "A taller bar is more done."), chart];
    const earlier = front ? onThisDay() : null;
    let column = main;
    if (earlier) {
      const top = node('<div class="vg-hq-pasttop"><div></div><div class="vg-hq-pastside"></div></div>');
      column = top.firstElementChild; top.lastElementChild.append(earlier); main.append(top);
    }
    column.append(...explained);
    // on the front page the calendar is the way through the month: one day is listed, the pressed one or the latest
    const listed = [...new Set(shown.map(x => x.day))].slice(0, front ? 1 : undefined);
    if (front && listed.length) { const on = main.querySelector(`.vg-hq-cal [data-key="day|${listed[0]}"]`); if (on) { on.classList.add("is-shown"); on.setAttribute("aria-current", "date"); } }
    // the front page lists the day in a card of its own, like everything else
    const into = front && listed.length ? node('<div class="vg-hq-sheet vg-hq-daylist"></div>') : main;
    if (into !== main) column.append(into);
    listed.forEach(d => { const items = shown.filter(x => x.day === d); into.append(heading(longDate(d), items.length), ...dayList(d, items)); });
    if (!shown.length) main.append(empty("Nothing finished in this time. ", period < 31 ? ["Look back a month", () => { period = 31; render(); }] : ["Go to Today", () => setScreen("today")]));
  };
