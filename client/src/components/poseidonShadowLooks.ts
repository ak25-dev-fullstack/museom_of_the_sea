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
  /** The light behind him: the bright clouds and the sunbeams. */
  glow: Rgb;
  /** The thin lit edge round his outline, and the lightning. */
  rim: Rgb;
  /** His eyes and the charge on the trident. */
  eye: Rgb;
  /** His body in shadow: nearly black, with a hint of the mood. */
  body: Rgb;
  /** The light that falls on his muscles, beard and face. */
  skin: Rgb;
  /** The dark clouds. */
  sky: Rgb;
  /** The crests of the waves, and the spray. */
  foam: Rgb;
  /** The waves themselves. */
  sea: Rgb;
  /** How bright the light behind him is, 0 to 1. */
  light: number;
  /** How strong the sunbeams from above are, 0 to 1. */
  beam: number;
  /** How bright his eyes are, 0 to 1. */
  eyes: number;
  /** How much of his body can be seen: 0 is a plain shadow, 1 shows every muscle. */
  detail: number;
  /** Trident: 0 rests beside him, 1 is lifted and leans in. */
  trident: number;
  /** Other arm: 0 hangs at his side, 0.5 is a claw held low, 1 is a claw raised in rage. */
  reach: number;
  /** 1 holds that hand out flat towards the visitor: "stop". */
  halt: number;
  /** 0 is a closed mouth, 1 is a shout. */
  roar: number;
  /** 0 lets his hair hang, 1 throws it out in every direction. */
  hairLift: number;
  /** How long his hair and beard are. 1 is normal. */
  hairLength: number;
  /** How high the waves are, 0 to 1 and a little over. */
  swell: number;
  /** How fast the clouds, hair and waves move. */
  speed: number;
  /** Sparks between the trident's points, 0 to 1. */
  charge: number;
  /** Read by the old drawing only. */
  bow: number;
  /** Read by the old drawing only. */
  sink: number;
  /** Read by the old drawing only. */
  wobble: number;
  /** Lightning behind him, 0 to 1. Above 0.6 it also strikes, with a flash. */
  storm: number;
}

/** `sunken` is the lockout look: he holds up his hand and will not speak. */
export type ShadowLookName = Mood | 'sunken';

export const SHADOW_LOOKS: Record<ShadowLookName, ShadowLook> = {
  calm: {
    glow: [44, 150, 160],
    rim: [90, 170, 175],
    eye: [205, 245, 245],
    body: [3, 17, 23],
    skin: [38, 92, 98],
    sky: [5, 26, 34],
    foam: [95, 170, 165],
    sea: [6, 34, 42],
    light: 0.55,
    beam: 1,
    eyes: 0.75,
    detail: 0.16,
    trident: 0,
    reach: 0,
    halt: 0,
    roar: 0,
    hairLift: 0,
    hairLength: 0.72,
    swell: 0.35,
    speed: 0.6,
    charge: 0,
    bow: 0,
    sink: 0,
    wobble: 0.5,
    storm: 0,
  },
  agitated: {
    glow: [226, 150, 66],
    rim: [240, 175, 95],
    eye: [255, 232, 170],
    body: [13, 13, 14],
    skin: [128, 104, 78],
    sky: [24, 27, 28],
    foam: [235, 170, 100],
    sea: [9, 24, 32],
    light: 0.75,
    beam: 0.7,
    eyes: 1,
    detail: 0.42,
    trident: 0.3,
    reach: 0.5,
    halt: 0,
    roar: 0,
    hairLift: 0.45,
    hairLength: 0.95,
    swell: 0.6,
    speed: 1.1,
    charge: 0.1,
    bow: 0,
    sink: 0,
    wobble: 0.5,
    storm: 0,
  },
  furious: {
    glow: [235, 52, 48],
    rim: [255, 120, 110],
    eye: [255, 70, 50],
    body: [14, 9, 11],
    skin: [165, 112, 102],
    sky: [34, 10, 15],
    foam: [240, 92, 88],
    sea: [9, 24, 33],
    light: 0.95,
    beam: 0,
    eyes: 1,
    detail: 0.62,
    trident: 1,
    reach: 1,
    halt: 0,
    roar: 1,
    hairLift: 1,
    hairLength: 1.15,
    swell: 1,
    speed: 1.9,
    charge: 0.25,
    bow: 0,
    sink: 0,
    wobble: 0.5,
    storm: 1,
  },
  sunken: {
    glow: [122, 132, 190],
    rim: [205, 215, 255],
    eye: [240, 245, 255],
    body: [6, 9, 15],
    skin: [92, 108, 138],
    sky: [17, 20, 33],
    foam: [170, 195, 225],
    sea: [6, 26, 38],
    light: 0.85,
    beam: 0,
    eyes: 1,
    detail: 0.34,
    trident: 0.3,
    reach: 0.6,
    halt: 1,
    roar: 0,
    hairLift: 0.3,
    hairLength: 1.5,
    swell: 1.15,
    speed: 0.9,
    charge: 0,
    bow: 0,
    sink: 0,
    wobble: 0.5,
    // Below 0.6, so there is steady lightning but no flashes or thunder (see PoseidonShadow).
    storm: 0.55,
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
