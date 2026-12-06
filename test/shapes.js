// Shape generators shared by the tests and the fuzz script.

// Small seeded PRNG so failures can be reproduced.
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function regular(n, r = 100, cx = 0, cy = 0, rot = 0) {
  return Array.from({ length: n }, (_, i) => {
    const a = rot + (2 * Math.PI * i) / n;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
}

export function star(n, r1 = 100, r2 = 45, cx = 0, cy = 0) {
  return Array.from({ length: 2 * n }, (_, i) => {
    const a = -Math.PI / 2 + (Math.PI * i) / n, r = i % 2 ? r2 : r1;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
}

// Random polygon that is star-shaped about the origin, hence simple: one jittered
// angle per sector, so no two neighbors are more than 180° apart around the origin.
export function blob(random, n = 8, r = 100) {
  const start = random() * 2 * Math.PI;
  const angles = Array.from({ length: n }, (_, i) => start + (2 * Math.PI * (i + 0.05 + 0.9 * random())) / n);
  return angles.map((a) => {
    const rr = r * (0.35 + 0.65 * random());
    return [rr * Math.cos(a), rr * Math.sin(a)];
  });
}

export function rect(w, h, x = 0, y = 0) {
  return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
}

export const named = {
  square: rect(200, 200),
  triangle: [[0, 0], [300, 0], [120, 220]],
  "thin triangle": [[0, 0], [400, 0], [390, 25]],
  "wide rectangle": rect(600, 40),
  hexagon: regular(6),
  pentagon: regular(5),
  nonagon: regular(9),
  "five-point star": star(5),
  "L shape": [[0, 0], [200, 0], [200, 60], [60, 60], [60, 200], [0, 200]],
  arrow: [[0, 40], [140, 40], [140, 0], [220, 80], [140, 160], [140, 120], [0, 120]],
};
