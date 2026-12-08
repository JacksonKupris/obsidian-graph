  // ---- Past: what got done, by day, and the weekly update
  // "Ninja Arena: trained" and "Ninja Arena: fixed" are one line of work
  const topicOf = text => (String(text).match(/^([^:.]{3,40}?)(?: \(personal\))?:\s/) || [])[1] || "";
  const weekly = items => group(items).map(([area, list]) => `${area || "Other"}\n${list.map(x => `- ${x.title}`).join("\n")}`).join("\n\n");
  SCREEN.past = main => {
    const days = []; for (let i = period - 1; i >= 0; i--) { const d = new Date(now()); d.setHours(12); d.setDate(d.getDate() - i); days.push(VGRules.localDay(d)); }
    const every = doneRows().filter(x => x.day >= days[0] && inSystem(x)), all = routine ? every : every.filter(workNews), hidden = every.length - all.length;
    if (!days.includes(dayOnly)) dayOnly = "";
    const shown = all.filter(x => !dayOnly || x.day === dayOnly);
    main.append(title("Past", `${plural(all.length, routine ? "thing" : "work item")} done in the last ${period} days${hidden ? ` · ${hidden} personal and routine not shown` : ""}`));
    const bar = filters([[7, "7 days"], [14, "14 days"], [31, "Month"]].map(([n, label]) => [label, period === n, () => { period = n; render(); }]));
    const update = shown.filter(workNews);
    main.append(bar, tools(
      button(period > 7 ? "Copy as rollup" : "Copy as weekly update", () => copyText(weekly(update), `Copied ${plural(update.length, "line")}`), { primary: true, key: "copy" }),
      api.openStandup && button("Today's standup", () => api.openStandup(day()), { key: "standup" }),
      button("Show personal and routine", () => { routine = !routine; render(); }, { on: routine, link: true, key: "routine" })));
    const most = Math.max(1, ...days.map(d => all.filter(x => x.day === d).length)), chart = node('<div class="vg-hq-chart"></div>');
    days.forEach(d => {
      const n = all.filter(x => x.day === d).length, date = new Date(`${d}T12:00`);
      const b = button("", () => { dayOnly = dayOnly === d ? "" : d; render(); }, { link: true, on: dayOnly === d, key: `day|${d}` });
      b.setAttribute("aria-label", `${date.toDateString()}: ${n}`);
      b.innerHTML = `<small>${n}</small><i style="--h:${Math.round((n / most) * 70)}"></i><span>${period > 14 ? date.getDate() : date.toLocaleDateString("en-US", { weekday: "short" })}</span>`;
      chart.append(b);
    });
    main.append(chart);
    [...new Set(shown.map(x => x.day))].forEach(d => {
      const items = shown.filter(x => x.day === d), topics = new Map();
      main.append(heading(new Date(`${d}T12:00`).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }), items.length));
      items.forEach(x => { const k = topicOf(x.title) || x.key; if (!topics.has(k)) topics.set(k, []); topics.get(k).push(x); });
      [...topics].sort((a, b) => b[1].length - a[1].length).forEach(([k, list]) => main.append(list.length === 1 ? row(list[0], { chip: true }) : fold(`${d}|${k}`, `${k} (${list.length})`, list.map(x => row(x)))));
    });
    if (!shown.length) main.append(empty("Nothing finished in this time. ", period < 31 ? ["Look back a month", () => { period = 31; render(); }] : ["Go to Today", () => setScreen("today")]));
  };
