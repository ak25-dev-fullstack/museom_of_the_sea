/**
 * @module validation/requestSchemas
 *
 * Zod schemas for the bodies of `POST /api/chat`, `/api/tribute` and `/api/reset`.
 *
 * The schemas are plain (not strict) objects: a field they do not list is silently dropped, not
 * rejected. The client owns nothing but these fields, so a fake `patience` or `isLocked` it sends
 * is simply ignored and the server's own state is used.
 */
import { z } from 'zod';
import type { ChatRequest, ResetRequest, TributeRequest } from '@museum/shared';

/** Most characters a visitor may type in one message. */
export const MAX_TEXT_LENGTH = 300;

/** A session id: only ever a UUID the server created. */
const sessionId = z.uuid({ error: 'sessionId must be a session id from the server.' });

export const chatRequestSchema = z.object({
  sessionId: sessionId.optional(),
  text: z.string().trim().min(1).max(MAX_TEXT_LENGTH),
  mode: z.enum(['learning', 'immersion']),
});

export const tributeRequestSchema = z.object({
  sessionId,
  offeringId: z.string().trim().min(1).max(50),
});

export const resetRequestSchema = z.object({
  sessionId: sessionId.optional(),
});

// Compile-time check that the schemas and the shared types agree. If one changes without the
// other, typecheck fails here.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Assert<T extends true> = T;
export type SchemasMatchSharedTypes = Assert<
  [
    Same<z.infer<typeof chatRequestSchema>, ChatRequest>,
    Same<z.infer<typeof tributeRequestSchema>, TributeRequest>,
    Same<z.infer<typeof resetRequestSchema>, ResetRequest>,
  ] extends [true, true, true]
    ? true
    : false
>;
