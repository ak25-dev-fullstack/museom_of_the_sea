/**
 * @module middleware/validate
 *
 * Request body validation with Zod. Bad input is rejected with a 400 before it reaches any
 * controller. On success the parsed body replaces `req.body`, so the controller only ever sees
 * the fields the schema lists: anything else the client sent (such as a fake `patience`) is gone.
 *
 * @example
 * router.post('/chat', validateBody(chatRequestSchema), handler);
 */
import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';
import { HttpError } from '../errors.js';

/** One validation problem, as sent to the client. */
export interface FieldProblem {
  /** Dotted path of the field, or `(body)` for the body as a whole. */
  field: string;
  message: string;
}

/**
 * Builds middleware that validates `req.body` against a Zod schema.
 *
 * @param schema - The body schema.
 * @returns Express middleware that calls `next` with a 400 `VALIDATION_ERROR` on invalid input.
 */
export function validateBody(schema: ZodType): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      // Only the field and a short message: never the raw Zod issue or the input value.
      const details: FieldProblem[] = result.error.issues.map((issue) => ({
        field: issue.path.length > 0 ? issue.path.map(String).join('.') : '(body)',
        message: issue.message,
      }));
      return next(new HttpError(400, 'VALIDATION_ERROR', 'Invalid request body.', details));
    }
    req.body = result.data;
    next();
  };
}
