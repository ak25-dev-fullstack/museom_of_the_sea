/**
 * @module services/suggestions
 *
 * Picks up to 3 questions the visitor could ask next.
 *
 * - After an answer: other entries on the same topic ("Sea Deities"), in
 *   content order, starting after the one just answered. A small topic is
 *   filled up with starters (Poseidon is the only entry in his).
 * - After anything else: the first three starter entries, one from each hall.
 * - After an insult or a care reply: none.
 *
 * Entries the visitor was already told about are left out. When the topic and the
 * starters run out, other offered entries fill the gaps. Only once everything was
 * told do entries come back.
 *
 * Poseidon stays at the centre: of the changing-sea entries, only those in
 * FEATURED_SEA_IDS are offered. The others still answer when somebody asks.
 *
 * Every suggestion is "Tell me about <short name>" ("Medusa, the Mortal Gorgon"
 * -> "Medusa"), or a written question where a title doesn't read well that way.
 * A test checks that each one is answered by its own entry.
 */
import type { ChatReply } from '@museum/shared';
import type { ContentEntry } from '../content/schema.js';
import type { SearchIndex } from '../engine/bm25.js';

/** How many suggestions a reply gets at most. */
export const SUGGESTION_COUNT = 3;

/**
 * Starter entries, for replies that answered nothing: one from each hall, and
 * one more, so three are left when the answer was one of them.
 */
export const STARTER_ENTRY_IDS: readonly string[] = [
  'god_poseidon',
  'creature_medusa',
  'rms_titanic_solas_1912',
  'god_odysseus',
];

/** The changing-sea entries that suit a talk with Poseidon. The content owner edits this list. */
export const FEATURED_SEA_IDS: ReadonlySet<string> = new Set([
  'atlantis_plato_legend',
  'rms_titanic_solas_1912',
  'great_pacific_garbage_patch',
  'industrial_whaling_and_1986_moratorium',
  'global_coral_bleaching_events',
  'ocean_tides_moon',
  'ocean_salt_origin',
  'thera_eruption_minoan_tsunami',
  'trieste_mariana_trench_1960',
]);

/** Whether to offer an entry unasked: every god and creature, and the featured sea entries. */
export function isOffered(entry: ContentEntry): boolean {
  return /^(god|creature)_/.test(entry.id) || FEATURED_SEA_IDS.has(entry.id);
}

/** Questions for entries whose title is too long, or isn't a name. */
const WRITTEN_QUESTIONS: Readonly<Record<string, string>> = {
  ancient_mediterranean_baseline: 'What was the ancient Mediterranean like?',
  thera_eruption_minoan_tsunami: 'Tell me about the Thera eruption',
  doggerland_storegga_submersion: 'What happened to Doggerland?',
  rms_titanic_solas_1912: 'What happened to the Titanic?',
  lisbon_earthquake_tsunami_1755: 'Tell me about the 1755 Lisbon earthquake',
  tohoku_tsunami_2011: 'Tell me about the 2011 Tohoku tsunami',
  trieste_mariana_trench_1960: 'How deep is the Mariana Trench?',
  galapagos_hydrothermal_vents_1977: 'What are hydrothermal vents?',
  unmapped_seafloor_seabed_2030: 'How much of the seafloor is mapped?',
  bikini_atoll_nuclear_tests_1946: 'What happened at Bikini Atoll?',
  great_pacific_garbage_patch: 'What is the Great Pacific Garbage Patch?',
  coastal_dead_zones_hypoxia: 'What are ocean dead zones?',
  industrial_whaling_and_1986_moratorium: 'Why was whaling banned?',
  atlantic_cod_collapse_1992: 'Why did the Atlantic cod collapse?',
  suez_canal_lessepsian_migration: 'How did the Suez Canal change the sea?',
  shark_ray_population_crash: 'Why are sharks disappearing?',
  shipping_noise_whale_strikes: 'How do ships harm whales?',
  deep_sea_mining_clarion_clipperton: 'What is deep-sea mining?',
  global_coral_bleaching_events: 'Why are corals bleaching?',
  ocean_acidification_carbon_sink: 'What is ocean acidification?',
  record_ocean_heatwaves_2023: 'What is a marine heatwave?',
  arctic_sea_ice_retreat: 'Why is Arctic sea ice melting?',
  accelerated_sea_level_rise: 'Why are sea levels rising?',
  marpol_international_shipping_law: 'What is the MARPOL Convention?',
  humpback_whale_conservation_recovery: 'How did humpback whales recover?',
  un_high_seas_treaty_bbnj: 'What is the High Seas Treaty?',
  ocean_tides_moon: 'Why do ocean tides happen?',
  ocean_salt_origin: 'Why is the sea salty?',
};

/** "Aphrodite (Venus)" -> "Aphrodite". */
export function shortTitle(title: string): string {
  return title.replace(/\s*\([^)]*\)/g, '').trim();
}

/** The name to say in a sentence: "Medusa, the Mortal Gorgon" -> "Medusa". */
export function shortName(title: string): string {
  return shortTitle(title).split(',')[0] ?? title;
}

/** The question that asks for this entry: "Tell me about the Sirens", "Why is the sea salty?". */
export function suggestionFor(entry: ContentEntry): string {
  return (
    WRITTEN_QUESTIONS[entry.id] ??
    `Tell me about ${shortName(entry.title).replace(/^The /, 'the ')}`
  );
}

/**
 * The entries to suggest after a reply.
 *
 * @param reply - The reply just given.
 * @param entryId - The entry it answered with, or null. In Immersion Mode the
 *   reply has no citation, so the caller passes the id it found.
 * @param told - The entries the visitor was already told about.
 */
export function entriesNext(
  reply: ChatReply,
  entryId: string | null,
  index: SearchIndex,
  told: readonly string[] = [],
): ContentEntry[] {
  if (reply.kind === 'insult' || reply.kind === 'care') return [];
  const entries = index.entries.map((item) => item.entry);
  const current = entryId ? entries.find((entry) => entry.id === entryId) : undefined;
  const starters = STARTER_ENTRY_IDS.flatMap((id) => entries.filter((entry) => entry.id === id));
  let picks = starters;
  if (current) {
    const sameTopic = entries.filter((entry) => entry.topic === current.topic);
    const at = sameTopic.indexOf(current);
    const others = [...sameTopic.slice(at + 1), ...sameTopic.slice(0, at)].filter(isOffered);
    picks = [...others, ...starters.filter((entry) => !sameTopic.includes(entry))];
  }
  const isUntold = (entry: ContentEntry) => entry !== current && !told.includes(entry.id);
  const untold = [...picks, ...entries.filter(isOffered)].filter(isUntold);
  return [...new Set([...untold, ...picks])].slice(0, SUGGESTION_COUNT);
}

/** The same entries as questions, for the `suggestions` of a reply. */
export function suggestNext(
  reply: ChatReply,
  entryId: string | null,
  index: SearchIndex,
  told: readonly string[] = [],
): string[] {
  return entriesNext(reply, entryId, index, told).map(suggestionFor);
}
