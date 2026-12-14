// Whether a view may move on its own: the host asks for motion (o.motion) and the person hasn't asked their system for less
// (prefers-reduced-motion). One rule for every view, 3D (run.js) and flat (the courtyard).
export const REDUCE = "(prefers-reduced-motion: reduce)";
export const prefersLess = () => !!(globalThis.matchMedia && globalThis.matchMedia(REDUCE).matches);
export const wantsMotion = o => !!(o && o.motion) && !prefersLess();
