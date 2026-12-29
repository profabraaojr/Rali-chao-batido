/** Repeatable random numbers from 0 to 1 (mulberry32). The same seed gives the same sequence. */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Repeatable value from 0 to 1 for a pair of integers. */
function hash(x: number, z: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth noise from 0 to 1, with one independent value per unit of distance. */
export function smoothNoise(x: number, z: number, seed: number): number {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const u = fade(x - x0);
  const v = fade(z - z0);
  const near = hash(x0, z0, seed) * (1 - u) + hash(x0 + 1, z0, seed) * u;
  const far = hash(x0, z0 + 1, seed) * (1 - u) + hash(x0 + 1, z0 + 1, seed) * u;
  return near * (1 - v) + far * v;
}
