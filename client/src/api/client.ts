/**
 * @module api/client
 *
 * Typed fetch wrapper for talking to the Express backend via Vite's /api proxy.
 */
import type {
  ApiErrorBody,
  ChatMode,
  ChatRequest,
  ChatResponse,
  HealthResponse,
  OfferingRequest,
  OfferingResponse,
  RegenerateRequest,
  RegenerateResponse,
} from '@museum/shared';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** True when the visitor has sent too many messages and has to wait. */
  get isRateLimited(): boolean {
    return this.status === 429;
  }

  /** True when the server refused the message itself, so sending it again cannot help. */
  get isRejected(): boolean {
    return this.status >= 400 && this.status < 500 && !this.isRateLimited;
  }
}

/** A request is stopped after this long. The server may wait 10 seconds for the AI and 12 for its voice. */
export const REQUEST_TIMEOUT_MS = 25_000;

function timeoutError(): ApiError {
  return new ApiError(0, 'TIMEOUT', 'The server took too long to answer.');
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    return await send<T>(path, controller.signal, init);
  } finally {
    clearTimeout(timer);
  }
}

async function send<T>(path: string, signal: AbortSignal, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      ...init,
      signal,
      headers: {
        'Content-Type': 'application/json',
        ...init?.headers,
      },
    });
  } catch {
    if (signal.aborted) throw timeoutError();
    throw new ApiError(0, 'NETWORK_ERROR', 'Could not reach the server.');
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    if (signal.aborted) throw timeoutError();
    payload = null;
  }

  if (!response.ok) {
    const body = payload as Partial<ApiErrorBody> | null;
    throw new ApiError(
      response.status,
      body?.error?.code ?? 'HTTP_ERROR',
      body?.error?.message ?? `Request failed with status ${response.status}`,
      body?.error?.details,
    );
  }

  return payload as T;
}

export function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>('/health');
}

export function sendOffering(
  sessionId: string,
  mode: ChatMode,
  tier: OfferingRequest['tier'],
): Promise<OfferingResponse> {
  const body: OfferingRequest = { sessionId, mode, tier };
  return request<OfferingResponse>('/chat/offering', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

/**
 * Asks for a better answer to the last question. Its reply is null when there is none.
 * `voice` and `forget` are as in {@link sendChatMessage}.
 */
export function regenerateReply(
  sessionId: string,
  voice = false,
  forget: string[] = [],
): Promise<RegenerateResponse> {
  const body: RegenerateRequest = {
    sessionId,
    ...(voice ? { voice } : {}),
    ...(forget.length > 0 ? { forget } : {}),
  };
  return request<RegenerateResponse>('/chat/regenerate', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

/**
 * Sends a visitor message to Poseidon and returns his reply.
 *
 * @param text - What the visitor typed.
 * @param mode - 'learning' or 'immersion'.
 * @param sessionId - The id from the last reply, so follow-ups keep their
 * context. Omit it on the first message and the server starts a new session.
 * @param voice - Whether Poseidon's voice is on, so that an AI answer is spoken too.
 * @param forget - The `exchangeId`s of the questions deleted since the last message.
 */
export function sendChatMessage(
  text: string,
  mode: ChatMode,
  sessionId?: string,
  voice = false,
  forget: string[] = [],
): Promise<ChatResponse> {
  const body: ChatRequest = {
    text,
    mode,
    ...(sessionId ? { sessionId } : {}),
    ...(voice ? { voice } : {}),
    ...(forget.length > 0 ? { forget } : {}),
  };
  return request<ChatResponse>('/chat', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}
