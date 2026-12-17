/**
 * @module eval/evaluate
 *
 * Scores the chat against a list of test questions, so a change to the search
 * or the content can be measured instead of guessed. Each question says what
 * should answer it (see {@link Expected}).
 *
 * The four results:
 * - correct: the right entry, or "not found" when null was expected
 * - wrongEntry: a different entry answered
 * - missed: "not found", but an entry was expected
 * - falseMatch: an entry answered, but "not found" was expected
 */
import type { ChatReply } from '@museum/shared';

/**
 * What should answer a question:
 * - an entry id, e.g. "god_zeus"
 * - a list of entry ids, when any of them is right ("Tell me about tsunamis")
 * - a reply kind with no entry: "smallTalk", "help" or "insult"
 * - null for "not found"
 */
export type Expected = string | string[] | null;

/** The reply kinds a question may expect instead of an entry id. */
export const EXPECTED_KINDS: readonly string[] = ['smallTalk', 'help', 'insult'];

/** One test question and what should answer it. */
export interface EvalQuestion {
  text: string;
  expect: Expected;
  /** Optional kind of input, e.g. "Misspellings". The report gives a score for each. */
  group?: string;
}

/** What happened to one question. */
export type EvalOutcome = 'correct' | 'wrongEntry' | 'missed' | 'falseMatch';

/** One question that was not answered correctly. */
export interface EvalFailure {
  text: string;
  expected: Expected;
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
  /** Questions and correct answers for each group, in the order groups first appear. */
  groups: { group: string; total: number; correct: number }[];
}

/** Works out the outcome for one question. */
export function classify(expected: Expected, got: string | null): EvalOutcome {
  const accepted: (string | null)[] = Array.isArray(expected) ? expected : [expected];
  if (accepted.includes(got)) return 'correct';
  if (expected === null) return 'falseMatch';
  if (got === null) return 'missed';
  return 'wrongEntry';
}

/**
 * What the eval compares for one reply: the entry id of a museum answer,
 * null for "not found", or the kind of any other reply ("smallTalk").
 */
export function replyResult(reply: ChatReply): string | null {
  if (reply.kind === 'answer') return reply.citation?.entryId ?? null;
  if (reply.kind === 'notFound') return null;
  return reply.kind;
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
  const groups = new Map<string, { group: string; total: number; correct: number }>();

  for (const question of questions) {
    const got = answer(question.text);
    const outcome = classify(question.expect, got);
    counts[outcome] += 1;
    if (outcome !== 'correct') {
      failures.push({ text: question.text, expected: question.expect, got, outcome });
    }
    if (question.group !== undefined) {
      const totals = groups.get(question.group) ?? { group: question.group, total: 0, correct: 0 };
      totals.total += 1;
      if (outcome === 'correct') totals.correct += 1;
      groups.set(question.group, totals);
    }
  }

  const total = questions.length;
  const score = total === 0 ? 0 : Math.round((counts.correct / total) * 1000) / 10;
  return { total, counts, score, failures, groups: [...groups.values()] };
}

function isExpected(value: unknown): value is Expected {
  if (value === null) return true;
  if (typeof value === 'string') return value.trim() !== '';
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((item) => typeof item === 'string' && item.trim() !== '')
  );
}

/**
 * Checks the parsed questions file and returns its questions.
 *
 * @throws {Error} If the file is not { "questions": [ { "text", "expect", "group"? } ] }.
 */
export function parseQuestions(data: unknown): EvalQuestion[] {
  const list = (data as { questions?: unknown } | null)?.questions;
  if (!Array.isArray(list) || list.length === 0) {
    throw new Error('Questions file must be { "questions": [ ... ] } with at least one question');
  }
  return list.map((item, index) => {
    const { text, expect, group } = (item ?? {}) as {
      text?: unknown;
      expect?: unknown;
      group?: unknown;
    };
    if (typeof text !== 'string' || text.trim() === '') {
      throw new Error(`Question ${index}: text must be a non-empty string`);
    }
    if (!isExpected(expect)) {
      throw new Error(
        `Question ${index} ("${text}"): expect must be an entry id, a list of entry ids, a kind or null`,
      );
    }
    if (group !== undefined && (typeof group !== 'string' || group.trim() === '')) {
      throw new Error(`Question ${index} ("${text}"): group must be a non-empty string`);
    }
    return group === undefined ? { text, expect } : { text, expect, group };
  });
}
