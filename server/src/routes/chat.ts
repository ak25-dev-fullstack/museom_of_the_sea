/**
 * @module routes/chat
 *
 * `POST /api/chat`: the visitor sends a message and gets Poseidon's reply.
 * When no entry answers the question well, the AI fallback may (see ai/aiFallback.ts).
 * `POST /api/chat/regenerate`: the last answer was not what the visitor asked,
 * so Claude answers that question instead. Only when the AI fallback is on.
 * `POST /api/chat/offering`: the visitor picks an offering, which ends a lockout.
 * Each visitor has a session (see services/sessions.ts) for follow-ups and
 * for Poseidon's patience (see services/patience.ts).
 */
import { Router } from 'express';
import type {
  ChatMode,
  ChatRequest,
  ChatResponse,
  OfferingRequest,
  OfferingResponse,
  OfferingTier,
  RegenerateRequest,
  RegenerateResponse,
} from '@museum/shared';
import { HttpError } from '../errors.js';
import {
  getSearchIndex,
  isApology,
  lastEntryFacts,
  namesEntry,
  respond,
  surpriseLead,
} from '../services/chatService.js';
import { askAgain, withAiFallback, type AskClaude } from '../ai/aiFallback.js';
import { withAiVoice, type AiVoice } from '../ai/aiVoice.js';
import {
  addTold,
  addTurns,
  replaceReply,
  SESSION_ID_PATTERN,
  SessionStore,
} from '../services/sessions.js';
import { suggestNext } from '../services/suggestions.js';
import { withFamilyTree } from '../services/familyTree.js';
import { withAnimation } from '../services/animations.js';
import { RECENT_LINES, varyLine } from '../services/lineVariants.js';
import { applyLateInsult, applyOffering, applyPatience, toState } from '../services/patience.js';
import { withRecording } from '../services/recordings.js';

const MAX_TEXT_LENGTH = 500;

function isChatMode(value: unknown): value is ChatMode {
  return value === 'learning' || value === 'immersion';
}

function isOfferingTier(value: unknown): value is OfferingTier {
  return value === 'minor' || value === 'medium' || value === 'grand';
}

/**
 * Checks the request body by hand (no Zod).
 * Extra fields (e.g. a future sessionId or a fake patience) are ignored.
 */
export function parseChatRequest(body: unknown): ChatRequest {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid chat request', [
      'Request body must be a JSON object',
    ]);
  }

  const raw = body as { text?: unknown; mode?: unknown; sessionId?: unknown; voice?: unknown };
  const details: string[] = [];

  let trimmedText = '';
  if (typeof raw.text !== 'string') {
    details.push('text must be a string');
  } else {
    trimmedText = raw.text.trim();
    if (trimmedText.length === 0) {
      details.push('text must not be empty');
    } else if (trimmedText.length > MAX_TEXT_LENGTH) {
      details.push(`text must be at most ${MAX_TEXT_LENGTH} characters`);
    }
  }

  if (!isChatMode(raw.mode)) {
    details.push('mode must be "learning" or "immersion"');
  }

  if (
    raw.sessionId !== undefined &&
    (typeof raw.sessionId !== 'string' || !SESSION_ID_PATTERN.test(raw.sessionId))
  ) {
    details.push('sessionId must be 8-64 letters, digits or dashes');
  }

  if (details.length > 0) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid chat request', details);
  }

  return {
    text: trimmedText,
    mode: raw.mode as ChatMode,
    ...(raw.sessionId === undefined ? {} : { sessionId: raw.sessionId as string }),
    ...(raw.voice === true ? { voice: true } : {}),
  };
}

/** Checks the body of `POST /api/chat/offering` by hand, like parseChatRequest. */
export function parseOfferingRequest(body: unknown): OfferingRequest {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid offering request', [
      'Request body must be a JSON object',
    ]);
  }

  const raw = body as { sessionId?: unknown; mode?: unknown; tier?: unknown };
  const details: string[] = [];
  if (typeof raw.sessionId !== 'string' || !SESSION_ID_PATTERN.test(raw.sessionId)) {
    details.push('sessionId must be 8-64 letters, digits or dashes');
  }
  if (!isChatMode(raw.mode)) {
    details.push('mode must be "learning" or "immersion"');
  }
  if (!isOfferingTier(raw.tier)) {
    details.push('tier must be "minor", "medium" or "grand"');
  }
  if (details.length > 0) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid offering request', details);
  }

  return {
    sessionId: raw.sessionId as string,
    mode: raw.mode as ChatMode,
    tier: raw.tier as OfferingTier,
  };
}

/** Checks the body of `POST /api/chat/regenerate` by hand, like parseChatRequest. */
export function parseRegenerateRequest(body: unknown): RegenerateRequest {
  const { sessionId, voice } = (typeof body === 'object' && body !== null ? body : {}) as {
    sessionId?: unknown;
    voice?: unknown;
  };
  if (typeof sessionId !== 'string' || !SESSION_ID_PATTERN.test(sessionId)) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid regenerate request', [
      'sessionId must be 8-64 letters, digits or dashes',
    ]);
  }
  return { sessionId, ...(voice === true ? { voice } : {}) };
}

/**
 * Builds the chat router.
 *
 * @param askClaude - Asks Claude when no entry answers. Null turns the AI fallback off.
 * @param sessions - Where conversations are remembered. Tests pass their own.
 * @param random - Picks between lines that mean the same. Tests pass their own.
 * @param aiVoice - Speaks the replies that have no recording. Null leaves them as text only.
 */
export function createChatRouter(
  askClaude: AskClaude | null = null,
  sessions: SessionStore = new SessionStore(),
  random: () => number = Math.random,
  aiVoice: AiVoice | null = null,
): Router {
  const router = Router();
  router.post('/', async (req, res) => {
    const { text, mode, sessionId, voice = false } = parseChatRequest(req.body);
    const session = sessions.get(sessionId);
    const hadMore = session.lastEntryId !== null && session.hadMoreOf === session.lastEntryId;
    const told = session.toldEntryIds;
    const answer = respond(text, mode, undefined, session.lastEntryId, random, hadMore, told);
    const result = applyPatience(session.patience, answer.reply, mode, Date.now(), isApology(text));
    const locked = result.reply.kind === 'locked';
    // What to remember of the entry. A locked Poseidon refuses to answer, so the visitor was not told.
    const shown = locked
      ? {}
      : {
          lastEntryId: answer.entryId ?? session.lastEntryId,
          hadMoreOf: answer.gaveMore ? answer.entryId : session.hadMoreOf,
          toldEntryIds: addTold(answer.startsAgain ? [] : told, answer.entryId),
        };
    // Claude may answer instead of a loose match, so that entry is remembered only if it is shown.
    const mayBeReplaced = askClaude !== null && answer.isLoose === true && !locked;
    // Saved before Claude is asked, so a message sent meanwhile is not overwritten.
    sessions.save({
      ...session,
      ...(mayBeReplaced ? {} : shown),
      patience: result.patience,
      retry: null,
    });
    // A locked reply is never "not found", so it never reaches Claude.
    const answered = await withAiFallback(
      { reply: result.reply, suggestions: locked ? [] : answer.suggestions },
      { text, mode, history: session.history, lastEntry: lastEntryFacts(session.lastEntryId) },
      askClaude,
      answer.isLoose,
    );
    const isReplaced = mayBeReplaced && answered.reply.kind !== 'answer';
    const entryId = isReplaced ? null : answer.entryId;
    // Read the session again: another message may have changed it meanwhile.
    const latest = sessions.get(session.id);
    // An insult the word lists missed and Claude spotted.
    const lateInsult = answered.reply.kind === 'insult' && result.reply.kind !== 'insult';
    const { reply, patience } = lateInsult
      ? applyLateInsult(
          { before: session.patience, counted: result.patience, latest: latest.patience },
          answered.reply,
          mode,
          Date.now(),
        )
      : { reply: answered.reply, patience: result.patience };
    const next = isReplaced ? suggestNext(reply, null, getSearchIndex()) : answered.suggestions;
    const suggestions = lateInsult ? [] : next;
    const varied = varyLine(reply.text, session.recentLines, random);
    // Museum answers can miss the question. A surprise has no question to miss.
    const canRegenerate =
      askClaude !== null &&
      (reply.kind === 'answer' || reply.kind === 'notFound') &&
      surpriseLead(text, mode) === null;
    // Care messages are never kept: they are private and must not reach Claude.
    if (reply.kind !== 'care') {
      sessions.save({
        ...latest,
        ...(mayBeReplaced && !isReplaced ? shown : {}),
        patience: lateInsult ? patience : latest.patience,
        history: addTurns(latest.history, text, varied.text),
        recentLines: varied.line
          ? [...latest.recentLines, varied.line].slice(-RECENT_LINES)
          : latest.recentLines,
        retry: canRegenerate ? { text, mode, entryId, previousEntryId: session.lastEntryId } : null,
      });
    }
    const shownReply = withFamilyTree({ ...reply, text: varied.text }, text, entryId);
    const body: ChatResponse = {
      // Last, when the words are final: a voice must say exactly what is shown.
      reply: await withAiVoice(withAnimation(withRecording(shownReply)), voice, aiVoice),
      suggestions,
      // Only for an answer: a locked Poseidon refuses, although the entry was found.
      ...(reply.kind === 'answer' && entryId ? { entryId } : {}),
      sessionId: session.id,
      state: toState(patience),
      canRegenerate,
    };
    res.json(body);
  });

  router.post('/regenerate', async (req, res) => {
    const { sessionId, voice = false } = parseRegenerateRequest(req.body);
    const session = sessions.get(sessionId);
    const { retry } = session;
    const missed = session.history.at(-1);
    if (askClaude === null || retry === null || missed === undefined) {
      res.json({ reply: null } satisfies RegenerateResponse);
      return;
    }
    // Used up before Claude is asked, so a double click asks only once.
    sessions.save({ ...session, retry: null });
    const { text, mode, entryId, previousEntryId } = retry;
    const again = await askAgain(
      {
        text,
        mode,
        history: session.history.slice(0, -2), // without this question and its answer
        lastEntry: lastEntryFacts(previousEntryId),
        missed: { answer: missed.text, entry: lastEntryFacts(entryId) },
      },
      askClaude,
    );
    // Asking again never changes his patience, so an insult flagged here is ignored.
    const reply = again?.kind === 'ai' ? again : null;
    if (reply) {
      const latest = sessions.get(session.id);
      // Follow-ups go back to the entry before, unless the question named this one.
      const rightEntry = entryId !== null && namesEntry(text, entryId);
      const isStillLast = latest.lastEntryId === session.lastEntryId;
      sessions.save({
        ...latest,
        lastEntryId:
          isStillLast && !rightEntry ? (previousEntryId ?? latest.lastEntryId) : latest.lastEntryId,
        history: replaceReply(latest.history, missed.text, reply.text),
      });
    }
    // The old answer came from the wrong entry, so only the question decides about the tree.
    const shownReply = reply && withFamilyTree(reply, text, null);
    const spoken = shownReply && (await withAiVoice(shownReply, voice, aiVoice));
    res.json({ reply: spoken } satisfies RegenerateResponse);
  });

  // An offering ends a lockout, every time. It is not part of the conversation,
  // so the history and the last answer stay as they were.
  router.post('/offering', (req, res) => {
    const { sessionId } = parseOfferingRequest(req.body);
    const session = sessions.get(sessionId);
    const patience = applyOffering(session.patience);
    if (patience !== session.patience) sessions.save({ ...session, patience });
    const body: OfferingResponse = { sessionId: session.id, state: toState(patience) };
    res.json(body);
  });
  return router;
}
