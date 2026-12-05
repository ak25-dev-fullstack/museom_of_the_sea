/**
 * @module pages/VisitPage
 *
 * The conversation with the guide in the changing sea room. It puts the team's
 * chat components (header, chat feed, message bubbles, starter chips, thinking
 * indicator) together with what the API sends each turn: choices, the quiz,
 * mood and tokens, the journal, the ending, and the flood, which brings back
 * the storm from the intro until the visitor apologises.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import ChatFeed from '../components/ChatFeed';
import ChoiceList from '../components/ChoiceList';
import Composer from '../components/Composer';
import EndingCard from '../components/EndingCard';
import Nav from '../components/Header';
import Journal from '../components/Journal';
import StarterChips from '../components/StarterChips';
import { StormScene } from '../components/StormScene';
import ThinkingIndicator from '../components/ThinkingIndicator';
import VisitStatus from '../components/VisitStatus';
import { StormAudio } from '../audio/stormAudio';
import { useGuideVoice } from '../audio/useGuideVoice';
import { VISIT_COPY } from '../content/guide';
import { useLightning } from '../hooks/useLightning';
import type { Visit } from '../state/useVisit';
import './VisitPage.css';

export interface VisitPageProps {
  visit: Visit;
  /** Whether the visitor left the sound on in the intro (used for the flood's thunder). */
  soundOn: boolean;
}

/** How long the storm takes to fade away after the visitor apologises (ms). */
const CALM_FADE_MS = 1600;

/** How long a toast ("You earned a token", "Copied") stays up (ms). */
const TOAST_MS = 3500;

/**
 * Brings the storm in while the room is flooded and fades it out afterwards.
 *
 * @param flooded - Whether the room is flooded now.
 * @param soundOn - Whether to play the storm sounds.
 * @returns Whether to show the storm, and whether it is fading out.
 */
function useFloodStorm(flooded: boolean, soundOn: boolean) {
  const [shown, setShown] = useState(flooded);
  const audioRef = useRef<StormAudio | null>(null);

  // Adjust state while rendering (React's pattern for deriving state from props).
  if (flooded && !shown) setShown(true);

  useEffect(() => {
    if (flooded) {
      if (soundOn) (audioRef.current ??= new StormAudio()).start();
      return;
    }
    audioRef.current?.stop();
    audioRef.current = null;
    const timer = setTimeout(() => setShown(false), CALM_FADE_MS);
    return () => clearTimeout(timer);
  }, [flooded, soundOn]);

  useEffect(() => () => audioRef.current?.stop(), []);

  const strike = useLightning(flooded, (strength) => audioRef.current?.thunder(strength));
  return { shown, fading: shown && !flooded, strike };
}

/**
 * Renders the visit screen.
 *
 * @param props - The component props.
 * @returns The visit page.
 */
export function VisitPage({ visit, soundOn }: VisitPageProps) {
  const { state, begin, sendText, choose, retry, dismissError } = visit;
  const { view, messages, journal, error } = state;
  const loading = state.status === 'loading';
  const flooded = view?.status === 'flooded';
  const ended = view?.status === 'ended';

  const [journalOpen, setJournalOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; key: number } | null>(null);
  const storm = useFloodStorm(flooded, soundOn);
  useGuideVoice(view, soundOn);

  const showToast = useCallback(
    (text: string) => setToast((prev) => ({ text, key: (prev?.key ?? 0) + 1 })),
    [],
  );

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  // Celebrate a token the turn it is earned (adjusting state while rendering, not in an effect).
  const tokenTurn = view?.effects.includes('token') ? view.turn : null;
  const [celebrated, setCelebrated] = useState<number | null>(null);
  if (tokenTurn !== null && tokenTurn !== celebrated) {
    setCelebrated(tokenTurn);
    showToast(VISIT_COPY.tokenEarned);
  }

  const copy = useCallback(
    (text: string) => {
      navigator.clipboard?.writeText(text).then(
        () => showToast('Copied'),
        () => undefined,
      );
    },
    [showToast],
  );

  const closeJournal = useCallback(() => setJournalOpen(false), []);
  const newVisit = useCallback(() => {
    setJournalOpen(false);
    void begin();
  }, [begin]);

  const canType = view?.input.mode === 'both';

  return (
    <div
      className={`ocean-bg visit${flooded ? ' visit--flooded' : ''}`}
      data-mood={view?.progress.favourBand}
    >
      <div className="ocean-glow" aria-hidden="true" />

      {storm.shown && (
        <div className={storm.fading ? 'visit__storm visit__storm--fading' : 'visit__storm'}>
          <StormScene flashKey={storm.strike.key} boltX={storm.strike.x} videoState="end" />
        </div>
      )}

      <Nav onNewAudience={newVisit} />

      <div className="visit__scroll">
        <ChatFeed messages={messages} onCopy={copy}>
          {view && !loading && (
            <ChoiceList choices={view.choices} quiz={view.quiz} onChoose={(c) => void choose(c)} />
          )}
          {loading && <ThinkingIndicator />}
          {error && (
            <div className="visit-error" role="alert">
              <p>{error.message}</p>
              <div className="visit-error-actions">
                {error.canRetry && (
                  <button type="button" className="choice-btn" onClick={() => void retry()}>
                    {VISIT_COPY.tryAgain}
                  </button>
                )}
                {(error.needsNewVisit || !view) && (
                  <button type="button" className="choice-btn" onClick={newVisit}>
                    {VISIT_COPY.newVisit}
                  </button>
                )}
                {view && (
                  <button
                    type="button"
                    className="choice-btn choice-btn-quiet"
                    onClick={dismissError}
                  >
                    Dismiss
                  </button>
                )}
              </div>
            </div>
          )}
          {ended && view && <EndingCard view={view} onNewVisit={newVisit} />}
        </ChatFeed>
      </div>

      {view && !ended && (
        <footer className="visit-dock">
          {flooded && (
            <div className="flood-banner" role="alert">
              <strong>{VISIT_COPY.floodTitle}</strong>
              <span>{VISIT_COPY.floodHint}</span>
            </div>
          )}
          <VisitStatus
            progress={view.progress}
            journalCount={journal.length}
            onOpenJournal={() => setJournalOpen(true)}
          />
          {!flooded && (
            <StarterChips
              prompts={view.suggestions}
              disabled={loading}
              onSelectPrompt={(prompt) => void sendText(prompt)}
            />
          )}
          {canType && (
            <Composer
              maxLength={view.input.maxLength}
              label={VISIT_COPY.composerLabel}
              placeholder={flooded ? 'Say sorry…' : VISIT_COPY.composerPlaceholder}
              disabled={loading}
              onSend={sendText}
            />
          )}
        </footer>
      )}

      {toast && (
        <div key={toast.key} className="visit-toast" role="status">
          {toast.text}
        </div>
      )}

      {journalOpen && view && (
        <Journal facts={journal} exhibits={view.progress.exhibits} onClose={closeJournal} />
      )}
    </div>
  );
}
