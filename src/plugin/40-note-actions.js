  // "Named in daily notes but never linked": turn the first plain mention of the note in each daily note that names
  // it into a link. dryRun lists those daily notes without writing. Frontmatter, code, existing links and URLs are left alone.
  // Only the dailies the analysis counted (said_unlinked's third field): the day a mention is new, not every later
  // standup whose task table carries the same row, nor the rollups that copy it.
  async linkMentions(notePath, dryRun) {
    const f = this.fileAt(notePath); if (!(f instanceof TFile)) throw new Error("missing note");
    // every way the analysis counts a mention (title, "<Topic> - Context" topic, aliases): shared rule
    const names = VGRules.mentionNames(f.basename, (this.fmOf(f) || {}).aliases);
    if (!names.length) return [];   // a generic title with no aliases: prose never names it
    const pat = names.map(VGShared.escapeRegex).join("|"), re = new RegExp(`(^|[^\\w\\[|/#])(${pat})(?![\\w\\]])`, "i");
    const resolved = this.app.metadataCache.resolvedLinks || {}, out = [];
    const counted = (((this.base || {}).said_unlinked || []).find(([id]) => id === f.path) || [])[2];
    const asked = Array.isArray(counted) ? new Set(counted) : null;
    const plainAt = line => { const m = re.exec(line); if (!m) return null; const at = m.index + m[1].length, before = line.slice(0, at);
      if ((before.match(/\[\[/g) || []).length > (before.match(/\]\]/g) || []).length || (before.match(/`/g) || []).length % 2 || /https?:\/\/\S*$/.test(before)) return null;
      return { at, text: m[2] }; };
    const linkFirst = (text, from) => { const lt = this.app.metadataCache.fileToLinktext(f, from || "", true), nl = text.includes("\r\n") ? "\r\n" : "\n", lines = text.split(/\r?\n/); let fm = lines[0] === "---", code = false;
      for (let i = 0; i < lines.length; i++) { const l = lines[i];
        if (fm) { if (i > 0 && l === "---") fm = false; continue; }
        if (/^\s*```/.test(l)) { code = !code; continue; } if (code) continue;
        const hit = plainAt(l); if (!hit) continue;
        lines[i] = l.slice(0, hit.at) + (hit.text === lt ? `[[${lt}]]` : `[[${lt}|${hit.text}]]`) + l.slice(hit.at + hit.text.length);
        return lines.join(nl); }
      return null; };
    for (const d of this.app.vault.getMarkdownFiles()) {
      if (!VGRules.inDaily(d.path) || (resolved[d.path] || {})[f.path]) continue;   // already links it
      if (asked && !asked.has(d.path)) continue;
      const text = await this.app.vault.cachedRead(d); if (!re.test(text) || linkFirst(text, d.path) == null) continue;
      if (!dryRun) await this.ioProcess(d, t => linkFirst(t, d.path) ?? t);
      out.push(d.path);
    }
    return out;
  }
  // Links to a name that has no note are pointed at the note it means. With one note it could mean, the name is also
  // added as that note's alias, so Obsidian offers it the next time the name is typed.
  async pointLinks(name, toPath, alias) {
    const to = this.fileAt(toPath); if (!(to instanceof TFile)) throw new Error("missing note");
    const low = String(name).toLowerCase(), unresolved = this.app.metadataCache.unresolvedLinks || {};
    let changed = 0;
    for (const d of this.app.vault.getMarkdownFiles()) {
      if (!Object.keys(unresolved[d.path] || {}).some(k => k.replace(/\\$/, "").toLowerCase() === low)) continue;
      const target = this.app.metadataCache.fileToLinktext(to, d.path, true), text = await this.app.vault.cachedRead(d);
      if (VGRules.repointLinks(text, name, target) === text) continue;
      await this.ioProcess(d, t => VGRules.repointLinks(t, name, target));
      changed++;
    }
    if (alias) await this.ioFrontMatter(to, fm => { const a = [].concat(fm.aliases || []); if (!a.some(x => String(x).toLowerCase() === low)) fm.aliases = [...a, name]; });
    return changed;
  }
  async linkNotes(fromPath, toPath, why) {
    const from = this.fileAt(fromPath), to = this.fileAt(toPath);
    if (!(from instanceof TFile) || !(to instanceof TFile)) { new Notice("Note not found (renamed since the last refresh?)"); throw new Error("missing note"); }
    const resolved = this.app.metadataCache.resolvedLinks;
    if ((resolved[from.path] || {})[to.path] || (resolved[to.path] || {})[from.path]) {
      new Notice(`${from.basename} and ${to.basename} are already linked`);
      return;
    }
    const line = `- ${this.linkText(to.path, from.path)} — ${why}`;
    const indexed = this.waitIndexed(from);
    let wrote = false;
    await this.ioProcess(from, text => { const out = addRelatedLine(text, line); wrote = out !== text; return out; });
    if (!wrote) {   // the line is already there but its link points somewhere else (often a same-name copy): say so
      new Notice(`${from.basename} already has that line, but its link resolves to a different note. Check for a duplicate named "${to.basename}".`, 8000);
      return;
    }
    await indexed;
    new Notice(`Linked ${from.basename} → ${to.basename}`);
  }

  // Once per device, the panel is put in the side drawer. The record is this device's own: a setting would sync, and one
  // device would answer for all. A phone gets the tab without the drawer sliding over the note.
  async firstShowSuggestions() {
    const key = "vg-suggest-shown", phone = Platform.isMobile;
    if (this.app.loadLocalStorage(key) || (!phone && this.settings.suggestShown)) return;
    this.app.saveLocalStorage(key, "1");
    if (!phone) return this.openSuggestions();
    if (!this.app.workspace.getLeavesOfType(SUGGEST_TYPE).length) await this.app.workspace.getRightLeaf(false).setViewState({ type: SUGGEST_TYPE, active: false });
  }

  async openSuggestions() {
    let leaf = this.app.workspace.getLeavesOfType(SUGGEST_TYPE)[0];
    if (!leaf) { leaf = this.app.workspace.getRightLeaf(false); await leaf.setViewState({ type: SUGGEST_TYPE, active: true }); }
    this.app.workspace.revealLeaf(leaf);
  }

  // An action taken outside the graph (sidebar): an open graph view ticks Today's three; the sidebar redraws.
  async recordAction() {
    const view = this.app.workspace.getLeavesOfType(VIEW_TYPE).map(l => l.view).find(v => v && v.handle);
    if (view) view.handle.record();
    else this.app.workspace.getLeavesOfType(SUGGEST_TYPE).forEach(l => l.view.renderSoon && l.view.renderSoon());
  }

  async openLocal() {
    let leaf = this.app.workspace.getLeavesOfType(LOCAL_TYPE)[0];
    if (!leaf) { leaf = this.app.workspace.getRightLeaf(false); await leaf.setViewState({ type: LOCAL_TYPE, active: true }); }
    this.app.workspace.revealLeaf(leaf);
  }

  // Sync shares this file between devices. A save reads it first and writes only what this device changed, so a phone
  // saving its analysis doesn't put back an old theme chosen elsewhere; a newer file from Sync is read when it arrives.
  async saveSettings() { const disk = (await this.loadData()) || {}; this.takeSettings(VGShared.mergeSettings(this.settings, this.savedSettings || {}, disk)); await this.saveData(this.settings); this.savedSettings = JSON.parse(JSON.stringify(this.settings)); }
  async onExternalSettingsChange() { const disk = (await this.loadData()) || {}; this.takeSettings(Object.assign({}, DEFAULTS, VGShared.mergeSettings(this.settings, this.savedSettings || {}, disk))); this.savedSettings = JSON.parse(JSON.stringify(disk)); }
  // the merged settings go into the same object every view holds; a changed look (theme, colours, layout) is applied at once
  takeSettings(next) { const look = s => JSON.stringify([s.hqPaper, s.hqPalette, s.hqLayout]), was = look(this.settings);
    for (const k of Object.keys(this.settings)) if (!(k in next)) delete this.settings[k];
    Object.assign(this.settings, next);
    if (look(this.settings) === was || this.turnedOff) return;
    this.syncAppTheme();
    for (const leaf of this.app.workspace.getLeavesOfType ? this.app.workspace.getLeavesOfType(HQ_TYPE) : []) { const v = leaf.view; if (v && v.handle) { v.handle.destroy(); v.handle = null; } if (v && v.render) v.render(); } }
  setPalette(p) { if (this.settings.hqPalette === p) return; this.settings.hqPalette = p; this.syncAppTheme(); return this.saveSettings(); }   // the one colour theme, for HQ and the graph
  // HQ's look is the app's look (one Colour menu): an HQ paper (Night, Glass ...) with Obsidian's light or dark mode to match, the colour
  // theme when the paper is "My colour theme", or Obsidian's own theme when that colour theme is "obsidian".
  syncAppTheme() { if (this.servesHQ === false) return; const s = this.settings, paper = s.hqPaper || s.hqPalette ? VGShared.paperOf(s.hqPaper, s.hqPalette) : null;   // nothing chosen yet: Obsidian's own
    VGShared.applyPaper(document.body, paper); VGShared.applyPalette(document.body, paper === "theme" ? s.hqPalette : "obsidian", paper ? VGShared.editsOf(s.hqThemeEdits, VGShared.themeOf(paper, s.hqPalette)) : null); }
  setPaper(p) { this.settings.hqPaper = p; this.syncAppTheme(); return this.saveSettings(); }   // the same look on all of Obsidian
  // the person's colour edits, one map for every theme ({ glass: { accent: "#..." } }, VGShared.saveEdits); they go on with the theme above
  setThemeEdits(map) { this.settings.hqThemeEdits = map || {}; this.syncAppTheme(); return this.saveSettings(); }
  // Vault Modern (VG_THEME, built from the design tokens) is kept in the vault's themes folder, so it is in Obsidian's own
  // Appearance list for anyone who wants the look without the plugin. Obsidian's theme changes only when the person picks it there.
  appThemeDir() { return `${this.app.vault.configDir}/themes/${VG_THEME.name}`; }
  async writeAppTheme() { const a = this.app.vault.adapter, dir = this.appThemeDir();
    if (!(await a.exists(dir))) await a.mkdir(dir);
    for (const [f, text] of [["theme.css", VG_THEME.css], ["manifest.json", VG_THEME.manifest]]) {
      const file = `${dir}/${f}`; let was = null; try { was = await a.read(file); } catch (e) { /* new file */ }
      if (was !== text) await a.write(file, text);   // an unchanged file isn't written, so Sync has nothing to upload
    } }
  // on start: Vault Modern is written or brought up to this version's (an unchanged file is not rewritten)
  async refreshAppTheme() { try { await this.writeAppTheme(); }
    catch (e) { console.warn("Vault Graph: couldn't update the Vault Modern theme", e); } }

  // Notes written from the graph (hub, bridge, map, wanted). mode "create": never overwrite -- pick a
  // free name instead. mode "regen": keep the note's text above the generated marker, replace below it.
  async writeNote(notePath, md, o) {
    o = o || {};
    let path = normalizePath(notePath);
    const folder = path.split("/").slice(0, -1).join("/");
    if (folder && !this.pathTaken(folder)) await this.ioFolder(folder);
    let file = this.fileAt(path);
    if (file instanceof TFile && o.mode === "regen") {
      const cut = md.indexOf(MARKER);
      await this.ioProcess(file, text => {
        const at = text.indexOf(MARKER);
        if (at < 0 || cut < 0) return text.replace(/\s*$/, "") + "\n\n" + (cut < 0 ? md : md.slice(cut));
        return text.slice(0, at) + md.slice(cut);
      });
    } else {
      // create: wikilinks resolve by name, so a second "Name 2" note would split links. If a note with this
      // name exists anywhere, regenerate it when Vault Graph wrote it (marker), otherwise just open it.
      const name = VGShared.nameOf(path);
      const existing = file instanceof TFile ? file : this.app.metadataCache.getFirstLinkpathDest(name, "");
      if (existing instanceof TFile) {
        // the part from the marker down is regenerated inside one read-and-write (vault.process), so text typed into
        // the note meanwhile isn't lost; a note without the marker isn't Vault Graph's and is left alone
        const cut = md.indexOf(MARKER), ours = cut >= 0 && (await this.app.vault.cachedRead(existing)).includes(MARKER);
        if (ours) await this.ioProcess(existing, text => { const at = text.indexOf(MARKER); return at >= 0 ? text.slice(0, at) + md.slice(cut) : text; });
        else new Notice(`${existing.basename} already exists — opened it instead of making a copy`);
        if (o.open) await this.app.workspace.getLeaf("tab").openFile(existing);
        return existing.path;
      }
      file = await this.ioCreate(path, md);
    }
    if (o.open) await this.app.workspace.getLeaf("tab").openFile(file);
    return path;
  }

  // Append lines under a heading (adds to it if it's already there, e.g. a second add the same day). Line endings kept.
  async appendSection(notePath, heading, lines) {
    const file = this.fileAt(notePath);
    if (!(file instanceof TFile)) { new Notice(`Not found: ${notePath}`); throw new Error("missing note"); }
    // Never add a link the note already has: by resolved path, or by a same-name copy (wikilinks resolve by name)
    const cache = this.app.metadataCache, have = cache.resolvedLinks[file.path] || {};
    const stem = VGRules.stem;
    const haveNames = new Set(Object.keys(have).map(stem));
    const linked = line => {
      const m = line.match(/\[\[([^\]|#]+)/);
      if (!m) return false;
      const target = m[1].replace(/\\$/, "").trim(), dest = cache.getFirstLinkpathDest(target, file.path);
      return Boolean(dest && have[dest.path]) || haveNames.has(stem(dest ? dest.path : target));
    };
    lines = lines.filter(line => !linked(line));
    if (!lines.length) { new Notice(`Already in ${file.basename}`); return false; }
    let wrote = false;
    await this.ioProcess(file, text => {
      const nl = text.includes("\r\n") ? "\r\n" : "\n";
      const present = new Set(text.split(/\r?\n/).map(l => l.trim()));
      lines = lines.filter(l => !present.has(l.trim()));   // the link cache can lag a quick second click
      if (!lines.length) return text;
      wrote = true;
      const at = text.indexOf(heading);
      if (at >= 0) {
        let end = text.indexOf(nl + "#", at + heading.length);
        if (end < 0) end = text.length;
        return text.slice(0, end).replace(/\s*$/, "") + nl + lines.join(nl) + nl + text.slice(end);
      }
      return text.replace(/\s*$/, "") + nl + nl + heading + nl + nl + lines.join(nl) + nl;
    });
    if (!wrote) new Notice(`Already in ${file.basename}`);
    else await this.waitIndexed(file, 1500);
    return wrote;
  }

  // Move a note into a folder. Obsidian's renameFile rewrites links to it, so nothing breaks; nothing is deleted.
  async moveNote(notePath, folder) {
    const file = this.fileAt(notePath);
    if (!(file instanceof TFile)) { new Notice(`Not found: ${notePath}`); throw new Error("missing note"); }
    const dir = normalizePath(folder);
    if (!this.pathTaken(dir)) await this.ioFolder(dir);
    const dest = normalizePath(`${dir}/${file.name}`);
    if (this.pathTaken(dest)) { new Notice(`${dest} already exists — not moved`); throw new Error("exists"); }
    await this.ioRename(file, dest);
    new Notice(`Moved to ${dir}/`);
    return dest;
  }

  // Unchecked tasks in a note: [{line, text}]
  async readTasks(notePath) {
    const file = this.fileAt(notePath);
    if (!(file instanceof TFile)) return [];
    const lines = (await this.app.vault.cachedRead(file)).split(/\r?\n/);
    return lines.map((l, i) => { const m = l.match(/^\s*[-*+] \[ \] (.+)$/); return m ? { line: i, text: m[1] } : null; }).filter(Boolean);
  }

  // Serialize template rendering as well as creation: Templater keeps a current-functions object, and rapid
  // clicks (or two HQ panes) must reuse the same exact path, never writeNote's free-name/overwrite modes.
  async openDaily(date = today(), kind = "journal") {
    const path = normalizePath(VGRules.dailyNotePath(date, kind));
    const run = async () => {
      const existing = () => this.fileAt(path) || this.fileAt(VGRules.canonicalDailyPath(this.app.vault.getMarkdownFiles(), date, kind) || "");
      let file = existing();
      if (!file) {
        const prepared = await this.dailyTemplate(date, kind), engine = prepared.engine;
        const folder = path.slice(0, path.lastIndexOf("/"));
        if (!this.pathTaken(folder)) {
          try { await this.ioFolder(folder); }
          catch (error) { if (!this.pathTaken(folder)) throw error; }
        }
        file = existing();
        if (!file) {
          if (engine) engine.start_templater_task(path);
          try {
            let created = false;
            try { file = await this.ioCreate(path, engine ? "" : this.dailyPlaceholders(prepared.text, date)); created = true; }
            catch (error) { file = existing(); if (!file) throw error; }
            if (created && engine) {
              try {
                // Templater reads target_file while generating tp.file.content, so it needs a real file.
                const text = await this.renderDailyTemplate(prepared, file, date);
                if (await this.app.vault.read(file) !== "") throw new Error("Daily note changed during template rendering; its content was kept.");
                await this.ioModify(file, text);
              } catch (error) {
                // Only discard our untouched placeholder, never a competing writer's content.
                if (this.fileAt(path) === file && await this.app.vault.read(file) === "") await this.ioTrash(file);
                throw error;
              }
            }
          } finally { if (engine) await engine.end_templater_task(path); }
        }
      }
      // already open in a tab: go to it rather than stacking another
      const tabs = this.app.workspace.getLeavesOfType ? this.app.workspace.getLeavesOfType("markdown") : [];
      const open = tabs.find(l => ((l.getViewState && l.getViewState().state) || {}).file === file.path);
      if (open) await this.app.workspace.revealLeaf(open);
      else await this.app.workspace.getLeaf("tab").openFile(file);
      return file.path;
    };
    const pending = (this.dailyQueue || Promise.resolve()).catch(() => {}).then(run);
    this.dailyQueue = pending;
    return pending;
  }

  async dailyTemplate(date, kind) {
    const pn = this.app.plugins && this.app.plugins.plugins && this.app.plugins.plugins["periodic-notes"];
    const dn = this.app.internalPlugins && this.app.internalPlugins.plugins && this.app.internalPlugins.plugins["daily-notes"];
    const daily = pn && pn.settings && pn.settings.daily;
    const configured = kind === "journal" && ((daily && daily.enabled && daily.template) ||
      (dn && dn.enabled && dn.instance && dn.instance.options && dn.instance.options.template));
    const templatePath = configured || `${VGRules.folders.templates}/${kind === "standup" ? "Daily Standup Template" : "Daily Notes Template"}`;
    const template = this.fileAt(templatePath.replace(/\.md$/i, "") + ".md");
    if (!template) {
      if (configured) throw new Error(`Template not found: ${templatePath}`);
      const text = kind === "standup"
        ? `---\ntype: standup\ndate: ${date}\ntags:\n  - daily/standup\n---\n\n## Daily Work Summary\n\n**Date:** ${date}\n\n## 1. Work Completed Today\n\n1. \n\n## 2. Blocks\n\n1. \n\n## 3. Work Expected To Be Done Tomorrow\n\n1. \n`
        : VGRules.HQ.plain_journal ? `# ${date}\n\n## Today's Tasks\n\n- [ ] \n` : `---\nDate: ${date}\ntags:\n  - daily/journal\n---\n\n# ${date}\n\n**Standup:** [[Daily Standup ${date}]]\n\n## Today's Tasks\n\n- [ ] \n`;
      return { text };
    }
    const text = await this.app.vault.read(template);
    let engine = null;
    if (text.includes("<%")) {
      engine = this.app.plugins && this.app.plugins.plugins && this.app.plugins.plugins["templater-obsidian"] &&
        this.app.plugins.plugins["templater-obsidian"].templater;
      if (!engine || !["parse_template", "start_templater_task", "end_templater_task"].every(k => typeof engine[k] === "function"))
        throw new Error("Enable a compatible Templater to create this daily note from its template.");
    }
    return { text, template, engine };
  }

  async renderDailyTemplate(prepared, file, date) {
    // The date override belongs to this render's tp object, not Templater's global clock or settings.
    const prefix = `<%* { const hqNow = tp.date.now; tp.date.now = (format, offset, reference, referenceFormat) => hqNow(format, offset, reference === undefined ? "${date}" : reference, reference === undefined ? "YYYY-MM-DD" : referenceFormat); tp.file.cursor = () => ""; } -%>\n`;
    const text = await prepared.engine.parse_template({ template_file: prepared.template, target_file: file, active_file: file, run_mode: 0 }, prefix + prepared.text);
    if (typeof text !== "string" || text.includes("<%")) throw new Error(`Template did not finish: ${prepared.template.path}`);
    return this.dailyPlaceholders(text, date);
  }

  dailyPlaceholders(text, date) {
    return text.replace(/\{\{(date|time)(?::([^}]+))?\}\}/gi, (_, type, format) =>
      moment(`${date}T${moment().format("HH:mm:ss")}`).format(format || (type.toLowerCase() === "date" ? "YYYY-MM-DD" : "HH:mm")));
  }

  // The one set of actions every graph surface gets (main view, local pane, embeds). Each goes through a
  // plugin method in WRITE_ACTIONS, which writes and then announces the change, so every open surface redraws.
  // Each write publishes the new state to every surface, the one that made it included.
  viewActions(owner) {
    return {
      openNote: (notePath, newPane) => this.openNote(notePath, newPane),
      openDaily: date => this.openDaily(date),
      openStandup: date => this.openDaily(date, "standup"),
      linkNotes: (fromPath, toPath, why) => this.linkNotes(fromPath, toPath, why),
      linkMentions: (notePath, dryRun) => this.linkMentions(notePath, dryRun),
      writeNote: (notePath, md, o) => this.writeNote(notePath, md, o),
      pointLinks: (name, toPath, alias) => this.pointLinks(name, toPath, alias),
      appendSection: (notePath, heading, lines) => this.appendSection(notePath, heading, lines),
      moveNote: (notePath, folder) => this.moveNote(notePath, folder),
      readTasks: notePath => this.readTasks(notePath),
      toggleTask: (notePath, line, text) => this.setTaskStatus(notePath, line, text, "x"),
      setTaskStatus: (notePath, line, text, status) => this.setTaskStatus(notePath, line, text, status),
      setNoteTasks: (notePath, status) => this.setNoteTasks(notePath, status),
      setTaskField: (notePath, line, text, key, value) => this.setTaskField(notePath, line, text, key, value),
      completeTask: (notePath, line, text) => this.completeTask(notePath, line, text),
      logWork: text => this.logWork(text),
      setTasksStatus: (rows, status, day) => this.setTasksStatus(rows, status, day),
      version: () => this.manifest.version,
      labelUndo: (id, label) => this.labelUndo(id, label),
      setParents: rows => this.setParents(rows),
      setNoteStatus: (notePath, status, reason) => this.setNoteStatus(notePath, status, reason),
      setProjectStatus: (notePath, status, closeTasks) => this.setProjectStatus(notePath, status, closeTasks),
      hqMark: (key, mark) => this.hqMark(key, mark),
      capture: (text, kind, to) => this.capture(text, kind, to),
      goNextStep: () => this.goNextStep(),
      hqFocus: keys => this.hqFocus(keys),
      setProjectNext: (notePath, text) => this.setProjectNext(notePath, text),
      planLine: text => this.planLine(text),
      stampReviewed: notePath => this.stampReviewed(notePath),
      dismissedPairs: () => this.dismissedPairs || [],
      dismissPair: async (a, b, kind) => { await this.dismiss(a, b, kind); new Notice("Won't suggest that pair again"); },
      linkText: (id, fromPath) => this.linkText(id, fromPath),
      addToMap: (mocId, ids) => this.addToMap(mocId, ids),
      createMap: clusterId => this.createMap(clusterId),
      renameMap: (mapPath, clusterId) => this.renameMap(mapPath, clusterId),
      addReference: (notePath, holderPath) => this.addReference(notePath, holderPath),
      lastUndo: () => this.lastUndo(), undo: id => this.undo(id),   // VGActions offers Undo on the message an action shows
      outlinksOf: notePath => Object.keys((this.app.metadataCache.resolvedLinks || {})[notePath] || {}),   // stars on hubs the graph leaves out
      recall: query => this.recall(query),   // search inside notes (the palette's "In your notes")
    };
  }

