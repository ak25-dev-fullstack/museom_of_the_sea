/**
 * Engine tests for the quiz and tokens (spec §9, §10; engine slice 4): `quiz.start`, answers,
 * pass and fail, review and retry, `quiz.stop`, `leave` during a quiz, typed text during a quiz,
 * the flood pausing a quiz (D18), the `quiz` field, and the three endings reached through real
 * quizzes. The correct letters are copied from spec §9.1 on purpose, not read from `quiz.json`, so
 * a wrong edit to the content file fails here.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/loader.js';
import { restoreView, startVisit, takeTurn, type VisitState } from '../../src/engine/index.js';

const content = loadContent();
const SESSION = '22222222-2222-4222-8222-222222222222';
const { replies } = content.templates;

/** Correct letters per exhibit, copied by hand from spec §9.1. */
const CORRECT = {
  'warming-waters': ['b', 'a', 'c'],
  'ice-poles': ['a', 'c', 'b'],
  'storms-floods': ['a', 'b', 'c'],
  'rising-seas': ['b', 'a', 'c'],
  mortals: ['b', 'a', 'c'],
} as const;
type ExhibitId = keyof typeof CORRECT;

/** A wrong letter for a question. */
const wrong = (ex: ExhibitId, n: 0 | 1 | 2) => (CORRECT[ex][n] === 'a' ? 'b' : 'a');

const HUB_CHOICES = [
  'exhibit.warming-waters',
  'exhibit.ice-poles',
  'exhibit.storms-floods',
  'exhibit.rising-seas',
  'exhibit.mortals',
  'leave',
];

function fresh(seed = 42): VisitState {
  return startVisit(content, { sessionId: SESSION, seed }).state;
}

function turn(state: VisitState, input: Parameters<typeof takeTurn>[2]) {
  const result = takeTurn(content, state, input);
  if (!result.ok) throw new Error(`turn refused: ${result.refusal} (${JSON.stringify(input)})`);
  return result;
}

const choose = (state: VisitState, choiceId: string) => turn(state, { type: 'choice', choiceId });
const ask = (state: VisitState, text: string) => turn(state, { type: 'text', text });
const ids = (r: { response: { choices: { id: string }[] } }) => r.response.choices.map((c) => c.id);
const question = (ex: string, n: number) => content.quiz.find((q) => q.id === `q.${ex}.${n}`)!;
const options = (ex: string, n: number) => [
  `q.${ex}.${n}.a`,
  `q.${ex}.${n}.b`,
  `q.${ex}.${n}.c`,
  'quiz.stop',
  'leave',
];

/** Walks all three entries of an exhibit. */
function walk(state: VisitState, ex: ExhibitId): VisitState {
  let s = choose(state, `exhibit.${ex}`).state;
  s = choose(s, 'next').state;
  return choose(s, 'next').state;
}

/** Walks an exhibit and starts its quiz. */
function started(ex: ExhibitId, from = fresh()) {
  return choose(walk(from, ex), 'quiz.start');
}

/** Answers the three questions with the given letters, from the start of the quiz. */
function answerAll(state: VisitState, ex: ExhibitId, letters: readonly string[]) {
  let r = choose(state, `q.${ex}.1.${letters[0]}`);
  r = choose(r.state, `q.${ex}.2.${letters[1]}`);
  return choose(r.state, `q.${ex}.3.${letters[2]}`);
}

/** Walks an exhibit and passes its quiz with all three right. */
function pass(state: VisitState, ex: ExhibitId): VisitState {
  return answerAll(choose(walk(state, ex), 'quiz.start').state, ex, CORRECT[ex]).state;
}

describe('quiz.start (§9)', () => {
  it('asks question 1 with its three options, quiz.stop and leave', () => {
    const at = walk(fresh(), 'warming-waters');
    const { state, response } = choose(at, 'quiz.start');
    expect(response.reply).toMatchObject({ kind: 'quiz', factKind: null });
    expect(response.reply.text).toContain(question('warming-waters', 1).question);
    expect(replies.quizStart.some((l) => response.reply.text.startsWith(l))).toBe(true);
    expect(ids({ response })).toEqual(options('warming-waters', 1));
    expect(response.choices.slice(0, 3).map((c) => c.label)).toEqual([
      '25.19 °C',
      '21.02 °C',
      '18.3 °C',
    ]);
    expect(response.choices[3]?.label).toBe(content.templates.labels.quizStop);
    expect(response.quiz).toEqual({
      exhibitId: 'warming-waters',
      questionNumber: 1,
      of: 3,
      paused: false,
    });
    expect(response.facts).toEqual([]);
    expect(response.status).toBe('active');
    expect(state.changingSea.quiz).toEqual({
      exhibitId: 'warming-waters',
      questionIndex: 0,
      answers: [],
    });
    expect(state.currentNodeId).toBe('cs.warming-waters.3');
    expect(state.favour).toBe(at.favour);
  });

  it('is offered at any entry of an eligible exhibit, as the first choice', () => {
    const s = choose(walk(fresh(), 'mortals'), 'hub').state;
    const back = choose(s, 'exhibit.mortals');
    expect(ids(back)).toEqual(['quiz.start', 'next', 'hub', 'leave']);
    const r = choose(back.state, 'quiz.start');
    expect(r.state.currentNodeId).toBe('cs.mortals.1');
    expect(r.response.quiz?.exhibitId).toBe('mortals');
  });

  it('quiz is null in every view with no quiz in progress', () => {
    const s = walk(fresh(), 'warming-waters');
    expect(s.lastView.quiz).toBeNull();
    expect(fresh().lastView.quiz).toBeNull();
  });
});

describe('answers (§9)', () => {
  it('a correct answer: +1, no facts, a correct line, then question 2', () => {
    const q = started('warming-waters');
    const { state, response } = choose(q.state, 'q.warming-waters.1.b');
    expect(response.reply.kind).toBe('quiz');
    expect(replies.quizCorrect.some((l) => response.reply.text.startsWith(l))).toBe(true);
    expect(response.reply.text).toContain(question('warming-waters', 2).question);
    expect(response.facts).toEqual([]);
    expect(ids({ response })).toEqual(options('warming-waters', 2));
    expect(response.quiz).toMatchObject({ questionNumber: 2, paused: false });
    expect(state.favour).toBe(q.state.favour + 1);
    expect(state.changingSea.quiz).toEqual({
      exhibitId: 'warming-waters',
      questionIndex: 1,
      answers: [true],
    });
  });

  it('a wrong answer: no favour, the entry’s fact with its sources, a wrong line', () => {
    const q = started('ice-poles');
    const { state, response } = choose(q.state, 'q.ice-poles.1.b');
    const fact = content.eventsById.get('CL-2020-009')!;
    expect(response.reply).toMatchObject({ kind: 'quiz', factKind: 'history' });
    expect(replies.quizWrong.some((l) => response.reply.text.startsWith(l))).toBe(true);
    expect(response.reply.text).toContain(content.retellings['CL-2020-009']!.whatHappened);
    expect(response.reply.text).toContain(question('ice-poles', 2).question);
    expect(response.facts).toEqual([fact]);
    expect(response.facts[0]?.sources.length).toBeGreaterThan(0);
    expect(state.favour).toBe(q.state.favour);
    expect(state.changingSea.told).toEqual(q.state.changingSea.told);
    expect(state.changingSea.quiz?.answers).toEqual([false]);
  });

  it('only the current question’s options are on screen', () => {
    const q = started('warming-waters');
    for (const choiceId of ['q.warming-waters.2.a', 'q.ice-poles.1.a', 'next', 'hub']) {
      expect(takeTurn(content, q.state, { type: 'choice', choiceId })).toEqual({
        ok: false,
        refusal: 'CHOICE_NOT_AVAILABLE',
      });
    }
  });
});

describe('pass and fail (§9)', () => {
  it('2 of 3 is a pass: token, effect, back to the hub', () => {
    const q = started('warming-waters');
    const { state, response } = answerAll(q.state, 'warming-waters', ['b', 'b', 'c']);
    expect(response.reply.kind).toBe('quizResult');
    expect(replies.quizPass.some((l) => response.reply.text.includes(l))).toBe(true);
    expect(response.effects).toEqual(['token']);
    expect(response.quiz).toBeNull();
    expect(ids({ response })).toEqual(HUB_CHOICES);
    expect(response.progress.tokens).toBe(1);
    expect(response.progress.exhibits[0]).toMatchObject({ id: 'warming-waters', token: true });
    expect(state.knowledge).toEqual(['token:warming-waters']);
    expect(state.currentNodeId).toBe('cs.hub');
    expect(state.changingSea.quiz).toBeNull();
    expect(state.changingSea.review).toEqual([]);
  });

  it('1 of 3 is a fail: no token, review, no effect', () => {
    const q = started('ice-poles');
    const { state, response } = answerAll(q.state, 'ice-poles', ['b', 'a', 'b']);
    expect(response.reply.kind).toBe('quizResult');
    expect(replies.quizFail.some((l) => response.reply.text.includes(l))).toBe(true);
    expect(response.effects).toEqual([]);
    expect(state.knowledge).toEqual([]);
    expect(state.changingSea.review).toEqual(['ice-poles']);
    expect(state.currentNodeId).toBe('cs.hub');
  });

  it('a wrong 3rd answer still shows its fact, before the pass/fail line', () => {
    for (const [letters, result] of [
      [['b', 'a', 'a'], replies.quizPass],
      [['a', 'b', 'a'], replies.quizFail],
    ] as const) {
      const q = started('warming-waters');
      const { response } = answerAll(q.state, 'warming-waters', letters);
      const fact = content.eventsById.get('CL-2026-044')!;
      expect(response.reply.kind).toBe('quizResult');
      expect(response.facts).toEqual([fact]);
      const text = response.reply.text;
      const wrongAt = Math.max(...replies.quizWrong.map((l) => text.indexOf(l)));
      const factAt = text.indexOf(content.retellings['CL-2026-044']!.whatHappened);
      const resultAt = Math.max(...result.map((l) => text.indexOf(l)));
      expect(wrongAt).toBe(0);
      expect(factAt).toBeGreaterThan(wrongAt);
      expect(resultAt).toBeGreaterThan(factAt);
    }
  });

  it('a right 3rd answer shows no facts in the result', () => {
    const { response } = answerAll(started('warming-waters').state, 'warming-waters', [
      'b',
      'a',
      'c',
    ]);
    expect(response.facts).toEqual([]);
    expect(replies.quizCorrect.some((l) => response.reply.text.startsWith(l))).toBe(true);
  });

  it('after a fail, quiz.start is hidden until an entry is re-read, then a retry can pass', () => {
    const failed = answerAll(started('ice-poles').state, 'ice-poles', ['b', 'a', 'a']).state;
    expect(failed.changingSea.review).toEqual(['ice-poles']);
    const back = choose(failed, 'exhibit.ice-poles');
    expect(back.state.changingSea.review).toEqual([]);
    expect(ids(back)[0]).toBe('quiz.start');
    const retried = answerAll(
      choose(back.state, 'quiz.start').state,
      'ice-poles',
      CORRECT['ice-poles'],
    );
    expect(retried.response.effects).toEqual(['token']);
    expect(retried.state.knowledge).toEqual(['token:ice-poles']);
  });

  it('no quiz.start once the token is held', () => {
    const s = pass(fresh(), 'warming-waters');
    for (const entry of [1, 2, 3]) {
      const at = restoreView(
        content,
        { ...s, currentNodeId: `cs.warming-waters.${entry}` },
        SESSION,
      );
      expect(at.response.choices.map((c) => c.id)).not.toContain('quiz.start');
    }
  });

  it.each(['storms-floods', 'rising-seas', 'mortals'] as const)(
    'the %s quiz passes with the §9.1 answers and fails with three wrong ones',
    (ex) => {
      const passed = answerAll(started(ex).state, ex, CORRECT[ex]);
      expect(passed.response.effects).toEqual(['token']);
      expect(passed.state.knowledge).toEqual([`token:${ex}`]);
      expect(passed.state.favour).toBe(3);

      const failed = answerAll(started(ex).state, ex, [wrong(ex, 0), wrong(ex, 1), wrong(ex, 2)]);
      expect(failed.response.effects).toEqual([]);
      expect(failed.state.changingSea.review).toEqual([ex]);
      expect(failed.state.favour).toBe(0);
    },
  );

  it('every option id of every question is marked as spec §9.1 says', () => {
    for (const ex of Object.keys(CORRECT) as ExhibitId[]) {
      for (const n of [0, 1, 2] as const) {
        for (const letter of ['a', 'b', 'c']) {
          let s = started(ex).state;
          for (let i = 0; i < n; i++) s = choose(s, `q.${ex}.${i + 1}.${CORRECT[ex][i]}`).state;
          const r = choose(s, `q.${ex}.${n + 1}.${letter}`);
          expect(r.state.favour - s.favour, `${ex} ${n + 1}${letter}`).toBe(
            letter === CORRECT[ex][n] ? 1 : 0,
          );
        }
      }
    }
  });
});

describe('quiz.stop and leave during a quiz (§9)', () => {
  it('quiz.stop drops the answers and goes to the hub', () => {
    const one = choose(started('warming-waters').state, 'q.warming-waters.1.b');
    const { state, response } = choose(one.state, 'quiz.stop');
    expect(response.reply.kind).toBe('hub');
    expect(replies.quizStop.some((l) => response.reply.text.startsWith(l))).toBe(true);
    expect(response.quiz).toBeNull();
    expect(response.effects).toEqual([]);
    expect(ids({ response })).toEqual(HUB_CHOICES);
    expect(state.changingSea.quiz).toBeNull();
    expect(state.currentNodeId).toBe('cs.hub');
    expect(state.knowledge).toEqual([]);
    expect(state.changingSea.review).toEqual([]);
    // The quiz can be started again from the start.
    const again = choose(choose(state, 'exhibit.warming-waters').state, 'quiz.start');
    expect(again.state.changingSea.quiz).toEqual({
      exhibitId: 'warming-waters',
      questionIndex: 0,
      answers: [],
    });
  });

  it('leave during a quiz ends the visit and drops the quiz', () => {
    const one = choose(started('warming-waters').state, 'q.warming-waters.1.b');
    const { state, response } = choose(one.state, 'leave');
    expect(response.reply.kind).toBe('ending');
    expect(response.quiz).toBeNull();
    expect(response.status).toBe('ended');
    expect(state.changingSea).toMatchObject({
      status: 'ended',
      quiz: null,
      endingId: 'landlubber',
    });
  });
});

describe('typed text during a quiz (§9)', () => {
  it('a typed (non-list) question is answered and the question’s options stay', () => {
    const q = choose(started('warming-waters').state, 'q.warming-waters.1.b');
    const { state, response } = ask(q.state, 'What hurricanes happened in 2020?');
    expect(response.reply.kind).toBe('answer');
    expect(ids({ response })).toEqual(options('warming-waters', 2));
    expect(response.quiz).toEqual({
      exhibitId: 'warming-waters',
      questionNumber: 2,
      of: 3,
      paused: false,
    });
    expect(state.changingSea.quiz).toEqual(q.state.changingSea.quiz);
    // The quiz carries on.
    expect(choose(state, 'q.warming-waters.2.a').response.quiz?.questionNumber).toBe(3);
  });

  it.each([
    ['meta', 'hello'],
    ['meta', 'ok'],
    ['meta', 'thanks'],
    ['offTopic', "What's for lunch?"],
    ['rude', 'You are useless'],
    ['noNeed', 'sorry'],
    ['clarify', '???'],
  ])('a %s reply keeps the question’s options', (kind, text) => {
    const q = started('warming-waters');
    const { response } = ask(q.state, text);
    expect(response.reply.kind).toBe(kind);
    expect(ids({ response })).toEqual(options('warming-waters', 1));
    expect(response.quiz?.questionNumber).toBe(1);
  });

  it('a list mid-quiz offers hear.* first, then the options; hearing goes back to them (example 17)', () => {
    const q = choose(started('warming-waters').state, 'q.warming-waters.1.b');
    const listed = ask(q.state, 'How many storms were there in 2020?');
    expect(ids(listed).slice(-5)).toEqual(options('warming-waters', 2));
    expect(listed.state.changingSea.quiz).toEqual(q.state.changingSea.quiz);
    const heard = choose(listed.state, 'hear.cl-2020-008');
    expect(ids(heard)).toEqual(options('warming-waters', 2));
    expect(heard.state.favour).toBe(listed.state.favour + 1);
  });

  it('restoring a state with a quiz shows the current question', () => {
    const base = walk(fresh(), 'warming-waters');
    const { response } = restoreView(
      content,
      {
        ...base,
        changingSea: {
          ...base.changingSea,
          quiz: { exhibitId: 'warming-waters', questionIndex: 1, answers: [true] },
        },
      },
      SESSION,
    );
    expect(response.reply.kind).toBe('quiz');
    expect(response.reply.text).toContain(question('warming-waters', 2).question);
    expect(response.choices.map((c) => c.id)).toEqual(options('warming-waters', 2));
    expect(response.quiz).toMatchObject({ questionNumber: 2, paused: false });
  });
});

describe('the flood during a quiz (§8.2, D18)', () => {
  /** Question 2 of the warming-waters quiz, at favour −4 after one right answer… then rude. */
  function floodedMidQuiz() {
    const base = { ...walk(fresh(), 'warming-waters'), favour: -4 };
    const q = choose(restoreView(content, base, SESSION).state, 'quiz.start');
    const one = choose(q.state, 'q.warming-waters.1.b');
    return ask(one.state, 'Shut up, you idiot');
  }

  it('pauses the quiz: kept in state, paused in the view, only apologise', () => {
    const { state, response } = floodedMidQuiz();
    expect(response.reply.kind).toBe('flood');
    expect(response.effects).toEqual(['flood']);
    expect(ids({ response })).toEqual(['apologise']);
    expect(response.quiz).toEqual({
      exhibitId: 'warming-waters',
      questionNumber: 2,
      of: 3,
      paused: true,
    });
    expect(state.changingSea.quiz).toEqual({
      exhibitId: 'warming-waters',
      questionIndex: 1,
      answers: [true],
    });
    for (const choiceId of ['q.warming-waters.2.a', 'quiz.stop', 'leave']) {
      expect(takeTurn(content, state, { type: 'choice', choiceId })).toEqual({
        ok: false,
        refusal: 'CHOICE_NOT_AVAILABLE',
      });
    }
  });

  it('stays paused while flooded, also after "sorry, you idiot"', () => {
    const { state } = floodedMidQuiz();
    const still = ask(state, 'sorry, you idiot');
    expect(still.response.reply.kind).toBe('flood');
    expect(still.response.quiz?.paused).toBe(true);
    expect(still.state.changingSea.quiz).toEqual(state.changingSea.quiz);
  });

  it.each([
    ['typed', { type: 'text', text: 'sorry' }],
    ['clicked', { type: 'choice', choiceId: 'apologise' }],
  ] as const)('a %s apology resumes the same question with earlier answers kept', (_, input) => {
    const { state } = floodedMidQuiz();
    const r = turn(state, input);
    expect(r.response.reply.kind).toBe('repent');
    expect(r.response.effects).toEqual(['calm']);
    expect(replies.repent.some((l) => r.response.reply.text.startsWith(l))).toBe(true);
    expect(r.response.reply.text).toContain(question('warming-waters', 2).question);
    expect(ids(r)).toEqual(options('warming-waters', 2));
    expect(r.response.quiz).toEqual({
      exhibitId: 'warming-waters',
      questionNumber: 2,
      of: 3,
      paused: false,
    });
    expect(r.state.favour).toBe(-2);
    expect(r.state.changingSea.quiz).toEqual(state.changingSea.quiz);
  });

  it('restoring a flooded state with a quiz shows the flood, paused', () => {
    const { state } = floodedMidQuiz();
    const { response } = restoreView(content, state, SESSION);
    expect(response.reply.kind).toBe('flood');
    expect(response.quiz?.paused).toBe(true);
    expect(response.choices.map((c) => c.id)).toEqual(['apologise']);
  });
});

describe('endings through real quizzes (§10)', () => {
  it('0 tokens → landlubber, 2 → student-of-the-sea, 5 → keeper-of-the-tides', () => {
    expect(choose(fresh(), 'leave').state.changingSea.endingId).toBe('landlubber');

    let s = pass(fresh(), 'warming-waters');
    s = pass(s, 'mortals');
    const student = choose(s, 'leave');
    expect(student.state.changingSea.endingId).toBe('student-of-the-sea');
    expect(student.response.ending).toMatchObject({
      id: 'student-of-the-sea',
      tokens: ['warming-waters', 'mortals'],
    });

    for (const ex of ['ice-poles', 'storms-floods', 'rising-seas'] as const) s = pass(s, ex);
    const keeper = choose(s, 'leave');
    expect(keeper.response.ending).toMatchObject({
      id: 'keeper-of-the-tides',
      title: 'Keeper of the Tides',
    });
    expect(keeper.response.ending?.tokens).toHaveLength(5);
    expect(keeper.response.progress.tokens).toBe(5);
    expect(keeper.response.facts).toHaveLength(15);
  });

  it('the farewell wording changes with the favour band, not the ending (§10)', () => {
    const { farewell } = content.templates;
    const withTokens = { ...fresh(), knowledge: ['token:warming-waters', 'token:mortals'] };
    for (const [favour, band] of [
      [5, 'warm'],
      [0, 'neutral'],
      [-3, 'cold'],
    ] as const) {
      const s = restoreView(content, { ...withTokens, favour }, SESSION).state;
      const { state, response } = choose(s, 'leave');
      expect(state.changingSea.endingId).toBe('student-of-the-sea');
      expect(
        farewell[band].some((l) => response.reply.text.startsWith(l)),
        band,
      ).toBe(true);
    }
  });
});

describe('typed quiz answers (§9; D27)', () => {
  // Warming waters question 1: a "25.19 °C", b "21.02 °C" (correct), c "18.3 °C".
  it.each(['b', 'B', 'B)', 'option b', 'Answer B', "I think it's b", '21.02 °C', '21.02'])(
    '%j answers question 1 with b',
    (text) => {
      const q = started('warming-waters');
      const r = ask(q.state, text);
      expect(r.response.reply.kind).toBe('quiz');
      expect(r.state.changingSea.quiz?.answers).toEqual([true]);
      expect(r.state.favour).toBe(q.state.favour + 1);
      expect(ids(r)).toEqual(options('warming-waters', 2));
    },
  );

  it('a typed wrong answer is marked wrong, like the choice', () => {
    const q = started('warming-waters');
    const typed = ask(q.state, 'a');
    const clicked = choose(q.state, 'q.warming-waters.1.a');
    expect(typed.state.changingSea.quiz).toEqual(clicked.state.changingSea.quiz);
    expect(typed.response.facts).toEqual(clicked.response.facts);
  });

  it('text that matches more than one option is not an answer', () => {
    // Warming waters question 2: a "83.7%", b "68.2%", c "21%".
    const q = choose(started('warming-waters').state, 'q.warming-waters.1.b');
    const r = ask(q.state, '83.7% or 68.2%');
    expect(r.response.reply.kind).not.toBe('quiz');
    expect(r.state.changingSea.quiz?.answers).toEqual([true]);
  });

  it('rude beats a typed answer', () => {
    const q = started('warming-waters');
    const r = ask(q.state, 'b, you idiot');
    expect(r.response.reply.kind).toBe('rude');
    expect(r.state.changingSea.quiz?.answers).toEqual([]);
  });

  it('outside a quiz, "b" is still off-topic', () => {
    expect(ask(fresh(), 'b').response.reply.kind).toBe('offTopic');
  });

  it('typed answers can finish a quiz and earn the token', () => {
    let s = started('warming-waters').state;
    for (const letter of CORRECT['warming-waters']) s = ask(s, letter).state;
    expect(s.knowledge).toContain('token:warming-waters');
  });

  it('while flooded, a typed answer gets the flood reply and the quiz stays paused', () => {
    let s = started('warming-waters').state;
    s = ask(s, 'You are useless').state;
    s = ask(s, 'Shut up, you idiot').state;
    const r = ask(s, 'b');
    expect(r.response.reply.kind).toBe('flood');
    expect(r.state.changingSea.quiz?.answers).toEqual([]);
  });
});
