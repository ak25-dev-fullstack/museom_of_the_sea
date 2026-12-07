/**
 * @module content/schemas/line
 *
 * A guide line with placeholders such as `{total}`. Each place a line is used allows only
 * certain placeholders, so a typo like `{totl}` or a placeholder the engine can't fill is caught
 * when content loads, not shown to a visitor.
 */
import { z } from 'zod';

/** Every placeholder the engine knows how to fill. */
export const PLACEHOLDERS = [
  'guideName',
  'total',
  'items',
  'more',
  'event',
  'when',
  'whatHappened',
] as const;

/** One placeholder name. */
export type Placeholder = (typeof PLACEHOLDERS)[number];

/**
 * Lists the placeholder names used in a line.
 *
 * @param line - A guide line, e.g. `"In my records: {total}."`.
 * @returns The names inside `{…}`, in order, e.g. `["total"]`.
 */
export function placeholdersIn(line: string): string[] {
  return [...line.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1] as string);
}

/**
 * A schema for one line that may use only the given placeholders.
 *
 * @param allowed - Placeholders this line may contain.
 * @returns A Zod string schema that rejects empty lines, stray braces and other placeholders.
 */
export function lineSchema(allowed: readonly Placeholder[] = []) {
  return z
    .string()
    .min(1)
    .superRefine((line, ctx) => {
      for (const name of placeholdersIn(line)) {
        if (!(allowed as readonly string[]).includes(name)) {
          ctx.addIssue({
            code: 'custom',
            message:
              allowed.length === 0
                ? `placeholder {${name}} is not allowed here (no placeholders are)`
                : `placeholder {${name}} is not allowed here (allowed: ${allowed.map((a) => `{${a}}`).join(', ')})`,
          });
        }
      }
      if (line.replace(/\{[^{}]*\}/g, '').match(/[{}]/)) {
        ctx.addIssue({ code: 'custom', message: 'has an unmatched "{" or "}"' });
      }
    });
}

/**
 * A schema for a list of equivalent lines (the seed picks one, spec §12.4).
 *
 * @param allowed - Placeholders each line may contain.
 * @param min - Fewest lines needed (default 2, so there is always some variety).
 * @returns A Zod array schema.
 */
export function linesSchema(allowed: readonly Placeholder[] = [], min = 2) {
  return z.array(lineSchema(allowed)).min(min);
}
