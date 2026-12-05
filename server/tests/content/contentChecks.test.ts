/**
 * The content checks of spec §12.3, run by `npm test` and CI. They check the hand-written
 * content against the generated event data and the spec's rules, and **report** (without
 * failing) the known data problems that need fixing in the spreadsheet.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATEGORIES } from '../../src/content/categories.js';
import { CONTENT_FILES, DEFAULT_CONTENT_DIR, loadContent } from '../../src/content/loader.js';
import { placeholdersIn } from '../../src/content/schemas/line.js';

const content = loadContent();
const { events, eventsById, nodes, exhibits, quiz, templates, guide } = content;

/** Cause phrases the guide's own words may use only next to an event with a Climate link (§11). */
const CAUSE_PHRASES = [
  'caused by climate change',
  'because of climate change',
  'climate change caused',
  'climate change made',
  'driven by climate change',
  'due to climate change',
  'climate change worsened',
];

/** Phrases a noMatch reply must never contain (§6.4). */
const IGNORANCE = ["i don't know", 'i do not know', "don't know", 'not sure'];

/** The five exhibit titles every noMatch line must name (§6.4). */
const EXHIBIT_TITLES = [
  'Warming waters',
  'Ice and the poles',
  'Storms and floods',
  'Rising seas',
  'What mortals have done',
];

/** Rows whose What happened mentions a cause while Climate link is empty (spec §11, D15). */
const CAUSE_MISMATCH_IDS = [
  'CL-2021-026',
  'CL-2021-052',
  'CL-2022-033',
  'CL-2024-019',
  'CL-2025-018',
  'CL-2025-022',
  'CL-2025-026',
  'CL-2026-017',
  'CL-2026-034',
  'CL-2026-058',
];

/** Every string anywhere inside a value, with its path. */
function stringsIn(value: unknown, path = ''): { path: string; text: string }[] {
  if (typeof value === 'string') return [{ path, text: value }];
  if (Array.isArray(value)) return value.flatMap((v, i) => stringsIn(v, `${path}[${i}]`));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) => stringsIn(v, path ? `${path}.${k}` : k));
  }
  return [];
}

const hasCausePhrase = (text: string): boolean =>
  CAUSE_PHRASES.some((p) => text.toLowerCase().includes(p));

describe('curated entries (§7.2)', () => {
  const expected: Record<string, string[]> = {
    'warming-waters': ['CL-2023-027', 'CL-2025-001', 'CL-2026-044'],
    'ice-poles': ['CL-2020-009', 'CL-2024-034', 'CL-2026-047'],
    'storms-floods': ['CL-2020-058', 'CL-2020-015', 'CL-2024-029'],
    'rising-seas': ['CL-2021-020', 'CL-2026-034', 'CL-2026-054'],
    mortals: ['CL-2023-007', 'CL-2023-040', 'CL-2024-018'],
  };

  it('has the five exhibits, in order, with their titles', () => {
    expect(exhibits.map((x) => x.id)).toEqual(Object.keys(expected));
    expect(exhibits.map((x) => x.title)).toEqual(EXHIBIT_TITLES);
  });

  it.each(Object.entries(expected))('%s entries point at the spec events', (id, eventIds) => {
    const exhibit = exhibits.find((x) => x.id === id)!;
    const ids = exhibit.entries.map((nodeId) => content.nodesById.get(nodeId)?.eventId);
    expect(ids).toEqual(eventIds);
    for (const eventId of eventIds) expect(eventsById.has(eventId)).toBe(true);
  });

  it('every entry node is a history node; the intro is myth', () => {
    for (const node of nodes.filter((n) => n.eventId)) expect(node.kind).toBe('history');
    expect(content.nodesById.get('cs.intro')?.kind).toBe('myth');
  });
});

describe('exhibit categories (§6.6)', () => {
  const expected: Record<string, string[]> = {
    'warming-waters': ['Ocean, coral & marine life', 'El Niño / La Niña'],
    'ice-poles': ['Sea ice, glaciers & polar'],
    'storms-floods': [
      'Tropical cyclone (hurricane/typhoon/cyclone)',
      'Storm, cold & winter weather',
      'Flood, rain & landslide',
    ],
    'rising-seas': ['Sea level & coasts'],
    mortals: [
      'Policy, diplomacy & COP summits',
      'Energy transition & finance',
      'Courts & legal action',
    ],
  };

  it.each(Object.entries(expected))('%s has exactly the spec categories', (id, categories) => {
    expect(exhibits.find((x) => x.id === id)?.categories).toEqual(categories);
  });

  it('every exhibit category is a category used by real events', () => {
    const used = new Set(events.map((e) => e.category));
    expect(used.size).toBe(CATEGORIES.length);
    for (const exhibit of exhibits) {
      for (const category of exhibit.categories) expect(used.has(category)).toBe(true);
    }
  });
});

describe('quiz (§9.1)', () => {
  // Wrong options may be real figures, even from the same fact (e.g. the previous record), so
  // only the correct option is checked against the fact text.
  it.each(quiz.map((q) => [q.id, q] as const))(
    "%s: the correct option is quoted word for word from the entry's What happened",
    (_id, q) => {
      const exhibit = exhibits.find((x) => x.id === q.exhibitId)!;
      const node = content.nodesById.get(exhibit.entries[q.entry - 1]!)!;
      const fact = eventsById.get(node.eventId!)!;
      expect(fact.whatHappened).toContain(q.options[q.correct]);
    },
  );

  it('options within a question are all different', () => {
    for (const q of quiz) expect(new Set(Object.values(q.options)).size, q.id).toBe(3);
  });
});

describe('cause rule (§11, D15)', () => {
  it('no guide line in templates.json contains a cause phrase', () => {
    const offending = stringsIn(templates).filter((s) => hasCausePhrase(s.text));
    expect(offending).toEqual([]);
  });

  it('nodes.json uses a cause phrase only on nodes whose event has a Climate link', () => {
    const offending = nodes.flatMap((node) => {
      const linked = node.eventId ? eventsById.get(node.eventId)?.climateLink : null;
      return linked ? [] : stringsIn(node.text, node.id).filter((s) => hasCausePhrase(s.text));
    });
    expect(offending).toEqual([]);
  });
});

describe('templates.json', () => {
  it('noMatch lines never admit ignorance and always state the span and the five themes (§6.4)', () => {
    for (const line of templates.replies.noMatch) {
      const lower = line.toLowerCase();
      for (const phrase of IGNORANCE) expect(lower, line).not.toContain(phrase);
      expect(line).toContain('2020');
      expect(line).toContain('2026');
      for (const title of EXHIBIT_TITLES) expect(line, title).toContain(title);
    }
  });

  it('list lines say "in my records" and give the total; listMore lines say "and {more} more" (§6.5)', () => {
    for (const line of templates.replies.list) {
      expect(line).toContain('in my records');
      expect(placeholdersIn(line)).toEqual(expect.arrayContaining(['total', 'items']));
    }
    for (const line of templates.replies.listMore) expect(line).toContain('and {more} more');
  });

  it('every clarify line says "Speak plainly, visitor." (§5)', () => {
    for (const line of templates.replies.clarify) expect(line).toContain('Speak plainly, visitor.');
  });

  it('the alreadyTold lines say "I have told you of this already." (§6.4)', () => {
    for (const line of templates.replies.alreadyTold) {
      expect(line).toContain('I have told you of this already.');
    }
  });

  it('ending titles match §10', () => {
    expect(templates.endings['keeper-of-the-tides'].title).toBe('Keeper of the Tides');
    expect(templates.endings['student-of-the-sea'].title).toBe('Student of the Sea');
    expect(templates.endings.landlubber.title).toBe('Landlubber');
  });

  it('openers cover every category', () => {
    expect(Object.keys(templates.openers).sort()).toEqual([...CATEGORIES].sort());
  });
});

describe('the guide is named only in guide.json (root CLAUDE.md, open decisions)', () => {
  // `speaker` fields hold the guide's *id* (checked against guide.json by the loader), so they
  // are skipped; every other string, including all spoken lines, must not name the guide.
  it.each(Object.entries(CONTENT_FILES).filter(([key]) => key !== 'guide' && key !== 'events'))(
    '%s (%s) does not name the guide outside speaker ids',
    (_key, file) => {
      const json: unknown = JSON.parse(readFileSync(`${DEFAULT_CONTENT_DIR}${file}`, 'utf8'));
      const named = stringsIn(json).filter(
        (s) =>
          !/(^|\.)speaker$/.test(s.path) && s.text.toLowerCase().includes(guide.name.toLowerCase()),
      );
      expect(named).toEqual([]);
    },
  );
});

describe('data problems to fix in the spreadsheet (reported, never fail)', () => {
  it('reports the 10 cause-mismatch rows (§11)', () => {
    const open = CAUSE_MISMATCH_IDS.filter((id) => eventsById.get(id)?.climateLink === null);
    const fixed = CAUSE_MISMATCH_IDS.filter((id) => eventsById.get(id)?.climateLink);
    for (const id of CAUSE_MISMATCH_IDS) expect(eventsById.has(id), id).toBe(true);
    console.info(
      `[content check] Cause-mismatch rows (What happened mentions a cause, Climate link empty): ` +
        `${open.length} open${open.length ? ` (${open.join(', ')})` : ''}; ` +
        `${fixed.length} fixed${fixed.length ? ` (${fixed.join(', ')})` : ''}.`,
    );
  });

  it('reports 2026 rows whose Notes lack the caveat sentence (§11, CL-2026-045)', () => {
    const missing = events
      .filter((e) => e.year === 2026 && !e.notes?.includes('2026 figures may be revised.'))
      .map((e) => e.eventId);
    expect(eventsById.has('CL-2026-045')).toBe(true);
    console.info(
      `[content check] 2026 rows without "2026 figures may be revised." in Notes: ` +
        `${missing.length ? missing.join(', ') : 'none (CL-2026-045 is fixed)'}.`,
    );
  });
});
