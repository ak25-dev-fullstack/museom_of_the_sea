/**
 * @module VisitStatus
 *
 * A slim bar above the composer: the guide's mood (as a word, never a number:
 * the API only sends a band), the tokens earned, and the button that opens the journal.
 */
import type { TurnResponse } from '@museum/shared';
import { GUIDE_NAME, MOOD_WORDS, VISIT_COPY } from '../content/guide';
import Book from './icons/Book';

interface VisitStatusProps {
  progress: TurnResponse['progress'];
  /** How many facts the journal holds. */
  journalCount: number;
  onOpenJournal: () => void;
}

/**
 * Renders the mood, the token row and the journal button.
 *
 * @param props - The component props.
 * @returns The status bar.
 */
export default function VisitStatus({ progress, journalCount, onOpenJournal }: VisitStatusProps) {
  const { favourBand, exhibits, tokens } = progress;
  return (
    <div className="visit-status">
      <p className="mood" data-band={favourBand}>
        <span className="mood-dot" aria-hidden="true" />
        {GUIDE_NAME} is <strong>{MOOD_WORDS[favourBand]}</strong>
      </p>

      <p className="tokens" aria-label={`${tokens} of ${exhibits.length} tokens earned`}>
        <span aria-hidden="true">
          {exhibits.map((e) => (
            <span
              key={e.id}
              className={e.token ? 'token token-earned' : 'token'}
              title={`${e.title}${e.token ? ': token earned' : ''}`}
            />
          ))}
        </span>
        <span className="tokens-count" aria-hidden="true">
          {tokens}/{exhibits.length}
        </span>
      </p>

      <button type="button" className="journal-btn" onClick={onOpenJournal}>
        <Book size={16} />
        {VISIT_COPY.journal}
        {journalCount > 0 && <span className="journal-count">{journalCount}</span>}
      </button>
    </div>
  );
}
