  // ---------------------------------------------------------------- 3D: the WebGL layer
  // A canvas under the 2D one, with a real depth buffer: what's nearer hides what's behind it, spheres are lit pixel by pixel and
  // know their own depth, and distance fades into fog. Plain WebGL2 and no library, which would add its weight to every release
  // in Sync's history. The 2D canvas stays on top for labels and rings; everything still goes through proj(), so what you click
  // is what you see. No WebGL (or a lost context): the views draw on the 2D canvas as before. A small pane or a card doesn't use it.
  let glHome = 0;   // where fit() stood the camera: fog and depth are measured from there, so standing back doesn't fog everything
  const glColor = (() => { const cache = new Map(); let g = null; return col => { let c = cache.get(col); if (c) return c; if (!g) { const e = document.createElement("canvas"); e.width = e.height = 1; g = e.getContext("2d", { willReadFrequently: true }); } g.clearRect(0, 0, 1, 1); g.fillStyle = "#000"; g.fillStyle = col; g.fillRect(0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; c = [d[0] / 255, d[1] / 255, d[2] / 255]; cache.set(col, c); return c; }; })();
  const GL = (() => {
    const RETRY = 2000;   // ms to wait for a lost context to be given back
    let gl = null, el = null, dead = false, lostAt = 0, tried = false, P = {}, quad = null, inst = null, drew = { sprites: 0 }, bg = [0, 0, 0];
    const QUAD_VS = `#version 300 es
in vec2 c; in vec3 p; in float r; in vec4 col; in float kind; in float dr; uniform vec2 u_size; out vec2 uv; out vec4 v_col; flat out float v_kind; out float v_d; flat out float v_dr; uniform float u_pad; uniform float u_flat;
void main() { uv = c * u_pad; v_col = col; v_kind = kind; v_d = p.z; v_dr = dr; vec2 px = p.xy + vec2(uv.x, uv.y * (u_flat > 0.0 ? u_flat : 1.0)) * r; gl_Position = vec4(px.x / u_size.x * 2.0 - 1.0, 1.0 - px.y / u_size.y * 2.0, p.z * 2.0 - 1.0, 1.0); }`;
    const LIT_FS = `#version 300 es
precision highp float; in vec2 uv; in vec4 v_col; flat in float v_kind; in float v_d; flat in float v_dr; uniform vec3 u_light; uniform vec3 u_bg; uniform float u_dark; out vec4 o;
float fog(float d) { return smoothstep(0.42, 0.72, d) * 0.72; }
void main() {
  float d2 = dot(uv, uv), a = v_col.a; vec3 col = v_col.rgb, N;
  if (v_kind < 0.5) { if (d2 > 1.0) discard; N = vec3(uv, -sqrt(1.0 - d2)); }                   // a note: a sphere
  else if (v_kind < 1.5) { float q = sqrt(d2); if (q > 1.0 || q < 0.72) discard; if (fract(atan(uv.y, uv.x) * 2.546) < 0.42) discard; N = vec3(uv, -0.5); a *= 0.8; }   // not written yet: a dashed, empty ring
  else if (v_kind < 2.5) { float q = abs(uv.x) + abs(uv.y) * 0.84; if (q > 1.0) discard; N = normalize(vec3(sign(uv.x) * 0.6, sign(uv.y) * 0.6, -0.8)); }            // a person: a cut stone
  else { float h = max(abs(uv.x) * 0.866 + abs(uv.y) * 0.5, abs(uv.y)); if (h > 0.96) discard; float rim = smoothstep(0.74, 0.8, h); N = normalize(vec3(uv * 0.5, -1.0)); a *= mix(0.42, 1.0, rim); col = mix(col * 0.75, col, rim); }   // a map: a hexagonal plate
  vec3 L = normalize(u_light), R = reflect(L, N); float diff = max(dot(N, L), 0.0), hemi = 0.5 - 0.5 * N.y, spec = pow(max(R.z, 0.0), 28.0), rimL = pow(1.0 - abs(N.z), 3.0);
  vec3 lit = col * (0.34 + 0.2 * hemi + 0.62 * diff) + vec3(1.0) * spec * 0.42 + col * rimL * (u_dark > 0.5 ? 0.55 : 0.12);
  lit = mix(lit, u_bg, fog(v_d)); o = vec4(lit * a, a); gl_FragDepth = clamp(v_d + N.z * v_dr, 0.0, 1.0);
}`;
    const compile = (vs, fs, names, bound) => {
      const mk = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
      const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {}; names.forEach(n => { u[n] = gl.getUniformLocation(p, n); }); const a = {}; bound.forEach(n => { a[n] = gl.getAttribLocation(p, n); }); return { p, u, a };
    };
    function init() {
      tried = true;
      try {
        if (typeof WebGL2RenderingContext === "undefined") return false;
        el = document.createElement("canvas"); el.className = "vg-gl"; el.setAttribute("aria-hidden", "true"); el.hidden = true; wrap.insertBefore(el, cv);
        gl = el.getContext("webgl2", { alpha: false, antialias: true, depth: true, powerPreference: "low-power" }); if (!gl) { el.remove(); el = null; return false; }
        const mine = el, redraw = () => { if (mine === el) { dirty = true; kick(); } };
        el.addEventListener("webglcontextlost", e => { if (mine !== el) return; e.preventDefault(); dead = true; lostAt = performance.now(); redraw(); setTimeout(redraw, RETRY + 100); });
        el.addEventListener("webglcontextrestored", () => { if (!gl || mine !== el) return; dead = false; build(); dirty = true; kick(); });
        build(); return true;
      } catch (e) { console.warn("Vault Graph: no WebGL, drawing on the 2D canvas", e); if (el) el.remove(); el = null; gl = null; return false; }
    }
    function build() {
      const sprite = ["c", "p", "r", "col", "kind", "dr"], base = ["u_size", "u_pad", "u_flat"];
      P.lit = compile(QUAD_VS, LIT_FS, [...base, "u_light", "u_bg", "u_dark"], sprite);
      quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      inst = gl.createBuffer();
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND);
    }
    // A lost context usually comes back by itself. When it doesn't (the browser dropped it to make room), start a new one.
    function again() { lostAt = performance.now(); if (el) el.remove(); el = gl = null; dead = !init(); }
    const ok = () => { if (dead && performance.now() - lostAt > RETRY) again(); return !dead && (tried ? !!gl : init()); };
    const bindInst = (a, sizes, stride, offset = 0) => { let at = offset; for (const [name, n] of sizes) { const l = a[name]; if (l >= 0) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, stride, at); gl.vertexAttribDivisor(l, 1); } at += n * 4; } };
    const SPRITE = [["p", 3], ["r", 1], ["col", 4], ["kind", 1], ["dr", 1]], STRIDE = 40;
    function sprites(data, n, o = {}) {
      if (!n) return; const pr = P.lit; gl.useProgram(pr.p); gl.uniform2f(pr.u.u_size, el.width / sizeScale, el.height / sizeScale); gl.uniform1f(pr.u.u_pad, 1); gl.uniform1f(pr.u.u_flat, o.flat || 0);
      gl.uniform3fv(pr.u.u_light, o.light); gl.uniform3fv(pr.u.u_bg, bg); gl.uniform1f(pr.u.u_dark, o.dark ? 1 : 0); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(true);
      gl.bindBuffer(gl.ARRAY_BUFFER, quad); const c = pr.a.c; gl.enableVertexAttribArray(c); gl.vertexAttribPointer(c, 2, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(c, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, inst); gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n * 10), gl.DYNAMIC_DRAW); bindInst(pr.a, SPRITE, STRIDE);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); drew.sprites += n;
    }
    let sizeScale = 1;
    function begin(rgb, scale) {
      const w = Math.max(1, Math.round(W * scale)), h = Math.max(1, Math.round(H * scale)); sizeScale = scale; if (el.width !== w || el.height !== h) { el.width = w; el.height = h; el.style.width = W + "px"; el.style.height = H + "px"; }
      bg = rgb; gl.viewport(0, 0, w, h); gl.depthMask(true); gl.clearColor(rgb[0], rgb[1], rgb[2], 1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); drew = { sprites: 0 };
    }
    return { ok, begin, sprites, show(on) { if (el) el.hidden = !on; }, info: () => ({ ok: !!gl && !dead, ...drew, renderer: gl ? gl.getParameter(gl.VERSION) : null }), pixel(x, y) { const d = new Uint8Array(4); gl.readPixels(Math.round(x * sizeScale), el.height - 1 - Math.round(y * sizeScale), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); return [...d]; }, flushRead() { gl.finish(); }, RETRY, destroy() { if (gl) { const x = gl.getExtension("WEBGL_lose_context"); if (x) x.loseContext(); } if (el) el.remove(); el = null; gl = null; } };
  })();
  // used where it pays: the 3D graph, in a pane big enough to look at
  const glWanted = () => !opts.compact && !opts.embed && st.three && st.view === "3d";
  const glOn = () => glWanted() && GL.ok();

  // what the frame sends: grown as needed, and reused so a frame makes no garbage
  let glS = new Float32Array(10 * 2000), glSn = 0;
  const growS = () => { if ((glSn + 1) * 10 > glS.length) { const b = new Float32Array(glS.length * 2); b.set(glS); glS = b; } };
  function putSprite(x, y, d, r, c, a, kind, dr) { growS(); const o = glSn++ * 10; glS[o] = x; glS[o + 1] = y; glS[o + 2] = d; glS[o + 3] = r; glS[o + 4] = c[0]; glS[o + 5] = c[1]; glS[o + 6] = c[2]; glS[o + 7] = a; glS[o + 8] = kind; glS[o + 9] = dr; }
  const glScale = () => Math.min(MOBILE ? 1.5 : 2, screenDpr());
  // a note's look at this distance, shared with hit-testing: the size on screen and how much it shows
  function glLook(n, p, litSet, fd, shrink = 1) {
    const rel = Math.min(5, Math.pow(p.s / cam.k, 1.3) * 1.2), r = Math.min(MOBILE ? 46 : 70, Math.max(1.6, worldRadius(n) * shrink * Math.pow(cam.k, 0.8) * rel));
    let a = litSet && !litSet.has(n.id) ? 0.1 : 1; if (fd) a *= UI.focusAlpha[Math.min(fd.get(n.id) || 0, 4)];
    a *= 1 - Math.max(0, Math.min(1, (p.s / cam.k - 3.5) / 2)) * 0.9;   // passing the camera: it thins out instead of filling the screen
    return { r, a };
  }

  // How to read this, for every view that shows real results in a picture: what each mark and number means, one click away
  // the marks the legend shows on notes, worded once for every view whose card needs them
  const MARK_HELP = [["Ring", "A ring around a note says it needs attention; its colour says why, and the legend lists the reasons. A number on a ring groups flagged notes that sit close together; zoom in to split it."], ["Hexagon", "A map note: a note that gathers links to other notes."], ["Diamond", "A person."], ["Dashed note", "A note that is linked but not written yet. Dashed lines between notes are links that aren't in the text: topics mentioned together, or similar notes."]];
  const VIEW_HELP = {
    neural: [["Nodes, links, lobes, maps, bridges", "What's on screen: notes, people and notes to write; the links between notes; your topics; your map notes; and notes that join two topics."], ["Shape", "Proportions and lobes are a real brain's, and lobes hold topics in approximate shares of cortex: frontal the most, occipital the fewest. Which lobe a topic lands in means nothing about the topic. The notes in the centre, in the thalamus, are the ones that connect most. Notes with no topic sit in the cerebellum."], ["Links", "Curves. Links between the two halves cross in the middle, at the corpus callosum."], ["Under each topic", `Its notes, how many you edited in the last 7 days, and the share not edited in ${Q.stale_days} days or more (stale).`]],
    foodweb: [["Height", "A note's trophic level (MacKay, Johnson & Sansom). A note feeds on what it links to, and each note gets the height that makes its links climb by as close to one level as they can. High notes rest on chains of others; low ones are what the rest stands on."], ["Mean level, top", "The average height of notes that link to something, and the highest in the web. Longer chains mean more rests on more."], ["Incoherence", "How far the links are from a clean climb. 0 is a true hierarchy, every link up exactly one level. 1 is no direction at all, as in links that go round in circles."], ["Connectance", "The share of all possible links that exist. Real food webs run about 3 to 30%; a vault is far sparser, since it has many more species."], ["Sparks", "Energy climbing from a note to what links to it. Grey sparks start from a stale note, and turn what they reach grey for a while: out-of-date knowledge moving up the chain."], ["Red rings", "Stale notes that at least four others link to: if they're wrong, a lot rests on them."]],
    weather: [["Pressure", "Each topic's anomaly: how much more or less your daily notes mention it lately than usual. L is busier than usual, H quieter. Only the shape is real: there's no millibar reading behind it."], ["Isobars", "Lines of equal pressure. Closer lines mean a sharper change between neighbouring topics. In 3D the same field is ground: a low is a valley, a high a hill."], ["Wind", "Follows real surface wind: along the isobars, counter-clockwise round a low and clockwise round a high, leaning 25 degrees in towards the low (Buys Ballot's law)."], ["Fronts", "Two topics that keep coming up together. Red with half-moons: both heating up. Blue with triangles: one heating, one cooling. Both: neither stands out."], ["Storm", "A topic whose latest week is at least 2.5 times its usual, with at least 4 mentions."]],
    cosmos: [["Orbits", "A simplified model of gravity: notes linked to a star circle it, and further out takes longer, as in Kepler's third law. Notes left untouched drift onto longer, turning paths."], ["Stars, planets, black holes", `The first visit places stars on up to six maps and a black hole for stale notes; add or remove bodies from the dock. A star takes the notes up to three links from its note, in either direction; a planet takes the matches of a search; a black hole pulls in the notes its filter matches (stale: not edited in ${Q.stale_days}+ days); a repulsor pushes notes away. Each note is held by one body, the nearest, so adding a body can move notes and change the others' counts and health.`], ["Nebula, belt, comets", "The nebula is unlinked notes. The belt is notes to write. Comets, drawn with tails, are notes named in recent daily notes; those held by a star, planet or binary swing on long ellipses."], ["Figures", "Pick a body for its mass, orbit distance a, shape e and lap time."], MARK_HELP[0], ["Healthy", `The ring round a star, planet or binary, and its % healthy. Each note it holds scores a third for being on its topic's map (half of that if the topic has no map), a third for linking with at least two other notes and a third for being edited in the last ${Q.stale_days} days; the figure is the average. Green from 70%, yellow from 40%, red below.`], ["Flares", "A pulsing, spiked glow: a note your daily notes name without linking to it."], ["Dotted lines", "Suggested links between notes with no link yet: pink for topics mentioned together, purple for similar wording. Click a spinning end to open that note. The Wormholes button hides them."], ["Small dots", "Each dot circling a note is an open task, six at most. They appear as you zoom in."], ["Centre glow", "The centre that stars and loose notes circle. It isn't a note."]],
    subway: [["Lines", "Each line is one topic: a group of notes that link to each other more than to the rest. Neighbours on a line aren't necessarily linked. A line is named from what its note titles share; a one-word name gets a second word after the dot (\"Support · Claims\")."], ["Stations", `Notes. A station is bigger the more daily notes named it in the last ${DATA.recent_days} days. A black ring marks a note on two lines or joining two topics.`]],
    "3d": [["Moving", "Drag to orbit; the wheel flies in and out, so near notes pass you and far ones barely move."], ["Size", "Most connecting: how many routes between other notes run through it."], ["Floor", "Shadows sit under the notes and show how high each one is. The height itself comes from the layout: linked notes pull together, and it has no meaning of its own."], ...MARK_HELP],
  };
  let helpUnderLib = false;   // which picture the button was last set for
  function syncViewHelp() { helpUnderLib = libShown(); const b = $(".vg-viewhelp"), c = $(".vg-viewcard"), help = !opts.compact && !isGame() && !libShown() && VIEW_HELP[st.view], of = help ? st.view : ""; b.hidden = !help; if (c.dataset.view !== of) { c.hidden = true; b.setAttribute("aria-expanded", "false"); c.dataset.view = of; c.innerHTML = help ? `<dl>${help.map(([t, d]) => `<dt>${esc(t)}</dt><dd>${esc(d)}</dd>`).join("")}</dl>` : ""; } }
  // one place opens and closes the card, so the button and Escape (goBack) agree on aria-expanded
  // The button takes focus when it opens the card: a tap or a script click can leave focus on the page body, where Escape never reaches the graph's key handler.
  function setViewCard(on) { $(".vg-viewcard").hidden = !on; $(".vg-viewhelp").setAttribute("aria-expanded", String(on)); if (on) $(".vg-viewhelp").focus({ preventScroll: true }); }
  $(".vg-viewhelp").onclick = e => { e.stopPropagation(); setViewCard($(".vg-viewcard").hidden); };
