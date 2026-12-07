/**
 * @module routes/conversation
 *
 * `POST /api/chat`, `POST /api/tribute` and `POST /api/reset`. Each body is checked by its Zod
 * schema before the controller runs.
 */
import { Router } from 'express';
import type { SessionStore } from '../models/storage.js';
import { validateBody } from '../middleware/validate.js';
import {
  chatRequestSchema,
  resetRequestSchema,
  tributeRequestSchema,
} from '../validation/requestSchemas.js';
import { createConversationController } from '../controllers/conversationController.js';

export function createConversationRouter(sessions: SessionStore): Router {
  const controller = createConversationController(sessions);
  const router = Router();

  router.post('/chat', validateBody(chatRequestSchema), controller.chat);
  router.post('/tribute', validateBody(tributeRequestSchema), controller.tribute);
  router.post('/reset', validateBody(resetRequestSchema), controller.reset);

  return router;
}
