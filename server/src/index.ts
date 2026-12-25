/**
 * @module index
 *
 * Server entry point: builds the app and starts listening.
 */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { getSearchIndex } from './services/chatService.js';
import { createAskClaude } from './ai/claudeClient.js';
import { limitPerDay } from './ai/dailyLimit.js';

// Load, validate and index the museum content now, so a broken JSON file
// stops the server at start-up instead of on the first visitor message.
const index = getSearchIndex();
console.info(`Loaded ${index.entries.length} museum entries.`);

// The AI fallback is off unless AI_FALLBACK=true in server/.env.
const askClaude = env.AI_FALLBACK ? limitPerDay(createAskClaude(), env.AI_DAILY_LIMIT) : null;
console.info(
  askClaude ? `AI fallback on (up to ${env.AI_DAILY_LIMIT} questions a day).` : 'AI fallback off.',
);

// In production one server gives visitors the page and the API.
const builtClient = fileURLToPath(new URL('../../client/dist', import.meta.url));
const serveClient = env.NODE_ENV === 'production' && existsSync(`${builtClient}/index.html`);
if (env.NODE_ENV === 'production' && !serveClient) {
  console.warn('No built client found. Run `npm run build` first to serve the page.');
}

createApp({ askClaude, clientDir: serveClient ? builtClient : null }).listen(env.PORT, () => {
  console.info(`Museum of the Sea API listening on http://localhost:${env.PORT}`);
});
