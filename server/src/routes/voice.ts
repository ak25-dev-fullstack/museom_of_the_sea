/**
 * @module routes/voice
 *
 * `GET /api/voice/<id>.mp3`: a spoken reply (see ai/aiVoice.ts), or an opening and
 * an answer joined into one (see services/recordings.ts). The address comes with
 * the reply. Safari only plays audio from a server that can send
 * parts of a file, so this answers `Range` requests.
 */
import { Router } from 'express';
import { HttpError } from '../errors.js';
import type { ClipStore } from '../ai/aiVoice.js';
import { getJoinedRecording } from '../services/recordings.js';

/** @param clips - Replies spoken on the spot. Null when that voice is off. */
export function createVoiceRouter(clips: ClipStore | null): Router {
  const router = Router();
  router.get('/:file', (req, res) => {
    const id = req.params.file.replace(/\.mp3$/, '');
    const audio = clips?.get(id) ?? getJoinedRecording(id);
    if (!audio) throw new HttpError(404, 'NOT_FOUND', 'This recording is no longer here.');

    res.set({ 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=3600' });
    res.type('audio/mpeg');
    const ranges = req.range(audio.length, { combine: true });
    if (ranges === -1) {
      res.status(416).set('Content-Range', `bytes */${audio.length}`).end();
      return;
    }
    // No range, one that makes no sense, or several at once: send the whole file.
    const range = Array.isArray(ranges) && ranges.length === 1 ? ranges[0] : undefined;
    if (!range) {
      res.send(audio);
      return;
    }
    res.status(206).set('Content-Range', `bytes ${range.start}-${range.end}/${audio.length}`);
    res.send(audio.subarray(range.start, range.end + 1));
  });
  return router;
}
