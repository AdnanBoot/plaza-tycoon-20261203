// Seeded PRNG (mulberry32) so ?seed=N and daily events are deterministic.

export function createRng(seedInput) {
  let state = (Number(seedInput) >>> 0) || 0x9e3779b9;

  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function int(min, max) {
    return Math.floor(next() * (max - min + 1)) + min;
  }

  function pick(list) {
    return list[Math.floor(next() * list.length)];
  }

  return { next, int, pick };
}
