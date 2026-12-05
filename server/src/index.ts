/**
 * @module index
 *
 * Server entry point: checks the room content, builds the app and starts listening.
 */
import { createApp } from './app.js';
import { env } from './config/env.js';
import { loadContent } from './content/loader.js';

// Fail fast: invalid content throws a ContentError naming the file and field, before listening.
// (Phase 5 passes the loaded content into the session routes.)
const content = loadContent();
console.info(`Loaded changing-sea content: ${content.events.length} events`);

createApp().listen(env.PORT, () => {
  console.info(`Museum of the Sea API listening on http://localhost:${env.PORT}`);
});
