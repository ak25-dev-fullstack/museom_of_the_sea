/**
 * @module content/schemas/fact
 *
 * Zod schemas for one climate event (`Fact`, spec §13.3) and for the generated
 * `events.generated.json` file that holds all of them. The import script builds the file; the
 * loader checks it again at startup, so a stale or hand-edited file is caught.
 */
import { z } from 'zod';
import { categorySchema } from '../categories.js';

/** A source as `{ publisher, url, type }` (spec §11, rule "sources"). */
export const sourceSchema = z.strictObject({
  publisher: z.string().min(1),
  url: z.string().regex(/^https?:\/\/\S+$/, 'must be an http(s) URL'),
  type: z.string().min(1),
});

/** One event, with its fields copied word for word from `events.csv` (spec §13.3). */
export const factSchema = z.strictObject({
  eventId: z.string().regex(/^CL-\d{4}-\d{3}$/, 'must look like CL-2020-001'),
  event: z.string().min(1),
  year: z.number().int().min(2020).max(2026),
  date: z.string().min(1),
  category: categorySchema,
  region: z.string().min(1),
  location: z.string().min(1),
  oceanLink: z.boolean(),
  whatHappened: z.string().min(1),
  humanImpact: z.string().min(1).nullable(),
  climateLink: z.string().min(1).nullable(),
  notes: z.string().min(1).nullable(),
  sources: z.array(sourceSchema).min(1).max(2),
});

/** The generated events file: a do-not-edit note, where it came from, and the events. */
export const eventsFileSchema = z
  .strictObject({
    _generated: z.string().min(1),
    source: z.string().min(1),
    count: z.number().int().nonnegative(),
    events: z.array(factSchema),
  })
  .refine((file) => file.count === file.events.length, {
    message: 'count does not match the number of events',
    path: ['count'],
  });

/** A source of a fact. */
export type Source = z.infer<typeof sourceSchema>;
/** One climate event as sent to the client. */
export type Fact = z.infer<typeof factSchema>;
/** The whole generated events file. */
export type EventsFile = z.infer<typeof eventsFileSchema>;
