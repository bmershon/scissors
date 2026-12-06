// node_modules/earcut/src/earcut.js
var steiners = /* @__PURE__ */ new Set();
var filteredOut = false;
function earcut(data, holeIndices, dim = 2) {
  const hasHoles = holeIndices && holeIndices.length;
  const outerLen = hasHoles ? holeIndices[0] * dim : data.length;
  if (steiners.size) steiners.clear();
  let outerNode = linkedList(data, 0, outerLen, dim, true);
  const triangles = [];
  if (!outerNode || outerNode.next === outerNode.prev) return triangles;
  let minX = 0, minY = 0, invSize = 0;
  if (hasHoles) outerNode = eliminateHoles(data, holeIndices, outerNode, dim);
  if (data.length > 80 * dim) {
    minX = data[0];
    minY = data[1];
    let maxX = minX;
    let maxY = minY;
    for (let i = dim; i < outerLen; i += dim) {
      const x = data[i];
      const y = data[i + 1];
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
    invSize = Math.max(maxX - minX, maxY - minY);
    invSize = invSize !== 0 ? 32767 / invSize : 0;
  }
  earcutLinked(outerNode, triangles, minX, minY, invSize);
  return triangles;
}
function linkedList(data, start, end, dim, clockwise) {
  let last = null;
  if (clockwise === signedArea(data, start, end, dim) > 0) {
    for (let i = start; i < end; i += dim) last = insertNode(i / dim | 0, data[i], data[i + 1], last);
  } else {
    for (let i = end - dim; i >= start; i -= dim) last = insertNode(i / dim | 0, data[i], data[i + 1], last);
  }
  if (last && equals(last, last.next)) {
    removeNode(last);
    last = last.next;
  }
  return last;
}
function filterPoints(start, end = start) {
  const full = end === start;
  let p = start, again;
  do {
    again = false;
    if (p !== p.next && (steiners.size === 0 || !steiners.has(p)) && (equals(p, p.next) || area(p.prev, p, p.next) === 0)) {
      if (full || p === end) end = p.prev;
      filteredOut = true;
      removeNode(p);
      p = p.prev;
      again = true;
    } else if (full || p !== end) {
      p = p.next;
      again = !full;
    }
  } while (again || p !== end);
  return end;
}
function earcutLinked(ear, triangles, minX, minY, invSize) {
  if (invSize) indexCurve(ear, minX, minY, invSize);
  let stop = ear, cured = false;
  while (ear.prev !== ear.next) {
    const prev = ear.prev;
    const next = ear.next;
    if (area(prev, ear, next) < 0 && (invSize ? isEarHashed(ear, minX, minY, invSize) : isEar(ear))) {
      triangles.push(prev.i, ear.i, next.i);
      removeNode(ear);
      ear = next;
      stop = next;
      continue;
    }
    ear = next;
    if (ear === stop) {
      filteredOut = false;
      ear = filterPoints(ear);
      if (filteredOut) {
        stop = ear;
        continue;
      }
      if (!cured) {
        ear = cureLocalIntersections(ear, triangles);
        stop = ear;
        cured = true;
        continue;
      }
      splitEarcut(ear, triangles, minX, minY, invSize);
      break;
    }
  }
}
function isEar(ear) {
  const a = ear.prev, b = ear, c = ear.next, ax = a.x, bx = b.x, cx = c.x, ay = a.y, by = b.y, cy = c.y, x0 = Math.min(ax, bx, cx), y0 = Math.min(ay, by, cy), x1 = Math.max(ax, bx, cx), y1 = Math.max(ay, by, cy);
  let p = c.next;
  while (p !== a) {
    if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1 && !(ax === p.x && ay === p.y) && pointInTriangle(ax, ay, bx, by, cx, cy, p.x, p.y) && area(p.prev, p, p.next) >= 0) return false;
    p = p.next;
  }
  return true;
}
function isEarHashed(ear, minX, minY, invSize) {
  const a = ear.prev, b = ear, c = ear.next, ax = a.x, bx = b.x, cx = c.x, ay = a.y, by = b.y, cy = c.y, x0 = Math.min(ax, bx, cx), y0 = Math.min(ay, by, cy), x1 = Math.max(ax, bx, cx), y1 = Math.max(ay, by, cy), minZ = zOrder(x0, y0, minX, minY, invSize), maxZ = zOrder(x1, y1, minX, minY, invSize);
  let p = ear.prevZ;
  while (p && p.z >= minZ) {
    if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1 && p !== c && !(ax === p.x && ay === p.y) && pointInTriangle(ax, ay, bx, by, cx, cy, p.x, p.y) && area(p.prev, p, p.next) >= 0) return false;
    p = p.prevZ;
  }
  let n = ear.nextZ;
  while (n && n.z <= maxZ) {
    if (n.x >= x0 && n.x <= x1 && n.y >= y0 && n.y <= y1 && n !== c && !(ax === n.x && ay === n.y) && pointInTriangle(ax, ay, bx, by, cx, cy, n.x, n.y) && area(n.prev, n, n.next) >= 0) return false;
    n = n.nextZ;
  }
  return true;
}
function cureLocalIntersections(start, triangles) {
  let p = start;
  let cured = false;
  do {
    const a = p.prev, b = p.next.next;
    if (intersects(a, p, p.next, b, false) && locallyInside(a, b) && locallyInside(b, a)) {
      triangles.push(a.i, p.i, b.i);
      removeNode(p);
      removeNode(p.next);
      p = start = b;
      cured = true;
    }
    p = p.next;
  } while (p !== start);
  return cured ? filterPoints(p) : p;
}
function splitEarcut(start, triangles, minX, minY, invSize) {
  let a = start;
  do {
    let b = a.next.next;
    while (b !== a.prev) {
      if (a.i !== b.i && isValidDiagonal(a, b)) {
        let c = splitPolygon(a, b);
        a = filterPoints(a, a.next);
        c = filterPoints(c, c.next);
        earcutLinked(a, triangles, minX, minY, invSize);
        earcutLinked(c, triangles, minX, minY, invSize);
        return;
      }
      b = b.next;
    }
    a = a.next;
  } while (a !== start);
}
var indexActive = false;
function eliminateHoles(data, holeIndices, outerNode, dim) {
  const queue = [];
  for (let i = 0, len = holeIndices.length; i < len; i++) {
    const start = holeIndices[i] * dim;
    const end = i < len - 1 ? holeIndices[i + 1] * dim : data.length;
    const list = (
      /** @type {Node} */
      linkedList(data, start, end, dim, false)
    );
    if (list === list.next) steiners.add(list);
    queue.push(getLeftmost(list));
  }
  queue.sort(compareXYSlope);
  buildBlockIndex(data.length / dim, holeIndices.length);
  indexSegment(outerNode, outerNode);
  indexActive = true;
  for (let i = 0; i < queue.length; i++) {
    outerNode = eliminateHole(queue[i], outerNode);
  }
  indexActive = false;
  return filterPoints(outerNode);
}
function compareXYSlope(a, b) {
  return a.x - b.x || a.y - b.y || (a.next.y - a.y) / (a.next.x - a.x) - (b.next.y - b.y) / (b.next.x - b.x);
}
function eliminateHole(hole, outerNode) {
  const bridge = findHoleBridge(hole, outerNode);
  if (!bridge) {
    return outerNode;
  }
  const bridgeReverse = splitPolygon(bridge, hole);
  const bridge2 = bridgeReverse.next;
  indexSegment(bridge, bridge2.next);
  filterPoints(bridgeReverse, bridgeReverse.next);
  return filterPoints(bridge, bridge.next);
}
var K = 16;
var blockBBox = new Float64Array(0);
var numBlocks = 0;
var blockHead = [];
var blockStop = [];
function buildBlockIndex(maxNodes, numHoles) {
  const maxBlocks = Math.ceil((maxNodes + 2 * numHoles) / K) + numHoles + 2;
  if (blockBBox.length < maxBlocks * 4) blockBBox = new Float64Array(maxBlocks * 4);
  numBlocks = 0;
}
function indexSegment(head, stop) {
  let p = head;
  do {
    const b = numBlocks++;
    blockHead[b] = p;
    let minX = p.x, minY = p.y, maxX = p.x, maxY = p.y;
    let k = 0;
    do {
      const c = p.next;
      p.z = b;
      if (c.x < minX) minX = c.x;
      if (c.x > maxX) maxX = c.x;
      if (c.y < minY) minY = c.y;
      if (c.y > maxY) maxY = c.y;
      p = c;
    } while (++k < K && p !== stop);
    blockStop[b] = p;
    const g = b * 4;
    blockBBox[g] = minX;
    blockBBox[g + 1] = minY;
    blockBBox[g + 2] = maxX;
    blockBBox[g + 3] = maxY;
  } while (p !== stop);
}
function growBlock(head, tail) {
  const g = head.z * 4;
  if (tail.x < blockBBox[g]) blockBBox[g] = tail.x;
  if (tail.y < blockBBox[g + 1]) blockBBox[g + 1] = tail.y;
  if (tail.x > blockBBox[g + 2]) blockBBox[g + 2] = tail.x;
  if (tail.y > blockBBox[g + 3]) blockBBox[g + 3] = tail.y;
}
function liveBlockStop(b) {
  let stop = blockStop[b];
  while (stop.prev.next !== stop) stop = stop.next;
  blockStop[b] = stop;
  return stop;
}
function liveBlockHead(b) {
  let head = blockHead[b];
  while (head.prev.next !== head) head = head.next;
  blockHead[b] = head;
  return head;
}
function findHoleBridge(hole, outerNode) {
  let p = outerNode;
  const hx = hole.x;
  const hy = hole.y;
  let qx = -Infinity;
  let m;
  if (equals(hole, p)) return p;
  for (let b = 0, g = 0; b < numBlocks; b++, g += 4) {
    if (hy < blockBBox[g + 1] || hy > blockBBox[g + 3] || blockBBox[g] > hx || blockBBox[g + 2] <= qx) continue;
    const stop = liveBlockStop(b);
    p = liveBlockHead(b);
    do {
      if (p.prev.next === p) {
        if (equals(hole, p.next)) return p.next;
        else if (hy <= p.y && hy >= p.next.y && p.next.y !== p.y) {
          const x = p.x + (hy - p.y) * (p.next.x - p.x) / (p.next.y - p.y);
          if (x <= hx && x > qx) {
            qx = x;
            m = p.x < p.next.x ? p : p.next;
            if (x === hx) return m;
          }
        }
      }
      p = p.next;
    } while (p !== stop);
  }
  if (!m) return null;
  const mx = m.x;
  const my = m.y;
  const tminY = Math.min(hy, my);
  const tmaxY = Math.max(hy, my);
  let tanMin = Infinity;
  for (let b = 0, g = 0; b < numBlocks; b++, g += 4) {
    if (blockBBox[g + 2] < mx || blockBBox[g] > hx || blockBBox[g + 3] < tminY || blockBBox[g + 1] > tmaxY) continue;
    const stop = liveBlockStop(b);
    p = liveBlockHead(b);
    do {
      if (p.prev.next === p && hx >= p.x && p.x >= mx && hx !== p.x && // skip dead nodes
      pointInTriangle(hy < my ? hx : qx, hy, mx, my, hy < my ? qx : hx, hy, p.x, p.y)) {
        const tan = Math.abs(hy - p.y) / (hx - p.x);
        if ((locallyInside(p, hole) || p.y === hy && p.next.y === hy && p.next.x > hx) && (tan < tanMin || tan === tanMin && (p.x > m.x || p.x === m.x && sectorContainsSector(m, p)))) {
          m = p;
          tanMin = tan;
        }
      }
      p = p.next;
    } while (p !== stop);
  }
  return m;
}
function sectorContainsSector(m, p) {
  return area(m.prev, m, p.prev) < 0 && area(p.next, m, m.next) < 0;
}
var sortArr = [];
var sortBuf = [];
var zArr = new Uint32Array(0);
var zBuf = new Uint32Array(0);
var counts = new Uint32Array(256);
function indexCurve(start, minX, minY, invSize) {
  let p = start;
  let n = 0;
  do {
    p.z = zOrder(p.x, p.y, minX, minY, invSize);
    sortArr[n++] = p;
    p = p.next;
  } while (p !== start);
  sortNodes(n);
  let prev = null;
  for (let i = 0; i < n; i++) {
    const node = sortArr[i];
    node.prevZ = prev;
    if (prev) prev.nextZ = node;
    prev = node;
  }
  prev.nextZ = null;
  sortArr.fill(
    /** @type {Node} */
    /** @type {unknown} */
    null,
    0,
    n
  );
  sortBuf.fill(
    /** @type {Node} */
    /** @type {unknown} */
    null,
    0,
    n
  );
}
function sortNodes(n) {
  if (n <= 32) {
    for (let i = 1; i < n; i++) {
      const node = sortArr[i], z = node.z;
      let j = i - 1;
      while (j >= 0 && sortArr[j].z > z) {
        sortArr[j + 1] = sortArr[j];
        j--;
      }
      sortArr[j + 1] = node;
    }
    return;
  }
  if (zArr.length < n) {
    zArr = new Uint32Array(n);
    zBuf = new Uint32Array(n);
    sortBuf = new Array(n);
  }
  for (let i = 0; i < n; i++) zArr[i] = sortArr[i].z;
  radixPass(n, sortArr, zArr, sortBuf, zBuf, 0);
  radixPass(n, sortBuf, zBuf, sortArr, zArr, 8);
  radixPass(n, sortArr, zArr, sortBuf, zBuf, 16);
  radixPass(n, sortBuf, zBuf, sortArr, zArr, 24);
}
function radixPass(n, src, srcZ, dst, dstZ, shift) {
  counts.fill(0);
  for (let i = 0; i < n; i++) counts[srcZ[i] >>> shift & 255]++;
  let sum = 0;
  for (let b = 0; b < 256; b++) {
    const c = counts[b];
    counts[b] = sum;
    sum += c;
  }
  for (let i = 0; i < n; i++) {
    const z = srcZ[i];
    const pos = counts[z >>> shift & 255]++;
    dst[pos] = src[i];
    dstZ[pos] = z;
  }
}
function zOrder(x, y, minX, minY, invSize) {
  x = (x - minX) * invSize | 0;
  y = (y - minY) * invSize | 0;
  x = (x | x << 8) & 16711935;
  x = (x | x << 4) & 252645135;
  x = (x | x << 2) & 858993459;
  x = (x | x << 1) & 1431655765;
  y = (y | y << 8) & 16711935;
  y = (y | y << 4) & 252645135;
  y = (y | y << 2) & 858993459;
  y = (y | y << 1) & 1431655765;
  return x | y << 1;
}
function getLeftmost(start) {
  let p = start, leftmost = start;
  do {
    if (p.x < leftmost.x || p.x === leftmost.x && p.y < leftmost.y) leftmost = p;
    p = p.next;
  } while (p !== start);
  return leftmost;
}
function pointInTriangle(ax, ay, bx, by, cx, cy, px, py) {
  return (cx - px) * (ay - py) >= (ax - px) * (cy - py) && (ax - px) * (by - py) >= (bx - px) * (ay - py) && (bx - px) * (cy - py) >= (cx - px) * (by - py);
}
function isValidDiagonal(a, b) {
  const zeroLength = equals(a, b) && area(a.prev, a, a.next) > 0 && area(b.prev, b, b.next) > 0;
  return a.next.i !== b.i && (zeroLength || locallyInside(a, b) && locallyInside(b, a) && // // locally visible
  (area(a.prev, a, b.prev) !== 0 || area(a, b.prev, b) !== 0)) && // no opposite-facing sectors
  !intersectsPolygon(a, b) && (zeroLength || middleInside(a, b));
}
function area(p, q, r) {
  return (q.y - p.y) * (r.x - q.x) - (q.x - p.x) * (r.y - q.y);
}
function equals(p1, p2) {
  return p1.x === p2.x && p1.y === p2.y;
}
function intersects(p1, q1, p2, q2, includeBoundary = true) {
  const o1 = area(p1, q1, p2);
  const o2 = area(p1, q1, q2);
  const o3 = area(p2, q2, p1);
  const o4 = area(p2, q2, q1);
  if ((o1 > 0 && o2 < 0 || o1 < 0 && o2 > 0) && (o3 > 0 && o4 < 0 || o3 < 0 && o4 > 0)) return true;
  if (!includeBoundary) return false;
  if (o1 === 0 && onSegment(p1, p2, q1)) return true;
  if (o2 === 0 && onSegment(p1, q2, q1)) return true;
  if (o3 === 0 && onSegment(p2, p1, q2)) return true;
  if (o4 === 0 && onSegment(p2, q1, q2)) return true;
  return false;
}
function onSegment(p, q, r) {
  return q.x <= Math.max(p.x, r.x) && q.x >= Math.min(p.x, r.x) && q.y <= Math.max(p.y, r.y) && q.y >= Math.min(p.y, r.y);
}
function intersectsPolygon(a, b) {
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxY = Math.max(a.y, b.y);
  let p = a;
  do {
    const n = p.next;
    if (p.x > maxX && n.x > maxX || p.x < minX && n.x < minX || p.y > maxY && n.y > maxY || p.y < minY && n.y < minY) {
      p = n;
      continue;
    }
    if (p.i !== a.i && n.i !== a.i && p.i !== b.i && n.i !== b.i && intersects(p, n, a, b)) return true;
    p = n;
  } while (p !== a);
  return false;
}
function locallyInside(a, b) {
  return area(a.prev, a, a.next) < 0 ? area(a, b, a.next) >= 0 && area(a, a.prev, b) >= 0 : area(a, b, a.prev) < 0 || area(a, a.next, b) < 0;
}
function middleInside(a, b) {
  let p = a;
  let inside = false;
  const px = (a.x + b.x) / 2;
  const py = (a.y + b.y) / 2;
  do {
    const n = p.next;
    if (p.y > py !== n.y > py && px < (n.x - p.x) * (py - p.y) / (n.y - p.y) + p.x)
      inside = !inside;
    p = n;
  } while (p !== a);
  return inside;
}
function splitPolygon(a, b) {
  const a2 = createNode(a.i, a.x, a.y), b2 = createNode(b.i, b.x, b.y), an = a.next, bp = b.prev;
  a.next = b;
  b.prev = a;
  a2.next = an;
  an.prev = a2;
  b2.next = a2;
  a2.prev = b2;
  bp.next = b2;
  b2.prev = bp;
  return b2;
}
function insertNode(i, x, y, last) {
  const p = createNode(i, x, y);
  if (!last) {
    p.prev = p;
    p.next = p;
  } else {
    p.next = last.next;
    p.prev = last;
    last.next.prev = p;
    last.next = p;
  }
  return p;
}
function removeNode(p) {
  p.next.prev = p.prev;
  p.prev.next = p.next;
  if (p.prevZ) p.prevZ.nextZ = p.nextZ;
  if (p.nextZ) p.nextZ.prevZ = p.prevZ;
  if (indexActive) growBlock(p.prev, p.next);
}
function createNode(i, x, y) {
  return (
    /** @type {Node} */
    /** @type {unknown} */
    {
      i,
      // vertex index in coordinates array
      x,
      y,
      // vertex coordinates
      prev: null,
      // previous and next vertex nodes in a polygon ring
      next: null,
      z: 0,
      // z-order curve value; doubles as owning block in the hole-bridge index during eliminateHoles
      prevZ: null,
      // previous and next nodes in z-order
      nextZ: null
    }
  );
}
function signedArea(data, start, end, dim) {
  let sum = 0;
  for (let i = start, j = end - dim; i < end; i += dim) {
    sum += (data[j] - data[i]) * (data[i + 1] + data[j + 1]);
    j = i;
  }
  return sum;
}

// src/rigid.js
var identity = [1, 0, 0, 0];
function apply(T, p) {
  return [T[0] * p[0] - T[1] * p[1] + T[2], T[1] * p[0] + T[0] * p[1] + T[3]];
}
function applyAll(T, P) {
  return P.map((p) => apply(T, p));
}
function compose(A, B) {
  const t = apply(A, [B[2], B[3]]);
  return [A[0] * B[0] - A[1] * B[1], A[1] * B[0] + A[0] * B[1], t[0], t[1]];
}
function inverse(T) {
  const [c, s, x, y] = T;
  return [c, -s, -(c * x + s * y), -(-s * x + c * y)];
}
function translation(dx, dy) {
  return [1, 0, dx, dy];
}
function rotation(angle2, pivot = [0, 0]) {
  let c = Math.cos(angle2), s = Math.sin(angle2);
  const q = angle2 / (Math.PI / 2);
  if (Math.abs(q - Math.round(q)) < 1e-12) {
    const k = (Math.round(q) % 4 + 4) % 4;
    c = [1, 0, -1, 0][k];
    s = [0, 1, 0, -1][k];
  }
  const [px, py] = pivot;
  return [c, s, px - c * px + s * py, py - s * px - c * py];
}
function angle(T) {
  return Math.atan2(T[1], T[0]);
}

// src/convex.js
function signedArea2(P) {
  let a = 0;
  for (let i = 0, n = P.length; i < n; i++) {
    const p = P[i], q = P[(i + 1) % n];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}
function area2(P) {
  return Math.abs(signedArea2(P));
}
function centroid(P) {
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
function ccw(P) {
  return signedArea2(P) < 0 ? P.slice().reverse() : P;
}
function bounds(P) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of P) {
    if (x < x0) x0 = x;
    if (y < y0) y0 = y;
    if (x > x1) x1 = x;
    if (y > y1) y1 = y;
  }
  return [x0, y0, x1, y1];
}
function clipLeft(P, a, b, eps) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
  const side = (p) => (dx * (p[1] - a[1]) - dy * (p[0] - a[0])) / len;
  const out = [];
  for (let i = 0, n = P.length; i < n; i++) {
    const p = P[i], q = P[(i + 1) % n], sp = side(p), sq = side(q);
    if (sp >= -eps) out.push(p);
    if (sp > eps && sq < -eps || sp < -eps && sq > eps) {
      const t = sp / (sp - sq);
      out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
    }
  }
  return out;
}
function split(P, a, b, eps) {
  const L = clean(clipLeft(P, a, b, eps), eps), R = clean(clipLeft(P, b, a, eps), eps);
  return [L, R];
}
function intersect(P, Q, eps) {
  let R = P;
  for (let i = 0, n = Q.length; i < n && R.length; i++) {
    R = clipLeft(R, Q[i], Q[(i + 1) % n], eps);
  }
  return clean(R, eps);
}
function clean(P, eps) {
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
  if (R.length < 3 || area2(R) <= eps * eps) return null;
  return R;
}

// src/square.js
function piece(poly, T, triangle) {
  return { poly, T, triangle, steps: [] };
}
function move(p, M) {
  p.poly = applyAll(M, p.poly);
  p.T = compose(M, p.T);
  return p;
}
function cut(pieces, a, b, eps) {
  const L = [], R = [];
  for (const p of pieces) {
    const [l, r] = split(p.poly, a, b, eps);
    if (l) L.push({ ...p, poly: l, steps: p.steps.slice() });
    if (r) R.push({ ...p, poly: r, steps: p.steps.slice() });
  }
  return [L, R];
}
function triangleToRectangle(tri, index, eps) {
  tri = ccw(tri);
  let k = 0, best = -1;
  for (let i = 0; i < 3; i++) {
    const p = tri[i], q = tri[(i + 1) % 3], d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (d > best) {
      best = d;
      k = i;
    }
  }
  const B = tri[k], C = tri[(k + 1) % 3], A = tri[(k + 2) % 3];
  const frame = compose(rotation(-Math.atan2(C[1] - B[1], C[0] - B[0])), translation(-B[0], -B[1]));
  const b = best, a = apply(frame, A), ax = a[0], h = a[1], m = h / 2;
  const D = [ax / 2, m], F = [(ax + b) / 2, m], E = [ax, m], apex = [ax, h];
  const pieces = [];
  const add = (poly, M) => {
    if (area2(poly) > eps * eps) pieces.push(move(piece(poly, frame, index), M));
  };
  add([[0, 0], [b, 0], F, D], identity);
  add([D, E, apex], rotation(Math.PI, D));
  add([E, F, apex], rotation(Math.PI, F));
  return { pieces, frame, w: b, h: m };
}
function rectangleToStrip(pieces, w, h, W, eps) {
  while (w > 2 * W) {
    const [left, right2] = cut(pieces, [w / 2, 0], [w / 2, 1], eps);
    pieces = left.concat(right2.map((p) => move(p, translation(-w / 2, h))));
    w /= 2;
    h *= 2;
  }
  while (w < W) {
    const [top, bottom] = cut(pieces, [0, h / 2], [1, h / 2], eps);
    pieces = bottom.concat(top.map((p) => move(p, translation(w, -h / 2))));
    w *= 2;
    h /= 2;
  }
  const H = w * h / W;
  if (w - W <= eps) return { pieces, H: h };
  const [above, below] = cut(pieces, [0, H], [w, 0], eps);
  const [stay, right] = cut(below, [W, 0], [W, 1], eps);
  return {
    pieces: stay.concat(right.map((p) => move(p, translation(-W, h)))).concat(above.map((p) => move(p, translation(W - w, H - h)))),
    H
  };
}
function toSquare(triangles, W, eps) {
  const all = [], rectangles = [];
  let y = 0;
  triangles.forEach((tri, i) => {
    const r = triangleToRectangle(tri, i, eps);
    const back = inverse(r.frame);
    r.pieces.forEach((p) => p.steps = [identity, compose(back, p.T)]);
    for (const p of r.pieces) rectangles.push({ poly: p.poly.slice(), T: p.T, steps: p.steps.slice(), triangle: i });
    const s = rectangleToStrip(r.pieces, r.w, r.h, W, eps);
    for (const p of s.pieces) {
      p.steps.push(compose(back, p.T));
      move(p, translation(0, y));
      p.steps.push(p.T);
      all.push(p);
    }
    y += s.H;
  });
  all.rectangles = rectangles;
  return all;
}

// src/equidecompose.js
function triangulate(polygon) {
  const P = polygon.map((p) => [+p[0], +p[1]]), flat = [];
  for (const p of P) flat.push(p[0], p[1]);
  const index = earcut(flat), tris = [];
  const orient = (a, b, c) => (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]);
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i], index[i + 1], index[i + 2]];
    tris.push(orient(a, b, c) > 0 ? [a, b, c] : [a, c, b]);
  }
  const inCircle = (a, b, c, d) => {
    const [ax, ay] = [P[a][0] - P[d][0], P[a][1] - P[d][1]], [bx, by] = [P[b][0] - P[d][0], P[b][1] - P[d][1]], [cx, cy] = [P[c][0] - P[d][0], P[c][1] - P[d][1]];
    const det = (ax * ax + ay * ay) * (bx * cy - cx * by) - (bx * bx + by * by) * (ax * cy - cx * ay) + (cx * cx + cy * cy) * (ax * by - bx * ay);
    const scale = Math.max(Math.abs(ax), Math.abs(ay), Math.abs(bx), Math.abs(by), Math.abs(cx), Math.abs(cy)) ** 4;
    return det > 1e-12 * scale;
  };
  for (let pass = 0, flipped = true; flipped && pass < 100; pass++) {
    flipped = false;
    const edges = /* @__PURE__ */ new Map();
    tris.forEach((t, k) => {
      for (let e = 0; e < 3; e++) edges.set(t[e] + "," + t[(e + 1) % 3], [k, e]);
    });
    for (const [key, [k, e]] of edges) {
      const [u, v] = key.split(",").map(Number), twin = edges.get(v + "," + u);
      if (!twin || twin[0] < k) continue;
      const t1 = tris[k], t2 = tris[twin[0]];
      if (t1[e] !== u || t1[(e + 1) % 3] !== v) continue;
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
  return triangles.reduce((s, t) => s + area2(t), 0);
}
function meshCentroid(triangles) {
  let x = 0, y = 0, a = 0;
  for (const t of triangles) {
    const c = centroid(t), w = area2(t);
    x += c[0] * w;
    y += c[1] * w;
    a += w;
  }
  return [x / a, y / a];
}
function decompose(source, subject) {
  source = source.map((t) => ccw(t.map((p) => [+p[0], +p[1]]))).filter((t) => area2(t) > 0);
  subject = subject.map((t) => ccw(t.map((p) => [+p[0], +p[1]]))).filter((t) => area2(t) > 0);
  if (!source.length || !subject.length) throw new Error("scissors: both shapes need some area");
  const total = meshArea(source), W = Math.sqrt(total);
  const factor = Math.sqrt(total / meshArea(subject));
  const sc = meshCentroid(source), tc = meshCentroid(subject);
  subject = subject.map((t) => t.map((p) => [tc[0] + (p[0] - tc[0]) * factor, tc[1] + (p[1] - tc[1]) * factor]));
  const eps = W * 1e-10, minArea = total * 1e-12, minWidth = W * 1e-8;
  const A = toSquare(source, W, eps), B = toSquare(subject, W, eps);
  const turn = rotation(Math.PI / 2, [W / 2, W / 2]);
  for (const b of B) {
    b.poly = applyAll(turn, b.poly);
    b.T = compose(turn, b.T);
    b.steps[3] = b.T;
  }
  const boxB = B.map((b) => bounds(b.poly));
  const showA = translation(sc[0] - W / 2, sc[1] - W / 2), showB = translation(tc[0] - W / 2, tc[1] - W / 2);
  const pieces = [];
  for (const a of A) {
    const ba = bounds(a.poly), toA = inverse(a.T);
    B.forEach((b, j) => {
      const bb = boxB[j];
      if (ba[0] > bb[2] + eps || bb[0] > ba[2] + eps || ba[1] > bb[3] + eps || bb[1] > ba[3] + eps) return;
      const q = intersect(a.poly, b.poly, eps);
      if (!q || area2(q) < minArea || thickness(q) < minWidth) return;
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
          ...b.steps.map((S, k) => applyAll(k === 3 ? compose(showB, S) : S, applyAll(toB, q))).reverse()
        ]
      });
    });
  }
  const side = (pieces2, show) => ({
    triangles: null,
    rectangles: pieces2.rectangles.map((r) => {
      const P = applyAll(inverse(r.T), r.poly);
      return { triangle: r.triangle, steps: r.steps.map((S) => applyAll(S, P)) };
    }),
    strips: pieces2.map((r) => {
      const P = applyAll(inverse(r.T), r.poly);
      return { triangle: r.triangle, steps: r.steps.map((S, k) => applyAll(k === 3 ? compose(show, S) : S, P)) };
    })
  });
  const stages = { source: side(A, showA), subject: side(B, showB) };
  stages.source.triangles = source;
  stages.subject.triangles = subject;
  return { pieces, factor, side: W, sourceTriangles: source, subjectTriangles: subject, stages };
}
function thickness(P) {
  let longest = 0;
  for (let i = 0, n = P.length; i < n; i++) {
    const p = P[i], q = P[(i + 1) % n];
    longest = Math.max(longest, Math.hypot(q[0] - p[0], q[1] - p[1]));
  }
  return 2 * area2(P) / longest;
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
    stages: () => result.stages
  };
  return d;
}
function equidecompose(source, subject) {
  if (signedArea2(source) === 0 || signedArea2(subject) === 0) throw new Error("scissors: both shapes need some area");
  return decomposition(decompose(triangulate(source), triangulate(subject)));
}
function equidecomposeMesh(source, subject) {
  return decomposition(decompose(source, subject));
}
export {
  equidecompose,
  equidecomposeMesh,
  triangulate
};
