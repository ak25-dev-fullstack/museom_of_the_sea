/**
 * @module test/fixtures
 *
 * Builders for API responses in tests, shaped like the real `TurnResponse`
 * from the changing sea engine, with only the fields a test cares about overridden.
 */
import type { Fact, TurnResponse } from '@museum/shared';

/** A real event from the data, used wherever a test needs a fact. */
export function makeFact(overrides: Partial<Fact> = {}): Fact {
  return {
    eventId: 'CL-2025-001',
    event: 'Biggest coral bleaching event ever: 84% of reefs',
    year: 2025,
    date: 'Jan 2023 – Apr 2025',
    category: 'Ocean, coral & marine life',
    region: 'Global',
    location: '83 countries and territories',
    oceanLink: true,
    whatHappened: "Bleaching-level heat stress hit 83.7% of the world's coral reef area.",
    humanImpact: null,
    climateLink: 'Driven by record ocean temperatures.',
    notes: null,
    sources: [
      { publisher: 'The Maritime Executive', url: 'https://example.org/coral', type: 'News media' },
    ],
    ...overrides,
  };
}

const EXHIBITS = [
  ['warming-waters', 'Warming waters'],
  ['ice-poles', 'Ice and the poles'],
  ['storms-floods', 'Storms and floods'],
  ['rising-seas', 'Rising seas'],
  ['mortals', 'What mortals have done'],
] as const;

/** The intro view, as `POST /api/sessions` returns it, with optional overrides. */
export function makeView(overrides: Partial<TurnResponse> = {}): TurnResponse {
  return {
    sessionId: '11111111-1111-4111-8111-111111111111',
    status: 'active',
    turn: 0,
    reply: {
      kind: 'intro',
      speaker: 'poseidon',
      text: 'Welcome, mortal, to the hall of the changing sea.',
      factKind: 'myth',
      label: null,
    },
    facts: [],
    list: null,
    choices: [
      ...EXHIBITS.map(([id, label]) => ({ id: `exhibit.${id}`, label })),
      { id: 'leave', label: 'Leave the room' },
    ],
    suggestions: ['How many storms were there in 2020?'],
    input: { mode: 'both', maxLength: 300 },
    quiz: null,
    progress: {
      exhibits: EXHIBITS.map(([id, title]) => ({ id, title, entriesSeen: 0, token: false })),
      tokens: 0,
      favourBand: 'neutral',
    },
    effects: [],
    ending: null,
    ...overrides,
  };
}
