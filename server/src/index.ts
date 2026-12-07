import { createApp } from './app.js';
import { env } from './config/env.js';
import { loadLore, LoreDataError, MemorySessionStore } from './models/storage.js';

// Check the lore data before accepting any visitor: bad content stops the server here.
try {
  loadLore();
} catch (error) {
  if (error instanceof LoreDataError) {
    console.error(error.message);
    process.exit(1);
  }
  throw error;
}

const sessions = new MemorySessionStore();
sessions.startSweeper();

createApp({ sessions }).listen(env.PORT);
