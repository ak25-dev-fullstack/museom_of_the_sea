import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';

const clientDir = mkdtempSync(join(tmpdir(), 'museum-client-'));
writeFileSync(join(clientDir, 'index.html'), '<title>Museum of the Sea</title>');
writeFileSync(join(clientDir, 'app.js'), 'console.log("sea")');

describe('serving the built client', () => {
  const app = createApp({ clientDir });

  it('sends the page for / and for any page address', async () => {
    for (const path of ['/', '/chat']) {
      const res = await request(app).get(path).set('Accept', 'text/html');
      expect(res.status).toBe(200);
      expect(res.text).toContain('Museum of the Sea');
    }
  });

  it('sends the other files', async () => {
    expect((await request(app).get('/app.js')).status).toBe(200);
  });

  it('keeps unknown API routes as JSON errors (guard)', async () => {
    const res = await request(app).get('/api/nothing').set('Accept', 'text/html');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('serves no page in development (guard)', async () => {
    expect((await request(createApp()).get('/').set('Accept', 'text/html')).status).toBe(404);
  });
});
