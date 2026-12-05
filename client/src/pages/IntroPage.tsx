/**
 * @module pages/IntroPage
 *
 * The cinematic opening. A "gate" asks the visitor to enter (browsers only allow
 * sound after a click). Then the storm video plays (Poseidon rises from the
 * sea) with lightning and thunder, the title and tagline fade in while the guide
 * speaks a short welcome (captioned word by word), and finally the
 * "Begin your visit" button appears (plus "Continue your visit" when there is a
 * saved visit). The visitor can skip straight to the buttons at any time.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { StormAudio } from '../audio/stormAudio';
import { StormScene } from '../components/StormScene';
import { VoiceCaption } from '../components/VoiceCaption';
import { INTRO_COPY, INTRO_VOICE, INTRO_VOICE_CAPTIONS } from '../content/intro';
import { useLightning } from '../hooks/useLightning';
import './IntroPage.css';

/** The steps of the intro, in order. */
const STAGES = ['gate', 'storm', 'title', 'tagline', 'choices'] as const;
type Stage = (typeof STAGES)[number];

/**
 * When each stage starts, in ms after the visitor clicks "Enter". The title
 * waits until Poseidon has risen in the background video (about 2.5 s).
 */
const STAGE_TIMES: [Stage, number][] = [
  ['title', 2600],
  ['tagline', 4600],
  ['choices', 6800],
];

export interface IntroPageProps {
  /** Called when the visitor starts a new visit, with whether they left the sound on. */
  onBegin: (soundOn: boolean) => void;
  /** Called when the visitor continues a saved visit. Omit when there is none. */
  onContinue?: (soundOn: boolean) => void;
  /** Start with the buttons already showing. */
  skipToChoices?: boolean;
}

/** Full-screen storm intro that ends with the Begin / Continue choice. */
export function IntroPage({ onBegin, onContinue, skipToChoices = false }: IntroPageProps) {
  const [stage, setStage] = useState<Stage>(skipToChoices ? 'choices' : 'gate');
  const [skipped, setSkipped] = useState(skipToChoices);
  const [soundOn, setSoundOn] = useState(false);
  const audioRef = useRef<StormAudio | null>(null);
  /** The spoken welcome; created on the "Enter" click, when browsers allow sound. */
  const voiceRef = useRef<HTMLAudioElement | null>(null);
  /** The same element, as state, so the captions render once it exists. */
  const [voice, setVoice] = useState<HTMLAudioElement | null>(null);

  const audio = () => (audioRef.current ??= new StormAudio());
  const reached = (s: Stage) => STAGES.indexOf(stage) >= STAGES.indexOf(s);
  /** Moves forward to a stage, never backwards (so skipping is not undone by a timer). */
  const advanceTo = useCallback(
    (next: Stage) =>
      setStage((current) => (STAGES.indexOf(next) > STAGES.indexOf(current) ? next : current)),
    [],
  );
  const started = stage !== 'gate';
  const strike = useLightning(started, (strength) => audioRef.current?.thunder(strength));

  // Run the timed sequence once the visitor has entered.
  useEffect(() => {
    if (!started) return;
    const timers = STAGE_TIMES.map(([s, ms]) => setTimeout(() => advanceTo(s), ms));
    return () => timers.forEach(clearTimeout);
  }, [started, advanceTo]);

  // The guide speaks once he has risen, i.e. when the title appears.
  const titleShown = reached('title');
  useEffect(() => {
    if (!titleShown) return;
    // A missing file or a blocked play only means silence; the intro carries on.
    voiceRef.current?.play().catch(() => undefined);
  }, [titleShown]);

  // Stop the sound when leaving the intro, so the welcome never talks over the room.
  useEffect(
    () => () => {
      audioRef.current?.stop();
      voiceRef.current?.pause();
    },
    [],
  );

  const enter = () => {
    audio().start();
    if (!voiceRef.current) {
      voiceRef.current = new Audio(INTRO_VOICE);
      setVoice(voiceRef.current);
    }
    setSoundOn(true);
    advanceTo('storm');
  };

  /** Jumps to the end: Poseidon risen and the buttons showing. */
  const skip = () => {
    setSkipped(true);
    advanceTo('choices');
  };

  const toggleSound = () => {
    if (soundOn) {
      audio().setMuted(true);
    } else {
      audio().start();
      audio().setMuted(false);
    }
    if (voiceRef.current) voiceRef.current.muted = soundOn;
    setSoundOn(!soundOn);
  };

  return (
    <div className="intro">
      <StormScene
        flashKey={strike.key}
        boltX={strike.x}
        videoState={stage === 'gate' ? 'waiting' : skipped ? 'end' : 'play'}
      />

      {stage === 'gate' ? (
        <div className="intro__gate">
          <p className="intro__hint">{INTRO_COPY.soundHint}</p>
          <button type="button" className="intro__button" onClick={enter} autoFocus>
            {INTRO_COPY.begin}
          </button>
        </div>
      ) : (
        <main className="intro__content">
          {reached('title') && <h1 className="intro__title">{INTRO_COPY.title}</h1>}
          {reached('tagline') && <p className="intro__tagline">{INTRO_COPY.tagline}</p>}
          {reached('choices') && (
            <div className="intro__choices">
              <button
                type="button"
                className="intro__button intro__button--primary"
                onClick={() => onBegin(soundOn)}
              >
                {INTRO_COPY.newVisit}
              </button>
              {onContinue && (
                <button type="button" className="intro__button" onClick={() => onContinue(soundOn)}>
                  {INTRO_COPY.continueVisit}
                </button>
              )}
            </div>
          )}
        </main>
      )}

      <VoiceCaption audio={voice} cues={INTRO_VOICE_CAPTIONS} />

      {started && (
        <div className="intro__controls">
          <button
            type="button"
            className="intro__control"
            onClick={toggleSound}
            aria-pressed={soundOn}
          >
            {soundOn ? 'Sound on' : 'Sound off'}
          </button>
          {!reached('choices') && (
            <button type="button" className="intro__control" onClick={skip}>
              {INTRO_COPY.skip}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
