import { describe, expect, it } from 'vitest';
import {
  CHAT_STORM_LEVELS,
  STORM_LEVELS,
  chooseStormLevel,
  type StormSettings,
  type StormState,
} from './stormLevels';

const state = (changes: Partial<StormState> = {}): StormState => ({
  mood: 'calm',
  mode: 'immersion',
  isLocked: false,
  isWrathMode: false,
  isWrathBlackout: false,
  ...changes,
});

describe('STORM_LEVELS', () => {
  const steps = CHAT_STORM_LEVELS.map((name) => STORM_LEVELS[name]);

  it.each<keyof Omit<StormSettings, 'thunder'>>([
    'sea',
    'seaTone',
    'seaSpeed',
    'rain',
    'wind',
    'windTone',
  ])('raises %s at every step of his anger', (setting) => {
    const values = steps.map((step) => step[setting]);
    expect(values).toEqual([...new Set(values)].sort((a, b) => a - b));
  });

  it('brings thunder closer together, louder and nearer at every step', () => {
    const thunder = steps.flatMap((step) => step.thunder ?? []);
    expect(thunder).toHaveLength(steps.length - 1);
    thunder.slice(1).forEach((next, i) => {
      const before = thunder[i]!;
      expect(next.every![1]).toBeLessThan(before.every![1]);
      expect(next.strength[0]).toBeGreaterThan(before.strength[0]);
      expect(next.distance).toBeLessThanOrEqual(before.distance);
    });
  });

  it('has no rain, wind or thunder when he is calm', () => {
    expect(STORM_LEVELS.calm).toMatchObject({ rain: 0, wind: 0, thunder: null });
  });
});

describe('chooseStormLevel', () => {
  it.each(['calm', 'agitated', 'furious'] as const)('follows a %s mood', (mood) => {
    expect(chooseStormLevel(state({ mood }))).toBe(mood);
  });

  it('stays calm in Learning Mode, whatever his mood', () => {
    expect(chooseStormLevel(state({ mode: 'learning', mood: 'furious' }))).toBe('calm');
  });

  it.each(['immersion', 'learning'] as const)('rages during a lockout in %s mode', (mode) => {
    const locked = state({ mode, mood: 'furious', isLocked: true });
    expect(chooseStormLevel(locked)).toBe('locked');
    expect(chooseStormLevel({ ...locked, isWrathMode: true })).toBe('wrath');
    expect(chooseStormLevel({ ...locked, isWrathBlackout: true })).toBe('blackout');
  });
});
