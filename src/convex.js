// Convex polygon helpers. Polygons are arrays of [x, y] in counterclockwise order.

export function signedArea(P) {
  let a = 0;
  for (let i = 0, n = P.length; i < n; i++) {
    const p = P[i], q = P[(i + 1) % n];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

export function area(P) {
  return Math.abs(signedArea(P));
}

export function centroid(P) {
  let x = 0, y = 0, a = 0;
  for (let i = 0, n = P.length; i < n; i++) {
    const p = P[i], q = P[(i + 1) % n], k = p[0] * q[1] - q[0] * p[1];
    a += k;
    x += (p[0] + q[0]) * k;
    y += (p[1] + q[1]) * k;
  }
  if (Math.abs(a) < 1e-300) return P[0].slice();
  return [x / (3 * a), y / (3 * a)];
}

export function ccw(P) {
  return signedArea(P) < 0 ? P.slice().reverse() : P;
}

export function bounds(P) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of P) {
    if (x < x0) x0 = x;
    if (y < y0) y0 = y;
    if (x > x1) x1 = x;
    if (y > y1) y1 = y;
  }
  return [x0, y0, x1, y1];
}

// Keep the part of convex P on the left of the directed line a -> b
// (points within eps of the line count as on it). Returns [] if nothing is left.
export function clipLeft(P, a, b, eps) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
  const side = (p) => (dx * (p[1] - a[1]) - dy * (p[0] - a[0])) / len;
  const out = [];
  for (let i = 0, n = P.length; i < n; i++) {
    const p = P[i], q = P[(i + 1) % n], sp = side(p), sq = side(q);
    if (sp >= -eps) out.push(p);
    if ((sp > eps && sq < -eps) || (sp < -eps && sq > eps)) {
      const t = sp / (sp - sq);
      out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
    }
  }
  return out;
}

// Split convex P by the line through a and b into [left, right] parts;
// a part is null when it is empty or too thin to matter.
export function split(P, a, b, eps) {
  const L = clean(clipLeft(P, a, b, eps), eps), R = clean(clipLeft(P, b, a, eps), eps);
  return [L, R];
}

// Intersection of two convex polygons.
export function intersect(P, Q, eps) {
  let R = P;
  for (let i = 0, n = Q.length; i < n && R.length; i++) {
    R = clipLeft(R, Q[i], Q[(i + 1) % n], eps);
  }
  return clean(R, eps);
}

// Drop repeated and collinear vertices; null if what remains has no area.
export function clean(P, eps) {
  if (P.length < 3) return null;
  let R = [];
  for (const p of P) {
    const q = R[R.length - 1];
    if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > eps) R.push(p);
  }
  while (R.length > 1 && Math.hypot(R[0][0] - R[R.length - 1][0], R[0][1] - R[R.length - 1][1]) <= eps) R.pop();
  let changed = true;
  while (changed && R.length >= 3) {
    changed = false;
    for (let i = 0, n = R.length; i < n; i++) {
      const a = R[(i + n - 1) % n], p = R[i], b = R[(i + 1) % n];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const d = Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / (len || 1);
      if (d <= eps) {
        R.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  if (R.length < 3 || area(R) <= eps * eps) return null;
  return R;
}
