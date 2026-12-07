/**
 * Converts the researched 2020–2026 events into R1 lore entries.
 *
 * Reads  docs/rooms/changing-sea/research/events.csv   (the facts and sources)
 *        server/content/changing-sea/retellings.json   (what Poseidon says)
 * Writes server/src/data/the-changing-sea-events.generated.json  (never edit it by hand)
 *
 * Run: npm run convert:events -w server
 *
 * Rules it keeps:
 * - historicalContext is the CSV text, word for word, with the column names as labels.
 * - poseidonDialogue and followUps come only from retellings.json. An event with no retelling
 *   is skipped and listed, so nobody has to invent Poseidon's words.
 * - Citations are the CSV's Source 1/2 publisher and URL. The CSV has no source title, so the
 *   citation title is the CSV's "Source type".
 * - A climate cause appears only through the CSV's "Climate link (as stated by source)" column
 *   and the retelling written from it.
 * - Every 2026 entry must say "may be revised", in the fact and in what Poseidon says.
 * - The output is checked against the lore schema before it is written.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loreFileSchema, type LoreEntry, type Citation } from '../src/models/loreSchema.js';

const ROOT = new URL('../../', import.meta.url);
const CSV_PATH = fileURLToPath(new URL('docs/rooms/changing-sea/research/events.csv', ROOT));
const RETELLINGS_PATH = fileURLToPath(new URL('server/content/changing-sea/retellings.json', ROOT));
const OUTPUT_PATH = fileURLToPath(
  new URL('server/src/data/the-changing-sea-events.generated.json', ROOT),
);

const REVISED = 'may be revised';

type Topic = 'Climate & Warming Ocean' | 'Catastrophic Sea Events' | 'Ocean Governance & Recovery';

/** Editorial choices per event: everything here is labelling, never a fact. */
interface Selection {
  slug: string;
  topic: Topic;
  mood: 'calm' | 'wrathful';
  keywords: string[];
  related: string[];
}

/**
 * The chosen events, in the order they were ranked: retold events first, then ocean events
 * with a stated climate link, then other ocean events. Events without a retelling are skipped
 * until one is written.
 */
const SELECTED: Record<string, Selection> = {
  'CL-2023-027': {
    slug: 'sea_surface_record',
    topic: 'Climate & Warming Ocean',
    mood: 'wrathful',
    keywords: [
      'sea surface temperature',
      'record',
      'ocean heat',
      'north atlantic',
      'hottest sea',
      '2023',
    ],
    related: [
      'record_ocean_heatwaves_2023',
      'cl_2026_044_hottest_sea_day',
      'global_coral_bleaching_events',
    ],
  },
  'CL-2025-001': {
    slug: 'biggest_coral_bleaching',
    topic: 'Climate & Warming Ocean',
    mood: 'wrathful',
    keywords: ['coral', 'bleaching', 'reef', 'heat stress', 'noaa', 'record'],
    related: [
      'global_coral_bleaching_events',
      'cl_2023_027_sea_surface_record',
      'record_ocean_heatwaves_2023',
    ],
  },
  'CL-2026-044': {
    slug: 'hottest_sea_day',
    topic: 'Climate & Warming Ocean',
    mood: 'wrathful',
    keywords: ['hottest day', 'sea surface temperature', 'record', 'august', 'ocean heat', '2026'],
    related: ['cl_2023_027_sea_surface_record', 'record_ocean_heatwaves_2023'],
  },
  'CL-2020-009': {
    slug: 'antarctica_record_heat',
    topic: 'Climate & Warming Ocean',
    mood: 'calm',
    keywords: ['antarctica', 'temperature record', 'esperanza', 'wmo', 'hottest', 'polar'],
    related: [
      'cl_2024_034_sea_ice_both_poles',
      'cl_2026_047_ice_sheet_loss',
      'arctic_sea_ice_retreat',
    ],
  },
  'CL-2024-034': {
    slug: 'sea_ice_both_poles',
    topic: 'Climate & Warming Ocean',
    mood: 'calm',
    keywords: ['sea ice', 'arctic', 'antarctic', 'record low', 'poles', 'ice extent'],
    related: [
      'arctic_sea_ice_retreat',
      'cl_2020_009_antarctica_record_heat',
      'cl_2026_047_ice_sheet_loss',
    ],
  },
  'CL-2026-047': {
    slug: 'ice_sheet_loss',
    topic: 'Climate & Warming Ocean',
    mood: 'calm',
    keywords: ['greenland', 'antarctica', 'ice sheet', 'ice loss', 'glaciers', 'gigatonnes'],
    related: [
      'accelerated_sea_level_rise',
      'cl_2021_020_glaciers_sea_level',
      'cl_2026_054_thwaites_glacier',
    ],
  },
  'CL-2020-058': {
    slug: 'atlantic_hurricane_season',
    topic: 'Catastrophic Sea Events',
    mood: 'wrathful',
    keywords: ['hurricane', 'atlantic', 'hurricane season', 'named storms', 'storm surge', '2020'],
    related: ['cl_2024_029_hurricane_helene', 'cl_2020_015_cyclone_amphan'],
  },
  'CL-2020-015': {
    slug: 'cyclone_amphan',
    topic: 'Catastrophic Sea Events',
    mood: 'wrathful',
    keywords: ['cyclone', 'amphan', 'bay of bengal', 'india', 'bangladesh', 'super cyclone'],
    related: ['cl_2020_058_atlantic_hurricane_season', 'indian_ocean_tsunami_2004'],
  },
  'CL-2024-029': {
    slug: 'hurricane_helene',
    topic: 'Catastrophic Sea Events',
    mood: 'wrathful',
    keywords: ['hurricane', 'helene', 'florida', 'appalachians', 'flooding', 'katrina'],
    related: ['cl_2020_058_atlantic_hurricane_season', 'cl_2026_034_coastal_floods'],
  },
  'CL-2021-020': {
    slug: 'glaciers_sea_level',
    topic: 'Climate & Warming Ocean',
    mood: 'calm',
    keywords: ['glaciers', 'sea level rise', 'ice loss', 'melting', 'tonnes of ice'],
    related: [
      'accelerated_sea_level_rise',
      'cl_2026_047_ice_sheet_loss',
      'cl_2026_054_thwaites_glacier',
    ],
  },
  'CL-2026-034': {
    slug: 'coastal_floods',
    topic: 'Climate & Warming Ocean',
    mood: 'wrathful',
    keywords: [
      'coastal flooding',
      'floods',
      'sea level',
      '100-year flood',
      'coasts',
      'climate change',
    ],
    related: [
      'accelerated_sea_level_rise',
      'cl_2026_054_thwaites_glacier',
      'cl_2021_020_glaciers_sea_level',
    ],
  },
  'CL-2026-054': {
    slug: 'thwaites_glacier',
    topic: 'Climate & Warming Ocean',
    mood: 'calm',
    keywords: ['thwaites', 'doomsday glacier', 'west antarctica', 'sea level', 'glacier', '2100'],
    related: [
      'accelerated_sea_level_rise',
      'cl_2026_047_ice_sheet_loss',
      'cl_2021_020_glaciers_sea_level',
    ],
  },
  'CL-2023-007': {
    slug: 'high_seas_treaty_adopted',
    topic: 'Ocean Governance & Recovery',
    mood: 'calm',
    keywords: [
      'high seas treaty',
      'bbnj',
      'united nations',
      'international waters',
      'marine protection',
      'treaty',
    ],
    related: [
      'un_high_seas_treaty_bbnj',
      'cl_2024_018_itlos_opinion',
      'marpol_international_shipping_law',
    ],
  },
  'CL-2023-040': {
    slug: 'cop28',
    topic: 'Ocean Governance & Recovery',
    mood: 'calm',
    keywords: [
      'cop28',
      'dubai',
      'uae consensus',
      'fossil fuels',
      'climate summit',
      'loss and damage',
    ],
    related: ['cl_2023_007_high_seas_treaty_adopted', 'cl_2024_018_itlos_opinion'],
  },
  'CL-2024-018': {
    slug: 'itlos_opinion',
    topic: 'Ocean Governance & Recovery',
    mood: 'calm',
    keywords: [
      'itlos',
      'law of the sea',
      'tribunal',
      'greenhouse gases',
      'marine pollution',
      'hamburg',
    ],
    related: [
      'marpol_international_shipping_law',
      'cl_2023_007_high_seas_treaty_adopted',
      'ocean_acidification_carbon_sink',
    ],
  },
  // Chosen, but no retelling yet: skipped and listed until one is written.
  'CL-2020-008': {
    slug: 'storm_ciara',
    topic: 'Catastrophic Sea Events',
    mood: 'wrathful',
    keywords: ['storm ciara', 'windstorm', 'europe'],
    related: [],
  },
  'CL-2024-002': {
    slug: 'fifteen_months_sea_records',
    topic: 'Climate & Warming Ocean',
    mood: 'wrathful',
    keywords: ['sea surface temperature', 'record'],
    related: [],
  },
  'CL-2025-005': {
    slug: 'sea_warming_fourfold',
    topic: 'Climate & Warming Ocean',
    mood: 'calm',
    keywords: ['sea surface warming', 'rate'],
    related: [],
  },
  'CL-2025-014': {
    slug: 'marine_heatwave_days',
    topic: 'Climate & Warming Ocean',
    mood: 'wrathful',
    keywords: ['marine heatwave'],
    related: [],
  },
  'CL-2026-005': {
    slug: 'ocean_heat_ninth_record',
    topic: 'Climate & Warming Ocean',
    mood: 'calm',
    keywords: ['ocean heat content'],
    related: [],
  },
  'CL-2021-010': {
    slug: 'amoc_weakest',
    topic: 'Climate & Warming Ocean',
    mood: 'calm',
    keywords: ['amoc', 'gulf stream'],
    related: [],
  },
  'CL-2026-022': {
    slug: 'amoc_weakening',
    topic: 'Climate & Warming Ocean',
    mood: 'calm',
    keywords: ['amoc', 'overturning circulation'],
    related: [],
  },
  'CL-2023-001': {
    slug: 'antarctic_sea_ice_low',
    topic: 'Climate & Warming Ocean',
    mood: 'calm',
    keywords: ['antarctic', 'sea ice'],
    related: [],
  },
  'CL-2025-009': {
    slug: 'arctic_winter_max_low',
    topic: 'Climate & Warming Ocean',
    mood: 'calm',
    keywords: ['arctic', 'sea ice'],
    related: [],
  },
  'CL-2021-051': {
    slug: 'reefs_lost_coral',
    topic: 'Climate & Warming Ocean',
    mood: 'calm',
    keywords: ['coral', 'reef', 'gcrmn'],
    related: [],
  },
  'CL-2026-007': {
    slug: 'high_seas_treaty_in_force',
    topic: 'Ocean Governance & Recovery',
    mood: 'calm',
    keywords: ['high seas treaty'],
    related: [],
  },
  'CL-2024-035': {
    slug: 'warm_ocean_hurricanes',
    topic: 'Catastrophic Sea Events',
    mood: 'wrathful',
    keywords: ['hurricane', 'ocean warming'],
    related: [],
  },
  'CL-2022-028': {
    slug: 'mediterranean_die_offs',
    topic: 'Climate & Warming Ocean',
    mood: 'wrathful',
    keywords: ['mediterranean', 'marine heatwave'],
    related: [],
  },
};

interface Retelling {
  whatHappened: string;
  humanImpact?: string;
  climateLink?: string;
  notes?: string;
}

type CsvRow = Record<string, string>;

/** Parses CSV with quoted fields ("a, b" and "" for a quote). */
function parseCsv(text: string): CsvRow[] {
  const records: string[][] = [];
  let field = '';
  let record: string[] = [];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      record.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      record.push(field);
      records.push(record);
      record = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || record.length > 0) {
    record.push(field);
    records.push(record);
  }
  const [header, ...rows] = records.filter((r) => r.some((cell) => cell.trim() !== ''));
  if (header === undefined) throw new Error('events.csv is empty');
  return rows.map((cells) =>
    Object.fromEntries(header.map((name, i) => [name, (cells[i] ?? '').trim()])),
  );
}

function column(row: CsvRow, name: string): string {
  const value = row[name];
  if (value === undefined) throw new Error(`events.csv has no "${name}" column`);
  return value;
}

/** Ends a CSV cell with a full stop, so labelled cells read as sentences. */
function sentence(text: string): string {
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

/** The fact card: the event name, date and CSV cells, word for word, with their column names. */
function historicalContextOf(row: CsvRow): string {
  const parts = [
    `${column(row, 'Event')} (${column(row, 'Date')}): ${sentence(column(row, 'What happened'))}`,
  ];
  const labelled: [string, string][] = [
    ['Human impact', 'Human impact'],
    ['Climate link (as stated by source)', 'Climate link (as stated by source)'],
    ['Notes', 'Note'],
  ];
  for (const [name, label] of labelled) {
    const value = column(row, name);
    if (value !== '') parts.push(`${label}: ${sentence(value)}`);
  }
  return parts.join(' ');
}

function citationsOf(row: CsvRow): Citation[] {
  const citations: Citation[] = [];
  for (const n of [1, 2]) {
    const publisher = column(row, `Source ${n} publisher`);
    if (publisher === '') continue;
    const url = column(row, `Source ${n} URL`);
    citations.push({
      publisher,
      title: column(row, `Source ${n} type`) || publisher,
      ...(url !== '' && { url }),
    });
  }
  return citations;
}

function convert(id: string, row: CsvRow, retelling: Retelling, selection: Selection): LoreEntry {
  const is2026 = column(row, 'Year') === '2026';
  const historicalContext = historicalContextOf(row);

  // A 2026 note is the "may be revised" warning, so Poseidon always says it; other notes are
  // extra detail for "tell me more".
  const spokenNote = is2026 && retelling.notes !== undefined ? retelling.notes : undefined;
  const poseidonDialogue = [retelling.whatHappened, spokenNote].filter(Boolean).join(' ');
  const followUps = [
    retelling.humanImpact,
    retelling.climateLink,
    is2026 ? undefined : retelling.notes,
  ].filter((line): line is string => line !== undefined);

  if (
    retelling.climateLink !== undefined &&
    column(row, 'Climate link (as stated by source)') === ''
  ) {
    throw new Error(`${id}: the retelling gives a climate link but the CSV states none`);
  }
  if (is2026 && !(historicalContext.includes(REVISED) && poseidonDialogue.includes(REVISED))) {
    throw new Error(`${id}: a 2026 entry must say "${REVISED}" in the fact and the dialogue`);
  }
  if (followUps.length > 2) {
    throw new Error(`${id}: more than 2 follow-ups; the schema allows 2`);
  }

  return {
    id: `${id.toLowerCase().replace(/-/g, '_')}_${selection.slug}`,
    title: column(row, 'Event'),
    topic: selection.topic,
    kind: 'history',
    mood: selection.mood,
    keywords: selection.keywords,
    historicalContext,
    poseidonDialogue,
    followUps,
    semanticConcepts: [column(row, 'Category').toLowerCase(), column(row, 'Region').toLowerCase()],
    citations: citationsOf(row),
    related: selection.related,
  };
}

function main(): void {
  const rows = new Map(parseCsv(readFileSync(CSV_PATH, 'utf8')).map((r) => [column(r, 'ID'), r]));
  const retellings = (
    JSON.parse(readFileSync(RETELLINGS_PATH, 'utf8')) as { retellings: Record<string, Retelling> }
  ).retellings;

  const entries: LoreEntry[] = [];
  const waiting: string[] = [];
  for (const [id, selection] of Object.entries(SELECTED)) {
    const row = rows.get(id);
    if (row === undefined) throw new Error(`${id} is not in events.csv`);
    const retelling = retellings[id];
    if (retelling === undefined) {
      waiting.push(`${id}  ${column(row, 'Event')}`);
      continue;
    }
    entries.push(convert(id, row, retelling, selection));
  }

  const file = loreFileSchema.parse({
    metadata: {
      domain: 'museum_of_the_sea_knowledge',
      version: '1.0.0',
      timeWindow: '2020 to 2026',
    },
    entries,
  });

  writeFileSync(OUTPUT_PATH, `${JSON.stringify(file, null, 2)}\n`);
  console.info(`Wrote ${entries.length} entries to ${OUTPUT_PATH}`);
  if (waiting.length > 0) {
    console.info(
      `\nWaiting for a retelling (${waiting.length}), not converted:\n  ${waiting.join('\n  ')}`,
    );
  }
}

main();
