// How much drawing this computer can afford: one rule, used by the stage under every view.
//   full   a graphics card on a computer: smoothed edges, fine shadows, up to two pixels a pixel
//   light  a phone, or frames that ran slow: smaller shadows, fewer pixels
//   plain  drawing in software: no smoothing, no shadows (smoothing alone pushed a test run past its time limit)
export const LEVELS = {
  full: { samples: 4, shadows: 2048, ratio: 2 },
  light: { samples: 4, shadows: 1024, ratio: 1.5 },
  plain: { samples: 0, shadows: 0, ratio: 1 },
};
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;
export const qualityOf = ({ gpu = "", phone = false } = {}) => (SOFTWARE.test(gpu) ? "plain" : phone ? "light" : "full");
// the level after the latest frames (milliseconds each): one step down when the middle one is over the limit
export function measured(level, times, limit = 33) {
  if (times.length < 20) return level;
  const mid = [...times].sort((a, b) => a - b)[times.length >> 1];
  return mid <= limit ? level : level === "full" ? "light" : "plain";
}
// the name of what draws, read once from a throwaway context ("" where there is none to ask)
let name = null;
export function gpuName() {
  if (name != null) return name;
  const gl = globalThis.document?.createElement("canvas").getContext("webgl2");
  if (!gl) return (name = "");
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || "");
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return name;
}
