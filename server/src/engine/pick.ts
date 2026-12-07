/**
 * @module engine/pick
 *
 * Chooses what a typed question is about (spec §6.3–6.6): the candidate events for the filters,
 * sorted with exhibit context first, then the one event to tell (or `alreadyTold`), or the list
 * for a count question. Every step is a plain rule; nothing here is random (the seed only picks
 * wording, §12.4).
 */
import type { Fact } from '../content/schemas/fact.js';
import type { Filters } from './filters.js';
import { nameTextOf, onlyTopicAndUnknown } from './filters.js';
import { containsTerm } from './normalise.js';
import type { EngineContent } from './types.js';
import { entryOf } from './view.js';

/** The first year the guide's records cover (§6.3 step 1). */
export const FIRST_YEAR = 2020;
/** The last year the guide's records cover. */
export const LAST_YEAR = 2026;
/** How many events a list names (§6.5 rule 3). */
export const LIST_LIMIT = 8;

/** Where the visitor is asking from, and what they have already been told. */
export interface PickContext {
  /** Event ids told this visit (§4 `told`). */
  told: readonly string[];
  /** The exhibit the visitor is inside (§6.6), or `null` at the intro, hub or end. */
  exhibitId: string | null;
}

/** The decision for an ordinary climate question (§6.3, §6.4). */
export type Pick = { kind: 'answer' | 'alreadyTold'; fact: Fact } | { kind: 'noMatch' };

/** The decision for a list question (§6.5). */
export type ListPick = { kind: 'list'; total: number; items: Fact[] } | { kind: 'noMatch' };

/**
 * The exhibit the visitor is inside (§6.6): `currentNodeId` is one of its three entries. A quiz
 * doesn't change the node, so a quiz on that exhibit counts too.
 *
 * @param content - The room content.
 * @param currentNodeId - The visitor's node.
 * @returns The exhibit id, or `null` at the intro, the hub or the end.
 */
export function exhibitContext(content: EngineContent, currentNodeId: string): string | null {
  return entryOf(content, currentNodeId)?.exhibitId ?? null;
}

/**
 * Whether any year asked about is outside the records (§6.3 step 1).
 *
 * @param filters - The question's filters.
 * @returns `true` if a year is before 2020 or after 2026.
 */
export function yearOutOfRange(filters: Filters): boolean {
  return filters.years.some((y) => y < FIRST_YEAR || y > LAST_YEAR);
}

/** Compares two sort keys, highest first. */
function compareDesc(a: readonly (number | string)[], b: readonly (number | string)[]): number {
  for (let i = 0; i < a.length; i++) {
    const x = a[i] as number | string;
    const y = b[i] as number | string;
    if (x < y) return 1;
    if (x > y) return -1;
  }
  return 0;
}

/**
 * The candidate events for some filters, in pick order (§6.3 steps 3 and 5).
 *
 * An event is a candidate when its Year is one of the years (if any), its Category is one of the
 * categories (if any), and, if there are known words, its Event, Location or Region contains one
 * of them as a whole word. Candidates are sorted, highest first, by: exhibit context (§6.6),
 * Ocean link, a typed synonym phrase in the name (D30), Climate link filled, Year, then ID as a
 * string. The Date column is never parsed.
 *
 * @param content - The room content.
 * @param filters - The question's filters (the exact name is not used here).
 * @param exhibitId - The exhibit the visitor is inside, or `null`.
 * @returns A new array of candidates, best first (may be empty).
 */
export function candidates(
  content: EngineContent,
  filters: Filters,
  exhibitId: string | null,
): Fact[] {
  const context = new Set<string>(
    content.exhibits.find((x) => x.id === exhibitId)?.categories ?? [],
  );
  const key = (e: Fact): (number | string)[] => [
    context.has(e.category) ? 1 : 0,
    e.oceanLink ? 1 : 0,
    filters.phrases.some((p) => containsTerm(nameTextOf(content, e.eventId), p)) ? 1 : 0,
    e.climateLink ? 1 : 0,
    e.year,
    e.eventId,
  ];
  return content.events
    .filter(
      (e) =>
        (filters.years.length === 0 || filters.years.includes(e.year)) &&
        (filters.categories.length === 0 || filters.categories.includes(e.category)) &&
        (filters.known.length === 0 ||
          filters.known.some((w) => containsTerm(nameTextOf(content, e.eventId), w))),
    )
    .map((e) => ({ e, k: key(e) }))
    .sort((a, b) => compareDesc(a.k, b.k))
    .map(({ e }) => e);
}

/**
 * Picks the event for an ordinary climate question (§6.3).
 *
 * 1. A year outside 2020–2026, or only topic words with words nothing recognises ("why is the
 *    sea salty?", D26) → `noMatch`.
 * 2. An exact event name → that event (`alreadyTold` if told), whatever the exhibit context.
 * 3. Otherwise the first candidate not yet told → `answer`; all told → `alreadyTold` with the
 *    first candidate; no candidates → `noMatch`.
 *
 * @example pickEvent(content, extractFilters(content, 'what hurricanes happened in 2020'), { told: [], exhibitId: null })
 *   → { kind: 'answer', fact: CL-2020-058 }
 * @param content - The room content.
 * @param filters - The question's filters.
 * @param context - Told events and exhibit context.
 * @returns The decision.
 */
export function pickEvent(content: EngineContent, filters: Filters, context: PickContext): Pick {
  if (yearOutOfRange(filters) || onlyTopicAndUnknown(filters)) return { kind: 'noMatch' };
  const told = (fact: Fact) => context.told.includes(fact.eventId);
  if (filters.exact) {
    return { kind: told(filters.exact) ? 'alreadyTold' : 'answer', fact: filters.exact };
  }
  const found = candidates(content, filters, context.exhibitId);
  const first = found[0];
  if (!first) return { kind: 'noMatch' };
  const untold = found.find((e) => !told(e));
  return untold ? { kind: 'answer', fact: untold } : { kind: 'alreadyTold', fact: first };
}

/**
 * Picks the events for a list question (§6.5 rules 2–3). Exact names are ignored, and told events
 * are still counted.
 *
 * @example listEvents(content, extractFilters(content, 'storms in 2020', false), null)
 *   → { kind: 'list', total: 13, items: [8 events] }
 * @param content - The room content.
 * @param filters - The question's filters (count phrase already removed).
 * @param exhibitId - The exhibit the visitor is inside, or `null`.
 * @returns The total and the first {@link LIST_LIMIT} candidates, or `noMatch` (also for only
 *   topic words with unknown words, D26).
 */
export function listEvents(
  content: EngineContent,
  filters: Filters,
  exhibitId: string | null,
): ListPick {
  if (yearOutOfRange(filters) || onlyTopicAndUnknown(filters)) return { kind: 'noMatch' };
  const found = candidates(content, filters, exhibitId);
  if (found.length === 0) return { kind: 'noMatch' };
  return { kind: 'list', total: found.length, items: found.slice(0, LIST_LIMIT) };
}

/**
 * The event related to one already told (§6.7, D25): the first event of the same Category and
 * Year that isn't told, in the usual sort order (exhibit context first, §6.3 step 5); failing
 * that, the first untold one of the same Category in any year. Offered in the fourth follow-up
 * layer, and told by "another one".
 *
 * @example relatedEvent(content, CL-2020-058, { told: ['CL-2020-058'], exhibitId: null }) → CL-2020-015
 * @param content - The room content.
 * @param fact - The event the visitor is asking about.
 * @param context - Told events and exhibit context.
 * @returns The related event, or `null` if every event of that Category is told.
 */
export function relatedEvent(
  content: EngineContent,
  fact: Fact,
  context: PickContext,
): Fact | null {
  const fresh = (e: Fact) => e.eventId !== fact.eventId && !context.told.includes(e.eventId);
  const base = {
    categories: [fact.category],
    phrases: [],
    topic: [],
    known: [],
    exact: null,
    unknown: [],
  };
  return (
    candidates(content, { ...base, years: [fact.year] }, context.exhibitId).find(fresh) ??
    candidates(content, { ...base, years: [] }, context.exhibitId).find(fresh) ??
    null
  );
}
