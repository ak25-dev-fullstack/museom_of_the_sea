/**
 * @module components/poseidonShadowLooks
 *
 * How Poseidon's shadow looks in each mood. Every number here can be tweaked. The scene blends
 * from one look to the next, so he moves into a new pose instead of jumping.
 */
import type { Mood } from '@museum/shared';
import type { ChatMode } from '../types/museumOfTheSea';

/** A colour as red, green and blue numbers (0 to 255), so it can be blended. */
export type Rgb = [number, number, number];

export interface ShadowLook {
  /** The light behind him, and the sunbeams. */
  glow: Rgb;
  /** The thin lit edge along the top of his outline. */
  rim: Rgb;
  /** His eyes and the charge on the trident. */
  eye: Rgb;
  /** His body: nearly black, with a hint of the mood. */
  body: Rgb;
  /** How bright the light behind him is, 0 to 1. */
  light: number;
  /** How bright his eyes are, 0 to 1. */
  eyes: number;
  /** Trident arm: 0 rests on the trident, 1 raises it overhead. */
  trident: number;
  /** Other arm: 0 hangs at his side, 1 is thrown out with the fingers spread. */
  reach: number;
  /** 0 is head up, 1 is head bowed. */
  bow: number;
  /** How far he has sunk, as a share of his size. */
  sink: number;
  /** 0 lets his hair hang, 1 lifts it as if the sea were boiling round him. */
  hairLift: number;
  /** How fast the water, hair and specks move. */
  speed: number;
  /** How much the water bends his outline. */
  wobble: number;
  /** Sparks between the trident's points, 0 to 1. */
  charge: number;
  /** Lightning behind him, 0 to 1. */
  storm: number;
}

/** `sunken` is the lockout look: he has turned away and will not speak. */
export type ShadowLookName = Mood | 'sunken';

export const SHADOW_LOOKS: Record<ShadowLookName, ShadowLook> = {
  calm: {
    glow: [30, 140, 165],
    rim: [120, 215, 225],
    eye: [90, 200, 215],
    body: [2, 9, 16],
    light: 0.6,
    eyes: 0.35,
    trident: 0,
    reach: 0,
    bow: 0,
    sink: 0,
    hairLift: 0,
    speed: 0.6,
    wobble: 0.5,
    charge: 0,
    storm: 0,
  },
  agitated: {
    glow: [205, 120, 30],
    rim: [250, 190, 95],
    eye: [255, 170, 50],
    body: [9, 7, 10],
    light: 0.62,
    eyes: 0.75,
    trident: 0.45,
    reach: 0.4,
    bow: 0,
    sink: -0.03,
    hairLift: 0.45,
    speed: 1.1,
    wobble: 0.9,
    charge: 0.35,
    storm: 0,
  },
  furious: {
    glow: [215, 40, 25],
    rim: [255, 125, 85],
    eye: [255, 95, 40],
    body: [12, 2, 5],
    light: 0.85,
    eyes: 1,
    trident: 1,
    reach: 1,
    bow: 0,
    sink: -0.07,
    hairLift: 1,
    speed: 1.9,
    wobble: 1.5,
    charge: 1,
    storm: 1,
  },
  sunken: {
    glow: [70, 45, 60],
    rim: [130, 85, 100],
    eye: [120, 40, 40],
    body: [3, 4, 9],
    light: 0.42,
    eyes: 0,
    trident: -0.25,
    reach: 0,
    bow: 1,
    sink: 0.2,
    hairLift: 0.1,
    speed: 0.35,
    wobble: 0.5,
    charge: 0,
    storm: 0,
  },
};

/** What the shadow needs to know about the conversation. */
export interface ShadowState {
  mood: Mood;
  mode: ChatMode;
  isLocked: boolean;
  isWrathBlackout: boolean;
}

/**
 * Picks his look. A lockout shows in both modes, because he is silent in both. Otherwise
 * Learning Mode keeps him calm, to match its calm answers.
 */
export function chooseShadowLook({
  mood,
  mode,
  isLocked,
  isWrathBlackout,
}: ShadowState): ShadowLookName {
  if (isWrathBlackout) return 'furious';
  if (isLocked) return 'sunken';
  return mode === 'learning' ? 'calm' : mood;
}

/** Moves `a` a fraction `k` of the way towards `b`. */
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** A look part of the way between two looks. This is what makes mood changes smooth. */
export function blendLook(from: ShadowLook, to: ShadowLook, k: number): ShadowLook {
  const blended = Object.entries(from).map(([key, value]: [string, number | Rgb]) => {
    const target = to[key as keyof ShadowLook];
    return Array.isArray(value) && Array.isArray(target)
      ? [key, value.map((part, i) => mix(part, target[i] ?? part, k))]
      : [key, mix(value as number, target as number, k)];
  });
  return Object.fromEntries(blended) as ShadowLook;
}
