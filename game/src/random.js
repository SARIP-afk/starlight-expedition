// A small seeded RNG (mulberry32) so a ?seed=N run is the same run every time: the
// starfield, the asteroid scatter and every screenshot scene are reproducible.

export function createRandom(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  const random = {
    seed: seed >>> 0,
    next() {
      state = (state + 0x6d2b79f5) | 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    range(min, max) {
      return min + random.next() * (max - min);
    },
    int(min, max) {
      return Math.floor(random.range(min, max + 1));
    },
    pick(list) {
      return list[Math.floor(random.next() * list.length)];
    },
  };
  return random;
}
