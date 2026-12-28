import { describe, it, expect, vi } from 'vitest';
import {
  AI_MODEL,
  MODE_NOTES,
  createAskClaude,
  systemPrompt,
  type MessagesClient,
} from '../../src/ai/claudeClient.js';

/** A fake Anthropic client whose create() returns `response`, or throws it if it is an Error. */
function fakeClient(response: unknown) {
  const create = vi.fn(async (_params: unknown) => {
    if (response instanceof Error) throw response;
    return response;
  });
  return { client: { beta: { messages: { create } } } as unknown as MessagesClient, create };
}

const question = { text: 'Why is the ocean blue?', mode: 'immersion' as const };

describe('createAskClaude', () => {
  it('reads the JSON answer from the text block', async () => {
    const { client } = fakeClient({
      stop_reason: 'end_turn',
      content: [
        { type: 'thinking', thinking: '' },
        { type: 'text', text: '{"onTopic":true,"answer":"Rivers carry salt into my sea."}' },
      ],
    });
    expect(await createAskClaude(client)(question)).toEqual({
      onTopic: true,
      answer: 'Rivers carry salt into my sea.',
    });
  });

  it('sends the model, low effort, the schema, fallbacks and the mode note', async () => {
    const { client, create } = fakeClient({ stop_reason: 'end_turn', content: [] });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await createAskClaude(client)(question);
    const params = create.mock.calls[0]![0] as Record<string, unknown>;
    expect(params.model).toBe(AI_MODEL);
    expect(params.output_config).toMatchObject({ effort: 'low', format: { type: 'json_schema' } });
    expect(params.betas).toEqual(['server-side-fallback-2026-07-01']);
    expect(params.fallbacks).toBe('default');
    expect(params.system).toContain(MODE_NOTES.immersion);
    expect(params.messages).toEqual([{ role: 'user', content: 'Why is the ocean blue?' }]);
    vi.restoreAllMocks();
  });

  it('returns null on a refusal', async () => {
    const { client } = fakeClient({ stop_reason: 'refusal', content: [] });
    expect(await createAskClaude(client)(question)).toBeNull();
  });

  it('returns null and logs when the call fails or the JSON is bad', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await createAskClaude(fakeClient(new Error('timeout')).client)(question)).toBeNull();
    const bad = fakeClient({
      stop_reason: 'max_tokens',
      content: [{ type: 'text', text: '{"on' }],
    });
    expect(await createAskClaude(bad.client)(question)).toBeNull();
    expect(error).toHaveBeenCalledTimes(2);
    error.mockRestore();
  });
});

describe('conversation context', () => {
  it('sends earlier messages first and the last entry in the system prompt', async () => {
    const { client, create } = fakeClient({ stop_reason: 'refusal', content: [] });
    await createAskClaude(client)({
      text: 'Do you like him?',
      mode: 'immersion',
      history: [
        { role: 'user', text: 'Who is Zeus?' },
        { role: 'assistant', text: 'My brother.' },
      ],
      lastEntry: { title: 'Zeus (Jupiter)', facts: 'He drew the sky.' },
    });
    const params = create.mock.calls[0]![0] as { system: string; messages: unknown[] };
    expect(params.messages).toEqual([
      { role: 'user', content: 'Who is Zeus?' },
      { role: 'assistant', content: 'My brother.' },
      { role: 'user', content: 'Do you like him?' },
    ]);
    expect(params.system).toContain('He drew the sky.');
  });
});

describe('systemPrompt after an answer that missed', () => {
  const lastEntry = { title: 'Odysseus and the Odyssey', facts: 'A storm wrecked his raft.' };

  it('gives the answer that missed, its entry and the entry before', () => {
    const missed = {
      answer: 'Aeolus keeps his gusts locked in a cavern.',
      entry: { title: 'Aeolus', facts: 'He keeps the winds.' },
    };
    const prompt = systemPrompt({ text: 'What storm?', mode: 'immersion', lastEntry, missed });
    expect(prompt).toContain('A storm wrecked his raft.');
    expect(prompt).toContain('Aeolus keeps his gusts locked in a cavern.');
    expect(prompt).toContain('He keeps the winds.');
  });

  it('says nothing about it for other questions (guard)', () => {
    const prompt = systemPrompt({ text: 'What storm?', mode: 'immersion', lastEntry });
    expect(prompt).not.toContain('not what they');
  });
});
