/**
 * @module content/schemas/retelling
 *
 * Zod schema for `retellings.json` (D29): hand-written spoken versions of the curated events'
 * layers, so the guide talks instead of reading out a record. The exact source wording stays in
 * `facts[]`. The loader checks each retelling against its event (the id exists, and a layer is
 * retold exactly when the event has it); `tests/content/retellings.test.ts` checks the numbers.
 */
import { z } from 'zod';

/** One spoken sentence group: plain text, no placeholders. */
const spoken = z
  .string()
  .min(1)
  .refine((s) => !/[{}]/.test(s), { message: 'must not contain "{" or "}"' });

/** The spoken layers of one event, keyed by the fact field each one retells (D25 layers). */
export const retellingSchema = z.strictObject({
  /** Layer 1. Every event has it. */
  whatHappened: spoken,
  /** Layer 2, only when the event has a Human impact. */
  humanImpact: spoken.optional(),
  /** Layer 3, only when the event has a Climate link. */
  climateLink: spoken.optional(),
  /** Layer 4 (the Notes part), only when the event has Notes. */
  notes: spoken.optional(),
});

/** `retellings.json`: a note for content writers, and the retellings by event id. */
export const retellingsFileSchema = z.strictObject({
  _note: z.string().min(1),
  retellings: z.record(
    z.string().regex(/^CL-\d{4}-\d{3}$/, 'must look like CL-2020-001'),
    retellingSchema,
  ),
});

/** The spoken layers of one event. */
export type Retelling = z.infer<typeof retellingSchema>;

/** The fact fields a retelling can retell, in layer order. */
export const RETOLD_FIELDS = ['whatHappened', 'humanImpact', 'climateLink', 'notes'] as const;
