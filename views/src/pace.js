// When a view may draw, and how often: one rule for every view (run.js's 3D scenes).
//   out of sight (hidden, taken off the page, scrolled away, window minimised)  nothing is drawn
//   in sight, but another program has the keyboard                              only when something changed
//   in use                                                                      FPS while it moves
//   no input for IDLE_MS                                                        FPS_IDLE while it moves
// A change asked for from outside a frame (a press, a drag, new data) is drawn on the next refresh, at most FPS_CHANGE a second:
// a moving pointer asks far more often than anyone can see.
export const FPS = 30, FPS_IDLE = 10, FPS_CHANGE = 60, IDLE_MS = 60000;
const INPUT = ["pointerdown", "pointermove", "wheel", "keydown"];

// frame() draws one frame. moving(): whether the view moves by itself now. A frame that calls invalidate() asks for another one,
// which is paced like any other movement.
export function makePace(el, { frame, moving = () => false }) {
  const doc = el.ownerDocument, win = doc.defaultView;
  let raf = 0, dead = false, dirty = false, again = false, drawing = false, onScreen = true, last = -Infinity, input = performance.now();
  const seen = () => onScreen && doc.visibilityState !== "hidden" && el.isConnected && el.clientWidth > 0;
  const looking = () => seen() && doc.hasFocus();
  const wants = () => (again || moving()) && looking();
  const idle = () => performance.now() - input > IDLE_MS;
  const fps = () => (!wants() ? 0 : idle() ? FPS_IDLE : FPS);
  const schedule = () => { if (!raf && !dead && seen() && (dirty || wants())) raf = win.requestAnimationFrame(tick); };
  function tick(t) {
    raf = 0; if (dead || !seen()) return;
    const each = dirty ? FPS_CHANGE : wants() ? fps() : 0;
    if (each && t - last >= 1000 / each - 2) {
      dirty = again = false; last = t; drawing = true;
      try { frame(); } finally { drawing = false; }
    }
    schedule();
  }
  const invalidate = () => { if (drawing) again = true; else dirty = true; schedule(); };
  const used = () => { input = performance.now(); };
  for (const type of INPUT) el.addEventListener(type, used, { passive: true, capture: true });
  win.addEventListener("focus", schedule);
  doc.addEventListener("visibilitychange", schedule);
  const sight = new win.IntersectionObserver(entries => { onScreen = entries[entries.length - 1].isIntersecting; schedule(); });
  sight.observe(el);
  const size = new win.ResizeObserver(schedule);
  size.observe(el);
  return {
    invalidate,
    // something moving() reads has changed
    wake: schedule,
    seen, looking, idle, fps,
    // something was asked of the view from outside it (the host's own buttons): the move it starts is in use
    used,
    idleFor(ms) { input = performance.now() - ms; },
    dispose() {
      dead = true; win.cancelAnimationFrame(raf); sight.disconnect(); size.disconnect();
      for (const type of INPUT) el.removeEventListener(type, used, { capture: true });
      win.removeEventListener("focus", schedule); doc.removeEventListener("visibilitychange", schedule);
    },
  };
}
