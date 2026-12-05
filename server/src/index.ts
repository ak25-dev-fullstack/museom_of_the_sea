/**
 * @module index
 *
 * Server entry point: checks the room content, builds the app and starts listening.
 */
import { createApp } from './app.js';
import { env } from './config/env.js';
import { loadContent } from './content/loader.js';
import { SessionStore } from './services/sessionStore.js';

// Fail fast: invalid content throws a ContentError naming the file and field, before listening.
const content = loadContent();
console.info(`Loaded changing-sea content: ${content.events.length} events`);

// Sessions live in memory (D1); expired ones are swept every 10 minutes (spec §13.5).
const store = new SessionStore();
store.startSweeper();

createApp({ content, store }).listen(env.PORT, () => {
  console.info(`Museum of the Sea API listening on http://localhost:${env.PORT}`);
});
