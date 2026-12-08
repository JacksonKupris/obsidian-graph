  // ---- the cockpit: the rail beside the list, the morning brief, threads and the weekly review. The rail is the second brain
  // made visible: pick anything and it shows what the vault knows about it, without leaving the list you're working through.
  let selKey = null;
  const NO_RAIL = new Set(["projects", "automations", "sweep", "rows", "review", "wrap", "session", "calendar"]);
  const HAS_HERO = new Set(["today"]);   // Today shows Do next in full; Home has its own tile, so its panel waits for a pick
  const railOn = () => el.clientWidth >= RAIL_WIDTH && !NO_RAIL.has(cur) && !(cur === "today" && LAYOUT_NO_RAIL.has(layoutNow())) && !globalQuery.trim() && !(cur === "needs" && needsWalk);   // one at a time shows the same things itself
  const RAIL_WIDTH = 1100;
  // what the rail shows: the item you picked, or else the first thing on this screen. Nothing unrelated to the screen.
  const selected = () => BY_KEY.get(selKey) || (cur === "needs" ? ofGroup("needs")[0] : null) || (HAS_HERO.has(cur) ? doNext() : null);
  let threadsCache = null;   // worked out once per list: compute() clears it
  const threads = () => threadsCache || (threadsCache = VGRules.hqThreads(LIST.filter(it => it.group === "today"), VGRules.hqProjects(DATA)));
  // the panel is never an empty box: when the picked item adds nothing beside the Do next card, it says what a pick shows
  function railHtml() { const h = railBody(); return h.replace(/<[^>]*>/g, "").trim() ? h : `<div class="vg-hq-railempty"><p>Pick an item to see where it came from.</p><small>Its note, its project, the people on it and what your notes say about it show here.</small></div>`; }
  function railBody() {
    const it = selected();
    if (!it) return `<div class="vg-hq-railempty"><p>Nothing selected.</p><small>Pick an item to see what your notes know about it.</small></div>`;
    const th = threads().find(t => t.items.includes(it)), who = VGRules.hqPeople(DATA, [it]).filter(p => p.items.length), src = it.path || (it.ids || [])[0];
    const project = th && th.project, decisions = project ? (project.decisions || []).slice(0, 3) : [];
    const echoesHero = !BY_KEY.get(selKey) && HAS_HERO.has(cur) && it === doNext();   // the title and buttons are right beside it
    return `${echoesHero ? "" : `<div class="vg-hq-eyebrow">${esc(VGRules.kindWords(it.kind))}</div><h2 class="vg-hq-railtitle">${esc(it.title)}</h2>${it.why ? `<p class="vg-hq-railwhy">${esc(VGRules.whyWords(it.why))}</p>` : ""}
      <div class="vg-hq-row">${starButton(it)}${buttons(it, false, true)}${sessionButton(it)}</div>`}
      ${project ? `<div class="vg-hq-railblock"><div class="vg-hq-eyebrow">Thread</div><button class="vg-hq-link" data-proj="${esc(project.path)}">${esc(project.title)}<small>${esc(statusWord(project))} · ${plural(th.items.length, "open item")}</small></button></div>` : ""}
      ${who.length ? `<div class="vg-hq-railblock"><div class="vg-hq-eyebrow">People</div><div class="vg-hq-row">${who.map(p => `<button class="vg-hq-btn vg-hq-btn-sm" data-open="${esc(p.id)}">${esc(p.name)}</button>`).join("")}</div></div>` : ""}
      ${decisions.length ? `<div class="vg-hq-railblock"><div class="vg-hq-eyebrow">Decided</div>${decisions.map(d => `<button class="vg-hq-link" data-open="${esc(d.path)}">${esc(d.title)}<small>${esc(d.date || "")}</small></button>`).join("")}</div>` : ""}
      ${api.searchNotes ? VGParts.more({ cls: "vg-hq-railmore", label: "Related notes", body: contextPanel(it, true) }) : ""}${src && api.openNote ? `<div class="vg-hq-row vg-hq-railfoot"><button class="vg-hq-linkbtn" data-open="${esc(src)}">Open ${esc(nameOf(src))}</button></div>` : ""}`;
  }
  // the rail takes room only when it has something to say: with nothing picked the list has the width
  const railAside = () => railOn() && selected() ? `<aside class="vg-hq-rail" aria-label="About the selected item" aria-live="polite">${railHtml()}</aside>` : "";
  // just the rail: moving through a list doesn't rebuild the list
  function updateRail() { const r = el.querySelector(".vg-hq-rail"); if (!r && railOn() && selected()) { render(); return; } if (r) { drawn = null; r.innerHTML = railHtml(); } el.querySelectorAll(".vg-hq-item.is-sel").forEach(x => x.classList.remove("is-sel")); const it = selected(); if (it) { const row = [...el.querySelectorAll(".vg-hq-item[data-key]")].find(x => x.dataset.key === it.key); if (row) row.classList.add("is-sel"); } }
  function selectItem(key) { selKey = key; cursorKey = key; updateRail(); }

  // ---- the morning brief: the day in a few sentences, from what the vault already says
  const visitBefore = (STATE.review || {}).hqVisit || null;   // the last visit, as it was when this screen opened
  function briefHtml() {
    const b = VGRules.hqBriefLines(DATA, LIST, { ...STATE.review, hqVisit: visitBefore }, day(), threads(), now().getHours());   // each sentence opens what it counts
    return b.length ? `<p class="vg-hq-brief">${b.map(l => `<button class="vg-hq-briefline" ${l.proj ? `data-proj="${esc(l.proj)}"` : `data-go="${esc(l.go)}"`}>${esc(l.text)}</button>`).join(" ")}</p>` : "";
  }
  // Threads: the same open work, grouped by the project it belongs to, which is how it's thought about
  function threadsHtml(limit) {
    const list = threads().filter(t => t.project || t.area), shown = limit ? list.slice(0, limit) : list;
    if (!shown.length) return "";
    const most = Math.max(...list.map(t => t.items.length));   // bars against the biggest thread, so they differ
    return `<section class="vg-hq-sec"><h3>Threads<span>${list.length}</span></h3><div class="vg-hq-threads">${shown.map(t => `<button class="vg-hq-thread" ${t.project ? `data-proj="${esc(t.project.path)}"` : 'data-go="threads"'}><b>${esc(t.title)}</b><small>${plural(t.items.length, "open item")}${t.project && t.project.status ? ` · ${esc(statusWord(t.project))}` : ""}</small><span class="vg-hq-threadbar"><i style="width:${Math.round(t.items.length / most * 100)}%"></i></span></button>`).join("")}</div>${limit && list.length > limit ? `<div class="vg-hq-row"><button class="vg-hq-btn vg-hq-btn-ghost" data-go="threads">All ${list.length} threads</button></div>` : ""}</section>`;
  }
  function threadsScreen() {
    const all = threads();
    return `<h1 class="vg-hq-h1">Threads</h1><p class="vg-hq-lede">Your open work by what it belongs to.</p>` + (all.length ? all.map(t => section(t.title, t.items, "", 0, "open")).join("") : empty("No open work yet.", [["Today", 'data-go="today"']]));
  }
  // ---- the weekly review: five minutes, in order, each step going to where it's done
  function reviewScreen() {
    const h = hq() || {}, days = Array.from({ length: 7 }, (_, i) => { const d = new Date(now()); d.setDate(d.getDate() - i); return VGRules.localDay(d); }).reverse();
    const perDay = days.map(d => ({ d, n: VGRules.doneToday(DATA, STATE.review, d).length })), total = perDay.reduce((s, x) => s + x.n, 0), peak = Math.max(1, ...perDay.map(x => x.n));
    const inbox = ofKind("inbox"), carried = ofKind("carried"), stuck = VGRules.hqProjects(DATA).filter(p => p.group === "active" && Array.isArray(p.days) && !p.days.slice(-14).some(Boolean));
    const stale = vitals ? vitals.debt.list || [] : (DATA.nodes || []).filter(n => !n.person && !n.ghost && !n.moc && !n.isolated && VGRules.isStale(n, (DATA.quality || {}).stale_days)).sort((a, b) => (b.bc || 0) - (a.bc || 0)).slice(0, 5);
    const ups = (h.standups || []).filter(s => days.includes(s.date)), step = (n, title, fact, action) => `<section class="vg-hq-reviewstep"><i>${n}</i><div><b>${esc(title)}</b><p>${fact}</p>${action || ""}</div></section>`;
    const focused = days.reduce((sum, d) => sum + VGRules.sessionMinutes(STATE.review, d), 0);
    return `<h1 class="vg-hq-h1">Weekly review</h1><p class="vg-hq-lede">${plural(total, "thing")} done in 7 days${focused ? ` · ${VGRules.minutesWords(focused)} focused` : ""} · ${plural(ups.length, "standup")}.</p>
      <div class="vg-hq-weekbars" role="img" aria-label="Done per day">${perDay.map(x => `<span title="${esc(x.d)}: ${x.n}"><b>${x.n}</b><i style="height:${Math.round(x.n / peak * 100)}%"></i><small>${esc(DAYS[VGShared.noon(x.d).getDay()])}</small></span>`).join("")}</div>` +
      vitalsHtml() + step(1, "Empty the inbox", inbox.length ? plural(inbox.length, "note") + " to file." : "Nothing to file.", inbox.length ? '<button class="vg-hq-btn" data-go="needs" data-needs-to="inbox">File them</button>' : "") +
      step(2, "Sweep what's carried over", carried.length ? plural(carried.length, "task") + " rolling forward." : "Nothing carried over.", carried.length ? '<button class="vg-hq-btn" data-go="sweep">Sweep</button>' : "") +
      step(3, "Check projects that stopped moving", stuck.length ? `${plural(stuck.length, "active project")} with no activity in 14 days: ${stuck.slice(0, 3).map(p => esc(p.title)).join(" · ")}` : "Every active project moved in the last 14 days.", stuck.length ? '<button class="vg-hq-btn" data-go="projects">Projects</button>' : "") +
      step(4, "Refresh what you rely on", stale.length ? `Relied on and gone stale: ${stale.slice(0, 3).map(n => esc(n.name)).join(" · ")}` : "Nothing you rely on has gone stale.", stale.length && api.openNote ? `<button class="vg-hq-btn" data-open="${esc(stale[0].id)}">Open the first</button>` : "") +
      step(5, "Decide what's next", `Star up to ${VGRules.FOCUS_MAX} to do next.`, '<button class="vg-hq-btn vg-hq-btn-primary" data-go="today">Plan</button>');
  }
