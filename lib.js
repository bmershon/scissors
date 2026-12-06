// Helpers shared by the examples: shapes, rigid tweening, canvas setup, colors, checks.

// ---------- shapes (all scaled to area 1, centered on their centroid) ----------

function polyArea(P) {
  let a = 0;
  for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[(i + 1) % P.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

export function area(P) {
  return Math.abs(polyArea(P));
}

export function centroid(P) {
  let x = 0, y = 0, a = 0;
  for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[(i + 1) % P.length], k = p[0] * q[1] - q[0] * p[1];
    a += k; x += (p[0] + q[0]) * k; y += (p[1] + q[1]) * k;
  }
  return [x / (3 * a), y / (3 * a)];
}

export function normalize(P, target = 1) {
  const c = centroid(P), k = Math.sqrt(target / area(P));
  return P.map(([x, y]) => [(x - c[0]) * k, (y - c[1]) * k]);
}

const ring = (n, r, rot = -Math.PI / 2) =>
  Array.from({ length: n }, (_, i) => [r * Math.cos(rot + (2 * Math.PI * i) / n), r * Math.sin(rot + (2 * Math.PI * i) / n)]);

// Screen coordinates: y points down, so "up" shapes use negative y.
export const shapes = {
  Square: [[-1, -1], [1, -1], [1, 1], [-1, 1]],
  Triangle: ring(3, 1),
  Hexagon: ring(6, 1, 0),
  Star: Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (Math.PI * i) / 5, r = i % 2 ? 0.42 : 1;
    return [r * Math.cos(a), r * Math.sin(a)];
  }),
  Heart: Array.from({ length: 24 }, (_, i) => {
    const t = (2 * Math.PI * i) / 24;
    return [16 * Math.sin(t) ** 3, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))];
  }),
  Arrow: [[-1, -0.35], [0.2, -0.35], [0.2, -0.8], [1, 0], [0.2, 0.8], [0.2, 0.35], [-1, 0.35]],
  Cross: [[-0.3, -1], [0.3, -1], [0.3, -0.3], [1, -0.3], [1, 0.3], [0.3, 0.3], [0.3, 1], [-0.3, 1], [-0.3, 0.3], [-1, 0.3], [-1, -0.3], [-0.3, -0.3]],
  // Crescent: the part of the unit circle outside a circle of radius 0.8 centered at (0.45, 0).
  // The circles meet at x = 0.625, y = ±0.7806.
  Moon: (() => {
    const deg = Math.PI / 180, P = [];
    for (let i = 0; i <= 14; i++) { const a = (51.34 + (257.32 * i) / 14) * deg; P.push([Math.cos(a), Math.sin(a)]); }
    for (let i = 1; i < 10; i++) { const a = (282.6 - (205.2 * i) / 10) * deg; P.push([0.45 + 0.8 * Math.cos(a), 0.8 * Math.sin(a)]); }
    return P;
  })(),
  Circle: ring(20, 1),
  Bolt: [[0.15, -1], [-0.55, 0.12], [-0.05, 0.12], [-0.25, 1], [0.6, -0.25], [0.08, -0.25], [0.35, -1]],
  Key: [[-1, -0.35], [-0.35, -0.35], [-0.3, -0.12], [1, -0.12], [1, 0.12], [0.85, 0.12], [0.85, 0.35], [0.7, 0.35], [0.7, 0.12], [0.55, 0.12], [0.55, 0.28], [0.42, 0.28], [0.42, 0.12], [-0.3, 0.12], [-0.35, 0.35], [-1, 0.35]],
};
for (const k in shapes) shapes[k] = normalize(shapes[k]);

// ---------- simple-polygon test (for drawing and dragging) ----------

function segmentsCross(a, b, c, d) {
  const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}

export function isSimple(P) {
  const n = P.length;
  if (n < 3 || area(P) < 1e-9) return false;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      if (segmentsCross(P[i], P[(i + 1) % n], P[j], P[(j + 1) % n])) return false;
    }
  }
  return true;
}

// ---------- rigid tweening between two congruent polygons ----------

const mean = (P) => [P.reduce((s, p) => s + p[0], 0) / P.length, P.reduce((s, p) => s + p[1], 0) / P.length];

// Returns t -> polygon, moving P onto Q by turning about its center and sliding.
export function tween(P, Q) {
  const mP = mean(P), mQ = mean(Q);
  const a = Math.atan2(P[1][1] - P[0][1], P[1][0] - P[0][0]);
  const b = Math.atan2(Q[1][1] - Q[0][1], Q[1][0] - Q[0][0]);
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  const rel = P.map((p) => [p[0] - mP[0], p[1] - mP[1]]);
  return (t) => {
    const c = Math.cos(d * t), s = Math.sin(d * t), x = mP[0] + (mQ[0] - mP[0]) * t, y = mP[1] + (mQ[1] - mP[1]) * t;
    return rel.map(([u, v]) => [x + c * u - s * v, y + s * u + c * v]);
  };
}

export const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const clamp = (t) => Math.max(0, Math.min(1, t));

// ---------- canvas ----------

// Keeps a canvas sharp at its CSS size; calls draw() whenever the size changes.
export function stage(canvas, draw) {
  const ctx = canvas.getContext("2d");
  const s = { ctx, w: 0, h: 0, canvas };
  const fit = () => {
    const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    s.w = r.width; s.h = r.height;
    canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  };
  new ResizeObserver(fit).observe(canvas);
  s.point = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  return s;
}

export function path(ctx, P, view) {
  ctx.beginPath();
  P.forEach((p, i) => {
    const x = view.x + p[0] * view.k, y = view.y + p[1] * view.k;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.closePath();
}

export function contains(P, p) {
  let inside = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = P[i], b = P[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

export const dark = () => matchMedia("(prefers-color-scheme: dark)").matches;
export const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

// ---------- colors ----------

// Color a piece by where it sits in the source shape, so the scramble is visible.
export function placeColor(P, extent = 1.3) {
  const [x, y] = mean(P);
  const hue = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  const r = Math.min(1, Math.hypot(x, y) / extent);
  return `oklch(${dark() ? 0.62 + 0.18 * r : 0.55 + 0.25 * r} ${0.07 + 0.1 * r} ${hue})`;
}

// Distinct colors for groups (triangles), spread by the golden angle.
export function groupColor(i, alpha = 1) {
  return `oklch(${dark() ? 0.72 : 0.7} 0.13 ${(i * 137.508) % 360} / ${alpha})`;
}

// ---------- verification (same checks as the test suite) ----------

function congruent(P, Q, tol) {
  if (P.length !== Q.length) return false;
  const n = P.length;
  const sig = (R) => R.map((p, i) => {
    const a = R[(i + n - 1) % n], b = R[(i + 1) % n];
    return [Math.hypot(b[0] - p[0], b[1] - p[1]),
      Math.atan2((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]), (p[0] - a[0]) * (b[0] - p[0]) + (p[1] - a[1]) * (b[1] - p[1]))];
  });
  const s = sig(P), t = sig(Q);
  for (let k = 0; k < n; k++) {
    let ok = true;
    for (let i = 0; i < n && ok; i++) {
      if (Math.abs(s[i][0] - t[(i + k) % n][0]) > tol || Math.abs(s[i][1] - t[(i + k) % n][1]) > 1e-4) ok = false;
    }
    if (ok) return true;
  }
  return false;
}

export function verify(d, A, B) {
  const S = d.source(), T = d.subject(), k = d.scale(), size = Math.sqrt(area(A));
  const gapS = Math.abs(S.reduce((s, p) => s + area(p), 0) - area(A)) / area(A);
  const gapT = Math.abs(T.reduce((s, p) => s + area(p), 0) - area(B) * k * k) / area(A);
  let bad = 0;
  for (let i = 0; i < S.length; i++) if (!congruent(S[i], T[i], size * 1e-6)) bad++;
  return { ok: gapS < 1e-6 && gapT < 1e-6 && !bad && S.length === T.length, gap: Math.max(gapS, gapT), pieces: S.length, bad };
}

// Random simple polygon, star-shaped about the origin.
export function blob(random, n) {
  const start = random() * 2 * Math.PI;
  return normalize(Array.from({ length: n }, (_, i) => {
    const a = start + (2 * Math.PI * (i + 0.05 + 0.9 * random())) / n, r = 0.35 + 0.65 * random();
    return [r * Math.cos(a), r * Math.sin(a)];
  }));
}

// Random triangle with no angle under 25°, so it reads as a triangle, not a needle.
export function randomTriangle(random = Math.random) {
  for (;;) {
    const P = Array.from({ length: 3 }, () => [random() * 2 - 1, random() * 2 - 1]);
    const ok = P.every((p, i) => {
      const a = P[(i + 1) % 3], b = P[(i + 2) % 3];
      const u = [a[0] - p[0], a[1] - p[1]], v = [b[0] - p[0], b[1] - p[1]];
      const cos = (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v));
      return Math.acos(Math.max(-1, Math.min(1, cos))) > (25 * Math.PI) / 180;
    });
    if (ok) return normalize(P);
  }
}

// Random simple polygon with 5 to 9 corners.
export function randomPolygon(random = Math.random) {
  return blob(random, 5 + Math.floor(random() * 5));
}

