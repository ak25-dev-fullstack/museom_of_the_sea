/**
 * @module engine/quiz
 *
 * Pure helpers for the exhibit quizzes (spec §9): find the question being asked, build its
 * choices, read an answer's choice id, and build the `quiz` field of the view (§13.3). The state
 * changes themselves (start, answer, stop, pause and resume) live in `turn.ts`, next to the other
 * turns, so every favour change still goes through one function there.
 */
import type { ChoiceView, TurnResponse } from '@museum/shared';
import type { QuizQuestion } from '../content/schemas/room.js';
import type { EngineContent, QuizState, VisitState } from './types.js';

/** Questions per quiz (one per entry). */
export const QUESTIONS_PER_QUIZ = 3;

/** Correct answers needed to pass and earn the exhibit's token (§9: 2 or 3). */
export const PASS_MARK = 2;

/** The option letters, in the fixed order they are shown (§9.1: not shuffled). */
const LETTERS = ['a', 'b', 'c'] as const;
type Letter = (typeof LETTERS)[number];

/** A quiz answer choice id: `q.<exhibitId>.<1-3>.<a|b|c>`. */
const ANSWER_ID = /^q\.([a-z0-9-]+)\.([1-3])\.([abc])$/;

/**
 * The question a quiz is on.
 *
 * @param content - The room content (the loader checks every exhibit has questions 1–3).
 * @param quiz - The quiz in progress.
 * @returns The question for `quiz.questionIndex`.
 */
export function questionFor(content: EngineContent, quiz: QuizState): QuizQuestion {
  const id = `q.${quiz.exhibitId}.${quiz.questionIndex + 1}`;
  const question = content.quiz.find((q) => q.id === id);
  if (!question) throw new Error(`No quiz question ${id} (content should have caught this)`);
  return question;
}

/**
 * The choices while a question is asked (§7.1): its three options in a/b/c order, labelled with
 * the option text, then `quiz.stop` and `leave`.
 *
 * @param content - The room content, for the fixed labels.
 * @param question - The question being asked.
 * @returns The choices for the view.
 */
export function quizChoices(content: EngineContent, question: QuizQuestion): ChoiceView[] {
  const { labels } = content.templates;
  return [
    ...LETTERS.map((letter) => ({
      id: `${question.id}.${letter}`,
      label: question.options[letter],
    })),
    { id: 'quiz.stop', label: labels.quizStop },
    { id: 'leave', label: labels.leave },
  ];
}

/**
 * Reads a quiz answer choice id.
 *
 * @param choiceId - A choice id, e.g. `q.warming-waters.1.b`.
 * @returns The question id and the letter, or `null` if it isn't a quiz answer.
 */
export function answerOf(choiceId: string): { questionId: string; letter: Letter } | null {
  const match = ANSWER_ID.exec(choiceId);
  if (!match) return null;
  return { questionId: `q.${match[1]}.${match[2]}`, letter: match[3] as Letter };
}

/**
 * The `quiz` field of the view (§13.3).
 *
 * @param state - The visit state after the turn.
 * @returns `null` with no quiz in progress or once the visit has ended; otherwise the exhibit, the
 *   question number (1–3) and whether the quiz is paused by the flood (D18).
 */
export function quizView(state: VisitState): TurnResponse['quiz'] {
  const { quiz, status } = state.changingSea;
  if (!quiz || status === 'ended') return null;
  return {
    exhibitId: quiz.exhibitId,
    questionNumber: (quiz.questionIndex + 1) as 1 | 2 | 3,
    of: QUESTIONS_PER_QUIZ,
    paused: state.flags.flooded,
  };
}
