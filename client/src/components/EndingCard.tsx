/**
 * @module EndingCard
 *
 * Shown when the visitor leaves the room: the ending they reached, the tokens
 * they earned, everything they learned (with sources), and a way to start again.
 */
import type { TurnResponse } from '@museum/shared';
import { VISIT_COPY } from '../content/guide';
import FactCard from './FactCard';
import Trident from './icons/Trident';

interface EndingCardProps {
  view: TurnResponse;
  onNewVisit: () => void;
}

/**
 * Renders the ending.
 *
 * @param props - The component props.
 * @returns The ending card, or nothing if the visit has not ended.
 */
export default function EndingCard({ view, onNewVisit }: EndingCardProps) {
  if (!view.ending) return null;
  const titles = new Map(view.progress.exhibits.map((e) => [e.id, e.title]));
  const { title, tokens } = view.ending;

  return (
    <section className="ending-card" aria-labelledby="ending-title">
      <Trident size={36} className="ending-trident" />
      <p className="ending-eyebrow">Your ending</p>
      <h2 id="ending-title" className="ending-title">
        {title}
      </h2>
      <p className="ending-tokens">
        {tokens.length === 0
          ? 'You earned no tokens this time.'
          : `Tokens earned: ${tokens.map((t) => titles.get(t) ?? t).join(', ')}.`}
      </p>

      {view.facts.length > 0 && (
        <>
          <h3 className="ending-heading">{VISIT_COPY.learned}</h3>
          <div className="ending-facts">
            {view.facts.map((fact) => (
              <FactCard key={fact.eventId} fact={fact} />
            ))}
          </div>
        </>
      )}

      <button type="button" className="intro__button ending-again" onClick={onNewVisit}>
        {VISIT_COPY.newVisit}
      </button>
    </section>
  );
}
