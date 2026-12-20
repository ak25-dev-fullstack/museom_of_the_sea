/**
 * @module ai/dailyLimit
 *
 * Caps how many questions reach Claude per day (UTC), so a busy day or a
 * visitor spamming odd questions can't run up the API bill. Past the cap,
 * visitors get the normal "not found" line until midnight UTC.
 */
import type { AskClaude } from './aiFallback.js';

/** Default cap when `AI_DAILY_LIMIT` is not set. */
export const DEFAULT_AI_DAILY_LIMIT = 200;

/**
 * Wraps `ask` so it answers at most `limit` questions per UTC day.
 *
 * @param now - The clock. Tests pass a fake one.
 */
export function limitPerDay(
  ask: AskClaude,
  limit: number,
  now: () => Date = () => new Date(),
): AskClaude {
  let day = '';
  let used = 0;
  return async (question) => {
    const today = now().toISOString().slice(0, 10);
    if (today !== day) {
      day = today;
      used = 0;
    }
    if (used >= limit) return null;
    used += 1;
    return ask(question);
  };
}
