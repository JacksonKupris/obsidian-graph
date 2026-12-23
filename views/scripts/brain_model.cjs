#!/usr/bin/env node
// Writes src/models/brain-model.js: the cortex the Neural view draws, from fsaverage5, the average surface of 40 real brains
// (Fischl et al., Human Brain Mapping 8:272, 1999), as packaged in nilearn.
// The data is under the FreeSurfer Software License, whose terms must travel with every copy: the script reads them from
// src/models/freesurfer-licence.txt and writes them into the model, so they end up in the built bundle too.
//   node scripts/brain_model.cjs     downloads the nilearn wheel to .out/brain/ if it isn't there, then writes the model
// Offline: put nilearn-0.14.1-py3-none-any.whl (https://pypi.org/project/nilearn/0.14.1/#files) in .out/brain/ yourself.
// What it changes, and so what "modified" means in the licence: both hemispheres are joined into one mesh, positions are
// packed into two bytes each and fold depth into one, and the axes are turned to the view's (y downward, z forward).
const fs = require("fs"), path = require("path"), zlib = require("zlib");
const ROOT = path.join(__dirname, ".."), CACHE = path.join(ROOT, ".out", "brain");
const OUT = path.join(ROOT, "src", "models", "brain-model.js"), LICENCE = path.join(ROOT, "src", "models", "freesurfer-licence.txt");
const WHEEL = "nilearn-0.14.1-py3-none-any.whl", DATA = "nilearn/datasets/data/fsaverage5/";
const stop = msg => { console.error("brain_model: " + msg); process.exit(1); };
const need = (ok, msg) => { if (!ok) stop(msg); };

async function wheel() {
  const file = path.join(CACHE, WHEEL);
  if (!fs.existsSync(file)) {
    const index = "https://pypi.org/pypi/nilearn/0.14.1/json";
    let res, url;
    try { url = (await (await fetch(index)).json()).urls.find(u => u.filename === WHEEL).url; res = await fetch(url); }
    catch (e) { stop(`couldn't download ${WHEEL} (${e.message}). Download it by hand to ${file} and run this again.`); }
    need(res.ok, `${url} answered ${res.status}. Download the wheel by hand to ${file} and run this again.`);
    fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  return fs.readFileSync(file);
}

// one file out of a zip (a wheel is one), found by its central directory
function entry(zip, name) {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  need(end >= 0, `${WHEEL} is not a zip file: delete it from ${CACHE} and run this again.`);
  let at = zip.readUInt32LE(end + 16);
  for (let i = 0; i < zip.readUInt16LE(end + 10); i++) {
    const method = zip.readUInt16LE(at + 10), size = zip.readUInt32LE(at + 20), head = zip.readUInt32LE(at + 42);
    const n = zip.readUInt16LE(at + 28), skip = zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
    if (zip.toString("utf8", at + 46, at + 46 + n) === name) {
      const start = head + 30 + zip.readUInt16LE(head + 26) + zip.readUInt16LE(head + 28), body = zip.subarray(start, start + size);
      return method === 8 ? zlib.inflateRawSync(body) : body;
    }
    at += 46 + n + skip;
  }
  return stop(`${WHEEL} has no ${name}.`);
}

// the number arrays of a GIfTI file
function gifti(zip, name) {
  const xml = zlib.gunzipSync(entry(zip, DATA + name)).toString("utf8");
  return [...xml.matchAll(/<DataArray([^>]*)>[\s\S]*?<Data>([\s\S]*?)<\/Data>/g)].map(([, attrs, data]) => {
    const type = /DataType="NIFTI_TYPE_(\w+)"/.exec(attrs)[1];
    need(type === "FLOAT32" || type === "INT32", `${name} holds ${type}, which this script doesn't read.`);
    need(!/Endian="BigEndian"/.test(attrs), `${name} is big-endian, which this script doesn't read.`);
    let buf = Buffer.from(data.trim(), "base64");
    if (/Encoding="GZipBase64Binary"/.test(attrs)) buf = zlib.inflateSync(buf);
    return Array.from({ length: buf.length / 4 }, (_, i) => (type === "FLOAT32" ? buf.readFloatLE(i * 4) : buf.readInt32LE(i * 4)));
  });
}

(async () => {
  const zip = await wheel(), points = [], depth = [], faces = [];
  for (const side of ["left", "right"]) {
    const [at, tri] = gifti(zip, `pial_${side}.gii.gz`), [sulc] = gifti(zip, `sulc_${side}.gii.gz`), first = points.length;
    need(at && tri && sulc && sulc.length * 3 === at.length, `the ${side} hemisphere's surface and fold depths don't match.`);
    // theirs: x to the right, y forward, z up. Ours: y downward, z forward, turned (not mirrored), so left stays left.
    for (let i = 0; i < sulc.length; i++) { points.push([-at[i * 3], -at[i * 3 + 2], at[i * 3 + 1]]); depth.push(sulc[i]); }
    for (const v of tri) faces.push(v + first);
  }
  need(points.length <= 65536, `${points.length} points are more than two bytes can index.`);
  const low = [0, 1, 2].map(k => points.reduce((m, p) => Math.min(m, p[k]), Infinity));
  const high = [0, 1, 2].map(k => points.reduce((m, p) => Math.max(m, p[k]), -Infinity));
  const half = (high[2] - low[2]) / 2, pos = new Int16Array(points.length * 3);
  // one scale for all three axes, so the shape is the real one; 1 is half the front-to-back length
  points.forEach((p, i) => p.forEach((v, k) => { pos[i * 3 + k] = Math.round(((v - (low[k] + high[k]) / 2) / half) * 32000); }));
  // sulc is positive in a groove and negative on a ridge; the view wants 0 for a groove and 1 for a ridge
  const fold = Uint8Array.from(depth, s => Math.round(255 * Math.max(0, Math.min(1, 0.5 - s / 12))));
  const text = a => Buffer.from(a.buffer).toString("base64");
  const model = {
    source: "fsaverage5 (Fischl et al. 1999), FreeSurfer, via nilearn 0.14.1; modified: hemispheres joined, numbers packed, axes turned",
    licence: fs.readFileSync(LICENCE, "utf8").trim(), scale: 32000,
    points: text(pos), faces: text(Uint16Array.from(faces)), fold: text(fold),
  };
  fs.writeFileSync(OUT, `// The brain model data.\n// GENERATED by scripts/brain_model.cjs; do not edit. ${model.source}. FreeSurfer Software License (in "licence" below).\nexport const BRAIN_MODEL = ${JSON.stringify(model)};\n`);
  console.log(`brain_model: ${points.length} points, ${faces.length / 3} triangles, ${(fs.statSync(OUT).size / 1024).toFixed(0)} KB, z span 2, x ${((high[0] - low[0]) / half).toFixed(2)}, y ${((high[1] - low[1]) / half).toFixed(2)}`);
})();
