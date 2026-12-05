/**
 * @module Journal
 *
 * A side panel with the visitor's progress through each exhibit and every fact
 * they have been shown this visit, with sources. Opens over the chat; Escape or
 * the Close button shuts it and focus returns to where it was.
 */
import { useEffect, useRef } from 'react';
import type { Fact, TurnResponse } from '@museum/shared';
import { VISIT_COPY } from '../content/guide';
import FactCard from './FactCard';

interface JournalProps {
  facts: Fact[];
  exhibits: TurnResponse['progress']['exhibits'];
  onClose: () => void;
}

/**
 * Renders the journal panel as a modal dialog.
 *
 * @param props - The component props.
 * @returns The journal.
 */
export default function Journal({ facts, exhibits, onClose }: JournalProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, [onClose]);

  return (
    <div className="journal-backdrop" onClick={onClose}>
      <aside
        className="journal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="journal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="journal-header">
          <h2 id="journal-title">{VISIT_COPY.journal}</h2>
          <button ref={closeRef} type="button" className="journal-close" onClick={onClose}>
            Close
          </button>
        </header>

        <h3 className="journal-heading">Exhibits</h3>
        <ul className="journal-exhibits">
          {exhibits.map((e) => (
            <li key={e.id}>
              <span>{e.title}</span>
              <span className="journal-exhibit-progress">
                {e.entriesSeen}/3 seen{e.token ? ' · token' : ''}
              </span>
            </li>
          ))}
        </ul>

        <h3 className="journal-heading">{VISIT_COPY.learned}</h3>
        {facts.length === 0 ? (
          <p className="journal-empty">{VISIT_COPY.journalEmpty}</p>
        ) : (
          <div className="journal-facts">
            {facts.map((fact) => (
              <FactCard key={fact.eventId} fact={fact} />
            ))}
          </div>
        )}
      </aside>
    </div>
  );
}
