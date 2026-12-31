import { describe, it, expect } from 'vitest';
import type { ChatReply } from '@museum/shared';
import {
  APOLOGY_HINT,
  CALM_GAIN,
  INSULT_COST,
  INSULT_LINES,
  LOCKED_TEXT,
  LOCKOUT_MS,
  PATIENCE_AFTER_LOCKOUT,
  PATIENCE_MAX,
  START_PATIENCE,
  applyLateInsult,
  applyOffering,
  applyPatience,
  moodFor,
  toState,
  type Patience,
} from '../../src/services/patience.js';

const insult: ChatReply = {
  mode: 'immersion',
  kind: 'insult',
  text: 'x',
  matched: false,
  citation: null,
};
const answer: ChatReply = {
  mode: 'immersion',
  kind: 'answer',
  text: 'y',
  matched: true,
  citation: null,
};

describe('moodFor', () => {
  it.each([
    [100, 'calm'],
    [67, 'calm'],
    [66, 'agitated'],
    [34, 'agitated'],
    [33, 'furious'],
    [0, 'furious'],
  ] as const)('patience %i is %s', (patience, mood) => {
    expect(moodFor(patience)).toBe(mood);
  });
});

describe('applyPatience', () => {
  it('gets angrier with each Immersion insult, and locks on the third', () => {
    const first = applyPatience(START_PATIENCE, insult, 'immersion', 1000);
    expect(first.patience).toEqual({ patience: PATIENCE_MAX - INSULT_COST, lockedUntil: null });
    expect(first.reply.text).toBe(INSULT_LINES.calm);

    const second = applyPatience(first.patience, insult, 'immersion', 1000);
    expect(second.patience.lockedUntil).toBeNull();
    expect(second.reply.text).toBe(INSULT_LINES.agitated);

    const third = applyPatience(second.patience, insult, 'immersion', 1000);
    expect(third.patience).toEqual({ patience: 0, lockedUntil: 1000 + LOCKOUT_MS });
    expect(third.reply.kind).toBe('insult');
    expect(third.reply.text).toBe(INSULT_LINES.furious);
  });

  it('always starts the lockout with the furious line, even from agitated', () => {
    const current = { patience: INSULT_COST, lockedUntil: null };
    expect(moodFor(current.patience)).toBe('agitated');
    const result = applyPatience(current, insult, 'immersion', 0);
    expect(result.patience.lockedUntil).toBe(LOCKOUT_MS);
    expect(result.reply.text).toBe(INSULT_LINES.furious);
  });

  it.each(['learning', 'immersion'] as const)('refuses to answer in %s while locked', (mode) => {
    const current = { patience: 0, lockedUntil: LOCKOUT_MS };
    const locked = applyPatience(current, { ...answer, mode }, mode, LOCKOUT_MS - 1);
    expect(locked.reply).toEqual({
      mode,
      kind: 'locked',
      text: `${LOCKED_TEXT[mode]} ${APOLOGY_HINT[mode]}`,
      matched: false,
      citation: null,
    });
    expect(locked.patience).toBe(current);
  });

  it('does not make the lockout longer for an insult during it (guard)', () => {
    const current = { patience: 0, lockedUntil: LOCKOUT_MS };
    expect(applyPatience(current, insult, 'immersion', 5).patience).toBe(current);
  });

  it('comes back agitated when the lockout ends', () => {
    const current = { patience: 0, lockedUntil: LOCKOUT_MS };
    const after = applyPatience(current, answer, 'immersion', LOCKOUT_MS);
    expect(after.reply.kind).toBe('answer');
    expect(after.reply.text).toContain(answer.text);
    expect(after.patience).toEqual({
      patience: PATIENCE_AFTER_LOCKOUT + CALM_GAIN,
      lockedUntil: null,
    });
    expect(toState(after.patience).mood).toBe('agitated');
  });

  it('gives back patience for other Immersion messages, up to the maximum', () => {
    const current = { patience: 50, lockedUntil: null };
    expect(applyPatience(current, answer, 'immersion', 0).patience.patience).toBe(55);
    expect(applyPatience(START_PATIENCE, answer, 'immersion', 0).patience.patience).toBe(
      PATIENCE_MAX,
    );
  });

  it.each([insult, answer])('never changes patience in Learning Mode ($kind, guard)', (reply) => {
    const current = { patience: 50, lockedUntil: null };
    const learningReply = { ...reply, mode: 'learning' as const };
    const result = applyPatience(current, learningReply, 'learning', 0);
    expect(result.reply).toBe(learningReply);
    expect(result.patience).toEqual(current);
  });
});

describe('toState', () => {
  it('adds the mood', () => {
    expect(toState({ patience: 40, lockedUntil: null })).toEqual({
      patience: 40,
      mood: 'agitated',
      lockedUntil: null,
    });
  });
});

describe('applyOffering', () => {
  it('ends a lockout at PATIENCE_AFTER_LOCKOUT', () => {
    expect(applyOffering({ patience: 0, lockedUntil: LOCKOUT_MS })).toEqual({
      patience: PATIENCE_AFTER_LOCKOUT,
      lockedUntil: null,
    });
  });

  it('ends a lockout even after the apology was used, and keeps it used', () => {
    expect(applyOffering({ patience: 0, lockedUntil: LOCKOUT_MS, pardoned: true })).toEqual({
      patience: PATIENCE_AFTER_LOCKOUT,
      lockedUntil: null,
      pardoned: true,
    });
  });

  it('changes nothing when he is not locked (guard)', () => {
    const current = { patience: 66, lockedUntil: null };
    expect(applyOffering(current)).toBe(current);
  });
});

describe('applyLateInsult', () => {
  const late = (before: Patience, counted: Patience, latest = counted) =>
    applyLateInsult({ before, counted, latest }, insult, 'immersion', 1000);

  it('takes back the patience the message gave', () => {
    const { patience, reply } = late(
      { patience: 40, lockedUntil: null },
      { patience: 45, lockedUntil: null },
    );
    expect(patience.patience).toBe(40 - INSULT_COST);
    expect(reply.text).toBe(INSULT_LINES.agitated);
  });

  it('counts on top of a message that came in meanwhile', () => {
    const { patience } = late(
      START_PATIENCE,
      { patience: 100, lockedUntil: null },
      { patience: 66, lockedUntil: null },
    );
    expect(patience.patience).toBe(66 - INSULT_COST);
  });

  it('does not let an insult dressed as an apology end a lockout', () => {
    const before = { patience: 0, lockedUntil: 5000 };
    const pardoned = { patience: PATIENCE_AFTER_LOCKOUT, lockedUntil: null, pardoned: true };
    const { patience, reply } = late(before, pardoned);
    expect(patience).toBe(before);
    expect(reply.kind).toBe('locked');
  });
});
