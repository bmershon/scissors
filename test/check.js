// Checks that a decomposition is a real dissection of both polygons:
// pieces cover each polygon with no gaps or overlaps, and the k-th source
// piece is the k-th subject piece moved by a rigid motion (no reflection).
import { polygonArea, polygonContains, polygonCentroid } from "d3-polygon";

const area = (P) => Math.abs(polygonArea(P));

// Congruence test: same vertex count, and some cyclic
// shift makes every edge length and every turn angle agree.
function congruent(P, Q, tol) {
  if (P.length !== Q.length) return false;
  const n = P.length;
  const sig = (R) => R.map((p, i) => {
    const a = R[(i + n - 1) % n], b = R[(i + 1) % n];
    const len = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const cr = (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]);
    const dt = (p[0] - a[0]) * (b[0] - p[0]) + (p[1] - a[1]) * (b[1] - p[1]);
    return [len, Math.atan2(cr, dt)];
  });
  const s = sig(P), t = sig(Q);
  for (let k = 0; k < n; k++) {
    let ok = true;
    for (let i = 0; i < n && ok; i++) {
      const u = s[i], v = t[(i + k) % n];
      if (Math.abs(u[0] - v[0]) > tol || Math.abs(u[1] - v[1]) > 1e-4) ok = false;
    }
    if (ok) return true;
  }
  return false;
}

function distance(p, P) {
  let d = Infinity;
  for (let i = 0, n = P.length; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
    d = Math.min(d, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy));
  }
  return d;
}

export function check(decomposition, source, subject) {
  const S = decomposition.source(), T = decomposition.subject();
  const k = Math.sqrt(area(source) / area(subject));
  const size = Math.sqrt(area(source));
  const problems = [];

  if (S.length !== T.length) problems.push(`piece count ${S.length} vs ${T.length}`);

  const aS = S.reduce((s, p) => s + area(p), 0);
  const aT = T.reduce((s, p) => s + area(p), 0);
  const gapS = Math.abs(aS - area(source)) / area(source);
  const gapT = Math.abs(aT - area(subject) * k * k) / area(source);
  if (gapS > 1e-6) problems.push(`source pieces cover ${(100 * aS / area(source)).toFixed(3)}% of source`);
  if (gapT > 1e-6) problems.push(`subject pieces cover ${(100 * aT / (area(subject) * k * k)).toFixed(3)}% of subject`);

  let bad = 0;
  for (let i = 0; i < Math.min(S.length, T.length); i++) {
    if (!congruent(S[i], T[i], size * 1e-6)) bad++;
  }
  if (bad) problems.push(`${bad} of ${S.length} piece pairs are not congruent`);

  // Every piece must lie inside its polygon (subject is scaled about its centroid).
  const c = polygonCentroid(subject);
  const scaled = subject.map((p) => [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k]);
  // Use the vertex average: the area centroid of a sliver is dominated by round-off.
  const mid = (p) => [p.reduce((s, v) => s + v[0], 0) / p.length, p.reduce((s, v) => s + v[1], 0) / p.length];
  const outside = (P) => (p) => { const m = mid(p); return !polygonContains(P, m) && distance(m, P) > size * 1e-9; };
  const outS = S.filter(outside(source)).length;
  const outT = T.filter(outside(scaled)).length;
  if (outS) problems.push(`${outS} source pieces outside source`);
  if (outT) problems.push(`${outT} subject pieces outside subject`);

  return { ok: problems.length === 0, problems, pieces: S.length, gapS, gapT };
}
