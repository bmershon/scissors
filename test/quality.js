// Usage: node test/quality.js
// Piece-shape report over every pair of the example shapes: how many pieces,
// how many are slivers, and how stretched the typical piece is.
import { equidecompose } from "../build/scissors.mjs";
import { shapes } from "../docs/lib.js";

// How stretched a piece is: its longest side squared over its area
// (a square scores 1, an equilateral triangle 2.3; above 10 we call it a sliver).
function stretch(P) {
  let a = 0, longest = 0;
  for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[(i + 1) % P.length];
    a += p[0] * q[1] - q[0] * p[1];
    longest = Math.max(longest, Math.hypot(q[0] - p[0], q[1] - p[1]));
  }
  return (longest * longest) / Math.abs(a);
}

const names = Object.keys(shapes);
let pieces = 0, slivers = 0, pairs = 0, worstCount = 0, worstPair = "";
const all = [];
for (const a of names) for (const b of names) {
  if (a === b) continue;
  const d = equidecompose(shapes[a], shapes[b]), S = d.source();
  pairs++;
  pieces += S.length;
  if (S.length > worstCount) { worstCount = S.length; worstPair = `${a}->${b}`; }
  for (const P of S) { const s = stretch(P); all.push(s); if (s > 10) slivers++; }
}
all.sort((x, y) => x - y);
const q = (f) => all[Math.floor(f * (all.length - 1))].toFixed(1);
console.log(`pairs ${pairs} · pieces/pair ${(pieces / pairs).toFixed(0)} · slivers ${((100 * slivers) / pieces).toFixed(1)}% · stretch median ${q(0.5)} p90 ${q(0.9)} · most pieces ${worstCount} (${worstPair})`);
