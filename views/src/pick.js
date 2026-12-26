// Where a point of the scene is on the canvas, and what is under a point of the canvas. Shared by every scene:
// clicks, hover, labels and the tests all go through these two.
import { Vector3 } from "three";

const v = new Vector3();
// p [x, y, z] in stage units -> { x, y } in CSS pixels from the canvas's top left, depth (how far in front of the
// camera) and px (pixels a stage unit covers there). null when it is behind the camera.
// How strongly a name is drawn: full for the nearest and those about as near, then fainter with distance, never below
// FAR_NAME (it must still be read). depth: how far the named point is; near: how far the nearest named point is.
export const FAR_NAME = 0.65;
export const faded = (depth, near) => Math.max(FAR_NAME, Math.min(1, 1 - (depth / near - 1.3) * 0.4));

export function project(stage, p) {
  const cam = stage.camera, w = stage.canvas.clientWidth, h = stage.canvas.clientHeight;
  v.set(p[0], p[1], p[2]).applyMatrix4(cam.matrixWorldInverse);
  const depth = -v.z;
  if (depth <= cam.near) return null;
  const f = h / (2 * Math.tan((cam.fov * Math.PI) / 360));
  v.applyMatrix4(cam.projectionMatrix);   // the camera's own, so a re-centred picture (a view offset) is followed
  return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h, depth, px: f / depth };
}

// items: [{ at: [x, y, z], r: radius in stage units, key }]. The key of the item under (x, y): the nearest to the
// camera of those the point is inside; when it is inside none, the closest within `slack` pixels (a finger is not a
// pointer). null when nothing is there.
export function nearest(stage, items, x, y, slack = 8) {
  let hit = null, hitDepth = Infinity, below = null, belowDepth = Infinity, close = null, closeBy = Infinity;
  for (const it of items) {
    const p = project(stage, it.at);
    if (!p) continue;
    const d = Math.hypot(p.x - x, p.y - y), r = it.r * p.px;
    if (d <= r && it.under) { if (p.depth < belowDepth) { belowDepth = p.depth; below = it.key; } }
    else if (d <= r) { if (p.depth < hitDepth) { hitDepth = p.depth; hit = it.key; } }
    else if (d - r <= slack && d - r < closeBy) { closeBy = d - r; close = it.key; }
  }
  return hit || below || close;
}
