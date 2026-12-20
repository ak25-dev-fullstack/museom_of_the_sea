import { useState } from 'react';
import type { ChatCitation as ApiCitation, Mood } from '@museum/shared';
import { ApiError, sendChatMessage } from '../api/client';
import type { ChatCitation, ChatMessage, ChatMode } from '../types/museumOfTheSea';

export const OPENING_GREETING = 'Speak, mortal. The ocean listens.';

export const ERROR_REPLY: { learning: string; immersion: string } = {
  learning: 'The deep archive could not be reached just now. Ask your question again in a moment.',
  immersion: 'The rough tides swallowed your words, mortal. Speak again once the waters calm.',
};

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

  async function fetchPoseidonReply(userText: string, activeMode: ChatMode) {
    setIsThinking(true);

    try {
      const response = await sendChatMessage(userText, activeMode, sessionId ?? undefined);
      const { reply } = response;
      setSessionId(response.sessionId);
      setMood(response.state.mood);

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
    if (!trimmed || isThinking) return;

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

  async function editMessage(messageId: string, newText: string) {
    const trimmed = newText.trim();
    if (!trimmed || isThinking) return;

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
    setIsThinking(false);
    setSessionId(null);
    setMood('calm');
    setMessages(createOpeningMessages(mode));
  }

  return {
    mode,
    messages,
    isThinking,
    mood,
    sendMessage,
    editMessage,
    deleteMessage,
    switchMode,
    resetChat,
  };
}
