/**
 * @module audio/stormLevels
 *
 * How the storm sounds at each step of Poseidon's anger. Every number here can be tweaked.
 * `StormAudio` fades from one level to the next, so the storm grows instead of jumping.
 */
import type { Mood } from '@museum/shared';
import type { ChatMode } from '../types/museumOfTheSea';

/** From the first number to the second. */
export type Range = readonly [number, number];

/** The thunder at a level. */
export interface ThunderSettings {
  /**
   * Seconds between claps that come by themselves. Each wait is picked at random from this range.
   * Null means thunder only comes with lightning.
   */
  every: Range | null;
  /** Loudness, 0 to 1. Each clap is picked at random from this range. */
  strength: Range;
  /** 0 is overhead, with a sharp crack. Towards 1 only a far, dull roll is left. */
  distance: number;
}

export interface StormSettings {
  /** Loudness of the waves. The intro is 1. */
  sea: number;
  /** Brightness of the waves in Hz: low is a deep wash, high is a roar. */
  seaTone: number;
  /** Waves per second. */
  seaSpeed: number;
  /** Loudness of the rain. */
  rain: number;
  /** Loudness of the wind. */
  wind: number;
  /** Pitch of the wind in Hz: higher howls more. */
  windTone: number;
  /** Null means no thunder at all, and thunder that is still rolling fades out. */
  thunder: ThunderSettings | null;
}

/** The storm in the chat, from quiet to loudest. */
export const CHAT_STORM_LEVELS = [
  'calm',
  'agitated',
  'furious',
  'locked',
  'wrath',
  'blackout',
] as const;

/** `intro` is the opening scene. The rest are the chat's. */
export type StormLevel = 'intro' | (typeof CHAT_STORM_LEVELS)[number];

export const STORM_LEVELS: Record<StormLevel, StormSettings> = {
  intro: {
    sea: 1,
    seaTone: 500,
    seaSpeed: 0.12,
    rain: 0.06,
    wind: 0,
    windTone: 350,
    thunder: { every: null, strength: [0.5, 1], distance: 0 },
  },
  calm: {
    sea: 0.5,
    seaTone: 320,
    seaSpeed: 0.08,
    rain: 0,
    wind: 0,
    windTone: 300,
    thunder: null,
  },
  agitated: {
    sea: 0.9,
    seaTone: 450,
    seaSpeed: 0.11,
    rain: 0.03,
    wind: 0.25,
    windTone: 380,
    thunder: { every: [14, 24], strength: [0.35, 0.5], distance: 0.75 },
  },
  furious: {
    sea: 1.35,
    seaTone: 620,
    seaSpeed: 0.15,
    rain: 0.07,
    wind: 0.55,
    windTone: 480,
    // Lightning in his shadow brings most of the thunder. This is for when none is drawn.
    thunder: { every: [11, 15], strength: [0.6, 0.8], distance: 0.3 },
  },
  locked: {
    sea: 1.6,
    seaTone: 720,
    seaSpeed: 0.17,
    rain: 0.09,
    wind: 0.75,
    windTone: 540,
    thunder: { every: [6, 10], strength: [0.7, 0.9], distance: 0.15 },
  },
  wrath: {
    sea: 1.9,
    seaTone: 820,
    seaSpeed: 0.2,
    rain: 0.11,
    wind: 1,
    windTone: 620,
    thunder: { every: [4, 7], strength: [0.8, 1], distance: 0 },
  },
  blackout: {
    sea: 2.2,
    seaTone: 950,
    seaSpeed: 0.24,
    rain: 0.13,
    wind: 1.25,
    windTone: 720,
    thunder: { every: [1.2, 2], strength: [0.9, 1], distance: 0 },
  },
};

/** What the storm needs to know about the conversation. */
export interface StormState {
  mood: Mood;
  mode: ChatMode;
  isLocked: boolean;
  isWrathMode: boolean;
  isWrathBlackout: boolean;
}

/**
 * Picks the level. It follows the same rules as his shadow (`chooseShadowLook`): a lockout is
 * heard in both modes, otherwise Learning Mode stays calm. But where his shadow sinks away in a
 * lockout, the storm rages on, because that is when he is angriest.
 */
export function chooseStormLevel({
  mood,
  mode,
  isLocked,
  isWrathMode,
  isWrathBlackout,
}: StormState): StormLevel {
  if (isWrathBlackout) return 'blackout';
  if (isLocked) return isWrathMode ? 'wrath' : 'locked';
  return mode === 'learning' ? 'calm' : mood;
}
