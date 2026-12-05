/**
 * @module hooks/useLightning
 *
 * Random lightning for the storm: a strike every 5–11 seconds at a random
 * place, with thunder a moment later (light travels faster than sound).
 * Used by the intro and by the flood on the visit screen.
 */
import { useEffect, useState } from 'react';

/** Random number between min and max. */
const between = (min: number, max: number) => min + Math.random() * (max - min);

/** One strike: `key` changes on every strike, `x` is the bolt's position in % of the width. */
export interface Strike {
  key: number;
  x: number;
}

/**
 * Runs the lightning while `active` is true.
 *
 * @param active - Whether the storm is on.
 * @param onThunder - Called for each thunder clap with a strength of 0.5–1.
 * @returns The latest strike, to pass to `StormScene` as `flashKey` and `boltX`.
 */
export function useLightning(active: boolean, onThunder?: (strength: number) => void): Strike {
  const [strike, setStrike] = useState<Strike>({ key: 0, x: 30 });

  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout>;
    const strikeNow = (first: boolean) => {
      setStrike((s) => ({ key: s.key + 1, x: between(10, 85) }));
      timer = setTimeout(
        () => {
          onThunder?.(first ? 1 : between(0.5, 1));
          timer = setTimeout(() => strikeNow(false), between(5000, 11000));
        },
        between(150, 900),
      );
    };
    timer = setTimeout(() => strikeNow(true), 600);
    return () => clearTimeout(timer);
    // onThunder is read when a strike happens; restarting the storm when it changes would skip strikes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  return strike;
}
