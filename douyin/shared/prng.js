/**
 * Deterministic PRNG (128-bit FNV/SplitMix seeding -> xoshiro128**).
 * Guarantees that identical (seed, name, blessing, palette) inputs always produce
 * the exact same float sequence across browsers and runs.
 */

function mix32(h) {
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

export function hashStringTo4x32(str) {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  let h3 = 0x243f6a88;
  let h4 = 0xb7e15162;

  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ (ch + i * 31), 0x85ebca6b);
    h3 = Math.imul(h3 ^ (ch * 17 + i), 0xc2b2ae35);
    h4 = Math.imul(h4 ^ ((ch << 5) ^ i), 0x27d4eb2f);
  }

  h1 = mix32(h1 ^ str.length);
  h2 = mix32(h2 ^ h1);
  h3 = mix32(h3 ^ h2);
  h4 = mix32(h4 ^ h3);

  // Avoid all-zero state for xoshiro128**
  if ((h1 | h2 | h3 | h4) === 0) {
    h1 = 0x9e3779b9;
  }
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}

function rotl(x, k) {
  return ((x << k) | (x >>> (32 - k))) >>> 0;
}

export function createPrngFromString(seedInput) {
  let [s0, s1, s2, s3] = hashStringTo4x32(String(seedInput));

  // Warm up 12 rounds for thorough avalanche
  const next = () => {
    const result = Math.imul(rotl(Math.imul(s1, 5), 7), 9) >>> 0;
    const t = (s1 << 9) >>> 0;
    s2 ^= s0;
    s3 ^= s1;
    s1 ^= s2;
    s0 ^= s3;
    s2 ^= t;
    s3 = rotl(s3, 11);
    return result / 4294967296;
  };

  for (let i = 0; i < 12; i++) next();
  return next;
}

/**
 * Derive the canonical card PRNG from all personalized fields:
 * seed, recipient name, blessing text, and palette ID.
 */
export function createCardPrng({ seed, name, blessing, palette }) {
  const canonical = `xmas-v1|s:${seed}|n:${name}|m:${blessing}|c:${palette}`;
  return createPrngFromString(canonical);
}

/**
 * Generate a compact 8-character base36 seed for newly created cards.
 */
export function generateRandomSeed() {
  const bytes = new Uint32Array(2);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    bytes[0] = Math.floor(Math.random() * 0xffffffff);
    bytes[1] = Math.floor(Math.random() * 0xffffffff);
  }
  const part1 = (bytes[0] >>> 0).toString(36).padStart(4, '0').slice(-4);
  const part2 = (bytes[1] >>> 0).toString(36).padStart(4, '0').slice(-4);
  return `${part1}${part2}`;
}

export function randRange(prng, min, max) {
  return min + prng() * (max - min);
}

export function randInt(prng, min, max) {
  return Math.floor(randRange(prng, min, max + 1));
}
