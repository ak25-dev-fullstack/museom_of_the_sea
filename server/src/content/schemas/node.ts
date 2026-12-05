/**
 * @module content/schemas/node
 *
 * Zod schema for a dialogue node in the museum's agreed node schema (root `CLAUDE.md`), with the
 * optional `eventId` the changing sea room adds (spec §12.1, D4). Other rooms can reuse it.
 */
import { z } from 'zod';
import { lineSchema } from './line.js';

/** A condition on visitor state that a text variant or a choice can require. */
export const conditionSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('favour'),
    op: z.enum(['<', '<=', '>', '>=', '==', '!=']),
    value: z.number().int(),
  }),
  z.strictObject({
    type: z.literal('flag'),
    flag: z.string().min(1),
    value: z.boolean().optional(),
  }),
  z.strictObject({ type: z.literal('knows'), fact: z.string().min(1) }),
  z.strictObject({ type: z.literal('visited'), node: z.string().min(1) }),
  z.strictObject({ type: z.literal('galleryUnlocked'), gallery: z.string().min(1) }),
]);

/** A change to visitor state that a choice can make. */
export const effectSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('favour'), delta: z.number().int() }),
  z.strictObject({
    type: z.literal('setFlag'),
    flag: z.string().min(1),
    value: z.boolean().optional(),
  }),
  z.strictObject({ type: z.literal('learn'), fact: z.string().min(1) }),
  z.strictObject({ type: z.literal('unlockGallery'), gallery: z.string().min(1) }),
  z.strictObject({ type: z.literal('goto'), node: z.string().min(1) }),
]);

/** A choice the visitor can click. */
export const choiceSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9.-]+$/, 'must use only a–z, 0–9, "." and "-"'),
  label: z.string().min(1),
  next: z.string().min(1).optional(),
  conditions: z.array(conditionSchema).default([]),
  effects: z.array(effectSchema).default([]),
});

/** One dialogue node. */
export const nodeSchema = z
  .strictObject({
    id: z.string().regex(/^[a-z0-9.-]+$/, 'must use only a–z, 0–9, "." and "-"'),
    gallery: z.string().min(1),
    speaker: z.string().min(1),
    eventId: z
      .string()
      .regex(/^CL-\d{4}-\d{3}$/)
      .optional(),
    text: z.strictObject({
      default: lineSchema(['guideName']),
      variants: z
        .array(
          z.strictObject({
            when: z.array(conditionSchema).min(1),
            text: lineSchema(['guideName']),
          }),
        )
        .default([]),
    }),
    kind: z.enum(['history', 'myth']),
    source: z.string().min(1).optional(),
    choices: z.array(choiceSchema),
  })
  .refine((node) => !(node.eventId && node.source), {
    message: 'a node with an eventId takes its source from the event; remove "source"',
    path: ['source'],
  })
  .refine((node) => node.kind !== 'history' || node.eventId || node.source, {
    message: 'a history node needs a source (or an eventId)',
    path: ['source'],
  });

/** The `nodes.json` file. */
export const nodesFileSchema = z.strictObject({ nodes: z.array(nodeSchema).min(1) });

/** A condition. */
export type Condition = z.infer<typeof conditionSchema>;
/** An effect. */
export type Effect = z.infer<typeof effectSchema>;
/** A choice. */
export type Choice = z.infer<typeof choiceSchema>;
/** A dialogue node. */
export type DialogueNode = z.infer<typeof nodeSchema>;
