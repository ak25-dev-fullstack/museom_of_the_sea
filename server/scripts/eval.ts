/**
 * `npm run eval -w server`: asks every test question in Learning Mode and
 * prints how many found the right entry.
 *
 * - eval/questions.json: the tuning set. Change the search or keywords until
 *   this goes up.
 * - eval/heldout.json: the held-out set. Never tune on it. If a change makes
 *   this go down, undo the change.
 * - eval/coverage.json: the 222 messages from the Backend Input Coverage
 *   report (15 Dec), by kind of input. It shows which kinds of message work.
 * - eval/chatbot100.json: the 100 questions of B-68, asked as a visitor would.
 *   Here a loose match counts as "not found", because the AI answers it.
 *
 * It only reports. It never fails the build, so it is not part of `npm test`.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { answerMessage } from '../src/services/chatService.js';
import { evaluate, parseQuestions, replyResult, type Expected } from '../src/eval/evaluate.js';

const QUESTION_FILES = ['questions.json', 'heldout.json', 'coverage.json', 'chatbot100.json'];

/** The set that is scored as if the AI fallback is on. */
const AI_FILE = 'chatbot100.json';

/** The entry id that answered, the kind of a reply with no entry, or null for "not found". */
function answer(text: string): string | null {
  return replyResult(answerMessage(text, 'learning'));
}

/** The same, but null for a loose match: with the AI on, the AI answers it. */
function answerWithAi(text: string): string | null {
  return answerMessage(text, 'learning').isLoose ? null : answer(text);
}

/** "god_zeus", "god_zeus or god_hades", or "not found". */
function describe(expected: Expected): string {
  if (expected === null) return 'not found';
  return Array.isArray(expected) ? expected.join(' or ') : expected;
}

for (const fileName of QUESTION_FILES) {
  const filePath = fileURLToPath(new URL(`../eval/${fileName}`, import.meta.url));
  const questions = parseQuestions(JSON.parse(readFileSync(filePath, 'utf8')));
  const report = evaluate(questions, fileName === AI_FILE ? answerWithAi : answer);

  console.info(`\n${fileName}`);
  console.info(`  Score: ${report.score}% (${report.counts.correct} of ${report.total} correct)`);
  console.info(`  wrong entry: ${report.counts.wrongEntry}`);
  console.info(`  missed:      ${report.counts.missed} (said "not found", but an entry exists)`);
  console.info(`  false match: ${report.counts.falseMatch} (answered an off-topic question)`);

  for (const { group, total, correct } of report.groups) {
    console.info(`  ${group}: ${correct} of ${total}`);
  }

  for (const failure of report.failures) {
    const got = failure.got ?? 'not found';
    const expected = describe(failure.expected);
    console.info(`  [${failure.outcome}] "${failure.text}" -> ${got} (expected ${expected})`);
  }
}
