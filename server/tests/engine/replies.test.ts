/**
 * Tests for the replies to typed questions and `hear.*` choices (spec §6.4, §6.5, §11, §11.1):
 * exact facts in `facts[]` and spoken retellings in the text (D29), the cause rule, the 2026 caveat, `noMatch` staying in character, the list
 * text and its `hear.*` choices. Every wording rule is checked across many seeds, because the seed
 * picks the guide's lines.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/loader.js';
import { createPicker } from '../../src/engine/random.js';
import {
  alreadyToldReply,
  answerReply,
  eventIdOfHear,
  hearChoiceId,
  listReply,
  listText,
  noMatchReply,
  nothingMoreReply,
  withoutHear,
  followUpReply,
  nextLayer,
} from '../../src/engine/replies.js';
import { spokenNotes } from '../../src/engine/tell.js';

const content = loadContent();
const event = (id: string) => {
  const fact = content.eventsById.get(id);
  if (!fact) throw new Error(`no event ${id}`);
  return fact;
};
const SEEDS = Array.from({ length: 40 }, (_, i) => i * 7919);

const CAUSE_PHRASES = [
  'caused by climate change',
  'because of climate change',
  'climate change caused',
  'climate change made',
  'driven by climate change',
  'due to climate change',
  'climate change worsened',
];
const THEMES = [
  'Warming waters',
  'Ice and the poles',
  'Storms and floods',
  'Rising seas',
  'What mortals have done',
];

describe('answerReply (§6.4, §11.1)', () => {
  it('shows the first layer only: a curated event is retold (D25, D29)', () => {
    const fact = event('CL-2020-058');
    const retold = content.retellings['CL-2020-058']!;
    for (const seed of SEEDS) {
      const reply = answerReply(content, fact, createPicker(seed, 1));
      expect(reply).toMatchObject({ kind: 'answer', facts: [fact] });
      expect(reply.text).toContain(retold.whatHappened);
      expect(reply.text).not.toContain(retold.humanImpact!);
      expect(reply.text).not.toContain(retold.climateLink!);
      const opener = reply.text.slice(0, reply.text.indexOf(` ${retold.whatHappened}`));
      expect(content.templates.openers[fact.category as never]).toContain(opener);
    }
  });

  it('shows the first layer only: another event keeps What happened exactly (D25, D29)', () => {
    const fact = event('CL-2022-025');
    for (const seed of SEEDS) {
      const reply = answerReply(content, fact, createPicker(seed, 1));
      expect(reply).toMatchObject({ kind: 'answer', facts: [fact] });
      expect(reply.text).toContain(fact.event);
      expect(reply.text).toContain(fact.whatHappened);
      expect(reply.text).not.toContain(fact.humanImpact!);
    }
  });

  it('never uses a cause line or cause phrase when Climate link is empty (cause rule, D15)', () => {
    const noLink = content.events.filter((e) => !e.climateLink);
    expect(noLink.length).toBeGreaterThan(100);
    for (const fact of noLink) {
      const reply = answerReply(content, fact, createPicker(fact.year, fact.eventId.length));
      // Only the guide's words are checked: the quoted fact may mention a cause (§11).
      const guideWords = reply.text
        .replace(fact.whatHappened, '')
        .replace(fact.humanImpact ?? '', '')
        .replace(fact.event, '')
        .toLowerCase();
      for (const phrase of CAUSE_PHRASES) expect(guideWords).not.toContain(phrase);
      for (const line of content.templates.causeLead) expect(reply.text).not.toContain(line);
    }
  });

  it('adds "2026 figures may be revised." for 2026 events only (§11)', () => {
    const in2026 = answerReply(content, event('CL-2026-059'), createPicker(1, 1));
    expect(in2026.text).toContain('2026 figures may be revised.');
    expect(in2026.text.endsWith('2026 figures may be revised.')).toBe(true);
    const in2025 = answerReply(content, event('CL-2025-001'), createPicker(1, 1));
    expect(in2025.text).not.toContain('figures may be revised');
  });

  it('leaves out the impact lead when Human impact is empty', () => {
    const fact = content.events.find((e) => e.humanImpact === null);
    if (!fact) return;
    const reply = answerReply(content, fact, createPicker(3, 3));
    for (const line of content.templates.impactLead) expect(reply.text).not.toContain(line);
  });

  it('the seed changes only the wording, never the fact', () => {
    const facts = new Set(
      SEEDS.map((s) => answerReply(content, event('CL-2020-015'), createPicker(s, 2)).facts),
    );
    expect([...facts].every((f) => f?.[0]?.eventId === 'CL-2020-015')).toBe(true);
    const texts = new Set(
      SEEDS.map((s) => answerReply(content, event('CL-2020-015'), createPicker(s, 2)).text),
    );
    expect(texts.size).toBeGreaterThan(1);
  });
});

describe('alreadyToldReply (§6.4)', () => {
  it('says so, then shows the fact again with the same rules', () => {
    const fact = event('CL-2026-054');
    const reply = alreadyToldReply(content, fact, createPicker(42, 3));
    expect(reply).toMatchObject({ kind: 'alreadyTold', facts: [fact] });
    expect(reply.text.startsWith('I have told you of this already.')).toBe(true);
    expect(reply.text).toContain(content.retellings['CL-2026-054']!.whatHappened);
    expect(reply.text).toContain('2026 figures may be revised.');
  });
});

describe('noMatchReply stays in character (§6.4 rule)', () => {
  it.each(SEEDS)('seed %i: span, five themes, no admission, 3 distinct suggestions', (seed) => {
    const reply = noMatchReply(content, createPicker(seed, 1));
    expect(reply.kind).toBe('noMatch');
    expect(reply.facts).toBeUndefined();
    expect(reply.text).toContain('2020');
    expect(reply.text).toContain('2026');
    for (const theme of THEMES) expect(reply.text).toContain(theme);
    for (const bad of ["i don't know", 'i do not know', "don't know", 'not sure']) {
      expect(reply.text.toLowerCase()).not.toContain(bad);
    }
    expect(reply.suggestions).toHaveLength(3);
    expect(new Set(reply.suggestions).size).toBe(3);
    for (const s of reply.suggestions!) expect(content.templates.suggestions).toContain(s);
  });
});

describe('listText and listReply (§6.5)', () => {
  const storms = [
    'CL-2020-058',
    'CL-2020-015',
    'CL-2020-008',
    'CL-2020-041',
    'CL-2020-040',
    'CL-2020-039',
    'CL-2020-037',
    'CL-2020-035',
  ].map(event);

  it.each(SEEDS)('seed %i: more than 8 → total, names joined with "; ", "and N more"', (seed) => {
    const text = listText(content, 13, storms, createPicker(seed, 1));
    expect(text).toContain('in my records');
    expect(text).toContain('13');
    expect(text).toContain(storms.map((f) => f.event).join('; '));
    expect(text).toContain('and 5 more');
  });

  it('exactly 8 → no "and N more"; one → "1" and the name, no "and N more" (examples 14, 16)', () => {
    for (const seed of SEEDS) {
      const eight = listText(content, 8, storms, createPicker(seed, 1));
      expect(eight).toContain('8');
      expect(eight).not.toMatch(/and \d+ more/);
      const one = listText(content, 1, [event('CL-2023-021')], createPicker(seed, 1));
      expect(one).toContain('in my records');
      expect(one).toMatch(/\b1\b/);
      expect(one).toContain('El Niño returns (2023–24)');
      expect(one).not.toMatch(/and \d+ more/);
    }
  });

  it('puts one hear.* choice per item first, then the usual choices without older hear.*', () => {
    const usual = [
      { id: 'hear.cl-2022-019', label: 'old list item' },
      { id: 'next', label: 'Next' },
      { id: 'hub', label: 'Back to the hall' },
      { id: 'leave', label: 'Leave the room' },
    ];
    const reply = listReply(content, 13, storms, usual, createPicker(1, 1));
    expect(reply).toMatchObject({ kind: 'list', list: { total: 13 } });
    expect(reply.facts).toBeUndefined();
    expect(reply.list?.items[0]).toEqual({
      eventId: 'CL-2020-058',
      event: 'Record-breaking 2020 Atlantic hurricane season',
      year: 2020,
    });
    expect(reply.choices?.map((c) => c.id)).toEqual([
      ...storms.map((f) => `hear.${f.eventId.toLowerCase()}`),
      'next',
      'hub',
      'leave',
    ]);
    expect(reply.choices?.[0]?.label).toBe('Record-breaking 2020 Atlantic hurricane season');
  });
});

describe('hear.* choice ids', () => {
  it('round-trips an event id through its choice id', () => {
    expect(hearChoiceId('CL-2020-058')).toBe('hear.cl-2020-058');
    expect(eventIdOfHear('hear.cl-2020-058')).toBe('CL-2020-058');
    expect(eventIdOfHear('next')).toBeNull();
    expect(eventIdOfHear('exhibit.mortals')).toBeNull();
  });

  it('withoutHear drops only hear.* choices, keeping the order', () => {
    expect(
      withoutHear([
        { id: 'hear.cl-2020-058', label: 'a' },
        { id: 'q.warming-waters.2.a', label: 'b' },
        { id: 'leave', label: 'c' },
      ]).map((c) => c.id),
    ).toEqual(['q.warming-waters.2.a', 'leave']);
  });
});

describe('nextLayer and followUpReply (§6.7, D25)', () => {
  const full = event('CL-2020-058'); // human impact and climate link, no notes
  const related = event('CL-2020-015');

  it('goes 2 → 3 → nothing, skipping empty layers', () => {
    expect(nextLayer(full, 1)).toBe(2);
    expect(nextLayer(full, 2)).toBe(3);
    expect(nextLayer(full, 3)).toBeNull();
    const noLink = content.events.find((e) => e.humanImpact && !e.climateLink && !e.notes)!;
    expect(nextLayer(noLink, 2)).toBeNull();
    const noted = event('CL-2022-025');
    expect(nextLayer({ ...noted, humanImpact: null }, 1)).toBe(4);
  });

  it('has no notes layer when the notes only repeat the 2026 caveat or name a source (D30)', () => {
    const caveatOnly = event('CL-2026-044');
    expect(caveatOnly.notes).toBe('2026 figures may be revised.');
    expect(nextLayer(caveatOnly, 1)).toBeNull();
    const citation = content.events.find((e) => e.notes === 'Wikipedia entry cites CNN.')!;
    expect(spokenNotes(citation)).toBeNull();
    expect(spokenNotes(event('CL-2022-025'))).toBe('Damage estimates differ between sources.');
  });

  it('shows only the new layer, with the fact and its sources', () => {
    const picker = createPicker(42, 1);
    const two = followUpReply(content, full, 2, related, [], picker);
    expect(two).toMatchObject({ kind: 'followUp', facts: [full], choices: [] });
    const retold = content.retellings['CL-2020-058']!; // spoken, D29
    expect(two.text).toBe(retold.humanImpact);
    const three = followUpReply(content, full, 3, related, [], picker);
    expect(three.text).toBe(retold.climateLink);
    expect(three.choices).toEqual([{ id: 'hear.cl-2020-015', label: related.event }]);
    expect(three.text).not.toContain(related.event);
  });

  it('the last layer offers the related event as a hear.* choice in front of the kept ones', () => {
    const kept = [
      { id: 'hear.cl-2021-001', label: 'old' },
      { id: 'leave', label: 'Leave' },
    ];
    const three = followUpReply(content, full, 3, related, kept, createPicker(42, 1));
    expect(three.choices?.map((c) => c.id)).toEqual(['hear.cl-2020-015', 'leave']);
    const two = followUpReply(content, full, 2, related, kept, createPicker(42, 1));
    expect(two.choices).toEqual(kept);
  });

  it('layer 4 gives the spoken notes word for word', () => {
    const noted = event('CL-2022-025');
    const four = followUpReply(content, noted, 4, null, [], createPicker(1, 1));
    expect(four.text).toContain(noted.notes!);
  });

  it('with no layer left, the guide says so and offers the related event (D30)', () => {
    const reply = nothingMoreReply(content, related, [], createPicker(1, 1));
    expect(reply.kind).toBe('followUp');
    expect(content.templates.replies.nothingMore).toContain(reply.text);
    expect(reply.facts).toBeUndefined();
    expect(reply.choices).toEqual([{ id: 'hear.cl-2020-015', label: related.event }]);
  });
});
