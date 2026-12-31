/**
 * @module components/StoneSpell
 *
 * Medusa's easter egg: the page turns to stone, and the visitor taps it until it breaks. A native
 * modal `<dialog>`, so it covers everything, keeps the keyboard focus, and Escape ends it at once.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, SyntheticEvent } from 'react';
import { ALL_CRACKS, FIRST_CRACKS, SHARDS } from './stoneShards';
import './StoneSpell.css';

/** What to do next, after each tap. The tap after the last hint breaks the stone. */
const HINTS = ['Tap the stone to break free', 'It cracks. Tap again', 'Once more'];
const TAPS_TO_BREAK = HINTS.length;
/** How long his last words stay on the screen. */
const LAST_WORDS_MS = 3000;

export interface StoneSpellProps {
  /** Called when the stone sets, and on every tap. `strength` goes from 0 to 1, the final break. */
  onCrack?: (strength: number) => void;
  /** Called when the stone breaks, so the page behind can move again. */
  onBreak: () => void;
  /** Called at the end, or as soon as the visitor presses Escape. */
  onDone: () => void;
}

export function StoneSpell({ onCrack, onBreak, onDone }: StoneSpellProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [taps, setTaps] = useState(0);
  const isBroken = taps >= TAPS_TO_BREAK;

  // A layout effect, because the dialog must close while it is still on the page to give the
  // focus back.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  // The effects below read the newest functions from here, so a new one does not run them again.
  const latest = useRef({ onCrack, onDone });
  useEffect(() => {
    latest.current = { onCrack, onDone };
  }, [onCrack, onDone]);

  useEffect(() => {
    latest.current.onCrack?.(0.3);
  }, []);

  useEffect(() => {
    if (!isBroken) return undefined;
    const timer = setTimeout(() => latest.current.onDone(), LAST_WORDS_MS);
    return () => clearTimeout(timer);
  }, [isBroken]);

  function handleTap() {
    if (isBroken) {
      onDone();
      return;
    }
    const next = taps + 1;
    setTaps(next);
    onCrack?.(next / TAPS_TO_BREAK);
    if (next === TAPS_TO_BREAK) onBreak();
  }

  function handleCancel(event: SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault();
    onDone();
  }

  return (
    <dialog
      ref={dialogRef}
      className="stone-spell"
      data-taps={taps}
      aria-labelledby={titleId}
      onCancel={handleCancel}
    >
      {isBroken ? (
        <div aria-hidden="true">
          {SHARDS.map((shard) => (
            <div
              key={shard.clipPath}
              className="stone-spell__shard"
              style={
                {
                  clipPath: shard.clipPath,
                  transformOrigin: shard.origin,
                  animationDelay: `${shard.delay}ms`,
                  '--drift': `${shard.drift}vw`,
                  '--spin': `${shard.spin}deg`,
                } as CSSProperties
              }
            />
          ))}
        </div>
      ) : (
        <div className="stone-spell__stone" aria-hidden="true">
          <svg className="stone-spell__cracks" viewBox="0 0 100 100" preserveAspectRatio="none">
            {taps >= 1 && <path d={FIRST_CRACKS} />}
            {taps >= 2 && <path d={ALL_CRACKS} />}
          </svg>
        </div>
      )}

      <div className="stone-spell__words" role="status">
        <p id={titleId} className="stone-spell__title">
          {isBroken ? 'I did warn you not to look.' : 'You looked at Medusa'}
        </p>
        {!isBroken && <p className="stone-spell__hint">{HINTS[taps]}</p>}
      </div>

      <button
        type="button"
        className="stone-spell__tap"
        aria-label={isBroken ? 'Return to Poseidon' : 'Break the stone'}
        onClick={handleTap}
      />
    </dialog>
  );
}
