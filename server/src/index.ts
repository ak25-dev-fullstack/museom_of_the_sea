/**
 * @module index
 *
 * Server entry point: builds the app and starts listening.
 */
import { createApp } from './app.js';
import { env } from './config/env.js';
import { getSearchIndex } from './services/chatService.js';
 
// Load, validate and index the museum content now, so a broken JSON file
// stops the server at start-up instead of on the first visitor message.
const index = getSearchIndex();
console.info(`Loaded ${index.entries.length} museum entries.`);
 
createApp().listen(env.PORT, () => {
  console.info(`Museum of the Sea API listening on http://localhost:${env.PORT}`);
});