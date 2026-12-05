/**
 * Tests for the seeded wording picker (spec §12.4).
 */
import { describe, expect, it } from 'vitest';
import { createPicker, mulberry32 } from '../../src/engine/random.js';

describe('mulberry32', () => {
  it('gives the same sequence for the same seed and stays in [0, 1)', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 100; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it('gives different sequences for different seeds', () => {
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });
});

describe('createPicker', () => {
  const lines = ['a', 'b', 'c', 'd', 'e'];

  it('is deterministic for the same seed and turn', () => {
    expect(createPicker(7, 3).pick(lines)).toBe(createPicker(7, 3).pick(lines));
    expect(createPicker(7, 3).sample(lines, 3)).toEqual(createPicker(7, 3).sample(lines, 3));
  });

  it('samples distinct items, capped at the list length', () => {
    const three = createPicker(1, 0).sample(lines, 3);
    expect(new Set(three).size).toBe(3);
    expect(createPicker(1, 0).sample(['x', 'y'], 5).sort()).toEqual(['x', 'y']);
  });

  it('uses every line across seeds (no line is unreachable)', () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 200; seed++) seen.add(createPicker(seed, 0).pick(lines));
    expect([...seen].sort()).toEqual(lines);
  });

  it('refuses to pick from an empty list', () => {
    expect(() => createPicker(1, 0).pick([])).toThrow(/at least one/);
  });
});
