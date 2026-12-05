/**
 * @module engine/random
 *
 * Seeded random choices for wording (spec §12.4). The engine never calls `Math.random`: every
 * pick comes from mulberry32 started from `seed + turn`, so the same seed and inputs always give
 * the same responses. The seed only picks wording, never which event, choice or ending.
 */

/**
 * mulberry32: a small, fast 32-bit seeded generator.
 *
 * @param seed - Any integer.
 * @returns A function giving numbers in [0, 1), the same sequence for the same seed.
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A generator for one turn, with helpers to pick lines. */
export interface Picker {
  /** One item of a non-empty list. */
  pick<T>(items: readonly T[]): T;
  /** `count` different items, in a seeded order (all of them if there are fewer). */
  sample<T>(items: readonly T[], count: number): T[];
}

/**
 * Creates the picker for one turn.
 *
 * @param seed - The session's seed.
 * @param turn - The turn number being produced.
 * @returns A picker whose choices depend only on `seed + turn` and the order of calls.
 */
export function createPicker(seed: number, turn: number): Picker {
  const next = mulberry32(seed + turn);
  return {
    pick<T>(items: readonly T[]): T {
      if (items.length === 0) throw new Error('pick() needs at least one item');
      return items[Math.floor(next() * items.length)] as T;
    },
    sample<T>(items: readonly T[], count: number): T[] {
      const pool = [...items];
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [pool[i], pool[j]] = [pool[j] as T, pool[i] as T];
      }
      return pool.slice(0, Math.min(count, pool.length));
    },
  };
}
