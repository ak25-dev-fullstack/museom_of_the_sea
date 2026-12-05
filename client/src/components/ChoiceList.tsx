/**
 * @module ChoiceList
 *
 * The buttons for the choices the server currently offers. Quiz answers are
 * shown as lettered options under a "Question n of 3" heading.
 */
import type { ChoiceView, TurnResponse } from '@museum/shared';

interface ChoiceListProps {
  choices: ChoiceView[];
  /** The quiz in progress, if any (from the view). */
  quiz: TurnResponse['quiz'];
  /** Disables every button, e.g. while a request is in flight. */
  disabled?: boolean;
  onChoose: (choice: ChoiceView) => void;
}

/** Quiz answers have ids like `q.warming-waters.1.b`. */
const isQuizOption = (id: string) => id.startsWith('q.');

/** Ways out that are styled quietly, so the main choices stand out. */
const QUIET = new Set(['leave', 'hub', 'quiz.stop']);

/**
 * Renders the available choices.
 *
 * @param props - The component props.
 * @returns The choice list, or nothing when there are no choices.
 */
export default function ChoiceList({ choices, quiz, disabled, onChoose }: ChoiceListProps) {
  if (choices.length === 0) return null;
  const options = choices.filter((c) => isQuizOption(c.id));
  const others = choices.filter((c) => !isQuizOption(c.id));

  const button = (choice: ChoiceView, className: string, prefix?: string) => (
    <button
      key={choice.id}
      type="button"
      className={className}
      disabled={disabled}
      onClick={() => onChoose(choice)}
    >
      {prefix && (
        <span className="quiz-option-letter" aria-hidden="true">
          {prefix}
        </span>
      )}
      {choice.label}
    </button>
  );

  return (
    <nav className="choice-list" aria-label={quiz ? 'Quiz answers' : 'What to do next'}>
      {quiz && options.length > 0 && (
        <div
          className="quiz-options"
          role="group"
          aria-label={`Question ${quiz.questionNumber} of ${quiz.of}`}
        >
          <p className="quiz-progress">
            Question {quiz.questionNumber} of {quiz.of}
          </p>
          {options.map((c) => button(c, 'quiz-option', c.id.slice(-1).toUpperCase()))}
        </div>
      )}
      <div className="choice-buttons">
        {others.map((c) =>
          button(
            c,
            QUIET.has(c.id)
              ? 'choice-btn choice-btn-quiet'
              : c.id === 'apologise'
                ? 'choice-btn choice-btn-urgent'
                : 'choice-btn',
          ),
        )}
      </div>
    </nav>
  );
}
