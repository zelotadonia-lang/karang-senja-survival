// A small seeded random number generator (mulberry32): the same seed gives the same island,
// the same weather and the same creatures, which is what makes the screenshot scenes repeatable.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random point inside the island ellipse, clear of the lighthouse yard. */
export function islandPoint(random, cx, cy, rx, ry, margin) {
  for (let tries = 0; tries < 24; tries += 1) {
    const angle = random() * Math.PI * 2;
    const radius = Math.sqrt(random()) * (1 - margin);
    const x = cx + Math.cos(angle) * rx * radius;
    const y = cy + Math.sin(angle) * ry * radius;
    if (Math.hypot(x - cx, y - (cy - ry + 46)) > 70) return { x, y };
  }
  return { x: cx, y: cy + 40 };
}
