// Cut a triangulated polygon into pieces that tile the square [0, W] x [0, W],
// following Tralie's construction:
//   1. each triangle becomes a rectangle (cut at half height, swing the two corners down),
//   2. each rectangle becomes a strip of width W (halving or doubling, then the escalator slide),
//   3. the strips are stacked into the square.
// Each triangle is first moved into its own frame, with its longest side on the
// x-axis, so every later cut is a horizontal, vertical or one diagonal line.
//
// A piece is { poly, T, steps, triangle }: poly is where it is now, T the rigid motion
// from the input polygon to here, steps the motion at the end of each stage, and
// triangle the index of the triangle it came from.

import { apply, applyAll, compose, inverse, rotation, translation, identity } from "./rigid.js";
import { area, ccw, split } from "./convex.js";

function piece(poly, T, triangle) {
  return { poly, T, triangle, steps: [] };
}

// Apply a rigid motion M to a piece.
function move(p, M) {
  p.poly = applyAll(M, p.poly);
  p.T = compose(M, p.T);
  return p;
}

// Split every piece by the line a -> b; returns [left, right] lists
// (left = the side a counterclockwise turn from a -> b points to).
function cut(pieces, a, b, eps) {
  const L = [], R = [];
  for (const p of pieces) {
    const [l, r] = split(p.poly, a, b, eps);
    if (l) L.push({ ...p, poly: l, steps: p.steps.slice() });
    if (r) R.push({ ...p, poly: r, steps: p.steps.slice() });
  }
  return [L, R];
}

// Stage 1: triangle -> rectangle [0, b] x [0, h/2] in the triangle's own frame.
// Returns { pieces, frame, w, h } where frame maps input coordinates to that frame.
function triangleToRectangle(tri, index, eps) {
  tri = ccw(tri);
  // Longest side B -> C (counterclockwise), apex A opposite it.
  let k = 0, best = -1;
  for (let i = 0; i < 3; i++) {
    const p = tri[i], q = tri[(i + 1) % 3], d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (d > best) { best = d; k = i; }
  }
  const B = tri[k], C = tri[(k + 1) % 3], A = tri[(k + 2) % 3];
  const frame = compose(rotation(-Math.atan2(C[1] - B[1], C[0] - B[0])), translation(-B[0], -B[1]));
  const b = best, a = apply(frame, A), ax = a[0], h = a[1], m = h / 2;

  // The longest side faces the largest angle, so the foot of the apex lies on BC: 0 <= ax <= b.
  const D = [ax / 2, m], F = [(ax + b) / 2, m], E = [ax, m], apex = [ax, h];
  const pieces = [];
  const add = (poly, M) => {
    if (area(poly) > eps * eps) pieces.push(move(piece(poly, frame, index), M));
  };
  add([[0, 0], [b, 0], F, D], identity);          // bottom trapezoid stays
  add([D, E, apex], rotation(Math.PI, D));        // top-left corner swings down about D
  add([E, F, apex], rotation(Math.PI, F));        // top-right corner swings down about F
  return { pieces, frame, w: b, h: m };
}

// Stage 2: rectangle [0, w] x [0, h] -> strip [0, W] x [0, w*h/W].
function rectangleToStrip(pieces, w, h, W, eps) {
  // Halve or double until W <= w <= 2W.
  while (w > 2 * W) {
    const [left, right] = cut(pieces, [w / 2, 0], [w / 2, 1], eps);
    pieces = left.concat(right.map((p) => move(p, translation(-w / 2, h))));
    w /= 2;
    h *= 2;
  }
  while (w < W) {
    const [top, bottom] = cut(pieces, [0, h / 2], [1, h / 2], eps);
    pieces = bottom.concat(top.map((p) => move(p, translation(w, -h / 2))));
    w *= 2;
    h /= 2;
  }
  const H = (w * h) / W;
  if (w - W <= eps) return { pieces, H: h };

  // Escalator: cut along A(0, H) -> F(w, 0) and the line x = W, then slide two triangles.
  const [above, below] = cut(pieces, [0, H], [w, 0], eps);
  const [stay, right] = cut(below, [W, 0], [W, 1], eps);
  return {
    pieces: stay
      .concat(right.map((p) => move(p, translation(-W, h))))
      .concat(above.map((p) => move(p, translation(W - w, H - h)))),
    H,
  };
}

// Stages 1-3 for a list of triangles; returns pieces tiling [0, W] x [0, W].
// The returned list also has .rectangles: the stage-1 pieces, before stage 2 cut them.
// Each piece gets steps[0..3]: motions to the triangle, rectangle, strip and square stages,
// with stages 1 and 2 shown back in place over their triangle.
export default function toSquare(triangles, W, eps) {
  const all = [], rectangles = [];
  let y = 0;
  triangles.forEach((tri, i) => {
    const r = triangleToRectangle(tri, i, eps);
    const back = inverse(r.frame);
    r.pieces.forEach((p) => (p.steps = [identity, compose(back, p.T)]));
    // Snapshot of the triangle-to-rectangle pieces before the strip stage cuts them further.
    for (const p of r.pieces) rectangles.push({ poly: p.poly.slice(), T: p.T, steps: p.steps.slice(), triangle: i });
    const s = rectangleToStrip(r.pieces, r.w, r.h, W, eps);
    for (const p of s.pieces) {
      p.steps.push(compose(back, p.T));
      move(p, translation(0, y));
      p.steps.push(p.T);
      all.push(p);
    }
    y += s.H;
  });
  all.rectangles = rectangles;
  return all;
}
