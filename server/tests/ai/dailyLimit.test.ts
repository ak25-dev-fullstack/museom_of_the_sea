import { describe, it, expect, vi } from 'vitest';
import type { AskClaude } from '../../src/ai/aiFallback.js';
import { limitPerDay } from '../../src/ai/dailyLimit.js';

const question = { text: 'Why is the ocean blue?', mode: 'learning' as const };

describe('limitPerDay', () => {
  it('answers up to the limit, then null until the next UTC day', async () => {
    let now = new Date('2026-12-20T10:00:00Z');
    const ask = vi.fn<AskClaude>(async () => ({ onTopic: true, answer: 'Salt.' }));
    const limited = limitPerDay(ask, 2, () => now);

    expect(await limited(question)).not.toBeNull();
    expect(await limited(question)).not.toBeNull();
    expect(await limited(question)).toBeNull();
    expect(ask).toHaveBeenCalledTimes(2);

    now = new Date('2026-12-21T00:00:01Z');
    expect(await limited(question)).not.toBeNull();
    expect(ask).toHaveBeenCalledTimes(3);
  });

  it('never asks with a limit of 0 (guard)', async () => {
    const ask = vi.fn<AskClaude>(async () => ({ onTopic: true, answer: 'Salt.' }));
    expect(await limitPerDay(ask, 0)(question)).toBeNull();
    expect(ask).not.toHaveBeenCalled();
  });
});
