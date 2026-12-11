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
    return chart;
  }
  // what was finished in the chosen period, either side of Work/Personal
  const finished = () => { const from = lastDays(period)[0]; return doneRows().filter(x => x.day >= from && bySystem(x) && (routine || tidy(x))); };
  SCREEN.past = main => {
    const days = lastDays(period);
    const all = finished().filter(inScope), hidden = routine ? 0 : doneRows().filter(x => x.day >= days[0] && inSystem(x) && !tidy(x)).length;
    if (!days.includes(dayOnly)) dayOnly = "";
    const shown = all.filter(x => !dayOnly || x.day === dayOnly);
    main.append(title(NAME.past, `${plural(all.length, routine ? "thing" : "work item")} done in the last ${period} days${hidden ? ` · ${hidden} routine not shown` : ""}`));
    const bar = filters([[7, "7 days"], [14, "14 days"], [31, "Month"]].map(([n, label]) => [label, period === n, () => { period = n; render(); }]));
    const update = shown.filter(workNews);
    main.append(bar, tools(
      button(`Copy ${dayOnly ? "this day" : `all ${period} days`} (${update.length})`, () => copyText(weekly(update), `Copied ${plural(update.length, "line")}`), { key: "copy" }),
      api.openStandup && button("Today's standup", () => api.openStandup(day()), { key: "standup" }),
      button("Show routine", () => { routine = !routine; render(); }, { on: routine, link: true, key: "routine" })));
    const chart = dayChart(days, all, d => { dayOnly = dayOnly === d ? "" : d; render(); }, layout === "front");
    // the front page keeps "a week ago" beside the calendar, and the day's list under it
    const explained = [chartNote(layout === "front" ? "Each day shows how many you finished; press one to list it." : "A taller bar is more done."), chart];
    const earlier = layout === "front" ? onThisDay() : null;
    let column = main;
    if (earlier) {
      const top = node('<div class="vg-hq-pasttop"><div></div><div class="vg-hq-pastside"></div></div>');
      column = top.firstElementChild; top.lastElementChild.append(earlier); main.append(top);
    }
    column.append(...explained);
    // on the front page the calendar is the way through the month: one day is listed, the pressed one or the latest
    const front = layout === "front", listed = [...new Set(shown.map(x => x.day))].slice(0, front ? 1 : undefined);
    if (front && listed.length) { const on = main.querySelector(`.vg-hq-cal [data-key="day|${listed[0]}"]`); if (on) { on.classList.add("is-shown"); on.setAttribute("aria-current", "date"); } }
    // the front page lists the day in a card of its own, like everything else
    const into = front && listed.length ? node('<div class="vg-hq-sheet vg-hq-daylist"></div>') : main;
    if (into !== main) column.append(into);
    listed.forEach(d => {
      const items = shown.filter(x => x.day === d), topics = new Map();
      into.append(heading(new Date(`${d}T12:00`).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }), items.length));
      items.forEach(x => { const k = topicOf(x.title) || x.key; if (!topics.has(k)) topics.set(k, []); topics.get(k).push(x); });
      [...topics].sort((a, b) => b[1].length - a[1].length).forEach(([k, list]) => into.append(list.length === 1 ? row(list[0], { chip: true, whole: true }) : fold(`${d}|${k}`, `${k} (${list.length})`, list.map(x => row(x, { whole: true })))));
    });
    if (!shown.length) main.append(empty("Nothing finished in this time. ", period < 31 ? ["Look back a month", () => { period = 31; render(); }] : ["Go to Today", () => setScreen("today")]));
  };
