import type { ChatMode } from '../types/museumOfTheSea';

interface ApiCitation {
  entryId: string;
  entryName: string;
  habitat: string;
  sources: string[];
}

export interface ChatApiResponse {
  reply: {
    text: string;
    citation?: ApiCitation | null;
  };
}

export async function sendChatMessage(
  text: string,
  mode: ChatMode
): Promise<ChatApiResponse> {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, mode }),
  });

  if (!response.ok) {
    throw new Error(`Chat request failed (${response.status})`);
  }

  return (await response.json()) as ChatApiResponse;
}
