// The plugin's own maths (src/core/science.js, one folder up), for the scripts that make sample inputs with it.
//   const S = require("./plugin_science.cjs")("genomeFold", "foldForViews");   names what the script needs, and stops if one is gone
const fs = require("fs"), path = require("path"), file = path.join(__dirname, "..", "..", "src", "core", "science.js");
module.exports = (...needs) => {
  const S = new Function(`${fs.readFileSync(file, "utf8")}; return VGScience;`)(), gone = needs.filter(n => typeof S[n] !== "function");
  if (gone.length) { console.error(`${file} has no ${gone.join(" or ")}: it moved, bring this script along`); process.exit(1); }
  return S;
};
