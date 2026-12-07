/**
 * @module models/loreSchema
 *
 * The shape of a lore entry: one thing Poseidon can talk about, found by BM25 search.
 * Every data file in `src/data/` is checked against {@link loreFileSchema} when the server
 * starts (see `models/storage.ts`), so a typo in the content stops the server instead of
 * reaching a visitor.
 */
import { z } from 'zod';

/** Whether an entry is myth or historical fact. The brief requires the two to be labelled apart. */
export const LORE_KINDS = ['myth', 'history'] as const;

/** The tone of an entry's spoken line. */
export const LORE_MOODS = ['calm', 'wrathful'] as const;

const text = z.string().trim().min(1);

/** A source for an entry. `url` is optional only until every source has a checked link. */
export const citationSchema = z.strictObject({
  /** Author or organisation, e.g. "Homer" or "NOAA". */
  publisher: text,
  /** Work and passage, e.g. "Iliad 15.187-193". */
  title: text,
  /** A link to the source. Must be http or https. */
  url: z.url({ protocol: /^https?$/ }).optional(),
});

/** One lore entry. Unknown fields are rejected, so misspelt field names are caught. */
export const loreEntrySchema = z.strictObject({
  /** Unique across all data files, e.g. `god_poseidon`. */
  id: z.string().regex(/^[a-z0-9][a-z0-9_-]*$/, 'Use lowercase letters, digits, _ and -'),
  title: text,
  /** Group used for suggestions, e.g. "Sea Deities". */
  topic: text,
  kind: z.enum(LORE_KINDS),
  mood: z.enum(LORE_MOODS),
  /** Words BM25 should weight for this entry. */
  keywords: z.array(text).min(1),
  /** The fact, shown on the card. Every number Poseidon says must appear here. */
  historicalContext: text,
  /** What Poseidon says. */
  poseidonDialogue: text,
  /** Up to 2 more spoken lines, for "tell me more". */
  followUps: z.array(text).max(2),
  semanticConcepts: z.array(text),
  citations: z.array(citationSchema).min(1),
  /** Ids of up to 3 other entries, for "another one" and suggestions. */
  related: z.array(z.string()).max(3),
});

/** One data file: some metadata and its entries. */
export const loreFileSchema = z.strictObject({
  metadata: z.strictObject({
    domain: text,
    version: text,
    timeWindow: text,
  }),
  entries: z.array(loreEntrySchema).min(1),
});

export type Citation = z.infer<typeof citationSchema>;
export type LoreEntry = z.infer<typeof loreEntrySchema>;
export type LoreFile = z.infer<typeof loreFileSchema>;
export type LoreKind = (typeof LORE_KINDS)[number];
