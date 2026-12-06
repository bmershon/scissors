# scissors

*Developed by Brooks Mershon and Joy Patel for [Chris Tralie's](http://ctralie.com) Digital 3D Geometry (MATH 290) course at Duke University, spring 2016. Rebuilt in 2026.*

**▶ [Interactive examples](https://bmershon.github.io/scissors/docs/)**

[![A star cut into pieces that rearrange into a heart](img/teaser.png)](https://bmershon.github.io/scissors/docs/)

The *scissors* module implements the *[equidecomposition](http://www.ctralie.com/Teaching/COMPSCI290/Lectures/Intro/)* of one [simple polygon](https://en.wikipedia.org/wiki/Simple_polygon) into another simple polygon of equal area. It cuts the first polygon into pieces that rearrange into the second by sliding and turning alone, with no flipping. This is also known as scissors congruence, and the Wallace–Bolyai–Gerwien theorem says it is always possible.

## How it works

The construction follows Tralie's notes:

1. Triangulate both polygons (with [earcut](https://github.com/mapbox/earcut)).
2. Cut each triangle at half its height and swing the two top corners down to make a rectangle.
3. Halve or double each rectangle, then slide one part along a diagonal (the "escalator"), so every strip is exactly as wide as the final square.
4. Stack the strips into a square with the polygon's area.
5. Do the same for the other polygon, give its square a quarter turn so its strips run across the first square's, lay one on the other, and cut along both sets of lines.

Every overlap is one piece. Run backwards through the first polygon's steps, it lands in the first polygon. Run backwards through the second's, it lands in the second.

### What changed in 2026

The 2016 code lost pieces to floating-point round-off (issues #32, #38, #42). It replayed a long history of transforms for every piece, and it relied on cut points landing exactly on shared vertices. On a test of 290 shape pairs, only 9 came out right and 46 crashed.

The construction is the same; the bookkeeping is new:

- Each triangle is first moved into its own frame, with its longest side on the x-axis. Every later cut is then horizontal, vertical, or the one escalator diagonal.
- Each piece carries one rigid motion (a rotation and a translation) instead of a history to replay.
- Both squares are the same axis-aligned square, so no alignment step is needed. The second gets an exact quarter turn so the two sets of strips cross, which turns what used to be long slivers into chunky cells.
- Triangulation is earcut followed by edge flips to a constrained Delaunay triangulation, which avoids needle-thin triangles.
- Pieces are clipped against each other with a tolerance scaled to the shape, and slivers of pure round-off are dropped.

The test suite checks thousands of random and hand-picked pairs, including tiny, huge, needle-thin and 200-sided polygons. In every case the pieces cover both polygons with no gaps or overlaps, and each pair of matching pieces is congruent.

## Usage

```js
import { equidecompose } from "scissors";

const square = [[0, 0], [200, 0], [200, 200], [0, 200]];
const triangle = [[0, 0], [300, 0], [120, 220]];

const d = equidecompose(square, triangle);
d.source();  // pieces placed in the square
d.subject(); // the same pieces, in the same order, placed in the triangle
```

In a browser without a bundler, load *build/scissors.js*, which defines a global `scissors`.

## API Reference

<a name="equidecompose" href="#equidecompose">#</a> scissors.<b>equidecompose</b>(<i>source</i>, <i>subject</i>)

Creates a *decomposition* of the simple polygon **source** into the simple polygon **subject**. Polygons are arrays of `[x, y]` points in either winding order, and they are triangulated with earcut.

If the two polygons have different areas, the subject is scaled about its centroid to match the source's area (see *decomposition*.scale()).

<a name="equidecompose_mesh" href="#equidecompose_mesh">#</a> scissors.<b>equidecomposeMesh</b>(<i>source</i>, <i>subject</i>)

The same, for shapes already given as lists of triangles.

<a name="triangulate" href="#triangulate">#</a> scissors.<b>triangulate</b>(<i>polygon</i>)

The earcut triangulation used by equidecompose, as a list of counterclockwise triangles.

#### *Decomposition*

<a name="decomposition_source" href="#decomposition_source">#</a> <i>decomposition</i>.<b>source</b>()

Returns the pieces placed in the source polygon, as arrays of positions. The *i*-th source piece corresponds to the *i*-th subject piece.

<a name="decomposition_subject" href="#decomposition_subject">#</a> <i>decomposition</i>.<b>subject</b>()

Returns the same pieces placed in the subject polygon (scaled to the source's area).

<a name="decomposition_scale" href="#decomposition_scale">#</a> <i>decomposition</i>.<b>scale</b>()

Returns the factor the subject was scaled by, about its centroid.

<a name="decomposition_sort" href="#decomposition_sort">#</a> <i>decomposition</i>.<b>sort</b>(<i>comparator</i>)

Reorders the pieces by comparing their source positions with **comparator**, keeping every source piece paired with its subject piece. Returns the decomposition.

```js
// Largest pieces first.
d.sort((a, b) => Math.abs(d3.polygonArea(b)) - Math.abs(d3.polygonArea(a)));
```

<a name="decomposition_pieces" href="#decomposition_pieces">#</a> <i>decomposition</i>.<b>pieces</b>()

Returns everything known about each piece, for drawing and animation:

- `source`, `subject`: the piece's position in each polygon.
- `square`: its position in the common square [0, side] × [0, side].
- `motion`: the rigid motion `[cos, sin, dx, dy]` that maps the source piece onto the subject piece (`p → [cos·x − sin·y + dx, sin·x + cos·y + dy]`), and `angle`, its rotation in radians.
- `triangles`: indices of the source and subject triangles the piece came from.
- `steps`: its position after each stage. These are the source triangle, rectangle, strip and square, then the subject square, strip, rectangle and triangle. The rectangle and strip stages are drawn over their triangle, and each square is centered on its polygon's centroid.

<a name="decomposition_stages" href="#decomposition_stages">#</a> <i>decomposition</i>.<b>stages</b>()

The cuts made so far at each stage, for drawing the construction step by step. Returns `{ source, subject }`, each `{ triangles, rectangles, strips }`. `rectangles` are the pieces after each triangle is cut into a rectangle, with `steps` for the triangle and rectangle stages. `strips` are the pieces after the strip stage, with `steps` for the triangle, rectangle, strip and square stages. Each also records the index of the `triangle` it came from.

<a name="decomposition_side" href="#decomposition_side">#</a> <i>decomposition</i>.<b>side</b>()

The side of the common square.

<a name="decomposition_triangles" href="#decomposition_triangles">#</a> <i>decomposition</i>.<b>triangles</b>()

The two triangulations, as `{ source, subject }` (the subject already scaled).

## Development

```
npm install
npm test          # builds, then runs the test suite
node test/fuzz.js 500 7   # 500 random pairs with seed 7, plus every pair of named shapes
node test/quality.js     # how many pieces, and how many are slivers, over every pair of example shapes
npm run site      # builds and serves the examples at http://localhost:8000
```

*build/scissors.mjs* is an ES module, *build/scissors.js* defines the global `scissors`, and *build/scissors.min.js* is the minified global build. The examples in *docs/* are published with GitHub Pages (from `master`) at https://bmershon.github.io/scissors/docs/; the top-level *index.html* redirects there.
