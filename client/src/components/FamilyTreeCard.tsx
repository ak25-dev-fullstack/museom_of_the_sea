import { Fragment, useEffect, useId, useRef } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { RELATIVES, portraitOf, type RelativeId } from '../content/familyTree';
import type { ChatMode } from '../types/museumOfTheSea';
import './FamilyTreeCard.css';

export interface FamilyTreeCardProps {
  /** Whose card it is. */
  id: RelativeId;
  /** Immersion Mode has Poseidon's words about them, and Learning Mode the sources. */
  mode: ChatMode;
  /** The side of the screen it is on, so it never covers the person in the tree. */
  side: 'left' | 'right';
  /** Called when the visitor chooses a relative named on the card. */
  onChoose: (id: RelativeId) => void;
  /** Called with 1 for the next person, or -1 for the one before. */
  onStep: (by: 1 | -1) => void;
  onClose: () => void;
}

/** What a partner is called on the card. Everyone else is "Married". */
const PARTNER_LABEL: Partial<Record<RelativeId, string>> = {
  amphitrite: 'Husband',
  poseidon: 'Wife',
};

/** One person up close: their picture, their story and their family. */
export default function FamilyTreeCard({
  id,
  mode,
  side,
  onChoose,
  onStep,
  onClose,
}: FamilyTreeCardProps) {
  const person = RELATIVES[id];
  const cardRef = useRef<HTMLElement>(null);
  const nameRef = useRef<HTMLHeadingElement>(null);
  const nameId = useId();

  // Every new person starts at the top, and a screen reader hears their name.
  useEffect(() => {
    if (cardRef.current) cardRef.current.scrollTop = 0;
    nameRef.current?.focus({ preventScroll: true });
  }, [id]);

  const linksTo = (ids: readonly RelativeId[] = []) =>
    ids.map((relative) => (
      <button
        key={relative}
        type="button"
        className="family-card__relative"
        onClick={() => onChoose(relative)}
      >
        {RELATIVES[relative].name}
      </button>
    ));

  /** The rows of facts. One with nothing in it is left out. */
  const facts: [label: string, value: ReactNode][] = [];
  if (person.parents) {
    facts.push([
      'Parents',
      <>
        {linksTo(person.parents)}
        {person.otherParent && <span>and {person.otherParent}</span>}
      </>,
    ]);
  }
  if (person.partner) facts.push([PARTNER_LABEL[id] ?? 'Married', linksTo([person.partner])]);
  if (person.children || person.otherChildren) {
    facts.push([
      'Children',
      <>
        {linksTo(person.children)}
        {person.otherChildren && <div>{person.otherChildren}</div>}
      </>,
    ]);
  }

  return (
    <aside
      ref={cardRef}
      className={`family-card family-card--${side}`}
      style={{ '--relative-colour': person.colour } as CSSProperties}
      aria-labelledby={nameId}
    >
      <div className="family-card__bar">
        <button type="button" aria-label="Previous relative" onClick={() => onStep(-1)}>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M12 4l-6 6 6 6" />
          </svg>
        </button>
        <button type="button" aria-label="Next relative" onClick={() => onStep(1)}>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M8 4l6 6-6 6" />
          </svg>
        </button>
        <button type="button" aria-label="Close" onClick={onClose}>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M5 5l10 10M15 5L5 15" />
          </svg>
        </button>
      </div>

      <img
        className="family-card__picture"
        src={portraitOf(id)}
        alt={`Portrait of ${person.name}`}
      />

      <div className="family-card__words">
        <h3 id={nameId} ref={nameRef} className="family-card__name" tabIndex={-1}>
          {person.name}
        </h3>
        <p className="family-card__role">{person.role}</p>
        {mode === 'immersion' && <p className="family-card__quote">“{person.quote}”</p>}
        {person.story.map((paragraph) => (
          <p key={paragraph} className="family-card__story">
            {paragraph}
          </p>
        ))}
        <dl className="family-card__facts">
          {facts.map(([label, value]) => (
            <Fragment key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </Fragment>
          ))}
          {mode === 'learning' && (
            <>
              <dt className="family-card__source">Told by</dt>
              <dd className="family-card__source">{person.source}</dd>
            </>
          )}
          <dt className="family-card__source">Picture</dt>
          <dd className="family-card__source">{person.picture}</dd>
        </dl>
      </div>
    </aside>
  );
}
