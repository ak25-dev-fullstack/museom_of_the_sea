/**
 * @module engine/view
 *
 * Builds the view the client receives (`TurnResponse`, spec §13.3) from the visit state: the
 * choices for the current node (§7.1), exhibit progress, the favour band (§8.1), and the text of
 * an event-backed reply (§11.1). Everything here is derived from state, never stored twice.
 */
import type {
  ChoiceView,
  ExhibitProgress,
  Fact,
  FavourBand,
  ReplyKind,
  TurnResponse,
} from '@museum/shared';
import type { Condition, DialogueNode } from '../content/schemas/node.js';
import { quizView } from './quiz.js';
import type { Picker } from './random.js';
import type { EngineContent, VisitState } from './types.js';

/** The longest text a visitor may type (§13.2). */
export const MAX_TEXT_LENGTH = 300;

/** How many suggestions a reply offers. */
export const SUGGESTION_COUNT = 3;

/** The 2026 caveat sentence (§11). */
export const CAVEAT_2026 = '2026 figures may be revised.';

/**
 * The favour band the client sees instead of the number (§8.1).
 *
 * @param state - The visit state.
 * @returns `stormy` while flooded; otherwise `warm` (≥ 3), `neutral` (−1..2) or `cold` (≤ −2).
 */
export function favourBand(state: VisitState): FavourBand {
  if (state.flags.flooded) return 'stormy';
  if (state.favour >= 3) return 'warm';
  if (state.favour >= -1) return 'neutral';
  return 'cold';
}

/**
 * Which exhibit's entry the visitor is standing at, if any (§6.6).
 *
 * @param content - The room content.
 * @param nodeId - A node id.
 * @returns The exhibit id and the entry number (1–3), or `null` at the intro, hub or end.
 */
export function entryOf(
  content: EngineContent,
  nodeId: string,
): { exhibitId: string; entry: 1 | 2 | 3 } | null {
  for (const exhibit of content.exhibits) {
    const i = exhibit.entries.indexOf(nodeId);
    if (i >= 0) return { exhibitId: exhibit.id, entry: (i + 1) as 1 | 2 | 3 };
  }
  return null;
}

/** Whether the visitor holds an exhibit's token (stored as knowledge, §9). */
export function hasToken(state: VisitState, exhibitId: string): boolean {
  return state.knowledge.includes(`token:${exhibitId}`);
}

/**
 * Exhibit progress, derived from `visited` and `knowledge` (§4 rule "state").
 *
 * @param content - The room content.
 * @param state - The visit state.
 * @returns One entry per exhibit, in content order.
 */
export function exhibitProgress(content: EngineContent, state: VisitState): ExhibitProgress[] {
  return content.exhibits.map((exhibit) => ({
    id: exhibit.id,
    title: exhibit.title,
    entriesSeen: exhibit.entries.filter((id) => state.visited.includes(id)).length as 0 | 1 | 2 | 3,
    token: hasToken(state, exhibit.id),
  }));
}

/**
 * Whether an exhibit's quiz can be started (§9): all three entries seen, no token yet, and not
 * waiting for an entry to be re-read after a fail.
 *
 * @param content - The room content.
 * @param state - The visit state.
 * @param exhibitId - The exhibit.
 * @returns `true` if `quiz.start` should be offered.
 */
export function quizEligible(
  content: EngineContent,
  state: VisitState,
  exhibitId: string,
): boolean {
  const exhibit = content.exhibits.find((x) => x.id === exhibitId);
  if (!exhibit) return false;
  return (
    exhibit.entries.every((id) => state.visited.includes(id)) &&
    !hasToken(state, exhibitId) &&
    !state.changingSea.review.includes(exhibitId)
  );
}

/**
 * The choices for the visitor's current node (§7.1). Flooded and ended views are handled by
 * the caller.
 *
 * @param content - The room content.
 * @param state - The visit state.
 * @returns Choices in the order the spec gives.
 */
export function nodeChoices(content: EngineContent, state: VisitState): ChoiceView[] {
  const { labels } = content.templates;
  const leave = { id: 'leave', label: labels.leave };
  const at = entryOf(content, state.currentNodeId);
  if (!at) {
    return [...content.exhibits.map((x) => ({ id: `exhibit.${x.id}`, label: x.title })), leave];
  }
  const choices: ChoiceView[] = [];
  if (quizEligible(content, state, at.exhibitId)) {
    choices.push({ id: 'quiz.start', label: labels.quizStart });
  }
  if (at.entry < 3) choices.push({ id: 'next', label: labels.next });
  choices.push({ id: 'hub', label: labels.hub }, leave);
  return choices;
}

/**
 * Checks one node-schema condition against the state.
 *
 * @param condition - A condition from a text variant.
 * @param state - The visit state.
 * @returns Whether it holds. `galleryUnlocked` is always false in this room (no galleries yet).
 */
export function conditionHolds(condition: Condition, state: VisitState): boolean {
  switch (condition.type) {
    case 'favour': {
      const { op, value } = condition;
      const f = state.favour;
      return op === '<'
        ? f < value
        : op === '<='
          ? f <= value
          : op === '>'
            ? f > value
            : op === '>='
              ? f >= value
              : op === '=='
                ? f === value
                : f !== value;
    }
    case 'flag':
      return (state.flags[condition.flag] ?? false) === (condition.value ?? true);
    case 'knows':
      return state.knowledge.includes(condition.fact);
    case 'visited':
      return state.visited.includes(condition.node);
    case 'galleryUnlocked':
      return false;
  }
}

/**
 * Fills a line's placeholders. Only `{guideName}` and the list placeholders exist (see
 * `content/schemas/line.ts`).
 *
 * @param line - A guide line.
 * @param values - Values for the placeholders used.
 * @returns The line with every known placeholder replaced.
 */
export function fill(line: string, values: Record<string, string | number>): string {
  return line.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in values ? String(values[name]) : whole,
  );
}

/**
 * A node's text: the first variant whose conditions all hold, else the default.
 *
 * @param content - The room content.
 * @param node - The node.
 * @param state - The visit state.
 * @returns The text with `{guideName}` filled.
 */
export function nodeText(content: EngineContent, node: DialogueNode, state: VisitState): string {
  const variant = node.text.variants.find((v) => v.when.every((c) => conditionHolds(c, state)));
  return fill(variant ? variant.text : node.text.default, { guideName: content.guide.name });
}

/**
 * The first layer of an event (§11.1, D25): the opener, the Event name and Date, What happened
 * word for word, and the 2026 caveat. A typed answer, a `hear.*` choice and `alreadyTold` show
 * only this; the human impact and climate link come with follow-ups.
 *
 * @param fact - The event.
 * @param opener - The guide's line before the fact.
 * @returns The reply text.
 */
export function firstLayerText(fact: Fact, opener: string): string {
  let text = `${opener} ${fact.event} (${fact.date}): ${fact.whatHappened}`;
  if (fact.year === 2026) text += ` ${CAVEAT_2026}`;
  return text;
}

/**
 * The text of a reply that tells one event in full (§11.1): the opener, then the fact word for
 * word, the human impact and the source's climate link when present, and the 2026 caveat. Used
 * by exhibit entries and a wrong quiz answer (layers 1–3 at once, D25).
 *
 * @param content - The room content.
 * @param fact - The event.
 * @param opener - The guide's line before the fact (an entry's node text or an answer opener).
 * @param picker - The turn's seeded picker, for the lead-in lines.
 * @returns The reply text.
 */
export function factText(
  content: EngineContent,
  fact: Fact,
  opener: string,
  picker: Picker,
): string {
  const { templates } = content;
  let text = `${opener} ${fact.event} (${fact.date}): ${fact.whatHappened}`;
  if (fact.humanImpact) text += ` ${picker.pick(templates.impactLead)} ${fact.humanImpact}`;
  if (fact.climateLink) text += ` ${picker.pick(templates.causeLead)} ${fact.climateLink}`;
  if (fact.year === 2026) text += ` ${CAVEAT_2026}`;
  return text;
}

/** The parts of a reply a turn decides; {@link buildResponse} fills in the rest. */
export interface ReplyParts {
  kind: ReplyKind;
  text: string;
  facts?: Fact[];
  /** Defaults to the current node's choices. Ignored when ended or flooded. */
  choices?: ChoiceView[];
  /** Defaults to none. */
  suggestions?: string[];
  effects?: TurnResponse['effects'];
  ending?: TurnResponse['ending'];
  /** List replies only (§6.5); defaults to `null`. */
  list?: TurnResponse['list'];
}

/**
 * Builds the full view for a state and a reply. The choices follow the state first: none once
 * the visit has ended, and only `apologise` while flooded (§8.2), whatever the reply asked for;
 * otherwise the reply's choices, or the current node's. The `quiz` field comes from the state
 * (paused while flooded, D18).
 *
 * @param content - The room content.
 * @param state - The visit state *after* the turn.
 * @param sessionId - The session id to echo back.
 * @param parts - The reply decided by the turn.
 * @returns The `TurnResponse`.
 */
export function buildResponse(
  content: EngineContent,
  state: VisitState,
  sessionId: string,
  parts: ReplyParts,
): TurnResponse {
  const ended = state.changingSea.status === 'ended';
  const facts = parts.facts ?? [];
  const exhibits = exhibitProgress(content, state);
  return {
    sessionId,
    status: ended ? 'ended' : state.flags.flooded ? 'flooded' : 'active',
    turn: state.turn,
    reply: {
      kind: parts.kind,
      speaker: content.guide.id,
      text: parts.text,
      factKind: facts.length > 0 ? 'history' : parts.kind === 'intro' ? 'myth' : null,
      label: null,
    },
    facts,
    list: parts.list ?? null,
    choices: ended
      ? []
      : state.flags.flooded
        ? [{ id: 'apologise', label: content.templates.labels.apologise }]
        : (parts.choices ?? nodeChoices(content, state)),
    suggestions: parts.suggestions ?? [],
    input: { mode: ended ? 'none' : 'both', maxLength: MAX_TEXT_LENGTH },
    quiz: quizView(state),
    progress: {
      exhibits,
      tokens: exhibits.filter((x) => x.token).length,
      favourBand: favourBand(state),
    },
    effects: parts.effects ?? [],
    ending: parts.ending ?? null,
  };
}
