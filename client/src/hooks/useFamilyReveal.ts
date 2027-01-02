/**
 * @module hooks/useFamilyReveal
 *
 * The opening of the family tree: Poseidon in the dark, the light spreading over his family, the
 * gods flying to their places, and then everybody else, one generation after another.
 */
import { useCallback, useEffect, useState } from 'react';
import { reducedMotion } from '../utils/reducedMotion';

/** The steps of the opening, in order. */
const STAGES = ['dark', 'light', 'flight', 'parents', 'siblings', 'children', 'tree'] as const;
export type RevealStage = (typeof STAGES)[number];

/** When each stage starts, in ms after the picture has loaded. */
const STAGE_TIMES: [RevealStage, number][] = [
  ['light', 700],
  ['flight', 2450],
  ['parents', 3500],
  ['siblings', 3980],
  ['children', 4460],
  ['tree', 4940],
];

/**
 * Runs the opening once `start` is called.
 *
 * @param plays - False to begin with the finished tree. Reduced motion does that too.
 * @returns Whether a stage has been `reached`, and `start`, for when the picture has loaded.
 */
export function useFamilyReveal(plays: boolean) {
  const [stage, setStage] = useState<RevealStage>(() =>
    plays && !reducedMotion() ? 'dark' : 'tree',
  );
  const [isStarted, setIsStarted] = useState(false);

  useEffect(() => {
    if (!isStarted) return;
    const timers = STAGE_TIMES.map(([next, ms]) => setTimeout(() => setStage(next), ms));
    return () => timers.forEach(clearTimeout);
  }, [isStarted]);

  const reached = (wanted: RevealStage) => STAGES.indexOf(stage) >= STAGES.indexOf(wanted);
  const start = useCallback(() => setIsStarted(true), []);
  return { reached, start };
}
