  // ---------------------------------------------------------------- lenses: other ways to look at the same data
  // An empty state says what's missing and offers the next step, so no panel ends with nothing to do (a test opens every
  // lens on a near-empty vault and fails on one with nothing to click). Steps: "lens:<key>", "draftmap:<cluster>", "daily",
  // "new:person", "new:context", "search". A step whose hook is missing (the page alone can't write) is left out; search
  // is always there.
  // a vault with no analysis file (DATA.engine) hasn't got this yet: say that, not something untrue about its notes
  const needsAnalysis = name => (DATA.engine ? emptyNext(`${name} needs the analysis, which this vault doesn't have yet.`, "search") : null);
  // the next-step buttons under an empty list; with no steps given, a search
  function nextButtons(steps) {
    const btn = s => { const [k, arg] = s.split(":");
      if (k === "lens") return LENSES[arg] ? `<button class="vg-btn vg-btn-sm" data-relens="${arg}">${esc(LENSES[arg].name)}</button>` : "";
      if (k === "draftmap") return opts.writeNote && clusterById[arg] ? `<button class="vg-btn vg-btn-sm" data-draftmap="${arg}">${icon("plus", 12)} Draft a map for ${esc(shortName(+arg))}</button>` : "";
      if (k === "daily") return opts.openDaily ? `<button class="vg-btn vg-btn-sm" data-next="daily">${icon("open", 12)} Today's daily note</button>` : "";
      if (k === "new") return opts.writeNote && NEW_KINDS[arg] ? `<button class="vg-btn vg-btn-sm" data-next="${s}">${icon("plus", 12)} ${NEW_KINDS[arg].label}</button>` : "";
      if (k === "back") return `<button class="vg-btn vg-btn-sm" data-next="back">${icon("prev", 12)} Back to the graph</button>`;
      return `<button class="vg-btn vg-btn-sm" data-next="${k === "search" ? esc(s) : "search"}">${icon("search", 12)} Search notes</button>`; };   // "search:<words>" opens on them
    const bs = steps.map(btn).filter(Boolean);
    if (!bs.length) bs.push(btn("search"));
    return `<div class="vg-ins-actions vg-empty-next">${bs.join("")}</div>`;
  }
  function emptyNext(text, ...steps) { return `<div class="vg-empty">${text}</div>${nextButtons(steps)}`; }
  // the buttons emptyNext draws (a lens, a new note, search), working wherever it was drawn
  function wireNext(el) {
    el.querySelectorAll("[data-relens]").forEach(d => d.onclick = e => { e.stopPropagation(); openLens(d.dataset.relens); });
    el.querySelectorAll("[data-next]").forEach(d => d.onclick = e => { e.stopPropagation(); runNext(d.dataset.next); });
  }
  // the notes an empty state can start: where each goes, its tag (from the registry) and its name's suffix
  const NEW_KINDS = {
    note: { label: "New note", ask: "Name", folder: () => FOLDERS.inbox, suffix: "", tag: "", extra: "" },
    person: { label: "New person", ask: "Name", folder: () => FOLDERS.people, suffix: "", tag: "meta/people", extra: "type: person\n" },
    context: { label: "New project context", ask: "Project name", folder: () => FOLDERS.inbox, suffix: " - Context", tag: "meta/context", extra: "" },
  };
  async function runNext(step) {
    if (step.startsWith("search")) { closeLens(); closeMenu(); openPalette(step.includes(":") ? { query: step.slice(7) } : undefined); return; }
    if (step === "daily") { opts.openDaily(); return; }
    if (step === "back") { closeLens(); return; }
    const K = NEW_KINDS[step.split(":")[1]]; if (!K) return;
    const name = await confirmBox(K.label, `A note in ${esc(K.folder())}.`, "Create", K.ask);
    if (name) createNote(K, name);
  }
  async function createNote(K, name) {
    const title = safeName(name.split("\n")[0].trim()) + K.suffix, path = `${K.folder()}/${title}.md`;
    const md = `---\ncreated: ${today()}\n${K.tag ? `tags:\n  - ${K.tag}\n` : ""}${K.extra}---\n# ${title}\n\n`;
    try { await opts.writeNote(path, md, { mode: "create", open: true }); toast(`Created ${title}`, "ok"); }
    catch (e) { toast(e.message, "warn"); }
  }
  // The reports beside the picture. Each is a view like any other (VIEWS, in 20-maps.js): menu says which group of the picker
  // it's in, and the order here is the order within that group.
  const LENSES = {
    flowlens: { menu: "reports", name: "Work in progress", short: "Open work", icon: "waves", hint: "Open tasks from your daily notes: whether the number is growing, which are unusually old, and what keeps being planned and not done", render: () => "", load: loadFlow },
    stale: { menu: "reports", name: "Out of date", icon: "hourglass", hint: "Old notes others rely on, notes that name a version you don't run, and docs their code has moved past", render: () => lensStale() + codeBehindHtml(), more: again => lensParts([["Old version numbers", () => driftHtml(again)]]) },
    dupes: { menu: "reports", name: "Cleanup", icon: "copy", hint: "Likely duplicates, notes that may be in the wrong folder, pairs that link to each other, and notes with nothing above them", render: () => dupesHtml() + misfiledHtml(),
      more: async () => await lensParts([["Two-way links", twoWayHtml]]) || (dupesHtml() + misfiledHtml() ? "" : needsAnalysis("Finding duplicates") || emptyNext("Nothing to clean up.", "lens:stale")) },
    write: { menu: "reports", name: "What's missing", icon: "file", hint: "Notes to write, links to add, topics with no map, and notes your daily notes never mention", render: lensWrite, ...(opts.mocReport ? { more: () => lensParts([["Map alignment", mocAlignHtml]]) } : {}) },
    matrix: { menu: "reports", name: "Topic pairs", icon: "grid", hint: "A grid of every two topics: links between their notes against daily notes that name both. Red: named together, rarely linked", render: lensMatrix },
    attention: { menu: "reports", name: "Your week", icon: "star", hint: "What your daily notes talked about: how spread out each week was, each topic week by week, and each month's top topics", render: lensAttention },
    guide: { menu: "reports", name: "Find and replace", short: "Find text", icon: "search", hint: "Every note holding a tag, word or line, with near matches listed apart, and one change for all of them", render: lensGuide },
  };
  Object.keys(LENSES).forEach(k => { LENSES[k] = view("lens:" + k, { kind: "lens", lens: k, ...LENSES[k] }); });
  let lensKey = null;
  $(".vg-lens-close").onclick = () => closeLens();
  VGParts.wire($(".vg-lens-body"), { details: () => lensCards, onOpen: panel => wireLens(panel), openNote: (p, e) => { if (opts.openNote) opts.openNote(p, e.ctrlKey || e.metaKey); } });
  // Reports merged into the seven above, by the key a saved view, a link or an older version may still hold: the report that
  // answers it now, and the section to land on.
  const LENS_MOVED = {
    triage: ["stale"], debt: ["stale"], drift: ["stale", "Old version numbers"], code: ["stale", "Docs behind their code"], blast: ["stale"], spof: ["stale"],
    control: ["flowlens"], survival: ["flowlens", "Already unusually old"], follow: ["flowlens", "Kept planning, never got done"],
    twoway: ["dupes", "Pairs that link to each other"], folders: ["dupes", "Possibly misfiled"],
    blind: ["write", VGRules.LINK_WORDS.named], missing: ["write", "Not in any daily note"], maptree: ["write", "Maps and what they're missing"], mocalign: ["write", "Map alignment"],
    timeline: ["attention", "Topics, week by week"], river: ["attention", "Top topics by month"],
    ring: ["matrix"], projects: ["matrix"], people: ["matrix"], path: ["matrix"], adjacent: ["matrix"], netlens: ["matrix"],
  };
  // One part of a report that reads the vault: a part that fails says so in its own place, and the others still show.
  const lensPart = (name, run) => Promise.resolve().then(run).catch(err => { console.error(`Vault Graph: ${name} didn't load`, err); return emptyNext(esc(`${name} didn't load: ${(err && err.message) || err}.`), `lens:${lensKey}`); });
  const lensParts = async list => (await Promise.all(list.map(([name, run]) => lensPart(name, run)))).join("");
  // at: the title of a section to land on, for a count that stands for one section of a report (the unlinked-notes tile lands on its list)
  function openLens(k, keep, at) {
    const sc = SCENES[st.view]; if (sc && sc.game && !(sc.state && sc.state.state === "play")) setView("2d");   // a game on its title screen is left when a report opens (its text would show beside the report); a game in play keeps running under it
    if (LENS_MOVED[k]) { const [to, sec] = LENS_MOVED[k]; k = to; at = at || sec; }
    lensKey = k; lensCards = {}; closeDrawer(true); const box = $(".vg-lens"), l = LENSES[k];
    box.hidden = false; box.dataset.lens = k; root.classList.add("has-lens"); syncSelects();
    $(".vg-lens-title").textContent = l.name; $(".vg-lens-sub").textContent = l.hint;
    const body = $(".vg-lens-body"), none = !nodes.some(n => !special(n) && !n.ghost);
    body.innerHTML = none ? emptyNext("No notes in the graph yet.", "new:note") : l.render(); body.scrollTop = 0;
    body.querySelectorAll("[data-id]").forEach(d => d.onclick = () => { if (!lensBeside()) closeLens(); reveal(d.dataset.id); });
    body.querySelectorAll("[data-cl]").forEach(d => d.onclick = () => { if (!lensBeside()) closeLens(); focusClusters(d.dataset.cl.split(",").map(Number)); });
    wireLens(body); if (keep) VGParts.reopen(body, keep);
    const land = () => { const s = at && [...body.querySelectorAll("[data-sec]")].find(x => x.dataset.sec === at); if (!s) return; at = null; s.classList.add("is-landed"); body.scrollTop = s.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop; };
    land();
    // aria-busy while a lens loads: a screen reader hears it, and chartsSettled() (70-shell.js) waits for it
    body.removeAttribute("aria-busy"); const loaded = () => { if (lensKey === k) body.removeAttribute("aria-busy"); };
    if (none || !(l.load || l.more)) return;
    // load: the whole report has to be read first. more: what's drawn stands, and the parts that read the vault follow it.
    const into = l.load ? body : body.appendChild(document.createElement("div")); body.setAttribute("aria-busy", "true");
    if (l.load) { into.innerHTML = emptyNext(esc(`Loading ${l.name}…`), "back"); wireNext(into); } else into.innerHTML = `<p class="vg-muted vg-lens-note">Loading more…</p>`;
    const here = () => lensKey === k && into.isConnected;   // the report was closed, changed or redrawn while this was being read
    (l.load || l.more)(!!keep).then(html => { if (!here()) return; loaded(); into.innerHTML = html; wireLens(into); if (keep) { VGParts.reopen(into, keep); body.scrollTop = keep.y || 0; } land(); })
      .catch(err => { console.error(`Vault Graph: ${l.name} didn't load`, err); if (!here()) return; loaded(); into.innerHTML = emptyNext(esc(`${l.name} didn't load: ${(err && err.message) || err}.`), "lens:" + k); wireNext(into); });
  }
  function wireLens(body) {
    // every note row in a lens gets the shared actions behind "⋯", whatever buttons the lens adds itself
    body.querySelectorAll(".vg-sugg, .vg-st-row").forEach(row => {
      const item = row.querySelector("[data-id]"); if (!item || row.querySelector("[data-more]")) return;
      const btn = moreBtn(item.dataset.id); if (!btn) return;
      let acts = row.querySelector(".vg-sugg-acts, .vg-st-acts");
      if (!acts) { acts = document.createElement("span"); acts.className = "vg-sugg-acts"; row.appendChild(acts); }
      acts.insertAdjacentHTML("beforeend", btn);
    });
    wireFixes(body); wireMore(body);
    wireLensExtras(body); wireScience(body);
    wireNext(body);
    body.querySelectorAll("[data-id]").forEach(d => d.onclick = () => { if (!lensBeside()) closeLens(); reveal(d.dataset.id); });
    body.querySelectorAll("[data-cl]").forEach(d => d.onclick = () => { if (!lensBeside()) closeLens(); focusClusters(d.dataset.cl.split(",").map(Number)); });
    body.querySelectorAll("[data-bridge]").forEach(d => d.onclick = async e => { e.stopPropagation(); const [a, b] = d.dataset.bridge.split(",").map(Number);
      if (await confirmBox("Draft a bridge note", `Create a draft in ${FOLDERS.inbox} connecting <b>${esc(clusterName(a))}</b> and <b>${esc(clusterName(b))}</b>?`, "Create")) writeBridge(a, b); });
    body.querySelectorAll("[data-cell]").forEach(d => d.onclick = () => { body.querySelectorAll(".vg-mx-cell.is-on").forEach(x => x.classList.remove("is-on")); d.classList.add("is-on"); showCell(body, ...d.dataset.cell.split(",").map(Number)); });
    body.querySelectorAll("[data-move]").forEach(d => d.onclick = async e => {
      e.stopPropagation(); const id = d.dataset.move, to = d.dataset.to;
      if (!await confirmBox("Move note", `<div class="vg-move-prev"><span>${esc(id)}</span><b>→ ${esc(to)}/${esc(VGShared.baseOf(id))}</b></div>Links to it are updated automatically. Nothing is deleted.`, "Move")) return;
      try { await opts.moveNote(id, to); d.disabled = true; d.textContent = "Moved"; actionDone(); toast("Moved", "ok"); } catch (err) { toast("Couldn't move it", "warn"); }
    });
    body.querySelectorAll("[data-open]").forEach(d => d.onclick = e => { e.stopPropagation(); if (opts.openNote) opts.openNote(d.dataset.open, e.ctrlKey || e.metaKey); });
    body.querySelectorAll("[data-pin]").forEach(d => d.onclick = e => { e.stopPropagation(); pinReview(d.dataset.pin); d.disabled = true; d.textContent = "In review"; });
    body.querySelectorAll("[data-mocrow]").forEach(cb => cb.onchange = async () => {
      try { await opts.mocReport.tick(+cb.dataset.mocrow, cb.checked); } catch (err) { cb.checked = !cb.checked; toast("Couldn't update the report", "warn"); }
    });
    const ap = body.querySelector("[data-mocapply]");
    if (ap) ap.onclick = async () => {
      if (!await confirmBox("Apply ticked rows", "Only ticked rows are applied. Undo takes them back.", "Apply")) return;
      ap.disabled = true;
      try { await opts.mocReport.apply(); actionDone(); toast("Applied", "ok"); }
      catch (err) { ap.disabled = false; }
    };
  }
  function showCell(body, a, b) {
    const box = body.querySelector(".vg-mx-detail"); if (!box) return;
    const sugg = links.filter(l => VGRules.isSuggestion(l) && ((l.s.cluster === a && l.t.cluster === b) || (l.s.cluster === b && l.t.cluster === a)));
    const pr = (DATA.pairs || []).find(x => (x[0] === a && x[1] === b) || (x[0] === b && x[1] === a)) || [a, b, 0, 0];
    box.innerHTML = `<div class="vg-card"><div class="vg-card-h"><span>${esc(clusterName(a))} ↔ ${esc(clusterName(b))}</span><span class="vg-muted vg-card-hint">${plural(pr[2], "link")} · ${pr[3]} co-mentions in your daily notes</span></div>
      <div class="vg-ins-actions vg-wrap"><button class="vg-btn" data-cl="${a},${b}">${icon("target", 14)} Show both topics</button>
      ${opts.writeNote ? `<button class="vg-btn" data-bridge="${a},${b}">${icon("bridge", 14)} Draft bridge</button>` : ""}</div>
      ${lensSec("Suggested links", sugg.map(l => `<div class="vg-sugg"><button class="vg-item" data-id="${esc(l.s.id)}"><span class="vg-item-main"><span>${esc(l.s.name)} ↔ ${esc(l.t.name)}</span><span class="vg-item-sub">${esc(l.why)}</span></span></button>
        ${opts.linkNotes ? `<span class="vg-sugg-acts"><button class="vg-btn vg-btn-sm" data-mxlink="${esc(l.s.id)}|${esc(l.t.id)}">${icon("link", 12)} Link</button></span>` : ""}</div>`), { word: "links", empty: "No specific note pairs suggested yet — a bridge note is the way in." })}</div>`;
    wireLens(box);
    box.querySelectorAll("[data-mxlink]").forEach(d => d.onclick = async e => { e.stopPropagation(); const [x, y] = d.dataset.mxlink.split("|");
      if (await confirmBox("Link these notes", `Link <b>${esc(byId[x].name)}</b> → <b>${esc(byId[y].name)}</b>?`, "Link")) { await actOnSuggestion("link", x, y, d); showCell(body, a, b); } });
    box.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
  }
  // open tasks of a note: complete (tick) or cancel each in place, or close the whole note. Writes go through the
  // plugin's task actions (setTaskStatus / setNoteTasks), which every view and the sidebar share.
  async function renderTasks(id, box) {
    if (!opts.readTasks) return;
    box.innerHTML = `<div class="vg-empty">Loading tasks…</div>`;
    const tasks = await opts.readTasks(id), dated = byId[id].taskItems || [];
    const ageOf = t => { const m = dated.find(d => t.trim().startsWith(d[0].slice(0, 40))); return m && m[1] ? Math.round((Date.now() - Date.parse(m[1] + "T12:00")) / VGShared.DAY_MS) : null; };
    const all = tasks.length ? `<div class="vg-task-all"></div>` : "";
    box.innerHTML = all + (tasks.length ? tasks.slice(0, 30).map(tk => `<div class="vg-task"><label><input type="checkbox" data-line="${tk.line}" title="Complete"><span>${esc(VGShared.plainLinks(tk.text))}${ageOf(tk.text) != null ? ` <span class="vg-muted">· ${ageOf(tk.text)}d</span>` : ""}</span></label>` +
      (opts.setTaskStatus ? `<button class="vg-ibtn vg-task-cancel" data-cancel="${tk.line}" title="Cancel this task" aria-label="Cancel task">${icon("close", 12)}</button>` : "") + `</div>`).join("") +
      (tasks.length > 30 ? `<div class="vg-empty">…and ${tasks.length - 30} more in the note</div>` : "") : `<div class="vg-empty">No open tasks.</div>`);
    const settle = (row, how, tk) => { row.classList.add(how === "-" ? "is-cancelled" : "is-done"); row.querySelectorAll("input,button").forEach(x => x.disabled = true);
      byId[id].tasks = Math.max(0, byId[id].tasks - 1); actionDone(); dirty = true; kick(); };
    const set = async (tk, how, row) => { row.querySelectorAll("input,button").forEach(x => x.disabled = true);
      try { await (opts.setTaskStatus ? opts.setTaskStatus(id, tk.line, tk.text, how) : opts.toggleTask(id, tk.line, tk.text)); settle(row, how, tk); }
      catch (err) { const cb = row.querySelector("input"); if (cb) cb.checked = false; row.querySelectorAll("input,button").forEach(x => x.disabled = false); } };
    box.querySelectorAll("input[data-line]").forEach(cb => cb.onchange = () => set(tasks.find(x => x.line === +cb.dataset.line), "x", cb.closest(".vg-task")));
    box.querySelectorAll("[data-cancel]").forEach(b => b.onclick = () => set(tasks.find(x => x.line === +b.dataset.cancel), "-", b.closest(".vg-task")));
    // close them all: the shared Complete / Cancel actions, the same as in the inspector and the sidebar
    const allBox = box.querySelector(".vg-task-all");
    if (allBox) { const c = actionCtx(); VGActions.render(allBox, VGActions.forNote({ ...byId[id], tasks: tasks.length }, c, ["complete", "cancel"]), { ...byId[id], tasks: tasks.length }, c, { btn: "vg-btn vg-btn-sm" }); }
  }
  // Task lists stay open across redraws: an action publishes new state, the panel redraws, and the lists that were
  // open come back open. Every panel that shows a note's tasks toggles them through here.
  const openTasks = new Set();
  function toggleTasks(id, box) {
    if (box.childElementCount) { box.innerHTML = ""; openTasks.delete(id); return; }
    openTasks.add(id); return renderTasks(id, box);
  }
  // Re-render the open lens in place (after an action, or fresh vault data) without jumping back to the top
  function refreshLens() { if (!lensKey || !LENSES[lensKey]) return; const b = $(".vg-lens-body"), y = b.scrollTop, keep = { ...VGParts.opened(b), y }; openLens(lensKey, keep); b.scrollTop = y; }
  function closeLens() { lensKey = null; $(".vg-lens").hidden = true; root.classList.remove("has-lens"); root.focus({ preventScroll: true }); syncSelects(); }
  const shortName = c => clusterById[c] ? clusterName(c).split(" · ").slice(0, 2).join(" · ") : "—";
  const cellBg = (col, a) => `background:color-mix(in srgb, ${col} ${Math.round(a * 100)}%, transparent)`;

  // matrix columns and their key: numbered by position, matching the numbers in front of the row names (were "C" + the topic id, which meant nothing to read)
  const tipped = t => `title="${esc(t)}" aria-label="${esc(t)}"`;   // a cell's text is a number; its name says what the number is
  const mxCols = cs => cs.map((c, i) => `<th class="vg-mx-col" title="${esc(clusterName(c.id))}"><span style="color:${colorOf(c.id)}">${i + 1}</span></th>`).join("");
  const mxKey = cs => cs.map((c, i) => `${i + 1} ${esc(shortName(c.id))}`).join(" · ");
  function lensMatrix() {
    const topics = new Set(nodes.filter(passes).map(n => n.cluster));
    const cs = DATA.clusters.filter(c => c.size >= 5 && topics.has(c.id)).sort((a, b) => b.size - a.size), pair = {};
    (DATA.pairs || []).forEach(([a, b, l, m]) => { pair[a + "|" + b] = pair[b + "|" + a] = [l, m]; });
    const maxM = Math.max(1, ...(DATA.pairs || []).map(x => x[3])), maxL = Math.max(1, ...(DATA.pairs || []).map(x => x[2]));
    const isGap = {}; (DATA.gaps || []).forEach(g => { if (g.comentions > 0) isGap[g.a + "|" + g.b] = isGap[g.b + "|" + g.a] = true; });   // red = a pair the analysis lists as a gap, so the tile, the card and the matrix name the same pairs
    const head = `<tr><th></th>${mxCols(cs)}</tr>`;
    const rows = cs.map(a => `<tr><th class="vg-mx-row"><button class="vg-mx-name" data-cl="${a.id}"><span class="vg-dot" style="background:${colorOf(a.id)}"></span>${cs.indexOf(a) + 1} ${esc(shortName(a.id))}</button></th>` +
      cs.map(b => {
        if (a.id === b.id) return `<td class="vg-mx-self" title="${a.size} notes">${a.size}</td>`;
        const [l, m] = pair[a.id + "|" + b.id] || [0, 0];
        const gap = m / maxM * (1 / (1 + l * 0.6));   // talked about together, barely linked
        const style = isGap[a.id + "|" + b.id] ? cellBg("var(--vg-gap)", Math.min(0.85, 0.15 + gap * 1.6)) : l ? cellBg("var(--vg-ok)", Math.min(0.6, 0.1 + Math.log1p(l) / Math.log1p(maxL) * 0.5)) : "";
        return `<td><button class="vg-mx-cell" style="${style}" data-cell="${a.id},${b.id}" ${tipped(`${clusterName(a.id)} ↔ ${clusterName(b.id)}: ${plural(l, "link")}, ${m} co-mentions`)}>${l || m ? `${l}<small>/${m}</small>` : ""}</button></td>`;
      }).join("") + `</tr>`).join("");
    const worst = shownGaps().filter(g => clusterById[g.a] && clusterById[g.b] && g.comentions > 0).map(g => ({ a: g.a, b: g.b, l: g.links, m: g.comentions, u: g.usual }));   // the analysis's own order, the same as the banner; a gap is talked about together, so no co-mentions, no gap
    return `<div class="vg-mx-wrap"><table class="vg-mx">${head}${rows}</table></div><div class="vg-mx-detail"></div>
      ${DATA.engine ? `<p class="vg-muted vg-lens-note">Co-mentions need the analysis, which this vault doesn't have yet.</p>` : ""}<p class="vg-muted vg-lens-note">Cell = <b>links</b>/<small>co-mentions</small>. ${worst.length ? `Red: one of the ${Object.keys(isGap).length / 2} listed gaps. Gap: named together in daily notes, linked less than is usual. Green: has links, not a listed gap. Plain: no links, not a listed gap.` : "Green: has links. Plain: no links."} Click a cell for what to do about it.</p>${VGParts.more({ label: "Column key", body: `<p>${mxKey(cs)}</p>` })}
      ${lensSec("Gaps", worst.map(g => `<div class="vg-gaprow"><button class="vg-item" data-cl="${g.a},${g.b}"><span class="vg-dots"><span class="vg-dot" style="background:${colorOf(g.a)}"></span><span class="vg-dot" style="background:${colorOf(g.b)}"></span></span>
        <span class="vg-item-main"><span>${esc(clusterName(g.a))} ↔ ${esc(clusterName(g.b))}</span><span class="vg-item-sub">${VGShared.gapWhy({ comentions: g.m, links: g.l, usual: g.u })}</span></span></button>
        ${opts.writeNote ? `<button class="vg-ibtn" data-bridge="${g.a},${g.b}" title="Draft a bridge note">${icon("bridge", 15)}</button>` : ""}</div>`), { count: null, first: 6, hint: VGShared.GAP_RANK, empty: DATA.engine ? undefined : `${VGShared.NO_GAPS} Click a cell with many co-mentions to link more of its notes.` })}`;
  }

  // each topic, and each note, as a strip of weeks: darker where more daily notes name it
  function timelineHtml() {
    const T = DATA.timeline; if (!T || !T.weeks.length) return "";
    const W = T.weeks.length, trend = v => { const a = v.slice(-4).reduce((s, x) => s + x, 0) / 4, b = v.slice(-12, -4).reduce((s, x) => s + x, 0) / 8; return a - b; };
    const strip = (v, col) => { const mx = Math.max(1, ...v); return `<span class="vg-tl-strip">${v.map((x, i) => `<i style="${x ? cellBg(col, 0.15 + 0.85 * x / mx) : ""}" title="week of ${T.weeks[i]}: ${x}"></i>`).join("")}</span>`; };
    const tag = v => { const d = trend(v), base = v.slice(-12, -4).reduce((s, x) => s + x, 0) / 8; return d > Math.max(0.4, base * 0.6) ? `<span class="vg-tl-tag is-up">↑ heating</span>` : d < -Math.max(0.4, base * 0.6) ? `<span class="vg-tl-tag is-down">↓ cooling</span>` : ""; };
    // a date every 8 weeks, each with room to its right: closer together they touch in the panel's width
    const months = T.weeks.map((w, i) => i % 8 === 0 && W - i >= 4 ? `<span style="grid-column:${i + 1} / span ${Math.min(8, W - i)}">${VGShared.shortDate(w)}</span>` : "").join("");
    const total = T.weeks.map((_, i) => Object.values(T.clusters).reduce((s, v) => s + v[i], 0));
    const cl = Object.entries(T.clusters).filter(([c]) => clusterById[c]).sort((a, b) => b[1].reduce((s, x) => s + x, 0) - a[1].reduce((s, x) => s + x, 0));
    const nt = Object.entries(T.notes).filter(([id]) => byId[id]).sort((a, b) => trend(b[1]) - trend(a[1]));
    const axis = `<div class="vg-tl-row vg-tl-axis"><span></span><span class="vg-tl-months" style="grid-template-columns:repeat(${W},1fr)">${months}</span></div>
      <div class="vg-tl-row"><span class="vg-tl-label"><b>All topics</b></span>${strip(total, "var(--vg-accent)")}</div>`;
    return `<div class="vg-tl">${lensSec("Topics, week by week", cl.map(([c, v]) => `<div class="vg-tl-row"><button class="vg-tl-label" data-cl="${c}"><span class="vg-dot" style="background:${colorOf(+c)}"></span><span class="vg-tl-name">${esc(shortName(+c))} ${tag(v)}</span></button>${strip(v, colorOf(+c))}</div>`), { first: 8, word: "topics", lead: axis, hint: "Darker weeks have more daily notes that link or name it. Heating and cooling compare the last 4 weeks with the 8 before." })}
      ${lensSec("Notes, heating up first", nt.map(([id, v]) => `<div class="vg-tl-row"><button class="vg-tl-label" data-id="${esc(id)}"><span class="vg-dot" style="background:${colorOf(byId[id].cluster)}"></span><span class="vg-tl-name">${esc(byId[id].name)} ${tag(v)}</span></button>${strip(v, colorOf(byId[id].cluster))}${trend(v) < -0.2 ? `<button class="vg-btn vg-btn-sm vg-tl-pin" data-pin="${esc(id)}" title="Add to today's review">Review now</button>` : ""}</div>`), { first: 8, word: "notes" })}</div>`;
  }

  // Notes sitting away from the folder most of their topic lives in.
  function misfiledHtml() {
    const top = id => id.split("/").slice(0, 2).join("/"), groups = {};
    nodes.filter(n => !special(n) && n.cluster >= 0 && n.id.includes("/")).forEach(n => (groups[top(n.id)] = groups[top(n.id)] || []).push(n));
    const home = {};   // each cluster's home folder: where most of it lives
    nodes.filter(n => !special(n) && n.cluster >= 0).forEach(n => { const f = top(n.id); (home[n.cluster] = home[n.cluster] || {})[f] = (home[n.cluster][f] || 0) + 1; });
    const homeOf = c => Object.entries(home[c] || {}).sort((a, b) => b[1] - a[1])[0];
    const odd = [];
    Object.entries(groups).filter(([, ms]) => ms.length >= 4).forEach(([f, ms]) => {
      const per = {}; ms.forEach(n => per[n.cluster] = (per[n.cluster] || 0) + 1);
      ms.forEach(n => { const h = homeOf(n.cluster); if (h && h[0] !== f && h[1] >= 0.5 * clusterById[n.cluster].size && per[n.cluster] <= 2) odd.push([n, h[0]]); });
    });
    return odd.length ? lensSec("Possibly misfiled", odd.sort((a, b) => b[0].bc - a[0].bc).slice(0, 40).map(([n, h]) => `<div class="vg-sugg">${noteRow(n.id, `in ${esc(top(n.id))} · its topic lives in <b>${esc(h)}</b>`)}
        ${opts.moveNote && !VGRules.RULES.not_map_tops.includes(h.split("/")[0]) ? `<span class="vg-sugg-acts"><button class="vg-btn vg-btn-sm" data-move="${esc(n.id)}" data-to="${esc(h)}">Move to ${esc(VGShared.baseOf(h))}</button></span>` : ""}</div>`), { count: odd.length, word: "notes", hint: "Notes in a different folder from most of their topic, best connected first." }) : "";
  }


  async function mocAlignHtml() {
    const rep = await opts.mocReport.load(); if (!rep || !rep.rows.length) return "";
    const groups = {}; rep.rows.forEach(r => (groups[r.section] = groups[r.section] || []).push(r));
    const ticked = rep.rows.filter(r => /[xX]/.test(r.state)).length;
    const body = `<p class="vg-muted vg-lens-note">${esc(rep.path)} · ${rep.rows.length} rows · <b>${ticked}</b> ticked. Ticking here edits the report; nothing else changes until you apply.</p>
      ${opts.mocReport.apply ? `<div class="vg-ins-actions"><button class="vg-btn vg-btn-primary" data-mocapply>${icon("sparkles", 14)} Apply ticked rows</button></div>` : `<p class="vg-muted vg-lens-note">Applying runs on desktop.</p>`}
      ${Object.entries(groups).map(([sec, rows]) => lensSec(sec, rows.map(r => `<label class="vg-task vg-mocrow ${r.state === "-" ? "is-done" : ""}">
        <input type="checkbox" data-mocrow="${r.line}" ${/[xX]/.test(r.state) ? "checked" : ""} ${r.state === "-" ? "disabled" : ""}><span>${esc(r.label.replace(/\[\[([^\]|]*)(\|[^\]]*)?\]\]/g, "$1").replace(/[`*]/g, ""))}</span></label>`), { word: "rows" })).join("")}`;
    return VGParts.section({ title: "Map alignment", count: rep.rows.length, body });
  }


  // Each month's top topics, for quarterly write-ups.
  function topMonths() {
    const T = DATA.timeline; if (!T || T.weeks.length < 3) return "";
    const months = {};   // month -> topic -> daily notes
    T.weeks.forEach((w, i) => { const m = w.slice(0, 7); Object.entries(T.clusters).forEach(([c, v]) => { if (clusterById[c] && v[i]) (months[m] = months[m] || {})[c] = (months[m][c] || 0) + v[i]; }); });
    const rows = Object.entries(months).sort((a, b) => b[0].localeCompare(a[0])).map(([m, per]) => {
      const top3 = Object.entries(per).sort((a, b) => b[1] - a[1]).slice(0, 3);
      return `<div class="vg-rv-month"><b>${esc(new Date(m + "-15T12:00").toLocaleDateString(undefined, { month: "long", year: "numeric" }))}</b>${top3.map(([c, k]) =>
        `<button class="vg-rv-chip" data-cl="${c}"><span class="vg-dot" style="background:${colorOf(+c)}"></span>${esc(clusterName(+c))} <span class="vg-muted">${k}</span></button>`).join("")}</div>`;
    });
    return rows.length ? lensSec("Top topics by month", rows, { count: null, first: 6, word: "months", hint: "The number is how many daily notes that month link or name the topic." }) : "";
  }

  // Every map (MOC) with its topics, what it lists and what it's missing, fixable in place
  function mapsHtml() {
    const row = (id, extra, add) => byId[id] ? `<div class="vg-sugg">${noteRow(id, extra)}${add && canAddToMap() ? `<span class="vg-sugg-acts"><button class="vg-btn vg-btn-sm" data-addmap="${esc(add)}|${esc(id)}">${icon("plus", 12)} Add</button></span>` : ""}</div>` : "";
    const cards = mocs.map(m => {
      const miss = m.clusters.flatMap(c => (m.missing[c] || []).filter(id => byId[id]));
      const inTopics = m.members.filter(id => byId[id] && m.clusters.includes(byId[id].cluster)), other = m.members.filter(id => byId[id] && !m.clusters.includes(byId[id].cluster));
      const size = m.clusters.reduce((s, c) => s + (clusterById[c] ? clusterById[c].size : 0), 0), cover = size ? Math.min(100, Math.round(100 * inTopics.length / size)) : 100;
      const topics = m.clusters.map(c => {
        const listed = inTopics.filter(id => byId[id].cluster === c), ms = (m.missing[c] || []).filter(id => byId[id]);
        return VGParts.more({ cls: "vg-mt-topic", head: `<span class="vg-dot" style="background:${colorOf(c)}"></span>${esc(clusterName(c))}
            <span class="vg-muted">${listed.length} listed · ${ms.length ? `<b class="vg-mt-miss">${ms.length} to add</b>` : "nothing to add"}</span>`, body: `${ms.length ? lensSec("To add", ms.sort((a, b) => byId[b].bc - byId[a].bc).map(id => row(id, `${byId[id].recent ? `${byId[id].recent} recent · ` : ""}${byId[id].age}d since edit`, m.id)), { count: null, word: "notes" }) : ""}
          ${listed.length ? lensSec("Listed", listed.map(id => row(id, "")), { count: null, word: "notes" }) : ""}` });
      }).join("");
      return `<div class="vg-mt"><div class="vg-mt-head"><button class="vg-item" data-id="${esc(m.id)}"><i class="vg-lg-hex"></i><span class="vg-item-main"><span>${esc(m.title)}</span>
          <span class="vg-item-sub">${plural(m.clusters.length, "topic")} · ${plural(m.members.length, "link")}${other.length ? ` · ${other.length} outside its topics` : ""}</span></span></button>
          <span class="vg-mt-cover" title="${cover}% of its topics' notes are listed"><i style="width:${cover}%;background:${cover >= 80 ? "var(--vg-ok)" : cover >= 50 ? "var(--vg-warn)" : "var(--vg-gap)"}"></i></span><span class="vg-count">${cover}%</span>
          ${miss.length && canAddToMap() ? `<button class="vg-btn vg-btn-sm" data-addall="${esc(m.id)}">Add all ${miss.length}</button>` : ""}</div>${topics}</div>`;
    });
    const order = mocs.map((m, i) => [i, m.clusters.flatMap(c => m.missing[c] || []).length]).sort((a, b) => b[1] - a[1]).map(([i]) => cards[i]);
    const unmapped = DATA.clusters.filter(c => !mocOf[c.id] && c.size >= 6).sort((a, b) => b.size - a.size);
    return `${mocs.length ? VGParts.section({ title: "Maps and what they're missing", count: mocs.length, hint: `Most missing first. Open a topic for the notes it lists and the ones it's missing; Add puts them under "Also in this topic".`, body: VGParts.list(order, { first: 6, word: "maps" }) }) : ""}
      ${unmapped.length ? lensSec("Topics with no map", unmapped.map(c => topicLine(c.id, plural(c.size, "note"), opts.writeNote ? `<button class="vg-btn vg-btn-sm" data-draftmap="${c.id}">Draft map</button>` : "")), { word: "topics", hint: "No map links to these topics, so search is the only way to them." }) : ""}`;
  }

  const shortDate = VGShared.shortDate;
  const actBtn = (attr, id, label) => `<button class="vg-btn vg-btn-sm" ${attr}="${esc(id)}">${label}</button>`;

  // 1. Important but stale: how much the vault leans on a note vs. how long since it was edited.
  // Top-left = notes your work depends on that may have drifted out of date.
  const STALE_AFTER = Q.stale_days;   // the shared rule: one meaning of stale everywhere
  function staleChart() {
    const ns = nodes.filter(n => !special(n) && !n.ghost && n.cluster >= 0);
    if (!ns.length) return "";
    impMax = null; const imp = importance;   // the shared measure (fresh maxes: the lens can open after edits)
    const VW = 1000, VH = 320, P = 30, maxAge = Math.max(STALE_AFTER * 2, ...ns.map(n => n.age || 0));
    const x = a => P + (VW - 2 * P) * Math.log1p(a) / Math.log1p(maxAge), y = v => VH - P - (VH - 2 * P) * v;
    const cut = 0.35;
    const dots = ns.map(n => { const v = imp(n), danger = v >= cut && staleFor(n, STALE_AFTER);
      return `<circle class="vg-st-dot ${danger ? "is-hot" : ""}" data-id="${esc(n.id)}" cx="${x(n.age || 0).toFixed(1)}" cy="${y(v).toFixed(1)}" r="${danger ? 5 : 3.2}" fill="${colorOf(n.cluster)}"><title>${esc(n.name)} · ${n.age}d since edit · ${n.inlinks} links in · ${n.mentions} daily mentions</title></circle>`; }).join("");
    const ticks = [1, 7, 30, 90, 180, 365, 730].filter(d => d <= maxAge).map(d => `<text class="vg-rv-tick" x="${x(d).toFixed(1)}" y="${VH - 8}" text-anchor="middle">${d < 30 ? d + "d" : d < 365 ? Math.round(d / 30) + "mo" : Math.round(d / 365) + "y"}</text>`).join("");
    return `<svg class="vg-st" viewBox="0 0 ${VW} ${VH}" role="img" aria-label="Importance against staleness">
        <rect class="vg-st-zone" x="${x(STALE_AFTER)}" y="${P}" width="${VW - P - x(STALE_AFTER)}" height="${y(cut) - P}"/>
        <line class="vg-st-axis" x1="${x(STALE_AFTER)}" x2="${x(STALE_AFTER)}" y1="${P}" y2="${VH - P}"/><line class="vg-st-axis" x1="${P}" x2="${VW - P}" y1="${y(cut)}" y2="${y(cut)}"/>
        <text class="vg-rv-tick" x="${VW - P}" y="${P - 8}" text-anchor="end">relied on · stale</text><text class="vg-rv-tick" x="${P}" y="${P - 8}">relied on · fresh</text>
        ${dots}${ticks}</svg>`;
  }

  // 2. Write these next: links pointing at notes that don't exist, and short notes many others lean on
  function createGhost(n) {
    const md = `---\ncreated: ${today()}\n---\n# ${n.name}\n\n` +
      `${VGRules.createdFromLine(n.from.filter(id => byId[id]).map(id => byId[id].name))}\n\n`;
    return opts.writeNote(`${FOLDERS.inbox}/${safeName(n.name)}.md`, md, { mode: "create", open: true }).then(() => { n.created = true; toast(`Created ${n.name} in ${FOLDERS.inbox}`, "ok"); });
  }
  function lensWrite() {
    const wanted = nodes.filter(n => n.ghost && !n.created).sort((a, b) => b.from.length - a.from.length);
    const stubs = nodes.filter(n => !special(n) && !n.ghost && (n.words || 0) < Q.stub_words && (n.inlinks || 0) >= 2)
      .sort((a, b) => b.inlinks - a.inlinks || b.mentions - a.mentions);
    const wantedRow = n => `<div class="vg-sugg"><button class="vg-item" data-id="${esc(n.id)}"><span class="vg-dot is-ghost"></span><span class="vg-item-main"><span>${esc(n.name)}</span>
        <span class="vg-item-sub">linked from ${plural(n.from.length, "note")}: ${n.from.filter(id => byId[id]).slice(0, 3).map(id => esc(byId[id].name)).join(", ")}${n.from.length > 3 ? "…" : ""}</span></span></button>
        ${opts.writeNote && n.creatable ? `<span class="vg-sugg-acts">${actBtn("data-ghost", n.id, `${icon("file", 12)} Create`)}</span>` : ""}</div>`;
    Object.assign(lensCards, { wanted: rowsDetail("Linked but never written", () => wanted.map(wantedRow), "notes"), once: rowsDetail("Named once", () => wanted.filter(n => n.from.length === 1).map(wantedRow), "notes") });
    const listed = new Set(stubs.map(n => n.id));   // notes an earlier section shows, so the daily-note list doesn't repeat them
    const named = opts.wantedCounts ? opts.wantedCounts() : null, ch = named && named.length >= 10 ? VGScience.chao1(named) : null;
    const html = `${ch ? `${sciFacts([[String(ch.S), "notes linked but not written", "Every link in the vault that points at a note that doesn't exist.", "wanted"], [`${ch.f1} / ${ch.f2}`, "linked once / twice", "Most wanted notes are named only once or twice, which is what the estimate reads.", "once"], [`${Math.round(ch.unseen)}+`, "never named yet", "Chao1's estimate: how many more you'd expect to find if you kept writing. A lower bound, from the way ecologists count species they haven't seen."]])}` : ""}${wanted.length ? lensSec("Linked but never written", wanted.slice(0, 100).map(wantedRow), { count: wanted.length, word: "notes", hint: "Notes other notes already point at, most wanted first." }) : ""}${stubs.length ? lensSec("Short notes that others rely on", stubs.slice(0, 100).map(n => noteLine(n.id, `${n.words || 0} words · ${n.inlinks} links in${n.mentions ? ` · ${n.mentions} mentions` : ""}`, opts.openNote ? actBtn("data-open", n.id, `${icon("open", 12)} Open`) : "")), { count: stubs.length, word: "notes" }) : ""}${unlinkedHtml(listed)}${mapsHtml()}${missingHtml(listed)}${codeUndocHtml()}`;
    return html.trim() ? html : emptyNext("Every link points at a real note, every note is linked, and every topic has a map.", "new:note", "lens:stale");
  }

  // Notes no daily mentions. They feed neither Your week nor Weather, so a note listed here is invisible to them.
  function missingHtml(listed) {
    const miss = DATA.dailies_used == null ? [] : VGRules.unmentioned(nodes).filter(n => !listed.has(n.id)); if (!miss.length) return "";
    return `${lensSec("Not in any daily note", miss.slice(0, 100).map(n => noteLine(n.id, `${plural(n.inlinks || 0, "link")} in`, opts.openNote ? actBtn("data-open", n.id, `${icon("open", 12)} Open`) : "")), { count: miss.length, word: "notes", hint: `Not mentioned in any of the ${DATA.dailies_used} daily notes read, most linked first. Name one in the next standup or journal.` })}`;
  }

  // Standup follow-through: "Work Expected Tomorrow" items the next standups never list as done
  const FT = { next: ["Done next day", "var(--vg-ok)"], later: ["Done later", "color-mix(in srgb, var(--vg-ok) 55%, var(--vg-accent))"],
    carried: ["Carried forward", "var(--vg-warn)"], dropped: ["No sign of it", "var(--vg-muted)"], pending: ["Tomorrow's plan", "var(--vg-accent)"] };
  const ftKey = i => i.d + "|" + i.t.split(" · ")[0].slice(0, 120);
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const standupPath = d => { const [y, m] = d.split("-"); return `${FOLDERS.daily}/${y}/${m}-${MONTHS[+m - 1]}/Standups/Daily Standup ${d}.md`; };
  function followHtml() {
    const F = DATA.followthrough, items = (F && F.items) || []; if (!items.length) return "";
    // the same plan written on several days is one thing you kept meaning to do: group by its first key words
    const key = t => t.toLowerCase().replace(/\[\[|\]\]/g, "").replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(w => w.length > 3).slice(0, 5).join(" ");
    const groups = {}; items.forEach(i => { (groups[key(i.t)] = groups[key(i.t)] || []).push(i); });
    const ft = review.ft || {}, handled = i => ft[ftKey(i)];
    const stuck = Object.values(groups).filter(g => g.length >= 2 && !g.some(i => i.s === "next" || i.s === "later") && !handled(g[g.length - 1])).sort((a, b) => b.length - a.length || b[b.length - 1].d.localeCompare(a[a.length - 1].d));
    const dropped = Object.values(groups).filter(g => g.length === 1 && g[0].s === "dropped" && !handled(g[0])).map(g => g[0]).sort((a, b) => b.d.localeCompare(a.d));
    const done0 = Object.entries(ft).sort((a, b) => b[1].date.localeCompare(a[1].date));
    const acts = i => `<span class="vg-sugg-acts">${opts.openNote ? `<button class="vg-btn vg-btn-sm" data-ftopen="${esc(i.d)}" title="Open the standup it was planned in">${icon("open", 12)}</button>` : ""}
      <button class="vg-btn vg-btn-sm" data-ftdone="${esc(ftKey(i))}" title="It got done (the standups just didn't say so): stop listing it">Done</button>
      <button class="vg-btn vg-btn-sm vg-btn-ghost" data-ftdrop="${esc(ftKey(i))}" title="Not planned any more: stop listing it">Drop</button></span>`;
    const row = (i, extra, act) => `<div class="vg-ft-row"><span class="vg-ft-dot" style="background:${FT[i.s][1]}" title="${FT[i.s][0]}"></span><span class="vg-ft-main"><span>${esc(i.t.split(" · ")[0])}</span>
      <span class="vg-item-sub">${extra}</span></span>${act ? acts(i) : ""}</div>`;
    // each item is matched to the next week's "Work Completed" lines by the rarer words they share, so a match is approximate
    return `${stuck.length ? lensSec("Kept planning, never got done", stuck.slice(0, 25).map(g => row(g[g.length - 1], `planned ${plural(g.length, "time")} · ${shortDate(g[0].d)} → ${shortDate(g[g.length - 1].d)}`, true)), { count: stuck.length, word: "plans", hint: `In "Work Expected Tomorrow" on two or more days, with nothing like it in the next week's "Work Completed".` }) : ""}
      ${dropped.length ? VGParts.more({ label: "Planned once, no sign of it after", count: dropped.length, body: dropped.slice(0, 40).map(i => row(i, `planned ${shortDate(i.d)}`, true)).join("") }) : ""}
      ${done0.length ? VGParts.more({ label: "Handled by you", count: done0.length, body: done0.slice(0, 60).map(([k, v]) => `<div class="vg-ft-row"><span class="vg-ft-main"><span>${esc(v.t)}</span>
        <span class="vg-item-sub">${v.how === "done" ? "marked done" : "dropped"} ${shortDate(v.date)}</span></span><span class="vg-sugg-acts"><button class="vg-btn vg-btn-sm vg-btn-ghost" data-ftundo="${esc(k)}">Undo</button></span></div>`).join("") }) : ""}`;
  }

  // Duplicates: notes flagged "(duplicate to merge)", same-name copies, and near-identical text, side by side
  function dupesHtml() {
    const pairs = [], seen = new Set();
    const add = (a, b, why) => { const k = [a, b].sort().join("|"); if (a !== b && byId[a] && byId[b] && !seen.has(k)) { seen.add(k); pairs.push({ a, b, why }); } };
    const plain = s => s.replace(/\s*\(duplicate to merge\)\s*$/i, "").trim().toLowerCase();
    const real = nodes.filter(n => !special(n) && !n.ghost);
    real.filter(n => /\(duplicate to merge\)/i.test(n.name)).forEach(n => {
      const twin = real.find(m => m !== n && plain(m.name) === plain(n.name)) ||
        real.filter(m => m !== n && links.some(l => l.kind === "similar" && ((l.s === n && l.t === m) || (l.t === n && l.s === m))))[0];
      if (twin) add(n.id, twin.id, "flagged “duplicate to merge”"); else pairs.push({ a: n.id, b: null, why: "flagged “duplicate to merge”, no twin found by name" });
    });
    const byName = {}; real.forEach(n => (byName[n.name.toLowerCase()] = byName[n.name.toLowerCase()] || []).push(n));
    Object.values(byName).filter(g => g.length > 1).forEach(g => add(g[0].id, g[1].id, "same name, different folders"));
    (DATA.near_dupes || []).forEach(([a, b, s, how]) => add(a, b, how === "text" ? `${Math.round(s * 100)}% the same text` : `${Math.round(s * 100)}% same wording`));
    if (!pairs.length) return "";
    const side = (id, other) => { const n = byId[id], mine = [...nb[id]].filter(x => x !== other), theirs = other ? new Set(nb[other]) : new Set();
      const only = mine.filter(x => !theirs.has(x));
      return `<div class="vg-dp-side"><button class="vg-item" data-id="${esc(id)}"><span class="vg-item-main"><span>${esc(n.name)}</span><span class="vg-item-sub">${esc(n.folder || "/")} · ${n.words || 0} words · ${n.age}d since edit · ${n.inlinks} links in</span></span></button>
        <div class="vg-item-sub">${other ? `${plural(only.length, "link")} the other doesn't have` : plural(mine.length, "link")}${only.length ? ": " + only.slice(0, 6).map(x => esc(byId[x].name)).join(", ") + (only.length > 6 ? "…" : "") : ""}</div></div>`; };
    return VGParts.section({ title: "Likely duplicates", count: pairs.length, hint: "Pairs that look like the same note. Each side lists the links only it has, which is what a merge would need to carry over.",
      body: VGParts.list(pairs.map(p => `<div class="vg-dp"><div class="vg-dp-why">${esc(p.why)}</div><div class="vg-dp-pair">${side(p.a, p.b)}${p.b ? side(p.b, p.a) : ""}</div>
        <div class="vg-sugg-acts">${opts.openNote && p.b ? `<button class="vg-btn vg-btn-sm" data-openboth="${esc(p.a)}|${esc(p.b)}">${icon("open", 12)} Open both</button>` : ""}
        ${opts.dismissPair && p.b ? `<button class="vg-btn vg-btn-sm" data-notdup="${esc(p.a)}|${esc(p.b)}">Not duplicates</button>` : ""}</div></div>`), { first: 5, word: "pairs" }) });
  }


  // Stale triage: an old note isn't a problem by itself. Records are exempt; the rest split by what to do about them,
  // riskiest first, each group with the button that does its job. A note sits in the first group it fits.
  function lensStale() {
    const ns = nodes.filter(n => !special(n) && !n.ghost), stale = ns.filter(n => staleFor(n, Q.stale_days)), records = ns.filter(n => isRecord(n) && n.age > Q.stale_days);
    const used = new Set(), take = f => stale.filter(n => !used.has(n.id) && f(n)).map(n => (used.add(n.id), n));
    const debt = debtOf(), cost = new Map(debt.rows.map(r => [r.n.id, r])), relied = debt.known ? take(n => cost.has(n.id)).sort((a, b) => cost.get(b.id).cost - cost.get(a.id).cost) : take(n => (n.inlinks || 0) >= 4).sort(byImportance);
    const tasks = take(n => n.tasks > 0).sort((a, b) => (b.taskAge || 0) - (a.taskAge || 0) || b.tasks - a.tasks);
    const islands = take(n => n.isolated).sort((a, b) => b.age - a.age);
    const rest = take(() => true).sort(byImportance);
    const row = (n, sub, acts, extra) => `<div class="vg-sugg vg-st-row">${noteRow(n.id, sub)}<span class="vg-sugg-acts">${acts}</span>${extra || ""}</div>`;
    const open = n => opts.openNote ? actBtn("data-open", n.id, `${icon("open", 12)} Open`) : "";
    const ok = n => opts.stampReviewed ? actBtn("data-reviewed", n.id, "Still current") : "";
    const sec = (title, list, hint, render, max, about) => !list.length ? "" : lensSec(title, list.slice(0, max).map(render), { count: list.length, hint, about, word: "notes" });
    return `${debt.facts}${staleChart()}${sciRead(`Up = relied on (links in, daily mentions, most connecting, recent mentions). Right = days since the last edit (log scale). The shaded corner is relied on and not edited in ${STALE_AFTER}+ days. Click a dot to find it. ${debt.read}`)}<p class="vg-muted vg-lens-note"><b>${stale.length}</b> notes haven't changed in ${Q.stale_days}+ days.</p>${lensAbout(`${records.length} more are records (finished work, release notes, meetings, reports, dated logs): they're meant to stay as written, so they don't count. Work top to bottom; at 5 a day the first group clears in about ${plural(Math.max(1, Math.ceil(relied.length / 35)), "week")}. ${debt.about}`)}` +
      (stale.length ? "" : emptyNext("No note is out of date.", "search")) +
      sec("Relied on", relied, "Still right → Still current. Wrong → open and fix.",
        n => { const r = cost.get(n.id); return row(n, r ? `${Math.round(r.cost)} note-years · ${r.direct} link to it directly, ${r.reach} through others · ${(r.age / 365).toFixed(1)} years since an edit` : `${n.inlinks} links in · ${n.age}d since edit`, open(n) + ok(n)); }, 100, `${debt.known ? "Other notes rest on these through links written into them, most costly first" : "Four or more notes link here"}, so an out-of-date version misleads them. Still current records a review date and doesn't edit the note.`) +
      sec("Holding open tasks", tasks, "Old tasks rot faster than notes. Tick what's done; cancel the rest with [-] in the note.",
        n => row(n, `${plural(n.tasks, "open task")}${n.taskAge != null ? ` · oldest ${n.taskAge}d` : ""} · ${n.age}d since edit`, (opts.readTasks ? `<button class="vg-btn vg-btn-sm" data-sttasks="${esc(n.id)}">Tasks</button>` : "") + open(n), `<div class="vg-st-tasks"></div>`), 100) +
      sec("Stale and unconnected", islands, "Nothing links in or out. Archive what's finished; link the rest from its map or a related note.",
        n => row(n, `${n.words || 0} words · ${n.age}d since edit`, open(n) + (opts.moveNote ? actBtn("data-archive", n.id, "Archive") : "")), 100) +
      sec("Everything else", rest, "Connected but not heavily relied on. Fine to leave; review when you're in the area.",
        n => row(n, `${n.inlinks} links in · ${n.age}d since edit`, open(n) + ok(n)), 100) +
      VGParts.more({ label: "Records, exempt", count: records.length, body: records.slice(0, 100).map(n => row(n, `${n.age}d since edit`, open(n))).join("") });
  }

  // Things the vault knows that you don't see: named but never linked, islands (written but connected to nothing),
  // hard-to-find notes (they link out, nothing links in) and topics gone quiet
  function unlinkedHtml(listed) {
    const ns = nodes.filter(n => !special(n) && !n.ghost);
    const said = saidUnlinked;   // the same list the Insights card shows
    const quiet = DATA.clusters.map(c => { const mem = ns.filter(n => n.cluster === c.id);
      return { c, size: mem.length, recent: mem.reduce((s, n) => s + (n.recent || 0), 0), age: Math.min(...mem.map(n => n.age || 0)) }; })
      .filter(x => x.size >= 5 && !x.recent).sort((a, b) => b.size - a.size);
    const islands = ns.filter(n => n.isolated).sort((a, b) => b.words - a.words);
    const deadEnds = ns.filter(n => !n.inlinks && (n.outlinks || 0) >= 3).sort((a, b) => b.outlinks - a.outlinks);
    said.forEach(([id]) => listed.add(id)); [...islands, ...deadEnds].forEach(n => listed.add(n.id));
    const sec = (title, n, hint, rows, empty) => rows.length || empty ? lensSec(title, rows, { count: n, hint, empty, word: "more" }) : "";
    return sec(VGRules.LINK_WORDS.named, said.length, "Your daily notes mention these by name without a link, so the graph can't see the connection.",
        said.map(([id, k]) => `<div class="vg-sugg">${noteRow(id, VGRules.LINK_WORDS.namedIn(k))}${fixSlot(id, "unlinked-mentions")}</div>`), DATA.engine ? "This needs the analysis, which this vault doesn't have yet." : "") +
      sec(VGRules.LINK_WORDS.unlinked, islands.length, "Notes with no links in or out, longest first. Cleanup suggests a parent for each.",
        islands.slice(0, 100).map(n => `<div class="vg-sugg">${noteRow(n.id, `${n.words} words${n.words < Q.stub_words ? " (short)" : ""} · ${n.age}d since edit`)}${fixSlot(n.id, "orphan")}</div>`)) +
      sec(VGRules.LINK_WORDS.oneWay, deadEnds.length, "Notes that link to others, but no note links to them.",
        deadEnds.slice(0, 100).map(n => `<div class="vg-sugg">${noteRow(n.id, `${n.outlinks} links out · 0 in`)}${fixSlot(n.id, "orphan")}</div>`)) +
      sec("Topics not mentioned lately", quiet.length, `Topics of 5+ notes that no daily note has named in ${DATA.recent_days} days.`,
        quiet.map(x => topicLine(x.c.id, `${x.size} notes · newest edit ${x.age}d ago`)));
  }



  // Code and docs: git history (paths and dates only) against the files and components your notes name. Two lists in two
  // reports: docs behind their code (Out of date) and busy folders with no doc (What's missing).
  const codeAbout = C => `Git history for ${C.repos.map(esc).join(", ")} over the last ${C.days} days (file paths and dates only), matched against file names, paths and component names in your notes. A bare "route.js" only counts when it points at exactly one file.`;
  function codeUndocHtml() {
    const C = DATA.code; if (!C || !(C.repos || []).length) return "";
    // paths shown without the folders every area shares (a lone repo's name, its src/)
    const lead = (() => { const ps = (C.areas || []).map(a => a[0].split("/")); let k = 0;
      while (ps.length > 1 && ps.every(p => p.length > k + 1 && p[k] === ps[0][k])) k++; return k ? ps[0].slice(0, k).join("/") + "/" : ""; })();
    const short = p => (lead && p.startsWith(lead) ? p.slice(lead.length) : p);
    const area = a => `<div class="vg-cd-area"><span class="vg-cd-path" title="${esc(a[0])}">${esc(short(a[0]))}</span><span class="vg-muted">${a[1]} commits · 90d · ${a[2]} · year · ${plural(a[4], "file")} · last ${shortDate(a[3])}</span></div>`;
    const isTest = p => /(^|\/)__tests__(\/|$)|\.test\.|\.spec\./.test(p);   // tests don't need a doc of their own
    const undoc = (C.areas || []).filter(a => !a[5].length && !isTest(a[0]));
    return undoc.length ? lensSec("Changes often, no doc", undoc.slice(0, 40).map(area), { count: undoc.length, word: "folders", hint: "Busy code folders that no note names.", about: codeAbout(C) }) : "";
  }
  function codeBehindHtml() {
    const C = DATA.code; if (!C || !(C.repos || []).length || !(C.behind || []).length) return "";
    const docRow = (rel, sub) => { const n = byId[rel], name = VGShared.nameOf(rel);
      return `<button class="vg-item" ${n ? `data-id="${esc(rel)}"` : opts.openNote ? `data-open="${esc(rel)}"` : ""}><span class="vg-dot" style="background:${n ? dotOf(rel) : "var(--vg-muted)"}"></span><span class="vg-item-main"><span>${esc(name)}</span><span class="vg-item-sub">${sub}</span></span></button>`; };
    return `${lensSec("Docs behind their code", C.behind.slice(0, 40).map(b => `<div class="vg-cd-doc">${docRow(b[0], `last edited ${shortDate(b[1])} · ${plural(b[2], "commit")} since`)}
        <div class="vg-cd-files">${b[3].map(r => `<span title="${esc(r[0])}">${esc(r[0].split("/").slice(-2).join("/"))} <b>+${r[1]}</b></span>`).join("")}</div></div>`), { count: C.behind.length, word: "docs", hint: "Notes whose code has changed since they were last edited.", about: codeAbout(C) + " Commits to the files a note names, made after the note was last edited. Release notes, scopes of work and dated notes are left out: they describe the code as it was. Edit dates come from file timestamps: a bulk edit (a tag migration, say) makes older docs look current." })}`;
  }

  function wireLensExtras(body) {
    body.querySelectorAll("[data-sttasks]").forEach(d => { const box = d.closest(".vg-st-row").querySelector(".vg-st-tasks");
      d.onclick = e => { e.stopPropagation(); toggleTasks(d.dataset.sttasks, box); };
      if (openTasks.has(d.dataset.sttasks)) renderTasks(d.dataset.sttasks, box); });
    body.querySelectorAll("[data-archive]").forEach(d => d.onclick = async e => { e.stopPropagation(); d.disabled = true;
      if (await VGActions.run("archive", byId[d.dataset.archive], actionCtx(), e)) { const row = d.closest(".vg-sugg"); if (row) row.remove(); } else d.disabled = false; });
    const ftMark = (key, how) => { const [d] = key.split("|"); review.ft = { ...(review.ft || {}), [key]: { how, date: today(), t: key.slice(d.length + 1) } };
      actionDone(); persistSoon(); refreshLens(); };
    body.querySelectorAll("[data-ftdone]").forEach(d => d.onclick = e => { e.stopPropagation(); ftMark(d.dataset.ftdone, "done"); });
    body.querySelectorAll("[data-ftdrop]").forEach(d => d.onclick = e => { e.stopPropagation(); ftMark(d.dataset.ftdrop, "dropped"); });
    body.querySelectorAll("[data-ftundo]").forEach(d => d.onclick = e => { e.stopPropagation(); const ft = { ...(review.ft || {}) }; delete ft[d.dataset.ftundo]; review.ft = ft; persistSoon(); refreshLens(); });
    body.querySelectorAll("[data-ftopen]").forEach(d => d.onclick = e => { e.stopPropagation(); opts.openNote(standupPath(d.dataset.ftopen), e.ctrlKey || e.metaKey); });
    body.querySelectorAll("[data-reviewed]").forEach(d => d.onclick = async e => { e.stopPropagation(); d.disabled = true;
      if (!await VGActions.run("current", byId[d.dataset.reviewed], actionCtx(), e)) d.disabled = false; });
    body.querySelectorAll("[data-ghost]").forEach(d => d.onclick = async e => { e.stopPropagation(); d.disabled = true;
      try { await createGhost(byId[d.dataset.ghost]); refreshLens(); } catch (err) { d.disabled = false; toast("Couldn't create the note", "warn"); } });
    body.querySelectorAll("[data-openboth]").forEach(d => d.onclick = e => { e.stopPropagation(); const [a, b] = d.dataset.openboth.split("|"); opts.openNote(a, false); opts.openNote(b, true); });
    body.querySelectorAll("[data-notdup]").forEach(d => d.onclick = async e => { e.stopPropagation(); const [a, b] = d.dataset.notdup.split("|");
      if (!await confirmBox("Not duplicates", `Stop suggesting <b>${esc(byId[a].name)}</b> and <b>${esc(byId[b].name)}</b> as duplicates?`, "Not duplicates")) return;
      await opts.dismissPair(a, b, "similar"); DATA.near_dupes = (DATA.near_dupes || []).filter(([x, y]) => !((x === a && y === b) || (x === b && y === a))); refreshLens(); });
    body.querySelectorAll("[data-addmap]").forEach(d => d.onclick = async e => { e.stopPropagation(); const [mid, id] = d.dataset.addmap.split("|");
      if (await addToMap(mid, [id], d)) refreshLens(); });
    body.querySelectorAll("[data-addall]").forEach(d => d.onclick = async e => { e.stopPropagation(); const m = mocs.find(x => x.id === d.dataset.addall); if (!m) return;
      const ids = m.clusters.flatMap(c => (m.missing[c] || []).filter(id => byId[id]));
      if (!await confirmBox("Add to map", `Add <b>${plural(ids.length, "note")}</b> to <b>${esc(m.title)}</b> under "Also in this topic"?`, "Add")) return;
      if (await addToMap(m.id, ids, d)) refreshLens(); });
    body.querySelectorAll("[data-draftmap]").forEach(d => d.onclick = e => { e.stopPropagation(); const c = +d.dataset.draftmap;
      writeMap(topicNotes(c).sort(byInfluence).map(n => n.id), clusterName(c)); });
  }

  // ---------------------------------------------------------------- food web: dependents and keystones
  // What depends on a note: everything above it in the web that links to it, and what links to those, and so on.
  // A keystone is a stale note many others depend on: the notes most worth keeping current.
  let depMemo = null;
  function dependents(id, F = mapCache.foodweb) {
    if (!F) return new Set();
    if (depMemo && depMemo.F === F && depMemo.links === links.length && depMemo.m.has(id)) return depMemo.m.get(id);
    if (!depMemo || depMemo.F !== F || depMemo.links !== links.length) depMemo = { F, links: links.length, m: new Map() };
    const y = i => (F.pos.get(i) || [0, -1e9])[1], seen = new Set([id]), q = [id], sg = directedNotes() ? spreadGraph() : null;
    const users = x => { if (!sg) return nb[x] || []; const at = sg.at.get(x); return at == null ? [] : sg.adj[at].map(i => sg.ids[i]); };   // who links to x, written links only
    while (q.length) { const x = q.shift(); for (const m of users(x)) if (!seen.has(m) && byId[m] && !special(byId[m]) && !byId[m].isolated && y(m) < y(x) - 60) { seen.add(m); q.push(m); } }
    seen.delete(id); depMemo.m.set(id, seen); return seen;
  }
  const keystones = (F = mapCache.foodweb) => !F ? [] : nodes.filter(n => !special(n) && !n.ghost && !n.isolated && staleFor(n, Q.stale_days))
    .map(n => ({ n, deps: dependents(n.id, F).size })).filter(x => x.deps >= 3).sort((a, b) => b.deps - a.deps || b.n.age - a.n.age);

  // ---------------------------------------------------------------- triage: the oldest waiting tasks, one note at a time
  let triage = null;
  function startTriage() {
    const q = nodes.filter(n => !special(n) && !n.ghost && n.tasks > 0).sort((a, b) => (b.taskAge ?? b.age ?? 0) - (a.taskAge ?? a.age ?? 0)).map(n => n.id);
    if (!q.length) { toast("No open tasks", "ok"); return; }
    if (st.view !== "clock") setView("clock");
    triage = { q, i: 0 }; showTriage();
  }
  function showTriage() {
    const bar = $(".vg-triage"); root.classList.toggle("is-triaging", !!triage); if (!triage) { bar.hidden = true; return; }
    const id = triage.q[triage.i], n = byId[id]; bar.hidden = false;
    $(".vg-triage-text").textContent = `Triage ${triage.i + 1} / ${triage.q.length} · ${n.name} · oldest task ${n.taskAge ?? n.age} days`;
    select(id); centreOn(id, 1.6);
  }
  function stopTriage() { triage = null; showTriage(); }
  $(".vg-triage-next").onclick = () => { if (!triage) return; triage.i = (triage.i + 1) % triage.q.length; showTriage(); };
  $(".vg-triage-prev").onclick = () => { if (!triage) return; triage.i = (triage.i - 1 + triage.q.length) % triage.q.length; showTriage(); };
  $(".vg-triage-stop").onclick = () => { stopTriage(); select(null); };

