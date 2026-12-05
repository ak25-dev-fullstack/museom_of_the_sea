/**
 * @module routes/sessions
 *
 * The session routes (spec §13.1):
 *
 * | Method | Route                       | Success                     |
 * | ------ | --------------------------- | --------------------------- |
 * | POST   | `/api/sessions`             | 201 + the intro view        |
 * | GET    | `/api/sessions/:id`         | 200 + the last view         |
 * | POST   | `/api/sessions/:id/turns`   | 200 + the new view          |
 * | POST   | `/api/sessions/:id/choices` | same as a `choice` turn (D2) |
 *
 * Bodies and params are validated with Zod (§13.2) before the session is looked up, so a bad
 * body on an unknown session is a 400, not a 404. The handlers only translate HTTP to the
 * service; all logic is in the engine.
 */
import { Router } from 'express';
import { z } from 'zod';
import type { TurnInput } from '../engine/index.js';
import { validate } from '../middleware/validate.js';
import { MAX_SEED, type TurnsService } from '../services/turnsService.js';

/** `POST /api/sessions` body. */
export const startBody = z.strictObject({
  room: z.literal('changing-sea'),
  seed: z.number().int().min(0).max(MAX_SEED).optional(),
});

/** Params on every `:id` route. */
export const sessionParams = z.object({ id: z.uuid() });

const choiceId = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[a-z0-9.-]+$/);

/** `POST /api/sessions/:id/turns` body. */
export const turnBody = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('choice'), choiceId }),
  z.strictObject({ type: z.literal('text'), text: z.string().trim().min(1).max(300) }),
]);

/** `POST /api/sessions/:id/choices` body (the thin alias). */
export const choiceBody = z.strictObject({ choiceId });

/**
 * Builds the session router.
 *
 * @param service - The turns service to call.
 * @returns An Express router to mount at `/api/sessions`.
 */
export function sessionsRouter(service: TurnsService): Router {
  const router = Router();

  router.post('/', validate({ body: startBody }), (req, res) => {
    const { seed } = req.body as z.infer<typeof startBody>;
    res.status(201).json(service.start(seed));
  });

  router.get('/:id', validate({ params: sessionParams }), (req, res) => {
    res.json(service.view(req.params.id as string));
  });

  router.post('/:id/turns', validate({ params: sessionParams, body: turnBody }), (req, res) => {
    res.json(service.turn(req.params.id as string, req.body as TurnInput));
  });

  router.post('/:id/choices', validate({ params: sessionParams, body: choiceBody }), (req, res) => {
    const { choiceId: id } = req.body as z.infer<typeof choiceBody>;
    res.json(service.turn(req.params.id as string, { type: 'choice', choiceId: id }));
  });

  return router;
}
