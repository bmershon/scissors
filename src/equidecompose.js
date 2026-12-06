import earcut from "earcut";
import { applyAll, compose, inverse, translation, rotation, angle } from "./rigid.js";
import { area, bounds, ccw, centroid, intersect, signedArea } from "./convex.js";
import toSquare from "./square.js";

// Triangulate a simple polygon: earcut, then flip diagonals until the triangulation is
// constrained Delaunay. Earcut's fans of needle-thin triangles become the fattest triangles
// the polygon allows, and every triangle later becomes a strip, so fatter triangles mean
// fewer and chunkier pieces. Triangles come back counterclockwise.
export function triangulate(polygon) {
  const P = polygon.map((p) => [+p[0], +p[1]]), flat = [];
  for (const p of P) flat.push(p[0], p[1]);
  const index = earcut(flat), tris = [];
  const orient = (a, b, c) => (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]);
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i], index[i + 1], index[i + 2]];
    tris.push(orient(a, b, c) > 0 ? [a, b, c] : [a, c, b]);
  }
  // d strictly inside the circle through counterclockwise a, b, c.
  const inCircle = (a, b, c, d) => {
    const [ax, ay] = [P[a][0] - P[d][0], P[a][1] - P[d][1]], [bx, by] = [P[b][0] - P[d][0], P[b][1] - P[d][1]], [cx, cy] = [P[c][0] - P[d][0], P[c][1] - P[d][1]];
    const det = (ax * ax + ay * ay) * (bx * cy - cx * by) - (bx * bx + by * by) * (ax * cy - cx * ay) + (cx * cx + cy * cy) * (ax * by - bx * ay);
    const scale = Math.max(Math.abs(ax), Math.abs(ay), Math.abs(bx), Math.abs(by), Math.abs(cx), Math.abs(cy)) ** 4;
    return det > 1e-12 * scale;
  };
  for (let pass = 0, flipped = true; flipped && pass < 100; pass++) {
    flipped = false;
    const edges = new Map();
    tris.forEach((t, k) => { for (let e = 0; e < 3; e++) edges.set(t[e] + "," + t[(e + 1) % 3], [k, e]); });
    for (const [key, [k, e]] of edges) {
      const [u, v] = key.split(",").map(Number), twin = edges.get(v + "," + u);
      if (!twin || twin[0] < k) continue;
      const t1 = tris[k], t2 = tris[twin[0]];
      if (t1[e] !== u || t1[(e + 1) % 3] !== v) continue; // already changed this pass
      const c = t1[(e + 2) % 3], d = t2[(twin[1] + 2) % 3];
      if (t2[twin[1]] !== v || t2[(twin[1] + 1) % 3] !== u) continue;
      if (!inCircle(u, v, c, d) || orient(u, d, c) <= 0 || orient(d, v, c) <= 0) continue;
      tris[k] = [u, d, c];
      tris[twin[0]] = [d, v, c];
      flipped = true;
    }
  }
  return tris.map((t) => t.map((i) => P[i]));
}

function meshArea(triangles) {
  return triangles.reduce((s, t) => s + area(t), 0);
}

function meshCentroid(triangles) {
  let x = 0, y = 0, a = 0;
  for (const t of triangles) {
    const c = centroid(t), w = area(t);
    x += c[0] * w;
    y += c[1] * w;
    a += w;
  }
  return [x / a, y / a];
}

// Dissect one triangulated region into pieces that rearrange into the other.
// The subject is scaled about its centroid to the source's area first.
function decompose(source, subject) {
  source = source.map((t) => ccw(t.map((p) => [+p[0], +p[1]]))).filter((t) => area(t) > 0);
  subject = subject.map((t) => ccw(t.map((p) => [+p[0], +p[1]]))).filter((t) => area(t) > 0);
  if (!source.length || !subject.length) throw new Error("scissors: both shapes need some area");

  const total = meshArea(source), W = Math.sqrt(total);
  const factor = Math.sqrt(total / meshArea(subject));
  const sc = meshCentroid(source), tc = meshCentroid(subject);
  subject = subject.map((t) => t.map((p) => [tc[0] + (p[0] - tc[0]) * factor, tc[1] + (p[1] - tc[1]) * factor]));

  // Tolerances scale with the shape so results do not depend on units.
  // Overlaps thinner than minWidth are round-off slivers along a shared cut, not real pieces.
  const eps = W * 1e-10, minArea = total * 1e-12, minWidth = W * 1e-8;
  const A = toSquare(source, W, eps), B = toSquare(subject, W, eps);

  // Both squares are stacks of horizontal strips. Turn the subject's a quarter turn so its
  // strips run across the source's: the overlay is then a grid of chunky cells instead of
  // long horizontal slivers. (A quarter turn is exact: its cosine and sine are snapped.)
  const turn = rotation(Math.PI / 2, [W / 2, W / 2]);
  for (const b of B) {
    b.poly = applyAll(turn, b.poly);
    b.T = compose(turn, b.T);
    b.steps[3] = b.T;
  }

  // Overlay the two squares and keep every overlap of a source piece with a subject piece.
  const boxB = B.map((b) => bounds(b.poly));
  const showA = translation(sc[0] - W / 2, sc[1] - W / 2), showB = translation(tc[0] - W / 2, tc[1] - W / 2);
  const pieces = [];
  for (const a of A) {
    const ba = bounds(a.poly), toA = inverse(a.T);
    B.forEach((b, j) => {
      const bb = boxB[j];
      if (ba[0] > bb[2] + eps || bb[0] > ba[2] + eps || ba[1] > bb[3] + eps || bb[1] > ba[3] + eps) return;
      const q = intersect(a.poly, b.poly, eps);
      if (!q || area(q) < minArea || thickness(q) < minWidth) return;
      const toB = inverse(b.T), motion = compose(toB, a.T);
      pieces.push({
        source: applyAll(toA, q),
        subject: applyAll(toB, q),
        square: q,
        angle: angle(motion),
        motion,
        triangles: [a.triangle, b.triangle],
        // Where the piece sits after each stage: source side forward, then subject side backward.
        steps: [
          ...a.steps.map((S, k) => applyAll(k === 3 ? compose(showA, S) : S, applyAll(toA, q))),
          ...b.steps.map((S, k) => applyAll(k === 3 ? compose(showB, S) : S, applyAll(toB, q))).reverse(),
        ],
      });
    });
  }
  // The pieces as they exist after each stage, before the overlay cuts them further.
  const side = (pieces, show) => ({
    triangles: null,
    rectangles: pieces.rectangles.map((r) => {
      const P = applyAll(inverse(r.T), r.poly);
      return { triangle: r.triangle, steps: r.steps.map((S) => applyAll(S, P)) };
    }),
    strips: pieces.map((r) => {
      const P = applyAll(inverse(r.T), r.poly);
      return { triangle: r.triangle, steps: r.steps.map((S, k) => applyAll(k === 3 ? compose(show, S) : S, P)) };
    }),
  });
  const stages = { source: side(A, showA), subject: side(B, showB) };
  stages.source.triangles = source;
  stages.subject.triangles = subject;

  return { pieces, factor, side: W, sourceTriangles: source, subjectTriangles: subject, stages };
}

// Twice the area over the longest side: roughly how thick the piece is.
function thickness(P) {
  let longest = 0;
  for (let i = 0, n = P.length; i < n; i++) {
    const p = P[i], q = P[(i + 1) % n];
    longest = Math.max(longest, Math.hypot(q[0] - p[0], q[1] - p[1]));
  }
  return (2 * area(P)) / longest;
}

function decomposition(result) {
  let pieces = result.pieces;
  const d = {
    // Pieces placed in the source polygon (counterclockwise).
    source: () => pieces.map((p) => p.source.map((v) => v.slice())),
    // The same pieces, in the same order, placed in the subject polygon scaled to the source's area.
    subject: () => pieces.map((p) => p.subject.map((v) => v.slice())),
    // Factor the subject was scaled by (about its centroid) to match the source's area.
    scale: () => result.factor,
    // Reorder pieces by comparing their source positions; correspondence is kept.
    sort: (comparator) => {
      if (!comparator) return d;
      pieces = pieces.slice().sort((a, b) => comparator(a.source, b.source));
      return d;
    },
    // Everything about each piece: positions in the source, the subject and the common square,
    // the rigid motion (and its angle) taking source to subject, the triangles it came from, and
    // its position after each stage (triangle, rectangle, strip, square on the source side, then
    // square, strip, rectangle, triangle on the subject side).
    pieces: () => pieces.slice(),
    // Side of the common square, and the two triangulations (subject already scaled).
    side: () => result.side,
    triangles: () => ({ source: result.sourceTriangles, subject: result.subjectTriangles }),
    // The cuts made so far at each stage, for each shape: { triangles, rectangles, strips }.
    // rectangles and strips are lists of { triangle, steps }, with steps placed like pieces().steps
    // (rectangles: triangle and rectangle stages; strips: triangle, rectangle, strip and square).
    stages: () => result.stages,
  };
  return d;
}

// Dissect simple polygon `source` into pieces that rearrange into simple polygon `subject`.
export function equidecompose(source, subject) {
  if (signedArea(source) === 0 || signedArea(subject) === 0) throw new Error("scissors: both shapes need some area");
  return decomposition(decompose(triangulate(source), triangulate(subject)));
}

// Same, for shapes given as lists of triangles.
export function equidecomposeMesh(source, subject) {
  return decomposition(decompose(source, subject));
}
