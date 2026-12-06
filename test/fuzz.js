// Usage: node test/fuzz.js [count] [seed]
// Runs equidecompose on named pairs and random pairs and reports failures.
import { equidecompose } from "../build/scissors.mjs";
import { check } from "./check.js";
import { named, blob, rng } from "./shapes.js";

const count = +(process.argv[2] || 200), seed = +(process.argv[3] || 1);
const cases = [];
const names = Object.keys(named);
for (const a of names) for (const b of names) if (a !== b) cases.push([a, b, named[a], named[b]]);
const random = rng(seed);
for (let i = 0; i < count; i++) {
  const n1 = 3 + Math.floor(random() * 8), n2 = 3 + Math.floor(random() * 8);
  cases.push([`blob#${i}a(${n1})`, `blob#${i}b(${n2})`, blob(random, n1), blob(random, n2)]);
}

let fails = 0, crashes = 0, pieces = 0, worst = 0;
const tally = {};
for (const [na, nb, A, B] of cases) {
  let r;
  try {
    r = check(equidecompose(A, B), A, B);
  } catch (e) {
    crashes++;
    tally["crash: " + e.message] = (tally["crash: " + e.message] || 0) + 1;
    if (crashes <= 3) console.log(`CRASH ${na} -> ${nb}: ${e.message}`);
    continue;
  }
  pieces += r.pieces;
  worst = Math.max(worst, r.gapS, r.gapT);
  if (!r.ok) {
    fails++;
    for (const p of r.problems) {
      const key = p.replace(/[\d.]+/g, "#");
      tally[key] = (tally[key] || 0) + 1;
    }
    if (fails <= 8) console.log(`FAIL ${na} -> ${nb}: ${r.problems.join("; ")}`);
  }
}
console.log(`\n${cases.length} cases: ${cases.length - fails - crashes} ok, ${fails} wrong, ${crashes} crashed; avg ${(pieces / cases.length).toFixed(1)} pieces; worst area gap ${(worst * 100).toFixed(4)}%`);
console.log(tally);
process.exitCode = fails || crashes ? 1 : 0;
