/**
 * @module eval/evaluate
 *
 * Scores the chat against a list of test questions, so a change to the search
 * or the content can be measured instead of guessed. Each question says which
 * entry should answer it, or null when the museum should say "not found".
 *
 * The four results:
 * - correct: the right entry, or "not found" when null was expected
 * - wrongEntry: a different entry answered
 * - missed: "not found", but an entry was expected
 * - falseMatch: an entry answered, but "not found" was expected
 */

/** One test question and the entry that should answer it. */
export interface EvalQuestion {
  text: string;
  /** The entry id that should answer, or null for "not found". */
  expect: string | null;
}

/** What happened to one question. */
export type EvalOutcome = 'correct' | 'wrongEntry' | 'missed' | 'falseMatch';

/** One question that was not answered correctly. */
export interface EvalFailure {
  text: string;
  expected: string | null;
  got: string | null;
  outcome: Exclude<EvalOutcome, 'correct'>;
}

/** Totals for a whole run, plus every failure. */
export interface EvalReport {
  total: number;
  counts: Record<EvalOutcome, number>;
  /** Share of questions answered correctly, 0 to 100, one decimal place. */
  score: number;
  failures: EvalFailure[];
}

/** Works out the outcome for one question. */
export function classify(expected: string | null, got: string | null): EvalOutcome {
  if (expected === got) return 'correct';
  if (expected === null) return 'falseMatch';
  if (got === null) return 'missed';
  return 'wrongEntry';
}

/**
 * Asks every question and adds up the outcomes.
 *
 * @param questions - The test questions.
 * @param answer - Returns the entry id that answered a question, or null for "not found".
 */
export function evaluate(
  questions: EvalQuestion[],
  answer: (text: string) => string | null,
): EvalReport {
  const counts: Record<EvalOutcome, number> = {
    correct: 0,
    wrongEntry: 0,
    missed: 0,
    falseMatch: 0,
  };
  const failures: EvalFailure[] = [];

  for (const question of questions) {
    const got = answer(question.text);
    const outcome = classify(question.expect, got);
    counts[outcome] += 1;
    if (outcome !== 'correct') {
      failures.push({ text: question.text, expected: question.expect, got, outcome });
    }
  }

  const total = questions.length;
  const score = total === 0 ? 0 : Math.round((counts.correct / total) * 1000) / 10;
  return { total, counts, score, failures };
}

/**
 * Checks the parsed questions file and returns its questions.
 *
 * @throws {Error} If the file is not { "questions": [ { "text", "expect" } ] }.
 */
export function parseQuestions(data: unknown): EvalQuestion[] {
  const list = (data as { questions?: unknown } | null)?.questions;
  if (!Array.isArray(list) || list.length === 0) {
    throw new Error('Questions file must be { "questions": [ ... ] } with at least one question');
  }
  return list.map((item, index) => {
    const { text, expect } = (item ?? {}) as { text?: unknown; expect?: unknown };
    if (typeof text !== 'string' || text.trim() === '') {
      throw new Error(`Question ${index}: text must be a non-empty string`);
    }
    if (expect !== null && typeof expect !== 'string') {
      throw new Error(`Question ${index} ("${text}"): expect must be an entry id or null`);
    }
    return { text, expect };
  });
}
