// Cas9: the enzyme (PDB 5F9R) holding the vault's notes as DNA. Every note is one base pair, in path order; the
// guide is the Guide scan's text, its exact matches are gold pairs and its look-alikes lilac. The enzyme sits on one
// exact match; ‹ › walk it along the others, and the DNA slides through it, opening as it goes. The protein is its atoms, or
// one soft surface cut open over the guide.
// The numbers (which note is which pair, where each atom is) are models/cas9.js; this file only draws them.
//   inputs.scan      the Guide scan's result (contract.js, SCAN_SHAPE), or none yet
//   inputs.selected  the host's selected note: when the guide matched it, the enzyme sits on it
//   onAction("guide-scan")   the host opens its Guide scan
import { InstancedMesh, IcosahedronGeometry, MeshLambertMaterial, Matrix4, Color, Group, SRGBColorSpace } from "three";
import { C9, cas9Parts, cas9Layout } from "../models/cas9.js";
import { surface, ladder, cellInterior } from "../models/cas9-scenery.js";
import { scrap } from "../models/parts.js";
import { plural, clip } from "../text.js";

const S = C9.SCALE;
const SLIDE = 1.1, MOST = 24;   // how long the DNA takes to run to the next match, and the most pairs it visibly runs
const DIM = 0.3;       // a note outside the highlighted set
// the model's axes are y down, z away; the stage's are y up, z toward the viewer. A half turn about x maps one to the
// other and keeps the helix right-handed (a mirror would not).
const world = p => [p[0] * S, -p[1] * S, -p[2] * S];

// The crystal's atoms as one mesh on the stage, in their own colours. The scene and the benchmark both draw this.
export function cas9Body(A, geometry, material) {
  const root = new Group(), mesh = new InstancedMesh(geometry, material, A.n), m = new Matrix4(), col = new Color();
  for (let i = 0; i < A.n; i++) {
    m.makeScale(C9.ATOM, C9.ATOM, C9.ATOM).setPosition(A.xyz[i * 3], A.xyz[i * 3 + 1], A.xyz[i * 3 + 2]);
    mesh.setMatrixAt(i, m);
    const c = A.base[A.kind[i]];
    mesh.setColorAt(i, col.setRGB(c[0], c[1], c[2], SRGBColorSpace).multiplyScalar(A.shade[i]));
  }
  root.rotation.x = Math.PI; root.scale.setScalar(S); root.add(mesh);
  return { root, mesh };
}

export const cas9 = {
  id: "cas9", name: "Cas9", goal: "See every place your words appear before you replace them.", hint: "Notes as DNA, the Find and replace matches as cut sites",
  // opens on the side where the guide RNA and both DNA arms show (checked by eye on the dev page)
  home: { yaw: 0, pitch: 0.2, dist: 44, min: 14, max: 240, minPitch: -1.4 }, stage: { light: "camera", fog: [70, 260], ambient: 0.5, whole: true },
  actions: ["guide-scan"],
  build({ stage, frame, data, inputs, onOpen, onAction, invalidate }) {
    const A = cas9Parts(), byId = new Map(data.nodes.map(n => [n.id, n])), name = id => (byId.get(id) ? byId.get(id).name : id);
    const ball = new IcosahedronGeometry(1, 1), matte = new MeshLambertMaterial();
    const { root, mesh: complex } = cas9Body(A, ball, matte);
    stage.scene.add(root);
    const m = new Matrix4(), col = new Color(), rgb = (c, k) => col.setRGB(c[0], c[1], c[2], SRGBColorSpace).multiplyScalar(k);
    let arms = null, ladders = [], L = null, targets = [], slide = null, skin = null, smooth = false, drew = { atoms: 0, pairs: 0, rungs: 0 };
    stage.sky({ top: "#140a0c", haze: "#3a1d17" });   // the warm inside of a cell
    const cell = cellInterior(95); stage.scene.add(cell);
    let scan = inputs.scan || null, selected = inputs.selected || null, siteId = null, highlight = null;

    const tintOf = id => { const h = L.hits.get(id); return h === "hit" ? C9.HIT : h === "near" ? C9.NEAR : null; };
    const dimOf = id => (highlight && !highlight.has(id) ? DIM : 1);

    // the atoms of the target strand the guide lies along: gold while the enzyme sits on a match, so it shows inside
    const inGuide = i => A.kind[i] === 2 && A.res[i] > 30 - A.M.spacer;
    function paintComplex() {
      for (let i = 0; i < A.n; i++) {
        const id = A.flank[i] >= 0 ? L.flankIds[A.flank[i]] : L.site && inGuide(i) ? L.site : null, tint = id ? tintOf(id) : null;
        complex.setColorAt(i, rgb(tint || A.base[A.kind[i]], A.shade[i] * (id ? dimOf(id) : 1)));
      }
      complex.instanceColor.needsUpdate = true;
    }
    // the protein as atoms, or as its surface with those atoms put away
    function skinned(on) {
      smooth = on;
      for (let i = 0; i < A.n; i++) {
        if (A.kind[i] !== 0) continue;
        const k = on ? 0 : C9.ATOM;
        complex.setMatrixAt(i, m.makeScale(k, k, k).setPosition(A.xyz[i * 3], A.xyz[i * 3 + 1], A.xyz[i * 3 + 2]));
      }
      complex.instanceMatrix.needsUpdate = true;
      if (on && !skin) { skin = surface(A, A.held, col.setRGB(C9.PROTEIN[0], C9.PROTEIN[1], C9.PROTEIN[2], SRGBColorSpace).clone()); root.add(skin); }
      if (skin) skin.visible = on;
    }
    // rung j of an arm shows the note that many pairs along from it: 0 once the DNA has stopped
    function paintArm(side, along = 0, open = 0) {
      const ids = side ? L.farIds : L.nearIds, shift = side ? along : -along, arm = ladders[side];
      ids.forEach((own, j) => {
        const id = ids[Math.max(0, Math.min(ids.length - 1, j + shift))], tint = tintOf(id);
        arm.set(j, rgb(tint || C9.TARGET, dimOf(id) * (tint ? 1 : 0.9)), open * Math.max(0, 1 - j / 9));
      });
    }
    function drawArms() {
      if (arms) scrap(root, arms);
      arms = new Group();
      const ink = c => new Color().setRGB(c[0], c[1], c[2], SRGBColorSpace);
      ladders = [[L.nearIds, L.near, true], [L.farIds, L.far, false]].map(([ids, arm, firstIsOther]) =>
        ladder(arm, ids.length, A.pair, [0, 1].map(strand => ink((strand === 0) === firstIsOther ? C9.OTHER : C9.TARGET))));
      ladders.forEach(l => arms.add(l.group));
      root.add(arms);
      paintArm(0); paintArm(1);
      drew = { atoms: A.n, pairs: L.nearIds.length + L.farIds.length, rungs: ladders[0].rungs + ladders[1].rungs };
    }
    const stat = () => {
      if (!scan) return `${plural(L.all.length, "note")} · no words yet`;
      const head = `“${scan.guide}”${scan.where ? " " + scan.where : ""}`, near = [...L.hits.values()].filter(h => h === "near").length;
      return L.sites.length ? `${head}: exact in ${plural(L.sites.length, "note")} of ${L.all.length}${near ? ` · look-alikes in ${near}` : ""}` : `${head}: no match in ${plural(L.all.length, "note")}`;
    };
    const scanButton = { label: "Open Find and replace", main: true, title: "Open Find and replace", run: () => onAction("guide-scan") };
    const look = () => ({ label: smooth ? "Atoms" : "Surface", title: smooth ? "Show the protein atom by atom" : "Show the protein as one surface, cut open over the guide", run: () => { skinned(!smooth); words(); invalidate(); } });
    const siteIndex = () => L.sites.findIndex(n => n.id === L.site);
    function step(d) { const n = L.sites.length; if (!n) return; siteId = L.sites[(siteIndex() + d + n) % n].id; relayout(); invalidate(); }
    function go(id) { if (L.hits.get(id) === "hit") { siteId = id; relayout(); invalidate(); } }
    // one entry a colour in the picture: gold and violet only once a guide has found something
    const ink = c => "#" + c.map(v => Math.round(v * 255).toString(16).padStart(2, "0")).join("");
    const legend = () => {
      const found = new Set(L.hits.values());
      return [{ color: ink(C9.PROTEIN), text: "protein, the big shape = moves from match to match" }, { color: ink(C9.RNA), text: "short strand inside it = the words to find" }, { color: ink(C9.OTHER), text: "long strand = your notes, one after another" },
        ...(found.has("hit") ? [{ color: ink(C9.HIT), text: "gold = has your words" }] : []), ...(found.has("near") ? [{ color: ink(C9.NEAR), text: "violet = nearly your words" }] : [])];
    };
    function words() {
      const near = scan ? [...L.hits].filter(([, h]) => h === "near").map(([id]) => id) : [];
      frame.explain({ legend: legend(),
        plain: "Picture the real gene editor: a protein carries a short guide along a strand of DNA and stops only where the letters match. Here the strand is your notes and the guide is the words you look for.",
        about: "Each note is one pair on the strand. Find and replace reads the notes, and the protein sits on one whose text has the words exactly. A look-alike has nearly the same words, often a misspelling, and Find and replace leaves it as it is.",
        insights: scan
          ? [...(L.sites.length ? [{ text: `${plural(L.sites.length, "note")} with “${clip(scan.guide, 24)}”`, label: "Review the changes", run: () => onAction("guide-scan") }] : []),
            ...near.slice(0, 3).map(id => ({ text: `${clip(name(id), 34)} has nearly the same words`, label: "Open", run: () => onOpen(id) }))]
          : [{ text: "One word spelled several ways splits what a search finds", label: "Open Find and replace", run: () => onAction("guide-scan") }] });
      frame.stat(stat());
      const labels = [
        { text: "Cas9 protein", at: world(A.labels.protein), dy: -16, run: () => onAction("guide-scan"), title: "Cas9 protein. Open Find and replace" },
        { text: scan ? `RNA · ${clip(scan.guide, 24)}` : "RNA", at: world(A.labels.rna), color: "#f2764a", dy: -14, run: () => onAction("guide-scan"), title: "The guide. Open Find and replace" },
        { text: "DNA", at: world(A.M.tails.near.o), color: "#8fbcfb", dy: 16, title: L.sites.length ? "DNA. Show the exact matches" : "DNA. Open Find and replace",
          run: () => { if (!L.sites.length) return onAction("guide-scan"); highlight = new Set(L.sites.map(n => n.id)); repaint(); invalidate(); } },
      ];
      const focus = L.site || (selected && L.pos.has(selected) ? selected : null);
      if (focus) labels.unshift({ text: clip(name(focus), 34), at: world(L.pos.get(focus)), strong: true, dy: 58, run: () => onOpen(focus), title: `Open ${name(focus)}` });
      frame.labels(labels);
      frame.chip(highlight ? `Exact matches of “${clip(scan.guide, 24)}”` : null, () => { highlight = null; repaint(); invalidate(); });
      if (!scan) frame.controls({ lines: [`${plural(L.all.length, "note")} to look through. Search for words in Find and replace to see where they are.`], buttons: [scanButton, look()] });
      else if (!L.sites.length) frame.controls({ lines: [`No “${clip(scan.guide, 24)}” in these ${plural(L.all.length, "note")}.`], buttons: [scanButton, look()] });
      else {
        const one = L.sites.length === 1;
        frame.controls({ lines: [`Match ${siteIndex() + 1} of ${L.sites.length}`], buttons: [
          { label: "‹", title: "Previous match", off: one, run: () => step(-1) },
          { label: name(L.site), main: true, title: `Open ${name(L.site)}`, wide: true, run: () => onOpen(L.site) },
          { label: "›", title: "Next match", off: one, run: () => step(1) },
          look(),
        ] });
      }
    }
    function repaint() { paintComplex(); drawArms(); words(); }
    function relayout() {
      const was = L && L.site ? L.all.findIndex(n => n.id === L.site) : -1;
      L = cas9Layout(data.nodes, scan, siteId);
      const now = L.site ? L.all.findIndex(n => n.id === L.site) : -1;
      slide = was >= 0 && now >= 0 && was !== now ? { from: Math.max(-MOST, Math.min(MOST, now - was)), since: null } : null;
      if (highlight && !L.sites.length) highlight = null;
      targets = [];
      for (const [id, p] of L.pos) { const w = L.where.get(id); targets.push({ at: world(p), r: (w === "held" ? 14 : w === "flank" ? 6 : 7) * S, key: { kind: "note", id, tip: name(id) } }); }
      repaint();
    }
    // the enzyme stays where it is unless the selected note is one the guide matched
    function seat() { if (selected && L.hits.get(selected) === "hit" && L.site !== selected) { siteId = selected; relayout(); } else siteId = L.site; }
    relayout();
    seat();
    return {
      targets: () => targets,
      click(k) { selected = k.id; if (L.hits.get(k.id) === "hit") { siteId = k.id; relayout(); } else words(); onOpen(k.id); },
      update(next) {
        if ("scan" in next) { scan = next.scan || null; highlight = null; }
        if ("selected" in next) selected = next.selected || null;
        relayout();
        seat();
      },
      stat,
      tick(t) {
        if (!slide) return;
        if (slide.since == null) slide.since = t;
        const u = Math.min(1, (t - slide.since) / SLIDE), e = u * u * (3 - 2 * u), along = Math.round(slide.from * (1 - e)), open = Math.sin(Math.PI * u);
        paintArm(0, along, open); paintArm(1, along, open);
        if (u === 1) slide = null;
      },
      today() {
        if (!L.site) return null;
        const n = L.sites.length;
        return { text: `Cas9 is on ${name(L.site)}: match ${siteIndex() + 1} of ${n} for “${scan.guide}”`, label: n > 1 ? "Next match" : "Open it", run: () => (n > 1 ? step(1) : onOpen(L.site)) };
      },
      api: { layout: () => L, drew: () => drew, smooth: () => smooth, sliding: () => (slide ? slide.from : 0), surface: on => { skinned(on); words(); invalidate(); }, at: id => (L.pos.has(id) ? world(L.pos.get(id)) : null), step, go, highlighted: () => (highlight ? [...highlight] : null) },
    };
  },
};
