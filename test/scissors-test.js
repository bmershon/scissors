import test from "node:test";
import assert from "node:assert/strict";
import { polygonArea } from "d3-polygon";
import { equidecompose, equidecomposeMesh, triangulate } from "../build/scissors.mjs";
import { check } from "./check.js";
import { named, blob, rng, regular, star, rect } from "./shapes.js";

const ok = (A, B, d = equidecompose(A, B)) => {
  const r = check(d, A, B);
  assert.ok(r.ok, r.problems.join("; "));
  return d;
};
const S = (P, k, dx = 0, dy = 0) => P.map(([x, y]) => [x * k + dx, y * k + dy]);

test("every pair of named shapes dissects cleanly", () => {
  for (const a in named) for (const b in named) ok(named[a], named[b]);
});

test("random simple polygons dissect cleanly", () => {
  const random = rng(42);
  for (let i = 0; i < 150; i++) {
    ok(blob(random, 3 + Math.floor(random() * 10)), blob(random, 3 + Math.floor(random() * 10)));
  }
});

test("hard inputs: tiny, huge, many sides, needles, combs, collinear vertices", () => {
  ok(S(named.square, 1e-6), S(star(5), 1e-6));
  ok(S(regular(6), 1e7, 3e8, -2e8), S(named.triangle, 1e7));
  ok(regular(200), named.square);
  ok([[0, 0], [1000, 0], [1000, 0.5]], named.square);
  ok(rect(1000, 1), star(7));
  ok([[0, 0], [50, 0], [100, 0], [100, 100], [50, 100], [0, 100]], named.triangle);
  ok([[0,0],[100,0],[100,10],[90,10],[90,100],[80,100],[80,10],[60,10],[60,100],[50,100],[50,10],[30,10],[30,100],[20,100],[20,10],[0,10]], star(12, 100, 80));
});

test("winding order of the input does not matter", () => {
  ok(named.arrow.slice().reverse(), named["five-point star"]);
  ok(named.arrow, named["five-point star"].slice().reverse());
});

test("subject of a different area is scaled about its centroid", () => {
  const d = ok(named.square, S(named.hexagon, 3));
  const k = Math.sqrt(Math.abs(polygonArea(named.square) / polygonArea(S(named.hexagon, 3))));
  assert.ok(Math.abs(d.scale() - k) < 1e-12);
});

test("every stage of every piece is the same piece moved rigidly", () => {
  const d = equidecompose(named["five-point star"], named.pentagon);
  for (const p of d.pieces()) {
    assert.equal(p.steps.length, 8);
    for (const step of p.steps) {
      for (let i = 0; i < step.length; i++) {
        const a = p.source[i], b = p.source[(i + 1) % step.length];
        const c = step[i], e = step[(i + 1) % step.length];
        assert.ok(Math.abs(Math.hypot(b[0] - a[0], b[1] - a[1]) - Math.hypot(e[0] - c[0], e[1] - c[1])) < 1e-9);
      }
    }
    // The stored motion maps the source piece onto the subject piece.
    const [c, s, x, y] = p.motion;
    p.source.forEach((v, i) => {
      assert.ok(Math.hypot(c * v[0] - s * v[1] + x - p.subject[i][0], s * v[0] + c * v[1] + y - p.subject[i][1]) < 1e-9);
    });
  }
});

test("sort keeps source and subject pieces paired", () => {
  const d = equidecompose(named.hexagon, named.triangle);
  const before = new Map(d.pieces().map((p) => [JSON.stringify(p.source), JSON.stringify(p.subject)]));
  d.sort((a, b) => Math.abs(polygonArea(b)) - Math.abs(polygonArea(a)));
  const areas = d.source().map((p) => Math.abs(polygonArea(p)));
  for (let i = 1; i < areas.length; i++) assert.ok(areas[i - 1] >= areas[i]);
  d.source().forEach((p, i) => assert.equal(before.get(JSON.stringify(p)), JSON.stringify(d.subject()[i])));
  ok(named.hexagon, named.triangle, d);
});

test("equidecomposeMesh takes triangles", () => {
  ok(named.arrow, named.nonagon, equidecomposeMesh(triangulate(named.arrow), triangulate(named.nonagon)));
});

test("shapes with no area are rejected", () => {
  assert.throws(() => equidecompose([[0, 0], [1, 1], [2, 2]], named.square), /area/);
});
