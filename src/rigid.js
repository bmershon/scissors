// Rigid motions of the plane (rotation + translation, no reflection),
// stored as [c, s, x, y]: p -> [c*px - s*py + x, s*px + c*py + y].
// Each piece carries one of these instead of a replayed history, so
// round-off cannot accumulate through a chain of undo steps.

export const identity = [1, 0, 0, 0];

export function apply(T, p) {
  return [T[0] * p[0] - T[1] * p[1] + T[2], T[1] * p[0] + T[0] * p[1] + T[3]];
}

export function applyAll(T, P) {
  return P.map((p) => apply(T, p));
}

// compose(A, B) applies B first, then A.
export function compose(A, B) {
  const t = apply(A, [B[2], B[3]]);
  return [A[0] * B[0] - A[1] * B[1], A[1] * B[0] + A[0] * B[1], t[0], t[1]];
}

export function inverse(T) {
  const [c, s, x, y] = T;
  return [c, -s, -(c * x + s * y), -(-s * x + c * y)];
}

export function translation(dx, dy) {
  return [1, 0, dx, dy];
}

// Rotation by angle (radians, counterclockwise) about a pivot.
export function rotation(angle, pivot = [0, 0]) {
  // Snap the cosine and sine of right angles so half turns stay exact.
  let c = Math.cos(angle), s = Math.sin(angle);
  const q = angle / (Math.PI / 2);
  if (Math.abs(q - Math.round(q)) < 1e-12) {
    const k = ((Math.round(q) % 4) + 4) % 4;
    c = [1, 0, -1, 0][k];
    s = [0, 1, 0, -1][k];
  }
  const [px, py] = pivot;
  return [c, s, px - c * px + s * py, py - s * px - c * py];
}

export function angle(T) {
  return Math.atan2(T[1], T[0]);
}
