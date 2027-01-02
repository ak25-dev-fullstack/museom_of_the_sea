import { useEffect, useRef, useState } from 'react';
import type { ChatCitation as ApiCitation, Mood, ReplyVoice } from '@museum/shared';
import { ApiError, regenerateReply, sendChatMessage, sendOffering } from '../api/client';
import {
  FORBIDDEN_OFFERING_VOICE,
  GREETING_VOICE,
  TRIBUTE_ACCEPTANCE_VOICE,
  UNREACHABLE_VOICE,
} from '../content/recordings';
import {
  FORBIDDEN_OFFERING_REBUKE_TEXT,
  TRIBUTE_ACCEPTANCE_TEXT,
  getRandomOfferings,
  type OfferingItem,
} from '../content/tributes';
import type { ChatCitation, ChatMessage, ChatMode } from '../types/museumOfTheSea';
import { wait } from '../utils/wait';

/** First message shown at the top of a fresh conversation. */
export const OPENING_GREETING = 'Speak, mortal. The ocean listens.';

/** Fallback error lines shown when the API cannot be reached. */
export const ERROR_REPLY: { learning: string; immersion: string } = {
  learning: 'The deep archive could not be reached just now. Ask your question again in a moment.',
  immersion: 'The tides swallowed your words, mortal. Speak again.',
};

/** Shown when the server refuses the question itself, so it has to be changed first. */
export const REJECTED_REPLY: { learning: string; immersion: string } = {
  learning: 'The archive could not accept that question. Edit it, then send it again.',
  immersion: 'The sea will not carry those words, mortal. Change them, then speak again.',
};

/** Stages of the dock animation after Poseidon accepts a genuine offering. */
export type VoiceReturnPhase = 'idle' | 'consecrating' | 'surfacing';

/** Poseidon is seen thinking for at least this long before a reply. Slow replies wait no longer. */
export const MIN_THINKING_MS = 1000;

/** The latest reply, when the visitor can ask for a better one or was just told there is none. */
export interface Regeneration {
  messageId: string;
  /** False once the server has tried and found no better answer. */
  canAsk: boolean;
  /** True when the last try gave nothing. The old reply stays. */
  hasFailed: boolean;
}

const VOICE_RETURN_SURFACE_MS = 750;
const VOICE_RETURN_SETTLE_MS = 1400;
const WRATH_BLACKOUT_DURATION_MS = 5000;

/** The recording of a line written in the page. He is only heard in Immersion Mode. */
function voiceIn(mode: ChatMode, voice: ReplyVoice): ReplyVoice | undefined {
  return mode === 'immersion' ? voice : undefined;
}

/** The message for a request that failed, which depends on what went wrong. */
function createErrorMessage(error: unknown, mode: ChatMode): ChatMessage {
  const message: ChatMessage = {
    id: `msg-err-${Date.now()}`,
    sender: 'poseidon',
    text: ERROR_REPLY[mode],
    timestamp: Date.now(),
    mode,
    canRetry: true,
  };

  if (error instanceof ApiError && error.isRateLimited) return { ...message, text: error.message };
  if (error instanceof ApiError && error.isRejected) {
    return { ...message, text: REJECTED_REPLY[mode], canRetry: false };
  }
  return { ...message, voice: voiceIn(mode, UNREACHABLE_VOICE) };
}

function createOpeningMessages(mode: ChatMode): ChatMessage[] {
  return [
    {
      id: 'msg-init',
      sender: 'poseidon',
      text: OPENING_GREETING,
      timestamp: Date.now(),
      mode,
      voice: voiceIn(mode, GREETING_VOICE),
    },
  ];
}

/**
 * Maps a backend citation object into the list shape rendered by `CitationBox`.
 * Returns `undefined` outside Learning Mode or when the reply has no citation.
 */
export function mapReplyCitations(
  citation: ApiCitation | null | undefined,
  activeMode: ChatMode,
): ChatCitation[] | undefined {
  if (activeMode !== 'learning' || !citation) {
    return undefined;
  }

  return citation.sources.map((sourceText, index) => ({
    id: `${citation.entryId}-${index}`,
    title: citation.entryName,
    topic: citation.topic,
    source: sourceText,
  }));
}

/**
 * Manages the Museum of the Sea conversation: message list, active mode,
 * server session id, Poseidon's mood, lockout timer, offerings and tide-turn
 * ritual state.
 *
 * @param voiceOn - Whether Poseidon's voice is on. AI answers then come with a voice too.
 */
export function useMuseumChat(voiceOn = false) {
  const [mode, setMode] = useState<ChatMode>('immersion');
  const [messages, setMessages] = useState<ChatMessage[]>(() => createOpeningMessages('immersion'));
  const [isThinking, setIsThinking] = useState(false);
  /** Questions to ask next, from the latest reply. Null until the first reply arrives. */
  const [suggestions, setSuggestions] = useState<string[] | null>(null);
  const [regeneration, setRegeneration] = useState<Regeneration | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [mood, setMood] = useState<Mood>('calm');
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);
  /** True once he has accepted an apology during a lockout. He accepts only one. */
  const [isApologySpent, setIsApologySpent] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [offerings, setOfferings] = useState<OfferingItem[]>([]);
  const [lockoutCount, setLockoutCount] = useState(0);
  const [wrathMode, setWrathMode] = useState(false);
  const [forbiddenOfferingUsed, setForbiddenOfferingUsed] = useState(false);
  const [wrathBlackoutUntil, setWrathBlackoutUntil] = useState<number | null>(null);
  const [voicePhase, setVoicePhase] = useState<VoiceReturnPhase>('idle');
  const [consecratingOffering, setConsecratingOffering] = useState<OfferingItem | null>(null);
  const voiceTimersRef = useRef<number[]>([]);
  /** Goes up with every New Audience, so a reply to the old conversation can be dropped. */
  const audienceRef = useRef(0);
  /** Exchanges that were removed here but not on the server yet. The next request tells it. */
  const forgetRef = useRef<string[]>([]);
  /** Ids of the questions the visitor deleted, in case an answer is still on its way. */
  const deletedQuestionsRef = useRef(new Set<string>());

  const remainingLockoutSeconds =
    lockedUntil === null ? 0 : Math.max(0, Math.ceil((lockedUntil - nowMs) / 1000));
  const isLocked = remainingLockoutSeconds > 0;
  const isWrathBlackout = wrathBlackoutUntil !== null;

  // There is no question above the error if an offering failed, or if the visitor deleted it.
  const beforeLast = messages.at(-2);
  const hasFailedQuestion = messages.at(-1)?.canRetry && beforeLast?.sender === 'user';
  const failedQuestion = hasFailedQuestion ? beforeLast : undefined;

  function clearVoiceTimers() {
    voiceTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
    voiceTimersRef.current = [];
  }

  useEffect(
    () => () => {
      voiceTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
      voiceTimersRef.current = [];
    },
    [],
  );

  useEffect(() => {
    if (lockedUntil === null) return undefined;
    const tick = window.setInterval(() => {
      if (lockedUntil <= Date.now()) {
        setLockedUntil(null);
        setOfferings([]);
        setWrathBlackoutUntil(null);
        setNowMs(Date.now());
      } else {
        setNowMs(Date.now());
      }
    }, 250);
    return () => window.clearInterval(tick);
  }, [lockedUntil]);

  useEffect(() => {
    if (wrathBlackoutUntil === null) return undefined;
    const tick = window.setInterval(() => {
      if (Date.now() >= wrathBlackoutUntil) {
        setWrathBlackoutUntil(null);
        setOfferings(getRandomOfferings(true));
      }
    }, 100);
    return () => window.clearInterval(tick);
  }, [wrathBlackoutUntil]);

  /** Makes the server forget the exchanges of these removed messages. */
  function forgetMessages(removed: ChatMessage[]) {
    forgetRef.current.push(...removed.flatMap((m) => m.exchangeId ?? []));
  }

  /** Drops the exchanges the server has now forgotten. Others may have been added meanwhile. */
  function markForgotten(forgotten: string[]) {
    forgetRef.current = forgetRef.current.filter((id) => !forgotten.includes(id));
  }

  async function fetchPoseidonReply(userText: string, activeMode: ChatMode, questionId: string) {
    const audience = audienceRef.current;
    const forget = [...forgetRef.current];
    const askedAt = Date.now();
    setIsThinking(true);
    setRegeneration(null);

    try {
      const response = await sendChatMessage(
        userText,
        activeMode,
        sessionId ?? undefined,
        voiceOn,
        forget,
      );
      const { reply } = response;
      // Someone may need help quickly, so care replies never wait or appear word by word.
      const isCare = reply.kind === 'care';
      const thinkingLeft = MIN_THINKING_MS - (Date.now() - askedAt);
      if (!isCare && thinkingLeft > 0) await wait(thinkingLeft);
      if (audience !== audienceRef.current) return;

      const now = Date.now();
      const nextLockedUntil = response.state.lockedUntil;
      const nextIsLocked = nextLockedUntil !== null && nextLockedUntil > now;
      const startedLockout = nextIsLocked && !(isLocked && lockedUntil !== null);

      markForgotten(forget);
      setSessionId(response.sessionId);
      setSuggestions(response.suggestions);
      setMood(response.state.mood);
      setLockedUntil(nextLockedUntil);
      setIsApologySpent(response.state.apologySpent === true);
      setNowMs(now);

      if (startedLockout) {
        const nextLockoutCount = lockoutCount + 1;
        setLockoutCount(nextLockoutCount);
        setWrathMode(nextLockoutCount >= 3);
        setOfferings(getRandomOfferings(forbiddenOfferingUsed));
      } else if (!nextIsLocked) {
        setOfferings([]);
        setWrathMode(false);
        setWrathBlackoutUntil(null);
      }

      const poseidonMsg: ChatMessage = {
        id: `msg-pos-${Date.now()}`,
        sender: 'poseidon',
        text: reply.text,
        voice: reply.voice,
        animation: reply.animation,
        song: reply.song,
        timestamp: Date.now(),
        mode: activeMode,
        kind: reply.kind,
        exchangeId: response.exchangeId,
        citations: mapReplyCitations(reply.citation, activeMode),
        familyTree: reply.familyTree,
        entryId: response.entryId,
        isFourthWall: activeMode === 'learning' && reply.kind === 'insult',
        isSpoken: !isCare,
      };

      // The question was deleted while he was thinking, so its answer goes too. Help always shows.
      if (!isCare && deletedQuestionsRef.current.has(questionId)) {
        forgetMessages([poseidonMsg]);
        return;
      }

      setMessages((prev) => [...prev, poseidonMsg]);
      if (response.canRegenerate) {
        setRegeneration({ messageId: poseidonMsg.id, canAsk: true, hasFailed: false });
      }
    } catch (error) {
      if (audience !== audienceRef.current) return;

      setMessages((prev) => [...prev, createErrorMessage(error, activeMode)]);
    } finally {
      if (audience === audienceRef.current) setIsThinking(false);
    }
  }

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || isThinking || isWrathBlackout || voicePhase !== 'idle') {
      return;
    }

    const userMsg: ChatMessage = {
      id: `msg-user-${Date.now()}`,
      sender: 'user',
      text: trimmed,
      timestamp: Date.now(),
      mode,
    };

    setMessages((prev) => [...prev, userMsg]);
    await fetchPoseidonReply(trimmed, mode, userMsg.id);
  }

  /** Asks the failed question again. The error line goes, and the question stays where it is. */
  async function retryQuestion() {
    if (!failedQuestion || isThinking || isWrathBlackout || voicePhase !== 'idle') return;

    setMessages((prev) => prev.slice(0, -1));
    await fetchPoseidonReply(failedQuestion.text, mode, failedQuestion.id);
  }

  /** Asks for a better answer to the last question. It takes the old one's place. */
  async function regenerate() {
    if (!regeneration?.canAsk || !sessionId || isThinking || isWrathBlackout) return;
    const { messageId } = regeneration;
    const audience = audienceRef.current;
    const forget = [...forgetRef.current];
    setIsThinking(true);

    try {
      const { reply } = await regenerateReply(sessionId, voiceOn, forget);
      if (audience !== audienceRef.current) return;
      markForgotten(forget);
      if (!reply) {
        setRegeneration({ messageId, canAsk: false, hasFailed: true });
        return;
      }
      const better: ChatMessage = {
        // A new id, so the new reply is spoken from the start.
        id: `msg-pos-${Date.now()}-again`,
        sender: 'poseidon',
        text: reply.text,
        voice: reply.voice,
        timestamp: Date.now(),
        mode: reply.mode,
        kind: reply.kind,
        citations: mapReplyCitations(reply.citation, reply.mode),
        familyTree: reply.familyTree,
        isSpoken: true,
      };
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...better, exchangeId: m.exchangeId } : m)),
      );
      setRegeneration(null);
    } catch {
      if (audience !== audienceRef.current) return;
      // The server was not reached or is busy, so another try may work.
      setRegeneration({ messageId, canAsk: true, hasFailed: true });
    } finally {
      if (audience === audienceRef.current) setIsThinking(false);
    }
  }

  async function selectOffering(offering: OfferingItem) {
    if (!isLocked || isThinking || isWrathBlackout || voicePhase !== 'idle') return;

    if (offering.tier === 'forbidden') {
      setForbiddenOfferingUsed(true);
      setOfferings([]);
      setWrathBlackoutUntil(Date.now() + WRATH_BLACKOUT_DURATION_MS);
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-pos-${Date.now()}`,
          sender: 'poseidon',
          text: FORBIDDEN_OFFERING_REBUKE_TEXT,
          timestamp: Date.now(),
          mode,
          isSpoken: true,
          voice: voiceIn(mode, FORBIDDEN_OFFERING_VOICE),
        },
      ]);
      return;
    }

    if (!sessionId) return;

    const tier = offering.tier;
    const audience = audienceRef.current;
    setIsThinking(true);

    try {
      const response = await sendOffering(sessionId, mode, tier);
      if (audience !== audienceRef.current) return;

      const now = Date.now();
      const nextLockedUntil = response.state.lockedUntil;
      const unlocked = nextLockedUntil === null || nextLockedUntil <= now;

      setSessionId(response.sessionId);
      setMood(response.state.mood);
      setLockedUntil(nextLockedUntil);
      setNowMs(now);

      if (unlocked) {
        setOfferings([]);
        setWrathMode(false);
        setWrathBlackoutUntil(null);
        setConsecratingOffering(offering);
        setVoicePhase('consecrating');

        clearVoiceTimers();
        voiceTimersRef.current = [
          window.setTimeout(() => setVoicePhase('surfacing'), VOICE_RETURN_SURFACE_MS),
          window.setTimeout(() => {
            setVoicePhase('idle');
            setConsecratingOffering(null);
          }, VOICE_RETURN_SETTLE_MS),
        ];

        setMessages((prev) => [
          ...prev,
          {
            id: `msg-pos-${Date.now()}`,
            sender: 'poseidon',
            text: TRIBUTE_ACCEPTANCE_TEXT[tier],
            timestamp: Date.now(),
            mode,
            isTributeAcceptance: true,
            isSpoken: true,
            voice: voiceIn(mode, TRIBUTE_ACCEPTANCE_VOICE[tier]),
          },
        ]);
      }
    } catch (error) {
      if (audience !== audienceRef.current) return;

      setMessages((prev) => [...prev, createErrorMessage(error, mode)]);
    } finally {
      if (audience === audienceRef.current) setIsThinking(false);
    }
  }

  async function editMessage(messageId: string, newText: string) {
    const trimmed = newText.trim();
    if (!trimmed || isThinking || isWrathBlackout || voicePhase !== 'idle') return;

    const index = messages.findIndex((m) => m.id === messageId);
    if (index === -1 || messages[index]?.sender !== 'user') return;

    const updated = messages
      .slice(0, index + 1)
      .map((m) => (m.id === messageId ? { ...m, text: trimmed, timestamp: Date.now() } : m));

    forgetMessages(messages.slice(index + 1));
    setMessages(updated);
    await fetchPoseidonReply(trimmed, mode, messageId);
  }

  /** Deletes a question and its answer, here and from what Poseidon remembers. */
  function deleteMessage(messageId: string) {
    const index = messages.findIndex((m) => m.id === messageId);
    if (index === -1 || messages[index]?.sender !== 'user') return;

    const next = messages[index + 1];
    if (next?.sender === 'poseidon') forgetMessages([next]);
    deletedQuestionsRef.current.add(messageId);
    setMessages((prev) =>
      prev.filter((m, i) => m.id !== messageId && !(i === index + 1 && m.sender === 'poseidon')),
    );
  }

  function switchMode(nextMode?: ChatMode) {
    setMode((prev) => nextMode ?? (prev === 'learning' ? 'immersion' : 'learning'));
  }

  function resetChat() {
    audienceRef.current += 1;
    forgetRef.current = [];
    deletedQuestionsRef.current.clear();
    clearVoiceTimers();
    setIsThinking(false);
    setRegeneration(null);
    setSessionId(null);
    setSuggestions(null);
    setMood('calm');
    setLockedUntil(null);
    setIsApologySpent(false);
    setOfferings([]);
    setLockoutCount(0);
    setWrathMode(false);
    setForbiddenOfferingUsed(false);
    setWrathBlackoutUntil(null);
    setVoicePhase('idle');
    setConsecratingOffering(null);
    setMessages(createOpeningMessages(mode));
  }

  return {
    mode,
    messages,
    isThinking,
    suggestions,
    regeneration,
    canRetry: failedQuestion !== undefined,
    mood,
    isLocked,
    remainingLockoutSeconds,
    isApologySpent,
    offerings,
    wrathMode,
    isWrathBlackout,
    voicePhase,
    consecratingOffering,
    sendMessage,
    retryQuestion,
    regenerate,
    selectOffering,
    editMessage,
    deleteMessage,
    switchMode,
    resetChat,
  };
}
