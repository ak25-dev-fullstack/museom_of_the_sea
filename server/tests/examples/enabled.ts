/**
 * @module tests/examples/enabled
 *
 * The example conversations that plain `npm test` (and so CI) runs. It starts empty, because
 * nothing is built yet. Each engine or API slice adds the ids of the examples it makes pass, in
 * its own pull request, so CI stays green and a passing example can't silently break later.
 *
 * `npm run test:examples` always runs **all** examples, whatever this list says.
 *
 * @example
 * export const enabledExamples: readonly string[] = ['01-start-visit', '02-exhibit-walkthrough'];
 */
export const enabledExamples: readonly string[] = [
  '01-start-visit',
  '02-exhibit-walkthrough',
  '03-question-year-and-category',
  '04-what-are-humans-doing',
  '05-repeated-questions',
  '06-no-match',
  '07-off-topic',
  '08-rude-to-flood',
  '09-flood-and-repentance',
  '10-quiz',
  '11-leave-and-endings',
  '12-validation-edge-cases',
  '13-meta-and-no-need',
  '14-count-and-list',
  '15-exhibit-context',
  '16-list-one-match',
  '17-list-during-quiz',
  '19-follow-ups',
];
