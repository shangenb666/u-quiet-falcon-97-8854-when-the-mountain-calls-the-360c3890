// random.js — one seeded stream for the whole pass. Every region, quest, monster and
// clue derives from the seed in the header, so a seed is a complete, shareable run:
// type the same seed and the mountain is the same mountain, turn for turn.

/** Hash any seed text/number into a 32-bit integer (xmur3-style finalizer). */
export function hashSeed(seed) {
  const text = String(seed);
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

/** A small deterministic PRNG (mulberry32) with the helpers world-gen actually uses. */
export class Rng {
  constructor(seed) {
    this.state = hashSeed(seed) || 1;
  }

  /** Next float in [0, 1). */
  next() {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Integer in [min, max], both ends included. */
  int(min, max) {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  /** True with probability p. */
  chance(p) {
    return this.next() < p;
  }

  /** One element of a non-empty list. */
  pick(list) {
    return list[Math.floor(this.next() * list.length)];
  }
}

/** A child stream for one region/quest, independent of draw order elsewhere. */
export function rngFor(seed, label) {
  return new Rng(`${seed}::${label}`);
}

/** Fisher-Yates shuffle driven by the given stream; returns a new list. */
export function shuffled(rng, list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** A short, typeable seed for a fresh run when the player asks for a new mountain. */
export function freshSeed() {
  const words = ['falcon', 'pine', 'storm', 'ember', 'goat', 'lantern', 'scree', 'summit'];
  const word = words[Math.floor(Math.random() * words.length)];
  return `${word}-${Math.floor(Math.random() * 900 + 100)}`;
}
