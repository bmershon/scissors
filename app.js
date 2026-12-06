import { equidecompose } from "./scissors.mjs";
import {
  shapes, normalize, isSimple, tween, ease, clamp, stage, path, contains,
  placeColor, groupColor, verify, blob, css, area, randomTriangle, randomPolygon,
} from "./lib.js";

const names = Object.keys(shapes);
const $ = (root, sel) => root.querySelector(sel);

// Shape menus; `random` adds shapes that are drawn fresh each time (see shapeFor).
const randoms = { "Random triangle": randomTriangle, "Random polygon": randomPolygon };
function fillSelect(select, value, random = true) {
  const list = (random ? Object.keys(randoms) : []).concat(names);
  select.innerHTML = list.map((n) => `<option${n === value ? " selected" : ""}>${n}</option>`).join("");
}
function shapeFor(name) {
  return randoms[name] ? randoms[name]() : shapes[name];
}

// Extent of a set of polygons, for fitting a view.
function extent(polys) {
  let x = 0, y = 0;
  for (const P of polys) for (const p of P) { x = Math.max(x, Math.abs(p[0])); y = Math.max(y, Math.abs(p[1])); }
  return [x || 1, y || 1];
}

const mean = (P) => [P.reduce((s, p) => s + p[0], 0) / P.length, P.reduce((s, p) => s + p[1], 0) / P.length];

// Run draw callbacks only while their section is on screen.
const loops = new Set();
function animate(section, frame) {
  const entry = { frame, visible: false };
  new IntersectionObserver(([e]) => { entry.visible = e.isIntersecting; }).observe(section);
  loops.add(entry);
}
let last = performance.now();
requestAnimationFrame(function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  for (const l of loops) if (l.visible) l.frame(dt, now / 1000);
  requestAnimationFrame(tick);
});

// Fill pieces; `seam` strokes each piece in its own color so neighbors read as one shape.
function drawPieces(ctx, polys, colors, view, { seam = false, alpha = 1 } = {}) {
  ctx.lineJoin = "round";
  ctx.globalAlpha = alpha;
  ctx.lineWidth = seam ? 1 : 0.75;
  const cut = css("--panel");
  polys.forEach((P, i) => {
    path(ctx, P, view);
    ctx.fillStyle = colors[i];
    ctx.fill();
    ctx.strokeStyle = seam ? colors[i] : cut;
    ctx.stroke();
  });
  ctx.globalAlpha = 1;
}

function outline(ctx, P, view, dash = [5, 5]) {
  ctx.save();
  ctx.setLineDash(dash);
  ctx.strokeStyle = css("--outline");
  ctx.lineWidth = 1.2;
  path(ctx, P, view);
  ctx.stroke();
  ctx.restore();
}

/* ---------- 01 morph ---------- */
{
  const el = document.getElementById("morph"), from = $(el, "[data-from]"), to = $(el, "[data-to]");
  const play = $(el, "[data-play]"), slider = $(el, "[data-t]"), readout = $(el, "[data-readout]");
  fillSelect(from, "Random triangle"); fillSelect(to, "Square");
  let d, tweens, colors, delays, T = 0, clock = 0, playing = true, A, B;
  const s = stage($(el, "canvas"), () => draw());

  let pieces, cachedFor = "";
  function build() {
    A = shapeFor(from.value); B = shapeFor(to.value);
    const t0 = performance.now();
    d = equidecompose(A, B);
    const ms = performance.now() - t0;
    pieces = d.pieces();
    colors = pieces.map((p) => placeColor(p.source));
    // Pieces on the side nearest the gap leave first.
    const xs = pieces.map((p) => mean(p.source)[0]), lo = Math.min(...xs), hi = Math.max(...xs);
    delays = xs.map((x) => (0.3 * (hi - x)) / (hi - lo || 1));
    readout.textContent = `${pieces.length} pieces · cut in ${ms.toFixed(0)} ms`;
    cachedFor = "";
    draw();
  }

  // The source sits on the left and the subject on the right; pieces travel across.
  function draw() {
    if (!d || !s.w) return;
    const { ctx, w, h } = s, [ex, ey] = extent([A, B]);
    const k = 0.86 * Math.min(w / (4 * ex), h / (2 * ey)), view = { x: w / 2, y: h / 2, k }, D = w / (4 * k);
    const key = `${w}x${h}`;
    if (key !== cachedFor) {
      const shift = (P, dx) => P.map(([x, y]) => [x + dx, y]);
      tweens = pieces.map((p) => tween(shift(p.source, -D), shift(p.subject, D)));
      cachedFor = key;
    }
    ctx.clearRect(0, 0, w, h);
    outline(ctx, A.map(([x, y]) => [x - D, y]), view);
    outline(ctx, B.map(([x, y]) => [x + D, y]), view);
    drawPieces(ctx, tweens.map((tw, i) => tw(ease(clamp((T - delays[i]) / 0.7)))), colors, view);
  }

  // Hold, morph, hold, morph back.
  const HOLD = 1.1, MOVE = 2.8, PERIOD = 2 * (HOLD + MOVE);
  animate(el, (dt) => {
    if (!playing) return;
    clock = (clock + dt) % PERIOD;
    const c = clock;
    T = c < HOLD ? 0 : c < HOLD + MOVE ? (c - HOLD) / MOVE : c < 2 * HOLD + MOVE ? 1 : 1 - (c - 2 * HOLD - MOVE) / MOVE;
    slider.value = T;
    draw();
  });
  play.onclick = () => { playing = !playing; play.textContent = playing ? "Pause" : "Play"; };
  slider.oninput = () => { playing = false; play.textContent = "Play"; T = +slider.value; draw(); };
  from.onchange = to.onchange = $(el, "[data-reroll]").onclick = () => { clock = 0; build(); };
  build();
}

/* ---------- 02 pairs ---------- */
{
  const el = document.getElementById("pairs"), from = $(el, "[data-from]"), to = $(el, "[data-to]"), readout = $(el, "[data-readout]");
  fillSelect(from, "Random polygon"); fillSelect(to, "Square");
  let pieces, colors, hover = -1, pinned = -1, A, B, views;
  const s = stage($(el, "canvas"), () => draw());

  function build() {
    A = shapeFor(from.value); B = shapeFor(to.value);
    pieces = equidecompose(A, B).sort((a, b) => area(b) - area(a)).pieces();
    colors = pieces.map((p) => placeColor(p.source));
    hover = pinned = -1;
    readout.textContent = `${pieces.length} pieces`;
    draw();
  }

  function draw() {
    if (!pieces || !s.w) return;
    const { ctx, w, h } = s, [ex, ey] = extent([A, B]);
    const k = 0.86 * Math.min(w / (4 * ex), h / (2 * ey));
    views = [{ x: w / 4, y: h / 2, k }, { x: (3 * w) / 4, y: h / 2, k }];
    ctx.clearRect(0, 0, w, h);
    const on = pinned >= 0 ? pinned : hover, fade = on >= 0 ? 0.28 : 1;
    drawPieces(ctx, pieces.map((p) => p.source), colors, views[0], { alpha: fade });
    drawPieces(ctx, pieces.map((p) => p.subject), colors, views[1], { alpha: fade });
    if (on >= 0) {
      const p = pieces[on];
      ctx.lineWidth = 2;
      ctx.strokeStyle = css("--fg");
      [[p.source, views[0]], [p.subject, views[1]]].forEach(([P, v]) => {
        path(ctx, P, v); ctx.fillStyle = colors[on]; ctx.fill(); ctx.stroke();
      });
      // A thread between the twins.
      const a = mean(p.source), b = mean(p.subject);
      ctx.save();
      ctx.setLineDash([3, 4]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(views[0].x + a[0] * k, views[0].y + a[1] * k);
      ctx.lineTo(views[1].x + b[0] * k, views[1].y + b[1] * k);
      ctx.stroke();
      ctx.restore();
    }
  }

  function pick(e) {
    const [x, y] = s.point(e);
    for (const [key, v] of [["source", views[0]], ["subject", views[1]]]) {
      const q = [(x - v.x) / v.k, (y - v.y) / v.k];
      for (let i = pieces.length - 1; i >= 0; i--) if (contains(pieces[i][key], q)) return i;
    }
    return -1;
  }
  const c = $(el, "canvas");
  c.addEventListener("pointermove", (e) => { const i = pick(e); if (i !== hover) { hover = i; draw(); } c.style.cursor = i >= 0 ? "pointer" : "default"; });
  c.addEventListener("pointerleave", () => { hover = -1; draw(); });
  c.addEventListener("click", (e) => { const i = pick(e); pinned = i === pinned ? -1 : i; draw(); });
  from.onchange = to.onchange = $(el, "[data-reroll]").onclick = build;
  build();
}

/* ---------- 03 steps ---------- */
{
  const el = document.getElementById("steps"), from = $(el, "[data-from]"), to = $(el, "[data-to]");
  const caption = $(el, "[data-caption]"), dots = $(el, "[data-dots]"), play = $(el, "[data-play]");
  fillSelect(from, "Random triangle"); fillSelect(to, "Square");
  const captions = [
    "<b>Triangulate.</b> Cut the shape into triangles.",
    "<b>Triangle → rectangle.</b> Cut each triangle at half its height and swing the two top corners down.",
    "<b>Rectangle → strip.</b> Halve or double each rectangle, then slide one part along a diagonal, so every strip is exactly as wide as the final square.",
    "<b>Stack.</b> The strips stack into a square with the shape's area.",
    "<b>The other shape does the same.</b> Its triangles become strips that stack into a square of the same size. That square gets a quarter turn, so its strips stand upright.",
    "<b>Overlay.</b> Slide the second square onto the first. Their strips cross, and so do both sets of cut lines.",
    "<b>Cut.</b> Cut along every line. Each cell lies in one piece of the first square and one piece of the second: these cells are the final pieces.",
    "<b>Unstack.</b> Now follow the second shape's steps backwards: its strips…",
    "<b>…its rectangles…</b>",
    "<b>…and its triangles.</b> Every piece has only slid and turned; none was flipped.",
  ];
  const last = captions.length - 1;
  let data, A, B, ext, at = 0, shown = 0, playing = false, wait = 0;
  const s = stage($(el, "canvas"), () => draw());

  dots.innerHTML = captions.map((_, i) => `<button aria-label="Step ${i + 1}">${i + 1}</button>`).join("");
  [...dots.children].forEach((b, i) => (b.onclick = () => go(i)));

  function build() {
    A = shapeFor(from.value); B = shapeFor(to.value);
    const d = equidecompose(A, B), pieces = d.pieces(), st = d.stages();
    const W = d.side(), gap = W * 0.08, nA = st.source.triangles.length, nB = st.subject.triangles.length;
    // Spread the strips apart: the source's lie flat (stacked in y); the subject's square has had
    // a quarter turn, so its strips stand upright (stacked in x, in reverse).
    const liftY = (P, i) => P.map(([x, y]) => [x, y + (i - (nA - 1) / 2) * gap]);
    const liftX = (P, i) => P.map(([x, y]) => [x - (i - (nB - 1) / 2) * gap, y]);
    // Every layer is a list of pieces, each with named positions in shape units, plus colors.
    data = {
      tri: { col: st.source.triangles.map((_, i) => groupColor(i)), at: st.source.triangles.map((t) => ({ tri: t })) },
      rect: { col: st.source.rectangles.map((r) => groupColor(r.triangle)), at: st.source.rectangles.map((r) => ({ tri: r.steps[0], rect: r.steps[1] })) },
      strip: {
        col: st.source.strips.map((r) => groupColor(r.triangle)),
        at: st.source.strips.map((r) => ({ rect: r.steps[1], lifted: liftY(r.steps[3], r.triangle), square: r.steps[3] })),
      },
      other: {
        col: st.subject.strips.map((r) => groupColor(r.triangle + 3)),
        at: st.subject.strips.map((r) => ({ tri: r.steps[0], square: r.steps[3] })),
      },
      // Final pieces wear both parents' colors: the first square's, washed with the second's.
      final: {
        col: pieces.map((p) => groupColor(p.triangles[0])),
        over: pieces.map((p) => groupColor(p.triangles[1] + 3)),
        at: pieces.map((p) => {
          // Exploded view of the cut square: every cell pushed out from the middle, so the cells read as pieces.
          const c = mean(p.steps[4]);
          return {
            square: p.steps[4],
            exploded: p.steps[4].map(([x, y]) => [x + c[0] * 0.22, y + c[1] * 0.22]),
            lifted: liftX(p.steps[4], p.triangles[1]), rect: p.steps[6], tri: p.steps[7],
          };
        }),
      },
    };
    const xs = (list) => extent(list)[0];
    ext = {
      left: Math.max(xs(st.source.triangles), xs(data.rect.at.map((a) => a.rect)), xs(data.strip.at.map((a) => a.lifted))),
      mid: xs(data.final.at.map((a) => a.exploded)),
      right: Math.max(xs(data.other.at.map((a) => a.tri)), xs(data.final.at.map((a) => a.lifted)), xs(data.final.at.map((a) => a.rect))),
      y: extent([...data.strip.at.map((a) => a.lifted), ...data.final.at.map((a) => a.lifted), ...data.rect.at.map((a) => a.rect), A, B])[1],
    };
    draw();
  }

  // What each step shows: layers of [layer, from, to, slotFrom, slotTo, alpha]. Slots: -1 left
  // (source), 0 middle (square), 1 right (subject). At rest on step i the "to" positions are shown;
  // moving into step i, pieces travel from "from" to "to". Each step's new cuts appear first.
  // The second square is drawn see-through while it lies on the first.
  const plan = [
    [["tri", "tri", "tri", -1, -1]],
    [["rect", "tri", "rect", -1, -1]],
    [["strip", "rect", "lifted", -1, -1]],
    [["strip", "lifted", "square", -1, 0]],
    [["strip", "square", "square", 0, 0], ["other", "tri", "square", 1, 1]],
    [["strip", "square", "square", 0, 0], ["other", "square", "square", 1, 0, 0.5]],
    [["final", "square", "exploded", 0, 0]],
    [["final", "exploded", "lifted", 0, 1]],
    [["final", "lifted", "rect", 1, 1]],
    [["final", "rect", "tri", 1, 1]],
  ];

  function go(i) {
    at = Math.max(0, Math.min(last, i));
    caption.innerHTML = captions[at];
    [...dots.children].forEach((b, j) => b.setAttribute("aria-current", j === at));
  }

  function draw() {
    if (!data || !s.w) return;
    const { ctx, w, h } = s;
    const k = 0.9 * Math.min(w / (6 * Math.max(ext.left, ext.mid, ext.right)), h / (2 * ext.y));
    const view = { x: w / 2, y: h / 2, k }, D = w / (3 * k);
    const place = (P, slot) => (slot ? P.map(([x, y]) => [x + slot * D, y]) : P);
    ctx.clearRect(0, 0, w, h);
    outline(ctx, place(A, -1), view);
    outline(ctx, place(B, 1), view);
    // Moving into step i = ceil(shown): progress f. At rest, f = 1 on step `at`.
    const i = Math.ceil(shown - 1e-9), f = i === 0 ? 1 : ease(1 - (i - shown));
    for (const [name, a, b, sa, sb, alpha = 1] of plan[i]) {
      const L = data[name];
      const polys = L.at.map((p) => (f >= 1 ? place(p[b], sb) : tween(place(p[a], sa), place(p[b], sb))(f)));
      drawPieces(ctx, polys, L.col, view, { alpha });
      if (L.over) drawPieces(ctx, polys, L.over, view, { alpha: 0.5 });
    }
  }

  animate(el, (dt) => {
    if (playing && Math.abs(shown - at) < 1e-3) {
      wait += dt;
      if (wait > 1.8) {
        wait = 0;
        if (at < last) go(at + 1);
        else { playing = false; play.textContent = "Replay"; }
      }
    }
    if (shown !== at) {
      const step = dt / 1.4;
      // Going back, or jumping ahead several steps: land just before the target, then animate in.
      if (at < shown || at - shown > 1) shown = Math.max(0, at - 1);
      shown = Math.min(at, shown + step);
      draw();
    }
  });
  $(el, "[data-prev]").onclick = () => { playing = false; play.textContent = "Play"; go(at - 1); };
  $(el, "[data-next]").onclick = () => { playing = false; play.textContent = "Play"; go(at + 1); };
  play.onclick = () => {
    if (play.textContent === "Replay") { shown = 0; go(0); }
    playing = !playing;
    play.textContent = playing ? "Pause" : "Play";
  };
  from.onchange = to.onchange = $(el, "[data-reroll]").onclick = () => { shown = at === 0 ? 0 : at - 1; build(); };
  go(0);
  build();
}

/* ---------- 04 drag ---------- */
{
  const el = document.getElementById("drag"), to = $(el, "[data-to]"), readout = $(el, "[data-readout]");
  fillSelect(to, "Square", false);
  const start = () => normalize([[-0.9, 0.55], [0.15, 0.7], [0.95, 0.35], [0.7, -0.45], [-0.05, -0.95], [-0.75, -0.35]]);
  let P = start(), pieces, colors, views, grab = -1, B, dirty = true;
  const s = stage($(el, "canvas"), () => draw());

  function build() {
    B = shapes[to.value];
    const t0 = performance.now(), d = equidecompose(P, B);
    pieces = d.pieces();
    colors = pieces.map((p) => placeColor(p.source));
    readout.textContent = `${pieces.length} pieces · ${(performance.now() - t0).toFixed(1)} ms`;
    dirty = false;
  }

  function draw() {
    if (!s.w) return;
    if (dirty) build();
    const { ctx, w, h } = s, k = 0.8 * Math.min(w / 4, h / 2) / 1.1;
    views = [{ x: w / 4, y: h / 2, k }, { x: (3 * w) / 4, y: h / 2, k }];
    ctx.clearRect(0, 0, w, h);
    drawPieces(ctx, pieces.map((p) => p.source), colors, views[0]);
    drawPieces(ctx, pieces.map((p) => p.subject), colors, views[1]);
    P.forEach(([x, y], i) => {
      ctx.beginPath();
      ctx.arc(views[0].x + x * k, views[0].y + y * k, i === grab ? 9 : 7, 0, 2 * Math.PI);
      ctx.fillStyle = css("--panel");
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = css("--accent");
      ctx.stroke();
    });
  }

  const c = $(el, "canvas");
  const near = (e) => {
    const [x, y] = s.point(e), v = views[0], r = e.pointerType === "mouse" ? 12 : 22;
    return P.findIndex(([px, py]) => Math.hypot(v.x + px * v.k - x, v.y + py * v.k - y) < r);
  };
  c.addEventListener("pointerdown", (e) => { grab = near(e); if (grab >= 0) { c.setPointerCapture(e.pointerId); draw(); } });
  c.addEventListener("pointermove", (e) => {
    if (grab < 0) { c.style.cursor = near(e) >= 0 ? "grab" : "default"; return; }
    const [x, y] = s.point(e), v = views[0];
    const next = P.slice();
    next[grab] = [Math.max(-1.35, Math.min(1.35, (x - v.x) / v.k)), Math.max(-1.35, Math.min(1.35, (y - v.y) / v.k))];
    if (isSimple(next)) { P = next; dirty = true; draw(); }
  });
  c.addEventListener("pointerup", () => { grab = -1; draw(); });
  $(el, "[data-reset]").onclick = () => { P = start(); dirty = true; draw(); };
  to.onchange = () => { dirty = true; draw(); };
}

/* ---------- 05 draw ---------- */
{
  const el = document.getElementById("draw"), to = $(el, "[data-to]"), hint = $(el, "[data-hint]"), readout = $(el, "[data-readout]");
  fillSelect(to, "Circle", false);
  let pts = [], closed = false, cursor = null, tweens, colors, T = 0, clock = 0, views;
  const s = stage($(el, "canvas"), () => draw());
  const say = () => {
    hint.textContent = closed ? "" : pts.length < 3 ? "Click on the left to place corners." : `${pts.length} corners. Click the first corner or press Enter to close.`;
  };

  function layout() {
    const { w, h } = s, k = 0.8 * Math.min(w / 4, h / 2);
    views = [{ x: w / 4, y: h / 2, k }, { x: (3 * w) / 4, y: h / 2, k }];
  }

  function close() {
    if (pts.length < 3 || !isSimple(pts)) { hint.textContent = "That shape crosses itself. Clear and try again."; return; }
    closed = true;
    const B = shapes[to.value].map(([x, y]) => [x, y]);
    const d = equidecompose(pts, B), pieces = d.pieces();
    // Subject pieces sit around the target's centroid (the origin); move them to the right panel.
    const [L, R] = views, toScreen = (P, v) => P.map(([x, y]) => [v.x + x * v.k, v.y + y * v.k]);
    tweens = pieces.map((p) => tween(toScreen(p.source, L), toScreen(p.subject, R)));
    colors = pieces.map((p) => placeColor(p.source.map(([x, y]) => [x - mean(pts)[0], y - mean(pts)[1]])));
    readout.textContent = `${pieces.length} pieces`;
    clock = 0;
    say();
  }

  function draw() {
    if (!s.w) return;
    layout();
    const { ctx, w, h } = s, [L] = views;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = css("--line");
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(w / 2, 16); ctx.lineTo(w / 2, h - 16); ctx.stroke();
    if (closed && tweens) {
      drawPieces(ctx, tweens.map((tw) => tw(ease(T))), colors, { x: 0, y: 0, k: 1 });
      return;
    }
    outline(ctx, shapes[to.value], views[1], [4, 6]);
    if (!pts.length) return;
    ctx.strokeStyle = css("--accent");
    ctx.lineWidth = 2;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(L.x + x * L.k, L.y + y * L.k) : ctx.moveTo(L.x + x * L.k, L.y + y * L.k)));
    if (cursor) ctx.lineTo(cursor[0], cursor[1]);
    ctx.stroke();
    pts.forEach(([x, y], i) => {
      ctx.beginPath();
      ctx.arc(L.x + x * L.k, L.y + y * L.k, i === 0 && pts.length > 2 ? 8 : 4, 0, 2 * Math.PI);
      ctx.fillStyle = i === 0 ? css("--accent") : css("--fg");
      ctx.fill();
    });
  }

  const c = $(el, "canvas");
  c.tabIndex = 0;
  c.addEventListener("pointerdown", (e) => {
    if (closed) return;
    const [x, y] = s.point(e), L = views[0];
    if (x > s.w / 2 - 6) return;
    if (pts.length > 2 && Math.hypot(L.x + pts[0][0] * L.k - x, L.y + pts[0][1] * L.k - y) < 14) { close(); draw(); return; }
    const p = [(x - L.x) / L.k, (y - L.y) / L.k];
    // Refuse a corner whose new edge would cross an earlier one.
    const next = pts.concat([p]);
    const open = !crossesOpen(next);
    if (open) pts = next;
    else hint.textContent = "That edge would cross another one.";
    if (open) say();
    draw();
  });
  function crossesOpen(Q) {
    const n = Q.length, a = Q[n - 2], b = Q[n - 1];
    const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
    for (let i = 0; i < n - 3; i++) {
      const c1 = Q[i], d1 = Q[i + 1];
      if (o(a, b, c1) * o(a, b, d1) < 0 && o(c1, d1, a) * o(c1, d1, b) < 0) return true;
    }
    return false;
  }
  c.addEventListener("pointermove", (e) => { if (!closed && pts.length) { cursor = s.point(e); if (cursor[0] > s.w / 2) cursor = null; draw(); } });
  c.addEventListener("keydown", (e) => { if (e.key === "Enter" && !closed) { close(); draw(); } });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !closed && pts.length > 2 && el.contains(document.activeElement)) { close(); draw(); }
  });
  $(el, "[data-clear]").onclick = () => { pts = []; closed = false; tweens = null; cursor = null; readout.textContent = ""; say(); draw(); };
  to.onchange = () => { if (closed) { closed = false; close(); } draw(); };

  // Starter shape so the section is alive before anyone draws.
  pts = [[-0.95, 0.5], [-0.55, -0.75], [-0.15, -0.2], [0.35, -0.9], [0.75, 0.15], [0.1, 0.75]].map(([x, y]) => [x * 0.95, y * 0.95]);
  const HOLD = 1, MOVE = 2.6, PERIOD = 2 * (HOLD + MOVE);
  let started = false;
  animate(el, (dt) => {
    if (!started && s.w) { started = true; layout(); close(); }
    if (!closed) return;
    clock = (clock + dt) % PERIOD;
    T = clock < HOLD ? 0 : clock < HOLD + MOVE ? (clock - HOLD) / MOVE : clock < 2 * HOLD + MOVE ? 1 : 1 - (clock - 2 * HOLD - MOVE) / MOVE;
    draw();
  });
  say();
}

/* ---------- 06 check ---------- */
{
  const el = document.getElementById("check"), run = $(el, "[data-run]"), thumbs = $(el, "[data-thumbs]"), readout = $(el, "[data-readout]");
  const out = (k) => $(el, `[data-${k}]`);
  let n = 0, ok = 0, worst = 0, total = 0, busy = false;

  function thumb(d, r) {
    const c = document.createElement("canvas");
    thumbs.prepend(c);
    while (thumbs.children.length > 24) thumbs.lastChild.remove();
    const dpr = devicePixelRatio || 1, w = c.getBoundingClientRect().width || 220, h = w / 2;
    c.width = w * dpr;
    c.height = h * dpr;
    const ctx = c.getContext("2d");
    ctx.scale(dpr, dpr);
    // The pair side by side: the random source on the left, the random subject on the right.
    const pieces = d.pieces(), colors = pieces.map((p) => placeColor(p.source)), k = h / 2.7;
    drawPieces(ctx, pieces.map((p) => p.source), colors, { x: w / 4, y: h / 2, k });
    drawPieces(ctx, pieces.map((p) => p.subject), colors, { x: (3 * w) / 4, y: h / 2, k });
    ctx.font = "600 13px ui-monospace, monospace";
    ctx.fillStyle = r.ok ? css("--good") : css("--bad");
    ctx.fillText(r.ok ? "✓" : "✗", 6, 16);
  }

  run.onclick = () => {
    if (busy) return;
    busy = true;
    run.disabled = true;
    let left = 300;
    const t0 = performance.now();
    (function batch() {
      for (let i = 0; i < 6 && left > 0; i++, left--) {
        const A = blob(Math.random, 3 + Math.floor(Math.random() * 10)), B = blob(Math.random, 3 + Math.floor(Math.random() * 10));
        const d = equidecompose(A, B), r = verify(d, A, B);
        n++; total += r.pieces; worst = Math.max(worst, r.gap);
        if (r.ok) ok++;
        if (i === 0) thumb(d, r);
      }
      out("n").textContent = n;
      out("ok").textContent = ok;
      out("ok").className = ok === n ? "good" : "bad";
      out("gap").textContent = worst.toExponential(1);
      out("avg").textContent = (total / n).toFixed(0);
      if (left > 0) requestAnimationFrame(batch);
      else {
        busy = false;
        run.disabled = false;
        readout.textContent = `last run: 300 pairs in ${((performance.now() - t0) / 1000).toFixed(1)} s`;
      }
    })();
  };
}
