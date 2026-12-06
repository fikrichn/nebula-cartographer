// Seeded random numbers for Nebula Cartographer.
// Every run of the game builds the same nebula from the same seed,
// so anomalies, asteroids and the starfield never move between sessions.

/** Mulberry32: a small, fast, deterministic PRNG. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Roll a number in [min, max) from a seeded random function. */
export function randomInRange(rand, min, max) {
  return min + rand() * (max - min);
}

/** Pick one item from an array using a seeded random function. */
export function randomPick(rand, items) {
  return items[Math.floor(rand() * items.length)];
}

/** Shuffle a copy of an array deterministically with a seeded random function. */
export function shuffledCopy(rand, items) {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}
