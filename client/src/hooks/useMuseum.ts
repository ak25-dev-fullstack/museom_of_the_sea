import { useEffect, useRef, useState } from 'react';
import type { ChatCitation as ApiCitation, Mood } from '@museum/shared';
import { ApiError, sendChatMessage } from '../api/client';
import {
  FORBIDDEN_OFFERING_REBUKE_TEXT,
  TRIBUTE_ACCEPTANCE_TEXT,
  getRandomOfferings,
  type OfferingItem,
} from '../content/tributes';
import type { ChatCitation, ChatMessage, ChatMode } from '../types/museumOfTheSea';

export const OPENING_GREETING = 'Speak, mortal. The ocean listens.';

export const ERROR_REPLY: { learning: string; immersion: string } = {
  learning: 'The deep archive could not be reached just now. Ask your question again in a moment.',
  immersion: 'The rough tides swallowed your words, mortal. Speak again once the waters calm.',
};

export type VoiceReturnPhase = 'idle' | 'consecrating' | 'surfacing';

const VOICE_RETURN_SURFACE_MS = 750;
const VOICE_RETURN_SETTLE_MS = 1400;
const WRATH_BLACKOUT_DURATION_MS = 5000;

/**
 * FRONTEND-ONLY TRIBUTE WORKAROUND (backend TODO):
 * There is no /api/tribute endpoint yet, so accepting a genuine offering is
 * handled entirely in client state for now. The client clears the lockout,
 * starts a fresh server session so the old session's lockout cannot re-lock
 * the dock on the next question, resets Poseidon to calm, and keeps a small
 * patience buffer so one insult right after an offering does not immediately
 * turn the room yellow again. Remove this local reset/buffer once the server
 * restores patience on tribute.
 */
const TRIBUTE_CALM_BUFFER = 34;
const PATIENCE_MAX = 100;
const CALM_ABOVE = 66;
const AGITATED_ABOVE = 33;

function moodWithTributeBuffer(
  stateMood: Mood,
  patience: number,
  locked: boolean,
  hasBuffer: boolean,
): Mood {
  if (!hasBuffer || locked) return stateMood;
  const boosted = Math.min(PATIENCE_MAX, patience + TRIBUTE_CALM_BUFFER);
  if (boosted > CALM_ABOVE) return 'calm';
  if (boosted > AGITATED_ABOVE) return 'agitated';
  return 'furious';
}

function createOpeningMessages(mode: ChatMode): ChatMessage[] {
  return [
    {
      id: 'msg-init',
      sender: 'poseidon',
      text: OPENING_GREETING,
      timestamp: Date.now(),
      mode,
    },
  ];
}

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
    source: sourceText,
    snippet: citation.topic ?? '',
  }));
}

export function useMuseumChat() {
  const [mode, setMode] = useState<ChatMode>('immersion');
  const [messages, setMessages] = useState<ChatMessage[]>(() => createOpeningMessages('immersion'));
  const [isThinking, setIsThinking] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [mood, setMood] = useState<Mood>('calm');
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [offerings, setOfferings] = useState<OfferingItem[]>([]);
  const [lockoutCount, setLockoutCount] = useState(0);
  const [wrathMode, setWrathMode] = useState(false);
  const [forbiddenOfferingUsed, setForbiddenOfferingUsed] = useState(false);
  const [wrathBlackoutUntil, setWrathBlackoutUntil] = useState<number | null>(null);
  const [hasTributeCalmBuffer, setHasTributeCalmBuffer] = useState(false);
  const [voicePhase, setVoicePhase] = useState<VoiceReturnPhase>('idle');
  const [consecratingOffering, setConsecratingOffering] = useState<OfferingItem | null>(null);
  const voiceTimersRef = useRef<number[]>([]);

  const remainingLockoutSeconds =
    lockedUntil === null ? 0 : Math.max(0, Math.ceil((lockedUntil - nowMs) / 1000));
  const isLocked = remainingLockoutSeconds > 0;
  const isWrathBlackout = wrathBlackoutUntil !== null;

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

  async function fetchPoseidonReply(userText: string, activeMode: ChatMode) {
    setIsThinking(true);

    try {
      const response = await sendChatMessage(userText, activeMode, sessionId ?? undefined);
      const { reply } = response;
      const now = Date.now();
      const nextLockedUntil = response.state.lockedUntil;
      const startedLockout =
        nextLockedUntil !== null && nextLockedUntil > now && !(isLocked && lockedUntil !== null);

      setSessionId(response.sessionId);
      setMood(
        moodWithTributeBuffer(
          response.state.mood,
          response.state.patience,
          nextLockedUntil !== null && nextLockedUntil > now,
          hasTributeCalmBuffer,
        ),
      );
      setLockedUntil(nextLockedUntil);
      setNowMs(now);

      if (startedLockout) {
        const nextLockoutCount = lockoutCount + 1;
        setLockoutCount(nextLockoutCount);
        setWrathMode(nextLockoutCount >= 3);
        setOfferings(getRandomOfferings(forbiddenOfferingUsed));
        setHasTributeCalmBuffer(false);
      }

      const poseidonMsg: ChatMessage = {
        id: `msg-pos-${Date.now()}`,
        sender: 'poseidon',
        text: reply.text,
        timestamp: Date.now(),
        mode: activeMode,
        citations: mapReplyCitations(reply.citation, activeMode),
        isFourthWall: activeMode === 'learning' && reply.kind === 'insult',
      };

      setMessages((prev) => [...prev, poseidonMsg]);
    } catch (error) {
      const errorMsg: ChatMessage = {
        id: `msg-err-${Date.now()}`,
        sender: 'poseidon',
        text:
          error instanceof ApiError && error.status === 429
            ? error.message
            : ERROR_REPLY[activeMode],
        timestamp: Date.now(),
        mode: activeMode,
      };

      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsThinking(false);
    }
  }

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || isThinking || isLocked || isWrathBlackout || voicePhase !== 'idle') {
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
    await fetchPoseidonReply(trimmed, mode);
  }

  function selectOffering(offering: OfferingItem) {
    if (!isLocked || isWrathBlackout || voicePhase !== 'idle') return;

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
        },
      ]);
      return;
    }

    const tier = offering.tier;
    // The server still has the old session locked until its own timer ends.
    // Starting a fresh server session lets the next question through without
    // a backend tribute endpoint; follow-up context on the server resets here.
    setSessionId(null);
    setMood('calm');
    setHasTributeCalmBuffer(true);
    setLockedUntil(null);
    setNowMs(Date.now());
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
      },
    ]);
  }

  async function editMessage(messageId: string, newText: string) {
    const trimmed = newText.trim();
    if (!trimmed || isThinking || isLocked || isWrathBlackout || voicePhase !== 'idle') return;

    const index = messages.findIndex((m) => m.id === messageId);
    if (index === -1 || messages[index]?.sender !== 'user') return;

    const updated = messages
      .slice(0, index + 1)
      .map((m) => (m.id === messageId ? { ...m, text: trimmed, timestamp: Date.now() } : m));

    setMessages(updated);
    await fetchPoseidonReply(trimmed, mode);
  }

  function deleteMessage(messageId: string) {
    const index = messages.findIndex((m) => m.id === messageId);
    if (index === -1 || messages[index]?.sender !== 'user') return;

    setMessages((prev) =>
      prev.filter((m, i) => m.id !== messageId && !(i === index + 1 && m.sender === 'poseidon')),
    );
  }

  function switchMode(nextMode?: ChatMode) {
    setMode((prev) => nextMode ?? (prev === 'learning' ? 'immersion' : 'learning'));
  }

  function resetChat() {
    clearVoiceTimers();
    setIsThinking(false);
    setSessionId(null);
    setMood('calm');
    setLockedUntil(null);
    setOfferings([]);
    setLockoutCount(0);
    setWrathMode(false);
    setForbiddenOfferingUsed(false);
    setWrathBlackoutUntil(null);
    setHasTributeCalmBuffer(false);
    setVoicePhase('idle');
    setConsecratingOffering(null);
    setMessages(createOpeningMessages(mode));
  }

  return {
    mode,
    messages,
    isThinking,
    mood,
    isLocked,
    remainingLockoutSeconds,
    offerings,
    wrathMode,
    isWrathBlackout,
    voicePhase,
    consecratingOffering,
    sendMessage,
    selectOffering,
    editMessage,
    deleteMessage,
    switchMode,
    resetChat,
  };
}
